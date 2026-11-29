import { random, toBase32, utf8, type Bytes } from "./codec";
import { importAesKey } from "./file";

/**
 * User keypair: RSA-OAEP-3072 / SHA-256 (SPEC §4.1).
 * Why not ECDH-P256 ECIES: the only asymmetric job is wrapping a 32-byte family vault key to a member. RSA-OAEP does that
 * in one native call with no ephemeral key, KDF or second cipher to get wrong, and OAEP's `label` gives us context binding.
 * Cost (bigger keys, slow keygen ~100ms-1s) is paid once per user.
 */
const RSA = { name: "RSA-OAEP", hash: "SHA-256" } as const;

export async function generateUserKeyPair() {
  // extractable: true is required ONLY so the private key can be exported as pkcs8 and wrapped by KEK/RKEK (vault.ts).
  // That instance never leaves setupVault(); the session key is re-imported non-extractable via importPrivateKey().
  const kp = await crypto.subtle.generateKey(
    { ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ["encrypt", "decrypt"],
  );
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey));
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
  return { spki, pkcs8 };
}

export const importPublicKey = (spki: Bytes) => crypto.subtle.importKey("spki", spki, RSA, false, ["encrypt"]);
export const importPrivateKey = (pkcs8: Bytes) => crypto.subtle.importKey("pkcs8", pkcs8, RSA, false, ["decrypt"]);

/** Fingerprint for manual verification (SPEC §4.2): first 160 bits of SHA-256(spki), base32, 8 groups of 4. */
export async function fingerprint(spki: Bytes): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", spki));
  return toBase32(h.subarray(0, 20)).match(/.{4}/g)!.join(" ");
}

/** OAEP label binds a wrapped vault key to its family + key version, so the server can't replay it elsewhere. */
const label = (familyId: string, keyVersion: number) => utf8(`famdocs|vault-key|${familyId}|${keyVersion}`);

/** New random family vault key. Returns the in-memory key and its grant for the creator. */
export async function newVaultKey(creatorSpki: Bytes, familyId: string, keyVersion = 1) {
  const raw = random(32);
  try {
    const wrapped = await wrapRaw(raw, creatorSpki, familyId, keyVersion);
    return { vaultKey: await importAesKey(raw), wrapped };
  } finally { raw.fill(0); }
}

async function wrapRaw(raw: Bytes, spki: Bytes, familyId: string, keyVersion: number): Promise<Bytes> {
  const pub = await importPublicKey(spki);
  return new Uint8Array(await crypto.subtle.encrypt({ name: "RSA-OAEP", label: label(familyId, keyVersion) }, pub, raw));
}

async function unwrapRaw(privateKey: CryptoKey, wrapped: Bytes, familyId: string, keyVersion: number): Promise<Bytes> {
  const raw = new Uint8Array(
    await crypto.subtle.decrypt({ name: "RSA-OAEP", label: label(familyId, keyVersion) }, privateKey, wrapped),
  );
  if (raw.length !== 32) { raw.fill(0); throw new Error("Bad vault key"); }
  return raw;
}

/** My grant -> non-extractable vault key. */
export async function unwrapVaultKey(privateKey: CryptoKey, wrapped: Bytes, familyId: string, keyVersion: number) {
  const raw = await unwrapRaw(privateKey, wrapped, familyId, keyVersion);
  try { return await importAesKey(raw); } finally { raw.fill(0); }
}

/**
 * Grant to another member (Phase 5): decrypt my own grant, re-encrypt raw bytes to their public key, zero the buffer.
 * The vault key itself stays non-extractable in memory; only this function briefly sees raw bytes.
 * Caller MUST have verified `recipientSpki` (fingerprint) — the server could otherwise substitute its own key.
 */
export async function grantVaultKey(
  privateKey: CryptoKey, myWrapped: Bytes, recipientSpki: Bytes, familyId: string, keyVersion: number,
): Promise<Bytes> {
  const raw = await unwrapRaw(privateKey, myWrapped, familyId, keyVersion);
  try { return await wrapRaw(raw, recipientSpki, familyId, keyVersion); } finally { raw.fill(0); }
}
