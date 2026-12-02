import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
export const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/famdocs_e2e";
const CI = !!process.env.CI;

// `next dev` on purpose: Turnstile's public test keys report hostname example.com, which the production build rejects
// (allowedHostnames is prod-only), and dev leaves cookies non-Secure so WebKit accepts them over http://localhost.
// The DB must already be migrated (`DATABASE_URL=… pnpm db:migrate`). Documents/S3 are not exercised.
export default defineConfig({
  testDir: "e2e",
  timeout: 240_000,
  expect: { timeout: 15_000 },
  workers: 1, // auth rate limits are per IP and the specs share one DB
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", acceptDownloads: true },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: `pnpm exec next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/id/sign-in`,
    reuseExistingServer: !CI,
    timeout: 180_000,
    env: {
      ...(process.env as Record<string, string>),
      DATABASE_URL,
      BETTER_AUTH_SECRET: "e2e-only-secret-not-for-production-0123456789",
      R2_ACCOUNT_ID: "e2e", R2_ACCESS_KEY_ID: "e2e", R2_SECRET_ACCESS_KEY: "e2e", R2_BUCKET: "e2e",
      R2_ENDPOINT: "http://localhost:9",
      RESEND_API_KEY: "re_e2e_dummy", EMAIL_FROM: "FamDocs <e2e@example.com>",
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA", // Cloudflare public test keys: always pass
      TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
      CRON_SECRET: "e2e-only-cron-secret-0123456789abcdef",
      ALLOW_PUBLIC_SIGNUP: "true",
      DEMO_MODE: process.env.E2E_DEMO_MODE ?? "false",
      // Pin every optional var: Next also loads a developer's .env*, which must not leak into the test server.
      GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", DEMO_EMAIL: "", DEMO_PASSWORD: "", DEMO_PASSPHRASE: "", DEMO_URL: "", MAIN_URL: "",
      APP_URL: `http://localhost:${PORT}`,
      NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import ${process.cwd()}/e2e/stub-fetch.mjs`.trim(),
    },
  },
});
