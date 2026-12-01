"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AuthCard, CaptchaSlot, CheckField, FormError, GoogleIcon, OrSeparator, SubmitButton, TextField } from "@/components/auth-ui";
import { Turnstile } from "@/components/turnstile";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { PDP_CONSENT_VERSION } from "@/lib/signup";

type Captcha = { siteKey: string; nonce?: string };
type AuthError = { code?: string; status?: number } | null | undefined;

const KNOWN = [
  "INVALID_EMAIL_OR_PASSWORD", "SIGNUP_CLOSED", "PDP_CONSENT_REQUIRED", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
  "PASSWORD_TOO_SHORT", "INVALID_TOKEN", "INVALID_CODE", "INVALID_BACKUP_CODE", "VERIFICATION_FAILED", "MISSING_RESPONSE",
  "ACCOUNT_TEMPORARILY_LOCKED", "EMAIL_NOT_VERIFIED", "DEMO_MODE",
];

/** Shared state: busy flag, translated error, and a Turnstile token that is reset after every attempt. */
function useAuthForm() {
  const t = useTranslations("Auth");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [widget, setWidget] = useState(0);
  const fail = (e: AuthError) => {
    const code = e?.status === 429 ? "RATE_LIMITED" : KNOWN.includes(e?.code ?? "") ? e!.code! : "GENERIC";
    setCode(code);
    setError(t(`errors.${code}`));
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setCode("");
    try { await fn(); } catch { fail(null); } finally {
      setBusy(false);
      setToken("");
      setWidget((w) => w + 1); // Turnstile tokens are single-use
    }
  };
  const headers = { "x-captcha-response": token };
  /** Field-level codes render under their input; everything else is a form-level alert. */
  const on = (field: string) => (FIELD_OF[code] === field ? error : undefined);
  const formError = FIELD_OF[code] ? "" : error;
  return { t, busy, error, formError, on, token, setToken, widget, fail, run, headers };
}

const FIELD_OF: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "password", PASSWORD_TOO_SHORT: "password", INVALID_CODE: "code", INVALID_BACKUP_CODE: "code",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "email", EMAIL_NOT_VERIFIED: "email",
};

const linkCls = "tap px-1 font-medium text-foreground underline-offset-4 hover:underline";

const go = (path: string) => window.location.assign(path);
const val = (e: FormEvent<HTMLFormElement>, k: string) => String(new FormData(e.currentTarget).get(k) ?? "");

