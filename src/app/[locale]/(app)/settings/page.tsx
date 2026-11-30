import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DeleteAccount, ExportData, NotificationForm, ResendVerification, TwoFactorSetup } from "@/components/settings-forms";
import { PageHeader } from "@/components/page-header";
import { routing } from "@/i18n/routing";
import { DEFAULT_REMINDER_DAYS } from "@/lib/reminders";
import { getDb } from "@/server/db";
import { accounts, notificationPrefs } from "@/server/db/schema";
import { requireSession } from "@/server/session";

type P = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Settings" });
  return { title: t("title") };
}

/** User-scoped settings (no family data, so no vault/requireFamily). Phase 9 adds profile/security/privacy sections. */
export default async function Page({ params }: P) {
  const { locale: raw } = await params;
  const locale = hasLocale(routing.locales, raw) ? raw : routing.defaultLocale;
  setRequestLocale(locale);
  const s = await requireSession(locale);
  const t = await getTranslations("Settings");
  const [[p], [cred]] = await Promise.all([
    getDb().select().from(notificationPrefs).where(eq(notificationPrefs.userId, s.user.id)),
    getDb().select({ id: accounts.id }).from(accounts).where(and(eq(accounts.userId, s.user.id), eq(accounts.providerId, "credential"))).limit(1),
  ]);
  const initial = {
    emailEnabled: p?.emailEnabled ?? true,
    reminderDays: p?.reminderDays ?? [...DEFAULT_REMINDER_DAYS],
    locale: s.user.locale === "en" ? "en" as const : "id" as const,
  };
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("intro")} />
      <section className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="font-semibold tracking-tight">{t("verify.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {s.user.emailVerified ? t("verify.ok", { email: s.user.email }) : t("verify.pending", { email: s.user.email })}
        </p>
        {!s.user.emailVerified && <ResendVerification email={s.user.email} />}
      </section>
      <section className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="font-semibold tracking-tight">{t("security.title")}</h2>
        <p className="text-sm text-muted-foreground">{s.user.twoFactorEnabled ? t("security.enabled") : t("security.intro")}</p>
        {!s.user.twoFactorEnabled && <TwoFactorSetup hasPassword={Boolean(cred)} />}
      </section>
      <section className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="font-semibold tracking-tight">{t("notifications.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("notifications.intro")}</p>
        <NotificationForm initial={initial} />
      </section>
      <section aria-labelledby="privacy-h" className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
        <h2 id="privacy-h" className="font-semibold tracking-tight">{t("privacy.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {s.user.pdpConsentVersion
            ? t("privacy.consent", { version: s.user.pdpConsentVersion, date: s.user.pdpConsentAt ? new Date(s.user.pdpConsentAt).toLocaleDateString(locale, { dateStyle: "long", timeZone: "UTC" }) : "-" })
            : t("privacy.noConsent")}
        </p>
        <p className="flex flex-wrap gap-x-4 text-sm">
          <Link href={`/${locale}/privacy`} className="tap inline-flex items-center text-primary underline-offset-4 hover:underline">{t("privacy.policy")}</Link>
          <Link href={`/${locale}/terms`} className="tap inline-flex items-center text-primary underline-offset-4 hover:underline">{t("privacy.terms")}</Link>
        </p>
        <ExportData />
        <DeleteAccount email={s.user.email} />
      </section>
    </div>
  );
}
