import { FlaskConical } from "lucide-react";
import { getTranslations } from "next-intl/server";

/** Shown on every page of a DEMO_MODE instance. In flow (not fixed), so it never covers app chrome. */
export async function DemoBanner({ mainUrl }: { mainUrl?: string }) {
  const t = await getTranslations("Demo");
  return (
    <div role="note" className="flex items-start justify-center gap-2 bg-amber-100 px-4 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
      <FlaskConical aria-hidden className="mt-0.5 size-4 shrink-0" />
      <p><strong className="font-semibold">{t("label")}:</strong> {t("body")}{mainUrl && <> <a href={mainUrl} className="font-semibold underline underline-offset-4">{t("toMain")}</a></>}</p>
    </div>
  );
}
