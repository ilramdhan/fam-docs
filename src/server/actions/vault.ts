"use server";

import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getEnv } from "@/env";
import { fromBase64, type Bytes } from "@/lib/crypto/codec";
import { KDF_ALG, KDF_ITERATIONS, SALT_BYTES } from "@/lib/crypto/kdf";
import { getDb } from "@/server/db";
import { auditLogs, userKeys } from "@/server/db/schema";
import { getSession, isFresh } from "@/server/session";

type Result = { ok: true } | { error: "INVALID" | "EXISTS" | "NO_KEYS" | "REAUTH" | "DEMO" };

/**
 * Fresh session or null. Returns instead of redirecting: a redirect would navigate away and drop the in-memory
 * keys/recovery key the user may already have printed; the UI asks them to re-sign-in in another tab and retry.
 */
async function freshSession() {
  const s = await getSession();
  return s && isFresh(s) ? s : null;
}

const b64 = (min: number, max: number) =>
  z.string().max(Math.ceil(max / 3) * 4).transform((s, ctx): Bytes => {
    try {
      const b = fromBase64(s);
      if (b.length >= min && b.length <= max) return b;
    } catch { /* fallthrough */ }
    ctx.addIssue({ code: "custom", message: "bad bytes" });
    return z.NEVER;
  });

// Envelope v1 = 1 + 12 + pkcs8(RSA-3072 ≈ 1790) + 16. Generous bounds, but no unbounded blobs.
const wrapped = b64(1200, 2600).refine((b) => b[0] === 0x01, "envelope version");
const kdf = {
  kdfAlg: z.literal(KDF_ALG),
  kdfSalt: b64(SALT_BYTES, SALT_BYTES),
  // Floor never lowered; cap keeps a hostile client from making its own unlock unusable (and us store junk).
  kdfIterations: z.number().int().min(KDF_ITERATIONS).max(10_000_000),
};
// Signing key: P-256 SPKI is 91 bytes; envelope = 1 + 12 + pkcs8(~138) + 16.
const signing = { signingPublicKey: b64(91, 91), wrappedSigningKey: b64(150, 260).refine((b) => b[0] === 0x01, "envelope version") };
const SetupInput = z.strictObject({ publicKey: b64(300, 600), wrappedPrivateKey: wrapped, recoveryWrappedPrivateKey: wrapped, ...kdf, ...signing });
const SigningInput = z.strictObject(signing);
const RecoverInput = z.strictObject({ wrappedPrivateKey: wrapped, ...kdf });

/** The server can't check passphrases, but it can refuse anything that isn't an RSA-OAEP-3072/SHA-256 public key. */
async function isRsa3072(spki: Bytes) {
  try {
    const k = await crypto.subtle.importKey("spki", spki, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
    const a = k.algorithm as RsaHashedKeyAlgorithm;
    return a.modulusLength === 3072 && a.publicExponent.join() === "1,0,1";
  } catch { return false; }
}

/** Refuse anything that isn't an ECDSA P-256 public key (the server can't check the wrapped private half). */
async function isP256(spki: Bytes) {
  try {
    const k = await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return (k.algorithm as EcKeyAlgorithm).namedCurve === "P-256";
  } catch { return false; }
}

/**
 * First-time vault setup. The client calls this only AFTER the user confirmed saving the recovery kit (the recovery key
 * exists only in that tab's memory), so every stored vault has an acknowledged kit. If the save fails the UI keeps the
 * keys in memory and lets the user retry; closing the tab before saving discards everything. Never overwrites an existing row (insert … on conflict do nothing).
 * Fresh session required: a stolen old cookie must not be able to plant an attacker-controlled keypair.
 */
export async function saveVaultSetup(input: unknown): Promise<Result> {
  const s = await freshSession();
  if (!s) return { error: "REAUTH" };
  const p = SetupInput.safeParse(input);
  if (!p.success || !(await isRsa3072(p.data.publicKey)) || !(await isP256(p.data.signingPublicKey))) return { error: "INVALID" };
  const d = p.data;
  return getDb().transaction(async (tx) => {
    const rows = await tx.insert(userKeys).values({
      userId: s.user.id, publicKey: d.publicKey, wrappedPrivateKey: d.wrappedPrivateKey,
      recoveryWrappedPrivateKey: d.recoveryWrappedPrivateKey, kdfAlg: d.kdfAlg, kdfSalt: d.kdfSalt, kdfIterations: d.kdfIterations,
      signingPublicKey: d.signingPublicKey, wrappedSigningKey: d.wrappedSigningKey,
    }).onConflictDoNothing().returning({ id: userKeys.userId });
    if (rows.length === 0) return { error: "EXISTS" } as const;
    await tx.insert(auditLogs).values({ actorUserId: s.user.id, action: "vault.setup", targetType: "user" });
    return { ok: true } as const;
  });
}

/**
 * Recovery: replace only the passphrase wrapping + KDF params. public_key and recovery wrapping are never touched,
 * so family grants stay valid and the recovery key keeps working.
 * ponytail: the server can't prove the caller held the recovery key, so a fresh-session attacker could overwrite the
 * passphrase wrapping (DoS, recoverable with the recovery key; no key disclosure). Upgrade: proof-of-possession —
 * server encrypts a nonce to public_key, client must return it decrypted.
 */
export async function saveVaultRecovery(input: unknown): Promise<Result> {
  if (getEnv().DEMO_MODE) return { error: "DEMO" };
  const s = await freshSession();
  if (!s) return { error: "REAUTH" };
  const p = RecoverInput.safeParse(input);
  if (!p.success) return { error: "INVALID" };
  const d = p.data;
  return getDb().transaction(async (tx) => {
    const rows = await tx.update(userKeys)
      .set({ wrappedPrivateKey: d.wrappedPrivateKey, kdfAlg: d.kdfAlg, kdfSalt: d.kdfSalt, kdfIterations: d.kdfIterations })
      .where(eq(userKeys.userId, s.user.id)).returning({ id: userKeys.userId });
    if (rows.length === 0) return { error: "NO_KEYS" } as const;
    await tx.insert(auditLogs).values({ actorUserId: s.user.id, action: "vault.recover", targetType: "user" });
    return { ok: true } as const;
  });
}



/**
 * Migration (Phase 14): a pre-existing user's client creates its signing key on unlock and stores it here, once.
 * Never overwrites (WHERE signing_public_key IS NULL): replacing it would let a cookie thief swap the key that
 * authenticates this user's grants. A planted bogus pair can't be used — it fails to open on the real client
 * (GCM AAD binds it to both public keys) — so the worst case is a loud unlock error (DoS), not a key compromise.
 */
export async function saveSigningKey(input: unknown): Promise<Result> {
  const s = await getSession();
  if (!s) return { error: "REAUTH" };
  const p = SigningInput.safeParse(input);
  if (!p.success || !(await isP256(p.data.signingPublicKey))) return { error: "INVALID" };
  const rows = await getDb().update(userKeys).set(p.data)
    .where(and(eq(userKeys.userId, s.user.id), isNull(userKeys.signingPublicKey))).returning({ id: userKeys.userId });
  return rows.length ? { ok: true } : { error: "EXISTS" };
}
