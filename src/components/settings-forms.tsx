"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { REMINDER_DAY_OPTIONS } from "@/lib/reminders";
import { saveNotificationPrefs } from "@/server/actions/settings";

/** Re-sends the better-auth verification link; after clicking it the user lands on /settings. */
export function ResendVerification({ email }: { email: string }) {
  const t = useTranslations("Settings");
  const locale = useLocale();
  const [state, setState] = useState<"" | "busy" | "sent" | "error">("");
  const send = async () => {
    setState("busy");
    try {
      const { error } = await authClient.sendVerificationEmail({ email, callbackURL: `/${locale}/settings` });
      setState(error ? "error" : "sent");
    } catch { setState("error"); }
  };
  return (
    <div className="flex flex-col gap-2">
      <Button variant="outline" onClick={send} disabled={state === "busy" || state === "sent"}>{t("verify.resend")}</Button>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
        {state === "sent" ? t("verify.sent") : state === "error" ? t("verify.error") : ""}
      </p>
    </div>
  );
}

type Prefs = { emailEnabled: boolean; reminderDays: number[]; locale: "id" | "en" };

export function NotificationForm({ initial }: { initial: Prefs }) {
  const t = useTranslations("Settings");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  // Custom days stored earlier (any 0..365) stay selectable so saving doesn't silently drop them.
  const options = [...new Set([...REMINDER_DAY_OPTIONS, ...initial.reminderDays])].sort((a, b) => b - a);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const locale = f.get("locale") === "en" ? "en" : "id";
    setBusy(true); setMsg("");
    try {
      const r = await saveNotificationPrefs({
        emailEnabled: f.get("emailEnabled") === "on", reminderDays: f.getAll("days").map(Number), locale,
      });
      if ("error" in r) setMsg(t(`errors.${r.error}`));
      else if (locale !== initial.locale) router.push(`/${locale}/settings`);
      else { setMsg(t("saved")); router.refresh(); }
    } catch { setMsg(t("errors.GENERIC")); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <input id="emailEnabled" name="emailEnabled" type="checkbox" defaultChecked={initial.emailEnabled} className="size-4" />
        <Label htmlFor="emailEnabled" className="font-normal">{t("notifications.email")}</Label>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("notifications.days")}</legend>
        <div className="flex flex-wrap gap-3">
          {options.map((d) => (
            <label key={d} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" name="days" value={d} defaultChecked={initial.reminderDays.includes(d)} className="size-4" />
              {d === 0 ? t("notifications.dayOf") : t("notifications.daysBefore", { n: d })}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="locale">{t("notifications.language")}</Label>
        <select id="locale" name="locale" defaultValue={initial.locale}
          className="h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <option value="id">Bahasa Indonesia</option>
          <option value="en">English</option>
        </select>
      </div>
      <Button type="submit" disabled={busy}>{t("save")}</Button>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">{msg}</p>
    </form>
  );
}
