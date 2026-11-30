"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export function useTTS(bcp47: string) {
  const [speaking, setSpeaking] = useState(false);
  const [voiceAvailable, setVoiceAvailable] = useState(true);
  const rateRef = useRef(0.9);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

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
      setVoiceAvailable(false);
      return;
    }
    checkVoices();
    const synth = window.speechSynthesis;
    synth.addEventListener?.("voiceschanged", checkVoices);
    return () => {
      synth.removeEventListener?.("voiceschanged", checkVoices);
    };
  }, [checkVoices]);

  const speak = useCallback(
    (text: string, rate?: number, onEnd?: () => void, bcp47Override?: string) => {
      if (typeof window === "undefined" || !window.speechSynthesis) {
        setVoiceAvailable(false);
        onEnd?.();
        return;
      }
      window.speechSynthesis.cancel();

      const targetLang = bcp47Override || bcp47;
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

      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = targetLang;
      utt.rate = rate ?? rateRef.current;
      utt.pitch = 1;
      // Only assign utt.voice when it matches the target language so English voice never hijacks Telugu
      if (chosenVoice) {
        utt.voice = chosenVoice;
      }

      utt.onstart = () => setSpeaking(true);
      utt.onend = () => {
        setSpeaking(false);
        onEnd?.();
      };
      utt.onerror = () => {
        setSpeaking(false);
        onEnd?.();
      };

      window.speechSynthesis.speak(utt);
    },
    [bcp47]
  );

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const setRate = useCallback((r: number) => {
    rateRef.current = r;
  }, []);

  return { speak, stop, speaking, voiceAvailable, setRate };
}
