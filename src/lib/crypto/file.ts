import { concat, fromUtf8, random, utf8, type Bytes } from "./codec";

/**
 * Symmetric envelope (SPEC §4.1): `0x01 | iv(12B) | AES-256-GCM ciphertext+tag(16B)`.
 * AAD = `0x01 | utf8("famdocs|" + purpose)`, so a ciphertext only opens under the exact purpose it was sealed for
 * (e.g. `file|<documentId>|<fileId>`); swapping blobs between records or between key types fails the tag check.
 * IV is random per call: safe for < 2^32 messages per key, far beyond one DEK/vault key's lifetime.
 */
export const V1 = 0x01;
const IV = 12;
const TAG = 16;

const aad = (purpose: string) => {
  if (!purpose) throw new Error("Empty AAD purpose"); // no unbound ciphertexts
  return concat(Uint8Array.of(V1), utf8(`famdocs|${purpose}`));
};

export async function seal(key: CryptoKey, plain: Bytes, purpose: string): Promise<Bytes> {
  const iv = random(IV);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(purpose) }, key, plain);
  return concat(Uint8Array.of(V1), iv, new Uint8Array(ct));
}

/** Throws on unknown version, truncation, wrong key, wrong purpose or any tampering. */
export async function open(key: CryptoKey, box: Bytes, purpose: string): Promise<Bytes> {
  if (box.length < 1 + IV + TAG || box[0] !== V1) throw new Error("Unsupported ciphertext");
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: box.subarray(1, 1 + IV), additionalData: aad(purpose) },
    key,
    box.subarray(1 + IV),
  );
  return new Uint8Array(pt);
}

/** Raw 32 bytes -> non-extractable AES-256-GCM key. Used for DEKs and family vault keys. */
export const importAesKey = (raw: Bytes) =>
  crypto.subtle.importKey("raw", raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);

/**
 * New DEK for a document. Raw bytes exist only long enough to seal them under the vault key;
 * the returned CryptoKey is non-extractable. Store `wrapped` in documents.wrapped_dek.
 */
export async function newDek(vaultKey: CryptoKey, documentId: string) {
  const raw = random(32);
  const wrapped = await seal(vaultKey, raw, `dek|${documentId}`);
  const dek = await importAesKey(raw);
  raw.fill(0);
  return { dek, wrapped };
}

export async function unwrapDek(vaultKey: CryptoKey, wrapped: Bytes, documentId: string) {
  const raw = await open(vaultKey, wrapped, `dek|${documentId}`);
  try { return await importAesKey(raw); } finally { raw.fill(0); }
}

export const encryptFile = (dek: CryptoKey, bytes: Bytes, documentId: string, fileId: string) =>
  seal(dek, bytes, `file|${documentId}|${fileId}`);
export const decryptFile = (dek: CryptoKey, box: Bytes, documentId: string, fileId: string) =>
  open(dek, box, `file|${documentId}|${fileId}`);

/** JSON under any AES key; `purpose` e.g. `meta|<documentId>` (DEK) or `person|<personId>` (vault key). */
export const encryptJson = (key: CryptoKey, value: unknown, purpose: string) =>
  seal(key, utf8(JSON.stringify(value)), purpose);
export const decryptJson = async <T = unknown>(key: CryptoKey, box: Bytes, purpose: string): Promise<T> =>
  JSON.parse(fromUtf8(await open(key, box, purpose))) as T;
