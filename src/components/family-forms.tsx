"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fromBase64, toBase64 } from "@/lib/crypto/codec";
import { endorseGrant, fingerprint, GrantError, grantVaultKey, newVaultKey, openGrant, type GrantB64, type Me } from "@/lib/crypto/keys";
import { getVault } from "@/lib/crypto/session";
import { ResendVerification } from "@/components/settings-forms";
import { can, canAssignRole, roleChangeError, ROLES, transferError, type Role } from "@/lib/rbac";
import {
  acceptGrant, acceptInvitation, changeRole, createFamily, createInvitation, grantFamilyKey, removeMember, revokeInvitation, transferOwnership,
  updateFamily,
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
  <section className="flex flex-col gap-3 rounded-xl border p-4">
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
      className="h-11 rounded-xl border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50">
      {roles.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
    </select>
  );
}

function Check({ id, label, ...p }: { id: string; label: string } & React.ComponentProps<"input">) {
  return (
    <div className="flex items-start gap-2">
      <input id={id} name={id} type="checkbox" className="mt-3 size-5 shrink-0" {...p} />
      <Label htmlFor={id} className="min-h-11 flex-1 py-2.5 leading-snug font-normal">{label}</Label>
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
      const { wrapped, signature } = await newVaultKey(vaultOrThrow(), id, 1);
      const r = await createFamily({ id, name, require2fa, wrappedVaultKey: toBase64(wrapped), signature: toBase64(signature) });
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
              <Link href={`/${locale}/family/${x.id}`} className="flex justify-between min-h-11 items-center rounded-xl border p-3 transition-colors duration-150 hover:bg-accent">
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
          <Input id="name" name="name" required maxLength={100} aria-describedby="name-hint" />
          <p id="name-hint" className="text-xs text-muted-foreground">{f.t("create.nameHint")}</p>
          <Check id="require2fa" label={f.t("fields.require2fa")} defaultChecked={false} />
          <Button type="submit" disabled={f.busy}>{f.busy ? f.t("busy") : f.t("create.submit")}</Button>
          <Alert msg={f.error} />
        </form>
      </Section>
    </div>
  );
}

type Member = {
  userId: string; name: string; email: string; role: Role; status: "pending_key" | "active"; hasKeys: boolean;
  publicKey: string | null; signingPublicKey: string | null;
};
type Props = {
  family: { id: string; name: string; require2fa: boolean };
  me: { userId: string; role: Role; status: "pending_key" | "active" };
  members: Member[];
  invites: { id: string; email: string; role: Role; expiresAt: string; expired: boolean }[];
  myGrant: GrantB64 | null;
};

