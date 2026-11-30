"use client";
import React from "react";
import { HelpCircle } from "lucide-react";
import type { LangCode } from "@/i18n";
import { t } from "@/i18n";
import type { FoodEntry } from "@/lib/foodDb";

interface Props {
  options: [FoodEntry, FoodEntry];
  lang: LangCode;
  onSelect: (food: FoodEntry) => void;
}

export default function ConfirmFood({ options, lang, onSelect }: Props) {
  const n1 = options[0].names[lang] || options[0].names.en;
  const n2 = options[1].names[lang] || options[1].names.en;
  return (
    <div className="p-4 bg-[var(--surface)] rounded-2xl shadow-sm border border-[var(--border)] space-y-3">
      <div className="flex items-center gap-2 text-[var(--text)] font-semibold text-base">
        <HelpCircle className="w-5 h-5 text-[var(--brand)] flex-shrink-0" />
        <p>{t(lang, "confirmFood", { food1: n1, food2: n2 })}</p>
      </div>
      <div className="flex gap-2.5">
        {options.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelect(f)}
            className="flex-1 min-h-[56px] py-3 px-4 rounded-xl bg-[var(--brand)] text-white font-bold text-base hover:opacity-90 transition"
          >
            {f.names[lang] || f.names.en}
          </button>
        ))}
      </div>
    </div>
  );
}
