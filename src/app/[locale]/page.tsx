import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { BellRing, CodeXml, Download, Fingerprint, History, KeyRound, LockKeyhole, UsersRound } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Logo } from "@/components/logo";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { VaultGate, VaultStatus } from "@/components/vault-forms";
import { getSession } from "@/server/session";
import { vaultPage } from "@/server/vault";

const SOURCE_URL = "https://github.com/ilramdhan/fam-docs";
const DOCS = ["KTP", "KK", "SIM", "STNK", "BPKB", "Paspor", "BPJS", "NPWP"];

function Tile({ icon: Icon, title, body, className = "", children }: {
  icon: LucideIcon; title: string; body: string; className?: string; children?: ReactNode;
}) {
  return (
    <li className={`bento flex flex-col gap-3 rounded-[1.75rem] bg-card p-6 sm:p-8 ${className}`}>
      <Icon aria-hidden className="size-7 text-primary" strokeWidth={1.5} />
      <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
      <p className="text-muted-foreground">{body}</p>
      {children}
    </li>
  );
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Home");
  // Signed in: no keys -> /setup-vault; keys but locked -> VaultGate sends to /unlock.
  const signedIn = Boolean(await getSession());
  const v = signedIn ? await vaultPage(locale) : null;
  if (v && !v.keys) v.toSetup();

  return (
    <div className="min-h-dvh bg-secondary/60 dark:bg-background">
      <header className="sticky top-0 z-10 border-b border-border/60 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
          <Link href={`/${locale}`} className="tap mr-auto gap-2 font-semibold tracking-tight">
            <Logo />
            FamDocs
          </Link>
          {signedIn && <VaultStatus />}
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4">
        <section className="rise flex flex-col items-center gap-6 pt-20 pb-16 text-center sm:pt-28">
          <Logo size={96} className="drop-shadow-xl" />
          <p className="text-sm font-medium text-primary">{t("eyebrow")}</p>
          <h1 className="max-w-3xl text-5xl font-semibold tracking-tight text-balance sm:text-7xl">{t("title")}</h1>
          <p className="max-w-xl text-lg text-muted-foreground text-balance sm:text-xl">{t("subtitle")}</p>
          {signedIn ? (
            <VaultGate>
              <Button asChild size="lg" className="rounded-full px-7"><Link href={`/${locale}/dashboard`}>{t("open")}</Link></Button>
            </VaultGate>
          ) : (
            <>
              <div className="flex flex-wrap justify-center gap-3">
                <Button asChild size="lg" className="rounded-full px-7"><Link href={`/${locale}/sign-in`}>{t("signIn")}</Link></Button>
                <Button asChild size="lg" variant="outline" className="rounded-full px-7"><Link href={`/${locale}/sign-up`}>{t("signUp")}</Link></Button>
              </div>
              <p className="text-sm text-muted-foreground">{t("invite")}</p>
            </>
          )}
        </section>

        <section aria-labelledby="features" className="pb-24">
          <h2 id="features" className="mb-8 text-center text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{t("featuresTitle")}</h2>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile icon={LockKeyhole} title={t("e2eTitle")} body={t("e2eBody")} className="sm:col-span-2 lg:row-span-2">
              <ul aria-label={t("docsAria")} className="mt-auto flex flex-wrap gap-2 pt-6">
                {DOCS.map((d) => <li key={d} className="rounded-full bg-secondary px-3 py-1 text-sm font-medium">{d}</li>)}
              </ul>
            </Tile>
            <Tile icon={BellRing} title={t("remindTitle")} body={t("remindBody")} className="sm:col-span-2">
              <div aria-hidden className="mt-2 flex gap-2">
                {[90, 30, 7, 1].map((d) => <span key={d} className="flex-1 rounded-2xl bg-primary/10 py-2 text-center text-sm font-semibold text-primary">{d}d</span>)}
              </div>
            </Tile>
            <Tile icon={UsersRound} title={t("familyTitle")} body={t("familyBody")} />
            <Tile icon={KeyRound} title={t("keyTitle")} body={t("keyBody")} />
            <Tile icon={Fingerprint} title={t("authTitle")} body={t("authBody")} />
            <Tile icon={History} title={t("auditTitle")} body={t("auditBody")} />
            <Tile icon={Download} title={t("pdpTitle")} body={t("pdpBody")} />
            <Tile icon={CodeXml} title={t("osTitle")} body={t("osBody")} />
          </ul>
        </section>
      </main>

      <footer className="border-t border-border/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-2 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:gap-6">
          <span className="sm:mr-auto">© 2026 FamDocs · {t("footer")}</span>
          <Link href={`/${locale}/privacy`} className="tap hover:text-foreground">{t("privacy")}</Link>
          <Link href={`/${locale}/terms`} className="tap hover:text-foreground">{t("terms")}</Link>
          <a href={SOURCE_URL} rel="noopener noreferrer" className="tap hover:text-foreground">{t("source")}</a>
        </div>
      </footer>
    </div>
  );
}
