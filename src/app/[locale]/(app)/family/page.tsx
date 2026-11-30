import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { InstallStatus } from "@/components/install-status";
import { FamilyList } from "@/components/family/family-list";
import { VaultGate } from "@/components/vault-forms";
import { myFamilies } from "@/server/family";
import { requireSession } from "@/server/session";
import { vaultPage } from "@/server/vault";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Family" });
  return { title: t("list.title") };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const v = await vaultPage((await params).locale);
  setRequestLocale(v.locale);
  if (!v.keys) return v.toSetup();
  const s = await requireSession(v.locale);
  return (
    <VaultGate>
      <div className="flex flex-col gap-6">
        <FamilyList items={await myFamilies(s.user.id)} />
        {s.user.instanceRole === "owner" && <InstallStatus />}
      </div>
    </VaultGate>
  );
}
