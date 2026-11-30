import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { VaultGate } from "@/components/vault-forms";
import { ChevronRight, Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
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
  const [t, tf, items] = await Promise.all([getTranslations("Nav"), getTranslations("Family"), myFamilies(s.user.id)]);
  if (items.length === 1) redirect(`/${v.locale}/family/${items[0]!.id}/dashboard`);
  return (
    <VaultGate>
    <div className="flex flex-col gap-6">
      <PageHeader title={items.length ? t("pick") : t("dashboard")} description={items.length ? t("pickIntro") : undefined}
        actions={items.length ? <Button asChild variant="outline"><Link href={`/${v.locale}/family`}>{t("manage")}</Link></Button> : undefined} />
      {items.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon"><Users aria-hidden /></EmptyMedia>
            <EmptyTitle>{t("none")}</EmptyTitle>
            <EmptyDescription>{t("noneIntro")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent><Button asChild><Link href={`/${v.locale}/family`}>{t("create")}</Link></Button></EmptyContent>
        </Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map((x) => (
            <li key={x.id}>
              <Link href={`/${v.locale}/family/${x.id}/dashboard`}
                className="flex min-h-20 items-center justify-between gap-3 rounded-xl border bg-card p-5 shadow-xs transition-colors duration-150 hover:bg-accent">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate font-medium">{x.name}</span>
                  <span><Badge variant="brand">{tf(`roles.${x.role}`)}</Badge></span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
    </VaultGate>
  );
}
