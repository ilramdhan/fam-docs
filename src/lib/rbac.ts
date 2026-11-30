/** Family RBAC (SPEC §5). Pure: used by server actions (authoritative) and by the UI (only to hide buttons). */
export const ROLES = ["owner", "admin", "editor", "viewer"] as const;
export type Role = (typeof ROLES)[number];
export type Perm =
  | "doc.read" | "doc.create" | "doc.delete" | "person.manage"
  | "member.invite" | "member.grant" | "member.remove" | "audit.read" | "family.settings";

const EDITOR: Perm[] = ["doc.read", "doc.create", "person.manage"];
const ADMIN: Perm[] = [...EDITOR, "doc.delete", "member.invite", "member.grant", "member.remove", "audit.read"];
export const PERMISSIONS: Record<Role, ReadonlySet<Perm>> = {
  owner: new Set([...ADMIN, "family.settings"]),
  admin: new Set(ADMIN),
  editor: new Set(EDITOR),
  viewer: new Set(["doc.read"]),
};

export const can = (r: Role, p: Perm) => PERMISSIONS[r].has(p);
const rank = (r: Role) => ROLES.length - ROLES.indexOf(r);

/** Invite / assign a role: needs member.invite and the target role must be ≤ the actor's own. */
export const canAssignRole = (actor: Role, target: Role) => can(actor, "member.invite") && rank(target) <= rank(actor);

/**
 * changeRole: never yourself, never to/from owner (only transferOwnership moves that), new role ≤ actor's own, and the
 * target must rank strictly below the actor (an admin can't touch another admin).
 */
export const roleChangeError = (actor: Role, target: Role, to: Role, self: boolean): "FORBIDDEN" | null =>
  !self && target !== "owner" && to !== "owner" && canAssignRole(actor, to) && rank(target) < rank(actor) ? null : "FORBIDDEN";

/** transferOwnership target: another active (vault key granted) member that isn't already an owner. Actor must be owner (family.settings). */
export function transferError(
  actor: Role, target: { role: Role; status: "pending_key" | "active" } | undefined, self: boolean,
): "FORBIDDEN" | "NOT_FOUND" | "INVALID" | "PENDING_KEY" | null {
  if (!can(actor, "family.settings")) return "FORBIDDEN";
  if (!target) return "NOT_FOUND";
  if (self || target.role === "owner") return "INVALID";
  return target.status === "active" ? null : "PENDING_KEY";
}

/** Admins remove non-owners; owners remove anyone; `self`: anyone may leave. A family always keeps ≥ 1 owner. */
export function removeError(actor: Role, target: Role, ownerCount: number, self = false): "FORBIDDEN" | "LAST_OWNER" | null {
  if (!self && !can(actor, "member.remove")) return "FORBIDDEN";
  if (target !== "owner") return null;
  if (!self && actor !== "owner") return "FORBIDDEN";
  return ownerCount <= 1 ? "LAST_OWNER" : null;
}

export type AccessError = "NOT_FOUND" | "NEED_2FA" | "PENDING_KEY" | "FORBIDDEN";
/**
 * Gate for every family-scoped read/write. `require2fa` (risk c): the account must have TOTP enrolled.
 * Passkey sign-in skips the TOTP prompt but is itself a phishing-resistant factor, so an enrolled user signing in
 * with a passkey is accepted (see STATE "Fase 5").
 * `perm: null` = just "may see this family" (pending members see only their own waiting state).
 */
export function accessError(
  m: { role: Role; status: "pending_key" | "active" } | null | undefined,
  require2fa: boolean, twoFactorEnabled: boolean, perm: Perm | null,
): AccessError | null {
  if (!m) return "NOT_FOUND";
  if (require2fa && !twoFactorEnabled) return "NEED_2FA";
  if (perm === null) return null;
  if (m.status !== "active") return "PENDING_KEY"; // no vault key yet: nothing family-scoped is useful or allowed
  return can(m.role, perm) ? null : "FORBIDDEN";
}

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // SPEC §4.2
export const INVITE_TOKEN = /^[A-Za-z0-9_-]{16,256}$/; // base64url; same length bounds as the sign-up gate

/** expiresAt − TTL is when the invitation was last (re)issued; refuse another resend within 60 s (no extra column). */
export const resendTooSoon = (expiresAt: Date, now = Date.now()) => expiresAt.getTime() - INVITE_TTL_MS > now - 60_000;

/** Invitation looked up by token hash. Single use is enforced again atomically by the UPDATE … WHERE accepted_at IS NULL. */
export function inviteError(
  inv: { email: string; expiresAt: Date; acceptedAt: Date | null } | undefined, userEmail: string, now = new Date(),
): "INVALID" | "USED" | "EXPIRED" | "WRONG_EMAIL" | null {
  if (!inv) return "INVALID";
  if (inv.acceptedAt) return "USED";
  if (inv.expiresAt <= now) return "EXPIRED";
  return inv.email.toLowerCase() === userEmail.toLowerCase() ? null : "WRONG_EMAIL";
}
