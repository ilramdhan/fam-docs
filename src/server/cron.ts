import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/env";
import { and, asc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, notExists, or, sql } from "drizzle-orm";
import type { Category } from "@/lib/docs";
import { addDays, daysLeft, DEFAULT_REMINDER_DAYS, digestEmail, EMAIL_CAP, MAX_REMINDER_DAY, threshold, utcToday } from "@/lib/reminders";
import { getDb } from "@/server/db";
import { ANNIVERSARY_STEPS, anniversaryEmail, dueMonthDays, nextOccurrence, type AnniversaryKind } from "@/lib/anniversaries";
import {
  auditLogs, documentFiles, documents, families, invitations, memberships, notificationPrefs, personReminderLogs, personReminders, persons,
  reminderLogs, sessions, users, verifications,
} from "@/server/db/schema";
import { sendEmail } from "@/server/email";
import { deleteObjects } from "@/server/storage";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** `Authorization: Bearer $CRON_SECRET` (Vercel Cron). Hashing first makes the compare length-independent; empty secret fails closed. */
export function cronAuthorized(req: Request) {
  const secret = getEnv().CRON_SECRET;
  if (!secret) return false;
  return timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}

const BATCH = 200; // SPEC §6: keyset pagination, batch 200
const PENDING_TTL_MS = 86_400_000;

/**
 * Risk p: release abandoned uploads (`pending` files older than 1 day). Per batch, one tx: lock the documents first
 * (same order as deleteDocument, so a concurrent user delete can't decrement the same bytes twice), then their old
 * pending files with SKIP LOCKED (a running confirmUpload holds those). Refund = the recorded ciphertext sizes, exactly
 * what createDocument reserved. A document left with no files was never usable → deleted like a discard.
 * R2 objects are deleted after commit (best effort; a failed delete leaves an orphan object, never a lost one).
 */
export async function purgePending(deadline: number) {
  const db = getDb();
  const cutoff = new Date(Date.now() - PENDING_TTL_MS);
  const old = and(eq(documentFiles.status, "pending"), lt(documentFiles.createdAt, cutoff));
  let cursor = "00000000-0000-0000-0000-000000000000";
  let files = 0, docs = 0, bytes = 0;
  while (Date.now() < deadline) {
    const r = await db.transaction(async (tx) => {
      const ds = await tx.select({ id: documents.id, familyId: documents.familyId }).from(documents)
        .where(and(gt(documents.id, cursor), sql`exists (select 1 from ${documentFiles} where ${documentFiles.documentId} = ${documents.id} and ${old})`))
        .orderBy(asc(documents.id)).limit(BATCH).for("update", { skipLocked: true });
      if (ds.length === 0) return null;
      const fs = await tx.select({ id: documentFiles.id, documentId: documentFiles.documentId, key: documentFiles.objectKey, size: documentFiles.sizeBytes })
        .from(documentFiles).where(and(inArray(documentFiles.documentId, ds.map((d) => d.id)), old)).for("update", { skipLocked: true });
      if (fs.length) await tx.delete(documentFiles).where(inArray(documentFiles.id, fs.map((f) => f.id)));
      const emptied = new Set((await tx.delete(documents).where(and(
        inArray(documents.id, ds.map((d) => d.id)),
        notExists(tx.select({ x: sql`1` }).from(documentFiles).where(eq(documentFiles.documentId, documents.id))),
      )).returning({ id: documents.id })).map((d) => d.id));
      const perFamily = new Map<string, number>(), perDoc = new Map<string, { n: number; bytes: number }>();
      const famOf = new Map(ds.map((d) => [d.id, d.familyId]));
      for (const f of fs) {
        const fam = famOf.get(f.documentId)!;
        perFamily.set(fam, (perFamily.get(fam) ?? 0) + f.size);
        const p = perDoc.get(f.documentId) ?? { n: 0, bytes: 0 };
        perDoc.set(f.documentId, { n: p.n + 1, bytes: p.bytes + f.size });
      }
      for (const [fam, n] of perFamily) {
        await tx.update(families).set({ storageUsedBytes: sql`${families.storageUsedBytes} - ${n}` }).where(eq(families.id, fam));
      }
      if (perDoc.size) {
        await tx.insert(auditLogs).values([...perDoc].map(([doc, p]) => ({
          familyId: famOf.get(doc)!, actorUserId: null, action: "doc.pending_purge", targetType: "document", targetId: doc,
          metadata: { files: p.n, bytes: p.bytes, documentDeleted: emptied.has(doc) },
        })));
      }
      return { last: ds.at(-1)!.id, fs, docs: emptied.size };
    });
    if (!r) break;
    cursor = r.last;
    files += r.fs.length; docs += r.docs; bytes += r.fs.reduce((n, f) => n + f.size, 0);
    await deleteObjects(r.fs.map((f) => f.key));
  }
  return { files, documents: docs, bytes };
}

type Item = { documentId: string; category: Category; expiresAt: string; days: number };
type Recipient = { email: string; locale: string; first: string; items: Item[] };

