import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DocumentList } from "@/components/doc-forms";
import { VaultGate } from "@/components/vault-forms";
import { documentsOf, familyPage, personsOf } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Docs" });
  return { title: `${t("documents")} · FamDocs` };
}

export default async function Page({ params }: P) {
  const { locale, id } = await params;
  const g = await familyPage(locale, id, "doc.read");
  setRequestLocale(g.locale);
  const [t, people, { docs, quota }] = await Promise.all([getTranslations("Docs"), personsOf(id), documentsOf(id)]);
  return (
    <VaultGate>
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-2">
          <div><h1 className="text-2xl font-semibold tracking-tight">{t("documents")} · {g.familyName}</h1>
            <p className="text-sm text-muted-foreground">{t("documentsIntro")}</p></div>
          <span className="flex gap-3 text-sm">
            <Link className="tap min-w-11 justify-center underline" href={`/${g.locale}/family/${id}/people`}>{t("people.title")}</Link>
            <Link className="tap underline" href={`/${g.locale}/family/${id}`}>{t("back")}</Link>
          </span>
        </div>
        <DocumentList ctx={{ familyId: id, grant: g.grant }} docs={docs} people={people} quota={quota} role={g.role} />
      </div>
    </VaultGate>
  );
}
