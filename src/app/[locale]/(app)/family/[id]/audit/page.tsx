import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { metaText, nextDay, PAGE_SIZE, parseFilter } from "@/lib/audit";
import { getDb } from "@/server/db";
import { auditLogs, memberships, users } from "@/server/db/schema";
import { familyPage } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Audit" });
  return { title: t("title") };
}

export default async function Page({ params, searchParams }: P) {
  const { locale, id } = await params;
  const g = await familyPage(locale, id, "audit.read");
  setRequestLocale(g.locale);
  const f = parseFilter(await searchParams);
  const t = await getTranslations("Audit");
  const db = getDb();

  const where = and(
    eq(auditLogs.familyId, id),
    f.action ? (f.action.endsWith(".") ? sql`starts_with(${auditLogs.action}, ${f.action})` : eq(auditLogs.action, f.action)) : undefined,
    f.actor ? eq(auditLogs.actorUserId, f.actor) : undefined,
    f.from ? gte(auditLogs.createdAt, new Date(`${f.from}T00:00:00Z`)) : undefined,
    f.to ? lt(auditLogs.createdAt, new Date(`${nextDay(f.to)}T00:00:00Z`)) : undefined,
    f.before ? lt(auditLogs.id, Number(f.before)) : undefined,
  );
  // ponytail: ids are identity-monotonic, so id desc == insertion order; keyset on id alone is stable and uses no extra index.
  const [rows, actions, members] = await Promise.all([
    db.select({
      id: auditLogs.id, at: auditLogs.createdAt, actor: auditLogs.actorUserId, action: auditLogs.action,
      targetType: auditLogs.targetType, targetId: auditLogs.targetId, meta: auditLogs.metadata, ua: auditLogs.userAgent,
    }).from(auditLogs).where(where).orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)).limit(PAGE_SIZE + 1),
    db.selectDistinct({ a: auditLogs.action }).from(auditLogs).where(eq(auditLogs.familyId, id)).orderBy(asc(auditLogs.action)),
    db.select({ id: users.id, name: users.name }).from(memberships).innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.familyId, id)).orderBy(asc(users.name)),
  ]);
  const more = rows.length > PAGE_SIZE;
  const page = rows.slice(0, PAGE_SIZE);
  // Audit rows have no FK to users: resolve actors (incl. former members) by id; unknown → "deleted user".
  const ids = [...new Set(page.map((r) => r.actor).filter((x): x is string => !!x))];
  const names = new Map(members.map((m) => [m.id, m.name]));
  const extra = ids.filter((x) => !names.has(x));
  if (extra.length) for (const u of await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, extra))) names.set(u.id, u.name);

  const base = `/${g.locale}/family/${id}/audit`;
  const q = new URLSearchParams(Object.entries(f).filter(([k]) => k !== "before") as [string, string][]);
  const next = more ? `${base}?${new URLSearchParams([...q, ["before", String(page.at(-1)!.id)]])}` : null;
  const fmt = new Intl.DateTimeFormat(g.locale, { dateStyle: "medium", timeStyle: "medium", timeZone: "UTC" });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("intro")} back={{ href: `/${g.locale}/family/${id}`, label: g.familyName }} />
      <form method="get" className="grid grid-cols-2 items-end gap-3 rounded-xl border bg-card p-4 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">{t("action")}
          <select name="action" defaultValue={f.action ?? ""} className="h-11 w-full min-w-0 rounded-xl border border-input bg-background px-2">
            <option value="">{t("all")}</option>
            {[...new Set(actions.flatMap(({ a }) => (a.includes(".") ? [a.split(".")[0] + ".", a] : [a])))].sort()
              .map((a) => <option key={a} value={a}>{a.endsWith(".") ? `${a}*` : a}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">{t("actor")}
          <select name="actor" defaultValue={f.actor ?? ""} className="h-11 w-full min-w-0 rounded-xl border border-input bg-background px-2">
            <option value="">{t("all")}</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">{t("from")}
          <input type="date" name="from" defaultValue={f.from ?? ""} className="h-11 w-full min-w-0 rounded-xl border border-input bg-background px-2" />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">{t("to")}
          <input type="date" name="to" defaultValue={f.to ?? ""} className="h-11 w-full min-w-0 rounded-xl border border-input bg-background px-2" />
        </label>
        <span className="col-span-2 flex items-center gap-2 lg:col-span-1">
          <Button type="submit">{t("filter")}</Button>
          <Button asChild variant="ghost"><Link href={base}>{t("reset")}</Link></Button>
        </span>
      </form>
      {page.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("empty")}</p> : (<>
        <ul className="flex flex-col gap-2 md:hidden" aria-label={t("title")}>
          {page.map((r) => (
            <li key={r.id} className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-4 text-sm">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-mono text-xs break-all">{r.action}</span>
                <time className="text-xs text-muted-foreground tabular-nums" dateTime={r.at.toISOString()}>{fmt.format(r.at)} UTC</time>
              </span>
              <span>{r.actor ? names.get(r.actor) ?? t("deletedUser") : t("system")}</span>
              {r.targetType && <span className="text-xs break-all text-muted-foreground">{t("target")}: {r.targetType}{r.targetId ? ` ${r.targetId.slice(0, 8)}` : ""}</span>}
              {(metaText(r.meta) || r.ua) && <span className="text-xs break-all text-muted-foreground">{metaText(r.meta)}{r.ua ? ` ${r.ua.slice(0, 30)}` : ""}</span>}
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto rounded-xl border bg-card md:block" tabIndex={0} role="region" aria-label={t("title")}>
          <table className="w-full text-sm">
            <caption className="sr-only">{t("title")}</caption>
            <thead><tr className="border-b text-left text-muted-foreground">
              <th scope="col" className="py-3 pr-3 pl-4 font-medium">{t("time")}</th><th scope="col" className="pr-3 font-medium">{t("actor")}</th>
              <th scope="col" className="pr-3 font-medium">{t("action")}</th><th scope="col" className="pr-3 font-medium">{t("target")}</th>
              <th scope="col" className="pr-4 font-medium">{t("details")}</th>
            </tr></thead>
            <tbody>
              {page.map((r) => (
                <tr key={r.id} className="border-b align-top last:border-0">
                  <td className="py-3 pr-3 pl-4 whitespace-nowrap tabular-nums"><time dateTime={r.at.toISOString()}>{fmt.format(r.at)} UTC</time></td>
                  <td className="pr-3">{r.actor ? names.get(r.actor) ?? t("deletedUser") : t("system")}</td>
                  <td className="pr-3 font-mono">{r.action}</td>
                  <td className="pr-3 break-all">{r.targetType ? `${r.targetType}${r.targetId ? ` ${r.targetId.slice(0, 8)}` : ""}` : "—"}</td>
                  <td className="pr-4 break-all text-muted-foreground">
                    {metaText(r.meta)}{r.ua ? <span title={r.ua.slice(0, 200)}> {r.ua.slice(0, 30)}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>)}
      {next && <Button asChild variant="outline" className="self-start"><Link href={next}>{t("older")}</Link></Button>}
    </div>
  );
}
