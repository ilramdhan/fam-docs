import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Link from "next/link";
import { z } from "zod";
import { FamilyPage } from "@/components/family-forms";
import { VaultGate } from "@/components/vault-forms";
import { familyView, requireFamily } from "@/server/family";
import { requireSession } from "@/server/session";
import { vaultPage } from "@/server/vault";

type P = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Family" });
  return { title: `${t("list.title")} · FamDocs` };
}

export default async function Page({ params }: P) {
  const { locale, id } = await params;
  const v = await vaultPage(locale);
  setRequestLocale(v.locale);
  if (!v.keys) return v.toSetup();
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await requireSession(v.locale);
  const g = await requireFamily(s.user.id, id, null);
  if ("error" in g) {
    if (g.error !== "NEED_2FA") notFound(); // non-member and missing family look the same
    const t = await getTranslations("Family");
    return <VaultGate><div className="flex flex-col gap-4"><p role="alert">{t("errors.NEED_2FA")}</p><Link href={`/${v.locale}/settings`} className="tap font-medium text-primary underline-offset-4 hover:underline">{t("twoFactorLink")}</Link></div></VaultGate>;
  }
  const view = await familyView(s.user.id, id, g.m);
  return (
    <VaultGate>
      <FamilyPage family={{ id, name: g.m.name, require2fa: g.m.require2fa }}
        me={{ userId: s.user.id, role: g.m.role, status: g.m.status }} {...view} />
    </VaultGate>
  );
}
