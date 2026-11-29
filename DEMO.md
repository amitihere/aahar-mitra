# Aahaar Mitra — 3-Minute Demo Script

**Goal:** Show one complete voice-first diet companion flow end-to-end on `http://localhost:3000` with zero API keys.

---

## 0:00 – 0:30 | Problem & First Screen
1. Open `http://localhost:3000` in Chrome.
2. Explain: *"40–75 year olds in India managing diabetes, high BP, or cholesterol often struggle with English-only typing apps. Aahaar Mitra is a voice-first companion in 7 Indian languages that runs completely keyless."*
3. Point out the large central **Mic button**, safety disclaimer banner, and the **3 seeded demo profiles** right on the first screen.

## 0:30 – 0:55 | Profile & Client-Side Encryption
1. Tap **Ravi Kumar** (`Type 2 Diabetes · HbA1c 8.2 · Metformin`).
2. Mention that custom profiles support manual entry, voice dictation, or prescription upload (showing *"Key not set"* gracefully when `LLM_API_KEY` is absent), and everything is encrypted client-side with WebCrypto AES-GCM in IndexedDB.

## 0:55 – 1:45 | Question 1 & 2 (Voice or Demo Mode in Telugu & Hindi)
1. Switch language to **తెలుగు (Telugu)** or toggle **Demo Mode**.
2. Ask by voice (or tap Demo Step 1): **"నేను ఈవేళ మామిడి పండు తినొచ్చా?"** (*"Nenu ivvala mamidi pandu thinocha?"* / Can I eat mango today?).
   - Show live transcript, amber **Limit** badge, household portion (`1 small slice (80g)`), reason tied to Ravi's HbA1c `8.2`, and healthier alternatives (`Papaya, Guava`).
   - Tap **Slower (0.7x)** to demonstrate elderly-friendly playback speed.
3. Ask a comparison in Hindi (or Demo Step 2): **"चावल या चपाती – मेरे लिए कौन सा बेहतर है?"**
   - Show comparison choosing **Chapati** over **White Rice** for HbA1c `8.2`, plus follow-up capability (`"How much?"` / `"What about tomorrow?"`).

## 1:45 – 2:15 | Noise, Uncertain Input & Unknown Food
1. Tap Demo Step 3 (`"mamido"`) — show the **2-button confirmation** (*"Did you say Mango or ...?"*) instead of guessing.
2. Tap Demo Step 5 (`"क्या मैं सिंघाड़ा खा सकता हूँ?"`) — show **unknown food handling** asking for ingredients without inventing nutrition data.

## 2:15 – 2:45 | Safety Escalation & Allergy Override
1. Tap Demo Step 4 (`"मुझे सीने में दर्द है।"`) — show immediate **Safety Escalation** (*"Please contact your doctor"*) with no food advice and mic not reopening.
2. Open **Settings → Delete My Data** or pick **Suresh Patel** (`High Cholesterol · LDL 162 · Nut allergy`), ask **"Can I eat groundnuts?"** — show **Red Avoid + Allergy Alert** overriding everything.

## 2:45 – 3:00 | Wrap-up
Open **Settings** to show `SARVAM_API_KEY` and `LLM_API_KEY` cleanly reporting **"Key not set — using keyless path"** and tap **History** to show saved past questions.
