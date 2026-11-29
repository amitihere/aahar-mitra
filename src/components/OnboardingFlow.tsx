"use client";
import React, { useState } from "react";
import { t, LANGUAGES, LangCode } from "@/i18n";
import { DEMO_PROFILES, UserProfile } from "@/lib/profileStore";
import { extractProfileLocally } from "@/lib/providers/keylessProviders";

interface Props {
  lang: LangCode;
  onChangeLang: (lang: LangCode) => void;
  llmConfigured: boolean;
  onComplete: (profile: UserProfile) => Promise<void>;
}

type Step = "welcome" | "entry" | "confirm";
type EntryMethod = "manual" | "voice" | "photo";

export default function OnboardingFlow({
  lang,
  onChangeLang,
  llmConfigured,
  onComplete,
}: Props) {
  const [step, setStep] = useState<Step>("welcome");
  const [entryMethod, setEntryMethod] = useState<EntryMethod>("manual");
  const [consentChecked, setConsentChecked] = useState(false);

  // Editable draft state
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
      let payload: { text?: string; imageBase64?: string } = {};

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
        setExtractMsg(
          `${t(lang, "keyNotSet")} (LLM_API_KEY). ${
            isText ? "Parsed text locally — please verify below." : "Please enter fields manually below."
          }`
        );
        if (isText) setStep("confirm");
        else setEntryMethod("manual");
      } else if (json.draft) {
        applyDraft(json.draft);
        setStep("confirm");
      } else {
        setExtractMsg(json.message || "Could not extract report. Please enter manually.");
      }
    } catch {
      setExtractMsg("Upload failed. Please enter profile manually.");
    } finally {
      setExtracting(false);
    }
  };

  const handleVoiceProfileEntry = () => {
    interface SpeechRecEvent {
      results: { [index: number]: { [index: number]: { transcript?: string } } };
    }
    interface SpeechRecInstance {
      lang: string;
      interimResults: boolean;
      onresult: ((ev: SpeechRecEvent) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    }
    type SpeechRecCtor = new () => SpeechRecInstance;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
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
    rec.onresult = (ev: SpeechRecEvent) => {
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
      name: name.trim() || "My Profile",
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
      <div className="min-h-screen flex flex-col items-center justify-center p-5 bg-orange-50">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl p-6 border border-orange-100">
          <div className="text-center mb-5">
            <div className="text-5xl mb-2">🫘</div>
            <h1 className="text-2xl font-bold text-brand">{t(lang, "appName")}</h1>
            <p className="text-gray-600 text-sm mt-1">{t(lang, "onboardingSubtitle")}</p>
          </div>

          <div className="mb-5">
            <p className="font-semibold text-sm text-gray-700 mb-2">
              {t(lang, "selectLanguage")}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  onClick={() => onChangeLang(l.code)}
                  className={`py-2 px-3 rounded-xl border-2 font-semibold text-sm transition-colors ${
                    lang === l.code
                      ? "border-brand bg-brand text-white"
                      : "border-gray-200 bg-white text-gray-800 hover:border-brand"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-gray-50 border border-gray-200 mb-4 cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-1 w-5 h-5 accent-orange-500"
            />
            <span className="text-xs text-gray-700 leading-relaxed">
              {t(lang, "consent")} <span className="font-semibold">{t(lang, "disclaimer")}</span>
            </span>
          </label>

          <button
            disabled={!consentChecked}
            onClick={() => setStep("entry")}
            className="w-full py-3 rounded-2xl bg-brand text-white font-bold text-base hover:bg-orange-600 disabled:opacity-40 transition-colors mb-5"
          >
            {t(lang, "consentAgree")} — {t(lang, "next")} →
          </button>

          <div className="border-t border-gray-100 pt-4">
            <p className="font-semibold text-xs uppercase tracking-wide text-gray-500 mb-2">
              {t(lang, "demoProfileHeader")}
            </p>
            <div className="space-y-2">
              {DEMO_PROFILES.map((p) => (
                <button
                  key={p.id}
                  onClick={() => onComplete({ ...p, consentGiven: true, updatedAt: Date.now() })}
                  className="w-full text-left p-3 rounded-xl border border-gray-200 hover:border-brand hover:bg-orange-50/40 transition-colors"
                >
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-gray-900">{p.name}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-medium">
                      {p.conditions.map((c) => t(lang, c)).join(", ")}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 mt-1">
                    {p.labs.hba1c ? `HbA1c ${p.labs.hba1c}` : ""}
                    {p.labs.bp ? `BP ${p.labs.bp}` : ""}
                    {p.labs.ldl ? `LDL ${p.labs.ldl}` : ""}
                    {p.medications[0] ? ` · ${p.medications[0]}` : ""}
                    {p.allergies.length > 0 ? ` · ⚠️ ${p.allergies.join(", ")}` : ""}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (step === "confirm") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-5 bg-orange-50">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl p-6 border border-orange-100 space-y-4">
          <h2 className="text-xl font-bold text-gray-900">{t(lang, "confirmProfile")}</h2>
          {extractMsg && (
            <p className="text-xs p-2.5 rounded-xl bg-blue-50 text-blue-800 border border-blue-200">
              {extractMsg}
            </p>
          )}
          <div className="space-y-2 text-sm text-gray-800 bg-gray-50 p-4 rounded-2xl border border-gray-200">
            <p>
              <strong>{t(lang, "profileName")}:</strong> {name || "My Profile"}
            </p>
            <p>
              <strong>{t(lang, "profileConditions")}:</strong>{" "}
              {conditions.length ? conditions.map((c) => t(lang, c)).join(", ") : "None"}
            </p>
            <p>
              <strong>{t(lang, "profileMeds")}:</strong> {medicationsText || "None"}
            </p>
            <p>
              <strong>{t(lang, "labsLabel")}:</strong>{" "}
              {[
                hba1c && `HbA1c ${hba1c}`,
                fastingSugar && `Fasting ${fastingSugar}`,
                bp && `BP ${bp}`,
                ldl && `LDL ${ldl}`,
              ]
                .filter(Boolean)
                .join(", ") || "None"}
            </p>
            <p>
              <strong>{t(lang, "profileAllergies")}:</strong> {allergiesText || "None"}
            </p>
            {doctorNotes && (
              <p>
                <strong>{t(lang, "profileDoctorNotes")}:</strong> {doctorNotes}
              </p>
            )}
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setStep("entry")}
              className="flex-1 py-3 rounded-xl border border-gray-300 text-gray-700 font-semibold"
            >
              ← {t(lang, "edit")}
            </button>
            <button
              onClick={() => onComplete(buildProfile())}
              className="flex-1 py-3 rounded-xl bg-brand text-white font-bold hover:bg-orange-600"
            >
              {t(lang, "saveProfile")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-5 bg-orange-50">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl p-6 border border-orange-100 space-y-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setStep("welcome")}
            className="text-sm text-gray-500 hover:text-gray-800"
          >
            ← {t(lang, "back")}
          </button>
          <h2 className="text-lg font-bold text-gray-900">{t(lang, "profile")}</h2>
          <span className="w-10" />
        </div>

        {/* 3 Entry Methods */}
        <div className="grid grid-cols-3 gap-2">
          {(["manual", "voice", "photo"] as EntryMethod[]).map((m) => (
            <button
              key={m}
              onClick={() => setEntryMethod(m)}
              className={`py-2 px-2 rounded-xl text-xs font-bold border transition-colors ${
                entryMethod === m
                  ? "border-brand bg-orange-50 text-brand"
                  : "border-gray-200 text-gray-600"
              }`}
            >
              {m === "manual"
                ? t(lang, "manualEntry")
                : m === "voice"
                ? t(lang, "voiceEntry")
                : t(lang, "photoEntry")}
            </button>
          ))}
        </div>

        {extractMsg && (
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800">
            {extractMsg}
          </div>
        )}

        {entryMethod === "photo" && (
          <div className="p-4 rounded-2xl border-2 border-dashed border-gray-300 text-center space-y-3">
            {!llmConfigured && (
              <p className="text-xs font-semibold text-amber-700 bg-amber-50 p-2 rounded-lg">
                LLM_API_KEY: {t(lang, "keyNotSet")}
              </p>
            )}
            <label className="block cursor-pointer py-3 px-4 rounded-xl bg-brand text-white font-bold text-sm hover:bg-orange-600">
              {extracting ? t(lang, "extracting") : t(lang, "uploadPrescription")}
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
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 text-center space-y-3">
            <p className="text-xs text-gray-600">{t(lang, "voiceEntryHint")}</p>
            <button
              onClick={handleVoiceProfileEntry}
              className={`px-6 py-3 rounded-full font-bold text-white ${
                voiceListening ? "bg-red-500 animate-pulse" : "bg-brand"
              }`}
            >
              {voiceListening ? t(lang, "listening") : `🎙 ${t(lang, "voiceEntry")}`}
            </button>
            {voiceTranscript && (
              <p className="text-xs text-gray-700 italic">&ldquo;{voiceTranscript}&rdquo;</p>
            )}
          </div>
        )}

        {/* Manual Fields (always editable) */}
        <div className="space-y-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t(lang, "profileName")}
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm"
          />

          <div>
            <p className="text-xs font-semibold text-gray-600 mb-1.5">
              {t(lang, "profileConditions")}
            </p>
            <div className="flex flex-wrap gap-2">
              {(["diabetes", "hypertension", "high_cholesterol"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleCondition(c)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    conditions.includes(c)
                      ? "bg-brand text-white border-brand"
                      : "bg-white text-gray-700 border-gray-300"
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
            placeholder={`${t(lang, "profileMeds")} (e.g. Metformin 500mg)`}
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.1"
              value={hba1c}
              onChange={(e) => setHba1c(e.target.value)}
              placeholder={`${t(lang, "profileHba1c")} (e.g. 8.2)`}
              className="px-3 py-2 rounded-xl border border-gray-200 text-sm"
            />
            <input
              type="number"
              value={fastingSugar}
              onChange={(e) => setFastingSugar(e.target.value)}
              placeholder={`${t(lang, "profileFastingSugar")} (mg/dL)`}
              className="px-3 py-2 rounded-xl border border-gray-200 text-sm"
            />
            <input
              type="text"
              value={bp}
              onChange={(e) => setBp(e.target.value)}
              placeholder={`${t(lang, "profileBP")} (e.g. 148/94)`}
              className="px-3 py-2 rounded-xl border border-gray-200 text-sm"
            />
            <input
              type="number"
              value={ldl}
              onChange={(e) => setLdl(e.target.value)}
              placeholder={`${t(lang, "profileLDL")} (mg/dL)`}
              className="px-3 py-2 rounded-xl border border-gray-200 text-sm"
            />
          </div>

          <input
            type="text"
            value={allergiesText}
            onChange={(e) => setAllergiesText(e.target.value)}
            placeholder={`${t(lang, "profileAllergies")} (e.g. nuts, milk)`}
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm"
          />

          <textarea
            rows={2}
            value={doctorNotes}
            onChange={(e) => setDoctorNotes(e.target.value)}
            placeholder={t(lang, "profileDoctorNotes")}
            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
          />
        </div>

        <button
          onClick={() => setStep("confirm")}
          className="w-full py-3 rounded-2xl bg-brand text-white font-bold hover:bg-orange-600 transition-colors"
        >
          {t(lang, "confirmProfile")} →
        </button>
      </div>
    </div>
  );
}
