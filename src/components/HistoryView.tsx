"use client";
import React from "react";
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

const VERDICT_DOT = { safe: "bg-safe", limit: "bg-limit", avoid: "bg-avoid" };

export default function HistoryView({ items, lang, onSelect }: Props) {
  if (!items.length) return <p className="text-center text-gray-400 py-12 text-lg">{t(lang, "noHistory")}</p>;
  return (
    <div className="p-4 space-y-3">
      {items.slice().reverse().map((item) => (
        <button
          key={item.id}
          onClick={() => onSelect(item)}
          className="w-full text-left p-4 bg-white rounded-2xl shadow border border-gray-100 hover:border-brand transition-colors"
        >
          <div className="flex items-center gap-3">
            <span className={`w-3 h-3 rounded-full flex-shrink-0 ${VERDICT_DOT[item.result.verdict]}`} />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-800 truncate">{item.question}</p>
              <p className="text-sm text-gray-500 mt-0.5">
                {item.foodName} · {t(lang, item.result.verdict)}
              </p>
            </div>
            <span className="text-xs text-gray-400">{new Date(item.timestamp).toLocaleTimeString()}</span>
          </div>
        </button>
      ))}
    </div>
  );
}
