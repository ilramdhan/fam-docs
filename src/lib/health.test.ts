import { describe, expect, it } from "vitest";
import { appUrlCheck, corsCheck, cronFlags, cronSecretCheck, emailCheck, turnstileCheck } from "./health";

const O = "https://app.example.com";
const h = (o: Record<string, string>) => new Headers(o);

describe("health checks", () => {
  it("evaluates the R2 CORS preflight", () => {
    expect(corsCheck(200, h({ "access-control-allow-origin": O, "access-control-allow-methods": "GET, PUT, HEAD" }), O, "PUT")).toEqual({ ok: true });
    expect(corsCheck(200, h({ "access-control-allow-origin": "*" }), O, "PUT").ok).toBe(true);
    expect(corsCheck(200, h({ "access-control-allow-origin": "https://other.example" }), O, "PUT").code).toBe("cors_origin");
    expect(corsCheck(403, h({}), O, "PUT").code).toBe("cors_origin");
    expect(corsCheck(200, h({ "access-control-allow-origin": O, "access-control-allow-methods": "GET" }), O, "PUT").code).toBe("cors_method");
  });
  it("maps Turnstile dummy-token answers", () => {
    expect(turnstileCheck({ success: false, "error-codes": ["invalid-input-response"] }).ok).toBe(true);
    expect(turnstileCheck({ success: false, "error-codes": ["invalid-input-secret"] }).code).toBe("auth");
    expect(turnstileCheck({ success: false, "error-codes": ["internal-error"] }).code).toBe("error");
  });
  it("maps Resend domain answers", () => {
    expect(emailCheck(401, { name: "restricted_api_key" }, "a@x.com").ok).toBe(true);
    expect(emailCheck(401, { name: "validation_error" }, "a@x.com").code).toBe("auth");
    expect(emailCheck(200, { data: [{ name: "x.com", status: "verified" }] }, "FamDocs <no-reply@X.com>").ok).toBe(true);
    expect(emailCheck(200, { data: [{ name: "x.com", status: "pending" }] }, "a@x.com").code).toBe("domain_unverified");
    expect(emailCheck(200, { data: [] }, "a@x.com").code).toBe("domain_missing");
  });
  it("checks config values", () => {
    expect(cronSecretCheck("x".repeat(31)).code).toBe("too_short");
    expect(cronSecretCheck("x".repeat(32)).ok).toBe(true);
    expect(appUrlCheck(`${O}/`, true).code).toBe("not_origin");
    expect(appUrlCheck("http://app.example.com", true).code).toBe("not_https");
    expect(appUrlCheck("http://localhost:3000", false).ok).toBe(true);
  });
  it("flags the last cron run", () => {
    const now = Date.parse("2026-11-29T12:00:00Z");
    expect(cronFlags(null, now)).toEqual(["never"]);
    expect(cronFlags({ at: new Date(now - 3_600_000) }, now)).toEqual([]);
    expect(cronFlags({ at: new Date(now - 37 * 3_600_000), failed: 1, deferred: 2, error: "purge_failed" }, now)).toEqual(["stale", "error", "failed", "deferred"]);
  });
});
