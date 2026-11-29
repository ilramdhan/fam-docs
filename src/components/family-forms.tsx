"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { fromBase64, toBase64 } from "@/lib/crypto/codec";
import { fingerprint, grantVaultKey, newVaultKey } from "@/lib/crypto/keys";
import { getVault } from "@/lib/crypto/session";
import { ResendVerification } from "@/components/settings-forms";
import { can, canAssignRole, ROLES, type Role } from "@/lib/rbac";
import {
  acceptInvitation, createFamily, createInvitation, grantFamilyKey, removeMember, revokeInvitation, updateFamily,
} from "@/server/actions/family";

type Res = { ok: true } | { error: string };

/** Busy flag + one translated error line (server codes map to Family.errors.*). */
function useRun() {
  const t = useTranslations("Family");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<Res | void>) => {
    setBusy(true); setError("");
    try {
      const r = await fn();
      if (r && "error" in r) setError(t.has(`errors.${r.error}`) ? t(`errors.${r.error}`) : t("errors.GENERIC"));
      else router.refresh(); // re-render server data; router navigation keeps the in-memory vault
    } catch { setError(t("errors.GENERIC")); } finally { setBusy(false); }
  };
  return { t, busy, error, run, router };
}

const Alert = ({ msg }: { msg: string }) => <p role="alert" aria-live="assertive" className="min-h-5 text-sm text-destructive">{msg}</p>;
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-3 rounded-2xl border p-4">
    <h2 className="font-medium">{title}</h2>
    {children}
  </section>
);
const val = (e: FormEvent<HTMLFormElement>, k: string) => String(new FormData(e.currentTarget).get(k) ?? "");
const vaultOrThrow = () => { const v = getVault(); if (!v) throw new Error("locked"); return v; };

