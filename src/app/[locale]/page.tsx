import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { VaultGate, VaultStatus } from "@/components/vault-forms";
import { getSession } from "@/server/session";
import { vaultPage } from "@/server/vault";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Home");
  // Signed in: no keys -> /setup-vault; keys but locked -> VaultGate sends to /unlock.
  // ponytail: home doubles as the post-sign-in landing until the (app) dashboard exists (Phase 8).
  const signedIn = Boolean(await getSession());
  const v = signedIn ? await vaultPage(locale) : null;
  if (v && !v.keys) v.toSetup();

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4">
      <header className="flex items-center justify-end gap-2 py-4">
        {signedIn && <VaultStatus />}
        <LocaleSwitcher />
        <ThemeToggle />
      </header>
      <section className="flex flex-1 flex-col items-center justify-center gap-6 pb-24 text-center">
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{t("title")}</h1>
        <p className="max-w-md text-lg text-muted-foreground text-balance">{t("subtitle")}</p>
        {signedIn ? (
          <VaultGate>
            <p role="status" aria-live="polite">{(await getTranslations("Vault"))("home.unlocked")}</p>
            <Button asChild><Link href={`/${locale}/dashboard`}>{(await getTranslations("Family"))("list.open")}</Link></Button>
          </VaultGate>
        ) : (
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild size="lg"><Link href={`/${locale}/sign-up`}>{t("signUp")}</Link></Button>
            <Button asChild size="lg" variant="outline"><Link href={`/${locale}/sign-in`}>{t("signIn")}</Link></Button>
          </div>
        )}
      </section>
      <footer className="flex justify-center gap-4 pb-6 text-sm text-muted-foreground">
        <Link href={`/${locale}/privacy`} className="tap inline-flex items-center underline">{t("privacy")}</Link>
        <Link href={`/${locale}/terms`} className="tap inline-flex items-center underline">{t("terms")}</Link>
      </footer>
    </main>
  );
}
