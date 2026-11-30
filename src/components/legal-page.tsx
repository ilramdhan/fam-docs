import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LegalMarkdown } from "@/components/legal-md";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { routing } from "@/i18n/routing";
import { PDP_CONSENT_VERSION } from "@/lib/signup";

type Doc = "PRIVACY" | "TERMS";
type P = { params: Promise<{ locale: string }> };
const loc = (raw: string) => (hasLocale(routing.locales, raw) ? raw : routing.defaultLocale);
const CONTACT = "me@ilramdhan.dev";
const slug = (h: string) => h.toLowerCase().replace(/[*`]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const legalMetadata = (doc: Doc) => async ({ params }: P): Promise<Metadata> => {
  const t = await getTranslations({ locale: loc((await params).locale), namespace: "Legal" });
  return { title: t(doc === "PRIVACY" ? "privacy" : "terms") };
};

/** Static legal page: docs/legal/<DOC>[.id].md rendered server-side (id = governing text). */
export const legalPage = (doc: Doc) => async function Page({ params }: P) {
  const locale = loc((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("Legal");
  const raw = await readFile(join(process.cwd(), "docs", "legal", `${doc}${locale === "id" ? ".id" : ""}.md`), "utf8");
  // The markdown preamble (H1, language note, effective line) is for GitHub readers; the page header shows it instead.
  const source = raw.slice(Math.max(0, raw.indexOf("\n## ")));
  const toc = [...source.matchAll(/^## (.+)$/gm)].map((m) => m[1] ?? "");
  const title = t(doc === "PRIVACY" ? "privacy" : "terms");
  const other = doc === "PRIVACY" ? "terms" : "privacy";
  const otherLocale = locale === "id" ? "en" : "id";
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(PDP_CONSENT_VERSION));

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-border/60 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
          <Link href={`/${locale}`} className="tap mr-auto gap-2 font-semibold tracking-tight"><Logo />FamDocs</Link>
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4">
        <div className="border-b border-border/60 pt-16 pb-10 sm:pt-24">
          <p className="text-sm font-medium text-muted-foreground">{t("eyebrow")}</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-6xl">{title}</h1>
          <p className="mt-4 text-muted-foreground">{t("effective", { date, version: PDP_CONSENT_VERSION })}</p>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            {t("governing")}{" "}
            <Link href={`/${otherLocale}/${doc.toLowerCase()}`} hrefLang={otherLocale} className="underline underline-offset-4 hover:text-foreground">{t("readIn")}</Link>
          </p>
        </div>

        <div className="grid gap-10 py-12 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-16">
          <nav aria-label={t("contents")} className="min-w-0 lg:sticky lg:top-20 lg:self-start">
            <p className="mb-3 text-sm font-medium">{t("contents")}</p>
            <ol className="flex flex-col gap-1 border-l border-border text-sm text-muted-foreground">
              {toc.map((h) => (
                <li key={h}><a href={`#${slug(h)}`} className="-ml-px block border-l border-transparent py-1 pl-4 hover:border-foreground hover:text-foreground">{h.replace(/\*\*/g, "")}</a></li>
              ))}
            </ol>
          </nav>
          <article className="min-w-0 max-w-[68ch] text-[1.0625rem] [overflow-wrap:anywhere]">
            <LegalMarkdown source={source} locale={locale} slug={slug} />
            <p className="mt-12 border-t border-border/60 pt-6 text-muted-foreground">
              {t("contact")} <a href={`mailto:${CONTACT}`} className="text-foreground underline underline-offset-4">{CONTACT}</a>
            </p>
          </article>
        </div>
      </div>

      <footer className="border-t border-border/60">
        <nav aria-label={t("nav")} className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 py-6 text-sm text-muted-foreground">
          <span className="mr-auto">© 2026 FamDocs</span>
          <Link href={`/${locale}`} className="tap hover:text-foreground">{t("home")}</Link>
          <Link href={`/${locale}/${other}`} className="tap hover:text-foreground">{t(other)}</Link>
        </nav>
      </footer>
    </div>
  );
};
