"use client";
import React, { useState, useCallback, useEffect, useRef } from "react";
import { useSpeech } from "@/hooks/useSpeech";
import { useTTS } from "@/hooks/useTTS";
import MicButton from "@/components/MicButton";
import TranscriptDisplay from "@/components/TranscriptDisplay";
import VerdictCard from "@/components/VerdictCard";
import ConfirmFood from "@/components/ConfirmFood";
import HistoryView, { HistoryItem } from "@/components/HistoryView";
import TextInput from "@/components/TextInput";
import OnboardingFlow from "@/components/OnboardingFlow";
import TodayDiaryView from "@/components/TodayDiaryView";
import { t, LANGUAGES, LangCode } from "@/i18n";
import {
  loadProfile,
  saveProfile,
  deleteProfile,
  UserProfile,
  DEMO_PROFILES,
} from "@/lib/profileStore";
import {
  CompanionData,
  loadCompanionData,
  saveCompanionData,
  clearCompanionData,
  getTodayKey,
} from "@/lib/companionStore";
import { runDietPipeline } from "@/lib/dietEngine";
import { evaluateFood, RulesResult } from "@/lib/rulesEngine";
import type { FoodEntry } from "@/lib/foodDb";
import type { ConversationContextTurn } from "@/lib/providers/types";

type Tab = "home" | "today" | "history" | "settings";
type UIState = "idle" | "listening" | "processing" | "result" | "confirm";

interface ProviderStatus {
  sarvamConfigured: boolean;
  llmConfigured: boolean;
  providers?: Record<string, string>;
}

const DEMO_SCRIPT: Array<{
  label: string;
  text: string;
  lang: LangCode;
}> = [
  {
    label: "1. Telugu (Mango)",
    text: "నేను ఈవేళ మామిడి పండు తినొచ్చా?",
    lang: "te",
  },
  {
    label: "2. Hindi (Rice vs Chapati)",
    text: "चावल या चपाती – मेरे लिए कौन सा बेहतर है?",
    lang: "hi",
  },
  {
    label: "3. Uncertain Food (Confirm)",
    text: "mamido",
    lang: "te",
  },
  {
    label: "4. Safety Escalation",
    text: "मुझे सीने में दर्द है।",
    lang: "hi",
  },
  {
    label: "5. Unknown Food",
    text: "क्या मैं सिंघाड़ा खा सकता हूँ?",
    lang: "hi",
  },
];

