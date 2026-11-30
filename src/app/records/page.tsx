"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { loadProfile, saveProfile, UserProfile } from "@/lib/profileStore";
import { isHealthRecordsEnabled } from "@/features/health-records/featureFlag";
import RecordsTab from "@/features/health-records/ui/RecordsTab";
import { tHr } from "@/features/health-records/i18n";

export default function StandaloneRecordsPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [llmConfigured, setLlmConfigured] = useState(false);

  useEffect(() => {
    loadProfile().then(setProfile).catch(() => {});
    fetch("/api/status")
      .then((r) => r.json())
      .then((s) => setLlmConfigured(Boolean(s.llmConfigured)))
      .catch(() => {});
  }, []);

  if (!isHealthRecordsEnabled()) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[var(--bg)] text-[var(--text)]">
        <p className="text-base font-semibold">Health Records feature is disabled.</p>
        <Link href="/" className="mt-4 text-sm font-bold text-[var(--brand)] underline">
          Back to Aahaar Mitra
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] max-w-md mx-auto shadow-lg border-x border-[var(--border)]">
      <header className="bg-[var(--brand)] text-white px-4 py-3 flex items-center gap-3">
        <Link
          href="/"
          className="min-w-[40px] min-h-[40px] rounded-full bg-white/20 flex items-center justify-center"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="font-bold text-lg">{tHr("en", "hrTitle")}</h1>
      </header>
      <main className="flex-1 overflow-y-auto">
        <RecordsTab
          lang="en"
          profile={profile}
          llmConfigured={llmConfigured}
          onProfileUpdated={async (next) => {
            if (next) await saveProfile(next);
            setProfile(next);
          }}
        />
      </main>
    </div>
  );
}
