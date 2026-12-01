"use server";

import { and, count, eq, inArray, isNull, sql, TransactionRollbackError } from "drizzle-orm";
import { z } from "zod";
import { getEnv } from "@/env";
import { fromBase64, type Bytes } from "@/lib/crypto/codec";
import { CATEGORIES, datesError, ENVELOPE_OVERHEAD, MAX_CIPHER_BYTES, MAX_FILES, MIME_TYPES, objectKey } from "@/lib/docs";
import { can, type Perm } from "@/lib/rbac";
import { getDb } from "@/server/db";
import { auditLogs, documentFiles, documents, families, persons } from "@/server/db/schema";
import { requireFamily } from "@/server/family";
import { getSession, isFresh } from "@/server/session";
import { deleteObjects, headSize, presignGet, presignPut } from "@/server/storage";

type Code =
  | "INVALID" | "REAUTH" | "NOT_FOUND" | "NEED_2FA" | "PENDING_KEY" | "FORBIDDEN" | "QUOTA" | "DATES"
  | "UPLOAD_MISSING" | "STORAGE" | "DEMO";
const DEMO_MAX_PERSONS = 50;
type Result<T = object> = ({ ok: true } & T) | { error: Code };
const fail = (error: Code) => ({ error }) as const;

/** REAUTH is returned, never redirected: a redirect reloads and drops the in-memory vault. */
async function session(fresh = false) {
  const s = await getSession();
  return s && (!fresh || isFresh(s)) ? s : null;
}

const b64 = (min: number, max: number) =>
  z.string().max(Math.ceil(max / 3) * 4).transform((s, ctx): Bytes => {
    try { const b = fromBase64(s); if (b.length >= min && b.length <= max) return b; } catch { /* fallthrough */ }
    ctx.addIssue({ code: "custom", message: "bad bytes" });
    return z.NEVER;
  });
const id = z.uuid();
const envelope = (maxPlain: number) => b64(ENVELOPE_OVERHEAD + 1, ENVELOPE_OVERHEAD + maxPlain);
const wrappedDek = b64(ENVELOPE_OVERHEAD + 32, ENVELOPE_OVERHEAD + 32); // sealed raw 32-byte DEK
const day = z.iso.date().nullable();
const docFields = {
  familyId: id, personId: id.nullable(), category: z.enum(CATEGORIES), encryptedMeta: envelope(16 * 1024), issuedAt: day, expiresAt: day,
};

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
const audit = (familyId: string, actorUserId: string, action: string, targetType: string, targetId: string, metadata?: object) =>
  ({ familyId, actorUserId, action, targetType, targetId, metadata });

/** Session + strict parse + RBAC gate inside one transaction (SPEC §4.4). Every action below goes through here. */
async function guarded<S extends z.ZodType<{ familyId: string }>, R>(
  input: unknown, schema: S, perm: Perm, fn: (tx: Tx, d: z.infer<S>, userId: string) => Promise<R>,
): Promise<R | { readonly error: Code }> {
  const s = await session();
  if (!s) return fail("REAUTH");
  const p = schema.safeParse(input);
  if (!p.success) return fail("INVALID");
  return getDb().transaction(async (tx) => {
    const g = await requireFamily(s.user.id, p.data.familyId, perm, tx);
    if ("error" in g) return fail(g.error);
    return fn(tx, p.data, s.user.id);
  });
}

/** null = family-wide document (no person) → nothing to check; otherwise same family + not deleted (IDOR guard). */
const livePerson = async (tx: Tx, familyId: string, personId: string | null) => personId === null ||
  tx.select({ id: persons.id }).from(persons)
    .where(and(eq(persons.id, personId), eq(persons.familyId, familyId), isNull(persons.deletedAt))).then((r) => r.length > 0);

// ---------- persons (vault-key encrypted profile, purpose `person|<personId>`) ----------

const personSchema = z.strictObject({ familyId: id, id, profile: envelope(48 * 1024) }); // ~24 KB photo data URL + fields + JSON

