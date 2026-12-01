import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignUpForm } from "@/components/auth-forms";
import { OAuthError } from "@/components/oauth-error";
import { authPageProps } from "@/server/session";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Auth" });
  return { title: t("signUp.title") };
}

export default async function Page({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { invite, error } = await searchParams;
  return <><OAuthError error={error} locale={locale} /><SignUpForm {...{ ...await authPageProps(), demo: undefined }} inviteToken={typeof invite === "string" ? invite : undefined} /></>;
}
