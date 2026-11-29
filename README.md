# Aahaar Mitra (आहार मित्र / ఆహార మిత్ర)

A voice-first, mobile-first PWA diet companion for adults in India (ages 40–75) managing **Type 2 Diabetes**, **Hypertension**, **High Cholesterol**, and **Food Allergies**. Works completely **keyless** out of the box using browser Web Speech + a deterministic local Indian food rules engine across 7 Indian languages (**Telugu, Hindi, Tamil, Kannada, Bengali, Marathi, English**).

---

## One-Command Start (Zero Keys Required)

```bash
docker compose up --build
```

Then open **http://localhost:3000** (Google Chrome on desktop or Android is recommended for full Web Speech API `SpeechRecognition` and `speechSynthesis` support across Indian locales).

To run locally without Docker:

```bash
npm install
npm run dev
```

Run the unit test suite:

```bash
npm test
```

---

## Keyless Default Path vs Optional Upgrades

Aahaar Mitra starts and serves the main mic screen on port `3000` with **no `.env` file and no API keys**. Every optional integration sits behind a clean TypeScript interface (`SttProvider`, `TtsProvider`, `ReasoningProvider`, `ProfileExtractor` in `src/lib/providers/types.ts`). When a key is absent, the UI and `/api/status` explicitly report **"Key not set"** and fall back cleanly.

| Capability | Keyless Default | Optional Env Var | Upgraded Provider |
| --- | --- | --- | --- |
| Speech-to-Text (STT) | Browser `SpeechRecognition` (`te-IN`, `hi-IN`, `en-IN`, etc.) | `SARVAM_API_KEY` | Sarvam AI `saaras:v4` (`codemix` mode) via `/api/stt` |
| Text-to-Speech (TTS) | Browser `speechSynthesis` (with `0.7x` slower mode & text notice if no voice installed) | `SARVAM_API_KEY` | Sarvam AI Bulbul `bulbul:v3` via `/api/tts` |
| Reasoning & Unknown Foods | Deterministic rules engine over 56 Indian foods + editable `rules.json` | `LLM_API_KEY` | OpenAI-compatible LLM reasoning via `/api/reason` |
| Prescription / Lab Extraction | Local regex text/voice parser + manual form | `LLM_API_KEY` | Multimodal LLM extraction via `/api/extract-profile` |

Copy `.env.example` to `.env` only if you want to enable optional keys.

---

## Architecture

```text
  [Mic / Text / Demo Mode]
            │
            ▼
  Speech Service (useSpeech: echoCancellation + noiseSuppression, 8s silence prompt)
            │
            ▼
  Language & Intent Service (intentService.ts: safety, non-diet, comparison, follow-up, code-switching)
            │
            ▼
  Food Matcher (matcher.ts: Unicode normalization + Fuse.js + Levenshtein across 7 scripts & romanized)
            │
            ├── Uncertain match? ──▶ 2-button ConfirmFood ("Did you say X or Y?")
            │
            ▼
  Rules Engine (rulesEngine.ts + src/data/rules.json + src/data/foods.json)
            │   + Encrypted Client Profile (profileStore.ts: WebCrypto AES-GCM in IndexedDB)
            ▼
  Verdict Card (Green/Amber/Red) + Spoken Output (useTTS: 2-3 short sentences, Replay & 0.7x Slower)
```

---

## Safety & Prototype Limitations

- **Dietary guidance only, never medical diagnosis.** Symptoms (chest pain, dizziness, blurred vision, extreme blood sugar) and non-diet medicine questions immediately escalate with *"Please contact your doctor"* and stop.
- **Allergies always override everything.** Nut, dairy, wheat/gluten, egg, and fish allergies force `Avoid` and filter unsafe alternatives.
- **Rules are conservative prototype defaults** stored in `src/data/rules.json` and labelled *"Prototype rules, to be reviewed by a dietitian"*.
- **Privacy:** Health profiles are stored **only on the user's device**, encrypted with WebCrypto AES-GCM in IndexedDB after explicit consent, with a one-tap **Delete My Data** button.
- **Browser speech limitation:** Web Speech API (`SpeechRecognition`) works best in Chrome/Edge; Firefox/Safari users or devices without mic permission can use the visible fallback text input or **Demo Mode**.
