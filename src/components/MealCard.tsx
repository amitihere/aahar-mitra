"use client";
import React, { useState } from "react";
import {
  Utensils,
  Apple,
  Activity,
  Droplets,
  Volume2,
  Gauge,
  Check,
  FileCheck2,
  Info,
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
  protein: Activity,
  curry: Apple,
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
    <div className="hm-card p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center flex-shrink-0">
            <Apple className="w-5 h-5" strokeWidth={2} />
          </div>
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
              className={`min-h-[40px] px-3 py-1 rounded-full text-xs font-bold border transition ${
                plan.meal === slot
                  ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                  : "bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)] hover:border-[var(--brand-secondary)]"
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
      <div className="grid grid-cols-3 gap-1.5 bg-[var(--surface-2)] p-1 rounded-xl border border-[var(--border-subtle)]">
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
                ? "bg-[var(--surface)] text-[var(--brand)] shadow-sm border border-[var(--border-subtle)]"
                : "text-[var(--muted)] hover:text-[var(--text)]"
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
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon className="w-4 h-4 text-[var(--brand-secondary)] flex-shrink-0" strokeWidth={2} />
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
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--brand-soft)] border border-[var(--border)] text-xs font-bold text-[var(--brand)] hover:border-[var(--brand-secondary)] transition"
          >
            <FileCheck2 className="w-3.5 h-3.5" strokeWidth={2} />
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
        <p className="text-xs text-[var(--info)] flex items-center gap-1.5 font-medium">
          <Info className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2} />
          <span>{t(lang, "completeProfileHint")}</span>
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
          className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white font-bold text-sm transition"
        >
          <Check className="w-4 h-4" strokeWidth={2.2} />
          <span>{logged ? t(lang, "loggedMealConfirm") : t(lang, "illHaveThis")}</span>
        </button>
        <button
          type="button"
          onClick={() => onReplay(activeIdx)}
          disabled={speaking}
          aria-label={t(lang, "replay")}
          className="min-h-[48px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--brand-soft)] border border-[var(--border)] text-[var(--brand)] font-semibold text-sm disabled:opacity-45"
        >
          <Volume2 className="w-4 h-4" strokeWidth={2} />
          <span>{t(lang, "replay")}</span>
        </button>
        <button
          type="button"
          onClick={() => onSlower(activeIdx)}
          disabled={speaking}
          aria-label={t(lang, "slower")}
          className="min-h-[48px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] font-semibold text-sm disabled:opacity-45"
        >
          <Gauge className="w-4 h-4" strokeWidth={2} />
          <span>0.7x</span>
        </button>
      </div>

      {/* Refine Chips */}
      <div className="flex flex-wrap gap-1.5 pt-1">
        {(
          [
            { label: t(lang, "refineLighter"), q: "lighter" },
            { label: t(lang, "refineNoRice"), q: "no rice" },
            { label: t(lang, "refineVegOnly"), q: "veg only" },
            { label: t(lang, "refineNext"), q: "next option" },
          ] as const
        ).map((chip) => (
          <button
            key={chip.q}
            type="button"
            onClick={() => onRefine(chip.q)}
            className="min-h-[40px] px-3 py-1.5 rounded-full bg-[var(--brand-soft)] border border-[var(--border)] text-xs font-bold text-[var(--brand)] hover:border-[var(--brand-secondary)] transition"
          >
            {chip.label}
          </button>
        ))}
      </div>

      <p className="text-xs text-[var(--text-muted)]">{t(lang, "prototypeRulesNotice")}</p>
    </div>
  );
}
