import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FamilyTree } from "@/components/tree/family-tree";
import { VaultGate } from "@/components/vault-forms";
import { documentsOf, familyPage, personsOf } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Tree" });
  return { title: t("title") };
}

export default async function Page({ params }: P) {
  const { locale, id } = await params;
  const g = await familyPage(locale, id, "doc.read");
  setRequestLocale(g.locale);
  const [people, { docs }] = await Promise.all([personsOf(id), documentsOf(id)]);
  return (
    <VaultGate>
      <FamilyTree familyId={id} grant={g.grant} rows={people} docs={docs} role={g.role} back={{ href: `/${g.locale}/family/${id}`, label: g.familyName }} />
    </VaultGate>
  );
}
