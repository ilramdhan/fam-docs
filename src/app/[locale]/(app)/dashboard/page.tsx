import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { VaultGate } from "@/components/vault-forms";
import { ChevronRight, Users } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/empty-state";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { and, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { documents } from "@/server/db/schema";
import { myFamilies } from "@/server/family";
import { requireSession } from "@/server/session";
import { vaultPage } from "@/server/vault";

type P = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Nav" });
  return { title: t("dashboard") };
}

/** Landing after sign-in: 0 families -> create, 1 -> its dashboard, several -> picker. */
export default async function Page({ params }: P) {
  const v = await vaultPage((await params).locale);
  setRequestLocale(v.locale);
  if (!v.keys) return v.toSetup();
  const s = await requireSession(v.locale);
  const [t, tf, td, items] = await Promise.all([getTranslations("Nav"), getTranslations("Family"), getTranslations("Dashboard"), myFamilies(s.user.id)]);
  if (items.length === 1) redirect(`/${v.locale}/family/${items[0]!.id}/dashboard`);
  // Only active memberships: pending_key members must not see document counts (same rule as requireFamily). ponytail: require_2fa not checked here, counts only.
  const ids = items.filter((x) => x.status === "active").map((x) => x.id);
  const stats = ids.length ? await getDb().select({
    familyId: documents.familyId,
    total: sql<number>`count(*)::int`,
    attention: sql<number>`(count(*) filter (where ${documents.expiresAt} <= current_date + 30))::int`,
  }).from(documents).where(and(inArray(documents.familyId, ids), isNull(documents.deletedAt))).groupBy(documents.familyId) : [];
  const byId = new Map(stats.map((x) => [x.familyId, x]));
  return (
    <VaultGate>
    <div className="flex flex-col gap-6">
      <PageHeader title={items.length ? t("pick") : t("dashboard")} description={items.length ? t("pickIntro") : undefined}
        actions={items.length ? <Button asChild variant="outline"><Link href={`/${v.locale}/family`}>{t("manage")}</Link></Button> : undefined} />
      {items.length === 0 ? (
        <EmptyState icon={Users} title={t("none")} description={t("noneIntro")}
          action={<Button asChild><Link href={`/${v.locale}/family`}>{t("create")}</Link></Button>} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((x) => {
            const st = byId.get(x.id);
            return (
              <li key={x.id}>
                <Link href={`/${v.locale}/family/${x.id}/dashboard`} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
                  <Card className="h-full transition-colors duration-150 hover:bg-accent">
                    <CardHeader>
                      <CardTitle className="truncate">{x.name}</CardTitle>
                      <CardDescription><Badge variant="brand">{tf(`roles.${x.role}`)}</Badge></CardDescription>
                      <CardAction><ChevronRight className="size-4 text-muted-foreground" aria-hidden /></CardAction>
                    </CardHeader>
                    <CardContent className="flex gap-6 text-sm">
                      <span className="flex flex-col"><span className="text-2xl font-semibold tabular-nums">{st?.total ?? 0}</span><span className="text-muted-foreground">{td("total")}</span></span>
                      <span className="flex flex-col"><span className={`text-2xl font-semibold tabular-nums ${st?.attention ? "text-warning" : ""}`}>{st?.attention ?? 0}</span><span className="text-muted-foreground">{td("needsAttention")}</span></span>
                    </CardContent>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
    </VaultGate>
  );
}
