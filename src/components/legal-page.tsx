import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LegalMarkdown } from "@/components/legal-md";
import { routing } from "@/i18n/routing";
import { PDP_CONSENT_VERSION } from "@/lib/signup";

type Doc = "PRIVACY" | "TERMS";
type P = { params: Promise<{ locale: string }> };
const loc = (raw: string) => (hasLocale(routing.locales, raw) ? raw : routing.defaultLocale);

export const legalMetadata = (doc: Doc) => async ({ params }: P): Promise<Metadata> => {
  const t = await getTranslations({ locale: loc((await params).locale), namespace: "Legal" });
  return { title: `${t(doc === "PRIVACY" ? "privacy" : "terms")} · FamDocs` };
};

/** Static legal page: docs/legal/<DOC>[.id].md rendered server-side (id = governing text). */
export const legalPage = (doc: Doc) => async function Page({ params }: P) {
  const locale = loc((await params).locale);
  setRequestLocale(locale);
  const t = await getTranslations("Legal");
  const source = await readFile(join(process.cwd(), "docs", "legal", `${doc}${locale === "id" ? ".id" : ""}.md`), "utf8");
  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-4 py-10">
      <nav aria-label={t("nav")} className="mb-6 flex flex-wrap gap-x-4 text-sm">
        <Link href={`/${locale}`} className="tap inline-flex min-w-11 items-center justify-center underline">{t("home")}</Link>
        <Link href={`/${locale}/${doc === "PRIVACY" ? "terms" : "privacy"}`} className="tap inline-flex items-center underline">
          {t(doc === "PRIVACY" ? "terms" : "privacy")}
        </Link>
      </nav>
      <article>
        <h1 className="text-3xl font-semibold tracking-tight">{t(doc === "PRIVACY" ? "privacy" : "terms")}</h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">{t("version", { version: PDP_CONSENT_VERSION })}</p>
        <LegalMarkdown source={source} locale={locale} />
      </article>
    </main>
  );
};
