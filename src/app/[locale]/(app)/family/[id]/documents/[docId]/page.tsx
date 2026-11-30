import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { z } from "zod";
import { DocumentDetail } from "@/components/doc-forms";
import { VaultGate } from "@/components/vault-forms";
import { documentOf, familyPage, personsOf } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string; docId: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Docs" });
  return { title: t("documents") };
}

export default async function Page({ params }: P) {
  const { locale, id, docId } = await params;
  const g = await familyPage(locale, id, "doc.read");
  setRequestLocale(g.locale);
  if (!z.uuid().safeParse(docId).success) notFound();
  const [people, found] = await Promise.all([personsOf(id), documentOf(id, docId)]);
  if (!found) notFound();
  return (
    <VaultGate>
      <div className="flex flex-col gap-6">
        <DocumentDetail ctx={{ familyId: id, grant: g.grant }} doc={found.doc} people={people} role={g.role} userId={g.userId}
          links={{ renewedFrom: found.renewedFrom, renewedInto: found.renewedInto }} />
      </div>
    </VaultGate>
  );
}