export function FamilyPage({ family, me, members, invites, myGrant }: Props) {
  const f = useRun();
  const locale = useLocale();
  const vk = useFamilyKey(family.id, me.status === "active" ? myGrant : null);
  const [myFp, setMyFp] = useState("");
  useEffect(() => { const v = getVault(); if (v) void fingerprint(v.publicKey, v.signingPublicKey).then(setMyFp); }, []);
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
  const assignable = (m: Member) => ROLES.filter((r) => !roleChangeError(me.role, m.role, r, m.userId === me.userId));
  const setRole = (e: FormEvent<HTMLFormElement>, userId: string) => {
    e.preventDefault();
    const role = val(e, `role-${userId}`);
    void f.run(() => changeRole({ familyId: family.id, userId, role }));
  };
  const transfer = (m: Member) => {
    if (!window.confirm(f.t("members.transferConfirm", { name: m.name }))) return;
    void f.run(() => transferOwnership({ familyId: family.id, userId: m.userId }));
  };
  const pending = members.filter((m) => m.status === "pending_key");
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{family.name}</h1>
        <Link className="tap text-sm underline" href={`/${locale}/family`}>{f.t("list.back")}</Link>
      </div>
      <nav className="flex gap-2">
        <Button asChild><Link href={`/${locale}/family/${family.id}/documents`}>{f.t("nav.documents")}</Link></Button>
        <Button asChild variant="outline"><Link href={`/${locale}/family/${family.id}/people`}>{f.t("nav.people")}</Link></Button>
        <Button asChild variant="outline"><Link href={`/${locale}/family/${family.id}/dashboard`}>{f.t("nav.dashboard")}</Link></Button>
        {can(me.role, "audit.read") && <Button asChild variant="outline"><Link href={`/${locale}/family/${family.id}/audit`}>{f.t("nav.audit")}</Link></Button>}
      </nav>
      {vk.gate}
      {vk.key && can(me.role, "member.grant") && pending.length > 0 && (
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
              <span className="flex flex-wrap items-center gap-2">
                {assignable(m).length > 0 && (
                  <form onSubmit={(e) => setRole(e, m.userId)} className="flex items-center gap-2">
                    <Label htmlFor={`role-${m.userId}`} className="sr-only">{f.t("members.roleLabel", { name: m.name })}</Label>
                    <RoleSelect id={`role-${m.userId}`} roles={assignable(m)} defaultValue={m.role} />
                    <Button type="submit" size="sm" variant="outline" disabled={f.busy}>{f.t("members.changeRole")}</Button>
                  </form>
                )}
                {!transferError(me.role, m, m.userId === me.userId) && <Button size="sm" variant="outline" disabled={f.busy} onClick={() => transfer(m)}>{f.t("members.transfer")}</Button>}
                {removable(m) && <Button size="sm" variant="outline" disabled={f.busy} onClick={() => remove(m.userId)}>{f.t("members.remove")}</Button>}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{f.t("members.myFingerprint")} <code className="font-mono tracking-wide break-all select-all">{myFp}</code></p>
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
  const { publicKey, signingPublicKey } = member;
  useEffect(() => {
    if (publicKey && signingPublicKey) void fingerprint(fromBase64(publicKey), fromBase64(signingPublicKey)).then(setFp);
  }, [publicKey, signingPublicKey]);
  if (!publicKey || !signingPublicKey || !myGrant) {
    const why = !publicKey ? "grant.noVault" : !signingPublicKey ? "grant.noSigningKey" : "grant.noOwnGrant";
    return <p className="text-sm">{member.name}: <span className="text-muted-foreground">{f.t(why)}</span></p>;
  }
  const grant = () => f.run(async () => {
    const spki = fromBase64(publicKey), sspki = fromBase64(signingPublicKey);
    if ((await fingerprint(spki, sspki)) !== fp) throw new Error("key changed"); // what was shown is what gets wrapped to
    const g = await grantVaultKey(vaultOrThrow(), familyId, myGrant, spki);
    return grantFamilyKey({
      familyId, userId: member.userId, keyVersion: myGrant.keyVersion, publicKey, signingPublicKey,
      wrappedVaultKey: toBase64(g.wrapped), signature: toBase64(g.signature),
    });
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
  useEffect(() => { const v = getVault(); if (v) void fingerprint(v.publicKey, v.signingPublicKey).then(setFp); }, []);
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
    <section role="alert" className="flex flex-col gap-2 rounded-xl border border-destructive p-4">
      <h2 className="font-medium text-destructive">{t("grantCheck.problemTitle")}</h2>
      <p className="text-sm">{t(`grantCheck.${code}`)}</p>
    </section>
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
    <Section title={f.t("grantCheck.title")}>
      {granter ? (
        <>
          <p className="text-sm text-muted-foreground">{f.t("grantCheck.intro", { name: granter.name })}</p>
          <code className="font-mono text-sm tracking-wide break-all select-all">{fp}</code>
          <Check id="grant-ok" label={f.t("grantCheck.confirm", { name: granter.name })} checked={ok} onChange={(e) => setOk(e.target.checked)} />
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{f.t("grantCheck.legacyIntro")}</p>
          <Check id="grant-ok" label={f.t("grantCheck.legacyConfirm")} checked={ok} onChange={(e) => setOk(e.target.checked)} />
        </>
      )}
      <Button size="sm" className="self-start" disabled={!ok || (granter !== null && !fp) || f.busy} onClick={accept}>
        {f.busy ? f.t("busy") : f.t("grantCheck.submit")}
      </Button>
      <Alert msg={f.error} />
    </Section>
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
