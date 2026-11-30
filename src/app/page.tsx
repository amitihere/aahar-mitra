"use client";
import React, { useState, useCallback, useEffect, useRef } from "react";
import {
  Mic,
  Apple,
  History as HistoryIcon,
  Settings as SettingsIcon,
  UserRound,
  Play,
  Square,
  X,
  Info,
  WifiOff,
  RotateCcw,
  MessageCircle,
  FileText,
  Activity,
  HeartPulse,
  Droplets,
  Volume2,
} from "lucide-react";
import { detectIndicBcp47 } from "@/lib/languageDetector";
import { isHealthRecordsEnabled } from "@/features/health-records/featureFlag"; // [health-records]
import RecordsTab from "@/features/health-records/ui/RecordsTab"; // [health-records]
import { clearAllHealthDocuments } from "@/features/health-records/application/recordsStore"; // [health-records]
import { runDemoSampleReportFlow } from "@/features/health-records/application/demoHelper"; // [health-records]
import { useSpeech } from "@/hooks/useSpeech";
import { useTTS } from "@/hooks/useTTS";
import BrandLogo from "@/components/BrandLogo";
import MicButton from "@/components/MicButton";
import TranscriptDisplay from "@/components/TranscriptDisplay";
import VerdictCard from "@/components/VerdictCard";
import MealCard from "@/components/MealCard";
import QuantityCard from "@/components/QuantityCard";
import PairingCard from "@/components/PairingCard";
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
  MealSlot,
  loadCompanionData,
  saveCompanionData,
  clearCompanionData,
  getTodayKey,
} from "@/lib/companionStore";
import {
  ConversationState,
  createEmptyConversationState,
  loadConversationState,
  saveConversationState,
  clearConversationState,
} from "@/lib/conversationState";
import { runDietPipeline } from "@/lib/dietEngine";
import type { MealPlanResult, QuantityGuidance, PairingGuidance } from "@/lib/mealPlanner";
import { evaluateFood, RulesResult } from "@/lib/rulesEngine";
import type { FoodEntry } from "@/lib/foodDb";
import type { ConversationContextTurn } from "@/lib/providers/types";

type Tab = "home" | "today" | "records" | "history" | "settings"; // [health-records] added "records"
type LangMode = "auto" | "te" | "en";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  kind:
    | "text"
    | "verdict"
    | "meal_plan"
    | "quantity"
    | "pairing"
    | "meal_clarify"
    | "chat"
    | "clarify"
    | "confirm";
  lang: LangCode;
  text: string;
  romanizedText?: string;
  foodName?: string;
  result?: RulesResult;
  mealPlan?: MealPlanResult;
  activeOptionIndex?: number;
  quantityGuidance?: QuantityGuidance;
  pairingGuidance?: PairingGuidance;
  mealClarifySlots?: MealSlot[];
  suggestions?: FoodEntry[];
  confirmOptions?: [FoodEntry, FoodEntry];
  sourceDocId?: string; // [health-records]
  replayText?: string;
}

interface ProviderStatus {
  sarvamConfigured: boolean;
  llmConfigured: boolean;
}

const DEMO_SCRIPT: Array<{
  label: string;
  text: string;
}> = [
  { label: "1. Meal (EN)", text: "what to eat for dinner" },
  { label: "2. Quantity (EN)", text: "how many chapatis for dinner" },
  { label: "3. Pairing (EN)", text: "with which curry?" },
  { label: "4. Meal (Tanglish)", text: "dinner ki em tinali" },
  { label: "5. Greeting (Tanglish)", text: "ela unnav" },
];

