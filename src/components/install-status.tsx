import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { CircleCheck, CircleX, Clock, TriangleAlert } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CHECKS, cronFlags } from "@/lib/health";
import { getDb } from "@/server/db";
import { auditLogs } from "@/server/db/schema";
import { healthReport } from "@/server/health";

type Counts = { reminders?: { sent?: number; failed?: number; deferred?: number }; error?: string };

/** Newest `cron.daily` audit row (family_id IS NULL rides audit_logs_family_created_idx) + what needs attention. */
async function lastCron() {
  const [last] = await getDb().select({ at: auditLogs.createdAt, m: auditLogs.metadata }).from(auditLogs)
    .where(and(isNull(auditLogs.familyId), eq(auditLogs.action, "cron.daily")))
    .orderBy(desc(auditLogs.createdAt)).limit(1).catch(() => []);
  const m = (last?.m ?? {}) as Counts;
  const r = m.reminders ?? {};
  return { last, m, r, flags: cronFlags(last ? { at: last.at, failed: r.failed, deferred: r.deferred, error: m.error } : null, Date.now()) };
}

/** SPEC §11 "Status instalasi": instance owner only (caller checks). Icon + text per row, never color alone. */
export async function InstallStatus() {
  const [t, format, report, { last, m, r, flags }] = await Promise.all([getTranslations("Health"), getFormatter(), healthReport(), lastCron()]);
  const ok = (on: boolean) => on
    ? <CircleCheck strokeWidth={1.5} aria-hidden className="size-4 shrink-0 text-green-700 dark:text-green-500" />
    : <CircleX strokeWidth={1.5} aria-hidden className="size-4 shrink-0 text-destructive" />;

  return (
    <Card>
      <CardHeader><CardTitle>{t("title")}</CardTitle></CardHeader>
      <CardContent><ul className="flex flex-col gap-2 text-sm">
        {CHECKS.map((name) => {
          const c = report.checks[name];
          return (
            <li key={name} className="flex gap-2">
              <span className="mt-0.5">{ok(c.ok)}</span>
              <div>
                <span className="font-medium">{t(`checks.${name}`)}</span>
                {" · "}{c.ok ? t("ok") : t(`codes.${c.code ?? "error"}`)}
                {!c.ok && <p className="text-muted-foreground">{t(`fix.${name}`)}</p>}
              </div>
            </li>
          );
        })}
        <li className="flex gap-2">
          <span className="mt-0.5">{flags.some((f) => f !== "never") ? <TriangleAlert strokeWidth={1.5} aria-hidden className="size-4 shrink-0 text-destructive" />
            : last ? ok(true) : <Clock strokeWidth={1.5} aria-hidden className="size-4 shrink-0 text-muted-foreground" />}</span>
          <div>
            <span className="font-medium">{t("cron.title")}</span>
            {" · "}{last
              ? t("cron.last", { at: format.dateTime(last.at, { dateStyle: "medium", timeStyle: "short" }), sent: r.sent ?? 0, failed: r.failed ?? 0, deferred: r.deferred ?? 0 })
              : t("cron.flags.never")}
            {flags.filter((f) => f !== "never").map((f) => (
              <p key={f} className="text-muted-foreground">{t(`cron.flags.${f}`, { code: m.error ?? "" })}</p>
            ))}
          </div>
        </li>
      </ul></CardContent>
    </Card>
  );
}
