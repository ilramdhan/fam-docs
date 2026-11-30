import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AuthCard } from "@/components/auth-ui";
import { AcceptInvite } from "@/components/family-forms";
import { Button } from "@/components/ui/button";
import { INVITE_TOKEN } from "@/lib/rbac";
import { getSession } from "@/server/session";

type P = { params: Promise<{ locale: string; token: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "Family" });
  return { title: t("accept.title") };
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
    <AuthCard title={t("accept.title")} description={t("accept.signedOut")}>
      <div className="flex flex-col gap-3">
        <Button asChild className="w-full"><Link href={`/${locale}/sign-up?invite=${token}`}>{t("accept.signUp")}</Link></Button>
        <Button asChild variant="outline" className="w-full"><Link href={`/${locale}/sign-in?invite=${token}`}>{t("accept.signIn")}</Link></Button>
      </div>
    </AuthCard>
  );
}
