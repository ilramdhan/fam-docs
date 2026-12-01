/** Client + server. Inlined at build from DEMO_MODE (next.config `env`); the server guards are the real enforcement. */
export const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

/**
 * Public demo instance (DEMO_MODE=true): one shared account, reset nightly. Anything that could lock other visitors
 * out of that account, mail real people, or store files is refused on the server. The UI only mirrors this.
 */
const BLOCKED_AUTH = new Set([
  "/sign-up/email", "/change-password", "/change-email", "/update-user", "/delete-user",
  "/request-password-reset", "/reset-password", "/send-verification-email",
  // list-sessions: every visitor shares one user, so it would expose other visitors' IP + user agent.
  "/list-sessions", "/revoke-session", "/revoke-sessions", "/revoke-other-sessions", "/link-social", "/unlink-account",
  "/two-factor/enable", "/two-factor/disable", "/two-factor/generate-backup-codes",
  "/passkey/generate-register-options", "/passkey/verify-registration", "/passkey/update-passkey", "/passkey/delete-passkey",
]);

export const demoBlocksAuth = (path: string | undefined) => !!path && BLOCKED_AUTH.has(path);
