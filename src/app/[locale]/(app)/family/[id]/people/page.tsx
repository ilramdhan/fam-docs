import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PeopleTable } from "@/components/people/people-manager";
import { VaultGate } from "@/components/vault-forms";
import { familyPage, personsOf } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Docs" });
  return { title: t("people.title") };
}

export default async function Page({ params }: P) {
  const { locale, id } = await params;
  const g = await familyPage(locale, id, "doc.read");
  setRequestLocale(g.locale);
  const rows = await personsOf(id);
  return (
    <VaultGate>
      <PeopleTable familyId={id} grant={g.grant} rows={rows} role={g.role} />
    </VaultGate>
  );
}
