"use client";
import React, { useState } from "react";
import {
  Sunrise,
  Sun,
  Coffee,
  Moon,
  Volume2,
  Copy,
  CircleCheck,
  Trash2,
  Activity,
  HeartPulse,
  type LucideIcon,
} from "lucide-react";
import rulesJson from "@/data/rules.json";
import { CompanionData, MealSlot, getTodayKey } from "@/lib/companionStore";
import { t, LangCode } from "@/i18n";

interface Props {
  data: CompanionData;
  lang: LangCode;
  onSpeakSummary: (text: string) => void;
  onRemoveMeal: (id: string) => void;
  onQuickPrompt: (prompt: string) => void;
}

const SLOTS: {
  key: MealSlot;
  labelKey: "slotBreakfast" | "slotLunch" | "slotSnack" | "slotDinner";
  Icon: LucideIcon;
}[] = [
  { key: "breakfast", labelKey: "slotBreakfast", Icon: Sunrise },
  { key: "lunch", labelKey: "slotLunch", Icon: Sun },
  { key: "snack", labelKey: "slotSnack", Icon: Coffee },
  { key: "dinner", labelKey: "slotDinner", Icon: Moon },
];

export default function TodayDiaryView({
  data,
  lang,
  onSpeakSummary,
  onRemoveMeal,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [didNotEat, setDidNotEat] = useState<Record<MealSlot, boolean>>({
    breakfast: false,
    lunch: false,
    snack: false,
    dinner: false,
  });

  const today = getTodayKey();
  const todayMeals = data.meals.filter((m) => m.dateKey === today);
  const todayReadings = data.readings.filter((r) => r.dateKey === today);
  const todayActivities = data.activities.filter((a) => a.dateKey === today);

  const allItems = todayMeals.flatMap((m) => m.items);
  const totalCalories = allItems.reduce((s, i) => s + i.calories, 0);
  const totalCarbs = allItems.reduce((s, i) => s + i.carbsG, 0);
  const totalProtein = allItems.reduce((s, i) => s + i.proteinG, 0);
  const totalSodium = allItems.reduce((s, i) => s + i.sodiumMg, 0);
  const totalActivityMin = todayActivities.reduce((s, a) => s + a.durationMin, 0);

  const buildSummaryText = () => {
    if (lang === "te") {
      const mealPart =
        todayMeals.length > 0
          ? `ఈరోజు ${todayMeals.length} భోజనాలు నమోదయ్యాయి. సుమారు ${totalCarbs} గ్రా కార్బ్స్ మరియు ${totalProtein} గ్రా ప్రోటీన్.`
          : "ఈరోజు ఇంకా భోజనాలు నమోదు కాలేదు.";
      const actPart =
        totalActivityMin > 0 ? ` వ్యాయామం: ${totalActivityMin} నిమిషాలు.` : "";
      return `${mealPart}${actPart}`;
    }
    const parts: string[] = [];
    if (todayMeals.length > 0) {
      const mealList = todayMeals
        .map((m) => `${m.slot}: ${m.items.map((i) => i.name).join(", ")}`)
        .join("; ");
      parts.push(
        `Today you logged ${todayMeals.length} meal(s) (${mealList}). Estimated ${totalCarbs}g carbs and ${totalProtein}g protein.`
      );
    } else {
      parts.push("No meals logged yet today.");
    }
    if (todayReadings.length > 0) {
      const latest = todayReadings[todayReadings.length - 1];
      parts.push(`Latest reading: ${latest.valueText} ${latest.unit}.`);
    }
    if (totalActivityMin > 0) {
      parts.push(`Activity logged: ${totalActivityMin} minutes.`);
    }
    return parts.join(" ");
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${t(lang, "appName")} (${today})\n${buildSummaryText()}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="p-4 space-y-4">
      <div className="hm-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-[var(--text)] text-lg">{t(lang, "todayTitle")}</h2>
            <p className="text-xs text-[var(--muted)]">
              {today} · {t(lang, "todayEst")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSpeakSummary(buildSummaryText())}
            className="min-h-[48px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-sm font-bold transition"
          >
            <Volume2 className="w-4 h-4" strokeWidth={2} />
            <span>{t(lang, "speakRecap")}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="p-2.5 rounded-xl bg-[var(--brand-soft)] border border-[var(--border-subtle)]">
            <div className="text-base font-bold text-[var(--brand)]">{totalCalories}</div>
            <div className="text-xs text-[var(--muted)]">{t(lang, "calLabel")}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)]">
            <div className="text-base font-bold text-[var(--text)]">{totalCarbs}g</div>
            <div className="text-xs text-[var(--muted)]">{t(lang, "carbsLabel")}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)]">
            <div className="text-base font-bold text-[var(--text)]">{totalProtein}g</div>
            <div className="text-xs text-[var(--muted)]">{t(lang, "proteinLabel")}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)]">
            <div className="text-base font-bold text-[var(--text)]">{totalSodium}mg</div>
            <div className="text-xs text-[var(--muted)]">{t(lang, "sodiumLabel")}</div>
          </div>
        </div>

        {/* Daily Budget Progress Bars */}
        {(() => {
          const carbBudget = rulesJson.dailyBudgets?.carbsG ?? 150;
          const sodBudget = rulesJson.dailyBudgets?.sodiumMg ?? 1500;
          const carbPct = Math.min(100, Math.round((totalCarbs / carbBudget) * 100));
          const sodPct = Math.min(100, Math.round((totalSodium / sodBudget) * 100));
          return (
            <div className="space-y-2.5 pt-1">
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold text-[var(--text)]">
                  <span>
                    {t(lang, "carbsBudgetLabel", {
                      pct: String(carbPct),
                      used: String(totalCarbs),
                      budget: String(carbBudget),
                    })}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      carbPct > 85
                        ? "bg-[var(--avoid)]"
                        : carbPct > 60
                        ? "bg-[var(--limit)]"
                        : "bg-[var(--safe)]"
                    }`}
                    style={{ width: `${carbPct}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold text-[var(--text)]">
                  <span>
                    {t(lang, "sodiumBudgetLabel", {
                      pct: String(sodPct),
                      used: String(totalSodium),
                      budget: String(sodBudget),
                    })}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      sodPct > 85
                        ? "bg-[var(--avoid)]"
                        : sodPct > 60
                        ? "bg-[var(--limit)]"
                        : "bg-[var(--safe)]"
                    }`}
                    style={{ width: `${sodPct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Meals by slot */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-bold uppercase tracking-wide text-[var(--muted)] px-1">
          {t(lang, "mealsTitle")}
        </h3>
        {SLOTS.map(({ key, labelKey, Icon }) => {
          const slotMeals = todayMeals.filter((m) => m.slot === key);
          return (
            <div key={key} className="hm-card p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-base text-[var(--text)]">
                  <Icon className="w-5 h-5 text-[var(--brand-secondary)]" strokeWidth={2} />
                  <span>{t(lang, labelKey)}</span>
                </div>
                {slotMeals.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setDidNotEat((p) => ({ ...p, [key]: !p[key] }))}
                    className="text-xs font-semibold px-3 py-1 rounded-full bg-[var(--surface-2)] border border-[var(--border-subtle)] text-[var(--muted)]"
                  >
                    {didNotEat[key] ? t(lang, "didNotEat") : t(lang, "notLogged")}
                  </button>
                )}
              </div>

              {slotMeals.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text)] truncate">
                      {m.items.map((i) => i.name).join(", ")}
                    </p>
                    <p className="text-xs text-[var(--muted)]">{m.balanceTip}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveMeal(m.id)}
                    aria-label="Remove meal"
                    className="p-2 text-[var(--muted)] hover:text-[var(--avoid)] transition"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={2} />
                  </button>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Health Readings & Movement */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="hm-card p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
            <HeartPulse className="w-4 h-4 text-[var(--brand-secondary)]" strokeWidth={2} />
            <span>{t(lang, "readingsTitle")}</span>
          </div>
          {todayReadings.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">{t(lang, "notLogged")}</p>
          ) : (
            todayReadings.slice(-2).map((r) => (
              <p key={r.id} className="text-sm font-semibold text-[var(--text)]">
                {r.valueText} {r.unit}
              </p>
            ))
          )}
        </div>

        <div className="hm-card p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
            <Activity className="w-4 h-4 text-[var(--brand-secondary)]" strokeWidth={2} />
            <span>{t(lang, "activityTitle")}</span>
          </div>
          <p className="text-sm font-semibold text-[var(--text)]">
            {totalActivityMin > 0 ? `${totalActivityMin} min` : t(lang, "notLogged")}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleCopy}
        className="w-full min-h-[56px] flex items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] font-bold text-sm hover:border-[var(--brand)] transition"
      >
        {copied ? (
          <CircleCheck className="w-4 h-4 text-[var(--safe)]" strokeWidth={2} />
        ) : (
          <Copy className="w-4 h-4 text-[var(--brand)]" strokeWidth={2} />
        )}
        <span>{copied ? t(lang, "copied") : t(lang, "copySummary")}</span>
      </button>
    </div>
  );
}
