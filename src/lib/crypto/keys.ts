import { concat, fromBase64, random, toBase32, toBase64, utf8, type Bytes } from "./codec";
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

/**
 * User signing keypair: ECDSA P-256 / SHA-256. Only job: authenticate vault-key grants (SPEC §4.2), so a server that
 * controls `family_key_grants` can't hand a member a key of its own choosing.
 */
const EC = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIG = { name: "ECDSA", hash: "SHA-256" } as const;

export async function generateSigningKeyPair() {
  // extractable only to export pkcs8 for wrapping (vault.ts); the session key is re-imported non-extractable.
  const kp = await crypto.subtle.generateKey(EC, true, ["sign", "verify"]);
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey));
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
  return { spki, pkcs8 };
}
export const importSigningKey = (pkcs8: Bytes) => crypto.subtle.importKey("pkcs8", pkcs8, EC, false, ["sign"]);

const sha256 = async (b: Bytes) => new Uint8Array(await crypto.subtle.digest("SHA-256", b));
const u32 = (n: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
/** Length-prefixed field: no two different field lists encode to the same bytes. */
const field = (b: Bytes) => concat(u32(b.length), b);

/**
 * Identity fingerprint for manual verification (SPEC §4.2): first 160 bits of
 * SHA-256("famdocs|fp|v2" ‖ len‖encryption SPKI ‖ len‖signing SPKI), base32, 8 groups of 4.
 * Covers both keys, so one read-out authenticates the key you wrap to AND the key that signs grants.
 */
export async function fingerprint(spki: Bytes, signingSpki: Bytes): Promise<string> {
  const h = await sha256(concat(utf8("famdocs|fp|v2"), field(spki), field(signingSpki)));
  return toBase32(h.subarray(0, 20)).match(/.{4}/g)!.join(" ");
}

export type GrantFields = { familyId: string; keyVersion: number; recipientSpki: Bytes; wrapped: Bytes; signerId: string };

/** Canonical, domain-separated bytes a grant signature covers. Exported for tests. */
export async function grantMessage(f: GrantFields): Promise<Bytes> {
  if (!Number.isInteger(f.keyVersion) || f.keyVersion < 1 || f.keyVersion > 0xffffffff) throw new Error("Bad key version");
  return concat(
    utf8("famdocs|grant|v1"), field(utf8(f.familyId)), u32(f.keyVersion),
    field(await sha256(f.recipientSpki)), field(f.wrapped), field(utf8(f.signerId)),
  );
}

const sign = async (key: CryptoKey, f: GrantFields) =>
  new Uint8Array(await crypto.subtle.sign(SIG, key, await grantMessage(f)));

async function verify(signingSpki: Bytes, sig: Bytes, f: GrantFields): Promise<boolean> {
  if (sig.length !== 64) return false; // P1363 r‖s for P-256
  try {
    const pub = await crypto.subtle.importKey("spki", signingSpki, EC, false, ["verify"]);
    return await crypto.subtle.verify(SIG, pub, sig, await grantMessage(f));
  } catch { return false; }
}

/**
 * Legacy (pre-Phase-14) unsigned grants may be accepted by an explicit, warned user confirmation until this date, and
 * only for pre-Phase-14 users and on a device with no pin for that family (see openGrant); afterwards refused outright. A server can strip a signature to force this prompt (downgrade), so it is
 * deliberately time-boxed. ponytail: after the cutoff a member with only an unsigned grant needs remove + re-invite.
 */
export const LEGACY_UNSIGNED_UNTIL = Date.UTC(2027, 1, 1); // 2027-02-01
export const legacyGrantAllowed = (now = Date.now()) => now < LEGACY_UNSIGNED_UNTIL;

/** Why a grant was refused. UNSIGNED = unsigned row after the legacy cutoff; BAD = signature/key/pin doesn't check out; UNTRUSTED = my own grant isn't self-signed yet (can't re-grant). */
export class GrantError extends Error {
  constructor(readonly code: "UNSIGNED" | "BAD" | "UNTRUSTED") { super(`grant ${code}`); }
}

/** My unlocked identity (session.ts). All of it is authenticated by my own passphrase/recovery key. */
export type Me = {
  userId: string; privateKey: CryptoKey; publicKey: Bytes; signingKey: CryptoKey; signingPublicKey: Bytes;
  /** True only for pre-Phase-14 users (signing key created by migration; bound in its AAD, vault.ts). */
  legacyGrants: boolean;
};
/** A grant as served (base64). The server controls every field; nothing here is trusted until verified. */
export type GrantB64 = {
  wrapped: string; keyVersion: number; signature: string | null;
  granter: { userId: string; name: string; publicKey: string; signingPublicKey: string } | null;
};

const fieldsFor = (me: Me, familyId: string, g: GrantB64, signerId: string): GrantFields =>
  ({ familyId, keyVersion: g.keyVersion, recipientSpki: me.publicKey, wrapped: fromBase64(g.wrapped), signerId });

/** True only if I signed this grant myself (as creator, or by confirming the granter earlier — on any device). */
const selfSigned = async (me: Me, familyId: string, g: GrantB64) =>
  g.signature !== null && verify(me.signingPublicKey, fromBase64(g.signature), fieldsFor(me, familyId, g, me.userId));

export type Opened = { key: CryptoKey; pin: string } | { confirm: GrantB64["granter"]; pin: string };

/**
 * The ONLY way to get a family vault key from a grant.
 *  - I signed it myself → `{ key }`.
 *  - Else signed by the (server-named) granter → `{ confirm: granter }`: the user must compare the granter's
 *    fingerprint out of band, then endorseGrant. Unsigned legacy row (until LEGACY_UNSIGNED_UNTIL) → `{ confirm: null }`.
 *  - `pin` = this device's remembered vault-key hash for the family+version (or null): a key that differs from it is
 *    refused, so a device that ever held the real key can't be talked into a swapped one.
 * Throws GrantError otherwise — never a silent fallback. `pin` in the result is the value to remember.
 */
export async function openGrant(me: Me, familyId: string, g: GrantB64, pin: string | null = null, now = Date.now()): Promise<Opened> {
  const raw = await unwrapRaw(me.privateKey, fromBase64(g.wrapped), familyId, g.keyVersion).catch(() => { throw new GrantError("BAD"); });
  try {
    const tag = toBase64(await sha256(concat(utf8(`famdocs|vk-pin|${familyId}|`), raw)));
    // A family's vault key for a given version never legitimately changes, so a mismatch is always an attack —
    // even on a self-signed row (I may have been tricked into endorsing a swapped key on another device).
    if (pin !== null && pin !== tag) throw new GrantError("BAD");
    if (await selfSigned(me, familyId, g)) return { key: await importAesKey(raw), pin: tag };
    if (g.signature === null) {
      // A device that pinned this key got it via a signed grant: an unsigned row now is a downgrade, never legacy.
      // New (Phase 14+) users never had unsigned grants: an unsigned row for them is exactly attack (ii).
      if (pin !== null || !me.legacyGrants || !legacyGrantAllowed(now)) throw new GrantError("UNSIGNED");
      return { confirm: null, pin: tag };
    }
    const gr = g.granter;
    if (gr && gr.userId !== me.userId
      && await verify(fromBase64(gr.signingPublicKey), fromBase64(g.signature), fieldsFor(me, familyId, g, gr.userId))) {
      return { confirm: gr, pin: tag };
    }
    throw new GrantError("BAD");
  } finally { raw.fill(0); }
}

/**
 * After the user confirmed (granter fingerprint compared, or legacy accepted): re-run every check, then sign the grant
 * myself. Store the result as the grant's signature (acceptGrant); from then on openGrant accepts it on every device
 * and any later swap of the row fails my own signature.
 */
export async function endorseGrant(me: Me, familyId: string, g: GrantB64, pin: string | null = null, now = Date.now()): Promise<Bytes> {
  if ("key" in await openGrant(me, familyId, g, pin, now)) throw new GrantError("BAD"); // already mine
  return sign(me.signingKey, fieldsFor(me, familyId, g, me.userId));
}

/** OAEP label binds a wrapped vault key to its family + key version, so the server can't replay it elsewhere. */
const label = (familyId: string, keyVersion: number) => utf8(`famdocs|vault-key|${familyId}|${keyVersion}`);

/** New random family vault key + my own signed grant for it (family creator). */
export async function newVaultKey(me: Me, familyId: string, keyVersion = 1) {
  const raw = random(32);
  try {
    const wrapped = await wrapRaw(raw, me.publicKey, familyId, keyVersion);
    const signature = await sign(me.signingKey, { familyId, keyVersion, recipientSpki: me.publicKey, wrapped, signerId: me.userId });
    return { vaultKey: await importAesKey(raw), wrapped, signature };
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

/**
 * Grant to another member: only from a grant I signed myself (else a server-planted key would be propagated, with
 * MY signature, to the new member). Decrypt, re-encrypt raw bytes to their public key, sign, zero the buffer.
 * Caller MUST have verified `recipientSpki` by fingerprint — the server could otherwise substitute its own key.
 */
export async function grantVaultKey(me: Me, familyId: string, myGrant: GrantB64, recipientSpki: Bytes) {
  if (!(await selfSigned(me, familyId, myGrant))) throw new GrantError("UNTRUSTED");
  const { keyVersion } = myGrant;
  const raw = await unwrapRaw(me.privateKey, fromBase64(myGrant.wrapped), familyId, keyVersion);
  try {
    const wrapped = await wrapRaw(raw, recipientSpki, familyId, keyVersion);
    return { wrapped, signature: await sign(me.signingKey, { familyId, keyVersion, recipientSpki, wrapped, signerId: me.userId }) };
  } finally { raw.fill(0); }
}