function RoleSelect({ id, roles, defaultValue }: { id: string; roles: readonly Role[]; defaultValue?: Role }) {
  const t = useTranslations("Family");
  return (
    <select id={id} name={id} defaultValue={defaultValue ?? roles.at(-1)}
      className="h-9 rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50">
      {roles.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
    </select>
  );
}

function Check({ id, label, ...p }: { id: string; label: string } & React.ComponentProps<"input">) {
  return (
    <div className="flex items-start gap-2">
      <input id={id} name={id} type="checkbox" className="mt-0.5 size-4" {...p} />
      <Label htmlFor={id} className="leading-snug font-normal">{label}</Label>
    </div>
  );
}

export function FamilyList({ items }: { items: { id: string; name: string; role: Role; status: string }[] }) {
  const f = useRun();
  const locale = useLocale();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = val(e, "name"), require2fa = val(e, "require2fa") === "on";
    void f.run(async () => {
      const id = crypto.randomUUID(); // must exist before wrapping: it is bound into the OAEP label
      const { wrapped } = await newVaultKey(vaultOrThrow().publicKey, id, 1);
      const r = await createFamily({ id, name, require2fa, wrappedVaultKey: toBase64(wrapped) });
      if ("error" in r) return r;
      f.router.push(`/${locale}/family/${r.id}`);
    });
  };
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{f.t("list.title")}</h1>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">{f.t("list.empty")}</p> : (
        <ul className="flex flex-col gap-2">
          {items.map((x) => (
            <li key={x.id}>
              <Link href={`/${locale}/family/${x.id}`} className="flex justify-between rounded-xl border p-3 hover:bg-accent">
                <span className="font-medium">{x.name}</span>
                <span className="text-sm text-muted-foreground">{f.t(`roles.${x.role}`)}{x.status === "pending_key" ? ` · ${f.t("status.pending_key")}` : ""}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Section title={f.t("create.title")}>
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <Label htmlFor="name">{f.t("fields.name")}</Label>
          <Input id="name" name="name" required maxLength={100} />
          <Check id="require2fa" label={f.t("fields.require2fa")} defaultChecked={false} />
          <Button type="submit" disabled={f.busy}>{f.busy ? f.t("busy") : f.t("create.submit")}</Button>
          <Alert msg={f.error} />
        </form>
      </Section>
    </div>
  );
}

type Member = { userId: string; name: string; email: string; role: Role; status: "pending_key" | "active"; hasKeys: boolean; publicKey: string | null };
type Props = {
  family: { id: string; name: string; require2fa: boolean };
  me: { userId: string; role: Role; status: "pending_key" | "active" };
  members: Member[];
  invites: { id: string; email: string; role: Role; expiresAt: string; expired: boolean }[];
  myGrant: { wrapped: string; keyVersion: number } | null;
};

export function FamilyPage({ family, me, members, invites, myGrant }: Props) {
  const f = useRun();
  const locale = useLocale();
  if (me.status === "pending_key") return <PendingKey name={family.name} familyId={family.id} userId={me.userId} />;
  const removable = (m: Member) => m.userId !== me.userId && can(me.role, "member.remove") && (m.role !== "owner" || me.role === "owner");
  const remove = (userId: string, self = false) => {
    if (!window.confirm(f.t(self ? "members.leaveConfirm" : "members.removeConfirm"))) return;
    void f.run(async () => {
      const r = await removeMember({ familyId: family.id, userId });
      if (!("error" in r) && self) f.router.push(`/${locale}/family`);
      return r;
    });
  };
  const pending = members.filter((m) => m.status === "pending_key");
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{family.name}</h1>
        <Link className="text-sm underline" href={`/${locale}/family`}>{f.t("list.back")}</Link>
      </div>
      <nav className="flex gap-2">
        <Button asChild><Link href={`/${locale}/family/${family.id}/documents`}>{f.t("nav.documents")}</Link></Button>
        <Button asChild variant="outline"><Link href={`/${locale}/family/${family.id}/people`}>{f.t("nav.people")}</Link></Button>
        <Button asChild variant="outline"><Link href={`/${locale}/family/${family.id}/dashboard`}>{f.t("nav.dashboard")}</Link></Button>
        {can(me.role, "audit.read") && <Button asChild variant="outline"><Link href={`/${locale}/family/${family.id}/audit`}>{f.t("nav.audit")}</Link></Button>}
      </nav>
      {can(me.role, "member.grant") && pending.length > 0 && (
        <Section title={f.t("grant.title")}>
          <p className="text-sm text-muted-foreground">{f.t("grant.intro")}</p>
          {pending.map((m) => <GrantRow key={m.userId} familyId={family.id} member={m} myGrant={myGrant} />)}
        </Section>
      )}
      <Section title={f.t("members.title")}>
        <ul className="flex flex-col divide-y">
          {members.map((m) => (
            <li key={m.userId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="flex flex-col">
                <span className="font-medium">{m.name}{m.userId === me.userId ? ` (${f.t("members.you")})` : ""}</span>
                <span className="text-xs text-muted-foreground">{m.email} · {f.t(`roles.${m.role}`)} · {f.t(`status.${m.status}`)}</span>
              </span>
              {removable(m) && <Button size="sm" variant="outline" disabled={f.busy} onClick={() => remove(m.userId)}>{f.t("members.remove")}</Button>}
            </li>
          ))}
        </ul>
        <Button size="sm" variant="ghost" className="self-start" disabled={f.busy} onClick={() => remove(me.userId, true)}>{f.t("members.leave")}</Button>
        <Alert msg={f.error} />
      </Section>
      {can(me.role, "member.invite") && <Invites familyId={family.id} myRole={me.role} invites={invites} />}
      {can(me.role, "family.settings") && <Settings family={family} />}
    </div>
  );
}

/**
 * Risk h: the server supplies the member's public key. The granter must compare this fingerprint with the one the
 * member reads from their own unlocked vault (in person / phone) before anything is wrapped to it.
 */
function GrantRow({ familyId, member, myGrant }: { familyId: string; member: Member; myGrant: Props["myGrant"] }) {
  const f = useRun();
  const [fp, setFp] = useState("");
  const [ok, setOk] = useState(false);
  useEffect(() => { if (member.publicKey) void fingerprint(fromBase64(member.publicKey)).then(setFp); }, [member.publicKey]);
  if (!member.publicKey || !myGrant) {
    return <p className="text-sm">{member.name}: <span className="text-muted-foreground">{f.t(member.publicKey ? "grant.noOwnGrant" : "grant.noVault")}</span></p>;
  }
  const grant = () => f.run(async () => {
    const spki = fromBase64(member.publicKey!);
    if ((await fingerprint(spki)) !== fp) throw new Error("key changed"); // what was shown is what gets wrapped to
    const wrapped = await grantVaultKey(vaultOrThrow().privateKey, fromBase64(myGrant.wrapped), spki, familyId, myGrant.keyVersion);
    return grantFamilyKey({ familyId, userId: member.userId, keyVersion: myGrant.keyVersion, publicKey: member.publicKey, wrappedVaultKey: toBase64(wrapped) });
  });
  const id = `fp-${member.userId}`;
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-muted/50 p-3">
      <p className="text-sm font-medium">{member.name} <span className="font-normal text-muted-foreground">({member.email})</span></p>
      <code className="font-mono text-sm tracking-wide break-all select-all">{fp}</code>
      <Check id={id} label={f.t("grant.confirm", { name: member.name })} checked={ok} onChange={(e) => setOk(e.target.checked)} />
      <Button size="sm" className="self-start" disabled={!ok || !fp || f.busy} onClick={grant}>{f.busy ? f.t("busy") : f.t("grant.submit")}</Button>
      <Alert msg={f.error} />
    </div>
  );
}

/** Member's view while waiting. Their own fingerprint is trustworthy: the private key only unlocks if public_key matches. */
function PendingKey({ name, familyId, userId }: { name: string; familyId: string; userId: string }) {
  const f = useRun();
  const locale = useLocale();
  const [fp, setFp] = useState("");
  useEffect(() => { const v = getVault(); if (v) void fingerprint(v.publicKey).then(setFp); }, []);
  const leave = () => {
    if (!window.confirm(f.t("members.leaveConfirm"))) return;
    void f.run(async () => {
      const r = await removeMember({ familyId, userId });
      if (!("error" in r)) f.router.push(`/${locale}/family`);
      return r;
    });
  };
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
      <p className="text-sm text-muted-foreground">{f.t("pending.intro")}</p>
      <code className="rounded-xl border p-3 font-mono text-sm tracking-wide break-all select-all">{fp}</code>
      <Button variant="ghost" size="sm" className="self-start" disabled={f.busy} onClick={leave}>{f.t("members.leave")}</Button>
      <Alert msg={f.error} />
    </div>
  );
}

