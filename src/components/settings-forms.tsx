"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { qrPath } from "@/lib/qr";
import { REMINDER_DAY_OPTIONS } from "@/lib/reminders";
import { deleteAccount } from "@/server/actions/privacy";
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
        <input id="emailEnabled" name="emailEnabled" type="checkbox" defaultChecked={initial.emailEnabled} className="size-5 shrink-0" />
        <Label htmlFor="emailEnabled" className="min-h-11 flex-1 py-2.5 font-normal">{t("notifications.email")}</Label>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("notifications.days")}</legend>
        <div className="flex flex-wrap gap-3">
          {options.map((d) => (
            <label key={d} className="flex min-h-11 items-center gap-1.5 text-sm">
              <input type="checkbox" name="days" value={d} defaultChecked={initial.reminderDays.includes(d)} className="size-5 shrink-0" />
              {d === 0 ? t("notifications.dayOf") : t("notifications.daysBefore", { n: d })}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="locale">{t("notifications.language")}</Label>
        <select id="locale" name="locale" defaultValue={initial.locale}
          className="h-11 rounded-xl border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <option value="id">Bahasa Indonesia</option>
          <option value="en">English</option>
        </select>
      </div>
      <Button type="submit" disabled={busy}>{t("save")}</Button>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">{msg}</p>
    </form>
  );
}

const val = (e: FormEvent<HTMLFormElement>, k: string) => String(new FormData(e.currentTarget).get(k) ?? "");

/** TOTP enrolment: QR (+ text secret fallback) -> verify code. Lives in /settings; family pages with require_2fa link here. */
export function TwoFactorSetup({ hasPassword }: { hasPassword: boolean }) {
  const t = useTranslations("Settings.security");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [setup, setSetup] = useState<{ uri: string; secret: string; backupCodes: string[] } | null>(null);
  const go = async (fn: () => Promise<boolean>) => {
    setBusy(true); setError("");
    try { if (!(await fn())) setError(t("wrong")); } catch { setError(t("generic")); } finally { setBusy(false); }
  };
  const start = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const password = hasPassword ? val(e, "tf-password") : undefined; // Google-only: allowPasswordless on the server
    void go(async () => {
      const { data } = await authClient.twoFactor.enable(password ? { password } : {});
      if (!data || !("totpURI" in data)) return false;
      setSetup({ uri: data.totpURI, secret: new URL(data.totpURI).searchParams.get("secret") ?? "", backupCodes: data.backupCodes });
      return true;
    });
  };
  const verify = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = val(e, "tf-code").replace(/\s/g, "");
    void go(async () => {
      const { error } = await authClient.twoFactor.verifyTotp({ code });
      if (error) return false;
      router.refresh();
      return true;
    });
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(setup?.secret ?? ""); setCopied(true); } catch { setCopied(false); }
  };
  const qr = setup ? qrPath(setup.uri) : null;
  return (
    <div className="flex flex-col gap-3">
      {setup && qr ? (
        <form onSubmit={verify} className="flex flex-col gap-3">
          <p className="text-sm">{t("scan")}</p>
          <svg role="img" aria-label={t("qrLabel")} viewBox={`0 0 ${qr.box} ${qr.box}`} shapeRendering="crispEdges"
            className="size-48 self-start rounded-xl bg-white">
            <path d={qr.d} fill="#000" />
          </svg>
          <p className="text-sm text-muted-foreground">{t("secret")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="font-mono text-sm break-all select-all">{setup.secret}</code>
            <Button type="button" variant="outline" size="sm" onClick={copy}>{copied ? t("copied") : t("copy")}</Button>
          </div>
          <p className="text-sm text-muted-foreground">{t("backup")}</p>
          <code className="font-mono text-xs break-all select-all">{setup.backupCodes.join(" ")}</code>
          <Label htmlFor="tf-code">{t("code")}</Label>
          <Input id="tf-code" name="tf-code" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} />
          <Button type="submit" className="self-start" disabled={busy}>{t("verify")}</Button>
        </form>
      ) : (
        <form onSubmit={start} className="flex flex-col gap-3">
          {hasPassword ? <>
            <Label htmlFor="tf-password">{t("password")}</Label>
            <Input id="tf-password" name="tf-password" type="password" required autoComplete="current-password" />
            <p className="text-sm text-muted-foreground">{t("passwordHint")}</p>
          </> : <p className="text-sm text-muted-foreground">{t("noPassword")}</p>}
          <Button type="submit" className="self-start" disabled={busy}>{t("start")}</Button>
        </form>
      )}
      <p role="alert" className="min-h-5 text-sm text-destructive">{error}</p>
      <p role="status" aria-live="polite" className="sr-only">{copied ? t("copied") : ""}</p>
    </div>
  );
}

