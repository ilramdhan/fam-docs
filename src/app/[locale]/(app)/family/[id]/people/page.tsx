import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PeopleTable } from "@/components/people/people-manager";
import { UpcomingDates } from "@/components/people/upcoming-dates";
import { VaultGate } from "@/components/vault-forms";
import { can } from "@/lib/rbac";
import { familyPage, personRemindersOf, personsOf } from "@/server/documents";

type P = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Docs" });
  return { title: t("people.title") };
}

export default async function Page({ params }: P) {
  const { locale, id } = await params;
  const g = await familyPage(locale, id, "doc.read");
  setRequestLocale(g.locale);
  const [rows, stored] = await Promise.all([personsOf(id), personRemindersOf(id)]);
  return (
    <VaultGate>
      <div className="flex flex-col gap-6">
        <PeopleTable familyId={id} grant={g.grant} rows={rows} role={g.role} />
        <UpcomingDates familyId={id} grant={g.grant} rows={rows} stored={stored} manage={can(g.role, "person.manage")} />
      </div>
    </VaultGate>
  );
}
