import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { VaultGate } from "@/components/vault-forms";
import { Button } from "@/components/ui/button";
import { myFamilies } from "@/server/family";
import { requireSession } from "@/server/session";
import { vaultPage } from "@/server/vault";

type P = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Nav" });
  return { title: `${t("dashboard")} · FamDocs` };
}

/** Landing after sign-in: 0 families -> create, 1 -> its dashboard, several -> picker. */
export default async function Page({ params }: P) {
  const v = await vaultPage((await params).locale);
  setRequestLocale(v.locale);
  if (!v.keys) return v.toSetup();
  const s = await requireSession(v.locale);
  const [t, tf, items] = await Promise.all([getTranslations("Nav"), getTranslations("Family"), myFamilies(s.user.id)]);
  if (items.length === 1) redirect(`/${v.locale}/family/${items[0]!.id}/dashboard`);
  return (
    <VaultGate>
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{items.length ? t("pick") : t("dashboard")}</h1>
      {items.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border p-6">
          <p className="text-muted-foreground">{t("none")}</p>
          <Button asChild><Link href={`/${v.locale}/family`}>{t("create")}</Link></Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((x) => (
            <li key={x.id}>
              <Link href={`/${v.locale}/family/${x.id}/dashboard`}
                className="flex min-h-14 items-center justify-between gap-3 rounded-xl border p-4 transition-colors duration-150 hover:bg-accent">
                <span className="font-medium">{x.name}</span>
                <span className="text-sm text-muted-foreground">{tf(`roles.${x.role}`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
    </VaultGate>
  );
}
