import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { z } from "zod";
import { DocumentForm } from "@/components/doc-forms";
import { VaultGate } from "@/components/vault-forms";
import { documentOf, familyPage, personsOf } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ renew?: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Docs" });
  return { title: `${t("new.title")} · FamDocs` };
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
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{t(prev ? "new.renewTitle" : "new.title")}</h1>
          <Link className="tap text-sm underline" href={`/${g.locale}/family/${id}/documents`}>{t("documents")}</Link>
        </div>
        <DocumentForm ctx={{ familyId: id, grant: g.grant }} people={people} renew={prev?.doc} />
      </div>
    </VaultGate>
  );
}
