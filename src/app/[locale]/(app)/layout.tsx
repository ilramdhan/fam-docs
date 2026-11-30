import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppNav } from "@/components/app-nav";
import { Logo } from "@/components/logo";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { VaultStatus } from "@/components/vault-forms";
import { PDP_CONSENT_VERSION } from "@/lib/signup";
import { getSession } from "@/server/session";

export default async function AppLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params; // validated by the [locale] layout (notFound otherwise)
  // SPEC §9: policy version bumped since sign-up → re-consent first. Signed-out users are left to the pages' own requireSession.
  const s = await getSession();
  if (s && s.user.pdpConsentVersion !== PDP_CONSENT_VERSION) redirect(`/${locale}/consent`);
  const t = await getTranslations({ locale, namespace: "Nav" });
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 rounded-xl bg-background p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">{t("skip")}</a>
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-2 border-b bg-background/80 px-4 backdrop-blur-xl">
        <Link href={`/${locale}/dashboard`} className="tap gap-2 font-semibold tracking-tight"><Logo />FamDocs</Link>
        <div className="flex items-center gap-1"><VaultStatus /><LocaleSwitcher /><ThemeToggle /></div>
      </header>
      <div className="mx-auto flex w-full max-w-6xl flex-1">
        <AppNav variant="side" />
        <main id="main" className="min-w-0 flex-1 px-4 py-6 pb-28 md:pb-12 xl:px-8">
          <div className="mx-auto w-full max-w-3xl">{children}</div>
        </main>
      </div>
      <AppNav variant="bar" />
    </div>
  );
}
