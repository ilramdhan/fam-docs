import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { toBase64 } from "@/lib/crypto/codec";
import { EXPORT_INSTRUCTIONS, exportFilename } from "@/lib/privacy";
import { accessError } from "@/lib/rbac";
import { PDP_CONSENT_VERSION } from "@/lib/signup";
import { getDb } from "@/server/db";
import {
  auditLogs, documentFiles, documents, families, familyKeyGrants, memberships, notificationPrefs, personReminders, persons, userKeys, users,
} from "@/server/db/schema";
import { getSession, isFresh } from "@/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const b64 = (b: Uint8Array | null) => (b ? toBase64(b) : null);
const json = (body: object, status: number) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Data-subject export (SPEC §9). Ciphertext goes out as-is (base64) — the server never has plaintext of encrypted
 * fields. Never exported: password hash, TOTP secret/backup codes, sessions, OAuth tokens, passkey credentials, ip_hash.
 * Family content (persons/documents) only where the user currently passes the doc.read gate (same as the app).
 * ponytail: one in-memory JSON; fine for family scale. Upgrade: stream when exports reach many MB.
 */
export async function GET() {
  const s = await getSession();
  if (!s) return json({ code: "UNAUTHORIZED" }, 401);
  if (!isFresh(s)) return json({ code: "REAUTH" }, 403);
  const uid = s.user.id;
  const db = getDb();
  const now = new Date();

  const [u] = await db.select({
    id: users.id, email: users.email, name: users.name, locale: users.locale, createdAt: users.createdAt,
    emailVerified: users.emailVerified, twoFactorEnabled: users.twoFactorEnabled,
    pdpConsentAt: users.pdpConsentAt, pdpConsentVersion: users.pdpConsentVersion,
  }).from(users).where(eq(users.id, uid));
  if (!u) return json({ code: "UNAUTHORIZED" }, 401);
  const [k] = await db.select().from(userKeys).where(eq(userKeys.userId, uid));
  const [prefs] = await db.select().from(notificationPrefs).where(eq(notificationPrefs.userId, uid));

  const ms = await db.select({
    id: families.id, name: families.name, role: memberships.role, status: memberships.status, joinedAt: memberships.createdAt,
    require2fa: families.require2fa,
  }).from(memberships).innerJoin(families, eq(families.id, memberships.familyId))
    .where(and(eq(memberships.userId, uid), isNull(families.deletedAt))).orderBy(asc(families.name));
  const ids = ms.map((m) => m.id);
  const readable = new Set(ms.filter((m) => !accessError(m, m.require2fa, Boolean(u.twoFactorEnabled), "doc.read")).map((m) => m.id));
  const rIds = [...readable];

  const grants = ids.length ? await db.select().from(familyKeyGrants)
    .where(and(eq(familyKeyGrants.userId, uid), inArray(familyKeyGrants.familyId, ids))) : [];
  const ps = rIds.length ? await db.select().from(persons).where(inArray(persons.familyId, rIds)) : [];
  const ds = rIds.length ? await db.select().from(documents).where(inArray(documents.familyId, rIds)) : [];
  const prs = rIds.length ? await db.select().from(personReminders).where(inArray(personReminders.familyId, rIds)) : [];
  const fs = rIds.length ? await db.select({
    id: documentFiles.id, documentId: documentFiles.documentId, objectKey: documentFiles.objectKey, sizeBytes: documentFiles.sizeBytes,
    mime: documentFiles.mimeType, encryptedName: documentFiles.encryptedName, position: documentFiles.position, status: documentFiles.status,
  }).from(documentFiles).where(inArray(documentFiles.familyId, rIds)).orderBy(asc(documentFiles.position)) : [];
  const audit = await db.select({
    id: auditLogs.id, familyId: auditLogs.familyId, action: auditLogs.action, targetType: auditLogs.targetType,
    targetId: auditLogs.targetId, userAgent: auditLogs.userAgent, metadata: auditLogs.metadata, createdAt: auditLogs.createdAt,
  }).from(auditLogs).where(eq(auditLogs.actorUserId, uid)).orderBy(asc(auditLogs.id));

  const body = {
    formatVersion: 1, exportedAt: now.toISOString(), policyVersion: PDP_CONSENT_VERSION, instructions: EXPORT_INSTRUCTIONS,
    profile: u,
    vault: k ? {
      publicKey: b64(k.publicKey), wrappedPrivateKey: b64(k.wrappedPrivateKey), recoveryWrappedPrivateKey: b64(k.recoveryWrappedPrivateKey),
      kdf: { alg: k.kdfAlg, salt: b64(k.kdfSalt), iterations: k.kdfIterations }, keyVersion: k.keyVersion, createdAt: k.createdAt,
      signingPublicKey: b64(k.signingPublicKey), wrappedSigningKey: b64(k.wrappedSigningKey),
    } : null,
    families: ms.map((m) => ({
      id: m.id, name: m.name, role: m.role, status: m.status, joinedAt: m.joinedAt,
      grants: grants.filter((g) => g.familyId === m.id).map((g) => ({ keyVersion: g.keyVersion, wrappedVaultKey: b64(g.wrappedVaultKey), signature: b64(g.signature), createdAt: g.createdAt })),
      persons: readable.has(m.id) ? ps.filter((p) => p.familyId === m.id).map((p) => ({
        id: p.id, encryptedProfile: b64(p.encryptedProfile), linkedToMe: p.linkedUserId === uid,
        createdAt: p.createdAt, updatedAt: p.updatedAt, deletedAt: p.deletedAt,
      })) : null,
      // Opt-in anniversary emails: month-day + kind only (the plaintext the server holds about persons).
      personReminders: readable.has(m.id) ? prs.filter((r) => r.familyId === m.id).map((r) => ({ personId: r.personId, kind: r.kind, monthDay: r.monthDay, createdAt: r.createdAt })) : null,
      documents: readable.has(m.id) ? ds.filter((d) => d.familyId === m.id).map((d) => ({
        id: d.id, personId: d.personId, category: d.category, issuedAt: d.issuedAt, expiresAt: d.expiresAt,
        renewedFromId: d.renewedFromId, createdAt: d.createdAt, updatedAt: d.updatedAt,
        wrappedDek: b64(d.wrappedDek), encryptedMeta: b64(d.encryptedMeta),
        files: fs.filter((f) => f.documentId === d.id).map((f) => ({
          id: f.id, objectKey: f.objectKey, sizeBytes: f.sizeBytes, mime: f.mime, status: f.status, position: f.position, encryptedName: b64(f.encryptedName),
        })),
      })) : null,
    })),
    notificationPrefs: prefs ? { emailEnabled: prefs.emailEnabled, digest: prefs.digest, reminderDays: prefs.reminderDays } : null,
    auditLogs: audit,
  };

  await db.insert(auditLogs).values({
    actorUserId: uid, action: "account.export", targetType: "user", targetId: uid, metadata: { families: ms.length, documents: ds.length },
  });
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${exportFilename(now)}"`, "X-Content-Type-Options": "nosniff",
    },
  });
}
