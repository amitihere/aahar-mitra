"use client";
import { useState, useRef, useCallback, useEffect } from "react";

export interface SpeechState {
  listening: boolean;
  transcript: string;
  interimTranscript: string;
  error: string | null;
  supported: boolean;
  confidence: number;
}

interface UseSpeechOptions {
  bcp47: string;
  onFinalTranscript: (text: string, confidence: number) => void;
  onLowConfidence: () => void;
  onSilencePrompt: () => void;
}

export function useSpeech({
  bcp47,
  onFinalTranscript,
  onLowConfidence,
  onSilencePrompt,
}: UseSpeechOptions) {
  const [state, setState] = useState<SpeechState>({
    listening: false,
    transcript: "",
    interimTranscript: "",
    error: null,
    supported: false,
    confidence: 1,
  });

  const recRef = useRef<SpeechRecognition | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const secondTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gotResultRef = useRef(false);

  const callbacksRef = useRef({ onFinalTranscript, onLowConfidence, onSilencePrompt });
  callbacksRef.current = { onFinalTranscript, onLowConfidence, onSilencePrompt };

  const clearTimers = useCallback(() => {
    if (silenceTimer.current) {
      clearTimeout(silenceTimer.current);
      silenceTimer.current = null;
    }
    if (secondTimer.current) {
      clearTimeout(secondTimer.current);
      secondTimer.current = null;
    }
  }, []);

  const releaseMicStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: typeof SpeechRecognition;
      webkitSpeechRecognition?: typeof SpeechRecognition;
    };
    if (win.SpeechRecognition || win.webkitSpeechRecognition) {
      setState((s) => ({ ...s, supported: true }));
    }
    return () => {
      clearTimers();
      releaseMicStream();
      try {
        recRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, [clearTimers, releaseMicStream]);

  const stopListening = useCallback(() => {
    clearTimers();
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    releaseMicStream();
    setState((s) => ({ ...s, listening: false }));
  }, [clearTimers, releaseMicStream]);

  const startListening = useCallback(async () => {
    const win = window as unknown as {
      SpeechRecognition?: typeof SpeechRecognition;
      webkitSpeechRecognition?: typeof SpeechRecognition;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setState((s) => ({ ...s, error: "mic_unsupported", listening: false }));
      return;
    }

    // Request mic with echoCancellation + noiseSuppression for noisy Indian homes
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;
      } catch (err) {
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setState((s) => ({ ...s, error: "mic_denied", listening: false }));
          return;
        }
      }
    }

    try {
      recRef.current?.abort();
    } catch {
      // ignore
    }

    const rec = new SR();
    rec.lang = bcp47;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 2;
    recRef.current = rec;
    gotResultRef.current = false;

    rec.onstart = () => {
      setState((s) => ({
        ...s,
        listening: true,
        error: null,
        interimTranscript: "",
      }));
      clearTimers();
      silenceTimer.current = setTimeout(() => {
        if (!gotResultRef.current) {
          callbacksRef.current.onSilencePrompt();
          secondTimer.current = setTimeout(() => {
            stopListening();
          }, 8000);
        }
      }, 8000);
    };

    rec.onresult = (e: SpeechRecognitionEvent) => {
      clearTimers();
      let interim = "";
      let final = "";
      let conf = 1;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          final += r[0].transcript;
          conf = typeof r[0].confidence === "number" && r[0].confidence > 0 ? r[0].confidence : 1;
        } else {
          interim += r[0].transcript;
        }
      }

      setState((s) => ({
        ...s,
        interimTranscript: interim,
        transcript: final ? final.trim() : s.transcript,
        confidence: conf,
      }));

      if (final) {
        gotResultRef.current = true;
        const cleaned = final.trim();
        if (cleaned.length < 2 || conf < 0.45) {
          callbacksRef.current.onLowConfidence();
          return;
        }
        callbacksRef.current.onFinalTranscript(cleaned, conf);
      }
    };

    rec.onerror = (e: SpeechRecognitionErrorEvent) => {
      clearTimers();
      releaseMicStream();
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setState((s) => ({ ...s, error: "mic_denied", listening: false }));
      } else if (e.error === "no-speech") {
        setState((s) => ({ ...s, listening: false }));
      } else {
        setState((s) => ({ ...s, error: e.error, listening: false }));
      }
    };

    rec.onend = () => {
      clearTimers();
      releaseMicStream();
      setState((s) => ({ ...s, listening: false, interimTranscript: "" }));
    };

    try {
      rec.start();
    } catch {
      releaseMicStream();
      setState((s) => ({ ...s, error: "mic_error", listening: false }));
    }
  }, [bcp47, clearTimers, releaseMicStream, stopListening]);

  return { state, startListening, stopListening };
}
