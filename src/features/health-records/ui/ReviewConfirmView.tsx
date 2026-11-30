"use client";
import React, { useMemo, useState } from "react";
import {
  Check,
  Pencil,
  TriangleAlert,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Activity,
  HeartPulse,
  Droplets,
  Pill,
  FileText,
} from "lucide-react";
import type { UserProfile } from "@/lib/profileStore";
import {
  DocumentType,
  ExtractedLab,
  ExtractionResult,
  LabFlag,
} from "../domain/types";
import { ConflictResolutionMap, detectProfileConflicts } from "../application/profileMerge";
import { tHr } from "../i18n";

interface Props {
  lang: string;
  initialTitle: string;
  initialDate?: string;
  initialExtraction: ExtractionResult;
  profile: UserProfile | null;
  confirmButtonLabel?: string;
  onConfirm: (payload: {
    title: string;
    documentDate?: string;
    extraction: ExtractionResult;
    resolutions: ConflictResolutionMap;
  }) => void;
  onCancel?: () => void;
}

export default function ReviewConfirmView({
  lang,
  initialTitle,
  initialDate,
  initialExtraction,
  profile,
  confirmButtonLabel,
  onConfirm,
  onCancel,
}: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [documentDate, setDocumentDate] = useState(
    initialDate || initialExtraction.documentDate || new Date().toISOString().slice(0, 10)
  );
  const [documentType, setDocumentType] = useState<DocumentType>(initialExtraction.documentType);
  const [labs, setLabs] = useState<ExtractedLab[]>(initialExtraction.labs);
  const [medications, setMedications] = useState(initialExtraction.medications);
  const [diagnoses, setDiagnoses] = useState(initialExtraction.diagnoses);
  const [dietaryInstructions, setDietaryInstructions] = useState(
    initialExtraction.dietaryInstructions
  );
  const [allergies, setAllergies] = useState(initialExtraction.allergies);

  const [editingRow, setEditingRow] = useState<number | null>(null);
  const [expandedSnippet, setExpandedSnippet] = useState<Record<number, boolean>>({});
  const [resolutions, setResolutions] = useState<ConflictResolutionMap>({});

  const currentExtraction: ExtractionResult = useMemo(
    () => ({
      documentType,
      documentDate,
      labs,
      medications,
      diagnoses,
      dietaryInstructions,
      allergies,
      warnings: initialExtraction.warnings,
    }),
    [
      documentType,
      documentDate,
      labs,
      medications,
      diagnoses,
      dietaryInstructions,
      allergies,
      initialExtraction.warnings,
    ]
  );

  const conflicts = useMemo(
    () => detectProfileConflicts(profile, currentExtraction),
    [profile, currentExtraction]
  );

  const updateLab = (idx: number, patch: Partial<ExtractedLab>) => {
    setLabs((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const addEmptyLab = () => {
    const newRow: ExtractedLab = {
      key: "hba1c",
      rawName: "HbA1c",
      value: "",
      unit: "%",
      referenceRange: "4.0 - 5.6%",
      flag: "normal",
      plausible: true,
      confidence: "high",
      confirmed: true,
      sourceSnippet: "Added manually",
    };
    setLabs((prev) => [...prev, newRow]);
    setEditingRow(labs.length);
  };

  const flagStyle = (flag?: LabFlag) => {
    if (flag === "critical" || flag === "high") return "bg-[var(--avoid)] text-white";
    if (flag === "low") return "bg-[var(--limit)] text-white";
    return "bg-[var(--safe)] text-white";
  };

  const getMetricIcon = (key: string) => {
    if (key === "bp") return HeartPulse;
    if (key === "ldl" || key === "hdl" || key === "totalCholesterol" || key === "triglycerides" || key === "vldl") {
      return Droplets;
    }
    if (key === "hba1c" || key === "fastingSugar" || key === "ppSugar" || key === "randomSugar") {
      return Activity;
    }
    return FileText;
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-[var(--brand-soft)] border border-[var(--border)] space-y-1">
        <h3 className="font-bold text-lg text-[var(--text)]">{tHr(lang, "hrReviewTitle")}</h3>
        <p className="text-sm text-[var(--muted)]">{tHr(lang, "hrReviewSubtitle")}</p>
      </div>

      {initialExtraction.warnings.length > 0 && (
        <div className="p-3 rounded-2xl bg-[var(--limit)]/10 border border-[var(--limit)]/40 space-y-1">
          {initialExtraction.warnings.map((w, i) => (
            <p key={i} className="text-xs font-semibold text-[var(--text)] flex items-start gap-2">
              <TriangleAlert className="w-4 h-4 text-[var(--limit)] flex-shrink-0 mt-0.5" strokeWidth={2} />
              <span>{w}</span>
            </p>
          ))}
        </div>
      )}

      {/* Metadata */}
      <div className="hm-card p-4 space-y-3">
        <div>
          <label className="block text-xs font-bold text-[var(--muted)] mb-1">
            {tHr(lang, "hrDocTitleLabel")}
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full hm-input px-3 py-2 text-base font-semibold"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-bold text-[var(--muted)] mb-1">
              {tHr(lang, "hrDocDateLabel")}
            </label>
            <input
              type="date"
              value={documentDate}
              onChange={(e) => setDocumentDate(e.target.value)}
              className="w-full hm-input px-3 py-2 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--muted)] mb-1">
              {tHr(lang, "hrDocTypeLabel")}
            </label>
            <select
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value as DocumentType)}
              className="w-full hm-input px-3 py-2 text-sm font-semibold"
            >
              <option value="blood_test">{tHr(lang, "hrTypeBloodTest")}</option>
              <option value="prescription">{tHr(lang, "hrTypePrescription")}</option>
              <option value="doctor_note">{tHr(lang, "hrTypeDoctorNote")}</option>
              <option value="discharge_summary">{tHr(lang, "hrTypeDischarge")}</option>
              <option value="other">{tHr(lang, "hrTypeOther")}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Lab Results: 1 value per row, elderly-friendly */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-base text-[var(--text)]">{tHr(lang, "hrLabsSection")}</h4>
          <button
            type="button"
            onClick={addEmptyLab}
            className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[var(--brand-soft)] border border-[var(--border)] text-xs font-bold text-[var(--brand)]"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            <span>{tHr(lang, "hrAddRow")}</span>
          </button>
        </div>

        {labs.length === 0 && (
          <p className="p-3 hm-card text-sm text-[var(--muted)]">
            {tHr(lang, "hrNoLabsYet")}
          </p>
        )}

        {labs.map((lab, idx) => {
          const needsAttention = lab.plausible === false || lab.confidence === "low";
          const isEditing = editingRow === idx;
          const isSnippetOpen = Boolean(expandedSnippet[idx]);
          const MetricIcon = getMetricIcon(lab.key);

          return (
            <div
              key={`${lab.key}-${idx}`}
              className={`p-4 rounded-2xl bg-[var(--surface)] border-2 space-y-2.5 shadow-[var(--shadow)] ${
                needsAttention && !lab.confirmed
                  ? "border-[var(--limit)]"
                  : lab.confirmed
                  ? "border-[var(--safe)]/60"
                  : "border-[var(--border)]"
              }`}
            >
              {isEditing ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={lab.rawName}
                      onChange={(e) => updateLab(idx, { rawName: e.target.value })}
                      className="hm-input min-h-[44px] px-3 py-1.5 text-sm font-semibold"
                      aria-label="Test name"
                    />
                    <select
                      value={lab.key}
                      onChange={(e) => updateLab(idx, { key: e.target.value })}
                      className="hm-input min-h-[44px] px-2 py-1.5 text-sm"
                      aria-label="Canonical key"
                    >
                      <option value="hba1c">HbA1c</option>
                      <option value="fastingSugar">Fasting Sugar</option>
                      <option value="ppSugar">PP Sugar</option>
                      <option value="ldl">LDL</option>
                      <option value="totalCholesterol">Total Cholesterol</option>
                      <option value="hdl">HDL</option>
                      <option value="triglycerides">Triglycerides</option>
                      <option value="bp">Blood Pressure</option>
                      <option value="creatinine">Creatinine</option>
                      <option value="hemoglobin">Hemoglobin</option>
                      <option value="tsh">TSH</option>
                      <option value={lab.key}>{lab.key}</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={String(lab.value)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const parsed = /^\d+(\.\d+)?$/.test(raw) ? parseFloat(raw) : raw;
                        updateLab(idx, { value: parsed, plausible: true });
                      }}
                      className="hm-input min-h-[44px] px-3 py-1.5 text-base font-bold"
                      aria-label="Value"
                    />
                    <input
                      type="text"
                      value={lab.unit}
                      onChange={(e) => updateLab(idx, { unit: e.target.value })}
                      className="hm-input min-h-[44px] px-3 py-1.5 text-sm"
                      aria-label="Unit"
                    />
                    <select
                      value={lab.flag || "normal"}
                      onChange={(e) => updateLab(idx, { flag: e.target.value as LabFlag })}
                      className="hm-input min-h-[44px] px-2 py-1.5 text-sm"
                      aria-label="Flag"
                    >
                      <option value="normal">Normal</option>
                      <option value="low">Low</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={lab.referenceRange || ""}
                    placeholder="Reference range"
                    onChange={(e) => updateLab(idx, { referenceRange: e.target.value })}
                    className="w-full hm-input min-h-[44px] px-3 py-1.5 text-sm"
                  />
                  <div className="flex justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setLabs((prev) => prev.filter((_, i) => i !== idx));
                        setEditingRow(null);
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[var(--avoid)] text-xs font-bold"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={2} />
                      <span>Remove</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateLab(idx, { confirmed: true, confidence: "high", plausible: true });
                        setEditingRow(null);
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-sm font-bold transition"
                    >
                      <Check className="w-4 h-4" strokeWidth={2} />
                      <span>{tHr(lang, "hrLooksRight")}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-base text-[var(--text)] flex items-center gap-1.5">
                        <MetricIcon className="w-4 h-4 text-[var(--brand-secondary)] flex-shrink-0" strokeWidth={2} />
                        <span>{lab.rawName}</span>
                      </p>
                      <p className="text-2xl font-extrabold text-[var(--text)] mt-0.5">
                        {lab.value}{" "}
                        <span className="text-sm font-semibold text-[var(--muted)]">
                          {lab.unit}
                        </span>
                      </p>
                      {lab.referenceRange && (
                        <p className="text-xs text-[var(--muted)]">
                          Ref: {lab.referenceRange}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${flagStyle(
                          lab.flag
                        )}`}
                      >
                        {lab.flag || "normal"}
                      </span>
                      <span className="text-xs font-semibold text-[var(--muted)]">
                        {lab.confidence === "high"
                          ? tHr(lang, "hrConfidenceHigh")
                          : lab.confidence === "medium"
                          ? tHr(lang, "hrConfidenceMedium")
                          : tHr(lang, "hrConfidenceLow")}
                      </span>
                    </div>
                  </div>

                  {lab.plausible === false && (
                    <p className="text-xs font-bold text-[var(--avoid)] flex items-center gap-1">
                      <TriangleAlert className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>{tHr(lang, "hrImplausibleWarn")}</span>
                    </p>
                  )}

                  {/* Source snippet toggle */}
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSnippet((p) => ({ ...p, [idx]: !p[idx] }))
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)]"
                    >
                      {isSnippetOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" strokeWidth={2} />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" strokeWidth={2} />
                      )}
                      <span>{tHr(lang, "hrSourceSnippet")}</span>
                    </button>
                    {isSnippetOpen && (
                      <p className="mt-1 p-2 rounded-lg bg-[var(--surface-2)] text-xs font-mono text-[var(--muted)] break-all">
                        {lab.sourceSnippet}
                      </p>
                    )}
                  </div>

                  {/* Elderly-friendly actions: Looks right / Fix */}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => updateLab(idx, { confirmed: true })}
                      className={`flex-1 min-h-[52px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl font-bold text-sm border transition ${
                        lab.confirmed
                          ? "bg-[var(--safe)] text-white border-[var(--safe)]"
                          : "bg-[var(--brand-soft)] border-[var(--border)] text-[var(--brand)] hover:border-[var(--brand-secondary)]"
                      }`}
                    >
                      <CircleCheck className="w-4 h-4" strokeWidth={2} />
                      <span>
                        {lab.confirmed ? tHr(lang, "hrConfirmedTag") : tHr(lang, "hrLooksRight")}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingRow(idx)}
                      className="min-h-[52px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] font-bold text-sm"
                    >
                      <Pencil className="w-4 h-4" strokeWidth={2} />
                      <span>{tHr(lang, "hrFixValue")}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Medications */}
      {medications.length > 0 && (
        <div className="hm-card p-4 space-y-2">
          <h4 className="font-bold text-sm text-[var(--text)] flex items-center gap-1.5">
            <Pill className="w-4 h-4 text-[var(--brand)]" strokeWidth={2} />
            <span>{tHr(lang, "hrMedsSection")}</span>
          </h4>
          {medications.map((m, idx) => (
            <div
              key={`${m.name}-${idx}`}
              className="flex items-center justify-between gap-2 p-2.5 hm-card-subtle"
            >
              <div className="min-w-0">
                <p className="font-semibold text-sm text-[var(--text)]">
                  {m.name} {m.dose || ""} {m.frequency || ""} {m.duration ? `(${m.duration})` : ""}
                </p>
                <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-xs font-bold text-[var(--brand)]">
                  {tHr(lang, "hrFromDocumentTag")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMedications((prev) => prev.filter((_, i) => i !== idx))}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[var(--avoid)]"
                aria-label="Remove medication"
              >
                <Trash2 className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Diagnoses & Dietary instructions & Allergies */}
      {(diagnoses.length > 0 || dietaryInstructions.length > 0 || allergies.length > 0) && (
        <div className="hm-card p-4 space-y-3">
          {diagnoses.length > 0 && (
            <div className="space-y-1.5">
              <h4 className="font-bold text-xs uppercase tracking-wide text-[var(--muted)]">
                {tHr(lang, "hrDiagnosesSection")}
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {diagnoses.map((d, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setDiagnoses((prev) => prev.filter((_, i) => i !== idx))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-xs font-bold text-[var(--text)]"
                  >
                    <span>{d.name}</span>
                    <Trash2 className="w-3 h-3 text-[var(--muted)]" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {dietaryInstructions.length > 0 && (
            <div className="space-y-1.5">
              <h4 className="font-bold text-xs uppercase tracking-wide text-[var(--muted)]">
                {tHr(lang, "hrDietSection")}
              </h4>
              <div className="space-y-1.5">
                {dietaryInstructions.map((di, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--limit)]/10 border border-[var(--limit)]/40 text-sm font-semibold text-[var(--text)]"
                  >
                    <span>{di.text}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDietaryInstructions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove instruction"
                      className="p-1 text-[var(--avoid)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {allergies.length > 0 && (
            <div className="space-y-1.5">
              <h4 className="font-bold text-xs uppercase tracking-wide text-[var(--muted)]">
                {tHr(lang, "hrAllergiesSection")}
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {allergies.map((a, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAllergies((prev) => prev.filter((_, i) => i !== idx))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--avoid)]/10 border border-[var(--avoid)]/40 text-xs font-bold text-[var(--avoid)]"
                  >
                    <span>{a.name}</span>
                    <Trash2 className="w-3 h-3" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Profile Conflicts */}
      {conflicts.length > 0 && (
        <div className="p-4 rounded-2xl bg-[var(--limit)]/10 border-2 border-[var(--limit)]/45 space-y-2.5">
          <h4 className="font-bold text-sm text-[var(--text)]">{tHr(lang, "hrConflictsTitle")}</h4>
          {conflicts.map((c) => {
            const choice = resolutions[c.field] ?? "report";
            return (
              <div key={c.field} className="space-y-1.5">
                <p className="text-xs font-bold text-[var(--text)]">{c.label}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setResolutions((r) => ({ ...r, [c.field]: "report" }))}
                    className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                      choice === "report"
                        ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                        : "bg-[var(--surface)] text-[var(--text)] border-[var(--border)]"
                    }`}
                  >
                    {tHr(lang, "hrUseReport", { val: c.incomingValue })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResolutions((r) => ({ ...r, [c.field]: "existing" }))}
                    className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                      choice === "existing"
                        ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                        : "bg-[var(--surface)] text-[var(--text)] border-[var(--border)]"
                    }`}
                  >
                    {tHr(lang, "hrKeepExisting", { val: c.existingValue })}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Save / Cancel buttons */}
      <div className="space-y-2 pt-1">
        <button
          type="button"
          onClick={() =>
            onConfirm({
              title: title.trim() || "Health Report",
              documentDate,
              extraction: currentExtraction,
              resolutions,
            })
          }
          className="w-full hm-btn-primary px-4 py-3 text-base"
        >
          {confirmButtonLabel || tHr(lang, "hrConfirmAndSave")}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="w-full hm-btn-secondary px-4 py-2.5 text-base"
          >
            {tHr(lang, "hrConsentCancel")}
          </button>
        )}
      </div>
    </div>
  );
}
