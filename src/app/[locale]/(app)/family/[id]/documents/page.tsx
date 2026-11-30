import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DocumentList } from "@/components/doc-forms";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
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
  const [t, people, { docs, quota }] = await Promise.all([getTranslations("Docs"), personsOf(id), documentsOf(id)]);
  return (
    <VaultGate>
      <div className="flex flex-col gap-6">
        <PageHeader title={t("documents")} description={t("documentsIntro")} back={{ href: `/${g.locale}/family/${id}`, label: g.familyName }}
          actions={<Button asChild variant="outline"><Link href={`/${g.locale}/family/${id}/people`}>{t("people.title")}</Link></Button>} />
        <DocumentList ctx={{ familyId: id, grant: g.grant }} docs={docs} people={people} quota={quota} role={g.role} />
      </div>
    </VaultGate>
  );
}
