"use client";
import React, { useState } from "react";
import {
  Utensils,
  Salad,
  Flame,
  Droplets,
  Volume2,
  Gauge,
  Check,
  Sparkles,
  FileCheck2,
} from "lucide-react";
import type { MealPlanResult } from "@/lib/mealPlanner";
import type { MealSlot } from "@/lib/companionStore";
import type { LangCode } from "@/i18n";
import { t } from "@/i18n";
import { isHealthRecordsEnabled } from "@/features/health-records/featureFlag"; // [health-records]

interface Props {
  plan: MealPlanResult;
  initialIndex?: number;
  lang: LangCode;
  romanizedText?: string;
  showRomanized?: boolean;
  speaking: boolean;
  sourceDocId?: string; // [health-records]
  onOpenDocument?: (docId: string) => void; // [health-records]
  onSelectMealSlot: (slot: MealSlot) => void;
  onLogOption: (index: number) => void;
  onRefine: (queryText: string) => void;
  onReplay: (index: number) => void;
  onSlower: (index: number) => void;
}

const ROLE_ICON = {
  staple: Utensils,
  protein: Flame,
  curry: Salad,
  side: Droplets,
  drink: Droplets,
};

export default function MealCard({
  plan,
  initialIndex = 0,
  lang,
  romanizedText,
  showRomanized,
  speaking,
  sourceDocId,
  onOpenDocument,
  onSelectMealSlot,
  onLogOption,
  onRefine,
  onReplay,
  onSlower,
}: Props) {
  const [activeIdx, setActiveIdx] = useState(initialIndex);
  const [logged, setLogged] = useState(false);

  const option = plan.options[activeIdx] || plan.options[0];
  if (!option) return null;

  const mealLabel =
    plan.meal === "breakfast"
      ? t(lang, "slotBreakfast")
      : plan.meal === "lunch"
      ? t(lang, "slotLunch")
      : plan.meal === "snack"
      ? t(lang, "slotSnack")
      : t(lang, "slotDinner");

  return (
    <div className="rounded-2xl border-2 border-[var(--brand)]/40 bg-[var(--surface)] p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[var(--brand)] flex-shrink-0" />
          <h3 className="font-bold text-lg text-[var(--text)]">
            {t(lang, "mealIdeasTitle", { meal: mealLabel })}
          </h3>
        </div>
      </div>

      {/* Meal switcher chips when inferred from clock */}
      {plan.inferredFromClock && (
        <div className="flex flex-wrap gap-1.5">
          {(["breakfast", "lunch", "snack", "dinner"] as MealSlot[]).map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => onSelectMealSlot(slot)}
              className={`min-h-[38px] px-3 py-1 rounded-full text-xs font-bold border ${
                plan.meal === slot
                  ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                  : "bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]"
              }`}
            >
              {slot === "breakfast"
                ? t(lang, "slotBreakfast")
                : slot === "lunch"
                ? t(lang, "slotLunch")
                : slot === "snack"
                ? t(lang, "slotSnack")
                : t(lang, "slotDinner")}
            </button>
          ))}
        </div>
      )}

      {/* Option 1 / 2 / 3 Tabs */}
      <div className="grid grid-cols-3 gap-1.5 bg-[var(--surface-2)] p-1 rounded-xl">
        {plan.options.map((opt, idx) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              setActiveIdx(idx);
              setLogged(false);
            }}
            className={`min-h-[44px] py-2 px-2 rounded-lg text-xs font-bold transition ${
              activeIdx === idx
                ? "bg-[var(--surface)] text-[var(--brand)] shadow-sm"
                : "text-[var(--muted)]"
            }`}
          >
            {lang === "te" ? `ఆప్షన్ ${idx + 1}` : `Option ${idx + 1}`}
          </button>
        ))}
      </div>

      {/* Plate Items */}
      <div className="space-y-2">
        {option.items.map((item) => {
          const Icon = ROLE_ICON[item.role] || Utensils;
          return (
            <div
              key={`${item.foodId}-${item.role}`}
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon className="w-4 h-4 text-[var(--brand)] flex-shrink-0" />
                <span className="font-semibold text-base text-[var(--text)] truncate">
                  {item.name}
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)] text-xs font-bold text-[var(--text)] flex-shrink-0">
                {item.quantityText}
              </span>
            </div>
          );
        })}
      </div>

      {/* Reason */}
      <p className="text-base text-[var(--text)] leading-relaxed">{option.reason}</p>
      {isHealthRecordsEnabled() && sourceDocId && (
        <div>
          <button
            type="button"
            onClick={() => onOpenDocument?.(sourceDocId)}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-600/40 text-xs font-bold text-emerald-800 dark:text-emerald-300"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>{t(lang, "hrBasedOnReport")}</span>
          </button>
        </div>
      )}
      {showRomanized && (option.romanizedReason || romanizedText) && (
        <p className="text-sm italic text-[var(--muted)]">
          {option.romanizedReason || romanizedText}
        </p>
      )}
      {plan.profileIncomplete && (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          {t(lang, "completeProfileHint")}
        </p>
      )}

      {/* Primary Action Row */}
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            onLogOption(activeIdx);
            setLogged(true);
          }}
          className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white font-bold text-sm hover:opacity-90"
        >
          <Check className="w-4 h-4" />
          <span>{logged ? t(lang, "loggedMealConfirm") : t(lang, "illHaveThis")}</span>
        </button>
        <button
          type="button"
          onClick={() => onReplay(activeIdx)}
          disabled={speaking}
          aria-label={t(lang, "replay")}
          className="min-h-[48px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--brand)] text-white font-semibold text-sm disabled:opacity-50"
        >
          <Volume2 className="w-4 h-4" />
          <span>{t(lang, "replay")}</span>
        </button>
        <button
          type="button"
          onClick={() => onSlower(activeIdx)}
          disabled={speaking}
          aria-label={t(lang, "slower")}
          className="min-h-[48px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] font-semibold text-sm disabled:opacity-50"
        >
          <Gauge className="w-4 h-4" />
          <span>0.7x</span>
        </button>
      </div>

      {/* Refine Chips */}
      <div className="flex flex-wrap gap-1.5 pt-1">
        {(
          [
            { label: t(lang, "refineLighter"), q: lang === "te" ? "lighter" : "lighter" },
            { label: t(lang, "refineNoRice"), q: "no rice" },
            { label: t(lang, "refineVegOnly"), q: "veg only" },
            { label: t(lang, "refineNext"), q: "next option" },
          ] as const
        ).map((chip) => (
          <button
            key={chip.q}
            type="button"
            onClick={() => onRefine(chip.q)}
            className="min-h-[40px] px-3 py-1.5 rounded-full bg-[var(--brand-soft)] border border-[var(--brand)]/35 text-xs font-bold text-[var(--brand)]"
          >
            {chip.label}
          </button>
        ))}
      </div>

      <p className="text-[11px] text-[var(--muted)]">{t(lang, "prototypeRulesNotice")}</p>
    </div>
  );
}
