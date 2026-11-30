"use client";
/**
 * useSpeech — Tap-to-start / tap-to-stop voice recording hook.
 *
 * Recording path (priority order):
 *   1. MediaRecorder → POST /api/stt (Sarvam saaras:v4 codemix) — when available & key set
 *   2. Browser webkitSpeechRecognition                           — keyless fallback
 *
 * Features:
 *   - Single tap starts recording, single tap stops it
 *   - Cancel recording without submitting
 *   - Recording duration timer (seconds)
 *   - Waveform amplitude via AnalyserNode
 *   - Transcript shown before submit; user can edit
 *   - Clear error messages: mic_denied, mic_unsupported, stt_error, timeout
 *   - Echo cancellation + noise suppression for noisy environments
 */

import { useState, useRef, useCallback, useEffect } from "react";

export type RecordingMode = "idle" | "recording" | "processing" | "review";

export interface SpeechState {
  mode: RecordingMode;
  /** Final or interim text shown to user */
  transcript: string;
  /** Live partial text from browser SR */
  interimTranscript: string;
  /** Provider that produced the transcript: "sarvam" | "browser" | null */
  provider: "sarvam" | "browser" | null;
  error: string | null;
  supported: boolean;
  confidence: number;
  /** Seconds elapsed since recording started */
  durationSeconds: number;
  /** 0–1 amplitude values for waveform bars (5 bars) */
  amplitudeBars: number[];
  /** Whether Sarvam STT endpoint is reachable (from /api/status) */
  sarvamAvailable: boolean;
}

interface UseSpeechOptions {
  /** BCP-47 language tag for browser SR fallback and Sarvam hint */
  bcp47: string;
  /** Called with final transcript text + confidence once ready */
  onFinalTranscript: (text: string, confidence: number, provider: "sarvam" | "browser") => void;
  onLowConfidence: () => void;
  onSilencePrompt: () => void;
  /** Whether to skip the review step and auto-submit immediately */
  autoSubmit?: boolean;
}

const SILENCE_TIMEOUT_MS = 10_000;
const MAX_RECORD_MS = 60_000;

