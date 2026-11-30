import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DeleteAccount, ExportData, NotificationForm, ResendVerification, TwoFactorSetup } from "@/components/settings-forms";
import { PageHeader, Panel } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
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
      <Panel id="account" title={t("verify.title")} description={s.user.email}>
        <div className="flex flex-col gap-3">
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant={s.user.emailVerified ? "success" : "warning"}>{s.user.emailVerified ? t("verify.badgeOk") : t("verify.badgePending")}</Badge>
            {s.user.emailVerified ? t("verify.ok", { email: s.user.email }) : t("verify.pending", { email: s.user.email })}
          </p>
          {!s.user.emailVerified && <ResendVerification email={s.user.email} />}
        </div>
      </Panel>
      <Panel id="security" title={t("security.title")} description={s.user.twoFactorEnabled ? undefined : t("security.intro")}>
        {s.user.twoFactorEnabled ? <p className="flex items-center gap-2 text-sm"><Badge variant="success">{t("verify.badgeOk")}</Badge>{t("security.enabled")}</p> : <TwoFactorSetup hasPassword={Boolean(cred)} />}
      </Panel>
      <Panel id="notif" title={t("notifications.title")} description={t("notifications.intro")}>
        <NotificationForm initial={initial} />
      </Panel>
      <Panel id="privacy" title={t("privacy.title")} description={s.user.pdpConsentVersion
        ? t("privacy.consent", { version: s.user.pdpConsentVersion, date: s.user.pdpConsentAt ? new Date(s.user.pdpConsentAt).toLocaleDateString(locale, { dateStyle: "long", timeZone: "UTC" }) : "-" })
        : t("privacy.noConsent")}>
        <p className="flex flex-wrap gap-x-4 text-sm">
          <Link href={`/${locale}/privacy`} className="tap text-primary underline underline-offset-4">{t("privacy.policy")}</Link>
          <Link href={`/${locale}/terms`} className="tap text-primary underline underline-offset-4">{t("privacy.terms")}</Link>
        </p>
        <h3 className="-mb-2 text-base font-semibold">{t("privacy.export.title")}</h3>
        <ExportData />
      </Panel>
      <Panel id="danger" tone="danger" title={t("privacy.delete.title")}>
        <DeleteAccount email={s.user.email} />
      </Panel>
    </div>
  );
}
