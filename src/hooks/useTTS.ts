"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type TtsProviderUsed = "sarvam" | "browser" | null;

/**
 * Strip Markdown formatting, bullet symbols, and excessive whitespace
 * so TTS speaks naturally without reading formatting characters aloud.
 */
export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/^\s*[-*•●▪]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/[|]/g, ", ")
    .replace(/\n{2,}/g, ". ")
    .replace(/\n/g, ", ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function base64ToBlobUrl(base64: string, mime: string): string {
  const byteChars = atob(base64);
  const byteNums = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNums[i] = byteChars.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNums);
  const blob = new Blob([byteArray], { type: mime });
  return URL.createObjectURL(blob);
}

export function useTTS(bcp47: string) {
  const [speaking, setSpeaking] = useState(false);
  const [voiceAvailable, setVoiceAvailable] = useState(true);
  const [activeProvider, setActiveProvider] = useState<TtsProviderUsed>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const rateRef = useRef(0.95);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const checkVoices = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      setVoiceAvailable(false);
      return;
    }
    const list = window.speechSynthesis.getVoices();
    voicesRef.current = list;
    if (list.length === 0) return;
    const langPrefix = bcp47.split("-")[0].toLowerCase();
    const match = list.some(
      (v) =>
        v.lang.toLowerCase() === bcp47.toLowerCase() ||
        v.lang.toLowerCase().startsWith(langPrefix)
    );
    setVoiceAvailable(match);
  }, [bcp47]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      setVoiceAvailable(true);
      return;
    }
    checkVoices();
    const synth = window.speechSynthesis;
    synth.addEventListener?.("voiceschanged", checkVoices);
    return () => {
      synth.removeEventListener?.("voiceschanged", checkVoices);
    };
  }, [checkVoices]);

  const stop = useCallback(() => {
    requestIdRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current.src = "";
      } catch {
        // ignore
      }
      audioRef.current = null;
    }
    if (activeBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      } catch {
        // ignore
      }
      activeBlobUrlRef.current = null;
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const speakWithBrowser = useCallback(
    (cleanedText: string, targetLang: string, rate: number, onEnd?: () => void) => {
      if (typeof window === "undefined" || !window.speechSynthesis) {
        setVoiceAvailable(false);
        setSpeaking(false);
        onEnd?.();
        return;
      }
      window.speechSynthesis.cancel();

      const voices = window.speechSynthesis.getVoices();
      const langPrefix = targetLang.split("-")[0].toLowerCase();
      const exact = voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase());
      const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
      const chosenVoice = exact || prefix;

      if (voices.length > 0 && !chosenVoice) {
        setVoiceAvailable(false);
      } else if (chosenVoice) {
        setVoiceAvailable(true);
      }

      const utt = new SpeechSynthesisUtterance(cleanedText);
      utt.lang = targetLang;
      utt.rate = rate;
      utt.pitch = 1;
      if (chosenVoice) {
        utt.voice = chosenVoice;
      }

      setActiveProvider("browser");
      utt.onstart = () => setSpeaking(true);
      utt.onend = () => {
        setSpeaking(false);
        onEnd?.();
      };
      utt.onerror = () => {
        setSpeaking(false);
        onEnd?.();
      };

      console.info("[TTS] Using device browser voice:", chosenVoice?.name || "default");
      window.speechSynthesis.speak(utt);
    },
    []
  );

  const speak = useCallback(
    async (text: string, rate?: number, onEnd?: () => void, bcp47Override?: string) => {
      const cleaned = cleanTextForSpeech(text);
      if (!cleaned) {
        onEnd?.();
        return;
      }

      stop();
      const myReqId = requestIdRef.current;
      const targetLang = bcp47Override || bcp47;
      const pace = rate ?? rateRef.current;
      setFallbackNotice(null);

      // ALWAYS try Sarvam Bulbul cloud TTS first when online
      if (typeof navigator !== "undefined" && navigator.onLine) {
        const controller = new AbortController();
        abortRef.current = controller;
        setSpeaking(true);

        try {
          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: cleaned,
              languageCode: targetLang,
              pace,
            }),
            signal: controller.signal,
          });

          if (myReqId !== requestIdRef.current) return;

          if (res.ok) {
            const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
            if (data.audioBase64) {
              const mime = data.mimeType || "audio/wav";
              const blobUrl = base64ToBlobUrl(data.audioBase64, mime);
              activeBlobUrlRef.current = blobUrl;

              const audio = new Audio(blobUrl);
              audioRef.current = audio;
              setActiveProvider("sarvam");
              setVoiceAvailable(true);

              audio.onended = () => {
                if (myReqId !== requestIdRef.current) return;
                audioRef.current = null;
                setSpeaking(false);
                onEnd?.();
              };

              audio.onerror = (e) => {
                if (myReqId !== requestIdRef.current) return;
                console.warn("[TTS] Sarvam audio playback failed; falling back to device voice:", e);
                audioRef.current = null;
                setFallbackNotice("Sarvam audio playback failed; using device voice.");
                speakWithBrowser(cleaned, targetLang, pace, onEnd);
              };

              console.info("[TTS] Playing natural Sarvam Bulbul voice for:", targetLang);
              await audio.play();
              return;
            }
          } else if (res.status !== 501) {
            console.warn("[TTS] Sarvam TTS returned status:", res.status);
            setFallbackNotice("Cloud voice unavailable; using device voice.");
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
          if (myReqId !== requestIdRef.current) return;
          console.warn("[TTS] Cloud voice failed; using device voice:", err);
          setFallbackNotice("Cloud voice unavailable; using device voice.");
        }
      }

      if (myReqId !== requestIdRef.current) return;
      speakWithBrowser(cleaned, targetLang, pace, onEnd);
    },
    [bcp47, speakWithBrowser, stop]
  );

  const setRate = useCallback((r: number) => {
    rateRef.current = r;
  }, []);

  return {
    speak,
    stop,
    speaking,
    voiceAvailable,
    activeProvider,
    fallbackNotice,
    setRate,
  };
}
