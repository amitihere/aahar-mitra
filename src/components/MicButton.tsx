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
        className={`relative flex items-center justify-center w-[124px] h-[124px] rounded-full shadow-xl transition-transform duration-200 focus:outline-none focus:ring-4 focus:ring-orange-400/50
          ${
            listening
              ? "bg-gradient-to-br from-red-500 to-rose-600 scale-105"
              : "bg-gradient-to-br from-orange-500 to-amber-600 hover:brightness-105 active:scale-95"
          }
          ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}
        `}
      >
        {listening && (
          <>
            <span className="absolute inset-0 rounded-full bg-red-400/50 animate-ping" />
            <span
              className="absolute -inset-3 rounded-full border-2 border-red-400/60 animate-pulse"
              aria-hidden="true"
            />
          </>
        )}
        {listening ? (
          <Square className="w-11 h-11 text-white fill-white relative z-10" />
        ) : (
          <Mic className="w-12 h-12 text-white relative z-10" />
        )}
      </button>

      {speaking && (
        <div
          className="mt-3 flex items-center gap-1.5 h-6"
          aria-hidden="true"
        >
          {[0, 150, 300, 120, 240].map((delay, i) => (
            <span
              key={i}
              className="w-1.5 h-5 rounded-full bg-[var(--brand)] wave-bar"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
