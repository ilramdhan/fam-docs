import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DeleteAccount, ExportData, NotificationForm, ResendVerification, TwoFactorSetup } from "@/components/settings-forms";
import { routing } from "@/i18n/routing";
import { DEFAULT_REMINDER_DAYS } from "@/lib/reminders";
import { getDb } from "@/server/db";
import { notificationPrefs } from "@/server/db/schema";
import { requireSession } from "@/server/session";

type P = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Settings" });
  return { title: `${t("title")} · FamDocs` };
}

/** User-scoped settings (no family data, so no vault/requireFamily). Phase 9 adds profile/security/privacy sections. */
export default async function Page({ params }: P) {
  const { locale: raw } = await params;
  const locale = hasLocale(routing.locales, raw) ? raw : routing.defaultLocale;
  setRequestLocale(locale);
  const s = await requireSession(locale);
  const t = await getTranslations("Settings");
  const [p] = await getDb().select().from(notificationPrefs).where(eq(notificationPrefs.userId, s.user.id));
  const initial = {
    emailEnabled: p?.emailEnabled ?? true,
    reminderDays: p?.reminderDays ?? [...DEFAULT_REMINDER_DAYS],
    locale: s.user.locale === "en" ? "en" as const : "id" as const,
  };
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("intro")}</p>
      </header>
      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="font-medium">{t("verify.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {s.user.emailVerified ? t("verify.ok", { email: s.user.email }) : t("verify.pending", { email: s.user.email })}
        </p>
        {!s.user.emailVerified && <ResendVerification email={s.user.email} />}
      </section>
      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="font-medium">{t("security.title")}</h2>
        <p className="text-sm text-muted-foreground">{s.user.twoFactorEnabled ? t("security.enabled") : t("security.intro")}</p>
        {!s.user.twoFactorEnabled && <TwoFactorSetup />}
      </section>
      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="font-medium">{t("notifications.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("notifications.intro")}</p>
        <NotificationForm initial={initial} />
      </section>
      <section aria-labelledby="privacy-h" className="flex flex-col gap-4 rounded-xl border p-4">
        <h2 id="privacy-h" className="font-medium">{t("privacy.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {s.user.pdpConsentVersion
            ? t("privacy.consent", { version: s.user.pdpConsentVersion, date: s.user.pdpConsentAt ? new Date(s.user.pdpConsentAt).toLocaleDateString(locale, { dateStyle: "long", timeZone: "UTC" }) : "-" })
            : t("privacy.noConsent")}
        </p>
        <p className="flex flex-wrap gap-x-4 text-sm">
          <Link href={`/${locale}/privacy`} className="tap inline-flex items-center underline">{t("privacy.policy")}</Link>
          <Link href={`/${locale}/terms`} className="tap inline-flex items-center underline">{t("privacy.terms")}</Link>
        </p>
        <ExportData />
        <DeleteAccount email={s.user.email} />
      </section>
    </div>
  );
}
