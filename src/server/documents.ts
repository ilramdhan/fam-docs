import "server-only";
import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { toBase64 } from "@/lib/crypto/codec";
import type { Perm } from "@/lib/rbac";
import { getDb } from "@/server/db";
import { documentFiles, documents, families, personReminders, persons } from "@/server/db/schema";
import { myGrant, requireFamily } from "@/server/family";
import { requireSession } from "@/server/session";
import { vaultPage } from "@/server/vault";

/**
 * Guard for the family-scoped document/people pages: valid locale + ids, signed in, keys, and `perm` in this family.
 * Pending key / 2FA problems are explained on the family page itself; everything else is a 404 (no probing).
 */
export async function familyPage(rawLocale: string, familyId: string, perm: Perm) {
  const v = await vaultPage(rawLocale);
  if (!v.keys) return v.toSetup();
  if (!z.uuid().safeParse(familyId).success) notFound();
  const s = await requireSession(v.locale);
  const g = await requireFamily(s.user.id, familyId, perm);
  if ("error" in g) {
    if (g.error === "NEED_2FA" || g.error === "PENDING_KEY") redirect(`/${v.locale}/family/${familyId}`);
    notFound();
  }
  const grant = await myGrant(s.user.id, familyId);
  if (!grant) notFound(); // active member without a grant can't decrypt anything
  return {
    locale: v.locale, userId: s.user.id, role: g.m.role, familyName: g.m.name,
    grant,
  };
}

/** All persons of the family (deleted ones too: their documents still point at them), as ciphertext. */
export async function personsOf(familyId: string) {
  const rows = await getDb().select({ id: persons.id, profile: persons.encryptedProfile, deletedAt: persons.deletedAt })
    .from(persons).where(eq(persons.familyId, familyId)).orderBy(asc(persons.createdAt));
  return rows.map((p) => ({ id: p.id, profile: toBase64(p.profile), deleted: p.deletedAt !== null }));
}

/** Opt-in anniversary email rows (month-day + kind only) of live persons. */
export async function personRemindersOf(familyId: string) {
  return getDb().select({ personId: personReminders.personId, kind: personReminders.kind, monthDay: personReminders.monthDay })
    .from(personReminders).where(eq(personReminders.familyId, familyId));
}

const docCols = {
  id: documents.id, personId: documents.personId, category: documents.category, wrappedDek: documents.wrappedDek,
  encryptedMeta: documents.encryptedMeta, issuedAt: documents.issuedAt, expiresAt: documents.expiresAt,
  renewedFromId: documents.renewedFromId, createdBy: documents.createdBy, createdAt: documents.createdAt,
};
type DocRow = Pick<typeof documents.$inferSelect, keyof typeof docCols>;
const docOut = (d: DocRow, files: { id: string; sizeBytes: number; mimeType: string; status: "pending" | "ready" }[]) => ({
  ...d, wrappedDek: toBase64(d.wrappedDek), encryptedMeta: toBase64(d.encryptedMeta), createdAt: d.createdAt.toISOString(),
  files: files.map((f) => ({ id: f.id, size: f.sizeBytes, mimeType: f.mimeType, ready: f.status === "ready" })),
});
export type DocView = ReturnType<typeof docOut>;

async function filesOf(docIds: string[]) {
  if (docIds.length === 0) return new Map<string, never[]>();
  const rows = await getDb().select({
    id: documentFiles.id, documentId: documentFiles.documentId, sizeBytes: documentFiles.sizeBytes,
    mimeType: documentFiles.mimeType, status: documentFiles.status,
  }).from(documentFiles).where(inArray(documentFiles.documentId, docIds)).orderBy(asc(documentFiles.position));
  const m = new Map<string, typeof rows>();
  for (const r of rows) m.set(r.documentId, [...(m.get(r.documentId) ?? []), r]);
  return m;
}

/** ponytail: whole family in one page; add keyset pagination when a family has hundreds of documents. */
export async function documentsOf(familyId: string) {
  const db = getDb();
  const [docs, [quota]] = await Promise.all([
    db.select(docCols).from(documents).where(and(eq(documents.familyId, familyId), isNull(documents.deletedAt)))
      .orderBy(asc(documents.expiresAt), desc(documents.createdAt)),
    db.select({ used: families.storageUsedBytes, quota: families.storageQuotaBytes }).from(families).where(eq(families.id, familyId)),
  ]);
  const files = await filesOf(docs.map((d) => d.id));
  return { docs: docs.map((d) => docOut(d, files.get(d.id) ?? [])), quota: quota! };
}

/** One document (scoped by family) plus its direct renewal links (renewed from / renewed into). */
export async function documentOf(familyId: string, docId: string) {
  const [doc] = await getDb().select(docCols).from(documents)
    .where(and(eq(documents.id, docId), eq(documents.familyId, familyId), isNull(documents.deletedAt)));
  if (!doc) return null;
  const links = await getDb().select({ id: documents.id, renewedFromId: documents.renewedFromId, expiresAt: documents.expiresAt })
    .from(documents).where(and(eq(documents.familyId, familyId), isNull(documents.deletedAt),
      or(eq(documents.renewedFromId, docId), doc.renewedFromId ? eq(documents.id, doc.renewedFromId) : undefined)));
  const files = await filesOf([docId]);
  return {
    doc: docOut(doc, files.get(docId) ?? []),
    renewedFrom: links.find((l) => l.id === doc.renewedFromId) ?? null,
    renewedInto: links.filter((l) => l.renewedFromId === docId),
  };
}
