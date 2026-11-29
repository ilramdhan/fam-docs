import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { metaText, nextDay, PAGE_SIZE, parseFilter } from "@/lib/audit";
import { getDb } from "@/server/db";
import { auditLogs, memberships, users } from "@/server/db/schema";
import { familyPage } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Audit" });
  return { title: `${t("title")} · FamDocs` };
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
      <div className="flex items-center justify-between gap-2">
        <div><h1 className="text-2xl font-semibold tracking-tight">{t("title")} · {g.familyName}</h1>
        <p className="text-sm text-muted-foreground">{t("intro")}</p></div>
        <Link className="tap text-sm underline" href={`/${g.locale}/family/${id}`}>{t("back")}</Link>
      </div>
      <form method="get" className="grid gap-3 sm:grid-cols-5 items-end">
        <label className="flex flex-col gap-1 text-sm">{t("action")}
          <select name="action" defaultValue={f.action ?? ""} className="h-11 rounded-xl border bg-background px-2">
            <option value="">{t("all")}</option>
            {[...new Set(actions.flatMap(({ a }) => (a.includes(".") ? [a.split(".")[0] + ".", a] : [a])))].sort()
              .map((a) => <option key={a} value={a}>{a.endsWith(".") ? `${a}*` : a}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">{t("actor")}
          <select name="actor" defaultValue={f.actor ?? ""} className="h-11 rounded-xl border bg-background px-2">
            <option value="">{t("all")}</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">{t("from")}
          <input type="date" name="from" defaultValue={f.from ?? ""} className="h-11 rounded-xl border bg-background px-2" />
        </label>
        <label className="flex flex-col gap-1 text-sm">{t("to")}
          <input type="date" name="to" defaultValue={f.to ?? ""} className="h-11 rounded-xl border bg-background px-2" />
        </label>
        <span className="flex gap-3 items-center">
          <button type="submit" className="h-11 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground">{t("filter")}</button>
          <Link className="tap min-w-11 justify-center text-sm underline" href={base}>{t("reset")}</Link>
        </span>
      </form>
      {page.length === 0 ? <p className="text-sm text-muted-foreground">{t("empty")}</p> : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("title")}>
          <table className="w-full text-sm">
            <caption className="sr-only">{t("title")}</caption>
            <thead><tr className="border-b text-left">
              <th scope="col" className="py-2 pr-3">{t("time")}</th><th scope="col" className="pr-3">{t("actor")}</th>
              <th scope="col" className="pr-3">{t("action")}</th><th scope="col" className="pr-3">{t("target")}</th>
              <th scope="col">{t("details")}</th>
            </tr></thead>
            <tbody>
              {page.map((r) => (
                <tr key={r.id} className="border-b align-top">
                  <td className="py-2 pr-3 whitespace-nowrap"><time dateTime={r.at.toISOString()}>{fmt.format(r.at)} UTC</time></td>
                  <td className="pr-3">{r.actor ? names.get(r.actor) ?? t("deletedUser") : t("system")}</td>
                  <td className="pr-3 font-mono">{r.action}</td>
                  <td className="pr-3 break-all">{r.targetType ? `${r.targetType}${r.targetId ? ` ${r.targetId.slice(0, 8)}` : ""}` : "—"}</td>
                  <td className="break-all text-muted-foreground">
                    {metaText(r.meta)}{r.ua ? <span title={r.ua.slice(0, 200)}> {r.ua.slice(0, 30)}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {next && <Link className="tap text-sm underline self-start" href={next}>{t("older")}</Link>}
    </div>
  );
}
