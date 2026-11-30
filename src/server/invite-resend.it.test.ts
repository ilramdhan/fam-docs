// Opt-in integration check (real postgres, migrated): IT_DB=1 SKIP_ENV_VALIDATION=1 APP_URL=http://x DATABASE_URL=… pnpm vitest run src/server/invite-resend.it.test.ts
import { vi, test, expect } from "vitest";
vi.mock("server-only", () => ({}));
let uid = "";
vi.mock("@/server/session", () => ({ getSession: async () => ({ user: { id: uid }, session: { createdAt: new Date() } }), isFresh: () => true }));
let fail = false;
const m = vi.hoisted(() => ({ EmailError: class extends Error { constructor(readonly code: string) { super(code); } } }));
vi.mock("@/server/email", () => ({
  EmailError: m.EmailError,
  sendEmail: async () => { if (fail) throw new m.EmailError("rejected"); return true; },
}));

test.skipIf(process.env.IT_DB !== "1")("resend rotates token, resets TTL, guards role/family/cooldown", async () => {
  const { getDb } = await import("@/server/db");
  const s = await import("@/server/db/schema");
  const a = await import("@/server/actions/family");
  const { hashToken } = await import("@/server/auth");
  const { eq, and } = await import("drizzle-orm");
  const db = getDb();
  const mk = async (role: "owner" | "admin", familyId: string) => {
    const [u] = await db.insert(s.users).values({ name: role, email: `${role}${crypto.randomUUID()}@x.test`, emailVerified: true, twoFactorEnabled: true } as never).returning();
    await db.insert(s.memberships).values({ familyId, userId: u!.id, role, status: "active" });
    return u!.id;
  };
  const [f] = await db.insert(s.families).values({ name: "F", require2fa: false }).returning();
  const [f2] = await db.insert(s.families).values({ name: "F2", require2fa: false }).returning();
  const owner = await mk("owner", f!.id);
  const admin = await mk("admin", f!.id);
  const old = new Date(Date.now() - 864e5); // expired yesterday
  const [inv] = await db.insert(s.invitations).values({ familyId: f!.id, email: "new@x.test", role: "owner", tokenHash: hashToken("old-token-aaaaaaaa"), invitedBy: owner, expiresAt: old }).returning();
  const base = { familyId: f!.id, invitationId: inv!.id, locale: "en" };

  uid = admin;
  expect(await a.resendInvitation(base)).toEqual({ error: "FORBIDDEN" }); // admin can't re-issue an owner invite
  uid = owner;
  expect(await a.resendInvitation({ ...base, familyId: f2!.id })).toEqual({ error: "NOT_FOUND" }); // not a member of f2
  expect(await a.resendInvitation({ ...base, extra: 1 })).toEqual({ error: "INVALID" });

  const r = await a.resendInvitation(base);
  expect(r).toMatchObject({ ok: true, emailed: true });
  const token = (r as { link: string }).link.split("/invite/")[1]!;
  const [row] = await db.select().from(s.invitations).where(eq(s.invitations.id, inv!.id));
  expect(Buffer.from(row!.tokenHash).equals(Buffer.from(hashToken(token)))).toBe(true);
  expect(row!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 6.9 * 864e5);
  expect(await a.resendInvitation(base)).toEqual({ error: "RATE_LIMITED" });

  // cooldown passed + email rejected → still ok, link returned, reason surfaced
  await db.update(s.invitations).set({ expiresAt: new Date(Date.now() + 6 * 864e5) }).where(eq(s.invitations.id, inv!.id));
  fail = true;
  expect(await a.resendInvitation(base)).toMatchObject({ ok: true, emailed: false, emailError: "rejected" });
  const audits = await db.select().from(s.auditLogs).where(and(eq(s.auditLogs.familyId, f!.id), eq(s.auditLogs.action, "invite.resend")));
  expect(audits).toHaveLength(2);
});
