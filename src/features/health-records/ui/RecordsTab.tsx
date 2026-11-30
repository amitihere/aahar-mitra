"use client";
import React, { useEffect, useState } from "react";
import {
  Camera,
  Upload,
  FileText,
  Activity,
  Pill,
  HeartPulse,
  Download,
  Trash2,
  CircleCheck,
  TriangleAlert,
  Shield,
} from "lucide-react";
import type { UserProfile } from "@/lib/profileStore";
import type {
  DocumentType,
  ExtractionResult,
  ExtractorUsed,
  HealthDocument,
  PageImage,
} from "../domain/types";
import {
  clearAllHealthDocuments,
  deleteHealthDocumentById,
  exportHealthRecordsAsJson,
  grantHealthRecordsConsent,
  hasHealthRecordsConsent,
  loadHealthDocuments,
  saveHealthDocument,
} from "../application/recordsStore";
import {
  ConflictResolutionMap,
  applyConfirmedDocumentToProfile,
  removeDocumentFromProfile,
} from "../application/profileMerge";
import { tHr } from "../i18n";
import ConsentModal from "./ConsentModal";
import UploadCaptureModal from "./UploadCaptureModal";
import ReviewConfirmView from "./ReviewConfirmView";
import DocumentDetailView from "./DocumentDetailView";
import HealthTrendsChart from "./HealthTrendsChart";

interface Props {
  lang: string;
  profile: UserProfile | null;
  llmConfigured: boolean;
  openDocId?: string | null;
  openCaptureMode?: "camera" | "upload" | "sample" | null;
  onProfileUpdated: (profile: UserProfile | null) => Promise<void>;
  onClearExternalNav?: () => void;
}

const DOC_TYPE_ICON: Record<DocumentType, React.ComponentType<{ className?: string }>> = {
  blood_test: Activity,
  prescription: Pill,
  doctor_note: HeartPulse,
  discharge_summary: FileText,
  other: FileText,
};

