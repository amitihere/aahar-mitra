"use client";
import React from "react";

interface Props {
  interim: string;
  final: string;
  processing?: boolean;
}

export default function TranscriptDisplay({ interim, final, processing }: Props) {
  if (!interim && !final && !processing) return null;
  return (
    <div className="mx-4 mt-4 p-4 bg-white rounded-2xl shadow border border-gray-100 min-h-[64px]">
      {processing ? (
        <div className="flex gap-1 items-center justify-center py-2">
          <span className="w-2 h-2 bg-brand rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
          <span className="w-2 h-2 bg-brand rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
          <span className="w-2 h-2 bg-brand rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
        </div>
      ) : (
        <p className="text-lg leading-relaxed">
          <span className="text-gray-900">{final}</span>
          <span className="text-gray-400 italic">{interim}</span>
        </p>
      )}
    </div>
  );
}
