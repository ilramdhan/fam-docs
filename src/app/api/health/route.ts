import { cronAuthorized } from "@/server/cron";
import { healthReport } from "@/server/health";
import { getSession } from "@/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * SPEC §11. Public: `{ ok }` only (uptime monitors). Full checklist (codes only, never config values) for the instance
 * owner or `Bearer CRON_SECRET`. Outbound checks are cached 60 s in healthReport(), so public hits can't amplify.
 */
const safe = (f: () => boolean) => { try { return f(); } catch { return false; } }; // invalid env must still yield 503, not 500

export async function GET(req: Request) {
  const report = await healthReport();
  const full = safe(() => cronAuthorized(req)) || (await getSession().catch(() => null))?.user.instanceRole === "owner";
  return Response.json(full ? report : { ok: report.ok }, {
    status: report.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
