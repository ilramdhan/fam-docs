import { random, utf8, type Bytes } from "./codec";

export const KDF_ALG = "PBKDF2-SHA256";
/** Production floor (OWASP 2023 for PBKDF2-SHA256). The server rejects anything lower. */
export const KDF_ITERATIONS = 600_000;
export const SALT_BYTES = 16;

export type KdfParams = { alg: typeof KDF_ALG; salt: Bytes; iterations: number };

/** Fresh params for a new passphrase. `iterations` is overridable only so tests can run fast. */
export function newKdfParams(iterations = KDF_ITERATIONS): KdfParams {
  return { alg: KDF_ALG, salt: random(SALT_BYTES), iterations };
}

/** Passphrase -> KEK (AES-256-GCM, non-extractable). NFKC so the same passphrase typed on another keyboard/OS matches. */
export async function deriveKek(passphrase: string, p: KdfParams): Promise<CryptoKey> {
  if (!passphrase) throw new Error("Empty passphrase");
  // ponytail: only PBKDF2 today; Argon2id (wasm) would be a second `alg` branch, chosen per stored user row.
  if (p.alg !== KDF_ALG || p.salt.length !== SALT_BYTES || !Number.isInteger(p.iterations) || p.iterations < 1) {
    throw new Error("Unsupported KDF params");
  }
  const base = await crypto.subtle.importKey("raw", utf8(passphrase.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: p.salt, iterations: p.iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Recovery key (32 random bytes, already full entropy) -> RKEK via HKDF-SHA256. No salt needed for uniform input. */
export async function deriveRkek(recoveryKey: Bytes): Promise<CryptoKey> {
  if (recoveryKey.length !== 32) throw new Error("Recovery key must be 32 bytes");
  const base = await crypto.subtle.importKey("raw", recoveryKey, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: utf8("famdocs/rkek/v1") },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
