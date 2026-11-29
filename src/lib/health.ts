/** Pure health-check evaluation (no I/O). Results carry only a short code: never URLs, secrets or upstream text. */
export const CHECKS = ["db", "r2", "r2Cors", "email", "turnstile", "cronSecret", "appUrl"] as const;
export type CheckName = (typeof CHECKS)[number];
export type Code =
  | "missing" | "unreachable" | "auth" | "no_bucket" | "cors_origin" | "cors_method"
  | "domain_missing" | "domain_unverified" | "too_short" | "not_https" | "not_origin" | "error";
export type Check = { ok: boolean; code?: Code };
export type Report = { ok: boolean; checks: Record<CheckName, Check> };

const pass: Check = { ok: true };
const fail = (code: Code): Check => ({ ok: false, code });

/** Preflight answer from the bucket: allow-origin must be APP_URL (or `*`), allow-methods (if sent) must list `method`. */
export function corsCheck(status: number, h: Headers, origin: string, method: string): Check {
  const allow = h.get("access-control-allow-origin");
  if (status >= 400 || (allow !== "*" && allow !== origin)) return fail("cors_origin");
  const methods = h.get("access-control-allow-methods");
  if (methods && !methods.toUpperCase().split(/\s*,\s*/).includes(method)) return fail("cors_method");
  return pass;
}

/** Turnstile siteverify with a dummy token: a bad-token complaint proves the secret was accepted. */
export function turnstileCheck(body: { success?: boolean; "error-codes"?: string[] }): Check {
  const codes = body["error-codes"] ?? [];
  if (codes.some((c) => c === "invalid-input-secret" || c === "missing-input-secret")) return fail("auth");
  return body.success || codes.includes("invalid-input-response") ? pass : fail("error");
}

/** Resend GET /domains. A send-only ("restricted") key can't list domains → still ok. */
export function emailCheck(status: number, body: unknown, from: string): Check {
  const b = (body ?? {}) as { name?: string; data?: { name?: string; status?: string }[] };
  if (b.name === "restricted_api_key") return pass;
  if (status === 429 || status >= 500) return fail("unreachable");
  if (status === 401 || status === 403 || status === 400) return fail("auth");
  if (status !== 200) return fail("error");
  const domain = /@([^\s>]+)>?\s*$/.exec(from)?.[1]?.toLowerCase();
  const d = b.data?.find((x) => x.name?.toLowerCase() === domain);
  if (!d) return fail("domain_missing");
  return d.status === "verified" ? pass : fail("domain_unverified");
}

export function cronSecretCheck(secret: string | undefined): Check {
  if (!secret) return fail("missing");
  return secret.length >= 32 ? pass : fail("too_short");
}

export function appUrlCheck(url: string | undefined, production: boolean): Check {
  if (!url) return fail("missing");
  let u: URL;
  try { u = new URL(url); } catch { return fail("not_origin"); }
  if (production && u.protocol !== "https:") return fail("not_https");
  return u.origin === url ? pass : fail("not_origin"); // CORS + passkeys compare exact origins (no trailing slash/path)
}

/** Last daily cron run (newest `cron.daily` audit row) → things the owner should look at. */
export function cronFlags(run: { at: Date; failed?: number; deferred?: number; error?: string } | null, now: number) {
  if (!run) return ["never"] as const;
  const f: ("stale" | "failed" | "deferred" | "error")[] = [];
  if (now - run.at.getTime() > 36 * 3_600_000) f.push("stale");
  if (run.error) f.push("error");
  if ((run.failed ?? 0) > 0) f.push("failed");
  if ((run.deferred ?? 0) > 0) f.push("deferred");
  return f;
}
