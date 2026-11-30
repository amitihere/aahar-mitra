"use client";
import React from "react";
import { Mic, Square } from "lucide-react";

interface Props {
  listening: boolean;
  speaking?: boolean;
  onClick: () => void;
  disabled?: boolean;
  label: string;
}

export default function MicButton({ listening, speaking, onClick, disabled, label }: Props) {
  return (
    <div className="relative flex flex-col items-center">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className={`relative flex items-center justify-center w-[118px] h-[118px] rounded-full shadow-md transition-colors duration-150 focus:outline-none focus:ring-4 focus:ring-[var(--brand-accent)]/40
          ${
            listening
              ? "bg-[var(--avoid)] text-white"
              : "bg-[var(--brand)] hover:bg-[var(--brand-hover)] active:scale-[0.98] text-white"
          }
          ${disabled ? "opacity-45 cursor-not-allowed" : "cursor-pointer"}
        `}
      >
        {listening && (
          <span
            className="absolute -inset-2.5 rounded-full border-2 border-[var(--avoid)]/60 animate-pulse"
            aria-hidden="true"
          />
        )}
        {!listening && speaking && (
          <span
            className="absolute -inset-2.5 rounded-full border-2 border-[var(--brand-accent)]/60 animate-pulse"
            aria-hidden="true"
          />
        )}
        {listening ? (
          <Square className="w-10 h-10 text-white fill-white relative z-10" strokeWidth={2} />
        ) : (
          <Mic className="w-11 h-11 text-white relative z-10" strokeWidth={2} />
        )}
      </button>

      {speaking && (
        <div
          className="mt-3 flex items-center gap-1.5 h-5"
          aria-hidden="true"
        >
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
