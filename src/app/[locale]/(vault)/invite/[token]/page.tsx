import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AcceptInvite } from "@/components/family-forms";
import { INVITE_TOKEN } from "@/lib/rbac";
import { getSession } from "@/server/session";

type P = { params: Promise<{ locale: string; token: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Family" });
  return { title: `${t("accept.title")} · FamDocs` };
}

/** Nothing about the invitation is revealed before sign-in; validity is checked only on accept. */
export default async function Page({ params }: P) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  if (!INVITE_TOKEN.test(token)) notFound();
  const s = await getSession();
  if (s) return <AcceptInvite token={token} email={s.user.email} />;
  const t = await getTranslations("Family");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("accept.title")}</h1>
      <p className="text-sm text-muted-foreground">{t("accept.signedOut")}</p>
      <Link className="tap underline" href={`/${locale}/sign-up?invite=${token}`}>{t("accept.signUp")}</Link>
      <Link className="tap underline" href={`/${locale}/sign-in?invite=${token}`}>{t("accept.signIn")}</Link>
    </div>
  );
}
