import "server-only";
import { createHash } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getOAuthState } from "better-auth/api";
import { captcha, twoFactor } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { and, count, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { getEnv } from "@/env";
import { demoBlocksAuth } from "@/lib/demo";
import { decideSignup, hasConsent, PDP_CONSENT_VERSION } from "@/lib/signup";
import { getDb } from "@/server/db";
import * as schema from "@/server/db/schema";
import { verifyEmail } from "@/lib/reminders";
import { sendEmail } from "@/server/email";

export const SESSION_FRESH_AGE = 60 * 10; // seconds; re-auth window for sensitive actions (SPEC §4.4)

/** Invite tokens are stored as SHA-256(utf8 token). Phase 5 must mint them the same way. */
export const hashToken = (t: string) => createHash("sha256").update(t, "utf8").digest();

async function hasPendingInvite(email: string, token: unknown): Promise<boolean> {
  // Require the emailed token, not just the address: stops anyone squatting an invited email.
  if (typeof token !== "string" || token.length < 16 || token.length > 256) return false;
  const i = schema.invitations;
  const [row] = await getDb()
    .select({ id: i.id })
    .from(i)
    .where(and(eq(i.tokenHash, hashToken(token)), eq(i.email, email), isNull(i.acceptedAt), gt(i.expiresAt, new Date())))
    .limit(1);
  return Boolean(row);
}

function makeAuth() {
  const env = getEnv();
  const appUrl = env.APP_URL;
  const prod = process.env.NODE_ENV === "production";
  const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } }
    : undefined;

  return betterAuth({
    appName: "FamDocs",
    baseURL: appUrl,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: appUrl ? [new URL(appUrl).origin] : [],
    database: drizzleAdapter(getDb(), { provider: "pg", schema, usePlural: true }),
    telemetry: { enabled: false },
    advanced: {
      database: { generateId: "uuid" },
      useSecureCookies: prod, // __Secure- prefix + Secure flag
      cookiePrefix: "famdocs",
      // ponytail: default IP header is x-forwarded-for, which Vercel overwrites with the client IP.
      // Self-hosting behind another proxy: set ipAddressHeaders/trustedProxies to what that proxy sets.
    },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24, freshAge: SESSION_FRESH_AGE },
    user: {
      additionalFields: {
        locale: { type: "string", required: false, defaultValue: "id", validator: { input: z.enum(["id", "en"]) } },
        instanceRole: { type: "string", required: false, defaultValue: "user", input: false },
        pdpConsentAt: { type: "date", required: false, input: false },
        pdpConsentVersion: { type: "string", required: false, input: false },
      },
    },
    // No implicit linking: otherwise mailbox access + a Google account on that address = session without TOTP.
    account: { encryptOAuthTokens: true, accountLinking: { disableImplicitLinking: true } },
    emailAndPassword: {
      enabled: true,
      // Risk a: duplicate / closed (403) sign-ups get the same fake success → no email enumeration. User signs in after.
      autoSignIn: false,
      minPasswordLength: 10,
      revokeSessionsOnPasswordReset: true,
      async sendResetPassword({ user, url }) {
        await sendEmail(user.email, "FamDocs: reset password", `Reset your FamDocs password (valid 1 hour):\n${url}\n\nIgnore this email if you did not request it.`);
      },
    },
    // Risk b: verify, but don't block sign-in (signup is closed). Gates: acceptInvitation + reminders need emailVerified.
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      expiresIn: 60 * 60,
      async sendVerificationEmail({ user, url }) {
        const m = verifyEmail((user as { locale?: unknown }).locale, url);
        await sendEmail(user.email, m.subject, m.text);
      },
    },
    socialProviders: google,
    rateLimit: {
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 60, max: 5 }, // SPEC §4.4: 5/min/IP
        "/sign-up/email": { window: 60, max: 3 },
        "/request-password-reset": { window: 300, max: 3 },
        "/reset-password": { window: 60, max: 5 },
        "/send-verification-email": { window: 300, max: 3 },
        "/passkey/verify-authentication": { window: 60, max: 10 },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (env.DEMO_MODE && demoBlocksAuth(ctx.path)) throw new APIError("FORBIDDEN", { code: "DEMO_MODE", message: "Disabled in the demo" });
      }),
    },
    databaseHooks: {
      user: {
        create: {
          async before(user, ctx) {
            // Email sign-up sends consent/invite in the body; Google sends them via OAuth additionalData.
            const input = ctx?.path === "/sign-up/email" ? ctx.body : await getOAuthState();
            // 403 (not 400) so a crafted request without consent can't tell "new" from "taken" (risk a); the form always sends it.
            if (!hasConsent(input)) {
              throw new APIError("FORBIDDEN", { code: "PDP_CONSENT_REQUIRED", message: "Consent to the privacy policy is required" });
            }
            const [row] = await getDb().select({ n: count() }).from(schema.users);
            if (!row) throw new APIError("INTERNAL_SERVER_ERROR", { message: "User count unavailable" }); // fail closed
            const n = row.n;
            const role = decideSignup({
              userCount: n,
              publicSignup: env.ALLOW_PUBLIC_SIGNUP,
              hasInvite: n > 0 && !env.ALLOW_PUBLIC_SIGNUP && (await hasPendingInvite(user.email, (input as { inviteToken?: unknown }).inviteToken)),
            });
            if (!role) throw new APIError("FORBIDDEN", { code: "SIGNUP_CLOSED", message: "Sign-up requires an invitation" });
            // Two concurrent "first" sign-ups both see n=0; the users_single_owner_idx unique index rejects the second.
            return { data: { ...user, instanceRole: role, pdpConsentAt: new Date(), pdpConsentVersion: PDP_CONSENT_VERSION } };
          },
        },
      },
    },
    plugins: [
      // Google-only accounts have no password; better-auth still demands one when a credential account exists.
      twoFactor({ issuer: "FamDocs", allowPasswordless: true }),
      passkey({
        rpName: "FamDocs",
        rpID: appUrl ? new URL(appUrl).hostname : "localhost",
        origin: appUrl ? new URL(appUrl).origin : null,
      }),
      captcha({
        provider: "cloudflare-turnstile",
        secretKey: env.TURNSTILE_SECRET_KEY,
        endpoints: ["/sign-up/email", "/sign-in/email", "/request-password-reset", "/reset-password"],
        // risk d. Prod only: Turnstile test keys report hostname "example.com", which would break local dev.
        allowedHostnames: prod && appUrl ? [new URL(appUrl).hostname] : undefined,
      }),
    ],
  });
}

export type Auth = ReturnType<typeof makeAuth>;
const g = globalThis as unknown as { __famdocsAuth?: Auth };

/** Lazy so `next build` with SKIP_ENV_VALIDATION never touches env/DB. */
export function getAuth(): Auth {
  return (g.__famdocsAuth ??= makeAuth());
}
