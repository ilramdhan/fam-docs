import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { DemoBanner } from "@/components/demo-banner";
import { SwRegister } from "@/components/sw-register";
import { Toaster } from "@/components/ui/sonner";
import { routing } from "@/i18n/routing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale, namespace: "Home" });
  const site = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
  const description = t("subtitle");
  return {
    metadataBase: new URL(site),
    title: { default: "FamDocs", template: "%s · FamDocs" },
    description,
    applicationName: "FamDocs",
    icons: { icon: [{ url: "/logo.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
    alternates: { canonical: `/${locale}`, languages: { id: "/id", en: "/en" } },
    openGraph: { type: "website", siteName: "FamDocs", title: `FamDocs · ${t("eyebrow")}`, description, locale: locale === "id" ? "id_ID" : "en_US" },
    twitter: { card: "summary_large_image", title: `FamDocs · ${t("eyebrow")}`, description },
    // Demo instance: keep it out of search so it never competes with the real site.
    ...(process.env.DEMO_MODE === "true" && { robots: { index: false, follow: false } }),
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Reading headers() makes rendering dynamic so the per-request CSP nonce applies.
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <NextIntlClientProvider>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem nonce={nonce}>
            {process.env.DEMO_MODE === "true" && <DemoBanner mainUrl={process.env.MAIN_URL || undefined} />}
            {children}
            <Toaster />
            <SwRegister />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
