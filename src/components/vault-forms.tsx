"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Lock, LockOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fromBase64, toBase64 } from "@/lib/crypto/codec";
import { KDF_ALG } from "@/lib/crypto/kdf";
import * as vault from "@/lib/crypto/session";
import { recoverWithRecoveryKey, setupVault, unlockWithPassphrase, type Signing, type VaultSetup } from "@/lib/crypto/vault";
import { saveSigningKey, saveVaultRecovery, saveVaultSetup } from "@/server/actions/vault";
import type { VaultKeysB64 } from "@/server/vault";

const MIN = 12;
const useUnlocked = () => useSyncExternalStore(vault.subscribe, vault.isUnlocked, () => false);

const kdfOf = (k: VaultKeysB64) => {
  if (k.kdfAlg !== KDF_ALG) throw new Error("Unsupported KDF");
  return { alg: KDF_ALG, salt: fromBase64(k.kdfSalt), iterations: k.kdfIterations } as const;
};
const kdfB64 = (k: VaultSetup["kdf"]) => ({ kdfAlg: k.alg, kdfSalt: toBase64(k.salt), kdfIterations: k.iterations });
const signingOf = (k: VaultKeysB64) => ({
  signingPublicKey: k.signingPublicKey === null ? null : fromBase64(k.signingPublicKey),
  wrappedSigningKey: k.wrappedSigningKey === null ? null : fromBase64(k.wrappedSigningKey),
});
// ponytail: per-device marker "this user has a signing key". A server that deletes it (to re-trigger migration and
// so the legacy-grant prompt) is refused on any device that saw it; a fresh device can't tell.
const sigMark = (userId: string) => `famdocs:has-signing:${userId}`;
const markSigning = (userId: string) => { try { localStorage.setItem(sigMark(userId), "1"); } catch { /* best effort */ } };
const sawSigning = (userId: string) => { try { return localStorage.getItem(sigMark(userId)) === "1"; } catch { return false; } };

/** Migration: a signing key created on this unlock must be stored before anything is signed with it. */
async function storeCreated(s: Signing, userId: string): Promise<string | void> {
  if (!s.created) return markSigning(userId);
  if (sawSigning(userId)) return "SIGNING_MISSING";
  const r = await saveSigningKey({ signingPublicKey: toBase64(s.created.signingPublicKey), wrappedSigningKey: toBase64(s.created.wrappedSigningKey) });
  if ("error" in r) return r.error === "EXISTS" ? "SIGNING_RACE" : r.error;
  markSigning(userId);
}

/** Busy flag + one translated error line. Crypto errors never carry detail to the UI (or the console). */
function useRun() {
  const t = useTranslations("Vault");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true); setError("");
    try { const e = await fn(); if (e) setError(t(`errors.${e}`)); } catch { setError(t("errors.GENERIC")); } finally { setBusy(false); }
  };
  return { t, busy, error, run };
}

function Shell({ title, error, children, footer }: { title: string; error: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight print:hidden">{title}</h1>
      {children}
      <p role="alert" aria-live="assertive" className="min-h-5 text-sm text-destructive print:hidden">{error}</p>
      {footer && <div className="text-sm text-muted-foreground print:hidden">{footer}</div>}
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

/** Rough hint only (no zxcvbn dep). ponytail: swap for a real estimator if users pick weak phrases. */
function strength(p: string): "weak" | "fair" | "strong" {
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  if (p.length < MIN) return "weak";
  return p.length >= 20 || (p.length >= 14 && classes >= 3) || p.trim().split(/\s+/).length >= 4 ? "strong" : "fair";
}

/** New passphrase + confirm, with strength hint. Calls onValid(passphrase) only when both match and length >= MIN. */
function NewPassphrase({ busy, submit, onValid, extra }: { busy: boolean; submit: string; onValid: (p: string) => void; extra?: ReactNode }) {
  const t = useTranslations("Vault");
  const [p, setP] = useState("");
  const [c, setC] = useState("");
  const s = strength(p);
  const mismatch = c.length > 0 && c !== p;
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (p.length >= MIN && p === c) onValid(p); }}>
      <Field id="passphrase" label={t("fields.passphrase")} type="password" autoComplete="new-password" minLength={MIN}
        value={p} onChange={(e) => setP(e.target.value)} aria-describedby="pp-hint" />
      <p id="pp-hint" aria-live="polite" className="-mt-2 text-xs text-muted-foreground">
        {t("strength.hint", { min: MIN })} {p && <strong>{t(`strength.${s}`)}</strong>}
      </p>
      <Field id="confirm" label={t("fields.confirm")} type="password" autoComplete="new-password"
        value={c} onChange={(e) => setC(e.target.value)} aria-invalid={mismatch} aria-describedby="pp-match" />
      <p id="pp-match" aria-live="polite" className="-mt-2 min-h-4 text-xs text-destructive">{mismatch ? t("errors.MISMATCH") : ""}</p>
      {extra}
      <Button type="submit" disabled={busy || p.length < MIN || p !== c}>{busy ? t("busy") : submit}</Button>
    </form>
  );
}

