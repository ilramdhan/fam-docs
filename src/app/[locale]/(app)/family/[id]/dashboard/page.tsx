import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { CalendarClock, FilePlus2, FileText, HardDrive, TriangleAlert, Users } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { CategoryChart } from "@/components/dashboard/category-chart";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/rbac";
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
  const [cats, [exp], [quota], recent, upcoming] = await Promise.all([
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
    // Titles are encrypted: only category + (plaintext) expiry date are shown here.
    db.select({ id: documents.id, category: documents.category, at: documents.expiresAt }).from(documents)
      .where(and(live, sql`${documents.expiresAt} <= current_date + 30`)).orderBy(documents.expiresAt, documents.id).limit(6),
  ]);
  const used = Number(quota!.used), cap = Number(quota!.quota);
  const pct = cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0;
  const fmt = new Intl.DateTimeFormat(g.locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  const day = new Intl.DateTimeFormat(g.locale, { dateStyle: "medium", timeZone: "UTC" });
  const today = new Date().toISOString().slice(0, 10);
  const base = `/${g.locale}/family/${id}`;
  const attention = exp!.soon + exp!.expired;
  const canAdd = can(g.role, "doc.create");
  const chart = cats.map((c) => ({ name: td(`categories.${c.category}`), n: c.n }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={g.familyName}
        description={attention > 0 ? t("attention", { n: attention }) : exp!.total > 0 ? t("allGood") : t("emptyIntro")}
        back={{ href: base, label: t("back") }}
        actions={<>
          {canAdd && <Button asChild><Link href={`${base}/documents?new=1`}><FilePlus2 data-icon="inline-start" aria-hidden />{t("add")}</Link></Button>}
          <Button asChild variant="outline"><Link href={`${base}/documents`}>{t("open")}</Link></Button>
          <Button asChild variant="outline"><Link href={`${base}/people`}><Users data-icon="inline-start" aria-hidden />{t("people")}</Link></Button>
        </>}
      />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label={t("title")}>
        <li><StatCard label={t("total")} value={exp!.total} icon={FileText} href={`${base}/documents`} /></li>
        <li><StatCard label={t("soon")} value={exp!.soon} icon={CalendarClock} href={`${base}/documents`} tone={exp!.soon > 0 ? "warning" : undefined} /></li>
        <li><StatCard label={t("expired")} value={exp!.expired} icon={TriangleAlert} href={`${base}/documents`} tone={exp!.expired > 0 ? "danger" : undefined} /></li>
        <li>
          <StatCard label={t("storage")} value={`${pct}%`} icon={HardDrive} hint={`${size(used)} / ${size(cap)}`}>
            <Progress value={pct} aria-label={t("storage")} aria-valuetext={`${size(used)} / ${size(cap)}`} className={pct >= 90 ? "bg-destructive/20 *:bg-destructive" : "bg-muted *:bg-highlight"} />
          </StatCard>
        </li>
      </ul>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t("byCategory")}</CardTitle></CardHeader>
          <CardContent>
            {cats.length === 0 ? (
              <div className="flex flex-col items-start gap-3">
                <p className="text-sm text-muted-foreground">{t("empty")}</p>
                {canAdd && <Button asChild><Link href={`${base}/documents?new=1`}><FilePlus2 data-icon="inline-start" aria-hidden />{t("add")}</Link></Button>}
              </div>
            ) : <CategoryChart data={chart} label={t("total")} />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("upcoming")}</CardTitle>
            <CardDescription>{t("upcomingHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            {upcoming.length === 0 ? <p className="text-sm text-muted-foreground">{t("allGood")}</p> : (
              <ul className="flex flex-col divide-y text-sm">
                {upcoming.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <Link href={`${base}/documents`} className="tap min-w-0 truncate hover:underline">{td(`categories.${u.category}`)}</Link>
                    <span className="flex items-center gap-2">
                      <time dateTime={u.at!} className="text-xs text-muted-foreground tabular-nums">{day.format(new Date(`${u.at}T00:00:00Z`))}</time>
                      <Badge variant={u.at! < today ? "destructive" : "warning"}>{u.at! < today ? t("expired") : t("soonBadge")}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      {recent && (
        <Card>
          <CardHeader>
            <CardTitle>{t("recent")}</CardTitle>
            <CardAction><Button asChild variant="ghost" size="sm"><Link href={`${base}/audit`}>{t("viewAll")}</Link></Button></CardAction>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? <p className="text-sm text-muted-foreground">{t("noActivity")}</p> : (
              <ul className="flex flex-col divide-y text-sm">
                {recent.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2 first:pt-0 last:pb-0">
                    <span className="font-mono text-xs break-all">{r.action}</span>
                    <time className="text-xs text-muted-foreground tabular-nums" dateTime={r.at.toISOString()}>{fmt.format(r.at)} UTC</time>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
