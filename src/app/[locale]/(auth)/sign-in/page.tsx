import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignInForm } from "@/components/auth-forms";
import { INVITE_TOKEN } from "@/lib/rbac";
import { authPageProps } from "@/server/session";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Auth" });
  return { title: `${t("signIn.title")} · FamDocs` };
}

export default async function Page({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ invite?: string | string[] }> }) {
  setRequestLocale((await params).locale);
  const invite = (await searchParams).invite;
  return <SignInForm {...await authPageProps()} inviteToken={typeof invite === "string" && INVITE_TOKEN.test(invite) ? invite : undefined} />;
}
