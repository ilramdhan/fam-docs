import { DEMO } from "@/lib/demo";
import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { DeleteAccount, ExportData, NotificationForm, ResendVerification, TwoFactorSetup } from "@/components/settings-forms";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  const consent = s.user.pdpConsentVersion
    ? t("privacy.consent", { version: s.user.pdpConsentVersion, date: s.user.pdpConsentAt ? new Date(s.user.pdpConsentAt).toLocaleDateString(locale, { dateStyle: "long", timeZone: "UTC" }) : "-" })
    : t("privacy.noConsent");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("intro")} />
      <Tabs defaultValue="profile" className="gap-6">
        <TabsList className="self-start max-w-full overflow-x-auto">
          <TabsTrigger value="profile">{t("tabs.profile")}</TabsTrigger>
          <TabsTrigger value="security">{t("tabs.security")}</TabsTrigger>
          <TabsTrigger value="privacy">{t("tabs.privacy")}</TabsTrigger>
        </TabsList>
        <TabsContent value="profile" className="flex flex-col gap-6">
          <Card>
            <CardHeader><CardTitle>{t("verify.title")}</CardTitle><CardDescription>{s.user.email}</CardDescription></CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <Badge variant={s.user.emailVerified ? "success" : "warning"}>{s.user.emailVerified ? t("verify.badgeOk") : t("verify.badgePending")}</Badge>
                {s.user.emailVerified ? t("verify.ok", { email: s.user.email }) : t("verify.pending", { email: s.user.email })}
              </p>
              {!DEMO && !s.user.emailVerified && <ResendVerification email={s.user.email} />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{t("notifications.title")}</CardTitle><CardDescription>{t("notifications.intro")}</CardDescription></CardHeader>
            <CardContent><NotificationForm initial={initial} /></CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="security">
          <Card>
            <CardHeader>
              <CardTitle>{t("security.title")}</CardTitle>
              {!s.user.twoFactorEnabled && <CardDescription>{t("security.intro")}</CardDescription>}
            </CardHeader>
            <CardContent>
              {s.user.twoFactorEnabled
                ? <p className="flex items-center gap-2 text-sm"><Badge variant="success">{t("verify.badgeOk")}</Badge>{t("security.enabled")}</p>
                : DEMO ? <p className="text-sm text-muted-foreground">{t("demoDisabled")}</p> : <TwoFactorSetup hasPassword={Boolean(cred)} />}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="privacy" className="flex flex-col gap-6">
          <Card>
            <CardHeader><CardTitle>{t("privacy.title")}</CardTitle><CardDescription>{consent}</CardDescription></CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p className="flex flex-wrap gap-x-4 text-sm">
                <Link href={`/${locale}/privacy`} className="tap text-primary underline underline-offset-4">{t("privacy.policy")}</Link>
                <Link href={`/${locale}/terms`} className="tap text-primary underline underline-offset-4">{t("privacy.terms")}</Link>
              </p>
              <h3 className="text-base font-semibold">{t("privacy.export.title")}</h3>
              <ExportData />
            </CardContent>
          </Card>
          {!DEMO && <Card className="border-destructive/40">
            <CardHeader><CardTitle className="text-destructive">{t("privacy.delete.title")}</CardTitle></CardHeader>
            <CardContent><DeleteAccount email={s.user.email} /></CardContent>
          </Card>}
        </TabsContent>
      </Tabs>
    </div>
  );
}
