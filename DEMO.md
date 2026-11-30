# Aahaar Mitra — 3-Minute Demo Script

**Goal:** Show conversation memory, 3-option meal planning, exact staple quantities, curry pairings, and bilingual English/Telugu speech on `http://localhost:3000` with zero API keys.

---

## 0:00 – 0:30 | First Screen & Profile Selection
1. Open `http://localhost:3000` in Chrome.
2. Tap **Ravi Kumar** (`Type 2 Diabetes · HbA1c 8.2 · Metformin`).

## 0:30 – 1:15 | Staple Check -> Meal Suggestions -> Next Option
1. Ask **"Can I eat ragi roti?"** — show the Verdict Card with **"How many?"** and **"With what?"** chips underneath.
2. Ask **"what to eat for dinner"** — show the **Meal Card** with 3 complete plate options (staple + dal/protein + vegetable curry + salad), each with exact quantities.
3. Say **"next option"** or tap the chip -> switches to Option 2. Tap **"I'll have this"** -> logs the entire plate to the **Today** tab.

## 1:15 – 2:00 | Quantity & Curry Pairing Follow-ups
1. Ask **"how many chapatis for dinner"** — show the **Quantity Card** (`2 chapati (6 inch, about 40 g)`, curry/dal pairings, and hard-stop note).
2. Ask **"with which curry?"** — show the **Pairing Card** with 2–3 recommended curries/dals, 1–2 items to limit, and low-oil cooking method.

## 2:00 – 2:40 | Tanglish (`te-rom`) & Greeting Handling
1. Send **"dinner ki em tinali"** — show Auto mode switching to Telugu, rendering a Telugu Meal Card, and speaking in `te-IN`.
2. Send **"ela unnav"** — show a friendly Telugu greeting bubble + romanized line, with **no false food verdict**.

## 2:40 – 3:00 | Today Budget Bars & Safety
1. Open **Today** to show the logged meal and **Carbs / Sodium % budget bars**.
2. Send **"I have chest pain"** to demonstrate immediate safety escalation.