export default function RecordsTab({
  lang,
  profile,
  llmConfigured,
  openDocId,
  openCaptureMode,
  onProfileUpdated,
  onClearExternalNav,
}: Props) {
  const [docs, setDocs] = useState<HealthDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [showConsent, setShowConsent] = useState(false);
  const [pendingMode, setPendingMode] = useState<"camera" | "upload" | "sample" | null>(null);
  const [captureMode, setCaptureMode] = useState<"camera" | "upload" | "sample" | null>(null);
  const [draftReview, setDraftReview] = useState<{
    doc: HealthDocument;
  } | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const profileId = profile?.id || "default";

  const refreshDocs = async () => {
    setLoading(true);
    const loaded = await loadHealthDocuments(profile?.id);
    setDocs(loaded);
    setLoading(false);
  };

  useEffect(() => {
    refreshDocs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  useEffect(() => {
    if (openDocId) {
      setSelectedDocId(openDocId);
      onClearExternalNav?.();
    }
  }, [openDocId, onClearExternalNav]);

  useEffect(() => {
    if (openCaptureMode) {
      startCaptureWithConsent(openCaptureMode);
      onClearExternalNav?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCaptureMode]);

  const startCaptureWithConsent = (mode: "camera" | "upload" | "sample") => {
    if (!hasHealthRecordsConsent()) {
      setPendingMode(mode);
      setShowConsent(true);
      return;
    }
    setCaptureMode(mode);
  };

  const handleExtractedDraft = async (payload: {
    title: string;
    pages: PageImage[];
    extraction: ExtractionResult;
    extractor: ExtractorUsed;
  }) => {
    const now = Date.now();
    const doc: HealthDocument = {
      id: `doc-${now}`,
      profileId,
      title: payload.title,
      type: payload.extraction.documentType,
      documentDate: payload.extraction.documentDate || new Date(now).toISOString().slice(0, 10),
      pages: payload.pages.map((p) => ({
        id: p.id,
        name: p.name,
        mimeType: p.mimeType,
        dataUrl: p.displayDataUrl,
      })),
      extracted: payload.extraction,
      extractor: payload.extractor,
      status: "needs_review",
      createdAt: now,
      updatedAt: now,
    };

    // Save initial "needs_review" encrypted document (profile is NOT updated until user confirms!)
    await saveHealthDocument(doc);
    setDocs((prev) => [doc, ...prev]);
    setCaptureMode(null);
    setDraftReview({ doc });
  };

  const handleConfirmDocument = async (
    baseDoc: HealthDocument,
    payload: {
      title: string;
      documentDate?: string;
      extraction: ExtractionResult;
      resolutions: ConflictResolutionMap;
    }
  ) => {
    const updatedBase: HealthDocument = {
      ...baseDoc,
      title: payload.title,
      type: payload.extraction.documentType,
      documentDate: payload.documentDate,
    };

    const { updatedProfile, confirmedDoc } = applyConfirmedDocumentToProfile(
      profile,
      updatedBase,
      payload.extraction,
      payload.resolutions
    );

    await saveHealthDocument(confirmedDoc);
    await onProfileUpdated(updatedProfile);
    setDocs((prev) => {
      const others = prev.filter((d) => d.id !== confirmedDoc.id);
      return [confirmedDoc, ...others];
    });
    setDraftReview(null);
    setSelectedDocId(null);
  };

  const handleDeleteDoc = async (docId: string) => {
    await deleteHealthDocumentById(docId);
    const remaining = docs.filter((d) => d.id !== docId);
    setDocs(remaining);
    const nextProfile = removeDocumentFromProfile(profile, docId, remaining);
    await onProfileUpdated(nextProfile);
    setSelectedDocId(null);
  };

  const handleDeleteAll = async () => {
    await clearAllHealthDocuments();
    let nextProfile = profile;
    for (const d of docs) {
      nextProfile = removeDocumentFromProfile(nextProfile, d.id, []);
    }
    setDocs([]);
    await onProfileUpdated(nextProfile);
    setConfirmDeleteAll(false);
  };

  const handleExportJson = async () => {
    const json = await exportHealthRecordsAsJson(profile?.id);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aahar-mitra-health-records-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Detail view for an existing document
  const selectedDoc = selectedDocId ? docs.find((d) => d.id === selectedDocId) : null;
  if (selectedDoc) {
    return (
      <DocumentDetailView
        doc={selectedDoc}
        profile={profile}
        lang={lang}
        onBack={() => setSelectedDocId(null)}
        onConfirmSave={(payload) => handleConfirmDocument(selectedDoc, payload)}
        onDelete={handleDeleteDoc}
      />
    );
  }

  // Review screen right after scan/upload
  if (draftReview) {
    return (
      <div className="p-4">
        <ReviewConfirmView
          lang={lang}
          initialTitle={draftReview.doc.title}
          initialDate={draftReview.doc.documentDate}
          initialExtraction={draftReview.doc.extracted}
          profile={profile}
          onConfirm={(payload) => handleConfirmDocument(draftReview.doc, payload)}
          onCancel={() => setDraftReview(null)}
        />
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4">
      {showConsent && (
        <ConsentModal
          mode="storage"
          lang={lang}
          onAgree={() => {
            grantHealthRecordsConsent();
            setShowConsent(false);
            if (pendingMode) {
              setCaptureMode(pendingMode);
              setPendingMode(null);
            }
          }}
          onCancel={() => {
            setShowConsent(false);
            setPendingMode(null);
          }}
        />
      )}

      {captureMode && (
        <UploadCaptureModal
          lang={lang}
          llmConfigured={llmConfigured}
          initialMode={captureMode}
          onClose={() => setCaptureMode(null)}
          onExtracted={handleExtractedDraft}
        />
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-[var(--text)]">{tHr(lang, "hrTitle")}</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5">{tHr(lang, "hrSubtitle")}</p>
        </div>
        {docs.length > 0 && (
          <button
            type="button"
            onClick={() => startCaptureWithConsent("upload")}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-bold flex-shrink-0"
          >
            + {tHr(lang, "hrUploadFile")}
          </button>
        )}
      </div>

      {/* Empty State vs Document List */}
      {loading ? (
        <div className="space-y-3">
          <div className="h-24 rounded-2xl bg-[var(--surface)] animate-pulse" />
          <div className="h-24 rounded-2xl bg-[var(--surface)] animate-pulse" />
        </div>
      ) : docs.length === 0 ? (
        <div className="p-5 hm-card rounded-3xl space-y-4 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center">
            <FileText className="w-7 h-7" strokeWidth={2} />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[var(--text)]">
              {tHr(lang, "hrEmptyTitle")}
            </h3>
            <p className="text-sm text-[var(--muted)] leading-relaxed">
              {tHr(lang, "hrEmptyDesc")}
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => startCaptureWithConsent("camera")}
              className="w-full hm-btn-primary inline-flex items-center justify-center gap-2 px-4 py-3 text-base"
            >
              <Camera className="w-5 h-5" strokeWidth={2} />
              <span>{tHr(lang, "hrScanCamera")}</span>
            </button>
            <button
              type="button"
              onClick={() => startCaptureWithConsent("upload")}
              className="w-full hm-btn-secondary inline-flex items-center justify-center gap-2 px-4 py-3 text-base"
            >
              <Upload className="w-5 h-5" strokeWidth={2} />
              <span>{tHr(lang, "hrUploadFile")}</span>
            </button>
            <button
              type="button"
              onClick={() => startCaptureWithConsent("sample")}
              className="w-full min-h-[56px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] font-bold text-base hover:border-[var(--brand)] transition"
            >
              <FileText className="w-5 h-5 text-[var(--brand)]" strokeWidth={2} />
              <span>{tHr(lang, "hrTrySample")}</span>
            </button>
          </div>

          <p className="text-xs text-[var(--muted)] flex items-center justify-center gap-1">
            <Shield className="w-3.5 h-3.5 text-[var(--safe)]" strokeWidth={2} />
            <span>{tHr(lang, "hrPrivacyNote")}</span>
          </p>
        </div>
      ) : (
        <>
          {/* Quick action strip */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => startCaptureWithConsent("camera")}
              className="min-h-[52px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-sm font-bold text-[var(--text)] hover:border-[var(--brand)] transition"
            >
              <Camera className="w-4 h-4 text-[var(--brand)]" strokeWidth={2} />
              <span>{tHr(lang, "hrScanCamera")}</span>
            </button>
            <button
              type="button"
              onClick={() => startCaptureWithConsent("sample")}
              className="min-h-[52px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-[var(--brand-soft)] border border-[var(--border)] text-sm font-bold text-[var(--brand)] hover:border-[var(--brand-secondary)] transition"
            >
              <FileText className="w-4 h-4" strokeWidth={2} />
              <span>{tHr(lang, "hrTrySample")}</span>
            </button>
          </div>

          {/* Document list */}
          <div className="space-y-2.5">
            {docs.map((doc) => {
              const Icon = DOC_TYPE_ICON[doc.type] || FileText;
              const previewLabs = doc.extracted.labs
                .slice(0, 3)
                .map((l) => `${l.rawName}: ${l.value}${l.unit ? ` ${l.unit}` : ""}`)
                .join(" · ");
              const previewFallback = doc.extracted.medications
                .slice(0, 2)
                .map((m) => `${m.name} ${m.dose || ""}`.trim())
                .join(", ");

              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedDocId(doc.id)}
                  className="w-full min-h-[76px] text-left p-4 hm-card hover:border-[var(--brand)] space-y-1.5 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center flex-shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-base text-[var(--text)] truncate">
                          {doc.title}
                        </p>
                        <p className="text-xs text-[var(--muted)]">
                          {doc.documentDate || new Date(doc.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold flex-shrink-0 ${
                        doc.status === "confirmed"
                          ? "bg-[var(--safe)] text-white"
                          : "bg-[var(--limit)] text-white"
                      }`}
                    >
                      {doc.status === "confirmed" ? (
                        <CircleCheck className="w-3.5 h-3.5" strokeWidth={2} />
                      ) : (
                        <TriangleAlert className="w-3.5 h-3.5" strokeWidth={2} />
                      )}
                      <span>
                        {doc.status === "confirmed"
                          ? tHr(lang, "hrStatusConfirmed")
                          : tHr(lang, "hrStatusNeedsReview")}
                      </span>
                    </span>
                  </div>

                  {(previewLabs || previewFallback) && (
                    <p className="text-xs text-[var(--muted)] truncate pl-12">
                      {previewLabs || previewFallback}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Trends Chart */}
          <HealthTrendsChart documents={docs} lang={lang} />

          {/* Export & Delete All */}
          <div className="pt-2 space-y-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-sm font-bold text-[var(--text)] hover:border-[var(--brand)] transition"
            >
              <Download className="w-4 h-4 text-[var(--brand)]" strokeWidth={2} />
              <span>{tHr(lang, "hrExportJson")}</span>
            </button>

            {confirmDeleteAll ? (
              <div className="p-4 rounded-2xl bg-[var(--avoid)]/10 border border-[var(--avoid)]/40 space-y-2">
                <p className="text-xs font-bold text-[var(--text)]">
                  {tHr(lang, "hrDeleteAllConfirm")}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteAll}
                    className="min-h-[44px] rounded-xl bg-[var(--avoid)] text-white font-bold text-xs"
                  >
                    {tHr(lang, "hrDeleteAll")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll(false)}
                    className="min-h-[44px] rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] font-semibold text-xs"
                  >
                    {tHr(lang, "hrConsentCancel")}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteAll(true)}
                className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl border border-[var(--avoid)]/45 text-[var(--avoid)] font-bold text-sm hover:bg-[var(--avoid)]/10 transition"
              >
                <Trash2 className="w-4 h-4" strokeWidth={2} />
                <span>{tHr(lang, "hrDeleteAll")}</span>
              </button>
            )}
          </div>
        </>
      )}

      <p className="text-xs text-center text-[var(--text-muted)]">
        {tHr(lang, "hrDisclaimerNote")}
      </p>
    </div>
  );
}
