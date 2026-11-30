import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PeopleManager } from "@/components/doc-forms";
import { PageHeader } from "@/components/page-header";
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
  const [t, rows] = await Promise.all([getTranslations("Docs"), personsOf(id)]);
  return (
    <VaultGate>
      <div className="flex flex-col gap-6">
        <PageHeader title={t("people.title")} description={t("people.intro")} back={{ href: `/${g.locale}/family/${id}`, label: g.familyName }} />
        <PeopleManager ctx={{ familyId: id, grant: g.grant }} rows={rows} role={g.role} />
      </div>
    </VaultGate>
  );
}
