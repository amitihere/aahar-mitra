"use client";
import React, { useRef, useState } from "react";
import {
  Camera,
  Upload,
  FileText,
  X,
  Plus,
  Shield,
  TriangleAlert,
  Trash2,
} from "lucide-react";
import type { ExtractionResult, ExtractorUsed, PageImage, PdfFile } from "../domain/types";
import {
  FileValidationError,
  MAX_PAGES,
  isPdfFile,
  preprocessImageFile,
  validateUploadFile,
} from "../providers/imagePreprocess";
import { LocalOcrExtractor } from "../providers/LocalOcrExtractor";
import { LlmVisionExtractor } from "../providers/LlmVisionExtractor";
import { SYNTHETIC_SAMPLES, SyntheticSampleSpec } from "../providers/syntheticSamples";
import { tHr } from "../i18n";
import ConsentModal from "./ConsentModal";

interface Props {
  lang: string;
  llmConfigured: boolean;
  initialMode?: "camera" | "upload" | "sample";
  onClose: () => void;
  onExtracted: (payload: {
    title: string;
    pages: PageImage[];
    extraction: ExtractionResult;
    extractor: ExtractorUsed;
  }) => void;
}

export default function UploadCaptureModal({
  lang,
  llmConfigured,
  initialMode = "upload",
  onClose,
  onExtracted,
}: Props) {
  const [pages, setPages] = useState<PageImage[]>([]);
  const [pdfFile, setPdfFile] = useState<PdfFile | null>(null);
  const [useAiScan, setUseAiScan] = useState(false);
  const [showAiConsent, setShowAiConsent] = useState(false);
  const [preprocessing, setPreprocessing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [qualityWarn, setQualityWarn] = useState(false);
  const [dragging, setDragging] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const mapValidationError = (err: unknown): string => {
    if (err instanceof FileValidationError) {
      if (err.code === "file_too_large") return tHr(lang, "hrErrFileTooLarge");
      if (err.code === "too_many_pages") return tHr(lang, "hrErrTooManyPages");
      if (err.code === "heic_failed") return tHr(lang, "hrErrHeicFailed");
      return tHr(lang, "hrErrUnsupportedType");
    }
    return tHr(lang, "hrErrOcrFailed");
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg("");
    setPreprocessing(true);

    try {
      const files = Array.from(fileList);
      if (files.length === 1 && isPdfFile(files[0])) {
        validateUploadFile(files[0], 0);
        const buf = await files[0].arrayBuffer();
        setPdfFile({ name: files[0].name, data: buf, mimeType: "application/pdf" });
        setPages([]);
        setPreprocessing(false);
        return;
      }

      const nextPages: PageImage[] = [...pages];
      for (const file of files) {
        if (isPdfFile(file)) continue;
        validateUploadFile(file, nextPages.length);
        const processed = await preprocessImageFile(file, file.name);
        if (processed.qualityWarning) setQualityWarn(true);
        nextPages.push(processed);
      }
      setPdfFile(null);
      setPages(nextPages);
    } catch (err) {
      setErrorMsg(mapValidationError(err));
    } finally {
      setPreprocessing(false);
    }
  };

  const runScan = async (confirmedAi = false) => {
    if (useAiScan && llmConfigured && !confirmedAi) {
      setShowAiConsent(true);
      return;
    }

    setScanning(true);
    setErrorMsg("");

    try {
      if (useAiScan && llmConfigured && pages.length > 0) {
        const ai = new LlmVisionExtractor(true);
        const extraction = await ai.extract(pages, lang);
        onExtracted({
          title: pages[0]?.name.replace(/\.[^.]+$/, "") || tHr(lang, "hrTypeOther"),
          pages,
          extraction,
          extractor: "ai-vision",
        });
        return;
      }

      const local = new LocalOcrExtractor();
      const input = pdfFile ? pdfFile : pages;
      const extraction = await local.extract(input, lang);
      const rawName = pdfFile ? pdfFile.name : pages[0]?.name || "Report";
      const title = rawName.replace(/\.[^.]+$/, "");

      onExtracted({
        title,
        pages: pdfFile
          ? [
              {
                id: `pdf-${Date.now()}`,
                name: pdfFile.name,
                mimeType: "application/pdf",
                displayDataUrl: "",
              },
            ]
          : pages,
        extraction,
        extractor: "local-ocr",
      });
    } catch {
      setErrorMsg(tHr(lang, "hrErrOcrFailed"));
    } finally {
      setScanning(false);
    }
  };

  const handleRunSample = async (sample: SyntheticSampleSpec) => {
    setScanning(true);
    setErrorMsg("");
    try {
      const res = await fetch(sample.imagePath);
      const blob = await res.blob();
      const page = await preprocessImageFile(blob, `${sample.id}.png`, "sample");
      page.sampleText = sample.lines.join("\n");
      const local = new LocalOcrExtractor();
      const extraction = await local.extract([page], lang);
      onExtracted({
        title: sample.defaultTitle,
        pages: [page],
        extraction,
        extractor: "sample",
      });
    } catch {
      setErrorMsg(tHr(lang, "hrErrOcrFailed"));
    } finally {
      setScanning(false);
    }
  };

  if (showAiConsent) {
    return (
      <ConsentModal
        mode="ai_scan"
        lang={lang}
        onAgree={() => {
          setShowAiConsent(false);
          runScan(true);
        }}
        onCancel={() => {
          setShowAiConsent(false);
          setUseAiScan(false);
        }}
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-[var(--text)]">{tHr(lang, "hrTitle")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tHr(lang, "hrClose")}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text)]"
          >
            <X className="w-5 h-5" strokeWidth={2} />
          </button>
        </div>

        {(scanning || preprocessing) ? (
          <div className="py-10 space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-full border-4 border-[var(--brand)] border-t-transparent animate-spin" />
            <p className="text-lg font-bold text-[var(--text)]">
              {preprocessing ? tHr(lang, "hrPreprocessing") : tHr(lang, "hrReadingReport")}
            </p>
            <div className="space-y-2 max-w-xs mx-auto">
              <div className="h-4 rounded-lg bg-[var(--surface-2)] animate-pulse" />
              <div className="h-4 rounded-lg bg-[var(--surface-2)] animate-pulse w-4/5 mx-auto" />
              <div className="h-4 rounded-lg bg-[var(--surface-2)] animate-pulse w-3/5 mx-auto" />
            </div>
          </div>
        ) : (
          <>
            {/* Hidden inputs */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,application/pdf"
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = "";
              }}
            />

            {/* Primary action buttons */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                autoFocus={initialMode === "camera"}
                className="min-h-[60px] flex flex-col items-center justify-center gap-1 p-3 rounded-2xl bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white font-bold text-sm transition"
              >
                <Camera className="w-5 h-5" strokeWidth={2} />
                <span>{tHr(lang, "hrScanCamera")}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                autoFocus={initialMode === "upload"}
                className="min-h-[60px] flex flex-col items-center justify-center gap-1 p-3 rounded-2xl bg-[var(--brand-soft)] border border-[var(--border)] text-[var(--brand)] font-bold text-sm hover:border-[var(--brand-secondary)] transition"
              >
                <Upload className="w-5 h-5" strokeWidth={2} />
                <span>{tHr(lang, "hrUploadFile")}</span>
              </button>
            </div>

            {/* Drag and drop zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              className={`p-4 rounded-2xl border-2 border-dashed text-center text-xs transition ${
                dragging
                  ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--text)]"
                  : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]"
              }`}
            >
              {tHr(lang, "hrDropHint")}
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-[var(--avoid)]/10 border border-[var(--avoid)]/40 text-sm text-[var(--avoid)] flex items-center gap-2 font-medium">
                <TriangleAlert className="w-4 h-4 flex-shrink-0" strokeWidth={2} />
                <span>{errorMsg}</span>
              </div>
            )}

            {qualityWarn && (
              <div className="p-3 rounded-xl bg-[var(--limit)]/10 border border-[var(--limit)]/40 text-xs text-[var(--text)] flex items-center gap-2">
                <TriangleAlert className="w-4 h-4 text-[var(--limit)] flex-shrink-0" strokeWidth={2} />
                <span>{tHr(lang, "hrQualityLow")}</span>
              </div>
            )}

            {/* Staged pages or PDF */}
            {(pages.length > 0 || pdfFile) && (
              <div className="p-3 hm-card-subtle space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--text)]">
                  <span>
                    {pdfFile
                      ? pdfFile.name
                      : tHr(lang, "hrPagesCount", { count: String(pages.length) })}
                  </span>
                  {pages.length > 0 && pages.length < MAX_PAGES && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 text-[var(--brand)] underline"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>{tHr(lang, "hrAddPage")}</span>
                    </button>
                  )}
                </div>

                {pages.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {pages.map((p, idx) => (
                      <div key={p.id} className="relative flex-shrink-0 w-20 h-24 rounded-xl overflow-hidden border border-[var(--border)] bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.displayDataUrl}
                          alt={`Page ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setPages((prev) => prev.filter((x) => x.id !== p.id))}
                          aria-label="Remove page"
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => runScan(false)}
                  className="w-full hm-btn-primary text-base"
                >
                  {tHr(lang, "hrScanNow")}
                </button>
              </div>
            )}

            {/* Local vs Optional AI Scanner status */}
            <div className="p-3 hm-card-subtle space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                  <Shield className="w-4 h-4 text-[var(--safe)]" strokeWidth={2} />
                  {tHr(lang, "hrLocalScannerBadge")}
                </span>
                {llmConfigured ? (
                  <button
                    type="button"
                    onClick={() => setUseAiScan((v) => !v)}
                    className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold border transition ${
                      useAiScan
                        ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                        : "bg-[var(--surface)] text-[var(--text)] border-[var(--border)]"
                    }`}
                  >
                    {useAiScan ? tHr(lang, "hrAiScannerBadge") : "Use AI scan"}
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-[var(--muted)]">
                    {tHr(lang, "hrAiKeyNotSet")}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--muted)]">{tHr(lang, "hrPrivacyNote")}</p>
            </div>

            {/* Try a sample report */}
            <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                <FileText className="w-3.5 h-3.5 text-[var(--brand)]" strokeWidth={2} />
                <span>{tHr(lang, "hrTrySample")}</span>
              </div>
              <div className="space-y-1.5">
                {SYNTHETIC_SAMPLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleRunSample(s)}
                    className="w-full min-h-[52px] px-3.5 py-2 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--brand)] text-left flex items-center gap-2.5 text-sm font-semibold text-[var(--text)] transition"
                  >
                    <FileText className="w-4 h-4 text-[var(--brand)] flex-shrink-0" strokeWidth={2} />
                    <span>{tHr(lang, s.titleKey)}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
