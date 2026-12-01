import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const valid = {
  DATABASE_URL: "postgres://u:p@h/db",
  BETTER_AUTH_SECRET: "x".repeat(32),
  R2_ACCOUNT_ID: "a",
  R2_ACCESS_KEY_ID: "b",
  R2_SECRET_ACCESS_KEY: "c",
  R2_BUCKET: "d",
  RESEND_API_KEY: "e",
  EMAIL_FROM: "FamDocs <no-reply@example.com>",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "f",
  TURNSTILE_SECRET_KEY: "g",
  CRON_SECRET: "y".repeat(32),
};

describe("parseEnv", () => {
  it("accepts a valid env and defaults optionals", () => {
    const env = parseEnv(valid);
    expect(env.ALLOW_PUBLIC_SIGNUP).toBe(false);
    expect(env.GOOGLE_CLIENT_ID).toBeUndefined();
  });
  it("requires APP_URL in production off Vercel", () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: "production" })).toThrow(/APP_URL/);
    expect(parseEnv({ ...valid, NODE_ENV: "production", APP_URL: "https://x.example" }).APP_URL).toBe("https://x.example");
  });
  it("drops demo credentials unless DEMO_MODE=true", () => {
    const creds = { DEMO_EMAIL: "demo@example.com", DEMO_PASSWORD: "p", DEMO_PASSPHRASE: "q" };
    expect(parseEnv({ ...valid, ...creds }).DEMO_PASSWORD).toBeUndefined();
    expect(parseEnv({ ...valid, ...creds, DEMO_MODE: "true" }).DEMO_PASSPHRASE).toBe("q");
  });
  it("rejects missing/short values and names them", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: "", BETTER_AUTH_SECRET: "short" })).toThrow(
      /DATABASE_URL[\s\S]*BETTER_AUTH_SECRET|BETTER_AUTH_SECRET[\s\S]*DATABASE_URL/,
    );
  });
});
