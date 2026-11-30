"use client";
import React, { useState } from "react";
import { Send } from "lucide-react";
import type { LangCode } from "@/i18n";
import { t } from "@/i18n";

interface Props {
  lang: LangCode;
  onSubmit: (text: string) => void;
  disabled?: boolean;
}

export default function TextInput({ lang, onSubmit, disabled }: Props) {
  const [val, setVal] = useState("");
  const submit = () => {
    if (val.trim()) {
      onSubmit(val.trim());
      setVal("");
    }
  };
  return (
    <div className="flex gap-2 items-center">
      <input
        type="text"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        disabled={disabled}
        placeholder={t(lang, "typeQuestion")}
        className="flex-1 hm-input min-h-[56px] px-4 py-3 text-base disabled:opacity-50"
      />
      <button
        type="button"
        onClick={submit}
        disabled={disabled || !val.trim()}
        aria-label={t(lang, "send")}
        className="hm-btn-primary min-w-[56px] min-h-[56px] flex items-center justify-center"
      >
        <Send className="w-5 h-5" strokeWidth={2} />
      </button>
    </div>
  );
}
