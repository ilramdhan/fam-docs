import { describe, expect, it } from "vitest";
import { accessError, can, canAssignRole, inviteError, PERMISSIONS, removeError, ROLES, type Perm } from "./rbac";

describe("PERMISSIONS matrix (SPEC §5)", () => {
  const M: Record<Perm, string> = {
    "doc.read": "oaev", "doc.create": "oae", "person.manage": "oae", "doc.delete": "oa",
    "member.invite": "oa", "member.grant": "oa", "member.remove": "oa", "audit.read": "oa", "family.settings": "o",
  };
  it.each(Object.entries(M))("%s", (perm, who) => {
    for (const r of ROLES) expect(can(r, perm as Perm), `${r} ${perm}`).toBe(who.includes(r[0]!));
  });
  it("has no extra perms", () => {
    for (const r of ROLES) for (const p of PERMISSIONS[r]) expect(M[p]).toBeDefined();
  });
});

describe("canAssignRole", () => {
  it("only up to own role", () => {
    expect(canAssignRole("owner", "owner")).toBe(true);
    expect(canAssignRole("admin", "owner")).toBe(false);
    expect(canAssignRole("admin", "admin")).toBe(true);
    expect(canAssignRole("admin", "viewer")).toBe(true);
    expect(canAssignRole("editor", "viewer")).toBe(false);
  });
});

describe("removeError", () => {
  it("admins cannot remove owners; editors cannot remove anyone", () => {
    expect(removeError("admin", "owner", 2)).toBe("FORBIDDEN");
    expect(removeError("admin", "admin", 1)).toBeNull();
    expect(removeError("editor", "viewer", 1)).toBe("FORBIDDEN");
  });
  it("anyone may leave, except the last owner", () => {
    expect(removeError("viewer", "viewer", 1, true)).toBeNull();
    expect(removeError("owner", "owner", 1, true)).toBe("LAST_OWNER");
  });
  it("keeps the last owner", () => {
    expect(removeError("owner", "owner", 1)).toBe("LAST_OWNER");
    expect(removeError("owner", "owner", 2)).toBeNull();
  });
});

describe("accessError", () => {
  it("non-member, 2FA, perm", () => {
    const active = "active" as const;
    expect(accessError(null, false, true, "doc.read")).toBe("NOT_FOUND");
    expect(accessError({ role: "owner", status: active }, true, false, "doc.read")).toBe("NEED_2FA");
    expect(accessError({ role: "owner", status: active }, true, false, null)).toBe("NEED_2FA");
    expect(accessError({ role: "viewer", status: active }, true, true, "doc.read")).toBeNull();
    expect(accessError({ role: "viewer", status: active }, false, false, "member.invite")).toBe("FORBIDDEN");
  });
  it("pending_key members only see the family, nothing else", () => {
    expect(accessError({ role: "admin", status: "pending_key" }, false, false, null)).toBeNull();
    expect(accessError({ role: "admin", status: "pending_key" }, false, false, "doc.read")).toBe("PENDING_KEY");
  });
});

describe("inviteError", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  const inv = { email: "Ani@Example.com", expiresAt: new Date("2026-12-02T00:00:00Z"), acceptedAt: null };
  it("valid, case-insensitive email", () => expect(inviteError(inv, "ani@example.com", now)).toBeNull());
  it("rejects unknown, used, expired, other email", () => {
    expect(inviteError(undefined, "a@b.c", now)).toBe("INVALID");
    expect(inviteError({ ...inv, acceptedAt: now }, "ani@example.com", now)).toBe("USED");
    expect(inviteError({ ...inv, expiresAt: now }, "ani@example.com", now)).toBe("EXPIRED");
    expect(inviteError(inv, "eve@example.com", now)).toBe("WRONG_EMAIL");
  });
});
