"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-sm text-muted-foreground">{t("intro", { version: PDP_CONSENT_VERSION })}</p>
      <p className="flex flex-wrap gap-x-4 text-sm">
        <Link href={`/${locale}/privacy`} target="_blank" className="tap inline-flex items-center underline">{t("privacy")}</Link>
        <Link href={`/${locale}/terms`} target="_blank" className="tap inline-flex items-center underline">{t("terms")}</Link>
      </p>
      <div className="flex items-start gap-2">
        <input id="consent" type="checkbox" className="mt-3 size-5 shrink-0" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        <Label htmlFor="consent" className="min-h-11 flex-1 py-2.5 leading-snug font-normal">{t("checkbox", { version: PDP_CONSENT_VERSION })}</Label>
      </div>
      <Button type="submit" disabled={!ok || busy}>{t("submit")}</Button>
      <Button type="button" variant="outline" onClick={signOut}>{t("signOut")}</Button>
      <p role="alert" className="min-h-5 text-sm text-destructive">{err}</p>
    </form>
  );
}
