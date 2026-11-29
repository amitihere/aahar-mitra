/**
 * profileStore.ts
 * Encrypted user-profile persistence using IndexedDB (via "idb") + WebCrypto AES-GCM.
 */

import { openDB, IDBPDatabase } from "idb";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface UserProfile {
  id: string;
  name: string;
  conditions: Array<"diabetes" | "hypertension" | "high_cholesterol">;
  medications: string[];
  labs: {
    hba1c?: number;
    fastingSugar?: number;
    ldl?: number;
    bp?: string;
  };
  allergies: string[];
  doctorNotes: string;
  consentGiven: boolean;
  createdAt: number;
  updatedAt: number;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const DB_NAME = "aahar_mitra_db";
const DB_VERSION = 1;
const STORE_NAME = "profiles";
const LS_KEY = "aahar_mitra_key";

// ─── DB helpers ──────────────────────────────────────────────────────────────

async function getDB(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    },
  });
}

// ─── Crypto helpers ──────────────────────────────────────────────────────────

/**
 * Generate a fresh AES-GCM 256-bit CryptoKey.
 */
export async function generateKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,          // extractable
    ["encrypt", "decrypt"]
  );
}

/**
 * Export a CryptoKey to a base-64 string.
 */
export async function exportKey(key: CryptoKey): Promise<string> {
  const raw = await crypto.subtle.exportKey("raw", key);
  return btoa(String.fromCharCode(...new Uint8Array(raw)));
}

/**
 * Import a base-64 string back to a CryptoKey.
 */
export async function importKey(b64: string): Promise<CryptoKey> {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    "raw",
    bytes,
    { name: "AES-GCM" },
    true,
    ["encrypt", "decrypt"]
  );
}

/**
 * Encrypt a UserProfile.
 * Returns a base-64 string of `<12-byte IV> || <ciphertext>`.
 */
export async function encryptProfile(
  profile: UserProfile,
  key: CryptoKey
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(profile));

  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext
  );

  // Prepend IV to ciphertext
  const combined = new Uint8Array(iv.byteLength + ciphertext.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertext), iv.byteLength);

  return btoa(String.fromCharCode(...combined));
}

/**
 * Decrypt a base-64 blob back to a UserProfile.
 */
export async function decryptProfile(
  encrypted: string,
  key: CryptoKey
): Promise<UserProfile> {
  const combined = Uint8Array.from(atob(encrypted), (c) => c.charCodeAt(0));
  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);

  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext
  );

  return JSON.parse(new TextDecoder().decode(plaintext)) as UserProfile;
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Encrypt the profile and persist:
 *   - encryption key (base-64) → localStorage
 *   - { id, encrypted } record  → IndexedDB
 */
export async function saveProfile(profile: UserProfile): Promise<void> {
  // 1. Load or create the key
  let key: CryptoKey;
  const storedB64 = localStorage.getItem(LS_KEY);
  if (storedB64) {
    key = await importKey(storedB64);
  } else {
    key = await generateKey();
    const b64 = await exportKey(key);
    localStorage.setItem(LS_KEY, b64);
  }

  // 2. Encrypt
  const encrypted = await encryptProfile(profile, key);

  // 3. Write to IndexedDB
  const db = await getDB();
  await db.put(STORE_NAME, { id: profile.id, encrypted });
}

/**
 * Load the most-recently-saved profile from IndexedDB and decrypt it.
 * Returns null if no profile exists or if the key is missing.
 */
export async function loadProfile(): Promise<UserProfile | null> {
  const b64Key = localStorage.getItem(LS_KEY);
  if (!b64Key) return null;

  const db = await getDB();
  const all = await db.getAll(STORE_NAME);
  if (!all.length) return null;

  // Pick the record with the latest updatedAt after decryption
  const key = await importKey(b64Key);

  let latest: UserProfile | null = null;
  for (const record of all) {
    try {
      const profile = await decryptProfile(record.encrypted, key);
      if (!latest || profile.updatedAt > latest.updatedAt) {
        latest = profile;
      }
    } catch {
      // Skip records that cannot be decrypted (tampered / wrong key)
    }
  }

  return latest;
}

/**
 * Delete all profile records from IndexedDB and remove the key from localStorage.
 */
export async function deleteProfile(): Promise<void> {
  localStorage.removeItem(LS_KEY);
  const db = await getDB();
  await db.clear(STORE_NAME);
}

// ─── Demo Profiles ───────────────────────────────────────────────────────────

const NOW = Date.now();

export const DEMO_PROFILES: UserProfile[] = [
  {
    id: "demo-ravi-001",
    name: "Ravi Kumar",
    conditions: ["diabetes"],
    medications: ["Metformin 500 mg (twice daily)", "Glimepiride 1 mg (morning)"],
    labs: {
      hba1c: 8.2,
      fastingSugar: 148,
    },
    allergies: [],
    doctorNotes:
      "Patient has Type 2 diabetes, poorly controlled. Advised low-glycaemic diet, avoid refined carbs and sugary drinks. Follow up in 6 weeks for HbA1c recheck.",
    consentGiven: true,
    createdAt: NOW - 86_400_000 * 30,
    updatedAt: NOW - 86_400_000 * 2,
  },
  {
    id: "demo-leela-002",
    name: "Leela Sharma",
    conditions: ["hypertension"],
    medications: [
      "Amlodipine 5 mg (morning)",
      "Telmisartan 40 mg (morning)",
    ],
    labs: {
      bp: "148/94",
    },
    allergies: ["Aspirin"],
    doctorNotes:
      "Stage 2 hypertension. Strict low-sodium diet recommended — limit salt to < 1500 mg/day. Avoid pickles, papads, and processed foods. Avoid Aspirin entirely.",
    consentGiven: true,
    createdAt: NOW - 86_400_000 * 60,
    updatedAt: NOW - 86_400_000 * 5,
  },
  {
    id: "demo-suresh-003",
    name: "Suresh Patel",
    conditions: ["high_cholesterol"],
    medications: ["Atorvastatin 20 mg (bedtime)"],
    labs: {
      ldl: 162,
    },
    allergies: ["Nuts (all tree nuts and peanuts)"],
    doctorNotes:
      "LDL significantly elevated. Heart-healthy diet: increase soluble fibre (oats, barley), reduce saturated fats, avoid trans fats. Strict nut allergy — carry EpiPen. Recheck lipid panel in 3 months.",
    consentGiven: true,
    createdAt: NOW - 86_400_000 * 10,
    updatedAt: NOW - 86_400_000 * 1,
  },
];
