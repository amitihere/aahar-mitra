"use client";
import React from "react";
import { Hash, Utensils, TriangleAlert, Volume2, Gauge } from "lucide-react";
import type { QuantityGuidance } from "@/lib/mealPlanner";
import type { LangCode } from "@/i18n";
import { t } from "@/i18n";

interface Props {
  guidance: QuantityGuidance;
  lang: LangCode;
  showRomanized?: boolean;
  speaking: boolean;
  onReplay: () => void;
  onSlower: () => void;
}

export default function QuantityCard({
  guidance,
  lang,
  showRomanized,
  speaking,
  onReplay,
  onSlower,
}: Props) {
  return (
    <div className="hm-card p-4 sm:p-5 space-y-3">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[var(--brand)] text-white flex items-center justify-center font-extrabold text-2xl flex-shrink-0">
          {guidance.number}
        </div>
        <div className="min-w-0">
          <h3 className="font-bold text-xl text-[var(--text)] leading-tight">
            {guidance.headline}
          </h3>
          <p className="text-xs font-semibold text-[var(--muted)] flex items-center gap-1 mt-0.5">
            <Hash className="w-3.5 h-3.5 text-[var(--brand-secondary)]" strokeWidth={2} />
            <span>{guidance.foodName}</span>
          </p>
        </div>
      </div>

      <p className="text-[19px] leading-relaxed text-[var(--text)]">{guidance.reason}</p>

      {showRomanized && guidance.romanizedText && (
        <p className="text-sm italic text-[var(--muted)]">{guidance.romanizedText}</p>
      )}

      {guidance.withItems.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
            {t(lang, "withLabel")}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {guidance.withItems.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--brand-soft)] border border-[var(--border)] text-sm font-semibold text-[var(--text)]"
              >
                <Utensils className="w-3.5 h-3.5 text-[var(--safe)]" strokeWidth={2} />
                {item}
              </span>
            ))}
          </div>
        </div>
      )}

      {guidance.limitItems.length > 0 && (
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--limit)]/10 border border-[var(--limit)]/40 text-sm text-[var(--text)]">
          <TriangleAlert className="w-4 h-4 text-[var(--limit)] flex-shrink-0" strokeWidth={2} />
          <span>
            <strong>{t(lang, "limitLabel")}:</strong> {guidance.limitItems.join(", ")}
          </span>
        </div>
      )}

      <p className="text-xs font-semibold text-[var(--muted)]">
        {t(lang, "hardStopLabel")}: {guidance.hardStopNote}
      </p>

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onReplay}
          disabled={speaking}
          className="min-h-[48px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white font-semibold text-sm disabled:opacity-45 transition"
        >
          <Volume2 className="w-4 h-4" strokeWidth={2} />
          <span>{t(lang, "replay")}</span>
        </button>
        <button
          type="button"
          onClick={onSlower}
          disabled={speaking}
          className="min-h-[48px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] font-semibold text-sm hover:border-[var(--brand)] disabled:opacity-45 transition"
        >
          <Gauge className="w-4 h-4" strokeWidth={2} />
          <span>{t(lang, "slower")}</span>
        </button>
      </div>

      <p className="text-xs text-[var(--text-muted)]">{guidance.rulesNotice}</p>
    </div>
  );
}