/** Id comes from the client (crypto.randomUUID) because it is bound into the AAD before the server sees it (risk i). */
export async function createPerson(input: unknown): Promise<Result> {
  return guarded(input, personSchema, "person.manage", async (tx, d, uid) => {
    if (getEnv().DEMO_MODE) { // shared demo family: cap visitor spam until the nightly reset (racy by design, soft cap)
      const [n] = await tx.select({ n: count() }).from(persons).where(eq(persons.familyId, d.familyId));
      if ((n?.n ?? 0) >= DEMO_MAX_PERSONS) return fail("DEMO");
    }
    const rows = await tx.insert(persons).values({ id: d.id, familyId: d.familyId, encryptedProfile: d.profile })
      .onConflictDoNothing().returning({ id: persons.id });
    if (rows.length === 0) return fail("INVALID"); // taken id (any family): never overwrite
    await tx.insert(auditLogs).values(audit(d.familyId, uid, "person.create", "person", d.id));
    return { ok: true } as const;
  });
}

export async function updatePerson(input: unknown): Promise<Result> {
  return guarded(input, personSchema, "person.manage", async (tx, d, uid) => {
    const rows = await tx.update(persons).set({ encryptedProfile: d.profile })
      .where(and(eq(persons.id, d.id), eq(persons.familyId, d.familyId), isNull(persons.deletedAt))).returning({ id: persons.id });
    if (rows.length === 0) return fail("NOT_FOUND");
    await tx.insert(auditLogs).values(audit(d.familyId, uid, "person.update", "person", d.id));
    return { ok: true } as const;
  });
}

/** Soft delete: documents.person_id is restrict, so their documents keep pointing at the tombstone. */
export async function deletePerson(input: unknown): Promise<Result> {
  if (getEnv().DEMO_MODE) return fail("DEMO");
  return guarded(input, z.strictObject({ familyId: id, id }), "person.manage", async (tx, d, uid) => {
    const rows = await tx.update(persons).set({ deletedAt: new Date() })
      .where(and(eq(persons.id, d.id), eq(persons.familyId, d.familyId), isNull(persons.deletedAt))).returning({ id: persons.id });
    if (rows.length === 0) return fail("NOT_FOUND");
    await tx.insert(auditLogs).values(audit(d.familyId, uid, "person.delete", "person", d.id));
    return { ok: true } as const;
  });
}

// ---------- documents ----------

const fileSchema = z.strictObject({
  id, size: z.number().int().min(ENVELOPE_OVERHEAD + 1).max(MAX_CIPHER_BYTES),
  mimeType: z.enum(MIME_TYPES),
});
const createSchema = z.strictObject({
  ...docFields, id, wrappedDek, renewedFromId: id.nullable(), files: z.array(fileSchema).min(1).max(MAX_FILES),
}).refine((d) => new Set([d.id, ...d.files.map((f) => f.id)]).size === d.files.length + 1, "duplicate ids");

/**
 * Creates the document and its files as `pending`, reserving their ciphertext bytes against the family quota in the
 * same transaction (single conditional UPDATE, so concurrent uploads can't overshoot). Files become `ready` only after
 * confirmUpload() HEAD-checks R2. Renew = a new document with `renewedFromId` (SPEC §7); the old one stays as history.
 * ponytail: reserve-then-confirm — abandoned uploads keep their reservation until the document is deleted (UI offers
 * that for incomplete documents); a cron sweep of old `pending` files can release them automatically (Phase 7).
 */