function RecoveryKit({ recoveryKey, onSaved }: { recoveryKey: string; onSaved: () => void }) {
  const t = useTranslations("Vault");
  const [saved, setSaved] = useState(false);
  const [ack, setAck] = useState(false);
  const kitText = `${t("kit.fileTitle")}\n\n${t("kit.keyLabel")}:\n${recoveryKey}\n\n${t("kit.instructions")}\n`;
  const download = () => {
    const url = URL.createObjectURL(new Blob([kitText], { type: "text/plain;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "famdocs-recovery-kit.txt" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaved(true);
  };
  const print = () => { window.print(); setSaved(true); };
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="kit-title" className="rounded-xl border p-4">
        <h2 id="kit-title" className="font-medium">{t("kit.fileTitle")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("kit.keyLabel")}</p>
        <code className="mt-2 block font-mono text-sm leading-relaxed break-all select-all">{recoveryKey}</code>
        <p className="mt-3 text-xs text-muted-foreground">{t("kit.instructions")}</p>
      </section>
      <p className="text-sm font-medium text-destructive print:hidden">{t("kit.warning")}</p>
      <div className="flex gap-2 print:hidden">
        <Button type="button" variant="outline" onClick={download}>{t("kit.download")}</Button>
        <Button type="button" variant="outline" onClick={print}>{t("kit.print")}</Button>
      </div>
      <div className="flex items-start gap-2 print:hidden">
        <input id="kit-ack" type="checkbox" className="mt-3 size-5 shrink-0" disabled={!saved} checked={ack} onChange={(e) => setAck(e.target.checked)} />
        <Label htmlFor="kit-ack" className="min-h-11 flex-1 py-2.5 leading-snug font-normal">{t("kit.ack")}</Label>
      </div>
      <Button type="button" className="print:hidden" disabled={!saved || !ack} onClick={onSaved}>{t("kit.continue")}</Button>
    </div>
  );
}

export function SetupVaultForm({ userId }: { userId: string }) {
  const f = useRun();
  const locale = useLocale();
  const router = useRouter();
  const [setup, setSetup] = useState<VaultSetup | null>(null);
  const [warned, setWarned] = useState(false);
  // Leaving mid-setup discards the keys; warn before an accidental close once the recovery key is on screen.
  useEffect(() => {
    if (!setup) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [setup]);

  const create = (passphrase: string) => f.run(async () => { setSetup(await setupVault(passphrase)); });
  const finish = () => f.run(async () => {
    if (!setup) return;
    const r = await saveVaultSetup({
      publicKey: toBase64(setup.publicKey), wrappedPrivateKey: toBase64(setup.wrappedPrivateKey),
      recoveryWrappedPrivateKey: toBase64(setup.recoveryWrappedPrivateKey), ...kdfB64(setup.kdf),
      signingPublicKey: toBase64(setup.signingPublicKey), wrappedSigningKey: toBase64(setup.wrappedSigningKey),
    });
    if ("error" in r) return r.error;
    markSigning(userId);
    vault.unlock({ userId, privateKey: setup.privateKey, publicKey: setup.publicKey, signingKey: setup.signingKey, signingPublicKey: setup.signingPublicKey, legacyGrants: false });
    setSetup(null);
    router.push(`/${locale}/dashboard`); // client navigation keeps the in-memory session
  });

  return (
    <Shell title={f.t("setup.title")} error={f.error}>
      {setup ? (
        <RecoveryKit recoveryKey={setup.recoveryKey} onSaved={finish} />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{f.t("setup.intro")}</p>
          <NewPassphrase busy={f.busy} submit={f.t("setup.submit")} onValid={(p) => warned && create(p)} extra={
            <div className="flex items-start gap-2">
              <input id="warned" type="checkbox" required className="mt-3 size-5 shrink-0" checked={warned} onChange={(e) => setWarned(e.target.checked)} />
              <Label htmlFor="warned" className="min-h-11 flex-1 py-2.5 leading-snug font-normal">{f.t("setup.warning")}</Label>
            </div>
          } />
        </>
      )}
    </Shell>
  );
}

export function UnlockForm({ keys, userId }: { keys: VaultKeysB64; userId: string }) {
  const f = useRun();
  const locale = useLocale();
  const router = useRouter();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const passphrase = String(new FormData(e.currentTarget).get("passphrase") ?? "");
    void f.run(async () => {
      const publicKey = fromBase64(keys.publicKey);
      let u: Awaited<ReturnType<typeof unlockWithPassphrase>>;
      try {
        u = await unlockWithPassphrase(passphrase, { publicKey, wrappedPrivateKey: fromBase64(keys.wrappedPrivateKey), kdf: kdfOf(keys), ...signingOf(keys) });
      } catch { return "WRONG_PASSPHRASE"; }
      const e = await storeCreated(u, userId);
      if (e) return e;
      vault.unlock({ userId, privateKey: u.privateKey, publicKey, signingKey: u.signingKey, signingPublicKey: u.signingPublicKey, legacyGrants: u.legacyGrants });
      router.push(`/${locale}/dashboard`);
    });
  };
  return (
    <Shell title={f.t("unlock.title")} error={f.error}
      footer={<Link className="tap underline" href={`/${locale}/recover`}>{f.t("unlock.forgot")}</Link>}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field id="passphrase" label={f.t("fields.passphrase")} type="password" autoComplete="current-password" autoFocus />
        <Button type="submit" disabled={f.busy}>{f.busy ? f.t("busy") : f.t("unlock.submit")}</Button>
      </form>
    </Shell>
  );
}

export function RecoverForm({ keys, userId }: { keys: VaultKeysB64; userId: string }) {
  const f = useRun();
  const locale = useLocale();
  const router = useRouter();
  const [rk, setRk] = useState("");
  const recover = (passphrase: string) => f.run(async () => {
    const publicKey = fromBase64(keys.publicKey);
    let r: Awaited<ReturnType<typeof recoverWithRecoveryKey>>;
    try {
      r = await recoverWithRecoveryKey(rk, passphrase, { publicKey, recoveryWrappedPrivateKey: fromBase64(keys.recoveryWrappedPrivateKey), ...signingOf(keys) });
    } catch { return "WRONG_RECOVERY_KEY"; }
    const res = await saveVaultRecovery({ wrappedPrivateKey: toBase64(r.wrappedPrivateKey), ...kdfB64(r.kdf) });
    if ("error" in res) return res.error;
    const e = await storeCreated(r, userId);
    if (e) return e;
    vault.unlock({ userId, privateKey: r.privateKey, publicKey, signingKey: r.signingKey, signingPublicKey: r.signingPublicKey, legacyGrants: r.legacyGrants });
    router.push(`/${locale}/dashboard`);
  });
  return (
    <Shell title={f.t("recover.title")} error={f.error}
      footer={<Link className="tap underline" href={`/${locale}/unlock`}>{f.t("recover.back")}</Link>}>
      <p className="text-sm text-muted-foreground">{f.t("recover.intro")}</p>
      <div className="flex flex-col gap-2">
        <Label htmlFor="recovery-key">{f.t("fields.recoveryKey")}</Label>
        <textarea id="recovery-key" rows={3} required spellCheck={false} autoCapitalize="characters" autoComplete="off"
          className="rounded-md border bg-transparent px-3 py-2 font-mono text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          value={rk} onChange={(e) => setRk(e.target.value)} />
      </div>
      <NewPassphrase busy={f.busy} submit={f.t("recover.submit")} onValid={recover} />
    </Shell>
  );
}

/** Header indicator (SPEC §8): shows lock state; click locks, or goes to /unlock when locked. */
export function VaultStatus() {
  const t = useTranslations("Vault");
  const locale = useLocale();
  const unlocked = useUnlocked();
  return unlocked ? (
    <Button variant="ghost" size="sm" className="min-w-11" onClick={vault.lock} aria-label={t("status.lockNow")}>
      <LockOpen strokeWidth={1.5} aria-hidden /> <span className="sr-only sm:not-sr-only">{t("status.unlocked")}</span>
    </Button>
  ) : (
    <Button variant="ghost" size="sm" className="min-w-11" asChild>
      <Link href={`/${locale}/unlock`} aria-label={t("status.lockedGoUnlock")}>
        <Lock strokeWidth={1.5} aria-hidden /> <span className="sr-only sm:not-sr-only">{t("status.locked")}</span>
      </Link>
    </Button>
  );
}

/** Wrap (app) pages that need keys (Phase 5+). Server already guaranteed keys exist (requireVaultKeys); this handles "locked". */
export function VaultGate({ children }: { children: ReactNode }) {
  const unlocked = useUnlocked();
  const router = useRouter();
  const locale = useLocale();
  useEffect(() => { if (!unlocked) router.replace(`/${locale}/unlock`); }, [unlocked, router, locale]);
  return unlocked ? children : null;
}
