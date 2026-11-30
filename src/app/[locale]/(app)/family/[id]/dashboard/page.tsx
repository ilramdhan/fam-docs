import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { CalendarClock, FilePlus2, FileText, TriangleAlert } from "lucide-react";
import { PageHeader, Panel } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { getDb } from "@/server/db";
import { auditLogs, documents, families } from "@/server/db/schema";
import { familyPage } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Dashboard" });
  return { title: t("title") };
}

const size = (b: number) => {
  const u = ["B", "KB", "MB", "GB"]; let i = 0;
  while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
  return `${b.toFixed(i ? 1 : 0)} ${u[i]}`;
};

export default async function Page({ params }: P) {
  const { locale, id } = await params;
  const g = await familyPage(locale, id, "doc.read");
  setRequestLocale(g.locale);
  const [t, td] = await Promise.all([getTranslations("Dashboard"), getTranslations("Docs")]);
  const db = getDb();
  const live = and(eq(documents.familyId, id), isNull(documents.deletedAt));
  const [cats, [exp], [quota], recent] = await Promise.all([
    db.select({ category: documents.category, n: sql<number>`count(*)::int` }).from(documents).where(live)
      .groupBy(documents.category).orderBy(desc(sql`count(*)`), documents.category),
    db.select({
      total: sql<number>`count(*)::int`,
      soon: sql<number>`(count(*) filter (where ${documents.expiresAt} >= current_date and ${documents.expiresAt} <= current_date + 30))::int`,
      expired: sql<number>`(count(*) filter (where ${documents.expiresAt} < current_date))::int`,
    }).from(documents).where(live),
    db.select({ used: families.storageUsedBytes, quota: families.storageQuotaBytes }).from(families).where(eq(families.id, id)),
    can(g.role, "audit.read")
      ? db.select({ id: auditLogs.id, at: auditLogs.createdAt, action: auditLogs.action }).from(auditLogs)
          .where(eq(auditLogs.familyId, id)).orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)).limit(5)
      : Promise.resolve(null),
  ]);
  const max = Math.max(1, ...cats.map((c) => c.n));
  const used = Number(quota!.used), cap = Number(quota!.quota);
  const pct = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
  const fmt = new Intl.DateTimeFormat(g.locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  const base = `/${g.locale}/family/${id}`;
  const tiles = [
    { label: t("total"), n: exp!.total, Icon: FileText, href: `${base}/documents`, warn: false, bad: false },
    { label: t("soon"), n: exp!.soon, Icon: CalendarClock, href: `${base}/documents`, warn: exp!.soon > 0, bad: false },
    { label: t("expired"), n: exp!.expired, Icon: TriangleAlert, href: `${base}/documents`, warn: exp!.expired > 0, bad: true },
  ];
  const attention = exp!.soon + exp!.expired;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={g.familyName}
        description={attention > 0 ? t("attention", { n: attention }) : exp!.total > 0 ? t("allGood") : t("emptyIntro")}
        back={{ href: base, label: t("back") }}
        actions={<>
          {can(g.role, "doc.create") && <Button asChild><Link href={`${base}/documents/new`}><FilePlus2 data-icon="inline-start" aria-hidden />{t("add")}</Link></Button>}
          <Button asChild variant="outline"><Link href={`${base}/documents`}>{t("open")}</Link></Button>
        </>}
      />
      <ul className="grid gap-3 sm:grid-cols-3">
        {tiles.map(({ label, n, Icon, href, warn, bad }) => (
          <li key={label}>
            <Link href={href} className={cn("flex h-full flex-col gap-3 rounded-xl border bg-card p-5 shadow-xs transition-colors duration-150 hover:bg-accent",
              warn && (bad ? "border-destructive/40" : "border-warning/40"))}>
              <span className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                {label}<Icon className={cn("size-4 shrink-0", warn && (bad ? "text-destructive" : "text-warning"))} strokeWidth={1.5} aria-hidden />
              </span>
              <span className={cn("text-4xl font-semibold tracking-tight tabular-nums", warn && (bad ? "text-destructive" : "text-warning"))}>{n}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel id="cat" title={t("byCategory")}>
          {cats.length === 0 ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-muted-foreground">{t("empty")}</p>
              {can(g.role, "doc.create") && <Button asChild><Link href={`${base}/documents/new`}><FilePlus2 data-icon="inline-start" aria-hidden />{t("add")}</Link></Button>}
            </div>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {cats.map((c) => (
                <li key={c.category} className="grid grid-cols-[minmax(0,8rem)_1fr_2rem] items-center gap-3 text-sm sm:grid-cols-[minmax(0,10rem)_1fr_2rem]">
                  <span className="truncate">{td(`categories.${c.category}`)}</span>
                  <span className="h-2 rounded-full bg-muted"><span className="block h-2 rounded-full bg-highlight" style={{ width: `${(c.n / max) * 100}%` }} /></span>
                  <span className="text-right tabular-nums">{c.n}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <div className="flex flex-col gap-6">
          <Panel id="st" title={t("storage")}>
            <div role="meter" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={Math.min(used, cap)} aria-label={t("storage")} aria-valuetext={`${size(used)} / ${size(cap)}`} className="h-2 rounded-full bg-muted">
              <div className={cn("h-2 rounded-full", pct >= 90 ? "bg-destructive" : "bg-highlight")} style={{ width: `${pct}%` }} />
            </div>
            <p className="text-sm text-muted-foreground tabular-nums">{size(used)} / {size(cap)} ({pct}%)</p>
          </Panel>
          {recent && (
            <Panel id="act" title={t("recent")} action={<Link className="tap text-sm text-primary underline underline-offset-4" href={`${base}/audit`}>{t("viewAll")}</Link>}>
              {recent.length === 0 ? <p className="text-sm text-muted-foreground">{t("noActivity")}</p> : (
                <ul className="flex flex-col divide-y text-sm">
                  {recent.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2 first:pt-0 last:pb-0">
                      <span className="font-mono text-xs break-all">{r.action}</span>
                      <time className="text-xs text-muted-foreground tabular-nums" dateTime={r.at.toISOString()}>{fmt.format(r.at)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
