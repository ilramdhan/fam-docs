// Opt-in integration check (real postgres, migrated): IT_DB=1 SKIP_ENV_VALIDATION=1 DATABASE_URL=… pnpm vitest run src/server/family-doc.it.test.ts
import { vi, test, expect } from "vitest";
vi.mock("server-only", () => ({}));
let uid = "";
vi.mock("@/server/session", () => ({ getSession: async () => ({ user: { id: uid }, session: { createdAt: new Date() } }), isFresh: () => true }));
vi.mock("@/server/storage", () => ({
  presignPut: async () => "http://put", presignGet: async (k: string) => `http://get/${k}`,
  headSize: async () => 100, deleteObjects: async () => {},
}));
const mails: string[] = [];
vi.mock("@/server/email", () => ({ sendEmail: async (to: string, s: string, t: string) => { mails.push(`${to}|${s}|${t}`); } }));

test.skipIf(process.env.IT_DB !== "1")("family-wide document end to end", async () => {
  const { getDb } = await import("@/server/db");
  const s = await import("@/server/db/schema");
  const a = await import("@/server/actions/documents");
  const { documentsOf } = await import("@/server/documents");
  const { sendReminders } = await import("@/server/cron");
  const { sql } = await import("drizzle-orm");
  const db = getDb();
  const [u] = await db.insert(s.users).values({ name: "a", email: `a${Date.now()}@x.test`, emailVerified: true, twoFactorEnabled: true } as never).returning();
  uid = u!.id;
  const [f] = await db.insert(s.families).values({ name: "F", require2fa: false }).returning();
  const [f2] = await db.insert(s.families).values({ name: "F2", require2fa: false }).returning();
  await db.insert(s.memberships).values({ familyId: f!.id, userId: uid, role: "owner", status: "active" });
  const [other] = await db.insert(s.persons).values({ id: crypto.randomUUID(), familyId: f2!.id, encryptedProfile: new Uint8Array(40) }).returning();
  const [dead] = await db.insert(s.persons).values({ id: crypto.randomUUID(), familyId: f!.id, encryptedProfile: new Uint8Array(40), deletedAt: new Date() }).returning();

  const b64 = (n: number) => Buffer.alloc(n, 1).toString("base64");
  const in10 = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const mk = (personId: unknown, id = crypto.randomUUID()) => ({
    familyId: f!.id, id, personId, category: "kk", encryptedMeta: b64(60), wrappedDek: b64(61),
    issuedAt: null, expiresAt: in10, renewedFromId: null, files: [{ id: crypto.randomUUID(), size: 100, mimeType: "application/pdf" }],
  });
  const fam = mk(null);
  expect(await a.createDocument(fam)).toEqual({ ok: true });
  // IDOR guard intact: other family's person / deleted person / non-uuid / missing key
  expect(await a.createDocument(mk(other!.id))).toEqual({ error: "NOT_FOUND" });
  expect(await a.createDocument(mk(dead!.id))).toEqual({ error: "NOT_FOUND" });
  expect(await a.createDocument(mk("family"))).toEqual({ error: "INVALID" });
  expect(await a.createDocument(mk(""))).toEqual({ error: "INVALID" });
  const noKey: Record<string, unknown> = mk(null); delete noKey.personId;
  expect(await a.createDocument(noKey)).toEqual({ error: "INVALID" });

  expect(await a.confirmUpload({ familyId: f!.id, documentId: fam.id })).toEqual({ ok: true });
  const { docs } = await documentsOf(f!.id);
  expect(docs.map((d) => [d.id, d.personId])).toEqual([[fam.id, null]]);
  const dl = await a.downloadUrl({ familyId: f!.id, documentId: fam.id, fileId: fam.files[0]!.id });
  expect(dl).toMatchObject({ ok: true });

  // update keeps null; and back to a person and to null again
  const [p] = await db.insert(s.persons).values({ id: crypto.randomUUID(), familyId: f!.id, encryptedProfile: new Uint8Array(40) }).returning();
  const upd = (personId: unknown) => a.updateDocument({ familyId: f!.id, id: fam.id, personId, category: "kk", encryptedMeta: b64(60), issuedAt: null, expiresAt: in10 });
  expect(await upd(p!.id)).toEqual({ ok: true });
  expect(await upd(other!.id)).toEqual({ error: "NOT_FOUND" });
  expect(await upd(null)).toEqual({ ok: true });

  // reminders: family-wide doc reminds; doc of deleted person doesn't
  const deadDoc = crypto.randomUUID();
  await db.insert(s.documents).values({ id: deadDoc, familyId: f!.id, personId: dead!.id, category: "sim", wrappedDek: new Uint8Array(60), encryptedMeta: new Uint8Array(60), expiresAt: in10 });
  const r = await sendReminders(Date.now() + 20_000, "http://app");
  expect(r.sent).toBe(1);
  const logs = await db.execute(sql`select document_id from reminder_logs where user_id = ${uid}`);
  expect((logs as unknown as { rows?: unknown[] }).rows ?? logs).toEqual([{ document_id: fam.id }]);
});
