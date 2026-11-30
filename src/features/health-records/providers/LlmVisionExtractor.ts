import {
  DocumentExtractor,
  ExtractionResult,
  ExtractionResultSchema,
  PageImage,
  PdfFile,
} from "../domain/types";

/**
 * Optional vision-capable LLM extractor. Active only when LLM_API_KEY is set on the server.
 * Requires explicit per-document user consent before sending images externally.
 */
export class LlmVisionExtractor implements DocumentExtractor {
  readonly name = "ai-vision";
  readonly mode = "ai" as const;

  constructor(private readonly configured = false) {}

  isConfigured(): boolean {
    return this.configured;
  }

  async extract(input: PageImage[] | PdfFile, lang = "en"): Promise<ExtractionResult> {
    if (!this.configured) {
      throw new Error("key_not_set");
    }

    const images = Array.isArray(input)
      ? input.slice(0, 4).map((p) => p.displayDataUrl)
      : [];

    if (images.length === 0) {
      throw new Error("AI vision scan requires image pages.");
    }

    const res = await fetch("/api/v1/records/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images, lang }),
    });

    const json = await res.json();
    if (res.status === 501 || json.error === "key_not_set") {
      throw new Error("key_not_set");
    }
    if (!res.ok) {
      throw new Error(json.message || "AI extraction failed");
    }

    return ExtractionResultSchema.parse(json.extraction);
  }
}