/**
 * Daily digest (SPEC §7). Recipients per document: active owner/admin/editor of its family (family-wide documents with no person included), plus the person's linked
 * user if they are an active member there (any role); only verified emails with email reminders on (missing prefs row =
 * defaults). Step = threshold(daysLeft, user's days) → catch-up after missed runs or a cap overflow.
 * Claim-then-send: rows are inserted ON CONFLICT DO NOTHING first and only claimed ones are mailed, so concurrent or
 * repeated runs never double-send; a failed send releases its claims for the next run.
 */
export async function sendReminders(deadline: number, appUrl: string) {
  const db = getDb();
  const today = utcToday();
  const last = addDays(today, MAX_REMINDER_DAY);
  const byUser = new Map<string, Recipient>();
  let cursor = null as { e: string; id: string } | null;
  let scanned = 0;
  while (Date.now() < deadline) {
    const c = cursor;
    const ds = await db.select({ id: documents.id, e: documents.expiresAt }).from(documents)
      .where(and(isNull(documents.deletedAt), isNotNull(documents.expiresAt), gte(documents.expiresAt, today), lte(documents.expiresAt, last),
        c ? or(gt(documents.expiresAt, c.e), and(eq(documents.expiresAt, c.e), gt(documents.id, c.id))) : undefined))
      .orderBy(asc(documents.expiresAt), asc(documents.id)).limit(BATCH);
    if (ds.length === 0) break;
    cursor = { e: ds.at(-1)!.e!, id: ds.at(-1)!.id };
    scanned += ds.length;
    const rows = await db.select({
      documentId: documents.id, category: documents.category, expiresAt: documents.expiresAt,
      userId: users.id, email: users.email, locale: users.locale, days: notificationPrefs.reminderDays,
    }).from(documents)
      .leftJoin(persons, eq(persons.id, documents.personId))
      .innerJoin(families, and(eq(families.id, documents.familyId), isNull(families.deletedAt)))
      .innerJoin(memberships, and(eq(memberships.familyId, documents.familyId), eq(memberships.status, "active"),
        or(inArray(memberships.role, ["owner", "admin", "editor"]), eq(memberships.userId, persons.linkedUserId))))
      .innerJoin(users, and(eq(users.id, memberships.userId), eq(users.emailVerified, true)))
      .leftJoin(notificationPrefs, eq(notificationPrefs.userId, users.id))
      .where(and(inArray(documents.id, ds.map((d) => d.id)), sql`coalesce(${notificationPrefs.emailEnabled}, true)`,
        // family-wide documents (no person) remind; a deleted person's documents don't
        or(isNull(documents.personId), isNull(persons.deletedAt))));
    for (const r of rows) {
      const step = threshold(daysLeft(r.expiresAt!, today), r.days ?? DEFAULT_REMINDER_DAYS);
      if (step === null) continue;
      const u = byUser.get(r.userId) ?? { email: r.email, locale: r.locale, first: r.expiresAt!, items: [] };
      u.items.push({ documentId: r.documentId, category: r.category, expiresAt: r.expiresAt!, days: step });
      byUser.set(r.userId, u);
    }
  }

  let sent = 0, failed = 0, deferred = 0;
  // Most urgent first, so a cap overflow defers the reminders that can best wait.
  for (const [userId, u] of [...byUser].sort((a, b) => a[1].first.localeCompare(b[1].first))) {
    if (sent >= EMAIL_CAP || Date.now() >= deadline) { deferred++; continue; }
    const claimed = await db.insert(reminderLogs)
      .values(u.items.map((i) => ({ documentId: i.documentId, userId, daysBefore: i.days, expiresAt: i.expiresAt })))
      .onConflictDoNothing().returning({ id: reminderLogs.id, documentId: reminderLogs.documentId });
    if (claimed.length === 0) continue; // already reminded at this step
    const got = new Set(claimed.map((c) => c.documentId));
    const mail = digestEmail(u.locale, u.items.filter((i) => got.has(i.documentId)), `${appUrl}/${u.locale === "en" ? "en" : "id"}`);
    try {
      await sendEmail(u.email, mail.subject, mail.text);
      sent++;
    } catch {
      failed++;
      await db.delete(reminderLogs).where(inArray(reminderLogs.id, claimed.map((c) => c.id))); // retry next run
      if (failed >= 3) break; // provider down: don't burn the time budget
    }
  }
  return { scanned, due: byUser.size, sent, failed, deferred };
}

/**
 * Opt-in birthday / death-anniversary emails (Phase 21B). Input is only `person_reminders` (person id, kind, MM-DD):
 * no name, no year. Recipients and prefs exactly as document reminders (active owner/admin/editor + linked user,
 * verified email, email reminders on); deleted persons/families skipped. Steps: 7 days before + the day, catch-up via
 * `threshold`. Same claim-then-send dedupe on (person, kind, user, occurrence, step). `cap` = what's left of the run's
 * email budget. ponytail: one query for all due rows (≤ 9 month-days × family scale); page it if that ever grows.
 */
