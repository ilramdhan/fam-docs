import "server-only";
import { AwsClient } from "aws4fetch";
import { sql } from "drizzle-orm";
import { getEnv } from "@/env";
import { r2Origin } from "@/lib/docs";
import { appUrlCheck, type Check, type CheckName, CHECKS, corsCheck, cronSecretCheck, emailCheck, type Report, turnstileCheck } from "@/lib/health";
import { getDb } from "@/server/db";

const TIMEOUT_MS = 5_000;
const CACHE_MS = 60_000;
const t = () => AbortSignal.timeout(TIMEOUT_MS);
const fail = (code: Check["code"]): Check => ({ ok: false, code });

/** Every outbound target is fixed config (R2 origin, Resend, Cloudflare): nothing from the request reaches a URL (no SSRF). */
function bucket() {
  const env = getEnv();
  const origin = r2Origin(env); // throws on a bad R2_ENDPOINT → caught by run()
  if (!origin || !env.R2_BUCKET || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY) return null;
  return `${origin}/${encodeURIComponent(env.R2_BUCKET)}`;
}

const checks: Record<CheckName, () => Promise<Check>> = {
  async db() {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error("timeout")), TIMEOUT_MS); });
    try { await Promise.race([getDb().execute(sql`select 1`), timeout]); return { ok: true }; } finally { clearTimeout(timer); }
  },
  async r2() {
    const base = bucket();
    if (!base) return fail("missing");
    const env = getEnv();
    // Own client with retries: 0 — the shared one retries 5xx up to 10x. ListObjectsV2 is allowed by an "Object Read & Write" token.
    const c = new AwsClient({ accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, service: "s3", region: "auto", retries: 0 });
    const res = await c.fetch(`${base}?list-type=2&max-keys=1`, { signal: t() });
    void res.body?.cancel();
    if (res.ok) return { ok: true };
    return fail(res.status === 404 ? "no_bucket" : res.status === 401 || res.status === 403 ? "auth" : "unreachable");
  },
  async r2Cors() {
    const base = bucket();
    const origin = getEnv().APP_URL;
    if (!base || !origin) return fail("missing");
    // Unsigned preflight, exactly what the browser sends before a presigned PUT/GET (risk o).
    const probe = async (method: string) => {
      const res = await fetch(`${base}/health-cors-probe`, {
        method: "OPTIONS", headers: { Origin: origin, "Access-Control-Request-Method": method }, signal: t(),
      });
      void res.body?.cancel();
      return corsCheck(res.status, res.headers, origin, method);
    };
    const [put, get] = await Promise.all([probe("PUT"), probe("GET")]);
    return put.ok ? get : put;
  },
  async email() {
    const env = getEnv();
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return fail("missing");
    const res = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` }, signal: t() });
    return emailCheck(res.status, await res.json().catch(() => null), env.EMAIL_FROM);
  },
  async turnstile() {
    const secret = getEnv().TURNSTILE_SECRET_KEY;
    if (!secret) return fail("missing");
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", body: new URLSearchParams({ secret, response: "health-check-dummy-token" }), signal: t(),
    });
    if (!res.ok) { void res.body?.cancel(); return fail("unreachable"); }
    return turnstileCheck(await res.json());
  },
  async cronSecret() { return cronSecretCheck(getEnv().CRON_SECRET); },
  async appUrl() { return appUrlCheck(getEnv().APP_URL, process.env.NODE_ENV === "production"); },
};

/** Never throws: any exception (timeout, DNS, bad config) becomes a code. Error details are dropped on purpose. */
async function run(name: CheckName): Promise<Check> {
  try { return await checks[name](); } catch (e) {
    return fail(e instanceof Error && (e.name === "TimeoutError" || e.message === "timeout") ? "unreachable" : "error");
  }
}

let cache: { at: number; report: Promise<Report> } | undefined;

/**
 * All checks in parallel. ponytail: module-scope cache (per server instance) for 60 s, shared by concurrent callers,
 * so hammering the public /api/health can't amplify into R2/Resend/Turnstile calls. Upgrade: shared cache (KV) if many instances.
 */
export function healthReport(): Promise<Report> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.report;
  const report = Promise.all(CHECKS.map(run)).then((rs) => {
    const checks = Object.fromEntries(CHECKS.map((n, i) => [n, rs[i]])) as Report["checks"];
    return { ok: rs.every((r) => r.ok), checks };
  });
  cache = { at: Date.now(), report };
  return report;
}
