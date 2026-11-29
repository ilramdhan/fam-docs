/** Documents & storage rules (SPEC §4.4, §6). Pure: shared by server actions (authoritative) and UI (hints only). */
export const CATEGORIES = [
  "ktp", "kk", "sim", "stnk", "bpkb", "passport", "visa", "birth_cert",
  "marriage_cert", "npwp", "bpjs", "insurance", "diploma", "property", "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // plaintext, SPEC §4.4
export const MAX_FILES = 10;
/** Envelope `0x01 | iv12 | ct | tag16` (src/lib/crypto/file.ts) adds exactly 29 bytes. */
export const ENVELOPE_OVERHEAD = 29;
export const MAX_CIPHER_BYTES = MAX_FILE_BYTES + ENVELOPE_OVERHEAD;
export const PRESIGN_TTL_S = 300; // SPEC §4.4: 5 minutes

/**
 * Only types we can show safely. Decrypted bytes become blob: URLs on our origin, so an active type (text/html,
 * image/svg+xml) chosen by a malicious family member would be script on our origin. Images preview inline; the rest downloads.
 */
export const MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"] as const;
export const PREVIEWABLE = new Set<string>(["image/jpeg", "image/png", "image/webp"]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Object keys are built only from server-validated UUIDs — never from a client path or file name. */
export function objectKey(familyId: string, documentId: string, fileId: string) {
  if (![familyId, documentId, fileId].every((x) => UUID.test(x))) throw new Error("Invalid id");
  return `f/${familyId}/${documentId}/${fileId}`.toLowerCase();
}

/**
 * The single R2 origin, used both for signing and for CSP connect-src (risk e). `R2_ENDPOINT` overrides for local
 * S3-compatible stores (minio). Validated so nothing odd can be spliced into the CSP header. Null = not configured.
 */
export function r2Origin(env: { R2_ACCOUNT_ID?: string; R2_ENDPOINT?: string }): string | null {
  if (env.R2_ENDPOINT) {
    const u = new URL(env.R2_ENDPOINT);
    if (u.protocol !== "https:" && !(u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname))) {
      throw new Error("R2_ENDPOINT must be https (http only for localhost)");
    }
    return u.origin;
  }
  if (!env.R2_ACCOUNT_ID) return null;
  if (!/^[a-z0-9]{1,64}$/i.test(env.R2_ACCOUNT_ID)) throw new Error("Invalid R2_ACCOUNT_ID");
  return `https://${env.R2_ACCOUNT_ID.toLowerCase()}.r2.cloudflarestorage.com`;
}

/** Date-only strings (YYYY-MM-DD); expiry must not precede issue. */
export const datesError = (issuedAt: string | null, expiresAt: string | null) =>
  issuedAt && expiresAt && expiresAt < issuedAt ? "DATES" : null;
