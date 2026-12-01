import { expect, it } from "vitest";
import { demoBlocksAuth } from "./demo";

it("blocks account-locking auth endpoints, keeps sign-in", () => {
  for (const p of ["/change-password", "/two-factor/enable", "/passkey/verify-registration", "/delete-user", "/sign-up/email", "/list-sessions"]) {
    expect(demoBlocksAuth(p)).toBe(true);
  }
  for (const p of ["/sign-in/email", "/two-factor/verify-totp", "/get-session", "/sign-out", undefined]) expect(demoBlocksAuth(p)).toBe(false);
});
