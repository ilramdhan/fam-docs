import "server-only";
import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { toBase64 } from "@/lib/crypto/codec";
import { getDb } from "@/server/db";
import { userKeys } from "@/server/db/schema";
import { requireSession } from "@/server/session";

/** Public, client-safe view of a user's key row (all ciphertext; base64 so it crosses the RSC boundary as plain JSON). */
export type VaultKeysB64 = {
  publicKey: string; wrappedPrivateKey: string; recoveryWrappedPrivateKey: string;
  kdfAlg: string; kdfSalt: string; kdfIterations: number;
  /** null until created on first unlock after Phase 14 (migration). */
  signingPublicKey: string | null; wrappedSigningKey: string | null;
};

export async function getVaultKeys(userId: string): Promise<VaultKeysB64 | null> {
  const [k] = await getDb().select().from(userKeys).where(eq(userKeys.userId, userId)).limit(1);
  if (!k) return null;
  return {
    publicKey: toBase64(k.publicKey), wrappedPrivateKey: toBase64(k.wrappedPrivateKey),
    recoveryWrappedPrivateKey: toBase64(k.recoveryWrappedPrivateKey),
    kdfAlg: k.kdfAlg, kdfSalt: toBase64(k.kdfSalt), kdfIterations: k.kdfIterations,
    signingPublicKey: k.signingPublicKey && toBase64(k.signingPublicKey),
    wrappedSigningKey: k.wrappedSigningKey && toBase64(k.wrappedSigningKey),
  };
}

/**
 * Page guard: valid locale (raw params must never reach a redirect URL), signed in, and the user's keys (or null).
 * `need: "keys"` redirects to /setup-vault when the user has none — use it for (app) pages from Phase 5 on;
 * the client-side "locked -> /unlock" check is <VaultGate>.
 */
export async function vaultPage(rawLocale: string, opts: { fresh?: boolean } = {}) {
  if (!hasLocale(routing.locales, rawLocale)) notFound();
  const locale = rawLocale;
  const s = await requireSession(locale, opts);
  const keys = await getVaultKeys(s.user.id);
  return { locale, userId: s.user.id, keys, toSetup: () => redirect(`/${locale}/setup-vault`), toUnlock: () => redirect(`/${locale}/unlock`) };
}
