import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { can } from "@/lib/rbac";
import { getDb } from "@/server/db";
import { auditLogs, documents, families } from "@/server/db/schema";
import { familyPage } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Dashboard" });
  return { title: `${t("title")} · FamDocs` };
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
  const tile = (label: string, n: number, warn = false) => (
    <div className="rounded-xl border p-4"><p className="text-sm text-muted-foreground">{label}</p>
      <p className={`text-3xl font-semibold tabular-nums ${warn && n > 0 ? "text-destructive" : ""}`}>{n}</p></div>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")} · {g.familyName}</h1>
        <Link className="tap text-sm underline" href={`/${g.locale}/family/${id}`}>{t("back")}</Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {tile(t("total"), exp!.total)}{tile(t("soon"), exp!.soon, true)}{tile(t("expired"), exp!.expired, true)}
      </div>
      <section aria-labelledby="cat-h" className="flex flex-col gap-2">
        <h2 id="cat-h" className="font-medium">{t("byCategory")}</h2>
        {cats.length === 0 ? <p className="text-sm text-muted-foreground">{t("empty")}</p> : (
          <ul className="flex flex-col gap-2">
            {cats.map((c) => (
              <li key={c.category} className="grid grid-cols-[minmax(0,10rem)_1fr_2rem] items-center gap-3 text-sm">
                <span className="truncate">{td(`categories.${c.category}`)}</span>
                <span className="h-2 rounded-r bg-muted"><span className="block h-2 rounded-r bg-primary" style={{ width: `${(c.n / max) * 100}%` }} /></span>
                <span className="text-right tabular-nums">{c.n}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="st-h" className="flex flex-col gap-2">
        <h2 id="st-h" className="font-medium">{t("storage")}</h2>
        <div role="meter" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={Math.min(used, cap)} aria-label={t("storage")} className="h-2 rounded bg-muted">
          <div className="h-2 rounded bg-primary" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-sm tabular-nums">{size(used)} / {size(cap)} ({pct}%)</p>
      </section>
      {recent && (
        <section aria-labelledby="act-h" className="flex flex-col gap-2">
          <div className="flex items-center justify-between"><h2 id="act-h" className="font-medium">{t("recent")}</h2>
            <Link className="tap text-sm underline" href={`/${g.locale}/family/${id}/audit`}>{t("viewAll")}</Link></div>
          <ul className="text-sm flex flex-col gap-1">
            {recent.map((r) => <li key={r.id}><time dateTime={r.at.toISOString()}>{fmt.format(r.at)}</time> · <span className="font-mono">{r.action}</span></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
