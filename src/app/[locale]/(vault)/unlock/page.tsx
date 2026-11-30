import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { UnlockForm } from "@/components/vault-forms";
import { vaultPage } from "@/server/vault";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Vault" });
  return { title: `${t("unlock.title")} · FamDocs` };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const v = await vaultPage((await params).locale);
  setRequestLocale(v.locale);
  if (!v.keys) return v.toSetup();
  return <UnlockForm keys={v.keys} userId={v.userId} />;
}
