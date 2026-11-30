"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ShieldAlert } from "lucide-react";
import { AuthCard, SubmitButton } from "@/components/auth-ui";
import { FormAlert } from "@/components/form-ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { fromBase64, toBase64 } from "@/lib/crypto/codec";
import { endorseGrant, fingerprint, GrantError, openGrant, type GrantB64, type Me } from "@/lib/crypto/keys";
import { getVault } from "@/lib/crypto/session";
import { ResendVerification } from "@/components/settings-forms";
import type { Role } from "@/lib/rbac";
import { acceptGrant, acceptInvitation } from "@/server/actions/family";

export type Res = { ok: true } | { error: string };

/**
 * Busy flag + one translated error (server codes map to `<ns>.errors.*`). `run` resolves true on success.
 * Options: `ok` = success toast; `toastError` = show the error as a toast instead of the inline `error` line.
 */
export function useRun(ns: "Family" | "Docs" = "Family") {
  const t = useTranslations(ns);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const msg = (code: string) => (t.has(`errors.${code}`) ? t(`errors.${code}`) : t("errors.GENERIC"));
  const run = async (fn: () => Promise<Res | void>, o: { ok?: string; toastError?: boolean } = {}) => {
    setBusy(true); setError("");
    let e: string;
    try {
      const r = await fn();
      if (!r || !("error" in r)) {
        router.refresh(); // re-render server data; router navigation keeps the in-memory vault
        if (o.ok) toast.success(o.ok);
        return true;
      }
      e = msg(r.error);
    } catch { e = msg("GENERIC"); } finally { setBusy(false); }
    if (o.toastError) toast.error(e); else setError(e);
    return false;
  };
  return { t, busy, error, setError, run, router };
}

export const vaultOrThrow = () => { const v = getVault(); if (!v) throw new Error("locked"); return v; };

/** My own fingerprint from the unlocked vault ("" while locked/computing). Trustworthy: the private key only unlocks if public_key matches. */
export function useMyFingerprint() {
  const [fp, setFp] = useState("");
  useEffect(() => { const v = getVault(); if (v) void fingerprint(v.publicKey, v.signingPublicKey).then(setFp); }, []);
  return fp;
}

export const Fingerprint = ({ value }: { value: string }) => (
  <code className="block rounded-md bg-muted p-3 font-mono text-sm tracking-wide break-all select-all">{value || "…"}</code>
);

/** Manual "I checked it" checkbox gating every fingerprint-based trust decision. */
export function ConfirmCheck({ id, label, checked, onChange }: { id: string; label: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Field orientation="horizontal">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      <FieldLabel htmlFor={id} className="font-normal">{label}</FieldLabel>
    </Field>
  );
}

export function RoleSelect({ id, roles, value, onValueChange, disabled, label, size }: {
  id: string; roles: readonly Role[]; value: Role; onValueChange: (r: Role) => void; disabled?: boolean; label?: string; size?: "sm" | "default";
}) {
  const t = useTranslations("Family");
  return (
    <Select value={value} onValueChange={(v) => onValueChange(v as Role)} disabled={disabled}>
      <SelectTrigger id={id} size={size} aria-label={label} className="min-w-28"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectGroup>{roles.map((r) => <SelectItem key={r} value={r}>{t(`roles.${r}`)}</SelectItem>)}</SelectGroup>
      </SelectContent>
    </Select>
  );
}

export const BusyLabel = ({ busy, children }: { busy: boolean; children: ReactNode }) => {
  const t = useTranslations("Family");
  return busy ? <><Spinner data-icon="inline-start" aria-hidden />{t("busy")}</> : <>{children}</>;
};

// ponytail: per-device TOFU pin of sha256(vault key) per family+version in localStorage; cleared storage = no pin.
const pinKey = (me: Me, familyId: string, v: number) => `famdocs:vk-pin:${me.userId}:${familyId}:${v}`;
const readPin = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const writePin = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* best effort */ } };

type KeyState = { key: CryptoKey } | { confirm: GrantB64["granter"] } | { error: "BAD" | "UNSIGNED" | "UNTRUSTED" } | null;

