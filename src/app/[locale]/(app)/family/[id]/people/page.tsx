import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PeopleManager } from "@/components/doc-forms";
import { VaultGate } from "@/components/vault-forms";
import { familyPage, personsOf } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Docs" });
  return { title: `${t("people.title")} · FamDocs` };
}

export default async function Page({ params }: P) {
  const { locale, id } = await params;
  const g = await familyPage(locale, id, "doc.read");
  setRequestLocale(g.locale);
  const [t, rows] = await Promise.all([getTranslations("Docs"), personsOf(id)]);
  return (
    <VaultGate>
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between gap-2">
          <div><h1 className="text-2xl font-semibold tracking-tight">{t("people.title")} · {g.familyName}</h1>
            <p className="text-sm text-muted-foreground">{t("people.intro")}</p></div>
          <Link className="tap text-sm underline" href={`/${g.locale}/family/${id}`}>{t("back")}</Link>
        </div>
        <PeopleManager ctx={{ familyId: id, grant: g.grant }} rows={rows} role={g.role} />
      </div>
    </VaultGate>
  );
}
