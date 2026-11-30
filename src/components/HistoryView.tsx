"use client";
import React from "react";
import { Clock, CheckCircle2, AlertTriangle, XOctagon } from "lucide-react";
import type { LangCode } from "@/i18n";
import { t } from "@/i18n";
import type { RulesResult } from "@/lib/rulesEngine";

export interface HistoryItem {
  id: string;
  question: string;
  foodName: string;
  result: RulesResult;
  timestamp: number;
}

interface Props {
  items: HistoryItem[];
  lang: LangCode;
  onSelect: (item: HistoryItem) => void;
}

const VERDICT_ICON = {
  safe: { Icon: CheckCircle2, color: "text-emerald-600" },
  limit: { Icon: AlertTriangle, color: "text-amber-600" },
  avoid: { Icon: XOctagon, color: "text-red-600" },
};

export default function HistoryView({ items, lang, onSelect }: Props) {
  if (!items.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center text-[var(--muted)] gap-2">
        <Clock className="w-10 h-10 opacity-50" />
        <p className="text-lg">{t(lang, "noHistory")}</p>
      </div>
    );
  }
  return (
    <div className="p-4 space-y-3">
      {items
        .slice()
        .reverse()
        .map((item) => {
          const { Icon, color } = VERDICT_ICON[item.result.verdict];
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item)}
              className="w-full min-h-[64px] text-left p-4 bg-[var(--surface)] rounded-2xl shadow-sm border border-[var(--border)] hover:border-[var(--brand)] transition"
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-6 h-6 flex-shrink-0 ${color}`} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-base text-[var(--text)] truncate">
                    {item.question}
                  </p>
                  <p className="text-sm text-[var(--muted)] mt-0.5">
                    {item.foodName} · {t(lang, item.result.verdict)}
                  </p>
                </div>
                <span className="text-xs text-[var(--muted)]">
                  {new Date(item.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            </button>
          );
        })}
    </div>
  );
}
