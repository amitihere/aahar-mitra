import type { DocumentExtractor, ExtractionResult, PageImage, PdfFile } from "../domain/types";
import { parseMedicalDocumentText } from "../domain/parser";
import { MAX_PAGES } from "./imagePreprocess";

async function runLocalTesseractOnUrls(imageUrls: string[]): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  // Strictly point to bundled static assets under /public so ZERO external network requests occur
  const worker = await createWorker("eng", 1, {
    workerPath: "/tesseract/worker.min.js",
    corePath: "/tesseract",
    langPath: "/tesseract/lang",
    workerBlobURL: false,
    gzip: true,
  });

  try {
    const chunks: string[] = [];
    for (const url of imageUrls.slice(0, MAX_PAGES)) {
      const { data } = await worker.recognize(url);
      if (data?.text) {
        chunks.push(data.text);
      }
    }
    return chunks.join("\n\n");
  } finally {
    await worker.terminate();
  }
}

async function extractTextOrRenderPdf(pdf: PdfFile): Promise<{ text: string; renderedUrls: string[] }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(pdf.data) });
  const doc = await loadingTask.promise;
  const pageCount = Math.min(doc.numPages, MAX_PAGES);
  const textParts: string[] = [];

  for (let p = 1; p <= pageCount; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const lines = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .filter(Boolean);
    textParts.push(lines.join(" "));
  }

  const combinedText = textParts.join("\n").trim();
  if (combinedText.length >= 40) {
    return { text: combinedText, renderedUrls: [] };
  }

  // Scanned / image-only PDF: render pages to canvas for local Tesseract OCR
  const renderedUrls: string[] = [];
  if (typeof document !== "undefined") {
    for (let p = 1; p <= pageCount; p++) {
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport }).promise;
        renderedUrls.push(canvas.toDataURL("image/png"));
      }
    }
  }

  return { text: combinedText, renderedUrls };
}

/**
 * Default keyless local extractor using tesseract.js (with local /public assets)
 * and pdfjs-dist (falling back to OCR when PDF has no text layer).
 */
export class LocalOcrExtractor implements DocumentExtractor {
  readonly name = "local-ocr";
  readonly mode = "local" as const;

  isConfigured(): boolean {
    return true;
  }

  async extract(input: PageImage[] | PdfFile, _lang = "en"): Promise<ExtractionResult> {
    let rawText = "";

    if (Array.isArray(input)) {
      if (input.length === 0) {
        return parseMedicalDocumentText("");
      }

      // Run OCR on preprocessed grayscale images (or use bundled sample OCR text if present and OCR yields little)
      const urls = input.map((p) => p.ocrDataUrl || p.displayDataUrl);
      rawText = await runLocalTesseractOnUrls(urls);

      const sampleFallback = input
        .map((p) => p.sampleText)
        .filter(Boolean)
        .join("\n\n");
      if ((!rawText || rawText.trim().length < 25) && sampleFallback) {
        rawText = sampleFallback;
      }
    } else {
      const pdfRes = await extractTextOrRenderPdf(input);
      rawText = pdfRes.text;
      if (pdfRes.renderedUrls.length > 0) {
        const ocrText = await runLocalTesseractOnUrls(pdfRes.renderedUrls);
        if (ocrText.trim().length > rawText.trim().length) {
          rawText = ocrText;
        }
      }
    }

    return parseMedicalDocumentText(rawText);
  }
}
