import type { PageImage } from "../domain/types";

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_PAGES = 10;
const MAX_DIMENSION_PX = 2000;

export class FileValidationError extends Error {
  constructor(
    public readonly code: "file_too_large" | "too_many_pages" | "unsupported_type" | "heic_failed",
    message: string
  ) {
    super(message);
    this.name = "FileValidationError";
  }
}

export function isPdfFile(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

export function isHeicFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    file.type === "image/heic" ||
    file.type === "image/heif" ||
    name.endsWith(".heic") ||
    name.endsWith(".heif")
  );
}

export function isSupportedUpload(file: File): boolean {
  if (isPdfFile(file) || isHeicFile(file)) return true;
  const t = file.type.toLowerCase();
  const n = file.name.toLowerCase();
  if (["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(t)) return true;
  return /\.(jpe?g|png|webp)$/.test(n);
}

export function validateUploadFile(file: File, existingPagesCount = 0): void {
  if (existingPagesCount >= MAX_PAGES) {
    throw new FileValidationError("too_many_pages", "Maximum 10 pages allowed per document.");
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new FileValidationError("file_too_large", "File exceeds 10 MB limit.");
  }
  if (!isSupportedUpload(file)) {
    throw new FileValidationError("unsupported_type", "Unsupported file type.");
  }
}

async function convertHeicToJpegBlob(file: File): Promise<Blob> {
  try {
    const mod = await import("heic2any");
    const heic2any = mod.default || (mod as unknown as (opts: unknown) => Promise<Blob | Blob[]>);
    const out = await heic2any({
      blob: file,
      toType: "image/jpeg",
      quality: 0.9,
    });
    return Array.isArray(out) ? out[0] : out;
  } catch {
    throw new FileValidationError("heic_failed", "HEIC conversion failed.");
  }
}

async function loadImageDrawable(
  blob: Blob
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close?: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        close: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Assess brightness and edge sharpness to catch dark or blurry document photos.
 */
function assessImageQuality(imageData: ImageData): { isLowQuality: boolean; reason?: string } {
  const { data, width, height } = imageData;
  const step = Math.max(1, Math.floor((width * height) / 15000));
  let sumLum = 0;
  let count = 0;
  let edgeEnergy = 0;

  for (let y = 1; y < height - 1; y += step) {
    for (let x = 1; x < width - 1; x += step) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      sumLum += lum;
      count++;

      const rightIdx = (y * width + (x + 1)) * 4;
      const downIdx = ((y + 1) * width + x) * 4;
      const lumR = 0.299 * data[rightIdx] + 0.587 * data[rightIdx + 1] + 0.114 * data[rightIdx + 2];
      const lumD = 0.299 * data[downIdx] + 0.587 * data[downIdx + 1] + 0.114 * data[downIdx + 2];
      edgeEnergy += Math.abs(lum - lumR) + Math.abs(lum - lumD);
    }
  }

  if (count === 0) return { isLowQuality: false };
  const meanLum = sumLum / count;
  const meanEdge = edgeEnergy / count;

  if (meanLum < 55) {
    return { isLowQuality: true, reason: "dark" };
  }
  if (meanEdge < 6.5) {
    return { isLowQuality: true, reason: "blurry" };
  }
  return { isLowQuality: false };
}

/**
 * Preprocess an uploaded image file client-side:
 * - Converts HEIC -> JPEG
 * - Auto-rotates by EXIF and strips all EXIF/location metadata via clean canvas export
 * - Resizes to max 2000px
 * - Produces grayscale contrast-enhanced OCR image + quality assessment
 */
export async function preprocessImageFile(
  file: File | Blob,
  name = "page.jpg",
  idPrefix = "pg"
): Promise<PageImage> {
  let sourceBlob: Blob = file;
  if (file instanceof File && isHeicFile(file)) {
    sourceBlob = await convertHeicToJpegBlob(file);
  }

  const drawable = await loadImageDrawable(sourceBlob);
  try {
    const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(drawable.width, drawable.height));
    const targetW = Math.max(1, Math.round(drawable.width * scale));
    const targetH = Math.max(1, Math.round(drawable.height * scale));

    // 1. Clean RGB canvas (auto-rotated, resized, EXIF stripped)
    const displayCanvas = document.createElement("canvas");
    displayCanvas.width = targetW;
    displayCanvas.height = targetH;
    const dCtx = displayCanvas.getContext("2d")!;
    dCtx.fillStyle = "#ffffff";
    dCtx.fillRect(0, 0, targetW, targetH);
    drawable.draw(dCtx, targetW, targetH);

    const displayDataUrl = displayCanvas.toDataURL("image/jpeg", 0.88);
    const imgData = dCtx.getImageData(0, 0, targetW, targetH);
    const quality = assessImageQuality(imgData);

    // 2. Grayscale + contrast boost canvas for OCR
    const ocrCanvas = document.createElement("canvas");
    ocrCanvas.width = targetW;
    ocrCanvas.height = targetH;
    const oCtx = ocrCanvas.getContext("2d")!;
    const ocrPixels = oCtx.createImageData(targetW, targetH);
    const src = imgData.data;
    const dst = ocrPixels.data;
    const contrast = 1.45;

    for (let i = 0; i < src.length; i += 4) {
      const gray = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
      const boosted = Math.max(0, Math.min(255, Math.round((gray - 128) * contrast + 128)));
      dst[i] = boosted;
      dst[i + 1] = boosted;
      dst[i + 2] = boosted;
      dst[i + 3] = 255;
    }
    oCtx.putImageData(ocrPixels, 0, 0);
    const ocrDataUrl = ocrCanvas.toDataURL("image/png");

    return {
      id: `${idPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      mimeType: "image/jpeg",
      displayDataUrl,
      ocrDataUrl,
      width: targetW,
      height: targetH,
      qualityWarning: quality.isLowQuality ? quality.reason : undefined,
    };
  } finally {
    drawable.close?.();
  }
}