/**
 * Family vault key from my grant — verified (openGrant), never a silent fallback. `gate` is what to render instead
 * of the page when the key isn't usable: a verification error, or the one-time "confirm who granted this" step.
 */
export function useFamilyKey(familyId: string, grant: GrantB64 | null): { key: CryptoKey | null; gate: ReactNode } {
  const [s, setS] = useState<KeyState>(null);
  useEffect(() => {
    if (!grant) return;
    let live = true;
    const me = vaultOrThrow(), pk = pinKey(me, familyId, grant.keyVersion);
    openGrant(me, familyId, grant, readPin(pk)).then((r) => {
      if (!live) return;
      if ("key" in r) { writePin(pk, r.pin); setS({ key: r.key }); } else setS({ confirm: r.confirm });
    }, (e) => { if (live) setS({ error: e instanceof GrantError ? e.code : "BAD" }); });
    return () => { live = false; };
  }, [familyId, grant]);
  if (!s || !grant) return { key: null, gate: null };
  if ("key" in s) return { key: s.key, gate: null };
  if ("error" in s) return { key: null, gate: <GrantProblem code={s.error} /> };
  return { key: null, gate: <GrantConfirm familyId={familyId} grant={grant} granter={s.confirm} /> };
}

function GrantProblem({ code }: { code: "BAD" | "UNSIGNED" | "UNTRUSTED" }) {
  const t = useTranslations("Family");
  return (
    <Alert variant="destructive">
      <ShieldAlert aria-hidden />
      <AlertTitle>{t("grantCheck.problemTitle")}</AlertTitle>
      <AlertDescription>{t(`grantCheck.${code}`)}</AlertDescription>
    </Alert>
  );
}

/** One-time: the member confirms who gave them this key (granter fingerprint, out of band), then signs it themselves. */
function GrantConfirm({ familyId, grant, granter }: { familyId: string; grant: GrantB64; granter: GrantB64["granter"] }) {
  const f = useRun();
  const [fp, setFp] = useState("");
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (granter) void fingerprint(fromBase64(granter.publicKey), fromBase64(granter.signingPublicKey)).then(setFp);
  }, [granter]);
  const accept = () => f.run(async () => {
    const me = vaultOrThrow();
    const sig = await endorseGrant(me, familyId, grant, readPin(pinKey(me, familyId, grant.keyVersion)));
    return acceptGrant({ familyId, keyVersion: grant.keyVersion, wrappedVaultKey: grant.wrapped, signature: toBase64(sig) });
  });
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>{f.t("grantCheck.title")}</CardTitle>
        <CardDescription>{granter ? f.t("grantCheck.intro", { name: granter.name }) : f.t("grantCheck.legacyIntro")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {granter && <Fingerprint value={fp} />}
        <ConfirmCheck id="grant-ok" checked={ok} onChange={setOk}
          label={granter ? f.t("grantCheck.confirm", { name: granter.name }) : f.t("grantCheck.legacyConfirm")} />
        <FormAlert msg={f.error} />
      </CardContent>
      <CardFooter>
        <Button disabled={!ok || (granter !== null && !fp) || f.busy} onClick={() => void accept()}>
          <BusyLabel busy={f.busy}>{f.t("grantCheck.submit")}</BusyLabel>
        </Button>
      </CardFooter>
    </Card>
  );
}

/** Accept page body (signed in). Works before vault setup: membership waits as pending_key until a key grant. */
export function AcceptInvite({ token, email }: { token: string; email: string }) {
  const f = useRun();
  const locale = useLocale();
  const [unverified, setUnverified] = useState(false);
  const accept = () => f.run(async () => {
    const r = await acceptInvitation({ token });
    if (!("error" in r)) f.router.push(`/${locale}/family/${r.familyId}`);
    setUnverified("error" in r && r.error === "EMAIL_UNVERIFIED");
    return r;
  });
  return (
    <AuthCard title={f.t("accept.title")} description={f.t("accept.intro")}>
      <SubmitButton type="button" busy={f.busy} onClick={() => void accept()} disabled={f.busy}>{f.t("accept.submit")}</SubmitButton>
      <FormAlert msg={f.error} />
      {unverified && <ResendVerification email={email} />}
    </AuthCard>
  );
}
