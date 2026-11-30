import Link from "next/link";
import { getTranslations } from "next-intl/server";

const KNOWN = ["PDP_CONSENT_REQUIRED", "SIGNUP_CLOSED", "EMAIL_NOT_VERIFIED"];

/** better-auth's OAuth callback redirects to errorCallbackURL?error=CODE; without this the page looks like nothing happened. */
export async function OAuthError({ error, locale, onSignIn }: { error: unknown; locale: string; onSignIn?: boolean }) {
  if (typeof error !== "string" || !error) return null;
  const t = await getTranslations({ locale, namespace: "Auth" });
  // Google sign-in for an account that doesn't exist yet trips the consent hook: point to sign-up, where consent is given.
  if (onSignIn && error === "PDP_CONSENT_REQUIRED") {
    return (
      <p role="alert" className="rounded-lg border border-destructive/40 px-4 py-3 text-sm text-destructive">
        {t("errors.GOOGLE_NO_ACCOUNT")}{" "}
        <Link className="font-medium underline underline-offset-4" href={`/${locale}/sign-up`}>{t("signIn.toSignUp")}</Link>
      </p>
    );
  }
  return (
    <p role="alert" className="rounded-lg border border-destructive/40 px-4 py-3 text-sm text-destructive">
      {t(`errors.${KNOWN.includes(error) ? error : "GENERIC"}`)}
    </p>
  );
}
