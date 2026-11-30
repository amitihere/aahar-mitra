"use client";
import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Mic, Upload, FileText, CheckCircle2, AlertTriangle } from "lucide-react";
import { t, LANGUAGES, LangCode } from "@/i18n";
import { DEMO_PROFILES, UserProfile } from "@/lib/profileStore";
import { extractProfileLocally } from "@/lib/providers/keylessProviders";
import BrandLogo from "./BrandLogo";

interface Props {
  lang: LangCode;
  onChangeLang: (lang: LangCode) => void;
  llmConfigured: boolean;
  onComplete: (profile: UserProfile) => Promise<void>;
  onCancel?: () => void;
}

type Step = "welcome" | "entry" | "confirm";
type EntryMethod = "manual" | "voice" | "photo";

export default function OnboardingFlow({
  lang,
  onChangeLang,
  llmConfigured,
  onComplete,
  onCancel,
}: Props) {
  const [step, setStep] = useState<Step>("welcome");
  const [entryMethod, setEntryMethod] = useState<EntryMethod>("manual");
  const [consentChecked, setConsentChecked] = useState(false);

  const [name, setName] = useState("");
  const [conditions, setConditions] = useState<
    Array<"diabetes" | "hypertension" | "high_cholesterol">
  >(["diabetes"]);
  const [medicationsText, setMedicationsText] = useState("");
  const [hba1c, setHba1c] = useState("");
  const [fastingSugar, setFastingSugar] = useState("");
  const [ldl, setLdl] = useState("");
  const [bp, setBp] = useState("");
  const [allergiesText, setAllergiesText] = useState("");
  const [doctorNotes, setDoctorNotes] = useState("");

  const [extractMsg, setExtractMsg] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState("");

  const toggleCondition = (c: "diabetes" | "hypertension" | "high_cholesterol") => {
    setConditions((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
    );
  };

  const applyDraft = (draft: ReturnType<typeof extractProfileLocally> & { name?: string }) => {
    if (draft.name) setName(draft.name);
    if (draft.conditions.length > 0) setConditions(draft.conditions);
    if (draft.medications.length > 0) setMedicationsText(draft.medications.join(", "));
    if (draft.labs.hba1c) setHba1c(String(draft.labs.hba1c));
    if (draft.labs.fastingSugar) setFastingSugar(String(draft.labs.fastingSugar));
    if (draft.labs.ldl) setLdl(String(draft.labs.ldl));
    if (draft.labs.bp) setBp(draft.labs.bp);
    if (draft.allergies.length > 0) setAllergiesText(draft.allergies.join(", "));
    if (draft.doctorNotes) setDoctorNotes(draft.doctorNotes);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    setExtractMsg("");

    try {
      const isText = file.type.startsWith("text/") || file.name.endsWith(".txt");
      const payload: { text?: string; imageBase64?: string } = {};

      if (isText) {
        payload.text = await file.text();
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        payload.imageBase64 = dataUrl;
      }

      const res = await fetch("/api/extract-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (res.status === 501 || json.error === "key_not_set") {
        if (json.draft) applyDraft(json.draft);
        setExtractMsg(`${t(lang, "keyNotSet")} (LLM_API_KEY).`);
        if (isText) setStep("confirm");
        else setEntryMethod("manual");
      } else if (json.draft) {
        applyDraft(json.draft);
        setStep("confirm");
      } else {
        setExtractMsg(json.message || t(lang, "keyNotSet"));
      }
    } catch {
      setExtractMsg(t(lang, "keyNotSet"));
    } finally {
      setExtracting(false);
    }
  };

  const handleVoiceProfileEntry = () => {
    const win = window as unknown as {
      SpeechRecognition?: { new (): SpeechRecognition };
      webkitSpeechRecognition?: { new (): SpeechRecognition };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setExtractMsg(t(lang, "micDenied"));
      return;
    }
    const rec = new SR();
    rec.lang = LANGUAGES.find((l) => l.code === lang)?.bcp47 || "en-IN";
    rec.interimResults = false;
    setVoiceListening(true);
    rec.onresult = (ev: SpeechRecognitionEvent) => {
      const spoken = ev.results[0]?.[0]?.transcript || "";
      setVoiceTranscript(spoken);
      const draft = extractProfileLocally(spoken);
      applyDraft(draft);
      setVoiceListening(false);
      setStep("confirm");
    };
    rec.onerror = () => setVoiceListening(false);
    rec.onend = () => setVoiceListening(false);
    rec.start();
  };

  const buildProfile = (): UserProfile => {
    const now = Date.now();
    return {
      id: `user-${now}`,
      name: name.trim() || t(lang, "profile"),
      conditions,
      medications: medicationsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      labs: {
        hba1c: hba1c ? parseFloat(hba1c) : undefined,
        fastingSugar: fastingSugar ? parseFloat(fastingSugar) : undefined,
        ldl: ldl ? parseFloat(ldl) : undefined,
        bp: bp.trim() || undefined,
      },
      allergies: allergiesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      doctorNotes: doctorNotes.trim(),
      consentGiven: true,
      createdAt: now,
      updatedAt: now,
    };
  };

  if (step === "welcome") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[var(--bg)]">
        <div className="w-full max-w-md bg-[var(--surface)] rounded-3xl shadow-lg p-6 border border-[var(--border)] space-y-5">
          <div className="flex items-center justify-between">
            {onCancel ? (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] inline-flex items-center gap-1 text-sm text-[var(--muted)] hover:text-[var(--text)]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t(lang, "back")}</span>
              </button>
            ) : (
              <span />
            )}
            <div className="w-10 h-10 rounded-2xl bg-[var(--brand)] text-white flex items-center justify-center">
              <BrandLogo className="w-7 h-7" />
            </div>
            <span className="w-10" />
          </div>

          <div className="text-center">
            <h1 className="text-2xl font-bold text-[var(--brand)]">{t(lang, "appName")}</h1>
            <p className="text-[var(--muted)] text-sm mt-1">{t(lang, "onboardingSubtitle")}</p>
          </div>

          <div>
            <p className="font-semibold text-sm text-[var(--text)] mb-2">
              {t(lang, "selectLanguage")}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => onChangeLang(l.code)}
                  className={`min-h-[56px] py-2 px-3 rounded-2xl border-2 font-bold text-base transition ${
                    lang === l.code
                      ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-1 w-5 h-5 accent-orange-600"
            />
            <span className="text-xs text-[var(--text)] leading-relaxed">
              {t(lang, "consent")} <span className="font-semibold">{t(lang, "disclaimer")}</span>
            </span>
          </label>

          <button
            type="button"
            disabled={!consentChecked}
            onClick={() => setStep("entry")}
            className="w-full min-h-[56px] inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-[var(--brand)] text-white font-bold text-base disabled:opacity-40 transition"
          >
            <span>
              {t(lang, "consentAgree")} — {t(lang, "next")}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="border-t border-[var(--border)] pt-4 space-y-2">
            <p className="font-semibold text-xs uppercase tracking-wide text-[var(--muted)]">
              {t(lang, "demoProfileHeader")}
            </p>
            {DEMO_PROFILES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onComplete({ ...p, consentGiven: true, updatedAt: Date.now() })}
                className="w-full min-h-[56px] text-left p-3 rounded-2xl border border-[var(--border)] hover:border-[var(--brand)] bg-[var(--surface-2)] transition"
              >
                <div className="flex justify-between items-center gap-2">
                  <span className="font-bold text-[var(--text)]">{p.name}</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-semibold">
                    {p.conditions.map((c) => t(lang, c)).join(", ")}
                  </span>
                </div>
                <p className="text-xs text-[var(--muted)] mt-1 flex items-center gap-1 flex-wrap">
                  <span>
                    {p.labs.hba1c ? `HbA1c ${p.labs.hba1c}` : ""}
                    {p.labs.bp ? `BP ${p.labs.bp}` : ""}
                    {p.labs.ldl ? `LDL ${p.labs.ldl}` : ""}
                    {p.medications[0] ? ` · ${p.medications[0]}` : ""}
                  </span>
                  {p.allergies.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {p.allergies.join(", ")}
                    </span>
                  )}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (step === "confirm") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[var(--bg)]">
        <div className="w-full max-w-md bg-[var(--surface)] rounded-3xl shadow-lg p-6 border border-[var(--border)] space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-6 h-6 text-[var(--brand)]" />
            <h2 className="text-xl font-bold text-[var(--text)]">{t(lang, "confirmProfile")}</h2>
          </div>

          {extractMsg && (
            <p className="text-xs p-3 rounded-xl bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)]">
              {extractMsg}
            </p>
          )}

          <div className="space-y-2 text-sm text-[var(--text)] bg-[var(--surface-2)] p-4 rounded-2xl border border-[var(--border)]">
            <p>
              <strong>{t(lang, "profileName")}:</strong> {name || t(lang, "profile")}
            </p>
            <p>
              <strong>{t(lang, "profileConditions")}:</strong>{" "}
              {conditions.length ? conditions.map((c) => t(lang, c)).join(", ") : t(lang, "none")}
            </p>
            <p>
              <strong>{t(lang, "profileMeds")}:</strong> {medicationsText || t(lang, "none")}
            </p>
            <p>
              <strong>{t(lang, "labsLabel")}:</strong>{" "}
              {[
                hba1c && `HbA1c ${hba1c}`,
                fastingSugar && `${t(lang, "profileFastingSugar")} ${fastingSugar}`,
                bp && `BP ${bp}`,
                ldl && `LDL ${ldl}`,
              ]
                .filter(Boolean)
                .join(", ") || t(lang, "none")}
            </p>
            <p>
              <strong>{t(lang, "profileAllergies")}:</strong> {allergiesText || t(lang, "none")}
            </p>
            {doctorNotes && (
              <p>
                <strong>{t(lang, "profileDoctorNotes")}:</strong> {doctorNotes}
              </p>
            )}
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep("entry")}
              className="flex-1 min-h-[56px] inline-flex items-center justify-center gap-1 py-3 rounded-2xl border border-[var(--border)] text-[var(--text)] font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t(lang, "edit")}</span>
            </button>
            <button
              type="button"
              onClick={() => onComplete(buildProfile())}
              className="flex-1 min-h-[56px] py-3 rounded-2xl bg-[var(--brand)] text-white font-bold"
            >
              {t(lang, "saveProfile")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[var(--bg)]">
      <div className="w-full max-w-md bg-[var(--surface)] rounded-3xl shadow-lg p-6 border border-[var(--border)] space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setStep("welcome")}
            className="min-h-[44px] inline-flex items-center gap-1 text-sm text-[var(--muted)] hover:text-[var(--text)]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t(lang, "back")}</span>
          </button>
          <h2 className="text-lg font-bold text-[var(--text)]">{t(lang, "profile")}</h2>
          <span className="w-10" />
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { key: "manual", Icon: FileText, label: t(lang, "manualEntry") },
              { key: "voice", Icon: Mic, label: t(lang, "voiceEntry") },
              { key: "photo", Icon: Upload, label: t(lang, "photoEntry") },
            ] as const
          ).map(({ key, Icon, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setEntryMethod(key)}
              className={`min-h-[56px] py-2 px-2 rounded-2xl text-xs font-bold border flex flex-col items-center justify-center gap-1 transition ${
                entryMethod === key
                  ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                  : "border-[var(--border)] text-[var(--muted)]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {extractMsg && (
          <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs text-[var(--text)]">
            {extractMsg}
          </div>
        )}

        {entryMethod === "photo" && (
          <div className="p-4 rounded-2xl border-2 border-dashed border-[var(--border)] text-center space-y-3">
            {!llmConfigured && (
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/15 p-2 rounded-lg">
                LLM_API_KEY: {t(lang, "keyNotSet")}
              </p>
            )}
            <label className="min-h-[56px] inline-flex items-center justify-center gap-2 cursor-pointer py-3 px-5 rounded-2xl bg-[var(--brand)] text-white font-bold text-sm w-full">
              <Upload className="w-4 h-4" />
              <span>{extracting ? t(lang, "extracting") : t(lang, "uploadPrescription")}</span>
              <input
                type="file"
                accept="image/*,.txt"
                capture="environment"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        )}

        {entryMethod === "voice" && (
          <div className="p-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] text-center space-y-3">
            <p className="text-xs text-[var(--muted)]">{t(lang, "voiceEntryHint")}</p>
            <button
              type="button"
              onClick={handleVoiceProfileEntry}
              className={`min-h-[56px] inline-flex items-center gap-2 px-6 py-3 rounded-full font-bold text-white ${
                voiceListening ? "bg-red-600 animate-pulse" : "bg-[var(--brand)]"
              }`}
            >
              <Mic className="w-5 h-5" />
              <span>{voiceListening ? t(lang, "listening") : t(lang, "voiceEntry")}</span>
            </button>
            {voiceTranscript && (
              <p className="text-xs text-[var(--text)] italic">&ldquo;{voiceTranscript}&rdquo;</p>
            )}
          </div>
        )}

        <div className="space-y-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t(lang, "profileName")}
            className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
          />

          <div>
            <p className="text-xs font-semibold text-[var(--muted)] mb-1.5">
              {t(lang, "profileConditions")}
            </p>
            <div className="flex flex-wrap gap-2">
              {(["diabetes", "hypertension", "high_cholesterol"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleCondition(c)}
                  className={`min-h-[44px] px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
                    conditions.includes(c)
                      ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                      : "bg-[var(--surface)] text-[var(--text)] border-[var(--border)]"
                  }`}
                >
                  {t(lang, c)}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={medicationsText}
            onChange={(e) => setMedicationsText(e.target.value)}
            placeholder={t(lang, "profileMeds")}
            className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.1"
              value={hba1c}
              onChange={(e) => setHba1c(e.target.value)}
              placeholder={t(lang, "profileHba1c")}
              className="min-h-[48px] px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
            />
            <input
              type="number"
              value={fastingSugar}
              onChange={(e) => setFastingSugar(e.target.value)}
              placeholder={t(lang, "profileFastingSugar")}
              className="min-h-[48px] px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
            />
            <input
              type="text"
              value={bp}
              onChange={(e) => setBp(e.target.value)}
              placeholder={t(lang, "profileBP")}
              className="min-h-[48px] px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
            />
            <input
              type="number"
              value={ldl}
              onChange={(e) => setLdl(e.target.value)}
              placeholder={t(lang, "profileLDL")}
              className="min-h-[48px] px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
            />
          </div>

          <input
            type="text"
            value={allergiesText}
            onChange={(e) => setAllergiesText(e.target.value)}
            placeholder={t(lang, "profileAllergies")}
            className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
          />

          <textarea
            rows={2}
            value={doctorNotes}
            onChange={(e) => setDoctorNotes(e.target.value)}
            placeholder={t(lang, "profileDoctorNotes")}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--text)]"
          />
        </div>

        <button
          type="button"
          onClick={() => setStep("confirm")}
          className="w-full min-h-[56px] inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-[var(--brand)] text-white font-bold"
        >
          <span>{t(lang, "confirmProfile")}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
