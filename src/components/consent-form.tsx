"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { AuthCard, CheckField, FormError, SubmitButton } from "@/components/auth-ui";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { PDP_CONSENT_VERSION } from "@/lib/signup";
import { acceptConsent } from "@/server/actions/privacy";

/** Re-consent after a policy version bump. Router push (not a reload) so an unlocked vault stays unlocked. */
export function ConsentForm() {
  const t = useTranslations("Consent");
  const locale = useLocale();
  const router = useRouter();
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const r = await acceptConsent({ version: PDP_CONSENT_VERSION });
      if ("ok" in r) return router.push(`/${locale}/dashboard`);
      setErr("error" in r && r.error === "INVALID" ? t("errors.INVALID") : t("errors.GENERIC"));
    } catch { setErr(t("errors.GENERIC")); } finally { setBusy(false); }
  };
  const signOut = async () => {
    await authClient.signOut().catch(() => undefined);
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload after sign-out
    window.location.href = `/${locale}`;
  };
  return (
    <AuthCard title={t("title")} description={t("intro", { version: PDP_CONSENT_VERSION })}>
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        <p className="flex flex-wrap gap-x-4 text-sm">
          <Link href={`/${locale}/privacy`} target="_blank" className="tap text-primary underline-offset-4 hover:underline">{t("privacy")}</Link>
          <Link href={`/${locale}/terms`} target="_blank" className="tap text-primary underline-offset-4 hover:underline">{t("terms")}</Link>
        </p>
        <CheckField id="consent" checked={ok} onChange={(e) => setOk(e.target.checked)} label={t("checkbox", { version: PDP_CONSENT_VERSION })} />
        <FormError msg={err} />
        <div className="flex flex-col gap-3">
          <SubmitButton busy={busy} disabled={!ok || busy}>{t("submit")}</SubmitButton>
          <Button type="button" variant="outline" className="w-full" onClick={signOut}>{t("signOut")}</Button>
        </div>
      </form>
    </AuthCard>
  );
}
