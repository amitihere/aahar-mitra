"use client";
import React from "react";
import { Mic, Square, X, Loader2 } from "lucide-react";
import type { RecordingMode } from "@/hooks/useSpeech";

interface Props {
  mode: RecordingMode;
  speaking?: boolean;
  onClick: () => void;
  onCancel?: () => void;
  disabled?: boolean;
  label: string;
  durationSeconds?: number;
  amplitudeBars?: number[];
  cancelLabel?: string;
}

function formatDuration(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export default function MicButton({
  mode,
  speaking,
  onClick,
  onCancel,
  disabled,
  label,
  durationSeconds = 0,
  amplitudeBars = [0, 0, 0, 0, 0],
  cancelLabel = "Cancel",
}: Props) {
  const recording = mode === "recording";
  const processing = mode === "processing";

  return (
    <div className="relative flex flex-col items-center">
      <div className="relative flex items-center justify-center">
        <button
          type="button"
          onClick={onClick}
          disabled={disabled || processing}
          aria-label={label}
          className={`relative flex items-center justify-center w-[108px] h-[108px] rounded-full transition-all duration-200 focus:outline-none focus:ring-4 focus:ring-[var(--brand-accent)]/35
            ${
              recording
                ? "bg-gradient-to-br from-[#E25C58] to-[#C83E3A] text-white shadow-[0_10px_28px_-4px_rgba(217,83,79,0.48)] scale-105"
                : processing
                ? "bg-gradient-to-br from-[#3C8A6A] to-[#216147] text-white shadow-[0_10px_28px_-6px_rgba(33,134,91,0.35)]"
                : "bg-gradient-to-br from-[#2E9B6C] to-[#145C43] hover:brightness-105 active:scale-[0.97] text-white shadow-[0_10px_28px_-6px_rgba(33,134,91,0.45)]"
            }
            ${disabled || processing ? "opacity-70 cursor-not-allowed" : "cursor-pointer"}
          `}
        >
          {recording && (
            <span
              className="absolute -inset-3 rounded-full border-2 border-[var(--avoid)]/45 animate-pulse"
              aria-hidden="true"
            />
          )}
          {!recording && !processing && speaking && (
            <span
              className="absolute -inset-2.5 rounded-full border-2 border-[var(--brand-accent)]/60 animate-pulse"
              aria-hidden="true"
            />
          )}
          {processing ? (
            <Loader2 className="w-10 h-10 text-white animate-spin relative z-10" strokeWidth={2.2} />
          ) : recording ? (
            <Square className="w-9 h-9 text-white fill-white relative z-10" strokeWidth={2} />
          ) : (
            <Mic className="w-11 h-11 text-white relative z-10" strokeWidth={2} />
          )}
        </button>

        {recording && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label={cancelLabel}
            className="absolute -right-14 flex items-center justify-center w-11 h-11 rounded-full bg-white border border-[var(--border)] text-[var(--avoid)] shadow-sm hover:bg-[var(--avoid-soft)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Live recording waveform + duration */}
      {recording && (
        <div className="mt-3 flex items-center gap-3" aria-live="polite">
          <div className="flex items-center gap-1 h-5" aria-hidden="true">
            {amplitudeBars.map((amp, i) => {
              const heightPx = Math.max(6, Math.round(6 + amp * 16));
              return (
                <span
                  key={i}
                  className="w-1.5 rounded-full bg-[var(--avoid)] transition-all duration-75"
                  style={{ height: `${heightPx}px` }}
                />
              );
            })}
          </div>
          <span className="text-sm font-semibold tabular-nums text-[var(--avoid)]">
            {formatDuration(durationSeconds)}
          </span>
        </div>
      )}

      {/* Speaking animation */}
      {!recording && !processing && speaking && (
        <div className="mt-3 flex items-center gap-1.5 h-5" aria-hidden="true">
          {[0, 140, 280, 120, 240].map((delay, i) => (
            <span
              key={i}
              className="w-1.5 h-4 rounded-full bg-[var(--brand-secondary)] wave-bar"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
