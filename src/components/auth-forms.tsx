"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent, type ReactNode } from "react";
import { Turnstile } from "@/components/turnstile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { PDP_CONSENT_VERSION } from "@/lib/signup";

type Captcha = { siteKey: string; nonce?: string };
type AuthError = { code?: string; status?: number } | null | undefined;

const KNOWN = [
  "INVALID_EMAIL_OR_PASSWORD", "SIGNUP_CLOSED", "PDP_CONSENT_REQUIRED", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
  "PASSWORD_TOO_SHORT", "INVALID_TOKEN", "INVALID_CODE", "VERIFICATION_FAILED", "MISSING_RESPONSE",
  "ACCOUNT_TEMPORARILY_LOCKED", "EMAIL_NOT_VERIFIED",
];

/** Shared state: busy flag, translated error, and a Turnstile token that is reset after every attempt. */
function useAuthForm() {
  const t = useTranslations("Auth");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [widget, setWidget] = useState(0);
  const fail = (e: AuthError) => {
    const code = e?.status === 429 ? "RATE_LIMITED" : KNOWN.includes(e?.code ?? "") ? e!.code! : "GENERIC";
    setError(t(`errors.${code}`));
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try { await fn(); } catch { fail(null); } finally {
      setBusy(false);
      setToken("");
      setWidget((w) => w + 1); // Turnstile tokens are single-use
    }
  };
  const headers = { "x-captcha-response": token };
  return { t, busy, error, token, setToken, widget, fail, run, headers };
}

function Shell({ title, error, children, footer }: { title: string; error: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
      <p role="alert" aria-live="assertive" className="min-h-5 text-sm text-destructive">{error}</p>
      {footer && <div className="text-sm text-muted-foreground">{footer}</div>}
    </div>
  );
}

function Field({ id, label, ...props }: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} required {...props} />
    </div>
  );
}

const go = (path: string) => window.location.assign(path);
const val = (e: FormEvent<HTMLFormElement>, k: string) => String(new FormData(e.currentTarget).get(k) ?? "");

export function SignInForm({ captcha, google, inviteToken }: { captcha: Captcha; google: boolean; inviteToken?: string }) {
  const f = useAuthForm();
  const locale = useLocale();
  // ponytail: invite hop is lost on the TOTP / Google paths (they land on /dashboard); user reopens the email link.
  const next = inviteToken ? `/${locale}/invite/${encodeURIComponent(inviteToken)}` : `/${locale}/dashboard`;
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = val(e, "email"), password = val(e, "password");
    void f.run(async () => {
      const { data, error } = await authClient.signIn.email({ email, password, fetchOptions: { headers: f.headers } });
      if (error) return f.fail(error);
      if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) return; // twoFactorClient navigates
      go(next);
    });
  };
  const passkey = () => f.run(async () => {
    const res = await authClient.signIn.passkey();
    if (res?.error) return f.fail(res.error);
    go(next);
  });
  return (
    <Shell
      title={f.t("signIn.title")}
      error={f.error}
      footer={<>
        <Link className="tap underline" href={`/${locale}/forgot-password`}>{f.t("signIn.forgot")}</Link>
        {" · "}
        <Link className="tap underline" href={`/${locale}/sign-up`}>{f.t("signIn.toSignUp")}</Link>
      </>}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate={false}>
        <Field id="email" label={f.t("fields.email")} type="email" autoComplete="username webauthn" />
        <Field id="password" label={f.t("fields.password")} type="password" autoComplete="current-password" />
        <Turnstile key={f.widget} siteKey={captcha.siteKey} nonce={captcha.nonce} onToken={f.setToken} />
        <Button type="submit" disabled={f.busy || !f.token}>{f.t("signIn.submit")}</Button>
      </form>
      <div className="flex flex-col gap-2">
        <Button type="button" variant="outline" disabled={f.busy} onClick={passkey}>{f.t("signIn.passkey")}</Button>
        {google && (
          <Button
            type="button"
            variant="outline"
            disabled={f.busy}
            onClick={() => authClient.signIn.social({ provider: "google", callbackURL: `/${locale}/dashboard`, errorCallbackURL: `/${locale}/sign-in` })}
          >
            {f.t("google")}
          </Button>
        )}
      </div>
    </Shell>
  );
}