function Invites({ familyId, myRole, invites }: { familyId: string; myRole: Role; invites: Props["invites"] }) {
  const f = useRun();
  const locale = useLocale();
  const [sent, setSent] = useState(false);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const email = val(e, "invite-email"), role = val(e, "invite-role");
    setSent(false);
    void f.run(async () => {
      const r = await createInvitation({ familyId, email, role, locale });
      if (!("error" in r)) { setSent(true); form.reset(); }
      return r;
    });
  };
  return (
    <Section title={f.t("invites.title")}>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <Label htmlFor="invite-email">{f.t("fields.email")}</Label>
        <Input id="invite-email" name="invite-email" type="email" required maxLength={254} />
        <Label htmlFor="invite-role">{f.t("fields.role")}</Label>
        <RoleSelect id="invite-role" roles={ROLES.filter((r) => canAssignRole(myRole, r))} defaultValue="viewer" />
        <Button type="submit" className="self-start" disabled={f.busy}>{f.t("invites.submit")}</Button>
        <p role="status" className="text-sm">{sent ? f.t("invites.sent") : ""}</p>
      </form>
      {invites.length > 0 && (
        <ul className="flex flex-col divide-y">
          {invites.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>{i.email} · {f.t(`roles.${i.role}`)} · {i.expired ? f.t("invites.expired") : f.t("invites.until", { date: new Date(i.expiresAt).toLocaleDateString(locale) })}</span>
              <Button size="sm" variant="outline" disabled={f.busy} onClick={() => f.run(() => revokeInvitation({ familyId, invitationId: i.id }))}>{f.t("invites.revoke")}</Button>
            </li>
          ))}
        </ul>
      )}
      <Alert msg={f.error} />
    </Section>
  );
}