export async function createDocument(input: unknown): Promise<Result> {
  if (getEnv().DEMO_MODE) return fail("DEMO");
  return guarded(input, createSchema, "doc.create", async (tx, d, uid) => {
    if (datesError(d.issuedAt, d.expiresAt)) return fail("DATES");
    if (!(await livePerson(tx, d.familyId, d.personId))) return fail("NOT_FOUND");
    if (d.renewedFromId) {
      const [prev] = await tx.select({ id: documents.id }).from(documents)
        .where(and(eq(documents.id, d.renewedFromId), eq(documents.familyId, d.familyId), isNull(documents.deletedAt)));
      if (!prev) return fail("NOT_FOUND");
    }
    const total = d.files.reduce((n, f) => n + f.size, 0);
    const reserved = await tx.update(families).set({ storageUsedBytes: sql`${families.storageUsedBytes} + ${total}` })
      .where(and(eq(families.id, d.familyId), sql`${families.storageUsedBytes} + ${total} <= ${families.storageQuotaBytes}`))
      .returning({ id: families.id });
    if (reserved.length === 0) return fail("QUOTA");
    const doc = await tx.insert(documents).values({
      id: d.id, familyId: d.familyId, personId: d.personId, category: d.category, wrappedDek: d.wrappedDek,
      encryptedMeta: d.encryptedMeta, issuedAt: d.issuedAt, expiresAt: d.expiresAt, renewedFromId: d.renewedFromId, createdBy: uid,
    }).onConflictDoNothing().returning({ id: documents.id });
    if (doc.length === 0) tx.rollback(); // taken id: also undoes the quota reservation
    const files = await tx.insert(documentFiles).values(d.files.map((f, position) => ({
      id: f.id, documentId: d.id, familyId: d.familyId, objectKey: objectKey(d.familyId, d.id, f.id),
      sizeBytes: f.size, mimeType: f.mimeType, position, status: "pending" as const,
    }))).onConflictDoNothing().returning({ id: documentFiles.id });
    if (files.length !== d.files.length) tx.rollback();
    await tx.insert(auditLogs).values(audit(d.familyId, uid, d.renewedFromId ? "doc.renew" : "doc.create", "document", d.id,
      { category: d.category, files: d.files.length, bytes: total, ...(d.renewedFromId && { renewedFrom: d.renewedFromId }) }));
    return { ok: true } as const;
  }).catch(rolledBack);
}

/** tx.rollback() throws TransactionRollbackError; that only happens on a taken (client-chosen) id. */
function rolledBack(e: unknown): Result {
  if (e instanceof TransactionRollbackError) return fail("INVALID");
  throw e;
}

/** Fresh 5-minute PUT URL for one still-pending file (call right before uploading it; also used to retry). */
export async function uploadUrl(input: unknown): Promise<Result<{ url: string }>> {
  if (getEnv().DEMO_MODE) return fail("DEMO");
  return guarded(input, z.strictObject({ familyId: id, documentId: id, fileId: id }), "doc.create", async (tx, d, uid) => {
    // Creator only: another editor's PUT URL outlives confirmUpload (300 s) and could overwrite a ready file with junk.
    const [f] = await tx.select({ key: documentFiles.objectKey, size: documentFiles.sizeBytes }).from(documentFiles)
      .innerJoin(documents, eq(documents.id, documentFiles.documentId))
      .where(and(eq(documentFiles.id, d.fileId), eq(documentFiles.documentId, d.documentId), eq(documentFiles.familyId, d.familyId),
        eq(documentFiles.status, "pending"), isNull(documents.deletedAt), eq(documents.createdBy, uid)));
    if (!f) return fail("NOT_FOUND");
    return { ok: true as const, url: await presignPut(f.key, f.size) };
  });
}

/**
 * HEAD every pending file; exact size match → `ready`. A missing object leaves the file pending (UPLOAD_MISSING,
 * client may retry). A wrong size can't come from our signed PUT (content-length is signed), but if it happens the
 * object is deleted and the file stays pending — quota is always counted from our own recorded size.
 */
export async function confirmUpload(input: unknown): Promise<Result> {
  let bad: string[] = [];
  const r = await guarded(input, z.strictObject({ familyId: id, documentId: id }), "doc.create", async (tx, d) => {
    const files = await tx.select({ id: documentFiles.id, key: documentFiles.objectKey, size: documentFiles.sizeBytes })
      .from(documentFiles).where(and(eq(documentFiles.documentId, d.documentId), eq(documentFiles.familyId, d.familyId),
        eq(documentFiles.status, "pending"))).for("update");
    let sizes: (number | null)[];
    try { sizes = await Promise.all(files.map((f) => headSize(f.key))); } catch { return fail("STORAGE"); }
    const ok = files.filter((f, i) => sizes[i] === f.size).map((f) => f.id);
    bad = files.filter((f, i) => sizes[i] !== null && sizes[i] !== f.size).map((f) => f.key);
    if (ok.length) await tx.update(documentFiles).set({ status: "ready" }).where(inArray(documentFiles.id, ok));
    return ok.length === files.length ? { ok: true } as const : fail("UPLOAD_MISSING");
  });
  await deleteObjects(bad);
  return r;
}

const updateSchema = z.strictObject({ ...docFields, id });

