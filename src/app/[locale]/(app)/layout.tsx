import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppNav } from "@/components/app-nav";
import { Logo } from "@/components/logo";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { SignOut } from "@/components/sign-out";
import { ThemeToggle } from "@/components/theme-toggle";
import { VaultStatus } from "@/components/vault-forms";
import { PDP_CONSENT_VERSION } from "@/lib/signup";
import { getSession } from "@/server/session";

export default async function AppLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params; // validated by the [locale] layout (notFound otherwise)
  // SPEC §9: policy version bumped since sign-up → re-consent first. Signed-out users are left to the pages' own requireSession.
  const s = await getSession();
  if (s && s.user.pdpConsentVersion !== PDP_CONSENT_VERSION) redirect(`/${locale}/consent`);
  const [t, tl] = await Promise.all([getTranslations({ locale, namespace: "Nav" }), getTranslations({ locale, namespace: "Legal" })]);
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-lg bg-background p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">{t("skip")}</a>
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-2 border-b bg-card/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
        <Link href={`/${locale}/dashboard`} className="tap -ml-2 gap-2.5 rounded-lg px-2 text-lg font-semibold tracking-tight transition-colors duration-150 hover:bg-accent"><Logo />FamDocs</Link>
        <div className="flex items-center gap-1"><VaultStatus /><LocaleSwitcher /><ThemeToggle /><SignOut className="min-w-11 md:hidden" /></div>
      </header>
      <div className="mx-auto flex w-full max-w-6xl flex-1">
        <AppNav variant="side" />
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 scroll-mt-16 px-4 pt-6 pb-10 outline-none sm:px-6 md:pt-10 md:pb-16 xl:px-10">
          <div className="mx-auto w-full max-w-3xl">{children}</div>
        </main>
      </div>
      <footer className="border-t bg-card/50 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-1 px-4 py-4 text-sm text-muted-foreground sm:flex-row sm:px-6 xl:px-10">
          <span>© {new Date().getFullYear()} FamDocs</span>
          <nav aria-label={t("legal")} className="flex gap-4">
            <Link href={`/${locale}/privacy`} className="tap hover:text-foreground">{tl("privacy")}</Link>
            <Link href={`/${locale}/terms`} className="tap hover:text-foreground">{tl("terms")}</Link>
          </nav>
        </div>
      </footer>
      <AppNav variant="bar" />
    </div>
  );
}
