import { fromBase32, random, toBase32, toBase64, utf8, type Bytes } from "./codec";
import { open, seal } from "./file";
import { deriveKek, deriveRkek, KDF_ITERATIONS, newKdfParams, type KdfParams } from "./kdf";
import { generateSigningKeyPair, generateUserKeyPair, importPrivateKey, importSigningKey } from "./keys";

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
/**
 * `origin` records how the signing key came to be: "setup" (vault created in Phase 14+) or "migrated" (created on
 * unlock for a pre-Phase-14 user). It is in the AAD, so the server can't relabel it: only "migrated" users can have
 * legitimate unsigned legacy grants, and only they ever get the legacy prompt (openGrant).
 */
type Origin = "setup" | "migrated";
const sigPurpose = async (o: Origin, spki: Bytes, sigSpki: Bytes) => `sigkey|${o}|${await pubTag(spki)}|${await pubTag(sigSpki)}`;

/**
 * SKEK: AES key HKDF-derived from my RSA private key bytes (pkcs8), which only I can open (passphrase OR recovery key).
 * Wrapping the signing key under it (a) survives recovery unchanged and (b) lets an existing user's signing key be
 * created on a plain unlock, with no recovery key at hand. GCM + AAD over both public keys: the server can neither
 * forge a wrapped signing key nor swap signing_public_key without unlock failing loudly.
 */
async function deriveSkek(pkcs8: Bytes) {
  const base = await crypto.subtle.importKey("raw", pkcs8, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: utf8("famdocs/skek/v1") },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}

export type SigningKeys = { signingPublicKey: Bytes | null; wrappedSigningKey: Bytes | null };
/** Signing key in memory; `created` is set when it was just generated and must be saved (saveSigningKey). */
export type Signing = {
  signingKey: CryptoKey; signingPublicKey: Bytes; legacyGrants: boolean;
  created?: { signingPublicKey: Bytes; wrappedSigningKey: Bytes };
};

async function newSigning(skek: CryptoKey, spki: Bytes, o: Origin): Promise<Signing> {
  const s = await generateSigningKeyPair();
  try {
    const wrappedSigningKey = await seal(skek, s.pkcs8, await sigPurpose(o, spki, s.spki));
    return {
      signingKey: await importSigningKey(s.pkcs8), signingPublicKey: s.spki, legacyGrants: o === "migrated",
      created: { signingPublicKey: s.spki, wrappedSigningKey },
    };
  } finally { s.pkcs8.fill(0); }
}

/** Open my stored signing key, or (migration: none stored yet) create one. A half-present pair is tampering. */
async function signingFor(pkcs8: Bytes, spki: Bytes, k: SigningKeys): Promise<Signing> {
  const skek = await deriveSkek(pkcs8);
  if (!k.signingPublicKey && !k.wrappedSigningKey) return newSigning(skek, spki, "migrated");
  if (!k.signingPublicKey || !k.wrappedSigningKey) throw new Error("Bad signing key");
  const { signingPublicKey: sp, wrappedSigningKey: w } = k;
  const tryOpen = async (o: Origin) => ({ o, sk: await open(skek, w, await sigPurpose(o, spki, sp)) });
  const { o, sk } = await tryOpen("setup").catch(() => tryOpen("migrated"));
  try { return { signingKey: await importSigningKey(sk), signingPublicKey: sp, legacyGrants: o === "migrated" }; } finally { sk.fill(0); }
}

export type VaultSetup = {
  publicKey: Bytes;
  wrappedPrivateKey: Bytes;
  recoveryWrappedPrivateKey: Bytes;
  kdf: KdfParams;
  signingPublicKey: Bytes;
  wrappedSigningKey: Bytes;
  /** Non-extractable, ready for the in-memory session. */
  privateKey: CryptoKey;
  signingKey: CryptoKey;
  /** Show once, force the user to save it, then drop it. Never send to the server. */
  recoveryKey: string;
};

export async function setupVault(passphrase: string, iterations = KDF_ITERATIONS): Promise<VaultSetup> {
  const kdf = newKdfParams(iterations);
  const rk = random(32);
  const { spki, pkcs8 } = await generateUserKeyPair();
  try {
    const [kek, rkek] = await Promise.all([deriveKek(passphrase, kdf), deriveRkek(rk)]);
    const sig = await newSigning(await deriveSkek(pkcs8), spki, "setup");
    return {
      publicKey: spki,
      signingPublicKey: sig.signingPublicKey,
      wrappedSigningKey: sig.created!.wrappedSigningKey,
      signingKey: sig.signingKey,
      wrappedPrivateKey: await seal(kek, pkcs8, await kekPurpose(spki)),
      recoveryWrappedPrivateKey: await seal(rkek, pkcs8, await rkekPurpose(spki)),
      kdf,
      privateKey: await importPrivateKey(pkcs8),
      recoveryKey: formatRecoveryKey(rk),
    };
  } finally { pkcs8.fill(0); rk.fill(0); }
}

/** Throws (OperationError) on wrong passphrase or tampered data. Returns non-extractable private + signing keys. */
export async function unlockWithPassphrase(
  passphrase: string, k: { publicKey: Bytes; wrappedPrivateKey: Bytes; kdf: KdfParams } & SigningKeys, floor = KDF_ITERATIONS,
): Promise<{ privateKey: CryptoKey } & Signing> {
  // Don't trust server-supplied params below our own floor (defence in depth). `floor` is overridable only for tests.
  if (k.kdf.iterations < floor) throw new Error("Unsupported KDF params");
  const pkcs8 = await open(await deriveKek(passphrase, k.kdf), k.wrappedPrivateKey, await kekPurpose(k.publicKey));
  try { return { privateKey: await importPrivateKey(pkcs8), ...await signingFor(pkcs8, k.publicKey, k) }; }
  finally { pkcs8.fill(0); }
}

/**
 * Forgot passphrase: recovery key opens the private key, which is re-wrapped under a new passphrase (fresh salt).
 * The keypair and recovery wrapping stay the same, so existing family grants keep working.
 */
export async function recoverWithRecoveryKey(
  recoveryKey: string, newPassphrase: string,
  k: { publicKey: Bytes; recoveryWrappedPrivateKey: Bytes } & SigningKeys,
  iterations = KDF_ITERATIONS,
) {
  const rk = parseRecoveryKey(recoveryKey);
  let pkcs8: Bytes;
  try { pkcs8 = await open(await deriveRkek(rk), k.recoveryWrappedPrivateKey, await rkekPurpose(k.publicKey)); }
  finally { rk.fill(0); }
  try {
    const kdf = newKdfParams(iterations);
    const wrappedPrivateKey = await seal(await deriveKek(newPassphrase, kdf), pkcs8, await kekPurpose(k.publicKey));
    return { privateKey: await importPrivateKey(pkcs8), wrappedPrivateKey, kdf, ...await signingFor(pkcs8, k.publicKey, k) };
  } finally { pkcs8.fill(0); }
}
