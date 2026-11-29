"use client";
import React from "react";
import type { LangCode } from "@/i18n";
import { t } from "@/i18n";
import type { FoodEntry } from "@/lib/foodDb";

interface Props {
  options: [FoodEntry, FoodEntry];
  lang: LangCode;
  onSelect: (food: FoodEntry) => void;
}

export default function ConfirmFood({ options, lang, onSelect }: Props) {
  return (
    <div className="mx-4 mt-4 p-5 bg-white rounded-2xl shadow-lg border border-gray-200">
      <p className="text-lg font-semibold mb-4 text-gray-800">
        {t(lang, "confirmFood", { food1: options[0].names[lang] || options[0].names.en, food2: options[1].names[lang] || options[1].names.en })}
      </p>
      <div className="flex gap-3">
        {options.map((f) => (
          <button
            key={f.id}
            onClick={() => onSelect(f)}
            className="flex-1 py-3 px-4 rounded-xl bg-brand text-white font-bold text-lg hover:bg-orange-600 transition-colors"
          >
            {f.names[lang] || f.names.en}
          </button>
        ))}
      </div>
    </div>
  );
}
