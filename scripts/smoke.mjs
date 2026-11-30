// Live smoke test. No accounts, no data mutation (only short-lived better-auth challenge/state rows).
// Usage: APP_URL=https://x [CRON_SECRET=...] node scripts/smoke.mjs
const base = (process.env.APP_URL ?? "").replace(/\/+$/, "");
const secret = process.env.CRON_SECRET;
if (!/^https?:\/\/[^/]+$/.test(base)) { console.error("APP_URL must be an origin, e.g. https://docs.example.com"); process.exit(2); }
const https = base.startsWith("https:");
let failed = 0;
const out = (tag, name, note = "") => console.log(`${tag.padEnd(4)} ${name}${note ? ` - ${note}` : ""}`);
const check = (name, ok, note) => { if (!ok) failed++; out(ok ? "PASS" : "FAIL", name, note); };
const skip = (name, why) => out("SKIP", name, why);
const get = (path, init) => fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(15000), ...init });
const run = async (name, fn) => { try { await fn(); } catch (e) { check(name, false, `error: ${e.cause?.code ?? e.message}`); } };

await run("health", async () => {
  const r = await get("/api/health");
  const j = await r.json().catch(() => ({}));
  // 503 is a valid public answer when unhealthy; PASS needs 200 + ok:true.
  check("health public", r.status === 200 && j.ok === true, `status ${r.status}`);
  if (!secret) return skip("health detail", "CRON_SECRET not set");
  const d = await (await get("/api/health", { headers: { authorization: `Bearer ${secret}` } })).json();
  if (!d.checks) return check("health detail", false, "no checks in response (bad CRON_SECRET?)");
  for (const [k, v] of Object.entries(d.checks)) check(`health.${k}`, v.ok, v.code ?? "ok");
});

const baseHeaders = (h, name) => {
  check(`${name} HSTS`, /max-age=\d+/.test(h.get("strict-transport-security") ?? ""));
  check(`${name} nosniff`, h.get("x-content-type-options") === "nosniff");
};
for (const loc of ["id", "en"]) await run(`/${loc}`, async () => {
  const r = await get(`/${loc}`), h = r.headers, n = `/${loc}`;
  check(`${n} 200`, r.status === 200, `status ${r.status}`);
  baseHeaders(h, n);
  check(`${n} Referrer-Policy`, h.get("referrer-policy") === "no-referrer");
  check(`${n} Permissions-Policy`, !!h.get("permissions-policy"));
  const csp = h.get("content-security-policy") ?? "";
  const dir = (d) => csp.split(";").map((s) => s.trim()).find((s) => s.startsWith(d + " ")) ?? "";
  const script = dir("script-src"), conn = dir("connect-src");
  check(`${n} CSP nonce`, /'nonce-[^']+'/.test(script));
  check(`${n} CSP no unsafe-eval`, !script.includes("'unsafe-eval'"));
  const origins = conn.split(/\s+/).filter((s) => s.startsWith("http") && !s.includes("challenges.cloudflare.com"));
  check(`${n} CSP connect-src one https R2 origin`, origins.length === 1 && origins[0].startsWith("https://"), origins.join(",") || "none");
  check(`${n} CSP connect-src turnstile`, conn.includes("https://challenges.cloudflare.com"));
});

await run("static", async () => {
  const r = await get("/icon-192.png");
  check("static /icon-192.png 200", r.status === 200, `status ${r.status}`);
  baseHeaders(r.headers, "static");
  const sw = await get("/sw.js");
  check("/sw.js 200 no-cache", sw.status === 200 && /no-cache/.test(sw.headers.get("cache-control") ?? ""), sw.headers.get("cache-control") ?? "");
  const m = await get("/manifest.webmanifest");
  check("/manifest.webmanifest 200", m.status === 200, `status ${m.status}`);
});

// Cookie hygiene: passkey challenge endpoint sets a cookie without account or session.
await run("cookies", async () => {
  const r = await get("/api/auth/passkey/generate-authenticate-options");
  const cookies = r.headers.getSetCookie();
  if (!cookies.length) return skip("cookies", `no Set-Cookie (status ${r.status})`);
  for (const c of cookies) {
    const name = c.split("=")[0];
    check(`cookie ${name}`, (!https || (name.startsWith("__Secure-") && /;\s*secure/i.test(c))) && /;\s*httponly/i.test(c) && /;\s*samesite=/i.test(c),
      https ? "__Secure- + Secure + HttpOnly + SameSite" : "HttpOnly + SameSite (http: Secure/prefix not required)");
  }
});

await run("cron", async () => {
  const r = await get("/api/cron/daily");
  check("cron/daily unauthenticated -> 401", r.status === 401, `status ${r.status}`);
});

await run("redirect", async () => {
  if (!https) return skip("http -> https redirect", "APP_URL is http");
  const r = await fetch(base.replace("https:", "http:") + "/id", { redirect: "manual", signal: AbortSignal.timeout(15000) });
  const loc = r.headers.get("location") ?? "";
  check("http -> https redirect", r.status >= 301 && r.status <= 308 && loc.startsWith("https://"), `${r.status} ${loc}`);
});

await run("google", async () => {
  const r = await get("/api/auth/sign-in/social", {
    method: "POST", headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ provider: "google", callbackURL: "/" }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.url) return skip("google redirect_uri", `provider not configured (status ${r.status})`);
  const u = new URL(j.url);
  check("google host", u.host === "accounts.google.com", u.host);
  check("google redirect_uri", u.searchParams.get("redirect_uri") === base + "/api/auth/callback/google", u.searchParams.get("redirect_uri") ?? "");
});

console.log(failed ? `\n${failed} check(s) FAILED` : "\nall checks passed");
process.exit(failed ? 1 : 0);
