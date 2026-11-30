"use client";
import React from "react";

interface Props {
  interim: string;
  processing?: boolean;
}

export default function TranscriptDisplay({ interim, processing }: Props) {
  if (!interim && !processing) return null;
  return (
    <div className="w-full px-4 py-3 hm-card min-h-[56px] flex items-center">
      {processing ? (
        <div className="flex gap-1.5 items-center justify-center w-full py-1" aria-label="Thinking">
          <span className="w-2.5 h-2.5 bg-[var(--brand-secondary)] rounded-full animate-pulse" />
          <span
            className="w-2.5 h-2.5 bg-[var(--brand-secondary)] rounded-full animate-pulse"
            style={{ animationDelay: "180ms" }}
          />
          <span
            className="w-2.5 h-2.5 bg-[var(--brand-secondary)] rounded-full animate-pulse"
            style={{ animationDelay: "360ms" }}
          />
        </div>
      ) : (
        <p className="text-base italic text-[var(--muted)] leading-relaxed">{interim}</p>
      )}
    </div>
  );
}
