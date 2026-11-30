import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DocumentList } from "@/components/documents/document-list";
import { VaultGate } from "@/components/vault-forms";
import { documentsOf, familyPage, personsOf } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Docs" });
  return { title: t("documents") };
}

export default async function Page({ params }: P) {
  const { locale, id } = await params;
  const g = await familyPage(locale, id, "doc.read");
  setRequestLocale(g.locale);
  const [people, { docs, quota }] = await Promise.all([personsOf(id), documentsOf(id)]);
  return (
    <VaultGate>
      <DocumentList ctx={{ familyId: id, grant: g.grant }} docs={docs} people={people} quota={quota} role={g.role} userId={g.userId}
        back={{ href: `/${g.locale}/family/${id}`, label: g.familyName }} />
    </VaultGate>
  );
}
