// Opt-in integration check (real postgres, migrated): IT_DB=1 SKIP_ENV_VALIDATION=1 DATABASE_URL=… pnpm vitest run src/server/people-v2b.it.test.ts
import { vi, test, expect } from "vitest";
vi.mock("server-only", () => ({}));
let uid = "";
vi.mock("@/server/session", () => ({ getSession: async () => ({ user: { id: uid }, session: { createdAt: new Date() } }), isFresh: () => true }));
vi.mock("@/server/storage", () => ({ presignPut: async () => "", presignGet: async () => "", headSize: async () => 0, deleteObjects: async () => {} }));
const mails: { to: string; subject: string; text: string }[] = [];
vi.mock("@/server/email", () => ({ sendEmail: async (to: string, subject: string, text: string) => { mails.push({ to, subject, text }); } }));

test.skipIf(process.env.IT_DB !== "1")("atomic GEDCOM import + opt-in anniversary reminders", async () => {
  const { getDb } = await import("@/server/db");
  const s = await import("@/server/db/schema");
  const a = await import("@/server/actions/documents");
  const { sendAnniversaries } = await import("@/server/cron");
  const { utcToday, addDays } = await import("@/lib/reminders");
  const { and, eq, count } = await import("drizzle-orm");
  const db = getDb();
  const mkUser = async (n: string) => (await db.insert(s.users).values({ name: n, email: `${n}${Date.now()}@x.test`, emailVerified: true } as never).returning())[0]!;
  const owner = await mkUser("owner"), viewer = await mkUser("viewer"), editor = await mkUser("editor");
  const [f] = await db.insert(s.families).values({ name: "F", require2fa: false }).returning();
  const [f2] = await db.insert(s.families).values({ name: "F2", require2fa: false }).returning();
  await db.insert(s.memberships).values([
    { familyId: f!.id, userId: owner.id, role: "owner", status: "active" },
    { familyId: f!.id, userId: viewer.id, role: "viewer", status: "active" },
    { familyId: f!.id, userId: editor.id, role: "editor", status: "active" },
  ]);
  await db.insert(s.notificationPrefs).values({ userId: editor.id, emailEnabled: false }); // respects per-user prefs
  const [taken] = await db.insert(s.persons).values({ id: crypto.randomUUID(), familyId: f2!.id, encryptedProfile: new Uint8Array(40) }).returning();
  const persons = async () => (await db.select({ n: count() }).from(s.persons).where(eq(s.persons.familyId, f!.id)))[0]!.n;
  const audits = async (action: string) => (await db.select({ n: count() }).from(s.auditLogs).where(and(eq(s.auditLogs.action, action), eq(s.auditLogs.familyId, f!.id))))[0]!.n;
  const env = (n: number) => Buffer.alloc(n, 7).toString("base64");
  const item = () => ({ id: crypto.randomUUID(), profile: env(80) });

  // RBAC: viewer → FORBIDDEN, nothing written
  uid = viewer.id;
  expect(await a.createPeople({ familyId: f!.id, people: [item()] })).toEqual({ error: "FORBIDDEN" });
  uid = owner.id;
  // injected bad item: oversized envelope → INVALID, nothing written
  expect(await a.createPeople({ familyId: f!.id, people: [item(), item(), { id: crypto.randomUUID(), profile: env(29 + 48 * 1024 + 1) }] })).toEqual({ error: "INVALID" });
  // id already used in another family (passes zod, fails in the DB after earlier rows were inserted) → whole tx rolled back
  expect(await a.createPeople({ familyId: f!.id, people: [item(), item(), { id: taken!.id, profile: env(80) }] })).toEqual({ error: "INVALID" });
  // duplicate ids, empty list, > 500
  const dup = item();
  expect(await a.createPeople({ familyId: f!.id, people: [dup, dup] })).toEqual({ error: "INVALID" });
  expect(await a.createPeople({ familyId: f!.id, people: [] })).toEqual({ error: "INVALID" });
  expect(await a.createPeople({ familyId: f!.id, people: Array.from({ length: 501 }, item) })).toEqual({ error: "INVALID" });
  expect(await persons()).toBe(0);
  expect(await audits("person.import")).toBe(0);
  const good = Array.from({ length: 3 }, item);
  expect(await a.createPeople({ familyId: f!.id, people: good })).toEqual({ ok: true, count: 3 });
  expect(await persons()).toBe(3);
  const [log] = await db.select().from(s.auditLogs).where(and(eq(s.auditLogs.action, "person.import"), eq(s.auditLogs.familyId, f!.id)));
  expect(log!.metadata).toEqual({ count: 3 });

  // Anniversary opt-in: viewer forbidden, bad month-day invalid, other family's person not found
  const [p1, p2, p3] = good.map((g) => g.id) as [string, string, string];
  const md = (d: string) => d.slice(5);
  const in7 = addDays(utcToday(), 7);
  uid = viewer.id;
  expect(await a.setPersonReminder({ familyId: f!.id, personId: p1, kind: "birthday", monthDay: md(in7) })).toEqual({ error: "FORBIDDEN" });
  uid = owner.id;
  expect(await a.setPersonReminder({ familyId: f!.id, personId: p1, kind: "birthday", monthDay: "13-01" })).toEqual({ error: "INVALID" });
  expect(await a.setPersonReminder({ familyId: f!.id, personId: p1, kind: "birthday", monthDay: "1990-12-01" })).toEqual({ error: "INVALID" });
  expect(await a.setPersonReminder({ familyId: f!.id, personId: taken!.id, kind: "birthday", monthDay: md(in7) })).toEqual({ error: "NOT_FOUND" });
  expect(await a.setPersonReminder({ familyId: f!.id, personId: p1, kind: "birthday", monthDay: md(in7) })).toEqual({ ok: true });
  expect(await a.setPersonReminder({ familyId: f!.id, personId: p2, kind: "death", monthDay: md(utcToday()) })).toEqual({ ok: true });
  expect(await a.setPersonReminder({ familyId: f!.id, personId: p3, kind: "birthday", monthDay: md(addDays(utcToday(), 20)) })).toEqual({ ok: true }); // not due

  // Cron: one email to the owner (editor has email off, viewer isn't a recipient), no names/years; second run: none
  mails.length = 0;
  expect(await sendAnniversaries(Date.now() + 20_000, "http://app")).toEqual({ due: 1, sent: 1, failed: 0, deferred: 0 });
  expect(mails).toHaveLength(1);
  expect(mails[0]!.to).toBe(owner.email);
  expect(mails[0]!.text).toMatch(/Ulang tahun anggota keluarga: dalam 7 hari/);
  expect(mails[0]!.text).toMatch(/Peringatan wafat anggota keluarga: hari ini/);
  expect(mails[0]!.text).not.toMatch(/\b(19|20)\d\d\b/);
  expect(await sendAnniversaries(Date.now() + 20_000, "http://app")).toMatchObject({ sent: 0 });
  expect(mails).toHaveLength(1);

  // Opt-out removes the row; deletePerson removes it too; family delete cascades
  expect(await a.setPersonReminder({ familyId: f!.id, personId: p1, kind: "birthday", monthDay: null })).toEqual({ ok: true });
  const rows = async () => db.select().from(s.personReminders).where(eq(s.personReminders.familyId, f!.id));
  expect((await rows()).map((r) => r.personId).sort()).toEqual([p2, p3].sort());
  expect(await a.deletePerson({ familyId: f!.id, id: p2 })).toEqual({ ok: true });
  expect((await rows()).map((r) => r.personId)).toEqual([p3]);
  expect(await a.setPersonReminder({ familyId: f!.id, personId: p2, kind: "death", monthDay: "01-01" })).toEqual({ error: "NOT_FOUND" });
  await db.delete(s.families).where(eq(s.families.id, f!.id));
  expect(await rows()).toEqual([]);
  expect(await db.select().from(s.personReminderLogs).where(eq(s.personReminderLogs.userId, owner.id))).toEqual([]);
});
