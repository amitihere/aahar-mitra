# Aahaar Mitra (ఆహార మిత్ర)

A voice-first, mobile-first PWA diet companion for adults in India (ages 40–75) managing **Type 2 Diabetes**, **Hypertension**, **High Cholesterol**, and **Food Allergies**. Works completely **keyless** out of the box using browser Web Speech + a deterministic local Indian food & meal-planning engine in **English** and **Telugu** (including romanized Telugu / Tanglish) [ For Prototype ].

---

## One-Command Start (Zero Keys Required)

```bash
docker compose up --build
```

Open **http://localhost:3000** in **Google Chrome** (recommended for Web Speech API `SpeechRecognition` and `speechSynthesis`).

Local Node.js dev & tests:

```bash
npm install --legacy-peer-deps
npm test
npm run dev
```

---

## Key Features

- **Language Model (`Auto | తెలుగు | English`):** Detects English (`en`), Telugu script (`te`), and Tanglish (`te-rom`) per message (`src/lib/languageDetector.ts`). Replies and speaks in the detected language, with a toggleable romanized English-letter line under Telugu replies.
- **Conversation Memory & Follow-ups:** Tracks the last 5 turns (`lastFoods`, `lastMeal`, `lastOptions`) so elliptical follow-ups like *"how many?"*, *"with which curry?"*, *"next option"*, *"veg only"*, *"no rice"*, *"lighter"*, and *"I'll have this"* work naturally.
- **Deterministic Meal Planner:** Builds 3 ranked complete plate options (`staple` + `protein` + `curry` + `side`) across 87 Indian/Andhra/Telangana foods (`src/data/foods.json`), filtered by allergies, doctor notes, medication interactions, Today's carb/sodium budget, and recently avoided foods.
- **Quantity & Curry Pairing Engine:** Editable per-food, per-meal, per-tier quantities and pairings in `src/data/rules.json`, labelled *"Prototype defaults, to be reviewed by a dietitian"*.
- **Today Diary & Budget Bars:** Logs meals via voice or one tap (*"I'll have this"*), tracks carbs & sodium vs daily budget, and lets families copy a daily summary.
- **Health Records:** Encrypted document scanning, review & report-grounded answers — see [Health Records Design](docs/health-records.md).

---

## Keyless Default Path vs Optional Upgrades

Aahaar Mitra starts on port `3000` with **no `.env` file and no API keys**. Optional integrations sit behind swappable interfaces (`SttProvider`, `TtsProvider`, `ReasoningProvider`, `ProfileExtractor` in `src/lib/providers/types.ts`):

| Capability | Keyless Default | Optional Env Var | Upgraded Provider |
| --- | --- | --- | --- |
| Speech-to-Text (STT) | Browser `SpeechRecognition` (`te-IN` / `en-IN`) | `SARVAM_API_KEY` | Sarvam AI `saaras:v4` (`codemix`) via `/api/stt` |
| Text-to-Speech (TTS) | Browser `speechSynthesis` (`te-IN` / `en-IN` + `0.7x` slower) | `SARVAM_API_KEY` | Sarvam AI Bulbul `bulbul:v3` via `/api/tts` |
| Reasoning | Deterministic rules & meal-planner engine | `LLM_API_KEY` | OpenAI-compatible LLM via `/api/reason` (preserves rules numbers) |
| Prescription / Lab Extraction | Local regex parser + manual form | `LLM_API_KEY` | Multimodal LLM extraction via `/api/extract-profile` |
