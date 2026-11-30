"use client";
import React from "react";
import { History, CircleCheck, TriangleAlert, XOctagon } from "lucide-react";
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
  safe: { Icon: CircleCheck, color: "text-[var(--safe)]" },
  limit: { Icon: TriangleAlert, color: "text-[var(--limit)]" },
  avoid: { Icon: XOctagon, color: "text-[var(--avoid)]" },
};

export default function HistoryView({ items, lang, onSelect }: Props) {
  if (!items.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center text-[var(--muted)] gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center">
          <History className="w-6 h-6 text-[var(--brand)]" strokeWidth={2} />
        </div>
        <p className="text-lg font-medium text-[var(--text)]">{t(lang, "noHistory")}</p>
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
              className="w-full min-h-[64px] text-left p-4 hm-card hover:border-[var(--brand-secondary)] transition"
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-6 h-6 flex-shrink-0 ${color}`} strokeWidth={2} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-base text-[var(--text)] truncate">
                    {item.question}
                  </p>
                  <p className="text-sm text-[var(--muted)] mt-0.5">
                    {item.foodName} · {t(lang, item.result.verdict)}
                  </p>
                </div>
                <span className="text-xs font-medium text-[var(--text-muted)]">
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