export function SignUpForm({ captcha, google, inviteToken }: { captcha: Captcha; google: boolean; inviteToken?: string }) {
  const f = useAuthForm();
  const locale = useLocale();
  const [consent, setConsent] = useState(false);
  const [done, setDone] = useState(false);
  const extra = { pdpConsent: consent, consentVersion: PDP_CONSENT_VERSION, inviteToken, locale };
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = val(e, "name"), email = val(e, "email"), password = val(e, "password");
    void f.run(async () => {
      // Extra keys are read server-side by the user.create hook; consent timestamp is set there, not here.
      const body = { name, email, password, ...extra, callbackURL: `/${locale}/settings` } as Parameters<typeof authClient.signUp.email>[0];
      const { error } = await authClient.signUp.email({ ...body, fetchOptions: { headers: f.headers } });
      if (error) return f.fail(error);
      // autoSignIn is off (risk a): success, duplicate and closed sign-ups look identical, so always send to sign-in.
      setDone(true);
    });
  };
  if (done) {
    const signIn = `/${locale}/sign-in${inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : ""}`;
    return (
      <Shell title={f.t("signUp.title")} error="">
        <p role="status">{f.t("signUp.done")}</p>
        <Link className="tap underline" href={signIn}>{f.t("signUp.doneSignIn")}</Link>
      </Shell>
    );
  }
  return (
    <Shell
      title={f.t("signUp.title")}
      error={f.error}
      footer={<Link className="tap underline" href={`/${locale}/sign-in`}>{f.t("signUp.toSignIn")}</Link>}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field id="name" label={f.t("fields.name")} autoComplete="name" maxLength={100} />
        <Field id="email" label={f.t("fields.email")} type="email" autoComplete="email" />
        <Field id="password" label={f.t("fields.password")} type="password" autoComplete="new-password" minLength={10} aria-describedby="pw-hint" />
        <p id="pw-hint" className="-mt-2 text-xs text-muted-foreground">{f.t("signUp.passwordHint")}</p>
        <div className="flex items-start gap-2">
          <input id="consent" type="checkbox" required className="mt-3 size-5 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <Label htmlFor="consent" className="min-h-11 flex-1 py-2.5 leading-snug font-normal">{f.t("signUp.consent", { version: PDP_CONSENT_VERSION })}</Label>
        </div>
        <p className="-mt-2 flex flex-wrap gap-x-4 text-sm">
          <Link className="tap inline-flex items-center underline" href={`/${locale}/privacy`} target="_blank">{f.t("signUp.privacyLink")}</Link>
          <Link className="tap inline-flex items-center underline" href={`/${locale}/terms`} target="_blank">{f.t("signUp.termsLink")}</Link>
        </p>
        <Turnstile key={f.widget} siteKey={captcha.siteKey} nonce={captcha.nonce} onToken={f.setToken} />
        <Button type="submit" disabled={f.busy || !f.token || !consent}>{f.t("signUp.submit")}</Button>
      </form>
      {google && (
        <Button
          type="button"
          variant="outline"
          disabled={f.busy || !consent}
          onClick={() => authClient.signIn.social({ provider: "google", callbackURL: `/${locale}/dashboard`, errorCallbackURL: `/${locale}/sign-up`, additionalData: extra })}
        >
          {f.t("google")}
        </Button>
      )}
    </Shell>
  );
}

export function ForgotPasswordForm({ captcha }: { captcha: Captcha }) {
  const f = useAuthForm();
  const locale = useLocale();
  const [sent, setSent] = useState(false);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = val(e, "email");
    void f.run(async () => {
      const { error } = await authClient.requestPasswordReset({ email, redirectTo: `/${locale}/reset-password`, fetchOptions: { headers: f.headers } });
      if (error) return f.fail(error);
      setSent(true);
    });
  };
  return (
    <Shell title={f.t("forgot.title")} error={f.error} footer={<Link className="tap underline" href={`/${locale}/sign-in`}>{f.t("signUp.toSignIn")}</Link>}>
      {sent ? (
        <p role="status">{f.t("forgot.sent")}</p>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field id="email" label={f.t("fields.email")} type="email" autoComplete="email" />
          <Turnstile key={f.widget} siteKey={captcha.siteKey} nonce={captcha.nonce} onToken={f.setToken} />
          <Button type="submit" disabled={f.busy || !f.token}>{f.t("forgot.submit")}</Button>
        </form>
      )}
    </Shell>
  );
}

export function ResetPasswordForm({ captcha, token }: { captcha: Captcha; token?: string }) {
  const f = useAuthForm();
  const locale = useLocale();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const newPassword = val(e, "password");
    void f.run(async () => {
      const { error } = await authClient.resetPassword({ newPassword, token, fetchOptions: { headers: f.headers } });
      if (error) return f.fail(error);
      go(`/${locale}/sign-in`);
    });
  };
  return (
    <Shell title={f.t("reset.title")} error={token ? f.error : f.t("errors.INVALID_TOKEN")}>
      {token && (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field id="password" label={f.t("fields.newPassword")} type="password" autoComplete="new-password" minLength={10} />
          <Turnstile key={f.widget} siteKey={captcha.siteKey} nonce={captcha.nonce} onToken={f.setToken} />
          <Button type="submit" disabled={f.busy || !f.token}>{f.t("reset.submit")}</Button>
        </form>
      )}
    </Shell>
  );
}

export function TwoFactorForm() {
  const f = useAuthForm();
  const locale = useLocale();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = val(e, "code").replace(/\s/g, "");
    const trustDevice = val(e, "trust") === "on";
    void f.run(async () => {
      const { error } = await authClient.twoFactor.verifyTotp({ code, trustDevice });
      if (error) return f.fail(error);
      go(`/${locale}/dashboard`);
    });
  };
  return (
    <Shell title={f.t("twoFactor.title")} error={f.error}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field id="code" label={f.t("twoFactor.code")} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} />
        <div className="flex items-center gap-2">
          <input id="trust" name="trust" type="checkbox" className="size-5 shrink-0" />
          <Label htmlFor="trust" className="min-h-11 flex-1 py-2.5 font-normal">{f.t("twoFactor.trust")}</Label>
        </div>
        <Button type="submit" disabled={f.busy}>{f.t("twoFactor.submit")}</Button>
      </form>
    </Shell>
  );
}
