"use client";
import React, { useState } from "react";
import { ArrowLeft, Trash2, ZoomIn, ZoomOut, Shield, FileCheck2 } from "lucide-react";
import type { UserProfile } from "@/lib/profileStore";
import type { ExtractionResult, HealthDocument } from "../domain/types";
import type { ConflictResolutionMap } from "../application/profileMerge";
import { tHr } from "../i18n";
import ReviewConfirmView from "./ReviewConfirmView";

interface Props {
  doc: HealthDocument;
  profile: UserProfile | null;
  lang: string;
  onBack: () => void;
  onConfirmSave: (payload: {
    title: string;
    documentDate?: string;
    extraction: ExtractionResult;
    resolutions: ConflictResolutionMap;
  }) => void;
  onDelete: (docId: string) => void;
}

export default function DocumentDetailView({
  doc,
  profile,
  lang,
  onBack,
  onConfirmSave,
  onDelete,
}: Props) {
  const [activePage, setActivePage] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const imagePages = doc.pages.filter((p) => Boolean(p.dataUrl));
  const currentImg = imagePages[activePage];

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[48px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-sm font-bold text-[var(--text)]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{tHr(lang, "hrTitle")}</span>
        </button>

        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--muted)]">
          {doc.extractor === "ai-vision" ? (
            <>
              <FileCheck2 className="w-3.5 h-3.5 text-[var(--brand)]" strokeWidth={2} />
              <span>{tHr(lang, "hrAiScannerBadge")}</span>
            </>
          ) : doc.extractor === "sample" ? (
            <>
              <FileCheck2 className="w-3.5 h-3.5 text-[var(--brand)]" strokeWidth={2} />
              <span>{tHr(lang, "hrSampleBadge")}</span>
            </>
          ) : (
            <>
              <Shield className="w-3.5 h-3.5 text-[var(--safe)]" strokeWidth={2} />
              <span>{tHr(lang, "hrLocalScannerBadge")}</span>
            </>
          )}
        </span>
      </div>

      {/* Zoomable page viewer */}
      {currentImg && (
        <div className="hm-card p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--muted)]">
              {currentImg.name}
              {imagePages.length > 1 ? ` (${activePage + 1}/${imagePages.length})` : ""}
            </span>
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[var(--surface-2)] text-xs font-bold text-[var(--text)]"
            >
              {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
              <span>{tHr(lang, "hrZoomIn")}</span>
            </button>
          </div>
          <div className={`overflow-auto rounded-xl border border-[var(--border)] bg-white ${zoomed ? "max-h-[480px]" : "max-h-60"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentImg.dataUrl}
              alt={doc.title}
              className={zoomed ? "w-[180%] max-w-none" : "w-full h-auto object-contain"}
            />
          </div>
          {imagePages.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto">
              {imagePages.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActivePage(i)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                    activePage === i
                      ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                      : "bg-[var(--surface-2)] text-[var(--text)] border-[var(--border)]"
                  }`}
                >
                  Page {i + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Review & Edit form */}
      <ReviewConfirmView
        lang={lang}
        initialTitle={doc.title}
        initialDate={doc.documentDate}
        initialExtraction={doc.extracted}
        profile={profile}
        onConfirm={onConfirmSave}
      />

      {/* Delete document */}
      <div className="pt-2 border-t border-[var(--border-subtle)]">
        {confirmingDelete ? (
          <div className="p-4 rounded-2xl bg-[var(--avoid)]/10 border border-[var(--avoid)]/40 space-y-2.5">
            <p className="text-sm font-semibold text-[var(--text)]">
              {tHr(lang, "hrDeleteConfirm")}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onDelete(doc.id)}
                className="min-h-[48px] px-4 py-2 rounded-xl bg-[var(--avoid)] text-white font-bold text-sm"
              >
                {tHr(lang, "hrDeleteDoc")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="min-h-[48px] px-4 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] font-semibold text-sm"
              >
                {tHr(lang, "hrConsentCancel")}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="w-full min-h-[56px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border-2 border-[var(--avoid)]/40 text-[var(--avoid)] font-bold text-base hover:bg-[var(--avoid)]/10 transition"
          >
            <Trash2 className="w-4 h-4" strokeWidth={2} />
            <span>{tHr(lang, "hrDeleteDoc")}</span>
          </button>
        )}
      </div>
    </div>
  );
}