export function useSpeech({
  bcp47,
  onFinalTranscript,
  onLowConfidence,
  onSilencePrompt,
  autoSubmit = false,
}: UseSpeechOptions) {
  const [state, setState] = useState<SpeechState>({
    mode: "idle",
    transcript: "",
    interimTranscript: "",
    provider: null,
    error: null,
    supported: false,
    confidence: 1,
    durationSeconds: 0,
    amplitudeBars: [0, 0, 0, 0, 0],
    sarvamAvailable: false,
  });

  // --- refs (never cause re-renders) ---
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const browserRecRef = useRef<SpeechRecognition | null>(null);
  const callbacksRef = useRef({ onFinalTranscript, onLowConfidence, onSilencePrompt });
  callbacksRef.current = { onFinalTranscript, onLowConfidence, onSilencePrompt };
  const modeRef = useRef<RecordingMode>("idle");
  const editedTranscriptRef = useRef<string>("");

  // ── helpers ──────────────────────────────────────────────────────────────

  const setMode = useCallback((m: RecordingMode) => {
    modeRef.current = m;
    setState((s) => ({ ...s, mode: m }));
  }, []);

  const clearTimers = useCallback(() => {
    if (durationIntervalRef.current) { clearInterval(durationIntervalRef.current); durationIntervalRef.current = null; }
    if (silenceTimerRef.current) { clearTimeout(silenceTimerRef.current); silenceTimerRef.current = null; }
    if (maxTimerRef.current) { clearTimeout(maxTimerRef.current); maxTimerRef.current = null; }
    if (animFrameRef.current) { cancelAnimationFrame(animFrameRef.current); animFrameRef.current = null; }
  }, []);

  const releaseMic = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    try { audioContextRef.current?.close(); } catch { /* ignore */ }
    audioContextRef.current = null;
    analyserRef.current = null;
    setState((s) => ({ ...s, amplitudeBars: [0, 0, 0, 0, 0], durationSeconds: 0 }));
  }, []);

  const startDurationTimer = useCallback(() => {
    let secs = 0;
    durationIntervalRef.current = setInterval(() => {
      secs++;
      setState((s) => ({ ...s, durationSeconds: secs }));
    }, 1000);
  }, []);

  const startWaveform = useCallback((stream: MediaStream) => {
    try {
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      audioContextRef.current = ctx;
      analyserRef.current = analyser;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const NUM_BARS = 5;
      const SMOOTHING = 0.6;
      let prev = [0, 0, 0, 0, 0];

      const tick = () => {
        analyser.getByteFrequencyData(data);
        const step = Math.floor(data.length / NUM_BARS);
        const bars = Array.from({ length: NUM_BARS }, (_, i) => {
          const raw = data[i * step] / 255;
          const smoothed = prev[i] * SMOOTHING + raw * (1 - SMOOTHING);
          prev[i] = smoothed;
          return smoothed;
        });
        setState((s) => ({ ...s, amplitudeBars: bars }));
        animFrameRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // AnalyserNode not available — ignore (Safari private mode etc.)
    }
  }, []);

  // ── check support & sarvam status on mount ───────────────────────────────

  useEffect(() => {
    const hasMediaRecorder = typeof MediaRecorder !== "undefined";
    const hasSR = !!(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );
    setState((s) => ({ ...s, supported: hasMediaRecorder || hasSR }));

    // Check /api/status to see if Sarvam key is set
    fetch("/api/status")
      .then((r) => r.json())
      .then((s: { sarvamConfigured?: boolean }) => {
        setState((st) => ({ ...st, sarvamAvailable: !!s.sarvamConfigured }));
      })
      .catch(() => {});
  }, []);

  // ── cleanup on unmount ───────────────────────────────────────────────────

  useEffect(() => {
    return () => {
      clearTimers();
      releaseMic();
      mediaRecorderRef.current?.stop();
      browserRecRef.current?.abort();
    };
  }, [clearTimers, releaseMic]);

  // ── SARVAM path: MediaRecorder → /api/stt ───────────────────────────────

  const startSarvamRecording = useCallback(
    async (stream: MediaStream) => {
      chunksRef.current = [];

      // Prefer webm/opus; fallback to whatever the browser supports
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"]
        .find((m) => MediaRecorder.isTypeSupported(m)) ?? "";

      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : {});
      mediaRecorderRef.current = rec;

      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      rec.onstop = async () => {
        clearTimers();
        releaseMic();

        if (modeRef.current === "idle") {
          // Cancelled — discard audio
          setState((s) => ({ ...s, transcript: "", interimTranscript: "", mode: "idle", error: null }));
          return;
        }

        setMode("processing");
        const cleanMime = (mimeType || "audio/webm").split(";")[0].trim().toLowerCase();
        const blob = new Blob(chunksRef.current, { type: cleanMime || "audio/webm" });

        if (blob.size < 1000) {
          // Too short — treat as silence
          setMode("idle");
          setState((s) => ({ ...s, error: "no_speech" }));
          return;
        }

        try {
          const ext = (mimeType || "").includes("mp4")
            ? "mp4"
            : (mimeType || "").includes("ogg")
            ? "ogg"
            : "webm";
          const form = new FormData();
          form.append("file", blob, `recording.${ext}`);
          form.append("languageCode", bcp47);

          const res = await fetch("/api/stt", { method: "POST", body: form });
          const data = (await res.json()) as {
            transcript?: string;
            confidence?: number;
            error?: string;
            message?: string;
          };

          if (!res.ok || data.error) {
            throw new Error(data.message || data.error || "stt_error");
          }

          const transcript = (data.transcript ?? "").trim();
          if (!transcript) {
            setMode("idle");
            setState((s) => ({ ...s, error: "no_speech" }));
            return;
          }

          editedTranscriptRef.current = transcript;
          setState((s) => ({
            ...s,
            transcript,
            confidence: data.confidence ?? 0.9,
            provider: "sarvam",
            interimTranscript: "",
          }));

          if (autoSubmit) {
            setMode("idle");
            callbacksRef.current.onFinalTranscript(transcript, data.confidence ?? 0.9, "sarvam");
          } else {
            setMode("review");
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "stt_error";
          console.warn("[STT] Sarvam STT failed; will use browser speech recognition on next attempt:", msg);
          setMode("idle");
          setState((s) => ({ ...s, error: msg, sarvamAvailable: false }));
        }
      };

      rec.start(250); // collect chunks every 250ms
      setMode("recording");
      startDurationTimer();
      startWaveform(stream);

      // Silence detection: if user goes quiet for SILENCE_TIMEOUT_MS, auto-stop
      silenceTimerRef.current = setTimeout(() => {
        if (modeRef.current === "recording") {
          callbacksRef.current.onSilencePrompt();
        }
      }, SILENCE_TIMEOUT_MS);

      // Hard max 60s
      maxTimerRef.current = setTimeout(() => {
        if (modeRef.current === "recording") {
          rec.stop();
        }
      }, MAX_RECORD_MS);
    },
    [bcp47, autoSubmit, clearTimers, releaseMic, setMode, startDurationTimer, startWaveform]
  );

  // ── BROWSER SR fallback path ─────────────────────────────────────────────

  const startBrowserSR = useCallback(
    (stream: MediaStream) => {
      const win = window as unknown as Record<string, typeof SpeechRecognition | undefined>;
      const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!SR) {
        releaseMic();
        setMode("idle");
        setState((s) => ({ ...s, error: "mic_unsupported" }));
        return;
      }

      const rec = new SR();
      rec.lang = bcp47;
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 2;
      browserRecRef.current = rec;

      rec.onstart = () => {
        setMode("recording");
        startDurationTimer();
        startWaveform(stream);

        silenceTimerRef.current = setTimeout(() => {
          if (modeRef.current === "recording") {
            callbacksRef.current.onSilencePrompt();
          }
        }, SILENCE_TIMEOUT_MS);
      };

      rec.onresult = (e: SpeechRecognitionEvent) => {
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
          const cleaned = final.trim();
          editedTranscriptRef.current = cleaned;

          if (cleaned.length < 2 || conf < 0.45) {
            callbacksRef.current.onLowConfidence();
            clearTimers();
            releaseMic();
            setMode("idle");
            return;
          }

          clearTimers();
          releaseMic();

          if (autoSubmit) {
            setMode("idle");
            callbacksRef.current.onFinalTranscript(cleaned, conf, "browser");
          } else {
            setState((s) => ({ ...s, provider: "browser" }));
            setMode("review");
          }
        }
      };

      rec.onerror = (e: SpeechRecognitionErrorEvent) => {
        clearTimers();
        releaseMic();
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          setState((s) => ({ ...s, error: "mic_denied", mode: "idle" }));
        } else if (e.error === "no-speech") {
          setState((s) => ({ ...s, mode: "idle", error: "no_speech" }));
        } else {
          setState((s) => ({ ...s, error: e.error, mode: "idle" }));
        }
        modeRef.current = "idle";
      };

      rec.onend = () => {
        clearTimers();
        releaseMic();
        if (modeRef.current === "recording") {
          setMode("idle");
        }
      };

      try {
        rec.start();
      } catch {
        releaseMic();
        setState((s) => ({ ...s, error: "mic_error", mode: "idle" }));
        modeRef.current = "idle";
      }
    },
    [bcp47, autoSubmit, clearTimers, releaseMic, setMode, startDurationTimer, startWaveform]
  );

  // ── public API ───────────────────────────────────────────────────────────

  /** Start recording. If already recording, calls stopListening() instead. */
  const startListening = useCallback(async () => {
    if (modeRef.current === "recording") {
      // Tap again = stop
      if (mediaRecorderRef.current?.state === "recording") {
        mediaRecorderRef.current.stop();
      } else {
        browserRecRef.current?.stop();
      }
      return;
    }

    setState((s) => ({
      ...s,
      error: null,
      transcript: "",
      interimTranscript: "",
      amplitudeBars: [0, 0, 0, 0, 0],
      durationSeconds: 0,
    }));

    if (typeof MediaRecorder === "undefined" && !((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition)) {
      setState((s) => ({ ...s, error: "mic_unsupported" }));
      return;
    }

    // Always request media stream (for waveform + MediaRecorder)
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setState((s) => ({ ...s, error: "mic_denied" }));
      } else {
        setState((s) => ({ ...s, error: "mic_error" }));
      }
      return;
    }

    // Use Sarvam path when MediaRecorder is available AND key is set
    if (typeof MediaRecorder !== "undefined" && state.sarvamAvailable) {
      await startSarvamRecording(stream);
    } else {
      // Browser SR fallback (no key, or MediaRecorder not available)
      startBrowserSR(stream);
    }
  }, [state.sarvamAvailable, startSarvamRecording, startBrowserSR]);

  /** Stop recording early (tap while recording) */
  const stopListening = useCallback(() => {
    if (modeRef.current !== "recording") return;
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    } else {
      browserRecRef.current?.stop();
    }
    clearTimers();
    releaseMic();
  }, [clearTimers, releaseMic]);

  /** Cancel recording — discard audio, go back to idle */
  const cancelRecording = useCallback(() => {
    // Set mode idle BEFORE stopping so onstop handler knows it was a cancel
    modeRef.current = "idle";
    setState((s) => ({
      ...s,
      mode: "idle",
      transcript: "",
      interimTranscript: "",
      error: null,
      amplitudeBars: [0, 0, 0, 0, 0],
      durationSeconds: 0,
    }));
    clearTimers();
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    browserRecRef.current?.abort();
    releaseMic();
  }, [clearTimers, releaseMic]);

  /** Called from review UI when user confirms the transcript (possibly edited) */
  const confirmTranscript = useCallback(
    (edited?: string) => {
      const text = (edited ?? editedTranscriptRef.current ?? state.transcript).trim();
      if (!text) {
        setMode("idle");
        return;
      }
      setMode("idle");
      setState((s) => ({ ...s, transcript: text }));
      callbacksRef.current.onFinalTranscript(text, state.confidence, state.provider ?? "browser");
    },
    [state.transcript, state.confidence, state.provider, setMode]
  );

  /** Update transcript during review editing */
  const setReviewTranscript = useCallback((text: string) => {
    editedTranscriptRef.current = text;
    setState((s) => ({ ...s, transcript: text }));
  }, []);

  return {
    state,
    startListening,
    stopListening,
    cancelRecording,
    confirmTranscript,
    setReviewTranscript,
  };
}
