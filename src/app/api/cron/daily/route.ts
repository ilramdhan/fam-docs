import { getEnv } from "@/env";
import { EMAIL_CAP } from "@/lib/reminders";
import { getDb } from "@/server/db";
import { auditLogs } from "@/server/db/schema";
import { cronAuthorized, purgePending, purgeRetention, sendAnniversaries, sendReminders } from "@/server/cron";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // seconds; work stops at BUDGET_MS and resumes on the next (idempotent) run

const BUDGET_MS = 50_000;

/**
 * Daily job (SPEC §3/§9): purge abandoned uploads, reminder digests, opt-in anniversary emails, then retention deletes.
 * Safe to run twice or concurrently. Counts only.
 * Risk v: every run leaves one `cron.daily` audit row (counts + duration, or an error code) for the owner's status card.
 */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return new Response(null, { status: 401 });
  const start = Date.now();
  const deadline = start + BUDGET_MS;
  let pending: Awaited<ReturnType<typeof purgePending>> | undefined;
  let reminders: Awaited<ReturnType<typeof sendReminders>> | undefined;
  let anniversaries: Awaited<ReturnType<typeof sendAnniversaries>> | undefined;
  let retention: Awaited<ReturnType<typeof purgeRetention>> | undefined;
  let error: string | undefined;
  try {
    const appUrl = getEnv().APP_URL ?? new URL(req.url).origin;
    pending = await purgePending(deadline);
    reminders = await sendReminders(deadline, appUrl);
    anniversaries = await sendAnniversaries(deadline, appUrl, Math.max(0, EMAIL_CAP - reminders.sent)); // shared per-run cap
    retention = await purgeRetention(deadline);
    return Response.json({ pending, reminders, anniversaries, retention }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    // code only: messages may carry SQL/emails
    error = !pending ? "purge_failed" : !reminders ? "reminders_failed" : !anniversaries ? "anniversaries_failed" : "retention_failed";
    throw e;
  } finally {
    await getDb().insert(auditLogs).values({
      action: "cron.daily", metadata: { pending, reminders, anniversaries, retention, durationMs: Date.now() - start, ...(error && { error }) },
    }).catch(() => {}); // DB down: nothing to record into; the run's own result stands
  }
}
