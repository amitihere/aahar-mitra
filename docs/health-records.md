# Health Records Feature (`src/features/health-records/`)

A self-contained module adding encrypted document upload/camera OCR, human-in-the-loop review, profile merging, trend tracking, and report-grounded dietary guidance to **Aahaar Mitra** without disrupting the core keyless flow.

## Architecture (5-Minute Overview)

```
src/features/health-records/
├── featureFlag.ts              # NEXT_PUBLIC_FEATURE_HEALTH_RECORDS (default true)
├── domain/
│   ├── types.ts                # Zod schemas (ExtractionResultSchema), DocumentExtractor port, HealthDocument
│   ├── labDictionary.ts        # 22 Indian lab markers, unit conversions, plausibility & critical bounds
│   ├── parser.ts               # Pure TS rule-based parser (Thyrocare/Lal PathLabs/SRL/Rx/diet tags)
│   └── grounding.ts            # Report citation, 90d stale check, hard diet constraints, voice intents
├── providers/
│   ├── imagePreprocess.ts      # Client-side HEIC->JPEG, EXIF strip via canvas, resize <=2000px, blur/light check
│   ├── LocalOcrExtractor.ts    # Default keyless adapter: local tesseract.js + pdfjs-dist (0 network calls)
│   ├── LlmVisionExtractor.ts   # Optional LLM vision adapter (/api/v1/records/extract when LLM_API_KEY is set)
│   └── syntheticSamples.ts     # Metadata for 3 watermarked synthetic reports in /public/samples/
├── application/
│   ├── recordsStore.ts         # Reuses profileStore AES-GCM key & aahar_mitra_db ("health_documents" store)
│   ├── profileMerge.ts         # Conflict detection, confirmed merge w/ provenance, clean delete rollback
│   ├── pipelineBridge.ts       # Hooks report intents & provenance citation into runDietPipeline
│   └── demoHelper.ts           # Scripted demo flow helper for sample report -> dinner recommendation
├── i18n/                       # {en,te,hi,ta,kn,bn,mr}.json merged via 1 line in src/i18n/index.ts
├── ui/                         # ConsentModal, UploadCaptureModal, ReviewConfirmView, DocumentDetailView, HealthTrendsChart, RecordsTab
└── tests/                      # Jest unit, integration, and end-to-end flow tests
```

## Keyless vs Optional AI Path

- **Default (Keyless, Zero External Requests):** `LocalOcrExtractor` uses `tesseract.js` pointing to bundled `/public/tesseract/{worker.min.js,*.wasm.js,lang/eng.traineddata.gz}` and `pdfjs-dist` pointing to `/public/pdfjs/pdf.worker.min.mjs`. Everything runs in the browser offline.
- **Optional (`LLM_API_KEY` set):** `LlmVisionExtractor` calls `POST /api/v1/records/extract`, which reads `LLM_API_KEY` from env, prompts for strict Zod JSON, and retries once on validation failure. Requires explicit per-document user consent before upload.

## Shared Codebase Touch Points

1. `package.json` / `package-lock.json` — added `zod`, `tesseract.js`, `@tesseract.js-data/eng`, `pdfjs-dist`, `heic2any`.
2. `.env.example` — added `NEXT_PUBLIC_FEATURE_HEALTH_RECORDS=true`.
3. `README.md` — added 1 documentation link line.
4. `src/i18n/index.ts` — merged `healthRecordsI18n` for `en` & `te`.
5. `src/lib/profileStore.ts` — added optional `labsSource`, `documents`, `dietaryRestrictions` fields on `UserProfile` and additive IndexedDB v2 `"health_documents"` store reusing `aahar_mitra_key`.
6. `src/lib/rulesEngine.ts` — added optional `sourceDocId` / `provenance` / `noConfirmedReport` on `RulesResult`, doctor dietary constraints, and 90-day stale report citation.
7. `src/lib/intentService.ts` — registered `report_summary`, `report_lab_query`, `report_upload`, `report_last_date`.
8. `src/lib/dietEngine.ts` — handled report intents and attached report grounding metadata to responses.
9. `src/components/VerdictCard.tsx` & `src/components/MealCard.tsx` — rendered tappable `"Based on your report"` chip.
10. `src/app/page.tsx` — added the `"Records"` bottom tab and Demo Mode scripted sample scan flow (gated behind `isHealthRecordsEnabled()`).

## Privacy, Safety & DPDP Act (2023) Compliance Note

- This module handles **personal health data**, which falls under India's **Digital Personal Data Protection Act, 2023 (DPDP Act)**.
- **Prototype protections implemented:** purpose-specific consent (`health-records`) before first upload, explicit secondary consent before any external AI scan, EXIF/GPS metadata stripping before storage, client-side AES-GCM encryption at rest in IndexedDB, zero logging of OCR text or extracted medical values, one-tap document deletion & `"Delete all records"`, and automatic doctor escalation for critical values (glucose >= 300 mg/dL, BP >= 180/120 mmHg).
- **Production additions required:** backend KMS/envelope encryption at rest, immutable consent & access audit logs (verifiable Data Principal consent artifacts), Data Fiduciary grievance officer contact & retention-period enforcement, and authenticated API sessions.
