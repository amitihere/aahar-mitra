"use client";
import React, { useState } from "react";
import {
  CompanionData,
  MealSlot,
  getTodayKey,
} from "@/lib/companionStore";
import type { LangCode } from "@/i18n";

interface Props {
  data: CompanionData;
  lang: LangCode;
  onSpeakSummary: (text: string) => void;
  onRemoveMeal: (id: string) => void;
  onQuickPrompt: (prompt: string) => void;
}

const SLOTS: { key: MealSlot; label: string; icon: string }[] = [
  { key: "breakfast", label: "Breakfast", icon: "🌅" },
  { key: "lunch", label: "Lunch", icon: "☀️" },
  { key: "snack", label: "Evening Snack", icon: "☕" },
  { key: "dinner", label: "Dinner", icon: "🌙" },
];

export default function TodayDiaryView({
  data,
  onSpeakSummary,
  onRemoveMeal,
  onQuickPrompt,
}: Props) {
  const [copied, setCopied] = useState(false);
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
    const parts: string[] = [];
    if (todayMeals.length > 0) {
      const mealList = todayMeals
        .map((m) => `${m.slot}: ${m.items.map((i) => i.name).join(", ")}`)
        .join("; ");
      parts.push(
        `Today you logged ${todayMeals.length} meal(s) (${mealList}). Estimated ${totalCarbs} grams carbs and ${totalProtein} grams protein.`
      );
    } else {
      parts.push("No meals logged yet today.");
    }
    if (todayReadings.length > 0) {
      const latest = todayReadings[todayReadings.length - 1];
      parts.push(
        `Latest reading: ${latest.type.replace("_", " ")} ${latest.valueText} ${latest.unit}.`
      );
    }
    if (totalActivityMin > 0) {
      parts.push(`Activity logged: ${totalActivityMin} minutes.`);
    }
    return parts.join(" ");
  };

  const handleCopySummary = async () => {
    const text = `Aahaar Mitra Daily Summary (${today})\n${buildSummaryText()}\n(Note: AI/food estimates; unlogged meals do not mean missed meals.)`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="p-4 space-y-4">
      {/* Header + Voice Recap */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-gray-900 text-base">Today&apos;s Companion Log</h2>
            <p className="text-xs text-gray-500">{today} · Estimated values</p>
          </div>
          <button
            onClick={() => onSpeakSummary(buildSummaryText())}
            className="px-3 py-1.5 rounded-xl bg-brand text-white text-xs font-bold hover:bg-orange-600"
          >
            🔊 Speak Recap
          </button>
        </div>

        {/* Estimated Daily Nutrition */}
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="p-2 rounded-xl bg-orange-50">
            <div className="text-sm font-bold text-orange-900">{totalCalories}</div>
            <div className="text-[10px] text-orange-700 font-medium">est. kcal</div>
          </div>
          <div className="p-2 rounded-xl bg-amber-50">
            <div className="text-sm font-bold text-amber-900">{totalCarbs}g</div>
            <div className="text-[10px] text-amber-700 font-medium">Carbs</div>
          </div>
          <div className="p-2 rounded-xl bg-green-50">
            <div className="text-sm font-bold text-green-900">{totalProtein}g</div>
            <div className="text-[10px] text-green-700 font-medium">Protein</div>
          </div>
          <div className="p-2 rounded-xl bg-blue-50">
            <div className="text-sm font-bold text-blue-900">{totalSodium}mg</div>
            <div className="text-[10px] text-blue-700 font-medium">Sodium</div>
          </div>
        </div>

        {/* Quick voice prompts */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            onClick={() => onQuickPrompt("I had 3 idlis and sambar for breakfast")}
            className="text-[11px] px-2.5 py-1 rounded-full bg-gray-100 text-gray-800 hover:bg-orange-50 font-medium"
          >
            + Log sample breakfast
          </button>
          <button
            onClick={() => onQuickPrompt("My fasting sugar is 138")}
            className="text-[11px] px-2.5 py-1 rounded-full bg-gray-100 text-gray-800 hover:bg-orange-50 font-medium"
          >
            + Log fasting sugar
          </button>
          <button
            onClick={() => onQuickPrompt("I walked for 20 minutes")}
            className="text-[11px] px-2.5 py-1 rounded-full bg-gray-100 text-gray-800 hover:bg-orange-50 font-medium"
          >
            + Log 20m walk
          </button>
        </div>
      </div>

      {/* Meal Slots */}
      <div className="space-y-2.5">
        {SLOTS.map((slot) => {
          const slotMeals = todayMeals.filter((m) => m.slot === slot.key);
          return (
            <div
              key={slot.key}
              className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-sm"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-bold text-sm text-gray-900">
                  {slot.icon} {slot.label}
                </span>
                {slotMeals.length === 0 && (
                  <span className="text-[11px] text-gray-400 italic">Not logged</span>
                )}
              </div>
              {slotMeals.map((meal) => (
                <div
                  key={meal.id}
                  className="mt-2 pt-2 border-t border-gray-100 flex items-start justify-between gap-2"
                >
                  <div className="text-xs text-gray-800 space-y-0.5">
                    <div className="font-semibold">
                      {meal.items.map((i) => `${i.name} (${i.portion})`).join(", ")}
                    </div>
                    <div className="text-[11px] text-gray-500">{meal.balanceTip}</div>
                  </div>
                  <button
                    onClick={() => onRemoveMeal(meal.id)}
                    aria-label="Remove meal"
                    className="text-xs text-gray-400 hover:text-red-600 px-1"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Health Readings & Activity */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-sm">
          <div className="font-bold text-xs text-gray-700 mb-2">🩸 Health Readings</div>
          {todayReadings.length === 0 ? (
            <p className="text-[11px] text-gray-400">
              Say &ldquo;My fasting sugar is 140&rdquo;
            </p>
          ) : (
            <ul className="space-y-1">
              {todayReadings.map((r) => (
                <li key={r.id} className="text-xs text-gray-900 font-semibold">
                  {r.type.replace("_", " ")}: {r.valueText} {r.unit}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-sm">
          <div className="font-bold text-xs text-gray-700 mb-2">🚶 Movement</div>
          {todayActivities.length === 0 ? (
            <p className="text-[11px] text-gray-400">
              Say &ldquo;I walked for 20 minutes&rdquo;
            </p>
          ) : (
            <ul className="space-y-1">
              {todayActivities.map((a) => (
                <li key={a.id} className="text-xs text-gray-900 font-semibold">
                  {a.activityType}: {a.durationMin} min
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Consent-based caregiver share */}
      <button
        onClick={handleCopySummary}
        className="w-full py-2.5 rounded-2xl border border-brand text-brand font-bold text-xs hover:bg-orange-50 transition-colors"
      >
        {copied ? "✓ Copied Caregiver Summary" : "📋 Copy Daily Summary for Family"}
      </button>
    </div>
  );
}
