import { z } from "zod";

const flag = z.enum(["true", "false"]).default("false").transform((v) => v === "true");

export const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32, "min 32 chars"),
  R2_ACCOUNT_ID: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET: z.string().min(1),
  RESEND_API_KEY: z.string().min(1),
  EMAIL_FROM: z.string().min(1),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1),
  TURNSTILE_SECRET_KEY: z.string().min(1),
  CRON_SECRET: z.string().min(32, "min 32 chars"),
  // Optional
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  ALLOW_PUBLIC_SIGNUP: flag,
  // Public demo instance: refuses invites, uploads, deletes and account changes; email + R2 deletes become no-ops.
  DEMO_MODE: flag,
  // Demo only: shared credentials prefilled on sign-in / unlock (public on purpose; never set on a real instance).
  DEMO_EMAIL: z.email().optional(),
  DEMO_PASSWORD: z.string().optional(),
  DEMO_PASSPHRASE: z.string().optional(),
  // Cross links: the real instance sets DEMO_URL ("Try the demo"), the demo sets MAIN_URL ("Go to the main site").
  DEMO_URL: z.url().optional(),
  MAIN_URL: z.url().optional(),
  APP_URL: z.url().optional(),
  // S3-compatible endpoint override (local minio / tests). Default: https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com
  R2_ENDPOINT: z.url().optional(),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  // Treat empty strings (blank lines in .env) as unset.
  const clean = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ""));
  const r = envSchema.safeParse(clean);
  if (!r.success) {
    const lines = r.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment variables:\n${lines.join("\n")}`);
  }
  const env = r.data;
  env.APP_URL ??= process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : undefined;
  // Without APP_URL better-auth trusts the request Host for reset/verify links and passkey origin → required in prod off Vercel.
  if (!env.APP_URL && source.NODE_ENV === "production") {
    throw new Error("Invalid environment variables:\n  - APP_URL: required in production (e.g. https://docs.example.com)");
  }
  if (!env.DEMO_MODE) { env.DEMO_EMAIL = env.DEMO_PASSWORD = env.DEMO_PASSPHRASE = undefined; } // never leak into a real instance's HTML
  return env;
}

let cached: Env | undefined;

/** Lazy, validated server env. Set SKIP_ENV_VALIDATION=1 to bypass (CI builds only). */
export function getEnv(): Env {
  if (process.env.SKIP_ENV_VALIDATION === "1") return process.env as unknown as Env;
  return (cached ??= parseEnv(process.env));
}