export async function sendAnniversaries(deadline: number, appUrl: string, cap: number = EMAIL_CAP) {
  const db = getDb();
  const today = utcToday();
  const rows = await db.select({
    personId: personReminders.personId, kind: personReminders.kind, md: personReminders.monthDay,
    userId: users.id, email: users.email, locale: users.locale,
  }).from(personReminders)
    .innerJoin(persons, and(eq(persons.id, personReminders.personId), eq(persons.familyId, personReminders.familyId), isNull(persons.deletedAt)))
    .innerJoin(families, and(eq(families.id, personReminders.familyId), isNull(families.deletedAt)))
    .innerJoin(memberships, and(eq(memberships.familyId, personReminders.familyId), eq(memberships.status, "active"),
      or(inArray(memberships.role, ["owner", "admin", "editor"]), eq(memberships.userId, persons.linkedUserId))))
    .innerJoin(users, and(eq(users.id, memberships.userId), eq(users.emailVerified, true)))
    .leftJoin(notificationPrefs, eq(notificationPrefs.userId, users.id))
    .where(and(inArray(personReminders.monthDay, dueMonthDays(today, Math.max(...ANNIVERSARY_STEPS))),
      sql`coalesce(${notificationPrefs.emailEnabled}, true)`));
  type It = { personId: string; kind: AnniversaryKind; on: string; days: number; step: number };
  const byUser = new Map<string, { email: string; locale: string; items: It[] }>();
  for (const r of rows) {
    const on = nextOccurrence(r.md, today), days = daysLeft(on, today), step = threshold(days, ANNIVERSARY_STEPS);
    if (step === null) continue;
    const u = byUser.get(r.userId) ?? { email: r.email, locale: r.locale, items: [] };
    u.items.push({ personId: r.personId, kind: r.kind, on, days, step });
    byUser.set(r.userId, u);
  }
  let sent = 0, failed = 0, deferred = 0;
  for (const [userId, u] of byUser) {
    if (sent >= cap || Date.now() >= deadline) { deferred++; continue; }
    const claimed = await db.insert(personReminderLogs)
      .values(u.items.map((i) => ({ personId: i.personId, kind: i.kind, userId, occursOn: i.on, daysBefore: i.step })))
      .onConflictDoNothing().returning({ id: personReminderLogs.id, personId: personReminderLogs.personId, kind: personReminderLogs.kind });
    if (claimed.length === 0) continue; // already sent at this step
    const got = new Set(claimed.map((c) => `${c.personId}|${c.kind}`));
    const mail = anniversaryEmail(u.locale, u.items.filter((i) => got.has(`${i.personId}|${i.kind}`)), `${appUrl}/${u.locale === "en" ? "en" : "id"}`);
    try {
      await sendEmail(u.email, mail.subject, mail.text);
      sent++;
    } catch {
      failed++;
      await db.delete(personReminderLogs).where(inArray(personReminderLogs.id, claimed.map((c) => c.id))); // retry next run
      if (failed >= 3) break;
    }
  }
  return { due: byUser.size, sent, failed, deferred };
}

const RETENTION_MS = 30 * 86_400_000; // SPEC §9: expired invitations / soft-deleted rows go after 30 days

/**
 * SPEC §9 retention. Audit >365 days via purge_audit_logs() (the only path past the append-only trigger). Invitations:
 * expired or accepted more than 30 days ago (an accepted row is just history; membership + audit keep the fact).
 * Soft-deleted persons >30 days, only when no document still references them (documents.person_id is restrict;
 * those stay until their documents go). Expired sessions/verifications (better-auth only cleans lazily).
 * Each statement is one bounded set-based DELETE; ponytail: no batching — family-scale row counts. Add LIMIT loops
 * (ctid IN (… LIMIT n)) if a table ever reaches millions.
 */
export async function purgeRetention(deadline: number) {
  const db = getDb();
  const now = new Date(), cutoff = new Date(Date.now() - RETENTION_MS);
  const n = async (q: Promise<unknown[]>) => (Date.now() < deadline ? (await q).length : 0);
  const [a] = await db.execute<{ n: string }>(sql`select purge_audit_logs() as n`);
  const audit = Number(a?.n ?? 0);
  const invites = await n(db.delete(invitations)
    .where(or(lt(invitations.expiresAt, cutoff), lt(invitations.acceptedAt, cutoff))).returning({ id: invitations.id }));
  const people = await n(db.delete(persons).where(and(lt(persons.deletedAt, cutoff),
    notExists(db.select({ x: sql`1` }).from(documents).where(eq(documents.personId, persons.id))))).returning({ id: persons.id }));
  const sess = await n(db.delete(sessions).where(lt(sessions.expiresAt, now)).returning({ id: sessions.id }));
  const verif = await n(db.delete(verifications).where(lt(verifications.expiresAt, now)).returning({ id: verifications.id }));
  // Anniversary dedupe rows are useless once their occurrence has passed.
  const annLogs = await n(db.delete(personReminderLogs).where(lt(personReminderLogs.occursOn, addDays(utcToday(), -30)))
    .returning({ id: personReminderLogs.id }));
  return { audit, invitations: invites, persons: people, sessions: sess, verifications: verif, anniversaryLogs: annLogs };
}
