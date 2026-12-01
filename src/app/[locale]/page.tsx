import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, BellRing, CodeXml, Crown, Download, Eye, Fingerprint, FolderOpen, Hourglass, History, KeyRound, LockKeyhole, Pencil, Plus, ShieldCheck, UsersRound } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LandingMotion } from "@/components/landing/landing-motion";
import { Marquee } from "@/components/landing/marquee";
import { Logo } from "@/components/logo";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { VaultStatus } from "@/components/vault-forms";
import { getEnv } from "@/env";
import { DEMO } from "@/lib/demo";
import { getSession } from "@/server/session";
import { KDF_ITERATIONS } from "@/lib/crypto/kdf";
import { CATEGORIES } from "@/lib/docs";

const SOURCE_URL = "https://github.com/ilramdhan/fam-docs";
// [name, simple-icons file in public/stack (CC0) or null for text only]
const STACK: [string, string | null][] = [
  ["Next.js", "nextdotjs"], ["React", "react"], ["TypeScript", "typescript"], ["Tailwind CSS", "tailwindcss"],
  ["PostgreSQL (Neon)", "postgresql"], ["Drizzle ORM", "drizzle"], ["Better Auth", "betterauth"], ["Cloudflare R2", "cloudflare"],
  ["Cloudflare Turnstile", "cloudflare"], ["Resend", "resend"], ["Web Crypto API", null], ["Vercel", "vercel"],
];
const STORIES = [["s1", Crown], ["s2", Pencil], ["s3", Eye], ["s4", ShieldCheck]] as const;
const FAQ = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const DOCS = ["KTP", "KK", "SIM", "STNK", "BPKB", "Paspor", "BPJS", "NPWP"];