export default function HomePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const [lang, setLang] = useState<LangCode>("en");
  const [tab, setTab] = useState<Tab>("home");
  const [uiState, setUiState] = useState<UIState>("idle");
  const [currentResult, setCurrentResult] = useState<RulesResult | null>(null);
  const [currentFoodName, setCurrentFoodName] = useState("");
  const [currentQuestion, setCurrentQuestion] = useState("");
  const [confirmOptions, setConfirmOptions] = useState<[FoodEntry, FoodEntry] | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [companionData, setCompanionData] = useState<CompanionData>({
    meals: [],
    readings: [],
    activities: [],
  });
  const [replayText, setReplayText] = useState("");

  const [demoMode, setDemoMode] = useState(false);
  const [demoRunning, setDemoRunning] = useState(false);
  const [autoReopenMic, setAutoReopenMic] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [statusNotice, setStatusNotice] = useState("");
  const [providerStatus, setProviderStatus] = useState<ProviderStatus>({
    sarvamConfigured: false,
    llmConfigured: false,
  });

  // Keep last 5 turns of context for follow-ups
  const contextRef = useRef<ConversationContextTurn[]>([]);
  const demoAbortRef = useRef(false);
  const startListeningRef = useRef<() => void>(() => {});

  const bcp47 = LANGUAGES.find((l) => l.code === lang)?.bcp47 || "en-IN";
  const { speak, stop, speaking, voiceAvailable } = useTTS(bcp47);

  // Load encrypted profile + companion diary + provider status + offline listener
  useEffect(() => {
    setCompanionData(loadCompanionData());
    loadProfile()
      .then((p) => {
        if (p) setProfile(p);
      })
      .catch(() => {})
      .finally(() => setProfileLoaded(true));

    fetch("/api/status")
      .then((r) => r.json())
      .then((s: ProviderStatus) => setProviderStatus(s))
      .catch(() => {});

    const updateOnline = () => {
      const offline = !navigator.onLine;
      setIsOffline(offline);
      if (offline) {
        setStatusNotice(t(lang, "offlineNotice"));
      } else {
        setStatusNotice("");
      }
    };
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  const speakWithOptionalReopen = useCallback(
    (text: string, rate = 0.85, reopenAfter = false) => {
      speak(text, rate, () => {
        if (reopenAfter && autoReopenMic && !demoAbortRef.current && !demoMode) {
          setTimeout(() => {
            startListeningRef.current();
          }, 350);
        }
      });
    },
    [speak, autoReopenMic, demoMode]
  );

  const processQuery = useCallback(
    async (text: string, overrideLang?: LangCode, allowMicReopen = true) => {
      const activeLang = overrideLang ?? lang;
      setUiState("processing");
      setCurrentQuestion(text);
      setConfirmOptions(null);

      let response = runDietPipeline(text, profile, activeLang, contextRef.current);

      // Optional LLM fallback for unknown foods when LLM_API_KEY is configured
      if (response.usedUnknownFood && providerStatus.llmConfigured && navigator.onLine) {
        try {
          const apiRes = await fetch("/api/reason", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              query: text,
              profile,
              lang: activeLang,
              context: contextRef.current,
            }),
          });
          if (apiRes.ok) {
            const llmData = await apiRes.json();
            if (llmData.result && !llmData.keyNotSet) {
              response = {
                kind: "verdict",
                intent: response.intent,
                foodName: llmData.foodName || text.slice(0, 30),
                result: llmData.result,
                spokenText: llmData.spokenText || llmData.result.reason,
              };
            }
          }
        } catch {
          // Keep deterministic unknown-food response
        }
      }

      if (response.kind === "language_switch" && response.switchToLang) {
        const nextLang = response.switchToLang;
        setLang(nextLang);
        setCurrentFoodName(LANGUAGES.find((l) => l.code === nextLang)?.label || nextLang);
        setCurrentResult({
          verdict: "safe",
          reason: response.spokenText,
          portion: "",
          alternatives: [],
          allergyAlert: false,
          safetyEscalation: false,
          unknownFood: false,
          rulesNotice: t(nextLang, "prototypeRulesNotice"),
        });
        setReplayText(response.spokenText);
        setUiState("result");
        speakWithOptionalReopen(response.spokenText, 0.85, false);
        return;
      }

      if (response.kind === "confirm" && response.confirmOptions) {
        setConfirmOptions(response.confirmOptions);
        setReplayText(response.spokenText);
        setUiState("confirm");
        speakWithOptionalReopen(response.spokenText, 0.85, false);
        return;
      }

      if (response.result) {
        setCurrentResult(response.result);
        setCurrentFoodName(response.foodName);
        setReplayText(response.spokenText);
        setUiState("result");

        // Persist companion logs (meals, health readings, activities)
        const now = Date.now();
        const dateKey = getTodayKey();
        if (response.kind === "meal_log" && response.mealLog) {
          setCompanionData((prev) => {
            const next: CompanionData = {
              ...prev,
              meals: [
                ...prev.meals,
                {
                  id: String(now),
                  timestamp: now,
                  dateKey,
                  slot: response.mealLog!.slot,
                  items: response.mealLog!.items,
                  rawText: text,
                  balanceTip: response.mealLog!.balanceTip,
                },
              ],
            };
            saveCompanionData(next);
            return next;
          });
        } else if (response.kind === "health_reading" && response.healthReading) {
          setCompanionData((prev) => {
            const next: CompanionData = {
              ...prev,
              readings: [
                ...prev.readings,
                {
                  id: String(now),
                  timestamp: now,
                  dateKey,
                  ...response.healthReading!,
                  rawText: text,
                },
              ],
            };
            saveCompanionData(next);
            return next;
          });
        } else if (response.kind === "activity_log" && response.activityLog) {
          setCompanionData((prev) => {
            const next: CompanionData = {
              ...prev,
              activities: [
                ...prev.activities,
                {
                  id: String(now),
                  timestamp: now,
                  dateKey,
                  ...response.activityLog!,
                  rawText: text,
                },
              ],
            };
            saveCompanionData(next);
            return next;
          });
        }

        // Save history & 5-turn context (skip context update on safety escalation)
        const item: HistoryItem = {
          id: String(Date.now()),
          question: text,
          foodName: response.foodName || t(activeLang, "safetyEscalation"),
          result: response.result,
          timestamp: Date.now(),
        };
        setHistory((h) => [...h.slice(-49), item]);

        if (!response.result.safetyEscalation && !response.result.unknownFood) {
          contextRef.current = [
            ...contextRef.current.slice(-4),
            {
              question: text,
              foodName: response.foodName,
              verdict: response.result.verdict,
              portion: response.result.portion,
            },
          ];
        }

        const shouldReopen =
          allowMicReopen &&
          !response.result.safetyEscalation &&
          autoReopenMic &&
          !demoMode;
        speakWithOptionalReopen(response.spokenText, 0.85, shouldReopen);
      }
    },
    [lang, profile, providerStatus.llmConfigured, speakWithOptionalReopen, autoReopenMic, demoMode]
  );

  const handleLowConfidence = useCallback(() => {
    const msg = t(lang, "lowConfidence");
    setStatusNotice(msg);
    setUiState("idle");
    speakWithOptionalReopen(msg, 0.85, true);
  }, [lang, speakWithOptionalReopen]);

  const handleSilencePrompt = useCallback(() => {
    const msg = t(lang, "silencePrompt");
    setStatusNotice(msg);
    speak(msg, 0.85);
  }, [lang, speak]);

  const { state: speechState, startListening, stopListening } = useSpeech({
    bcp47,
    onFinalTranscript: (text) => {
      setStatusNotice("");
      processQuery(text, undefined, true);
    },
    onLowConfidence: handleLowConfidence,
    onSilencePrompt: handleSilencePrompt,
  });

  startListeningRef.current = startListening;

  // Speak error notices clearly when mic is denied
  useEffect(() => {
    if (speechState.error === "mic_denied") {
      const msg = t(lang, "micDenied");
      setStatusNotice(msg);
      speak(msg, 0.85);
    }
  }, [speechState.error, lang, speak]);

  const handleMicClick = () => {
    setStatusNotice("");
    if (speechState.listening) {
      stopListening();
      setUiState("idle");
    } else {
      stop();
      setCurrentQuestion("");
      setUiState("listening");
      startListening();
    }
  };

  const handleConfirmFood = (food: FoodEntry) => {
    setConfirmOptions(null);
    const result = evaluateFood(food.id, profile, lang);
    const foodName = food.names[lang] || food.names.en;
    const spoken = t(lang, "speakAnswer", {
      food: foodName,
      verdict: t(lang, result.verdict),
      reason: result.reason,
      portion: result.portion,
    });
    setCurrentResult(result);
    setCurrentFoodName(foodName);
    setReplayText(spoken);
    setUiState("result");
    setHistory((h) => [
      ...h.slice(-49),
      {
        id: String(Date.now()),
        question: currentQuestion || foodName,
        foodName,
        result,
        timestamp: Date.now(),
      },
    ]);
    contextRef.current = [
      ...contextRef.current.slice(-4),
      {
        question: currentQuestion || foodName,
        foodName,
        verdict: result.verdict,
        portion: result.portion,
      },
    ];
    speakWithOptionalReopen(spoken, 0.85, !demoMode);
  };

  const handleSelectDemoProfile = async (demo: UserProfile) => {
    const toSave = { ...demo, consentGiven: true, updatedAt: Date.now() };
    await saveProfile(toSave).catch(() => {});
    setProfile(toSave);
    setStatusNotice("");
  };

  const handleDeleteData = async () => {
    await deleteProfile().catch(() => {});
    clearCompanionData();
    setCompanionData({ meals: [], readings: [], activities: [] });
    setProfile(null);
    setHistory([]);
    setCurrentResult(null);
    setCurrentQuestion("");
    contextRef.current = [];
    setUiState("idle");
    setTab("home");
  };

  const runDemoSequence = async () => {
    demoAbortRef.current = false;
    setDemoRunning(true);
    if (!profile) {
      await handleSelectDemoProfile(DEMO_PROFILES[0]);
    }
    for (const step of DEMO_SCRIPT) {
      if (demoAbortRef.current) break;
      setLang(step.lang);
      await processQuery(step.text, step.lang, false);
      await new Promise((r) => setTimeout(r, 2600));
    }
    setDemoRunning(false);
  };

  const handleRunDemoStep = async (step: (typeof DEMO_SCRIPT)[number]) => {
    demoAbortRef.current = true;
    setDemoRunning(false);
    if (!profile) {
      await handleSelectDemoProfile(DEMO_PROFILES[0]);
    }
    setLang(step.lang);
    await processQuery(step.text, step.lang, false);
  };

  if (showOnboarding) {
    return (
      <OnboardingFlow
        lang={lang}
        onChangeLang={setLang}
        llmConfigured={providerStatus.llmConfigured}
        onComplete={async (newProfile) => {
          await saveProfile(newProfile).catch(() => {});
          setProfile(newProfile);
          setShowOnboarding(false);
        }}
      />
    );
  }

  const micDenied = speechState.error === "mic_denied";

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 max-w-md mx-auto shadow-sm">
      {/* Header */}
      <header className="bg-brand px-4 py-3 flex items-center justify-between shadow">
        <div className="flex items-center gap-2">
          <span className="text-2xl" aria-hidden="true">
            🫘
          </span>
          <span className="text-white font-bold text-lg">{t(lang, "appName")}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const next = !demoMode;
              setDemoMode(next);
              if (!next) {
                demoAbortRef.current = true;
                setDemoRunning(false);
                stop();
              }
            }}
            className={`text-xs px-2.5 py-1 rounded-lg font-bold transition-colors ${
              demoMode ? "bg-white text-brand" : "bg-white/20 text-white hover:bg-white/30"
            }`}
          >
            {demoMode ? t(lang, "demoOn") : t(lang, "demoMode")}
          </button>
          <select
            aria-label={t(lang, "language")}
            value={lang}
            onChange={(e) => setLang(e.target.value as LangCode)}
            className="bg-white/20 text-white text-sm rounded-lg px-2 py-1 border-0 cursor-pointer font-semibold"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} className="text-gray-900">
                {l.label}
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* Short safety disclaimer */}
      <div className="bg-amber-50 border-b border-amber-200 px-3 py-1.5 text-xs text-amber-900 text-center font-medium">
        {t(lang, "disclaimer")}
      </div>

      {/* Offline / key status notice */}
      {isOffline && (
        <div className="bg-yellow-100 border-b border-yellow-300 px-3 py-1.5 text-xs text-yellow-900 text-center font-semibold">
          {t(lang, "offlineNotice")}
        </div>
      )}

      {/* Navigation Tabs */}
      <nav className="flex border-b border-gray-200 bg-white">
        {(["home", "today", "history", "settings"] as Tab[]).map((tabName) => {
          const todayCount = companionData.meals.filter(
            (m) => m.dateKey === getTodayKey()
          ).length;
          return (
            <button
              key={tabName}
              onClick={() => setTab(tabName)}
              className={`flex-1 py-3 text-xs font-bold transition-colors ${
                tab === tabName
                  ? "border-b-2 border-brand text-brand"
                  : "text-gray-500 hover:text-gray-800"
              }`}
            >
              {tabName === "home"
                ? "🎙 Voice"
                : tabName === "today"
                ? `🍽 Today (${todayCount})`
                : tabName === "history"
                ? `${t(lang, "history")} (${history.length})`
                : t(lang, "settings")}
            </button>
          );
        })}
      </nav>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto pb-8">
        {tab === "home" && (
          <div className="flex flex-col items-center pt-4">
            {/* First-screen profile quick picker OR active profile chip */}
            {profileLoaded && !profile ? (
              <div className="w-full px-4 mb-3">
                <div className="p-3 bg-white rounded-2xl border border-orange-200 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-gray-700">
                      {t(lang, "selectProfile")}
                    </span>
                    <button
                      onClick={() => setShowOnboarding(true)}
                      className="text-xs font-bold text-brand underline"
                    >
                      + {t(lang, "profile")}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DEMO_PROFILES.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => handleSelectDemoProfile(p)}
                        className="p-2 rounded-xl border border-gray-200 hover:border-brand hover:bg-orange-50 text-left transition-colors"
                      >
                        <div className="font-bold text-xs text-gray-900 truncate">{p.name}</div>
                        <div className="text-[11px] text-gray-600 truncate">
                          {p.labs.hba1c
                            ? `HbA1c ${p.labs.hba1c}`
                            : p.labs.bp
                            ? `BP ${p.labs.bp}`
                            : `LDL ${p.labs.ldl}`}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : profile ? (
              <div className="w-full px-4 mb-2 flex items-center justify-between">
                <span className="text-xs px-3 py-1 rounded-full bg-orange-100 text-orange-900 font-semibold">
                  {profile.name} ·{" "}
                  {profile.conditions.map((c) => t(lang, c)).join(", ")}
                  {profile.allergies.length > 0 ? ` · ⚠️ ${profile.allergies[0]}` : ""}
                </span>
                <button
                  onClick={() => setShowOnboarding(true)}
                  className="text-xs text-brand font-semibold underline"
                >
                  {t(lang, "editProfile")}
                </button>
              </div>
            ) : null}

            {/* Demo Mode Panel */}
            {demoMode && (
              <div className="w-full px-4 mb-3">
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-900">
                      {t(lang, "demoMode")} (Telugu &amp; Hindi)
                    </span>
                    <button
                      onClick={runDemoSequence}
                      disabled={demoRunning}
                      className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {demoRunning ? t(lang, "processing") : `▶ ${t(lang, "runDemo")}`}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DEMO_SCRIPT.map((step, i) => (
                      <button
                        key={i}
                        onClick={() => handleRunDemoStep(step)}
                        className="text-xs px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-900 font-medium hover:bg-indigo-100"
                      >
                        {step.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Central Large Mic Button */}
            <div className="mt-4">
              <MicButton
                listening={speechState.listening}
                onClick={handleMicClick}
                disabled={micDenied}
                label={t(lang, "tapToSpeak")}
              />
            </div>

            <p className="mt-3 text-gray-700 font-semibold text-base">
              {speechState.listening
                ? t(lang, "listening")
                : uiState === "processing"
                ? t(lang, "processing")
                : t(lang, "tapToSpeak")}
            </p>

            {/* Spoken/visible errors & notices */}
            {!voiceAvailable && (
              <p className="mt-2 text-xs text-amber-700 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 text-center mx-4">
                {t(lang, "noVoice")}
              </p>
            )}
            {micDenied && (
              <p className="mt-2 text-xs text-red-700 bg-red-50 px-3 py-1.5 rounded-xl border border-red-200 text-center mx-4">
                {t(lang, "micDenied")}
              </p>
            )}
            {statusNotice && !micDenied && (
              <p className="mt-2 text-xs text-blue-800 bg-blue-50 px-3 py-1.5 rounded-xl border border-blue-200 text-center mx-4">
                {statusNotice}
              </p>
            )}

            <div className="w-full">
              <TranscriptDisplay
                interim={speechState.interimTranscript}
                final={currentQuestion ? `"${currentQuestion}"` : ""}
                processing={uiState === "processing"}
              />
            </div>

            {uiState === "confirm" && confirmOptions && (
              <div className="w-full">
                <ConfirmFood
                  options={confirmOptions}
                  lang={lang}
                  onSelect={handleConfirmFood}
                />
              </div>
            )}

            {uiState === "result" && currentResult && (
              <div className="w-full">
                <VerdictCard
                  result={currentResult}
                  foodName={currentFoodName}
                  lang={lang}
                  speaking={speaking}
                  onReplay={() => {
                    stop();
                    speakWithOptionalReopen(replayText, 0.85, false);
                  }}
                  onSlower={() => {
                    stop();
                    speakWithOptionalReopen(replayText, 0.7, false);
                  }}
                />
              </div>
            )}

            <div className="w-full mt-2">
              <TextInput
                lang={lang}
                onSubmit={(txt) => processQuery(txt, undefined, false)}
                disabled={speechState.listening || uiState === "processing"}
              />
            </div>

            {/* Voice-first example chips */}
            {uiState === "idle" && (
              <div className="w-full px-4 mt-3">
                <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wide mb-1.5">
                  Try saying
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Can I eat mango?",
                    "I had 3 idlis and sambar for breakfast",
                    "My fasting sugar is 148",
                    "I walked for 20 minutes",
                    "What can I snack on?",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => processQuery(prompt, undefined, false)}
                      className="text-xs px-2.5 py-1 rounded-full bg-white border border-gray-200 text-gray-700 hover:border-brand hover:bg-orange-50 transition-colors"
                    >
                      &ldquo;{prompt}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "today" && (
          <TodayDiaryView
            data={companionData}
            lang={lang}
            onSpeakSummary={(txt) => {
              stop();
              speakWithOptionalReopen(txt, 0.85, false);
            }}
            onRemoveMeal={(id) => {
              setCompanionData((prev) => {
                const next: CompanionData = {
                  ...prev,
                  meals: prev.meals.filter((m) => m.id !== id),
                };
                saveCompanionData(next);
                return next;
              });
            }}
            onQuickPrompt={(prompt) => {
              setTab("home");
              processQuery(prompt, undefined, false);
            }}
          />
        )}

        {tab === "history" && (
          <HistoryView
            items={history}
            lang={lang}
            onSelect={(item) => {
              setCurrentResult(item.result);
              setCurrentFoodName(item.foodName);
              setCurrentQuestion(item.question);
              setReplayText(
                `${item.foodName}: ${t(lang, item.result.verdict)}. ${item.result.reason}`
              );
              setTab("home");
              setUiState("result");
            }}
          />
        )}

        {tab === "settings" && (
          <div className="p-4 space-y-4">
            <h2 className="text-xl font-bold text-gray-900">{t(lang, "settings")}</h2>

            {/* Profile Card */}
            <div className="p-4 bg-white rounded-2xl border border-gray-200 space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-bold text-gray-900">{t(lang, "profile")}</p>
                <button
                  onClick={() => setShowOnboarding(true)}
                  className="text-xs font-bold text-brand underline"
                >
                  {t(lang, "editProfile")}
                </button>
              </div>
              {profile ? (
                <div className="text-sm text-gray-700 space-y-1">
                  <p className="font-semibold">{profile.name}</p>
                  <p>
                    {profile.conditions.map((c) => t(lang, c)).join(", ") || "None"}
                  </p>
                  {profile.medications.length > 0 && (
                    <p className="text-xs text-gray-600">
                      {t(lang, "profileMeds")}: {profile.medications.join(", ")}
                    </p>
                  )}
                  <p className="text-xs text-gray-600">
                    {[
                      profile.labs.hba1c && `HbA1c ${profile.labs.hba1c}`,
                      profile.labs.fastingSugar && `Sugar ${profile.labs.fastingSugar}`,
                      profile.labs.bp && `BP ${profile.labs.bp}`,
                      profile.labs.ldl && `LDL ${profile.labs.ldl}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {profile.allergies.length > 0 && (
                    <p className="text-xs text-red-700 font-semibold">
                      {t(lang, "profileAllergies")}: {profile.allergies.join(", ")}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-amber-700">{t(lang, "profileMissing")}</p>
              )}
            </div>

            {/* Language Selector */}
            <div className="p-4 bg-white rounded-2xl border border-gray-200">
              <p className="font-bold mb-2 text-gray-900">{t(lang, "language")}</p>
              <div className="grid grid-cols-2 gap-2">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    onClick={() => setLang(l.code)}
                    className={`py-2 px-3 rounded-xl border-2 font-semibold text-sm transition-colors ${
                      lang === l.code
                        ? "border-brand bg-brand text-white"
                        : "border-gray-200 bg-white text-gray-800"
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mic auto-reopen toggle */}
            <div className="p-4 bg-white rounded-2xl border border-gray-200 flex items-center justify-between">
              <span className="text-sm font-semibold text-gray-800">
                {autoReopenMic ? t(lang, "autoReopenOn") : t(lang, "autoReopenOff")}
              </span>
              <button
                onClick={() => setAutoReopenMic((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                  autoReopenMic ? "bg-brand text-white" : "bg-gray-200 text-gray-700"
                }`}
              >
                {autoReopenMic ? "ON" : "OFF"}
              </button>
            </div>

            {/* Optional Providers Status (always shows key not set when keyless) */}
            <div className="p-4 bg-white rounded-2xl border border-gray-200 space-y-2">
              <p className="font-bold text-gray-900 text-sm">{t(lang, "optionalProviders")}</p>
              <div className="text-xs flex justify-between items-center">
                <span className="text-gray-700">{t(lang, "sarvamStatus")}</span>
                <span
                  className={`px-2 py-0.5 rounded-full font-semibold ${
                    providerStatus.sarvamConfigured
                      ? "bg-green-100 text-green-800"
                      : "bg-gray-100 text-gray-700"
                  }`}
                >
                  {providerStatus.sarvamConfigured
                    ? t(lang, "keyActive")
                    : t(lang, "keyNotSetShort")}
                </span>
              </div>
              <div className="text-xs flex justify-between items-center">
                <span className="text-gray-700">{t(lang, "llmStatus")}</span>
                <span
                  className={`px-2 py-0.5 rounded-full font-semibold ${
                    providerStatus.llmConfigured
                      ? "bg-green-100 text-green-800"
                      : "bg-gray-100 text-gray-700"
                  }`}
                >
                  {providerStatus.llmConfigured
                    ? t(lang, "keyActive")
                    : t(lang, "keyNotSetShort")}
                </span>
              </div>
            </div>

            {/* Delete My Data */}
            <button
              onClick={handleDeleteData}
              className="w-full py-3 rounded-2xl border-2 border-red-300 text-red-700 font-bold hover:bg-red-50 transition-colors"
            >
              {t(lang, "deleteData")}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
