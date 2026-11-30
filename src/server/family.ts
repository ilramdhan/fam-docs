import "server-only";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { toBase64 } from "@/lib/crypto/codec";
import type { GrantB64 } from "@/lib/crypto/keys";
import { accessError, can, type AccessError, type Perm, type Role } from "@/lib/rbac";
import { getDb } from "@/server/db";
import { families, familyKeyGrants, invitations, memberships, userKeys, users } from "@/server/db/schema";

export type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
type Db = ReturnType<typeof getDb> | Tx;
type Member = { role: Role; status: "pending_key" | "active"; name: string; require2fa: boolean; twoFactorEnabled: boolean | null };

/**
 * The single RBAC gate (SPEC §4.4/§5). Role, status and 2FA state are read from the DB in one query — never from the
 * client or the (possibly cached) session. Non-members and deleted families both look like NOT_FOUND (no probing).
 * Pass the transaction when the caller mutates, so the check and the write see the same snapshot.
 */
export async function requireFamily(
  userId: string, familyId: string, perm: Perm | null, db: Db = getDb(),
): Promise<{ error: AccessError } | { m: Member }> {
  const [row] = await db
    .select({
      role: memberships.role, status: memberships.status,
      name: families.name, require2fa: families.require2fa, twoFactorEnabled: users.twoFactorEnabled,
    })
    .from(memberships)
    .innerJoin(families, eq(families.id, memberships.familyId))
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.familyId, familyId), eq(memberships.userId, userId), isNull(families.deletedAt)))
    .limit(1)
    .for("share", { of: memberships }); // mutations: actor's membership can't be removed/changed mid-transaction
  const error = accessError(row, row?.require2fa ?? false, row?.twoFactorEnabled ?? false, perm);
  if (error) return { error };
  return { m: row! };
}

export async function myFamilies(userId: string) {
  return getDb()
    .select({ id: families.id, name: families.name, role: memberships.role, status: memberships.status })
    .from(memberships)
    .innerJoin(families, eq(families.id, memberships.familyId))
    .where(and(eq(memberships.userId, userId), isNull(families.deletedAt)))
    .orderBy(asc(families.name));
}

/** Everything the family page needs, already filtered by what `role` may see. Call only after requireFamily(…, null). */
export async function familyView(userId: string, familyId: string, m: { role: Role; status: "pending_key" | "active" }) {
  const db = getDb();
  if (m.status !== "active") return { members: [], invites: [], myGrant: null };
  const members = await db
    .select({
      userId: memberships.userId, name: users.name, email: users.email, role: memberships.role,
      status: memberships.status, publicKey: userKeys.publicKey, signingPublicKey: userKeys.signingPublicKey,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .leftJoin(userKeys, eq(userKeys.userId, memberships.userId))
    .where(eq(memberships.familyId, familyId))
    .orderBy(asc(memberships.createdAt));
  const invites = can(m.role, "member.invite")
    ? await db.select({ id: invitations.id, email: invitations.email, role: invitations.role, expiresAt: invitations.expiresAt })
      .from(invitations).where(and(eq(invitations.familyId, familyId), isNull(invitations.acceptedAt)))
      .orderBy(desc(invitations.expiresAt))
    : [];
  const grant = can(m.role, "member.grant");
  return {
    // Public keys only go to people who may grant, and only for members still waiting for one.
    members: members.map(({ publicKey, signingPublicKey, ...x }) => {
      const show = grant && x.status === "pending_key";
      return {
        ...x, hasKeys: Boolean(publicKey),
        publicKey: show && publicKey ? toBase64(publicKey) : null,
        signingPublicKey: show && signingPublicKey ? toBase64(signingPublicKey) : null,
      };
    }),
    invites: invites.map((i) => {
      const left = i.expiresAt.getTime() - Date.now();
      return { ...i, expiresAt: i.expiresAt.toISOString(), expired: left <= 0, daysLeft: Math.max(0, Math.ceil(left / 864e5)) };
    }),
    myGrant: await myGrant(userId, familyId),
  };
}

const granterKeys = alias(userKeys, "granter_keys");
/**
 * My latest grant + who the server says granted it (their public keys, so the client can verify the signature and
 * show their fingerprint). All of it is untrusted on the client: openGrant (lib/crypto/keys.ts) decides.
 */
export async function myGrant(userId: string, familyId: string): Promise<GrantB64 | null> {
  const g = familyKeyGrants;
  const [r] = await getDb().select({
    wrapped: g.wrappedVaultKey, keyVersion: g.keyVersion, signature: g.signature,
    granterId: g.grantedBy, granterName: users.name, granterPk: granterKeys.publicKey, granterSpk: granterKeys.signingPublicKey,
  }).from(g)
    .leftJoin(users, eq(users.id, g.grantedBy))
    .leftJoin(granterKeys, eq(granterKeys.userId, g.grantedBy))
    .where(and(eq(g.familyId, familyId), eq(g.userId, userId)))
    .orderBy(desc(g.keyVersion)).limit(1);
  if (!r) return null;
  return {
    wrapped: toBase64(r.wrapped), keyVersion: r.keyVersion, signature: r.signature && toBase64(r.signature),
    granter: r.granterId && r.granterName !== null && r.granterPk && r.granterSpk
      ? { userId: r.granterId, name: r.granterName, publicKey: toBase64(r.granterPk), signingPublicKey: toBase64(r.granterSpk) }
      : null,
  };
}
