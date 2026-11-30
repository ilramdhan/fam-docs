import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SetupVaultForm } from "@/components/vault-forms";
import { vaultPage } from "@/server/vault";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Vault" });
  return { title: `${t("setup.title")} · FamDocs` };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const v = await vaultPage((await params).locale, { fresh: true });
  setRequestLocale(v.locale);
  if (v.keys) v.toUnlock(); // setup never overwrites; recovery is the only rewrap path
  return <SetupVaultForm userId={v.userId} />;
}
