"use client";
import React from "react";
import type { RulesResult } from "@/lib/rulesEngine";
import type { LangCode } from "@/i18n";
import { t } from "@/i18n";

interface Props {
  result: RulesResult;
  foodName: string;
  lang: LangCode;
  onReplay: () => void;
  onSlower: () => void;
  speaking: boolean;
}

const VERDICT_STYLES = {
  safe: { bg: "bg-green-50", border: "border-green-500", badge: "bg-green-600", text: "text-green-900" },
  limit: { bg: "bg-amber-50", border: "border-amber-500", badge: "bg-amber-600", text: "text-amber-900" },
  avoid: { bg: "bg-red-50", border: "border-red-500", badge: "bg-red-600", text: "text-red-900" },
};

export default function VerdictCard({
  result,
  foodName,
  lang,
  onReplay,
  onSlower,
  speaking,
}: Props) {
  const styles = VERDICT_STYLES[result.verdict];
  return (
    <div className={`mx-4 mt-4 rounded-2xl border-2 ${styles.border} ${styles.bg} p-5 shadow-lg`}>
      {result.allergyAlert && (
        <div className="mb-3 p-3 bg-red-100 border-2 border-red-600 rounded-xl text-red-900 font-bold text-base">
          {t(lang, "allergyAlert")}
        </div>
      )}

      {result.profileWarning && (
        <div className="mb-3 p-2.5 bg-amber-100 border border-amber-400 rounded-xl text-amber-900 text-xs font-medium">
          {t(lang, "profileStaleNotice")}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 mb-3">
        <span className={`px-4 py-1.5 rounded-full ${styles.badge} text-white font-bold text-lg`}>
          {t(lang, result.verdict)}
        </span>
        {foodName && <span className="font-bold text-xl text-gray-900">{foodName}</span>}
      </div>

      {result.portion && (
        <div className="mb-2">
          <span className="text-xs font-bold text-gray-600 uppercase tracking-wide">
            {t(lang, "portion")}:{" "}
          </span>
          <span className="text-lg font-semibold text-gray-900">{result.portion}</span>
        </div>
      )}

      <div className="mb-3">
        <span className="text-xs font-bold text-gray-600 uppercase tracking-wide">
          {t(lang, "reason")}:{" "}
        </span>
        <span className={`text-lg leading-snug ${styles.text}`}>{result.reason}</span>
      </div>

      {result.alternatives.length > 0 && (
        <div className="mb-4">
          <span className="text-xs font-bold text-gray-600 uppercase tracking-wide">
            {t(lang, "alternatives")}:{" "}
          </span>
          <span className="text-base font-medium text-gray-800">
            {result.alternatives.join(", ")}
          </span>
        </div>
      )}

      <div className="flex gap-3 mt-3">
        <button
          onClick={onReplay}
          disabled={speaking}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white font-bold text-base hover:bg-orange-600 disabled:opacity-50 transition-colors"
        >
          ▶ {t(lang, "replay")}
        </button>
        <button
          onClick={onSlower}
          disabled={speaking}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-gray-300 text-gray-900 font-bold text-base hover:bg-gray-100 disabled:opacity-50 transition-colors"
        >
          🐢 {t(lang, "slower")} (0.7x)
        </button>
      </div>

      <p className="mt-3 text-[11px] text-gray-500 text-center">
        {result.rulesNotice || t(lang, "prototypeRulesNotice")}
      </p>
    </div>
  );
}
