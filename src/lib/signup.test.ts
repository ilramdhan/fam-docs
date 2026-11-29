import { describe, expect, it } from "vitest";
import { decideSignup, hasConsent, PDP_CONSENT_VERSION } from "./signup";

describe("decideSignup", () => {
  it("first user becomes owner regardless of mode", () => {
    expect(decideSignup({ userCount: 0, publicSignup: false, hasInvite: false })).toBe("owner");
  });
  it("rejects later signups without invite in closed mode", () => {
    expect(decideSignup({ userCount: 1, publicSignup: false, hasInvite: false })).toBeNull();
  });
  it("allows invited or public signups as plain users", () => {
    expect(decideSignup({ userCount: 3, publicSignup: false, hasInvite: true })).toBe("user");
    expect(decideSignup({ userCount: 3, publicSignup: true, hasInvite: false })).toBe("user");
  });
});

describe("hasConsent", () => {
  it("requires explicit true and the current version", () => {
    expect(hasConsent({ pdpConsent: true, consentVersion: PDP_CONSENT_VERSION })).toBe(true);
    expect(hasConsent({ pdpConsent: "true", consentVersion: PDP_CONSENT_VERSION })).toBe(false);
    expect(hasConsent({ pdpConsent: true, consentVersion: "old" })).toBe(false);
    expect(hasConsent(undefined)).toBe(false);
  });
});
