"use client";
import React from "react";

interface Props {
  listening: boolean;
  onClick: () => void;
  disabled?: boolean;
  label: string;
}

export default function MicButton({ listening, onClick, disabled, label }: Props) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`relative flex items-center justify-center w-32 h-32 rounded-full shadow-2xl transition-all duration-200 focus:outline-none focus:ring-4 focus:ring-brand/50
        ${listening
          ? "bg-red-500 scale-110"
          : "bg-brand hover:bg-orange-600 active:scale-95"
        }
        ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}
      `}
    >
      {listening && (
        <>
          <span className="absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75 animate-ping" />
          <span className="absolute inline-flex h-40 w-40 rounded-full border-4 border-red-300 opacity-40 animate-ping" style={{ animationDelay: "0.3s" }} />
        </>
      )}
      <svg className="w-16 h-16 text-white" fill="currentColor" viewBox="0 0 24 24">
        {listening
          ? <path d="M6 18L18 6M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none"/>
          : <path d="M12 1a4 4 0 0 1 4 4v6a4 4 0 0 1-8 0V5a4 4 0 0 1 4-4zm-6 10a6 6 0 0 0 12 0h2a8 8 0 0 1-7 7.93V21h-2v-2.07A8 8 0 0 1 4 11H6z"/>
        }
      </svg>
    </button>
  );
}
