"use client";
import React from "react";
import {
  CheckCircle2,
  AlertTriangle,
  XOctagon,
  Utensils,
  Volume2,
  Gauge,
  ShieldAlert,
  FileCheck2,
} from "lucide-react";
import type { RulesResult } from "@/lib/rulesEngine";
import type { LangCode } from "@/i18n";
import { t } from "@/i18n";
import { isHealthRecordsEnabled } from "@/features/health-records/featureFlag"; // [health-records]

interface Props {
  result: RulesResult;
  foodName: string;
  lang: LangCode;
  romanizedText?: string;
  showRomanized?: boolean;
  onReplay: () => void;
  onSlower: () => void;
  onSelectAlternative?: (altName: string) => void;
  onAskQuantity?: () => void;
  onAskPairing?: () => void;
  onOpenDocument?: (docId: string) => void; // [health-records]
  onOpenRecords?: () => void; // [health-records]
  speaking: boolean;
}

const VERDICT_CONFIG = {
  safe: {
    border: "border-emerald-500/50",
    bg: "bg-emerald-500/10",
    badge: "bg-emerald-700 text-white",
    Icon: CheckCircle2,
  },
  limit: {
    border: "border-amber-500/60",
    bg: "bg-amber-500/10",
    badge: "bg-amber-700 text-white",
    Icon: AlertTriangle,
  },
  avoid: {
    border: "border-red-500/60",
    bg: "bg-red-500/10",
    badge: "bg-red-700 text-white",
    Icon: XOctagon,
  },
};

export default function VerdictCard({
  result,
  foodName,
  lang,
  romanizedText,
  showRomanized,
  onReplay,
  onSlower,
  onSelectAlternative,
  onAskQuantity,
  onAskPairing,
  onOpenDocument,
  onOpenRecords,
  speaking,
}: Props) {
  const cfg = VERDICT_CONFIG[result.verdict];
  const BadgeIcon = cfg.Icon;

  return (
    <div
      className={`rounded-2xl border-2 ${cfg.border} ${cfg.bg} p-4 shadow-sm space-y-3 bg-[var(--surface)]`}
    >
      {result.allergyAlert && (
        <div className="flex items-center gap-2 p-3 bg-red-600/15 border border-red-600 rounded-xl text-red-700 dark:text-red-300 font-bold text-base">
          <ShieldAlert className="w-5 h-5 flex-shrink-0" />
          <span>{t(lang, "allergyAlert")}</span>
        </div>
      )}

      {result.profileWarning && (
        <div className="p-2.5 bg-amber-500/15 border border-amber-500/40 rounded-xl text-xs font-medium text-[var(--text)]">
          {t(lang, "profileStaleNotice")}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <span
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full ${cfg.badge} font-bold text-base`}
        >
          <BadgeIcon className="w-4 h-4" />
          {t(lang, result.verdict)}
        </span>
        {foodName && (
          <h3 className="font-bold text-[21px] leading-snug text-[var(--text)]">
            {foodName}
          </h3>
        )}
      </div>

      {result.portion && (
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-base font-semibold text-[var(--text)]">
          <Utensils className="w-4 h-4 text-[var(--brand)] flex-shrink-0" />
          <span>
            {t(lang, "portion")}: {result.portion}
          </span>
        </div>
      )}

      {/* [health-records] Tappable report citation chip */}
      {isHealthRecordsEnabled() && result.sourceDocId && (
        <div>
          <button
            type="button"
            onClick={() => onOpenDocument?.(result.sourceDocId!)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-600/40 text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:brightness-95 transition"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>
              {result.provenance?.measuredAt
                ? t(lang, "hrBasedOnReportDate", { date: result.provenance.measuredAt })
                : t(lang, "hrBasedOnReport")}
            </span>
          </button>
        </div>
      )}
      {isHealthRecordsEnabled() && !result.sourceDocId && result.noConfirmedReport && !result.safetyEscalation && (
        <div>
          <button
            type="button"
            onClick={() => onOpenRecords?.()}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold text-[var(--muted)] hover:border-[var(--brand)]"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>{t(lang, "hrNoReportChip")}</span>
          </button>
        </div>
      )}

      <p className="text-[19px] leading-relaxed text-[var(--text)]">{result.reason}</p>

      {showRomanized && romanizedText && (
        <p className="text-sm italic text-[var(--muted)] border-t border-[var(--border)] pt-2">
          {romanizedText}
        </p>
      )}

      {result.alternatives.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
            {t(lang, "alternatives")}
          </p>
          <div className="flex flex-wrap gap-2">
            {result.alternatives.map((alt) => (
              <button
                key={alt}
                type="button"
                onClick={() => onSelectAlternative?.(alt)}
                className="min-h-[44px] px-3.5 py-1.5 rounded-full bg-[var(--brand-soft)] border border-[var(--brand)]/40 text-sm font-semibold text-[var(--brand)] hover:brightness-95 transition"
              >
                {alt}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {(onAskQuantity || onAskPairing) && !result.safetyEscalation && (
          <div className="flex flex-wrap gap-2 w-full pb-1">
            {onAskQuantity && (
              <button
                type="button"
                onClick={onAskQuantity}
                className="min-h-[42px] px-3.5 py-1.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-xs font-bold text-[var(--text)] hover:border-[var(--brand)]"
              >
                {t(lang, "chipHowMany")}
              </button>
            )}
            {onAskPairing && (
              <button
                type="button"
                onClick={onAskPairing}
                className="min-h-[42px] px-3.5 py-1.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-xs font-bold text-[var(--text)] hover:border-[var(--brand)]"
              >
                {t(lang, "chipWithWhat")}
              </button>
            )}
          </div>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onReplay}
            disabled={speaking}
            title={t(lang, "replay")}
            aria-label={t(lang, "replay")}
            className="min-h-[48px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--brand)] text-white font-semibold text-sm hover:opacity-90 disabled:opacity-50"
          >
            <Volume2 className="w-4 h-4" />
            <span>{t(lang, "replay")}</span>
          </button>
          <button
            type="button"
            onClick={onSlower}
            disabled={speaking}
            title={t(lang, "slower")}
            aria-label={t(lang, "slower")}
            className="min-h-[48px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] font-semibold text-sm hover:opacity-90 disabled:opacity-50"
          >
            <Gauge className="w-4 h-4" />
            <span>{t(lang, "slower")}</span>
          </button>
        </div>
      </div>

      <p className="text-[11px] text-[var(--muted)]">{result.rulesNotice || t(lang, "prototypeRulesNotice")}</p>
    </div>
  );
}
