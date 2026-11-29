import { createHash, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/env";
import { purgePending, sendReminders } from "@/server/cron";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // seconds; work stops at BUDGET_MS and resumes on the next (idempotent) run

const BUDGET_MS = 50_000;
const digest = (s: string) => createHash("sha256").update(s).digest();

/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. Hashing first makes the compare length-independent. */
function authorized(req: Request) {
  const secret = getEnv().CRON_SECRET;
  if (!secret) return false; // fail closed (SKIP_ENV_VALIDATION builds)
  return timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}

/** Daily job (SPEC §3): purge abandoned uploads, then reminder digests. Safe to run twice or concurrently. Counts only. */
export async function GET(req: Request) {
  if (!authorized(req)) return new Response(null, { status: 401 });
  const deadline = Date.now() + BUDGET_MS;
  const pending = await purgePending(deadline);
  const reminders = await sendReminders(deadline, getEnv().APP_URL ?? new URL(req.url).origin);
  return Response.json({ pending, reminders }, { headers: { "Cache-Control": "no-store" } });
}