function Tile({ icon: Icon, title, body, className = "", children }: {
  icon: LucideIcon; title: string; body: string; className?: string; children?: ReactNode;
}) {
  return (
    <li data-tile className={`bento flex flex-col gap-3 rounded-[1.75rem] bg-card p-6 sm:p-8 ${className}`}>
      <Icon aria-hidden className="size-7 text-primary" strokeWidth={1.5} />
      <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
      <p className="text-foreground/75">{body}</p>
      {children}
    </li>
  );
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Home");
  // Landing stays viewable when signed in; /dashboard does the vault setup/unlock redirects.
  const signedIn = Boolean(await getSession());
  const demoUrl = DEMO ? undefined : getEnv().DEMO_URL;

  const stackItems = STACK.map(([name, icon]) => (
    <span key={name} className="flex h-12 items-center gap-2.5 rounded-full bg-card px-5 text-sm font-medium whitespace-nowrap dark:ring-1 dark:ring-border">
      {icon && <span aria-hidden className="stack-icon" style={{ "--src": `url(/stack/${icon}.svg)` } as React.CSSProperties} />}
      {name}
    </span>
  ));
  const storyItems = STORIES.map(([k, Icon]) => (
    <figure key={k} className="flex w-72 flex-col gap-3 sm:w-80 rounded-[1.75rem] bg-card p-6 whitespace-normal dark:ring-1 dark:ring-border">
      <Icon aria-hidden className="size-6 text-primary" strokeWidth={1.5} />
      <blockquote className="text-foreground/80">{t(`${k}Body`)}</blockquote>
      <figcaption className="mt-auto text-sm font-semibold">{t(`${k}Role`)}</figcaption>
    </figure>
  ));
  const facts = [[256, t("factAesNote"), ShieldCheck], [KDF_ITERATIONS, t("factIterNote"), Hourglass], [CATEGORIES.length, t("factCatNote"), FolderOpen]] as const;
  const h2 = "text-3xl font-semibold tracking-tight text-balance sm:text-5xl";
  const sec = "wrap py-12";

  return (
    <div className="min-h-dvh bg-secondary/60 dark:bg-background">
      <header className="sticky top-0 z-10 border-b border-border/60 bg-background/70 backdrop-blur-xl">
        <div className="wrap flex h-14 items-center gap-2">
          <Link href={`/${locale}`} className="tap mr-auto gap-2 font-semibold tracking-tight">
            <Logo />
            FamDocs
          </Link>
          {signedIn && <VaultStatus />}
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <LandingMotion locale={locale} />
      <main id="main">
        <section className="wrap flex min-h-[calc(100svh-3.5rem)] flex-col gap-8 pt-12 pb-6 text-center sm:pt-16">
          <div className="flex flex-col items-center gap-5">
            <p data-hero-fade className="text-sm font-medium text-primary">{t("eyebrow")}</p>
            <h1 data-hero-title className="max-w-3xl text-5xl font-semibold tracking-tight text-balance sm:text-7xl">{t("title")}</h1>
            <p data-hero-fade className="max-w-xl text-lg text-muted-foreground text-balance sm:text-xl">{t("subtitle")}</p>
            {signedIn ? (
              <div data-hero-fade>
                <Button asChild size="lg" className="press nudge rounded-full px-7"><Link href={`/${locale}/dashboard`}>{t("open")}<ArrowRight aria-hidden /></Link></Button>
              </div>
            ) : (
              <>
                <div data-hero-fade className="flex flex-wrap justify-center gap-3">
                  <Button asChild size="lg" className="press nudge rounded-full px-7"><Link href={`/${locale}/sign-in`}>{t("signIn")}<ArrowRight aria-hidden /></Link></Button>
                  {!DEMO && <Button asChild size="lg" variant="outline" className="press rounded-full px-7"><Link href={`/${locale}/sign-up`}>{t("signUp")}</Link></Button>}
                  {demoUrl && <Button asChild size="lg" variant="outline" className="press rounded-full px-7"><a href={demoUrl}>{t("tryDemo")}</a></Button>}
                </div>
                {!DEMO && <p data-hero-fade className="text-sm text-muted-foreground">{t("invite")}</p>}
              </>
            )}
          </div>
          <div data-hero-photo className="relative min-h-[34svh] flex-1 overflow-hidden rounded-[1.75rem]">
            <div data-parallax className="absolute inset-x-0 -top-[10%] h-[120%]">
              <Image src="/images/family-home.webp" alt={t("heroImgAlt")} fill preload sizes="(min-width: 1152px) 1120px, 100vw" className="object-cover" />
            </div>
          </div>
        </section>

        <section aria-labelledby="stack" className={sec}>
          <h2 id="stack" data-split className={`mb-8 ${h2}`}>{t("stackTitle")}</h2>
          <Marquee items={stackItems} label={t("stackAria")} pauseLabel={t("motionPause")} />
        </section>

        <section aria-labelledby="features" className={sec}>
          <h2 id="features" data-split className={`mb-8 ${h2}`}>{t("featuresTitle")}</h2>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile icon={LockKeyhole} title={t("e2eTitle")} body={t("e2eBody")} className="sm:col-span-2 lg:row-span-2">
              <div aria-hidden className="mt-auto flex flex-col gap-2 pt-6 font-mono text-xs">
                {DOCS.slice(0, 4).map((d, i) => (
                  <div key={d} className="flex items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-3">
                    <span className="font-sans text-sm font-medium">{d}</span>
                    <span className="truncate text-muted-foreground">{["01 9f3a c2e1 77b0", "01 4d8e 0a96 f1c3", "01 b2c7 5e40 d9a8", "01 e61f 83b5 2c0d"][i]}</span>
                  </div>
                ))}
              </div>
              <ul aria-label={t("docsAria")} className="flex flex-wrap gap-2 pt-4">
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

        <section aria-labelledby="family" className={`${sec} grid gap-8 md:grid-cols-2 md:gap-14`}>
          <div className="zoom-host relative aspect-[4/3] overflow-hidden rounded-[1.75rem]">
            <div data-parallax className="absolute inset-x-0 -top-[10%] h-[120%]">
              <Image src="/images/folders.webp" alt={t("splitAlt")} fill sizes="(min-width: 1152px) 560px, (min-width: 768px) 50vw, 100vw" className="zoom object-cover" />
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <h2 id="family" data-split className={h2}>{t("splitTitle")}</h2>
            <p className="text-lg text-muted-foreground">{t("splitBody")}</p>
          </div>
        </section>

        <section aria-labelledby="zk" className={`${sec} flex flex-col gap-8`}>
          <h2 id="zk" className="sr-only">{t("statementEyebrow")}</h2>
          <p data-fill aria-hidden className="max-w-4xl text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-6xl">{t("statement")}</p>
          <p className="sr-only">{t("statement")}</p>
          <div aria-hidden className="flex flex-col items-start gap-3 font-mono text-sm sm:flex-row sm:items-center">
            <span className="rounded-2xl bg-card px-4 py-3 font-sans font-medium dark:ring-1 dark:ring-border">KK.pdf</span>
            <ArrowRight className="size-5 rotate-90 text-primary sm:rotate-0" />
            <span className="rounded-2xl bg-card px-4 py-3 text-muted-foreground dark:ring-1 dark:ring-border">01 7c4e a91b 30f2 e5d8 …</span>
          </div>
        </section>

        <section aria-labelledby="facts" className={sec}>
          <h2 id="facts" data-split className={`mb-8 ${h2}`}>{t("factsTitle")}</h2>
          <dl className="grid gap-4 sm:grid-cols-3">
            {facts.map(([n, note, Icon]) => (
              <div key={note} data-tile className="flex flex-col gap-2 rounded-[1.75rem] bg-card p-6 sm:p-8 dark:ring-1 dark:ring-border">
                <Icon aria-hidden className="size-7 text-primary" strokeWidth={1.5} />
                <dt className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl" data-count={n}>{n.toLocaleString(locale)}</dt>
                <dd className="text-foreground/75">{note}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="stories" className={`${sec} flex flex-col gap-8`}>
          <div>
            <h2 id="stories" data-split className={h2}>{t("storiesTitle")}</h2>
            <p className="mt-3 text-sm text-muted-foreground">{t("storiesNote")}</p>
          </div>
          <Marquee items={storyItems} reverse repeat={2} seconds={80} label={t("storiesAria")} pauseLabel={t("motionPause")} />
        </section>

        <section aria-labelledby="faq" className={`${sec} grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-14`}>
          <h2 id="faq" data-split className={h2}>{t("faqTitle")}</h2>
          <div aria-label={t("faqAria")} className="divide-y divide-border rounded-[1.75rem] bg-card px-6 sm:px-8 dark:ring-1 dark:ring-border">
            {FAQ.map((i) => (
              <details key={i} name="faq" className="group py-1">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-medium [&::-webkit-details-marker]:hidden">
                  {t(`faq${i}Q`)}
                  <Plus aria-hidden className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-45" />
                </summary>
                <p className="pb-5 text-foreground/75">{t(`faq${i}A`)}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="cta" className={sec}>
          <div className="flex flex-col items-start gap-6 rounded-[1.75rem] bg-[#1b2a4e] p-8 text-white sm:p-14">
            <Logo size={56} />
            <h2 id="cta" className="max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl">{t("ctaTitle")}</h2>
            <p className="max-w-xl text-lg text-white/75">{t("ctaBody")}</p>
            {signedIn ? (
              <Button asChild size="lg" className="press nudge rounded-full bg-[#f2a541] px-7 text-[#1b2a4e] hover:bg-[#f2a541]/90"><Link href={`/${locale}/dashboard`}>{t("open")}<ArrowRight aria-hidden /></Link></Button>
            ) : (
              <>
                <div className="flex flex-wrap gap-3">
                  <Button asChild size="lg" className="press nudge rounded-full bg-[#f2a541] px-7 text-[#1b2a4e] hover:bg-[#f2a541]/90"><Link href={`/${locale}/sign-in`}>{t("signIn")}<ArrowRight aria-hidden /></Link></Button>
                  {!DEMO && <Button asChild size="lg" variant="outline" className="press rounded-full border-white/30 bg-transparent px-7 text-white hover:bg-white/10 hover:text-white dark:border-white/30 dark:bg-transparent"><Link href={`/${locale}/sign-up`}>{t("signUp")}</Link></Button>}
                  {demoUrl && <Button asChild size="lg" variant="outline" className="press rounded-full border-white/30 bg-transparent px-7 text-white hover:bg-white/10 hover:text-white dark:border-white/30 dark:bg-transparent"><a href={demoUrl}>{t("tryDemo")}</a></Button>}
                </div>
                {!DEMO && <p className="text-sm text-white/60">{t("invite")}</p>}
              </>
            )}
          </div>
        </section>
      </main>

      <footer className="overflow-hidden border-t border-border/60">
        <div className="wrap flex flex-col items-start gap-2 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:gap-6">
          <span className="sm:mr-auto">© 2026 FamDocs · {t("footer")}</span>
          <Link href={`/${locale}/privacy`} className="tap hover:text-foreground">{t("privacy")}</Link>
          <Link href={`/${locale}/terms`} className="tap hover:text-foreground">{t("terms")}</Link>
          <a href={SOURCE_URL} rel="noopener noreferrer" className="tap hover:text-foreground">{t("source")}</a>
        </div>
        <div aria-hidden className="wrap select-none overflow-hidden pt-8">
          <div data-rise className="pb-[0.12em] text-[22vw] leading-[0.9] font-semibold tracking-tighter text-foreground/10 sm:text-[17rem]">FamDocs</div>
        </div>
      </footer>
    </div>
  );
}
