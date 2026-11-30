import {
  HEALTH_DOCS_STORE,
  decryptJsonWithSharedKey,
  encryptJsonWithSharedKey,
  getSharedDB,
} from "@/lib/profileStore";
import type { HealthDocument } from "../domain/types";

const CONSENT_LS_KEY = "aahar_mitra_consent_health_records_v1";

export interface PurposeConsentRecord {
  purpose: "health-records";
  granted: boolean;
  grantedAt: number;
}

export function hasHealthRecordsConsent(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(CONSENT_LS_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<PurposeConsentRecord>;
    return parsed.purpose === "health-records" && parsed.granted === true;
  } catch {
    return false;
  }
}

export function grantHealthRecordsConsent(): void {
  if (typeof window === "undefined") return;
  const rec: PurposeConsentRecord = {
    purpose: "health-records",
    granted: true,
    grantedAt: Date.now(),
  };
  localStorage.setItem(CONSENT_LS_KEY, JSON.stringify(rec));
}

export function revokeHealthRecordsConsent(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(CONSENT_LS_KEY);
}

/**
 * Encrypt and persist a HealthDocument (pages + extracted JSON) in the shared AES-GCM IndexedDB store.
 * Never logs document contents or OCR text.
 */
export async function saveHealthDocument(doc: HealthDocument): Promise<void> {
  const encrypted = await encryptJsonWithSharedKey(doc);
  const db = await getSharedDB();
  await db.put(HEALTH_DOCS_STORE, {
    id: doc.id,
    profileId: doc.profileId,
    updatedAt: doc.updatedAt,
    encrypted,
  });
}

export async function loadHealthDocuments(profileId?: string): Promise<HealthDocument[]> {
  if (typeof window === "undefined") return [];
  try {
    const db = await getSharedDB();
    if (!db.objectStoreNames.contains(HEALTH_DOCS_STORE)) return [];
    const records = await db.getAll(HEALTH_DOCS_STORE);
    const docs: HealthDocument[] = [];
    for (const rec of records) {
      try {
        const doc = await decryptJsonWithSharedKey<HealthDocument>(rec.encrypted);
        if (doc && (!profileId || doc.profileId === profileId || doc.profileId === "default")) {
          docs.push(doc);
        }
      } catch {
        // Ignore records that fail decryption
      }
    }
    docs.sort((a, b) => {
      const da = a.documentDate ? new Date(a.documentDate).getTime() : a.createdAt;
      const dbTime = b.documentDate ? new Date(b.documentDate).getTime() : b.createdAt;
      return dbTime - da;
    });
    return docs;
  } catch {
    return [];
  }
}

export async function deleteHealthDocumentById(docId: string): Promise<void> {
  const db = await getSharedDB();
  if (db.objectStoreNames.contains(HEALTH_DOCS_STORE)) {
    await db.delete(HEALTH_DOCS_STORE, docId);
  }
}

export async function clearAllHealthDocuments(): Promise<void> {
  const db = await getSharedDB();
  if (db.objectStoreNames.contains(HEALTH_DOCS_STORE)) {
    await db.clear(HEALTH_DOCS_STORE);
  }
  revokeHealthRecordsConsent();
}

export async function exportHealthRecordsAsJson(profileId?: string): Promise<string> {
  const docs = await loadHealthDocuments(profileId);
  const sanitized = docs.map((d) => ({
    id: d.id,
    title: d.title,
    type: d.type,
    documentDate: d.documentDate,
    extractor: d.extractor,
    status: d.status,
    createdAt: new Date(d.createdAt).toISOString(),
    extracted: d.extracted,
  }));
  return JSON.stringify({ exportedAt: new Date().toISOString(), records: sanitized }, null, 2);
}
