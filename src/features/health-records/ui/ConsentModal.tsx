"use client";
import React from "react";
import { ShieldCheck, CloudUpload, Lock } from "lucide-react";
import { tHr } from "../i18n";

interface ConsentProps {
  mode: "storage" | "ai_scan";
  lang: string;
  onAgree: () => void;
  onCancel: () => void;
}

export default function ConsentModal({ mode, lang, onAgree, onCancel }: ConsentProps) {
  const isAi = mode === "ai_scan";

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-[var(--surface)] border-2 border-[var(--border)] p-5 shadow-xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center flex-shrink-0">
            {isAi ? <CloudUpload className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
          </div>
          <h2 className="text-xl font-bold text-[var(--text)] leading-snug">
            {isAi ? tHr(lang, "hrAiConsentTitle") : tHr(lang, "hrConsentTitle")}
          </h2>
        </div>

        <p className="text-base text-[var(--text)] leading-relaxed">
          {isAi ? tHr(lang, "hrAiConsentBody") : tHr(lang, "hrConsentBody")}
        </p>

        {!isAi && (
          <div className="flex items-start gap-2 p-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] text-xs text-[var(--muted)]">
            <Lock className="w-4 h-4 text-[var(--brand)] flex-shrink-0 mt-0.5" />
            <span>{tHr(lang, "hrConsentPurpose")}</span>
          </div>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={onAgree}
            className="w-full min-h-[56px] px-4 py-3 rounded-2xl bg-[var(--brand)] text-white font-bold text-base hover:opacity-95 transition"
          >
            {isAi ? tHr(lang, "hrAiConsentContinue") : tHr(lang, "hrConsentAgree")}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="w-full min-h-[56px] px-4 py-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] font-semibold text-base"
          >
            {tHr(lang, "hrConsentCancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