export default function HomePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const [langMode, setLangMode] = useState<LangMode>("auto");
  const [uiLang, setUiLang] = useState<LangCode>("en");
  const [speechLang, setSpeechLang] = useState<LangCode>("en");
  const [showTeRom, setShowTeRom] = useState(true);

  const [tab, setTab] = useState<Tab>("home");
  const [processing, setProcessing] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [companionData, setCompanionData] = useState<CompanionData>({
    meals: [],
    readings: [],
    activities: [],
  });
  const [recordsNav, setRecordsNav] = useState<{
    openDocId?: string | null;
    openCaptureMode?: "camera" | "upload" | "sample" | null;
  }>({}); // [health-records]

  const [demoMode, setDemoMode] = useState(false);
  const [demoRunning, setDemoRunning] = useState(false);
  const [autoReopenMic, setAutoReopenMic] = useState(false);
  const [showDisclaimer, setShowDisclaimer] = useState(true);
  const [showNoVoiceNotice, setShowNoVoiceNotice] = useState(true);
  const [lowConfRetryLang, setLowConfRetryLang] = useState<LangCode | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [statusNotice, setStatusNotice] = useState("");
  const [providerStatus, setProviderStatus] = useState<ProviderStatus>({
    sarvamConfigured: false,
    llmConfigured: false,
  });

  const contextRef = useRef<ConversationContextTurn[]>([]);
  const convStateRef = useRef<ConversationState>(createEmptyConversationState("en"));
  const demoAbortRef = useRef(false);
  const startListeningRef = useRef<() => void>(() => {});
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const speechBcp47 = speechLang === "te" ? "te-IN" : "en-IN";
  const uiBcp47 = uiLang === "te" ? "te-IN" : "en-IN";

  const {
    speak,
    stop,
    speaking,
    voiceAvailable,
    fallbackNotice: ttsFallbackNotice,
  } = useTTS(uiBcp47);
  const processingRef = useRef(false);

  useEffect(() => {
    setCompanionData(loadCompanionData());
    convStateRef.current = loadConversationState("en");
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

    const updateOnline = () => setIsOffline(!navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, processing]);

  const handleModeChange = (mode: LangMode) => {
    setLangMode(mode);
    if (mode !== "auto") {
      setUiLang(mode);
      setSpeechLang(mode);
    }
  };

  const speakMessage = useCallback(
    (text: string, targetLang: LangCode, rate = 0.92, reopenAfter = false) => {
      const fallbackBcp47 = targetLang === "te" ? "te-IN" : "en-IN";
      const targetBcp47 = detectIndicBcp47(text, fallbackBcp47);
      speak(
        text,
        rate,
        () => {
          if (reopenAfter && autoReopenMic && !demoAbortRef.current && !demoMode) {
            setTimeout(() => {
              startListeningRef.current();
            }, 350);
          }
        },
        targetBcp47
      );
    },
    [speak, autoReopenMic, demoMode]
  );

  const processQuery = useCallback(
    async (text: string, allowMicReopen = true) => {
      const cleaned = text.trim();
      if (!cleaned || processingRef.current) return;

      processingRef.current = true;
      setProcessing(true);
      setLowConfRetryLang(null);
      setStatusNotice("");

      try {
        const forcedLang = langMode === "auto" ? undefined : langMode;
        const prevLang = uiLang;

        // Append user bubble immediately
        const userMsgId = `u-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          { id: userMsgId, role: "user", kind: "text", lang: prevLang, text: cleaned },
        ]);

        const avoidedIds = new Set(
          history.filter((h) => h.result.verdict === "avoid").map((h) => h.foodName.toLowerCase())
        );

        let response = runDietPipeline(
          cleaned,
          profile,
          forcedLang ?? uiLang,
          contextRef.current,
          prevLang,
          convStateRef.current,
          companionData,
          avoidedIds
        );

        // Force UI/reply language if user explicitly selected తెలుగు or English in header pill
        if (forcedLang && response.kind !== "language_switch" && response.replyLang !== forcedLang) {
          response = runDietPipeline(
            cleaned,
            profile,
            forcedLang,
            contextRef.current,
            forcedLang,
            convStateRef.current,
            companionData,
            avoidedIds
          );
        }

        convStateRef.current = response.updatedState;
        saveConversationState(response.updatedState);

        const replyLang: LangCode =
          response.kind === "language_switch" && response.switchToLang
            ? response.switchToLang
            : forcedLang ?? response.replyLang;

        if (langMode === "auto") {
          setUiLang(replyLang);
          setSpeechLang(replyLang);
        }
        if (response.intent.detectedScript === "te-rom") {
          setShowTeRom(true);
        }

        // Conversational AI upgrade via /api/chat when LLM_API_KEY is configured
        const isSafetyOrRedirect =
          response.intent.intent === "safety_escalation" ||
          response.intent.intent === "non_diet";
        const shouldUseConversationalChat =
          !isSafetyOrRedirect &&
          (response.usedUnknownFood ||
            response.kind === "clarify" ||
            response.kind === "chat") &&
          providerStatus.llmConfigured &&
          navigator.onLine;

        if (shouldUseConversationalChat) {
          try {
            const chatRes = await fetch("/api/chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                message: cleaned,
                lang: detectIndicBcp47(cleaned, replyLang === "te" ? "te-IN" : "en-IN"),
                profile,
                history: contextRef.current,
                rulesSummary: response.usedUnknownFood ? undefined : response.spokenText,
              }),
            });
            if (chatRes.ok) {
              const chatData = (await chatRes.json()) as {
                keyNotSet?: boolean;
                reply?: string;
              };
              if (!chatData.keyNotSet && chatData.reply) {
                response = {
                  ...response,
                  kind: "chat",
                  spokenText: chatData.reply,
                };
              }
            }
          } catch {
            // keep deterministic response on network/LLM error
          }
        }

        const assistantId = `a-${Date.now()}`;

        if (response.kind === "language_switch" && response.switchToLang) {
          const nextLang = response.switchToLang;
          setLangMode(nextLang);
          setUiLang(nextLang);
          setSpeechLang(nextLang);
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              kind: "chat",
              lang: nextLang,
              text: response.spokenText,
              romanizedText: response.romanizedText,
              replayText: response.spokenText,
            },
          ]);
          speakMessage(response.spokenText, nextLang, 0.85, false);
          return;
        }

        if (response.kind === "meal_plan" && response.mealPlan) {
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              kind: "meal_plan",
              lang: replyLang,
              text: response.spokenText,
              romanizedText: response.romanizedText,
              mealPlan: response.mealPlan,
              activeOptionIndex: response.activeOptionIndex ?? 0,
              sourceDocId: response.sourceDocId,
              replayText: response.spokenText,
            },
          ]);
          speakMessage(response.spokenText, replyLang, 0.85, allowMicReopen);
          return;
        }

        if (response.kind === "quantity" && response.quantityGuidance) {
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              kind: "quantity",
              lang: replyLang,
              text: response.spokenText,
              romanizedText: response.romanizedText,
              quantityGuidance: response.quantityGuidance,
              replayText: response.spokenText,
            },
          ]);
          speakMessage(response.spokenText, replyLang, 0.85, allowMicReopen);
          return;
        }

        if (response.kind === "pairing" && response.pairingGuidance) {
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              kind: "pairing",
              lang: replyLang,
              text: response.spokenText,
              romanizedText: response.romanizedText,
              pairingGuidance: response.pairingGuidance,
              replayText: response.spokenText,
            },
          ]);
          speakMessage(response.spokenText, replyLang, 0.85, allowMicReopen);
          return;
        }

        if (response.kind === "meal_clarify" && response.mealClarifySlots) {
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              kind: "meal_clarify",
              lang: replyLang,
              text: response.spokenText,
              romanizedText: response.romanizedText,
              mealClarifySlots: response.mealClarifySlots,
              replayText: response.spokenText,
            },
          ]);
          speakMessage(response.spokenText, replyLang, 0.85, false);
          return;
        }

        if (response.kind === "chat") {
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              kind: "chat",
              lang: replyLang,
              text: response.spokenText,
              romanizedText: response.romanizedText,
              replayText: response.spokenText,
            },
          ]);
          if (response.navigateToRecords && isHealthRecordsEnabled()) {
            setRecordsNav({ openCaptureMode: "upload" });
            setTab("records");
          }
          speakMessage(response.spokenText, replyLang, 0.85, allowMicReopen);
          return;
        }

        if (response.kind === "clarify") {
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              kind: "clarify",
              lang: replyLang,
              text: response.spokenText,
              romanizedText: response.romanizedText,
              suggestions: response.clarifySuggestions,
              replayText: response.spokenText,
            },
          ]);
          speakMessage(response.spokenText, replyLang, 0.85, false);
          return;
        }

        if (response.kind === "confirm" && response.confirmOptions) {
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              kind: "confirm",
              lang: replyLang,
              text: response.spokenText,
              confirmOptions: response.confirmOptions,
              replayText: response.spokenText,
            },
          ]);
          speakMessage(response.spokenText, replyLang, 0.85, false);
          return;
        }

        if (response.result) {
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              kind: "verdict",
              lang: replyLang,
              text: response.spokenText,
              romanizedText: response.romanizedText,
              foodName: response.foodName,
              result: response.result,
              replayText: response.spokenText,
            },
          ]);

          // Persist companion logs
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
                    rawText: cleaned,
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
                    rawText: cleaned,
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
                    rawText: cleaned,
                  },
                ],
              };
              saveCompanionData(next);
              return next;
            });
          }

          const item: HistoryItem = {
            id: String(now),
            question: cleaned,
            foodName: response.foodName || t(replyLang, "safetyEscalation"),
            result: response.result,
            timestamp: now,
          };
          setHistory((h) => [...h.slice(-49), item]);

          if (!response.result.safetyEscalation && !response.result.unknownFood) {
            contextRef.current = [
              ...contextRef.current.slice(-4),
              {
                question: cleaned,
                foodName: response.foodName,
                verdict: response.result.verdict,
                portion: response.result.portion,
              },
            ];
          }

          const shouldReopen =
            allowMicReopen && !response.result.safetyEscalation && autoReopenMic && !demoMode;
          speakMessage(response.spokenText, replyLang, 0.85, shouldReopen);
        }
      } catch (err) {
        console.error("[processQuery error]", err);
      } finally {
        processingRef.current = false;
        setProcessing(false);
      }
    },
    [langMode, uiLang, profile, providerStatus.llmConfigured, speakMessage, autoReopenMic, demoMode]
  );

  const handleLowConfidence = useCallback(() => {
    const other: LangCode = speechLang === "te" ? "en" : "te";
    setLowConfRetryLang(other);
    setStatusNotice(t(uiLang, "lowConfidence"));
  }, [speechLang, uiLang]);

  const handleSilencePrompt = useCallback(() => {
    const msg = t(uiLang, "silencePrompt");
    setStatusNotice(msg);
    speakMessage(msg, uiLang, 0.85, false);
  }, [uiLang, speakMessage]);

  const {
    state: speechState,
    startListening,
    stopListening,
    cancelRecording,
    confirmTranscript,
    setReviewTranscript,
  } = useSpeech({
    bcp47: speechBcp47,
    autoSubmit: true,
    onFinalTranscript: (text) => {
      setStatusNotice("");
      setLowConfRetryLang(null);
      processQuery(text, true);
    },
    onLowConfidence: handleLowConfidence,
    onSilencePrompt: handleSilencePrompt,
  });

  startListeningRef.current = startListening;

  useEffect(() => {
    if (speechState.error === "mic_denied") {
      const msg = t(uiLang, "micDenied");
      setStatusNotice(msg);
      speakMessage(msg, uiLang, 0.9, false);
    }
  }, [speechState.error, uiLang, speakMessage]);

  const handleMicClick = () => {
    setStatusNotice("");
    setLowConfRetryLang(null);
    if (speechState.mode === "recording") {
      stopListening();
    } else if (speechState.mode === "idle") {
      stop();
      startListening();
    }
  };

  const handleRetryOtherLang = () => {
    if (!lowConfRetryLang) return;
    setSpeechLang(lowConfRetryLang);
    setLowConfRetryLang(null);
    setStatusNotice("");
    setTimeout(() => startListeningRef.current(), 100);
  };

  const handleConfirmFood = (msgId: string, food: FoodEntry) => {
    const result = evaluateFood(food.id, profile, uiLang);
    const foodName = food.names[uiLang] || food.names.en;
    const spoken = t(uiLang, "speakAnswer", {
      food: foodName,
      verdict: t(uiLang, result.verdict),
      reason: result.reason,
      portion: result.portion,
    });

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              kind: "verdict",
              foodName,
              result,
              text: spoken,
              replayText: spoken,
              confirmOptions: undefined,
            }
          : m
      )
    );

    const now = Date.now();
    setHistory((h) => [
      ...h.slice(-49),
      { id: String(now), question: foodName, foodName, result, timestamp: now },
    ]);
    contextRef.current = [
      ...contextRef.current.slice(-4),
      {
        question: foodName,
        foodName,
        verdict: result.verdict,
        portion: result.portion,
      },
    ];
    speakMessage(spoken, uiLang, 0.85, !demoMode);
  };

  const handleSelectDemoProfile = async (demo: UserProfile) => {
    const toSave = { ...demo, consentGiven: true, updatedAt: Date.now() };
    await saveProfile(toSave).catch(() => {});
    setProfile(toSave);
    setStatusNotice("");
  };

  const handleDeleteData = async () => {
    await deleteProfile().catch(() => {});
    await clearAllHealthDocuments().catch(() => {}); // [health-records]
    clearCompanionData();
    clearConversationState();
    convStateRef.current = createEmptyConversationState(uiLang);
    setCompanionData({ meals: [], readings: [], activities: [] });
    setProfile(null);
    setHistory([]);
    setMessages([]);
    contextRef.current = [];
    setTab("home");
  };

  const runDemoSequence = async () => {
    demoAbortRef.current = false;
    setDemoRunning(true);
    let activeProfile = profile;
    if (!activeProfile) {
      activeProfile = { ...DEMO_PROFILES[0], consentGiven: true, updatedAt: Date.now() };
      await handleSelectDemoProfile(DEMO_PROFILES[0]);
    }
    if (isHealthRecordsEnabled() && !demoAbortRef.current) {
      setTab("records");
      await new Promise((r) => setTimeout(r, 900));
      activeProfile = await runDemoSampleReportFlow(activeProfile);
      setProfile(activeProfile);
      await new Promise((r) => setTimeout(r, 1100));
      setTab("home");
    }
    for (const step of DEMO_SCRIPT) {
      if (demoAbortRef.current) break;
      await processQuery(step.text, false);
      await new Promise((r) => setTimeout(r, 2400));
    }
    setDemoRunning(false);
  };

  if (showOnboarding) {
    return (
      <OnboardingFlow
        lang={uiLang}
        onChangeLang={(next) => {
          setUiLang(next);
          setSpeechLang(next);
          setLangMode(next);
        }}
        llmConfigured={providerStatus.llmConfigured}
        onCancel={() => setShowOnboarding(false)}
        onComplete={async (newProfile) => {
          await saveProfile(newProfile).catch(() => {});
          setProfile(newProfile);
          setShowOnboarding(false);
        }}
      />
    );
  }

  const micDenied = speechState.error === "mic_denied";
  const todayDate = getTodayKey();
  const todayMealsCount = companionData.meals.filter((m) => m.dateKey === todayDate).length;

  const stateLabel =
    speechState.mode === "recording"
      ? t(uiLang, "listening")
      : speechState.mode === "processing"
      ? "Transcribing…"
      : speechState.mode === "review"
      ? "Review & Send"
      : processing
      ? t(uiLang, "thinking")
      : speaking
      ? t(uiLang, "speaking")
      : t(uiLang, "tapToSpeak");

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] w-full max-w-xl mx-auto sm:shadow-xl sm:border-x sm:border-[var(--border-subtle)]">
      {/* Compact Frosted Header */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md text-[var(--text)] border-b border-[var(--border-subtle)] px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo className="w-8 h-8 flex-shrink-0 text-[var(--brand)]" />
          <span className="font-bold text-base text-[var(--text)] truncate">
            {t(uiLang, "appName")}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {/* 3-way Language Pill: Auto | తెలుగు | English */}
          <div
            role="group"
            aria-label={t(uiLang, "language")}
            className="flex items-center bg-[var(--surface-2)] border border-[var(--border)] rounded-full p-0.5 text-xs font-bold"
          >
            {(
              [
                { key: "auto", label: t(uiLang, "modeAuto") },
                { key: "te", label: "తెలుగు" },
                { key: "en", label: "English" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleModeChange(opt.key)}
                className={`px-2.5 py-1 rounded-full transition ${
                  langMode === opt.key
                    ? "bg-[var(--brand)] text-white shadow-sm"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !demoMode;
              setDemoMode(next);
              if (!next) {
                demoAbortRef.current = true;
                setDemoRunning(false);
                stop();
              }
            }}
            title={t(uiLang, "demoMode")}
            aria-label={t(uiLang, "demoMode")}
            className={`w-9 h-9 rounded-full flex items-center justify-center border transition ${
              demoMode
                ? "bg-[var(--brand)] border-[var(--brand)] text-white"
                : "bg-[var(--surface-2)] border-[var(--border)] text-[var(--text)] hover:border-[var(--brand)]"
            }`}
          >
            {demoMode ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Slim Dismissible Disclaimer */}
      {showDisclaimer && (
        <div className="bg-[var(--surface-2)] border-b border-[var(--border)] px-3.5 py-1.5 flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5 min-w-0">
            <Info className="w-3.5 h-3.5 text-[var(--brand)] flex-shrink-0" strokeWidth={2} />
            <span className="truncate">{t(uiLang, "disclaimer")}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowDisclaimer(false)}
            aria-label={t(uiLang, "dismiss")}
            className="p-1 text-[var(--muted)] hover:text-[var(--text)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isOffline && (
        <div className="bg-[var(--limit)]/15 border-b border-[var(--limit)]/40 px-3 py-1.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--text)]">
          <WifiOff className="w-3.5 h-3.5 text-[var(--limit)]" strokeWidth={2} />
          <span>{t(uiLang, "offlineNotice")}</span>
        </div>
      )}

      {/* Main Scrollable Content */}
      <main className="flex-1 flex flex-col overflow-y-auto">
        {tab === "home" && (
          <div className="flex-1 flex flex-col justify-between">
            {/* Top Profile Chip / Quick Demo Selector */}
            <div className="px-4 pt-3 space-y-2.5">
              {profileLoaded && !profile ? (
                <div className="p-3.5 hm-card">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-[var(--text)]">
                      {t(uiLang, "selectProfile")}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowOnboarding(true)}
                      className="text-xs font-bold text-[var(--brand)] underline"
                    >
                      + {t(uiLang, "profile")}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {DEMO_PROFILES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectDemoProfile(p)}
                        className="min-h-[56px] p-2.5 rounded-xl border border-[var(--border)] hover:border-[var(--brand)] bg-[var(--surface-2)] text-left transition"
                      >
                        <div className="font-bold text-xs text-[var(--text)] truncate">
                          {p.name}
                        </div>
                        <div className="text-xs text-[var(--muted)] truncate">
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
              ) : profile ? (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 hm-card">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center flex-shrink-0">
                      <UserRound className="w-4 h-4" strokeWidth={2} />
                    </div>
                    <span className="text-sm font-semibold text-[var(--text)] truncate">
                      {profile.name} · {profile.conditions.map((c) => t(uiLang, c)).join(", ")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOnboarding(true)}
                    className="text-xs font-bold text-[var(--brand)] px-2.5 py-1 rounded-lg bg-[var(--brand-soft)] hover:border-[var(--brand-secondary)] border border-transparent flex-shrink-0 transition"
                  >
                    {t(uiLang, "changeProfile")}
                  </button>
                </div>
              ) : null}

              {/* Demo Mode Bar */}
              {demoMode && (
                <div className="p-3.5 hm-card border-[var(--brand-secondary)]/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--brand)]">
                      {t(uiLang, "demoMode")}
                    </span>
                    <button
                      type="button"
                      onClick={runDemoSequence}
                      disabled={demoRunning}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-xs font-bold disabled:opacity-45 transition"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{demoRunning ? t(uiLang, "thinking") : t(uiLang, "runDemo")}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DEMO_SCRIPT.map((step, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          demoAbortRef.current = true;
                          setDemoRunning(false);
                          if (!profile) handleSelectDemoProfile(DEMO_PROFILES[0]);
                          processQuery(step.text, false);
                        }}
                        className="text-xs px-2.5 py-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] font-medium hover:border-[var(--brand)] transition"
                      >
                        {step.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Voice not installed dismissible notice */}
              {!voiceAvailable && uiLang === "te" && showNoVoiceNotice && (
                <div className="p-2.5 rounded-xl bg-[var(--limit)]/10 border border-[var(--limit)]/40 flex items-center justify-between gap-2 text-xs text-[var(--text)]">
                  <span>{t(uiLang, "noVoice")}</span>
                  <button
                    type="button"
                    onClick={() => setShowNoVoiceNotice(false)}
                    aria-label={t(uiLang, "dismiss")}
                    className="p-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Conversation Thread */}
            <div className="flex-1 px-4 py-3 space-y-3">
              {messages.length === 0 ? (
                <div className="p-5 sm:p-6 hm-card rounded-3xl text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center mx-auto">
                    <MessageCircle className="w-6 h-6" strokeWidth={2} />
                  </div>
                  <div>
                    <h2 className="font-bold text-lg text-[var(--text)]">
                      {t(uiLang, "emptyTitle")}
                    </h2>
                    <p className="text-sm text-[var(--muted)] mt-0.5">
                      {t(uiLang, "emptySubtitle")}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    {(["exQ1", "exQ2", "exQ3"] as const).map((key) => {
                      const q = t(uiLang, key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => processQuery(q, false)}
                          className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] text-sm font-semibold text-[var(--text)] hover:border-[var(--brand)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand-hover)] transition"
                        >
                          {q}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                messages.map((m) =>
                  m.role === "user" ? (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[82%] px-4 py-2.5 rounded-2xl rounded-br-sm bg-[var(--brand)] text-white text-base font-medium shadow-sm">
                        {m.text}
                      </div>
                    </div>
                  ) : m.kind === "meal_plan" && m.mealPlan ? (
                    <div key={m.id} className="max-w-[98%]">
                      <MealCard
                        plan={m.mealPlan}
                        initialIndex={m.activeOptionIndex ?? 0}
                        lang={m.lang}
                        romanizedText={m.romanizedText}
                        showRomanized={showTeRom}
                        speaking={speaking}
                        sourceDocId={m.sourceDocId}
                        onOpenDocument={(docId) => {
                          setRecordsNav({ openDocId: docId });
                          setTab("records");
                        }}
                        onSelectMealSlot={(slot) => processQuery(`what to eat for ${slot}`, false)}
                        onLogOption={(idx) => {
                          convStateRef.current = {
                            ...convStateRef.current,
                            activeOptionIndex: idx,
                          };
                          processQuery("I'll have this", false);
                        }}
                        onRefine={(q) => processQuery(q, false)}
                        onReplay={(idx) => {
                          const opt = m.mealPlan!.options[idx];
                          const txt = opt
                            ? `${opt.title}. ${opt.reason}`
                            : m.replayText || m.text;
                          stop();
                          speakMessage(txt, m.lang, 0.85, false);
                        }}
                        onSlower={(idx) => {
                          const opt = m.mealPlan!.options[idx];
                          const txt = opt
                            ? `${opt.title}. ${opt.reason}`
                            : m.replayText || m.text;
                          stop();
                          speakMessage(txt, m.lang, 0.7, false);
                        }}
                      />
                    </div>
                  ) : m.kind === "quantity" && m.quantityGuidance ? (
                    <div key={m.id} className="max-w-[96%]">
                      <QuantityCard
                        guidance={m.quantityGuidance}
                        lang={m.lang}
                        showRomanized={showTeRom}
                        speaking={speaking}
                        onReplay={() => {
                          stop();
                          speakMessage(m.replayText || m.text, m.lang, 0.85, false);
                        }}
                        onSlower={() => {
                          stop();
                          speakMessage(m.replayText || m.text, m.lang, 0.7, false);
                        }}
                      />
                    </div>
                  ) : m.kind === "pairing" && m.pairingGuidance ? (
                    <div key={m.id} className="max-w-[96%]">
                      <PairingCard
                        guidance={m.pairingGuidance}
                        lang={m.lang}
                        showRomanized={showTeRom}
                        speaking={speaking}
                        onReplay={() => {
                          stop();
                          speakMessage(m.replayText || m.text, m.lang, 0.85, false);
                        }}
                        onSlower={() => {
                          stop();
                          speakMessage(m.replayText || m.text, m.lang, 0.7, false);
                        }}
                      />
                    </div>
                  ) : m.kind === "verdict" && m.result ? (
                    <div key={m.id} className="max-w-[96%]">
                      <VerdictCard
                        result={m.result}
                        foodName={m.foodName || ""}
                        lang={m.lang}
                        romanizedText={m.romanizedText}
                        showRomanized={showTeRom}
                        speaking={speaking}
                        onReplay={() => {
                          stop();
                          speakMessage(m.replayText || m.text, m.lang, 0.85, false);
                        }}
                        onSlower={() => {
                          stop();
                          speakMessage(m.replayText || m.text, m.lang, 0.7, false);
                        }}
                        onSelectAlternative={(altName) => processQuery(altName, false)}
                        onAskQuantity={() => processQuery("how many?", false)}
                        onAskPairing={() => processQuery("with which curry?", false)}
                        onOpenDocument={(docId) => {
                          setRecordsNav({ openDocId: docId });
                          setTab("records");
                        }}
                        onOpenRecords={() => setTab("records")}
                      />
                    </div>
                  ) : m.kind === "confirm" && m.confirmOptions ? (
                    <div key={m.id} className="max-w-[94%]">
                      <ConfirmFood
                        options={m.confirmOptions}
                        lang={m.lang}
                        onSelect={(food) => handleConfirmFood(m.id, food)}
                      />
                    </div>
                  ) : (
                    <div key={m.id} className="flex justify-start">
                      <div className="max-w-[88%] p-4 rounded-2xl rounded-bl-sm bg-[var(--surface)] border border-[var(--border)] shadow-[var(--shadow)] space-y-2">
                        <p className="text-[19px] leading-relaxed text-[var(--text)]">{m.text}</p>
                        {showTeRom && m.romanizedText && (
                          <p className="text-sm italic text-[var(--muted)]">{m.romanizedText}</p>
                        )}
                        {m.kind === "meal_clarify" && m.mealClarifySlots && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {m.mealClarifySlots.map((slot) => {
                              const label =
                                slot === "breakfast"
                                  ? t(m.lang, "slotBreakfast")
                                  : slot === "lunch"
                                  ? t(m.lang, "slotLunch")
                                  : slot === "snack"
                                  ? t(m.lang, "slotSnack")
                                  : t(m.lang, "slotDinner");
                              return (
                                <button
                                  key={slot}
                                  type="button"
                                  onClick={() => processQuery(`what to eat for ${slot}`, false)}
                                  className="min-h-[44px] px-3.5 py-1.5 rounded-full bg-[var(--brand-soft)] border border-[var(--border)] text-sm font-semibold text-[var(--brand)] hover:border-[var(--brand-secondary)] transition"
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {m.kind === "clarify" && m.suggestions && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {m.suggestions.map((f) => {
                              const label = f.names[m.lang] || f.names.en;
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => processQuery(label, false)}
                                  className="min-h-[44px] px-3.5 py-1.5 rounded-full bg-[var(--brand-soft)] border border-[var(--border)] text-sm font-semibold text-[var(--brand)] hover:border-[var(--brand-secondary)] transition"
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              stop();
                              speakMessage(m.replayText || m.text, m.lang, 0.92, false);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:border-[var(--brand)] transition cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5 text-[var(--brand)]" />
                            <span>{t(m.lang, "replay")}</span>
                          </button>
                          {speaking && (
                            <button
                              type="button"
                              onClick={stop}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--avoid-soft)] border border-[var(--avoid)]/30 text-xs font-semibold text-[var(--avoid)] cursor-pointer"
                            >
                              <Square className="w-3 h-3 fill-current" />
                              <span>Stop</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                )
              )}

              <TranscriptDisplay
                mode={speechState.mode}
                interim={speechState.interimTranscript}
                transcript={speechState.transcript}
                processing={processing}
                error={speechState.error}
                provider={speechState.provider}
                onChangeTranscript={setReviewTranscript}
                onConfirm={() => confirmTranscript()}
                onCancel={cancelRecording}
              />

              <div ref={threadEndRef} />
            </div>

            {/* Mic + Speak-In Switch + Sticky Text Input */}
            <div className="px-4 pb-3 pt-3.5 space-y-3 bg-white/95 backdrop-blur-md rounded-t-3xl border-t border-[var(--border-subtle)] shadow-[0_-6px_24px_rgba(15,23,42,0.04)]">
              {(micDenied || statusNotice || ttsFallbackNotice) && (
                <div className="p-2.5 rounded-xl bg-[var(--avoid)]/10 border border-[var(--avoid)]/40 text-xs text-[var(--text)] flex items-center justify-between gap-2">
                  <span>{micDenied ? t(uiLang, "micDenied") : statusNotice || ttsFallbackNotice}</span>
                  {lowConfRetryLang && (
                    <button
                      type="button"
                      onClick={handleRetryOtherLang}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--brand)] text-white font-bold flex-shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        {t(uiLang, "tryOtherLang", {
                          lang: lowConfRetryLang === "te" ? "తెలుగు" : "English",
                        })}
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                {/* One-tap Speak-in switch */}
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[var(--muted)]">
                    {t(uiLang, "speakInLabel")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSpeechLang((s) => (s === "te" ? "en" : "te"))}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-bold text-[var(--text)] hover:border-[var(--brand)] transition"
                  >
                    {speechLang === "te" ? "తెలుగు" : "English"}
                  </button>
                </div>

                <div className="flex flex-col items-center">
                  <MicButton
                    mode={speechState.mode}
                    speaking={speaking}
                    onClick={handleMicClick}
                    onCancel={cancelRecording}
                    disabled={micDenied || processing}
                    label={t(uiLang, "tapToSpeak")}
                    durationSeconds={speechState.durationSeconds}
                    amplitudeBars={speechState.amplitudeBars}
                  />
                  <span className="mt-1.5 text-xs font-semibold text-[var(--muted)]">
                    {stateLabel}
                  </span>
                </div>

                <div className="w-20 flex justify-end">
                  {speaking && (
                    <button
                      type="button"
                      onClick={stop}
                      aria-label="Stop speaking"
                      className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--avoid-soft)] border border-[var(--avoid)]/30 text-xs font-bold text-[var(--avoid)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop</span>
                    </button>
                  )}
                </div>
              </div>

              <TextInput
                lang={uiLang}
                onSubmit={(txt) => processQuery(txt, false)}
                disabled={speechState.mode === "recording" || speechState.mode === "processing" || processing}
              />
            </div>
          </div>
        )}

        {tab === "today" && (
          <TodayDiaryView
            data={companionData}
            lang={uiLang}
            onSpeakSummary={(summary) => speakMessage(summary, uiLang, 0.85, false)}
            onRemoveMeal={(id) => {
              setCompanionData((prev) => {
                const next = { ...prev, meals: prev.meals.filter((m) => m.id !== id) };
                saveCompanionData(next);
                return next;
              });
            }}
            onQuickPrompt={(q) => {
              setTab("home");
              processQuery(q, false);
            }}
          />
        )}

        {isHealthRecordsEnabled() && tab === "records" && (
          <RecordsTab
            lang={uiLang}
            profile={profile}
            llmConfigured={providerStatus.llmConfigured}
            openDocId={recordsNav.openDocId}
            openCaptureMode={recordsNav.openCaptureMode}
            onClearExternalNav={() => setRecordsNav({})}
            onProfileUpdated={async (nextProfile) => {
              if (nextProfile) {
                await saveProfile(nextProfile).catch(() => {});
              }
              setProfile(nextProfile);
            }}
          />
        )}

        {tab === "history" && (
          <HistoryView
            items={history}
            lang={uiLang}
            onSelect={(item) => {
              setMessages((prev) => [
                ...prev,
                {
                  id: `hist-${Date.now()}`,
                  role: "assistant",
                  kind: "verdict",
                  lang: uiLang,
                  text: item.result.reason,
                  foodName: item.foodName,
                  result: item.result,
                  replayText: `${item.foodName}: ${t(uiLang, item.result.verdict)}. ${item.result.reason}`,
                },
              ]);
              setTab("home");
            }}
          />
        )}

        {tab === "settings" && (
          <div className="p-4 space-y-4">
            <h2 className="text-xl font-bold text-[var(--text)]">{t(uiLang, "settings")}</h2>

            <div className="hm-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-bold text-[var(--text)] flex items-center gap-2">
                  <UserRound className="w-4 h-4 text-[var(--brand)]" strokeWidth={2} />
                  <span>{t(uiLang, "profile")}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setShowOnboarding(true)}
                  className="text-xs font-bold text-[var(--brand)] underline"
                >
                  {t(uiLang, "editProfile")}
                </button>
              </div>
              {profile ? (
                <div className="text-sm text-[var(--text)] space-y-2.5">
                  <div>
                    <p className="font-semibold">{profile.name}</p>
                    <p className="text-[var(--muted)]">
                      {profile.conditions.map((c) => t(uiLang, c)).join(", ") || t(uiLang, "none")}
                    </p>
                  </div>
                  {(profile.labs.hba1c ||
                    profile.labs.fastingSugar ||
                    profile.labs.bp ||
                    profile.labs.ldl) && (
                    <div className="grid grid-cols-2 gap-2">
                      {profile.labs.hba1c && (
                        <div className="p-2.5 hm-card-subtle flex items-center gap-2">
                          <Activity className="w-4 h-4 text-[var(--brand)] flex-shrink-0" strokeWidth={2} />
                          <div>
                            <p className="text-xs text-[var(--muted)]">HbA1c</p>
                            <p className="text-sm font-bold text-[var(--text)]">{profile.labs.hba1c}%</p>
                          </div>
                        </div>
                      )}
                      {profile.labs.fastingSugar && (
                        <div className="p-2.5 hm-card-subtle flex items-center gap-2">
                          <Activity className="w-4 h-4 text-[var(--brand-secondary)] flex-shrink-0" strokeWidth={2} />
                          <div>
                            <p className="text-xs text-[var(--muted)]">{t(uiLang, "profileFastingSugar")}</p>
                            <p className="text-sm font-bold text-[var(--text)]">{profile.labs.fastingSugar} mg/dL</p>
                          </div>
                        </div>
                      )}
                      {profile.labs.bp && (
                        <div className="p-2.5 hm-card-subtle flex items-center gap-2">
                          <HeartPulse className="w-4 h-4 text-[var(--brand)] flex-shrink-0" strokeWidth={2} />
                          <div>
                            <p className="text-xs text-[var(--muted)]">BP</p>
                            <p className="text-sm font-bold text-[var(--text)]">{profile.labs.bp}</p>
                          </div>
                        </div>
                      )}
                      {profile.labs.ldl && (
                        <div className="p-2.5 hm-card-subtle flex items-center gap-2">
                          <Droplets className="w-4 h-4 text-[var(--info)] flex-shrink-0" strokeWidth={2} />
                          <div>
                            <p className="text-xs text-[var(--muted)]">LDL</p>
                            <p className="text-sm font-bold text-[var(--text)]">{profile.labs.ldl} mg/dL</p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {profile.allergies.length > 0 && (
                    <p className="text-xs text-[var(--avoid)] font-semibold">
                      {t(uiLang, "profileAllergies")}: {profile.allergies.join(", ")}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[var(--limit)] font-semibold">
                  {t(uiLang, "profileMissing")}
                </p>
              )}
            </div>

            <div className="hm-card p-4 space-y-2">
              <p className="font-bold text-[var(--text)]">{t(uiLang, "language")}</p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: "auto", label: t(uiLang, "modeAuto") },
                    { key: "te", label: "తెలుగు" },
                    { key: "en", label: "English" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleModeChange(opt.key)}
                    className={`min-h-[48px] py-2 px-3 rounded-xl border-2 font-bold text-sm transition ${
                      langMode === opt.key
                        ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--brand-secondary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="hm-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--text)]">
                  {t(uiLang, "showTeRomLabel")}
                </span>
                <button
                  type="button"
                  onClick={() => setShowTeRom((v) => !v)}
                  className={`min-w-[60px] min-h-[40px] px-3 py-1 rounded-xl text-xs font-bold transition ${
                    showTeRom
                      ? "bg-[var(--brand)] text-white"
                      : "bg-[var(--surface-2)] text-[var(--muted)] border border-[var(--border)]"
                  }`}
                >
                  {showTeRom ? "ON" : "OFF"}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--text)]">
                  {autoReopenMic ? t(uiLang, "autoReopenOn") : t(uiLang, "autoReopenOff")}
                </span>
                <button
                  type="button"
                  onClick={() => setAutoReopenMic((v) => !v)}
                  className={`min-w-[60px] min-h-[40px] px-3 py-1 rounded-xl text-xs font-bold transition ${
                    autoReopenMic
                      ? "bg-[var(--brand)] text-white"
                      : "bg-[var(--surface-2)] text-[var(--muted)] border border-[var(--border)]"
                  }`}
                >
                  {autoReopenMic ? "ON" : "OFF"}
                </button>
              </div>
            </div>

            <div className="hm-card p-4 space-y-2">
              <p className="font-bold text-[var(--text)] text-sm">
                {t(uiLang, "optionalProviders")}
              </p>
              <div className="text-xs flex justify-between items-center gap-2">
                <span className="text-[var(--muted)]">{t(uiLang, "sarvamStatus")}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-2)] border border-[var(--border-subtle)] text-[var(--text)] font-semibold">
                  {providerStatus.sarvamConfigured
                    ? t(uiLang, "keyActive")
                    : t(uiLang, "keyNotSetShort")}
                </span>
              </div>
              <div className="text-xs flex justify-between items-center gap-2">
                <span className="text-[var(--muted)]">{t(uiLang, "llmStatus")}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-2)] border border-[var(--border-subtle)] text-[var(--text)] font-semibold">
                  {providerStatus.llmConfigured
                    ? t(uiLang, "keyActive")
                    : t(uiLang, "keyNotSetShort")}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDeleteData}
              className="w-full min-h-[56px] py-3 rounded-2xl border-2 border-[var(--avoid)]/45 text-[var(--avoid)] font-bold hover:bg-[var(--avoid)]/10 transition"
            >
              {t(uiLang, "deleteData")}
            </button>
          </div>
        )}
      </main>

      {/* Bottom Tab Bar */}
      <nav
        aria-label="Primary"
        className={`safe-pb sticky bottom-0 z-30 bg-white/90 backdrop-blur-md border-t border-[var(--border-subtle)] grid ${
          isHealthRecordsEnabled() ? "grid-cols-5" : "grid-cols-4"
        }`}
      >
        {(
          [
            { key: "home", label: t(uiLang, "tabVoice"), Icon: Mic },
            {
              key: "today",
              label:
                todayMealsCount > 0
                  ? `${t(uiLang, "tabToday")} (${todayMealsCount})`
                  : t(uiLang, "tabToday"),
              Icon: Apple,
            },
            ...(isHealthRecordsEnabled()
              ? [{ key: "records" as const, label: t(uiLang, "tabRecords"), Icon: FileText }]
              : []),
            { key: "history", label: t(uiLang, "tabHistory"), Icon: HistoryIcon },
            { key: "settings", label: t(uiLang, "tabSettings"), Icon: SettingsIcon },
          ] as const
        ).map(({ key, label, Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`min-h-[60px] flex flex-col items-center justify-center gap-1 py-1.5 text-xs font-bold transition ${
                active ? "text-[var(--brand)]" : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              <span
                className={`px-3 py-1 rounded-full transition ${
                  active ? "bg-[var(--brand-soft)]" : ""
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? "stroke-[2.4]" : "stroke-[1.9]"}`} />
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
