import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SignUpForm } from "@/components/auth-forms";
import { authPageProps } from "@/server/session";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Auth" });
  return { title: `${t("signUp.title")} · FamDocs` };
}

export default async function Page({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  setRequestLocale((await params).locale);
  const { invite } = await searchParams;
  return <SignUpForm {...await authPageProps()} inviteToken={typeof invite === "string" ? invite : undefined} />;
}