/** Metadata edit with the same DEK (client re-seals `meta|<docId>`). Files are immutable; renew for a new version. */
export async function updateDocument(input: unknown): Promise<Result> {
  return guarded(input, updateSchema, "doc.create", async (tx, d, uid) => {
    if (datesError(d.issuedAt, d.expiresAt)) return fail("DATES");
    if (!(await livePerson(tx, d.familyId, d.personId))) return fail("NOT_FOUND");
    const rows = await tx.update(documents).set({
      personId: d.personId, category: d.category, encryptedMeta: d.encryptedMeta, issuedAt: d.issuedAt, expiresAt: d.expiresAt,
    }).where(and(eq(documents.id, d.id), eq(documents.familyId, d.familyId), isNull(documents.deletedAt))).returning({ id: documents.id });
    if (rows.length === 0) return fail("NOT_FOUND");
    await tx.insert(auditLogs).values(audit(d.familyId, uid, "doc.update", "document", d.id, { category: d.category }));
    return { ok: true } as const;
  });
}

/**
 * Hard delete (rows + R2 objects) and release the quota in the same transaction. The document row is locked first,
 * so a concurrent second delete finds nothing and can't double-decrement. Needs doc.delete + fresh session (SPEC §4.4),
 * except the creator may discard their own *incomplete* upload (some file still pending) with just doc.create.
 */
export async function deleteDocument(input: unknown): Promise<Result> {
  if (getEnv().DEMO_MODE) return fail("DEMO");
  const s = await session();
  if (!s) return fail("REAUTH");
  const p = z.strictObject({ familyId: id, id }).safeParse(input);
  if (!p.success) return fail("INVALID");
  const d = p.data;
  let keys: string[] = [];
  const r = await getDb().transaction(async (tx): Promise<Result> => {
    const g = await requireFamily(s.user.id, d.familyId, "doc.create", tx); // floor for both paths (gate before any lock)
    if ("error" in g) return fail(g.error);
    const [doc] = await tx.select({ createdBy: documents.createdBy }).from(documents)
      .where(and(eq(documents.id, d.id), eq(documents.familyId, d.familyId))).for("update");
    if (!doc) return fail("NOT_FOUND");
    const files = await tx.select({ key: documentFiles.objectKey, size: documentFiles.sizeBytes, status: documentFiles.status })
      .from(documentFiles).where(eq(documentFiles.documentId, d.id));
    const discard = doc.createdBy === s.user.id && files.some((f) => f.status === "pending");
    if (!discard && !can(g.m.role, "doc.delete")) return fail("FORBIDDEN");
    if (!discard && !isFresh(s)) return fail("REAUTH");
    await tx.delete(documents).where(and(eq(documents.id, d.id), eq(documents.familyId, d.familyId))); // cascades files
    const total = files.reduce((n, f) => n + f.size, 0);
    if (total > 0) {
      await tx.update(families).set({ storageUsedBytes: sql`${families.storageUsedBytes} - ${total}` }).where(eq(families.id, d.familyId));
    }
    await tx.insert(auditLogs).values(audit(d.familyId, s.user.id, discard ? "doc.discard" : "doc.delete", "document", d.id, { bytes: total }));
    keys = files.map((f) => f.key);
    return { ok: true } as const;
  });
  await deleteObjects(keys); // after commit: a rollback must never lose the object
  return r;
}

/** 5-minute GET URL for one ready file; the browser decrypts. Every download is audited. */
export async function downloadUrl(input: unknown): Promise<Result<{ url: string }>> {
  return guarded(input, z.strictObject({ familyId: id, documentId: id, fileId: id }), "doc.read", async (tx, d, uid) => {
    const [f] = await tx.select({ key: documentFiles.objectKey }).from(documentFiles)
      .innerJoin(documents, eq(documents.id, documentFiles.documentId))
      .where(and(eq(documentFiles.id, d.fileId), eq(documentFiles.documentId, d.documentId), eq(documentFiles.familyId, d.familyId),
        eq(documentFiles.status, "ready"), isNull(documents.deletedAt)));
    if (!f) return fail("NOT_FOUND");
    await tx.insert(auditLogs).values(audit(d.familyId, uid, "doc.download", "document", d.documentId, { fileId: d.fileId }));
    return { ok: true as const, url: await presignGet(f.key) };
  });
}
