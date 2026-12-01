"use server";

import { asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getEnv } from "@/env";
import { deletionPlan } from "@/lib/privacy";
import { PDP_CONSENT_VERSION } from "@/lib/signup";
import { getDb } from "@/server/db";
import { auditLogs, documentFiles, families, invitations, memberships, users } from "@/server/db/schema";
import { getSession, isFresh } from "@/server/session";
import { deleteObjects } from "@/server/storage";

type Code = "INVALID" | "REAUTH" | "LAST_OWNER" | "DEMO";
type Result<T = object> = ({ ok: true } & T) | { error: Code; families?: string[] };
const fail = (error: Code) => ({ error }) as const;

/** Re-consent after PDP_CONSENT_VERSION changes (SPEC §9). Any session; the client must name the current version. */
export async function acceptConsent(input: unknown): Promise<Result> {
  const s = await getSession();
  if (!s) return fail("REAUTH");
  const p = z.strictObject({ version: z.string().max(64) }).safeParse(input);
  if (!p.success || p.data.version !== PDP_CONSENT_VERSION) return fail("INVALID");
  await getDb().transaction(async (tx) => {
    await tx.update(users).set({ pdpConsentAt: new Date(), pdpConsentVersion: PDP_CONSENT_VERSION }).where(eq(users.id, s.user.id));
    await tx.insert(auditLogs).values({
      actorUserId: s.user.id, action: "privacy.consent", targetType: "user", targetId: s.user.id, metadata: { version: PDP_CONSENT_VERSION },
    });
  });
  return { ok: true };
}

/**
 * Hard delete the account (SPEC §9). Fresh session + typed email. One tx: lock the user's memberships family by family
 * (sorted, then the family rows — the FK KEY SHARE of a concurrent acceptInvitation waits on that, so the re-read below
 * sees every member). Sole-member families are deleted whole (cascade: persons, documents, files, grants, invitations);
 * otherwise the user leaves like removeMember(self) and the last active owner blocks with LAST_OWNER.
 * Deleting the user cascades memberships, grants, sessions, accounts, two_factors, passkeys, user_keys, prefs,
 * reminder_logs; persons.linked_user_id / created_by / invited_by / granted_by become NULL. Audit rows have no FK, so
 * they're written first and survive (actor id only, no PII).
 * Instance owner (risk gg): the role only unlocks the read-only install status (SPEC §11), so instead of a transfer UI
 * the oldest remaining account inherits it in the same tx (users_single_owner_idx: promote after the delete).
 * ponytail: if that successor is deleted concurrently the role stays vacant (signup stays closed; CRON_SECRET still
 * reads /api/health). Upgrade: explicit "transfer instance owner" in settings.
 */
export async function deleteAccount(input: unknown): Promise<Result> {
  if (getEnv().DEMO_MODE) return fail("DEMO");
  const s = await getSession();
  if (!s || !isFresh(s)) return fail("REAUTH");
  const p = z.strictObject({ confirmEmail: z.string().max(254) }).safeParse(input);
  if (!p.success || p.data.confirmEmail.trim().toLowerCase() !== s.user.email.toLowerCase()) return fail("INVALID");
  const uid = s.user.id;
  let keys: string[] = [];
  const r = await getDb().transaction(async (tx): Promise<Result> => {
    const [me] = await tx.select({ role: users.instanceRole, email: users.email }).from(users).where(eq(users.id, uid)).for("update");
    if (!me) return fail("REAUTH");
    const mine = (await tx.select({ familyId: memberships.familyId }).from(memberships)
      .where(eq(memberships.userId, uid)).orderBy(asc(memberships.familyId))).map((m) => m.familyId);
    for (const familyId of mine) { // same per-family lock as removeMember, in a fixed order across families
      await tx.select({ u: memberships.userId }).from(memberships).where(eq(memberships.familyId, familyId)).for("update");
    }
    if (mine.length) await tx.select({ id: families.id }).from(families).where(inArray(families.id, mine)).orderBy(asc(families.id)).for("update");
    const rows = mine.length
      ? await tx.select({ familyId: memberships.familyId, userId: memberships.userId, role: memberships.role, status: memberships.status })
        .from(memberships).where(inArray(memberships.familyId, mine)).for("update")
      : [];
    const plan = deletionPlan(uid, mine.map((familyId) => ({ familyId, rows: rows.filter((x) => x.familyId === familyId) })));
    if (plan.blocked.length) return { error: "LAST_OWNER", families: plan.blocked };

    if (plan.purge.length) {
      keys = (await tx.select({ key: documentFiles.objectKey }).from(documentFiles).where(inArray(documentFiles.familyId, plan.purge))).map((f) => f.key);
    }
    const base = { actorUserId: uid, action: "account.delete", targetType: "user", targetId: uid };
    await tx.insert(auditLogs).values([
      ...plan.purge.map((familyId) => ({ ...base, familyId, metadata: { familyDeleted: true } })),
      ...plan.leave.map((familyId) => ({ ...base, familyId, metadata: { familyDeleted: false } })),
      { ...base, metadata: { familiesDeleted: plan.purge.length, familiesLeft: plan.leave.length, objects: keys.length } },
    ]);
    if (plan.purge.length) await tx.delete(families).where(inArray(families.id, plan.purge));
    await tx.delete(invitations).where(eq(invitations.email, me.email)); // invites addressed to this email are their PII
    await tx.delete(users).where(eq(users.id, uid));
    if (me.role === "owner") {
      const [next] = await tx.select({ id: users.id }).from(users).orderBy(asc(users.createdAt), asc(users.id)).limit(1).for("update");
      if (next) {
        await tx.update(users).set({ instanceRole: "owner" }).where(eq(users.id, next.id));
        await tx.insert(auditLogs).values({ actorUserId: uid, action: "instance.transfer", targetType: "user", targetId: next.id });
      }
    }
    return { ok: true };
  });
  await deleteObjects(keys).catch(() => {}); // after commit, best effort: a failure only leaves orphan ciphertext
  return r;
}
