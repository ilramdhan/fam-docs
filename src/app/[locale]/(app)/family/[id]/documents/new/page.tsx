import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { z } from "zod";
import { DocumentForm } from "@/components/doc-forms";
import { PageHeader } from "@/components/page-header";
import { VaultGate } from "@/components/vault-forms";
import { documentOf, familyPage, personsOf } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ renew?: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Docs" });
  return { title: t("new.title") };
}

export default async function Page({ params, searchParams }: P) {
  const [{ locale, id }, { renew }] = await Promise.all([params, searchParams]);
  const g = await familyPage(locale, id, "doc.create");
  setRequestLocale(g.locale);
  if (renew !== undefined && !z.uuid().safeParse(renew).success) notFound();
  const [t, people, prev] = await Promise.all([getTranslations("Docs"), personsOf(id), renew ? documentOf(id, renew) : null]);
  if (renew && !prev) notFound();
  return (
    <VaultGate>
      <div className="flex flex-col gap-6">
        <PageHeader title={t(prev ? "new.renewTitle" : "new.title")} description={prev ? t("new.renewIntro") : undefined}
          back={{ href: `/${g.locale}/family/${id}/documents`, label: t("documents") }} />
        <DocumentForm ctx={{ familyId: id, grant: g.grant }} people={people} renew={prev?.doc} />
      </div>
    </VaultGate>
  );
}
