"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import * as vault from "@/lib/crypto/session";

/** Drops the in-memory vault keys and the server session. */
export function SignOut({ className, full }: { className?: string; full?: boolean }) {
  const t = useTranslations("Nav");
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const out = async () => {
    setBusy(true);
    vault.lock();
    await authClient.signOut().catch(() => undefined);
    router.replace(`/${locale}/sign-in`);
    router.refresh();
  };
  return (
    <Button variant="ghost" size="sm" className={className} onClick={out} disabled={busy} aria-label={t("signOut")}>
      <LogOut strokeWidth={1.5} aria-hidden /><span className={full ? undefined : "sr-only lg:not-sr-only"}>{t("signOut")}</span>
    </Button>
  );
}
