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
    <div className="hm-card p-4 space-y-3">
      <div className="flex items-center gap-2 text-[var(--text)] font-semibold text-base">
        <HelpCircle className="w-5 h-5 text-[var(--info)] flex-shrink-0" strokeWidth={2} />
        <p>{t(lang, "confirmFood", { food1: n1, food2: n2 })}</p>
      </div>
      <div className="flex gap-2.5">
        {options.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelect(f)}
            className="flex-1 hm-btn-primary py-3 px-4 text-base"
          >
            {f.names[lang] || f.names.en}
          </button>
        ))}
      </div>
    </div>
  );
}
