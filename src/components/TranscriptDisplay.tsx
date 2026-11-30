"use client";
import React from "react";

interface Props {
  interim: string;
  processing?: boolean;
}

export default function TranscriptDisplay({ interim, processing }: Props) {
  if (!interim && !processing) return null;
  return (
    <div className="w-full px-4 py-3 bg-[var(--surface)] rounded-2xl shadow-sm border border-[var(--border)] min-h-[56px] flex items-center">
      {processing ? (
        <div className="flex gap-1.5 items-center justify-center w-full py-1" aria-label="Thinking">
          <span className="w-2.5 h-2.5 bg-[var(--brand)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
          <span className="w-2.5 h-2.5 bg-[var(--brand)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
          <span className="w-2.5 h-2.5 bg-[var(--brand)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
        </div>
      ) : (
        <p className="text-base italic text-[var(--muted)] leading-relaxed">{interim}</p>
      )}
    </div>
  );
}