export function SignInForm({ captcha, google, inviteToken, demo }: { captcha: Captcha; google: boolean; inviteToken?: string; demo?: { email: string; password: string } }) {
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
    <AuthCard
      title={f.t("signIn.title")}
      description={f.t("signIn.description")}
      footer={!demo && <>{f.t("signIn.noAccount")}<Link className={linkCls} href={`/${locale}/sign-up`}>{f.t("signIn.toSignUp")}</Link></>}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        <TextField id="email" label={f.t("fields.email")} type="email" autoComplete="username webauthn" spellCheck={false} error={f.on("email")} defaultValue={demo?.email} />
        <TextField id="password" label={f.t("fields.password")} password autoComplete="current-password" error={f.on("password")} defaultValue={demo?.password}
          aside={!demo && <Link className="tap -my-3 text-sm text-primary underline-offset-4 hover:underline" href={`/${locale}/forgot-password`}>{f.t("signIn.forgot")}</Link>} />
        <CaptchaSlot><Turnstile key={f.widget} siteKey={captcha.siteKey} nonce={captcha.nonce} onToken={f.setToken} /></CaptchaSlot>
        <FormError msg={f.formError} />
        <SubmitButton busy={f.busy} disabled={f.busy || !f.token}>{f.t("signIn.submit")}</SubmitButton>
      </form>
      {!demo && <>
      <OrSeparator label={f.t("or")} />
      <div className="flex flex-col gap-3">
        <Button type="button" variant="outline" className="w-full" disabled={f.busy} onClick={passkey}>
          <KeyRound data-icon="inline-start" aria-hidden />{f.t("signIn.passkey")}
        </Button>
        {google && (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={f.busy}
            onClick={() => authClient.signIn.social({ provider: "google", callbackURL: `/${locale}/dashboard`, errorCallbackURL: `/${locale}/sign-in` })}
          >
            <GoogleIcon />{f.t("google")}
          </Button>
        )}
      </div>
      </>}
    </AuthCard>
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
      <AuthCard title={f.t("signUp.doneTitle")}>
        <p role="status" className="text-sm text-pretty">{f.t("signUp.done")}</p>
        <Button asChild className="w-full"><Link href={signIn}>{f.t("signUp.doneSignIn")}</Link></Button>
      </AuthCard>
    );
  }
  return (
    <AuthCard
      title={f.t("signUp.title")}
      description={f.t("signUp.description")}
      footer={<>{f.t("signUp.haveAccount")}<Link className={linkCls} href={`/${locale}/sign-in`}>{f.t("signUp.toSignIn")}</Link></>}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        <TextField id="name" label={f.t("fields.name")} autoComplete="name" maxLength={100} />
        <TextField id="email" label={f.t("fields.email")} type="email" autoComplete="email" spellCheck={false} error={f.on("email")} />
        <TextField id="password" label={f.t("fields.password")} password autoComplete="new-password" minLength={10}
          hint={f.t("signUp.passwordHint")} error={f.on("password")} />
        <div className="flex flex-col gap-1">
          <CheckField id="consent" required checked={consent} onChange={(e) => setConsent(e.target.checked)}
            label={f.t("signUp.consent", { version: PDP_CONSENT_VERSION })} />
          <p className="flex flex-wrap gap-x-4 pl-8 text-sm">
            <Link className="tap text-primary underline-offset-4 hover:underline" href={`/${locale}/privacy`} target="_blank">{f.t("signUp.privacyLink")}</Link>
            <Link className="tap text-primary underline-offset-4 hover:underline" href={`/${locale}/terms`} target="_blank">{f.t("signUp.termsLink")}</Link>
          </p>
        </div>
        <CaptchaSlot><Turnstile key={f.widget} siteKey={captcha.siteKey} nonce={captcha.nonce} onToken={f.setToken} /></CaptchaSlot>
        <FormError msg={f.formError} />
        <SubmitButton busy={f.busy} disabled={f.busy || !f.token || !consent}>{f.t("signUp.submit")}</SubmitButton>
      </form>
      {google && (
        <>
          <OrSeparator label={f.t("or")} />
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={f.busy || !consent}
            aria-describedby={consent ? undefined : "google-consent"}
            onClick={() => authClient.signIn.social({ provider: "google", callbackURL: `/${locale}/dashboard`, errorCallbackURL: `/${locale}/sign-up`, additionalData: extra })}
          >
            <GoogleIcon />{f.t("google")}
          </Button>
          {!consent && <p id="google-consent" className="-mt-3 text-center text-xs text-muted-foreground">{f.t("signUp.googleNeedsConsent")}</p>}
        </>
      )}
    </AuthCard>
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
    <AuthCard title={f.t("forgot.title")} description={sent ? undefined : f.t("forgot.description")}
      footer={<Link className={linkCls} href={`/${locale}/sign-in`}>{f.t("signUp.toSignIn")}</Link>}>
      {sent ? (
        <p role="status" className="text-sm text-pretty">{f.t("forgot.sent")}</p>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-5">
          <TextField id="email" label={f.t("fields.email")} type="email" autoComplete="email" spellCheck={false} error={f.on("email")} />
          <CaptchaSlot><Turnstile key={f.widget} siteKey={captcha.siteKey} nonce={captcha.nonce} onToken={f.setToken} /></CaptchaSlot>
          <FormError msg={f.formError} />
          <SubmitButton busy={f.busy} disabled={f.busy || !f.token}>{f.t("forgot.submit")}</SubmitButton>
        </form>
      )}
    </AuthCard>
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
    <AuthCard title={f.t("reset.title")} footer={<Link className={linkCls} href={`/${locale}/sign-in`}>{f.t("signUp.toSignIn")}</Link>}>
      {token ? (
        <form onSubmit={onSubmit} className="flex flex-col gap-5">
          <TextField id="password" label={f.t("fields.newPassword")} password autoComplete="new-password" minLength={10}
            hint={f.t("signUp.passwordHint")} error={f.on("password")} />
          <CaptchaSlot><Turnstile key={f.widget} siteKey={captcha.siteKey} nonce={captcha.nonce} onToken={f.setToken} /></CaptchaSlot>
          <FormError msg={f.formError} />
          <SubmitButton busy={f.busy} disabled={f.busy || !f.token}>{f.t("reset.submit")}</SubmitButton>
        </form>
      ) : (
        <>
          <FormError msg={f.t("errors.INVALID_TOKEN")} />
          <Button asChild variant="outline" className="w-full"><Link href={`/${locale}/forgot-password`}>{f.t("forgot.submit")}</Link></Button>
        </>
      )}
    </AuthCard>
  );
}

export function TwoFactorForm() {
  const f = useAuthForm();
  const locale = useLocale();
  const [backup, setBackup] = useState(false); // lost phone: one-time backup code instead of TOTP
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = val(e, "code").replace(/\s/g, "");
    const trustDevice = val(e, "trust") === "on";
    void f.run(async () => {
      const { error } = backup
        ? await authClient.twoFactor.verifyBackupCode({ code, trustDevice })
        : await authClient.twoFactor.verifyTotp({ code, trustDevice });
      if (error) return f.fail(error);
      go(`/${locale}/dashboard`);
    });
  };
  return (
    <AuthCard title={f.t("twoFactor.title")} description={f.t(backup ? "twoFactor.backupDescription" : "twoFactor.description")}
      footer={<Link className={linkCls} href={`/${locale}/sign-in`}>{f.t("signUp.toSignIn")}</Link>}>
      <form key={backup ? "backup" : "totp"} onSubmit={onSubmit} className="flex flex-col gap-5">
        {backup
          ? <TextField id="code" label={f.t("twoFactor.backupCode")} autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={32}
              autoFocus className="text-center font-mono text-lg" error={f.on("code")} />
          : <TextField id="code" label={f.t("twoFactor.code")} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7}
              autoFocus className="text-center font-mono text-lg tracking-[0.3em]" error={f.on("code")} />}
        <CheckField id="trust" label={f.t("twoFactor.trust")} />
        <FormError msg={f.formError} />
        <SubmitButton busy={f.busy} disabled={f.busy}>{f.t("twoFactor.submit")}</SubmitButton>
        <button type="button" className={`${linkCls} self-center`} onClick={() => setBackup((b) => !b)}>
          {f.t(backup ? "twoFactor.useApp" : "twoFactor.useBackup")}
        </button>
      </form>
    </AuthCard>
  );
}
