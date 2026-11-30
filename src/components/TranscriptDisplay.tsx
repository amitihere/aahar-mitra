"use client";
import React from "react";
import { Send, X, AlertCircle, Pencil } from "lucide-react";
import type { RecordingMode } from "@/hooks/useSpeech";

interface Props {
  mode: RecordingMode;
  interim: string;
  transcript: string;
  processing?: boolean;
  error?: string | null;
  provider?: "sarvam" | "browser" | null;
  onChangeTranscript?: (text: string) => void;
  onConfirm?: () => void;
  onCancel?: () => void;
  labels?: {
    transcribing?: string;
    thinking?: string;
    reviewHint?: string;
    send?: string;
    cancel?: string;
    micDenied?: string;
    micUnsupported?: string;
    noSpeech?: string;
    sttError?: string;
  };
}

export default function TranscriptDisplay({
  mode,
  interim,
  transcript,
  processing,
  error,
  provider,
  onChangeTranscript,
  onConfirm,
  onCancel,
  labels,
}: Props) {
  const showError = Boolean(error) && mode === "idle";
  const showInterim = mode === "recording" && Boolean(interim);
  const showProcessing = mode === "processing" || Boolean(processing);
  const showReview = mode === "review";

  if (!showError && !showInterim && !showProcessing && !showReview) {
    return null;
  }

  const errorMessage = (() => {
    if (!error) return "";
    if (error === "mic_denied") {
      return (
        labels?.micDenied ||
        "Microphone permission was denied. Please allow mic access in your browser settings or type below."
      );
    }
    if (error === "mic_unsupported") {
      return (
        labels?.micUnsupported ||
        "Voice recording is not supported in this browser. Please type your question below."
      );
    }
    if (error === "no_speech") {
      return (
        labels?.noSpeech ||
        "No speech was heard. Tap the mic and speak clearly, or type your question."
      );
    }
    return (
      labels?.sttError ||
      "Could not transcribe audio. Please try again or type your question below."
    );
  })();

  if (showError) {
    return (
      <div
        role="alert"
        className="w-full px-4 py-3 rounded-2xl bg-[var(--avoid-soft)] border border-[var(--avoid)]/30 flex items-start gap-2.5 text-sm text-[var(--avoid)]"
      >
        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
        <p className="leading-snug font-medium">{errorMessage}</p>
      </div>
    );
  }

  if (showReview) {
    return (
      <div className="w-full px-4 py-3.5 hm-card space-y-2.5 border-2 border-[var(--brand-primary)]/30">
        <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Pencil className="w-3.5 h-3.5 text-[var(--brand-primary)]" />
            {labels?.reviewHint || "Check or edit what you said before sending"}
          </span>
          {provider && (
            <span className="px-2 py-0.5 rounded-full bg-[var(--surface-soft)] text-[11px] uppercase tracking-wide">
              {provider === "sarvam" ? "Sarvam STT" : "Browser STT"}
            </span>
          )}
        </div>
        <textarea
          value={transcript}
          onChange={(e) => onChangeTranscript?.(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onConfirm?.();
            }
          }}
          rows={2}
          className="w-full px-3 py-2 rounded-xl border border-[var(--border)] bg-white text-[var(--ink)] text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)] resize-none"
        />
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--border)] text-sm font-medium text-[var(--muted)] hover:bg-[var(--surface-soft)] cursor-pointer"
          >
            <X className="w-4 h-4" />
            {labels?.cancel || "Cancel"}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!transcript.trim()}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[var(--brand-primary)] text-white text-sm font-semibold hover:brightness-105 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {labels?.send || "Send"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-3 hm-card min-h-[56px] flex items-center">
      {showProcessing ? (
        <div className="flex gap-2 items-center justify-center w-full py-1" aria-label="Processing">
          <span className="w-2.5 h-2.5 bg-[var(--brand-secondary)] rounded-full animate-pulse" />
          <span
            className="w-2.5 h-2.5 bg-[var(--brand-secondary)] rounded-full animate-pulse"
            style={{ animationDelay: "180ms" }}
          />
          <span
            className="w-2.5 h-2.5 bg-[var(--brand-secondary)] rounded-full animate-pulse"
            style={{ animationDelay: "360ms" }}
          />
          <span className="text-sm font-medium text-[var(--muted)] ml-1.5">
            {mode === "processing"
              ? labels?.transcribing || "Transcribing your voice…"
              : labels?.thinking || "Thinking…"}
          </span>
        </div>
      ) : (
        <p className="text-base italic text-[var(--muted)] leading-relaxed">{interim}</p>
      )}
    </div>
  );
}