/** Export via fetch->blob: the endpoint answers 403 {code:"REAUTH"} for stale sessions, so a plain link would download an error. */
export function ExportData() {
  const t = useTranslations("Settings.privacy");
  const [state, setState] = useState<"" | "busy" | "done" | "REAUTH" | "error">("");
  const run = async () => {
    setState("busy");
    try {
      const r = await fetch("/api/account/export", { credentials: "same-origin" });
      if (!r.ok) {
        const code = await r.json().then((j: { code?: string }) => j.code, () => undefined);
        return setState(code === "REAUTH" ? "REAUTH" : "error");
      }
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url; a.download = "famdocs-export.json"; a.click();
      URL.revokeObjectURL(url);
      setState("done");
    } catch { setState("error"); }
  };
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{t("export.title")}</h3>
      <p className="text-sm text-muted-foreground">{t("export.intro")}</p>
      <Button variant="outline" onClick={run} disabled={state === "busy"} className="self-start">{t("export.button")}</Button>
      <p role="status" aria-live="polite" className="text-sm text-muted-foreground empty:hidden">{state === "done" ? t("export.done") : ""}</p>
      <p role="alert" className="min-h-5 text-sm text-destructive">{state === "REAUTH" ? t("errors.REAUTH") : state === "error" ? t("errors.GENERIC") : ""}</p>
    </div>
  );
}

export function DeleteAccount({ email }: { email: string }) {
  const t = useTranslations("Settings.privacy");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const match = typed.trim().toLowerCase() === email.toLowerCase();
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const r = await deleteAccount({ confirmEmail: typed.trim() });
      if ("ok" in r) {
        await authClient.signOut().catch(() => undefined); // session is already gone server-side
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears in-memory vault keys
        window.location.href = `/${locale}`;
        return;
      }
      setErr(r.error === "LAST_OWNER"
        ? t("errors.LAST_OWNER", { n: "families" in r && Array.isArray(r.families) ? r.families.length : 1 })
        : ["INVALID", "REAUTH"].includes(r.error) ? t(`errors.${r.error}`) : t("errors.GENERIC"));
    } catch { setErr(t("errors.GENERIC")); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-destructive/50 p-4">
      <h3 className="text-sm font-medium text-destructive">{t("delete.title")}</h3>
      <p className="text-sm text-muted-foreground">{t("delete.intro")}</p>
      <ul className="ml-5 list-disc text-sm text-muted-foreground">
        <li>{t("delete.irreversible")}</li>
        <li>{t("delete.families")}</li>
        <li>{t("delete.lastOwner")}</li>
        <li>{t("delete.instanceOwner")}</li>
      </ul>
      {!open ? (
        <Button variant="destructive" className="self-start" onClick={() => setOpen(true)} aria-expanded={false}>{t("delete.open")}</Button>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <Label htmlFor="del-email">{t("delete.confirmLabel", { email })}</Label>
          <Input id="del-email" name="del-email" type="email" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} aria-describedby="del-err" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={!match || busy}>{t("delete.submit")}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => { setOpen(false); setTyped(""); setErr(""); }}>{t("delete.cancel")}</Button>
          </div>
        </form>
      )}
      <p id="del-err" role="alert" className="min-h-5 text-sm text-destructive">{err}</p>
    </div>
  );
}