function Settings({ family }: { family: Props["family"] }) {
  const f = useRun();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = val(e, "family-name"), require2fa = val(e, "family-2fa") === "on";
    void f.run(() => updateFamily({ familyId: family.id, name, require2fa }));
  };
  return (
    <Section title={f.t("settings.title")}>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <Label htmlFor="family-name">{f.t("fields.name")}</Label>
        <Input id="family-name" name="family-name" required maxLength={100} defaultValue={family.name} />
        <Check id="family-2fa" label={f.t("fields.require2fa")} defaultChecked={family.require2fa} />
        <Button type="submit" className="self-start" disabled={f.busy}>{f.t("settings.submit")}</Button>
        <Alert msg={f.error} />
      </form>
    </Section>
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
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{f.t("accept.title")}</h1>
      <p className="text-sm text-muted-foreground">{f.t("accept.intro")}</p>
      <Button onClick={accept} disabled={f.busy}>{f.t("accept.submit")}</Button>
      <Alert msg={f.error} />
      {unverified && <ResendVerification email={email} />}
    </div>
  );
}

/**
 * Minimal TOTP enrolment so require_2fa is satisfiable before the /settings page exists (Phase 9/10 can move it).
 * ponytail: shows the secret as text (no QR dependency); add a QR renderer when settings get polished.
 */
export function TwoFactorSetup() {
  const t = useTranslations("Family");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [setup, setSetup] = useState<{ secret: string; backupCodes: string[] } | null>(null);
  const go = async (fn: () => Promise<boolean>) => {
    setBusy(true); setError("");
    try { if (!(await fn())) setError(t("errors.TWO_FACTOR")); } catch { setError(t("errors.GENERIC")); } finally { setBusy(false); }
  };
  const start = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const password = val(e, "tf-password");
    void go(async () => {
      const { data } = await authClient.twoFactor.enable({ password });
      if (!data || !("totpURI" in data)) return false;
      setSetup({ secret: new URL(data.totpURI).searchParams.get("secret") ?? "", backupCodes: data.backupCodes });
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
  return (
    <Section title={t("twoFactor.title")}>
      <p className="text-sm text-muted-foreground">{t("twoFactor.intro")}</p>
      {setup ? (
        <form onSubmit={verify} className="flex flex-col gap-3">
          <p className="text-sm">{t("twoFactor.secret")}</p>
          <code className="font-mono text-sm break-all select-all">{setup.secret}</code>
          <p className="text-sm">{t("twoFactor.backup")}</p>
          <code className="font-mono text-xs break-all select-all">{setup.backupCodes.join(" ")}</code>
          <Label htmlFor="tf-code">{t("twoFactor.code")}</Label>
          <Input id="tf-code" name="tf-code" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} />
          <Button type="submit" className="self-start" disabled={busy}>{t("twoFactor.verify")}</Button>
        </form>
      ) : (
        <form onSubmit={start} className="flex flex-col gap-3">
          <Label htmlFor="tf-password">{t("twoFactor.password")}</Label>
          <Input id="tf-password" name="tf-password" type="password" required autoComplete="current-password" />
          <Button type="submit" className="self-start" disabled={busy}>{t("twoFactor.start")}</Button>
        </form>
      )}
      <Alert msg={error} />
    </Section>
  );
}
