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
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md hm-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center flex-shrink-0">
            {isAi ? (
              <CloudUpload className="w-6 h-6" strokeWidth={2} />
            ) : (
              <ShieldCheck className="w-6 h-6" strokeWidth={2} />
            )}
          </div>
          <h2 className="text-xl font-bold text-[var(--text)] leading-snug">
            {isAi ? tHr(lang, "hrAiConsentTitle") : tHr(lang, "hrConsentTitle")}
          </h2>
        </div>

        <p className="text-base text-[var(--text)] leading-relaxed">
          {isAi ? tHr(lang, "hrAiConsentBody") : tHr(lang, "hrConsentBody")}
        </p>

        {!isAi && (
          <div className="flex items-start gap-2 p-3 hm-card-subtle text-xs text-[var(--muted)]">
            <Lock className="w-4 h-4 text-[var(--brand)] flex-shrink-0 mt-0.5" strokeWidth={2} />
            <span>{tHr(lang, "hrConsentPurpose")}</span>
          </div>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={onAgree}
            className="w-full hm-btn-primary px-4 py-3 text-base"
          >
            {isAi ? tHr(lang, "hrAiConsentContinue") : tHr(lang, "hrConsentAgree")}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="w-full hm-btn-secondary px-4 py-3 text-base"
          >
            {tHr(lang, "hrConsentCancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
