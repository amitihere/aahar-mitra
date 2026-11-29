"use client";
import React, { useState } from "react";
import type { LangCode } from "@/i18n";
import { t } from "@/i18n";

interface Props {
  lang: LangCode;
  onSubmit: (text: string) => void;
  disabled?: boolean;
}

export default function TextInput({ lang, onSubmit, disabled }: Props) {
  const [val, setVal] = useState("");
  const submit = () => { if (val.trim()) { onSubmit(val.trim()); setVal(""); } };
  return (
    <div className="mx-4 mt-3 flex gap-2">
      <input
        type="text"
        value={val}
        onChange={e => setVal(e.target.value)}
        onKeyDown={e => e.key === "Enter" && submit()}
        disabled={disabled}
        placeholder={t(lang, "typeQuestion")}
        className="flex-1 px-4 py-3 rounded-xl border border-gray-200 bg-white text-base focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-50"
      />
      <button
        onClick={submit}
        disabled={disabled || !val.trim()}
        className="px-5 py-3 rounded-xl bg-brand text-white font-bold hover:bg-orange-600 disabled:opacity-50 transition-colors"
      >
        {t(lang, "send")}
      </button>
    </div>
  );
}
