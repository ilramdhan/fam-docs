import { fromBase32, random, toBase32, toBase64, type Bytes } from "./codec";
import { open, seal } from "./file";
import { deriveKek, deriveRkek, KDF_ITERATIONS, newKdfParams, type KdfParams } from "./kdf";
import { generateUserKeyPair, importPrivateKey } from "./keys";

/**
 * Recovery key: 32 random bytes -> base32 (52 chars, last 4 bits zero) -> 13 groups of 4, e.g. "ABCD-EFGH-…".
 * SPEC said "24 groups"; 13×4 is what encodes exactly 32 bytes. Input is case/space/dash-insensitive.
 */
export function formatRecoveryKey(raw: Bytes): string {
  return toBase32(raw).match(/.{1,4}/g)!.join("-");
}
export function parseRecoveryKey(s: string): Bytes {
  const raw = fromBase32(s.toUpperCase().replace(/[\s-]/g, ""));
  if (raw.length !== 32) throw new Error("Invalid recovery key");
  return raw;
}

/** AAD binds the wrapped private key to its public key: a server swapping `public_key` makes unlock fail loudly. */
const pubTag = async (spki: Bytes) => toBase64(new Uint8Array(await crypto.subtle.digest("SHA-256", spki)));
const kekPurpose = async (spki: Bytes) => `privkey|kek|${await pubTag(spki)}`;
const rkekPurpose = async (spki: Bytes) => `privkey|rkek|${await pubTag(spki)}`;

export type VaultSetup = {
  publicKey: Bytes;
  wrappedPrivateKey: Bytes;
  recoveryWrappedPrivateKey: Bytes;
  kdf: KdfParams;
  /** Non-extractable, ready for the in-memory session. */
  privateKey: CryptoKey;
  /** Show once, force the user to save it, then drop it. Never send to the server. */
  recoveryKey: string;
};

export async function setupVault(passphrase: string, iterations = KDF_ITERATIONS): Promise<VaultSetup> {
  const kdf = newKdfParams(iterations);
  const rk = random(32);
  const { spki, pkcs8 } = await generateUserKeyPair();
  try {
    const [kek, rkek] = await Promise.all([deriveKek(passphrase, kdf), deriveRkek(rk)]);
    return {
      publicKey: spki,
      wrappedPrivateKey: await seal(kek, pkcs8, await kekPurpose(spki)),
      recoveryWrappedPrivateKey: await seal(rkek, pkcs8, await rkekPurpose(spki)),
      kdf,
      privateKey: await importPrivateKey(pkcs8),
      recoveryKey: formatRecoveryKey(rk),
    };
  } finally { pkcs8.fill(0); rk.fill(0); }
}

async function openPrivateKey(key: CryptoKey, box: Bytes, purpose: string): Promise<CryptoKey> {
  const pkcs8 = await open(key, box, purpose);
  try { return await importPrivateKey(pkcs8); } finally { pkcs8.fill(0); }
}

/** Throws (OperationError) on wrong passphrase or tampered data. Returns a non-extractable private key. */
export async function unlockWithPassphrase(
  passphrase: string, k: { publicKey: Bytes; wrappedPrivateKey: Bytes; kdf: KdfParams }, floor = KDF_ITERATIONS,
): Promise<CryptoKey> {
  // Don't trust server-supplied params below our own floor (defence in depth). `floor` is overridable only for tests.
  if (k.kdf.iterations < floor) throw new Error("Unsupported KDF params");
  return openPrivateKey(await deriveKek(passphrase, k.kdf), k.wrappedPrivateKey, await kekPurpose(k.publicKey));
}

/**
 * Forgot passphrase: recovery key opens the private key, which is re-wrapped under a new passphrase (fresh salt).
 * The keypair and recovery wrapping stay the same, so existing family grants keep working.
 */
export async function recoverWithRecoveryKey(
  recoveryKey: string, newPassphrase: string,
  k: { publicKey: Bytes; recoveryWrappedPrivateKey: Bytes },
  iterations = KDF_ITERATIONS,
) {
  const rk = parseRecoveryKey(recoveryKey);
  let pkcs8: Bytes;
  try { pkcs8 = await open(await deriveRkek(rk), k.recoveryWrappedPrivateKey, await rkekPurpose(k.publicKey)); }
  finally { rk.fill(0); }
  try {
    const kdf = newKdfParams(iterations);
    const wrappedPrivateKey = await seal(await deriveKek(newPassphrase, kdf), pkcs8, await kekPurpose(k.publicKey));
    return { privateKey: await importPrivateKey(pkcs8), wrappedPrivateKey, kdf };
  } finally { pkcs8.fill(0); }
}
