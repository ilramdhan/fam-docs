import { setRequestLocale } from "next-intl/server";
import { useTranslations } from "next-intl";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return <Home />;
}

function Home() {
  const t = useTranslations("Home");
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4">
      <header className="flex items-center justify-end gap-2 py-4">
        <LocaleSwitcher />
        <ThemeToggle />
      </header>
      <section className="flex flex-1 flex-col items-center justify-center gap-6 pb-24 text-center">
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{t("title")}</h1>
        <p className="max-w-md text-lg text-muted-foreground text-balance">{t("subtitle")}</p>
        <Button size="lg" disabled>
          {t("cta")}
        </Button>
      </section>
    </main>
  );
}
