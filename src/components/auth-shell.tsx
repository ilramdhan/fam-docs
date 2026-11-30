import Link from "next/link";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

/** Shared chrome for (auth) and (vault): clickable brand, locale + theme, centred column, legal links. Brand panel on lg. */
export async function AuthShell({ locale, children }: { locale: string; children: ReactNode }) {
  const t = await getTranslations({ locale, namespace: "Auth" });
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="hidden flex-col justify-between bg-[#1b2a4e] p-10 text-white lg:flex print:hidden">
        <Link href={`/${locale}`} aria-label={t("shell.home")}
          className="tap -ml-2 gap-3 self-start rounded-xl px-2 text-lg font-semibold tracking-tight transition-colors duration-150 hover:bg-white/10">
          <Logo size={36} />FamDocs
        </Link>
        <p className="max-w-sm text-3xl leading-tight font-semibold tracking-tight text-balance">{t("shell.tagline")}</p>
        <span aria-hidden className="h-1 w-12 rounded-full bg-[#f2a541]" />
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="flex h-16 items-center justify-between lg:justify-end gap-2 px-4 sm:px-6 print:hidden">
          <Link href={`/${locale}`} aria-label={t("shell.home")}
            className="tap -ml-2 gap-2 rounded-xl px-2 font-semibold tracking-tight transition-colors duration-150 hover:bg-accent lg:hidden">
            <Logo />FamDocs
          </Link>
          <div className="flex items-center gap-1"><LocaleSwitcher /><ThemeToggle /></div>
        </header>
        <main id="main" className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6">
          <div className="flex w-full max-w-md flex-col gap-6">{children}</div>
        </main>
        <footer className="flex justify-center gap-4 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-sm text-muted-foreground print:hidden">
          <Link className="tap px-1 underline-offset-4 hover:text-foreground hover:underline" href={`/${locale}/privacy`}>{t("shell.privacy")}</Link>
          <Link className="tap px-1 underline-offset-4 hover:text-foreground hover:underline" href={`/${locale}/terms`}>{t("shell.terms")}</Link>
        </footer>
      </div>
    </div>
  );
}
