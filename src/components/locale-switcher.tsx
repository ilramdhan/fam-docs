"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { routing } from "@/i18n/routing";

// Swaps the leading /[locale] segment; keeps the rest of the path.
export function LocaleSwitcher() {
  const t = useTranslations("Locale");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const next = routing.locales.find((l) => l !== locale) ?? locale;
  return (
    <Button
      variant="ghost"
      size="sm"
      className="min-w-11"
      aria-label={`${t("label")}: ${next.toUpperCase()}`}
      onClick={() => router.push(pathname.replace(new RegExp(`^/${locale}(?=/|$)`), `/${next}`))}
    >
      {next.toUpperCase()}
    </Button>
  );
}
