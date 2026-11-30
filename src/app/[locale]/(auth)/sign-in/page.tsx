import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignInForm } from "@/components/auth-forms";
import { OAuthError } from "@/components/oauth-error";
import { INVITE_TOKEN } from "@/lib/rbac";
import { authPageProps } from "@/server/session";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Auth" });
  return { title: t("signIn.title") };
}

export default async function Page({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ invite?: string | string[]; error?: string | string[] }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { invite, error } = await searchParams;
  return <><OAuthError error={error} locale={locale} onSignIn /><SignInForm {...await authPageProps()} inviteToken={typeof invite === "string" && INVITE_TOKEN.test(invite) ? invite : undefined} /></>;
}
