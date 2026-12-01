"use client";

import { Check, Copy, Crown, KeyRound, LogOut, MailPlus, MoreHorizontal, UserMinus } from "lucide-react";
import { useLocale } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { ResponsiveDialog } from "@/components/common/responsive-dialog";
import { FamilyFields } from "@/components/family/create-family";
import {
  BusyLabel, ConfirmCheck, Fingerprint, RoleSelect, useFamilyKey, useMyFingerprint, useRun, vaultOrThrow,
} from "@/components/family-forms";
import { initials } from "@/components/app-shell/types";
import { FormActions, FormAlert } from "@/components/form-ui";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fromBase64, toBase64 } from "@/lib/crypto/codec";
import { fingerprint, grantVaultKey, type GrantB64 } from "@/lib/crypto/keys";
import { can, canAssignRole, roleChangeError, ROLES, transferError, type Role } from "@/lib/rbac";
import { DEMO } from "@/lib/demo";
import {
  changeRole, createInvitation, grantFamilyKey, removeMember, resendInvitation, revokeInvitation, transferOwnership, updateFamily,
} from "@/server/actions/family";

type Member = {
  userId: string; name: string; email: string; role: Role; status: "pending_key" | "active"; hasKeys: boolean;
  publicKey: string | null; signingPublicKey: string | null;
};
type Invite = { id: string; email: string; role: Role; expiresAt: string; expired: boolean; daysLeft: number };
type Sent = { email: string; link: string; emailed: boolean; emailError?: "not_configured" | "rejected" | "network" };
type Props = {
  family: { id: string; name: string; require2fa: boolean };
  me: { userId: string; role: Role; status: "pending_key" | "active" };
  members: Member[];
  invites: Invite[];
  myGrant: GrantB64 | null;
};
type Dlg = { kind: "grant" | "transfer" | "remove" | "leave"; m: Member } | null;

export function FamilyPage({ family, me, members, invites, myGrant }: Props) {
  const f = useRun();
  const vk = useFamilyKey(family.id, me.status === "active" ? myGrant : null);
  const [inviteOpen, setInviteOpen] = useState(false);
  if (me.status === "pending_key") return <PendingKey name={family.name} familyId={family.id} userId={me.userId} />;
  const canInvite = !DEMO && can(me.role, "member.invite");
  const pending = members.filter((m) => m.status === "pending_key").length;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={family.name} description={f.t("members.intro")}
        actions={canInvite && <Button onClick={() => setInviteOpen(true)}><MailPlus data-icon="inline-start" aria-hidden />{f.t("invites.new")}</Button>} />
      {canInvite && <InviteDialog familyId={family.id} myRole={me.role} open={inviteOpen} onOpenChange={setInviteOpen} />}
      {vk.gate}
      <Tabs defaultValue="members">
        <TabsList>
          <TabsTrigger value="members">
            {f.t("tabs.members")}
            {pending > 0 && <Badge variant="warning" aria-label={f.t("members.pendingCount", { count: pending })}>{pending}</Badge>}
          </TabsTrigger>
          {canInvite && <TabsTrigger value="invites">{f.t("tabs.invites")}{invites.length > 0 && <Badge>{invites.length}</Badge>}</TabsTrigger>}
          <TabsTrigger value="settings">{f.t("tabs.settings")}</TabsTrigger>
        </TabsList>
        <TabsContent value="members">
          <MembersTable family={family} me={me} members={members} myGrant={myGrant} vaultKey={vk.key} />
        </TabsContent>
        {canInvite && (
          <TabsContent value="invites">
            <InvitesTable familyId={family.id} myRole={me.role} invites={invites} onInvite={() => setInviteOpen(true)} />
          </TabsContent>
        )}
        <TabsContent value="settings" className="flex flex-col gap-6">
          {!DEMO && can(me.role, "family.settings") && <SettingsCard family={family} />}
          {!DEMO && <LeaveCard familyId={family.id} userId={me.userId} />}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function MembersTable({ family, me, members, myGrant, vaultKey }: Omit<Props, "invites"> & { vaultKey: CryptoKey | null }) {
  const f = useRun();
  const locale = useLocale();
  const myFp = useMyFingerprint();
  const [dlg, setDlg] = useState<Dlg>(null);
  const close = (o: boolean) => { if (!o) setDlg(null); };
  const self = (m: Member) => m.userId === me.userId;
  const removable = (m: Member) => !DEMO && !self(m) && can(me.role, "member.remove") && (m.role !== "owner" || me.role === "owner");
  const assignable = (m: Member) => DEMO ? [] : ROLES.filter((r) => !roleChangeError(me.role, m.role, r, self(m)));
  const grantable = (m: Member) => vaultKey !== null && can(me.role, "member.grant") && m.status === "pending_key";
  const setRole = (m: Member, role: Role) =>
    void f.run(() => changeRole({ familyId: family.id, userId: m.userId, role }), { ok: f.t("members.roleChanged", { name: m.name }), toastError: true });
  const remove = (m: Member) => void f.run(async () => {
    const r = await removeMember({ familyId: family.id, userId: m.userId });
    if (!("error" in r) && self(m)) f.router.push(`/${locale}/family`);
    return r;
  }, { ok: f.t(self(m) ? "members.left" : "members.removed"), toastError: true });
  const transfer = (m: Member) =>
    void f.run(() => transferOwnership({ familyId: family.id, userId: m.userId }), { ok: f.t("members.transferred", { name: m.name }), toastError: true });
  return (
    <Card>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{f.t("columns.member")}</TableHead>
              <TableHead>{f.t("columns.role")}</TableHead>
              <TableHead className="max-sm:hidden">{f.t("columns.status")}</TableHead>
              <TableHead className="w-12"><span className="sr-only">{f.t("columns.actions")}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((m) => {
              const roles = assignable(m);
              const canTransfer = !DEMO && !transferError(me.role, m, self(m));
              const actions = grantable(m) || canTransfer || removable(m) || (!DEMO && self(m));
              return (
                <TableRow key={m.userId}>
                  <TableCell>
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar><AvatarFallback>{initials(m.name)}</AvatarFallback></Avatar>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{m.name}{self(m) && <span className="font-normal text-muted-foreground"> ({f.t("members.you")})</span>}</span>
                        <span className="truncate text-muted-foreground">{m.email}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {roles.length > 0
                      ? <RoleSelect id={`role-${m.userId}`} size="sm" label={f.t("members.roleLabel", { name: m.name })} roles={roles} value={m.role} disabled={f.busy}
                          onValueChange={(r) => { if (r !== m.role) setRole(m, r); }} />
                      : <Badge variant="brand">{f.t(`roles.${m.role}`)}</Badge>}
                  </TableCell>
                  <TableCell className="max-sm:hidden">
                    <Badge variant={m.status === "active" ? "success" : "warning"}>{f.t(`status.${m.status}`)}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {actions && (
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" disabled={f.busy} aria-label={f.t("members.actions", { name: m.name })}><MoreHorizontal aria-hidden /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuGroup>
                            {grantable(m) && <DropdownMenuItem onSelect={() => setDlg({ kind: "grant", m })}><KeyRound aria-hidden />{f.t("grant.submit")}</DropdownMenuItem>}
                            {canTransfer && <DropdownMenuItem onSelect={() => setDlg({ kind: "transfer", m })}><Crown aria-hidden />{f.t("members.transfer")}</DropdownMenuItem>}
                          </DropdownMenuGroup>
                          {(removable(m) || self(m)) && (grantable(m) || canTransfer) && <DropdownMenuSeparator />}
                          <DropdownMenuGroup>
                            {removable(m) && <DropdownMenuItem variant="destructive" onSelect={() => setDlg({ kind: "remove", m })}><UserMinus aria-hidden />{f.t("members.remove")}</DropdownMenuItem>}
                            {self(m) && <DropdownMenuItem variant="destructive" onSelect={() => setDlg({ kind: "leave", m })}><LogOut aria-hidden />{f.t("members.leave")}</DropdownMenuItem>}
                          </DropdownMenuGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <FormAlert msg={f.error} />
      </CardContent>
      <CardFooter className="flex-col items-start gap-2 border-t">
        <p className="text-sm text-muted-foreground">{f.t("members.myFingerprint")}</p>
        <Fingerprint value={myFp} />
      </CardFooter>
      {dlg?.kind === "grant" && <GrantDialog familyId={family.id} member={dlg.m} myGrant={myGrant} onOpenChange={close} />}
      <ConfirmDialog open={dlg?.kind === "transfer"} onOpenChange={close} title={f.t("members.transfer")}
        description={dlg ? f.t("members.transferConfirm", { name: dlg.m.name }) : undefined}
        confirmLabel={f.t("members.transfer")} cancelLabel={f.t("cancel")} onConfirm={() => dlg && transfer(dlg.m)} />
      <ConfirmDialog open={dlg?.kind === "remove" || dlg?.kind === "leave"} onOpenChange={close} destructive
        title={dlg?.kind === "leave" ? f.t("members.leave") : f.t("members.removeTitle", { name: dlg?.m.name ?? "" })}
        description={f.t(dlg?.kind === "leave" ? "members.leaveConfirm" : "members.removeConfirm")}
        confirmLabel={dlg?.kind === "leave" ? f.t("members.leave") : f.t("members.remove")} cancelLabel={f.t("cancel")}
        onConfirm={() => dlg && remove(dlg.m)} />
    </Card>
  );
}

/**
 * Risk h: the server supplies the member's public key. The granter must compare this fingerprint with the one the
 * member reads from their own unlocked vault (in person / phone) before anything is wrapped to it.
 */
function GrantDialog({ familyId, member, myGrant, onOpenChange }: { familyId: string; member: Member; myGrant: GrantB64 | null; onOpenChange: (o: boolean) => void }) {
  const f = useRun();
  const [fp, setFp] = useState("");
  const [ok, setOk] = useState(false);
  const { publicKey, signingPublicKey } = member;
  useEffect(() => {
    if (publicKey && signingPublicKey) void fingerprint(fromBase64(publicKey), fromBase64(signingPublicKey)).then(setFp);
  }, [publicKey, signingPublicKey]);
  const why = !publicKey ? "grant.noVault" : !signingPublicKey ? "grant.noSigningKey" : !myGrant ? "grant.noOwnGrant" : null;
  const grant = () => f.run(async () => {
    if (!publicKey || !signingPublicKey || !myGrant) throw new Error("unreachable");
    const spki = fromBase64(publicKey), sspki = fromBase64(signingPublicKey);
    if ((await fingerprint(spki, sspki)) !== fp) throw new Error("key changed"); // what was shown is what gets wrapped to
    const g = await grantVaultKey(vaultOrThrow(), familyId, myGrant, spki);
    const r = await grantFamilyKey({
      familyId, userId: member.userId, keyVersion: myGrant.keyVersion, publicKey, signingPublicKey,
      wrappedVaultKey: toBase64(g.wrapped), signature: toBase64(g.signature),
    });
    if (!("error" in r)) onOpenChange(false);
    return r;
  }, { ok: f.t("grant.done", { name: member.name }) });
  return (
    <ResponsiveDialog open onOpenChange={onOpenChange} title={f.t("grant.title")} description={why ? undefined : f.t("grant.intro")}>
      <div className="flex flex-col gap-4">
        <p className="text-sm font-medium">{member.name} <span className="font-normal text-muted-foreground">({member.email})</span></p>
        {why ? <p className="text-sm text-muted-foreground">{member.name}: {f.t(why)}</p> : (
          <>
            <Fingerprint value={fp} />
            <ConfirmCheck id={`fp-${member.userId}`} label={f.t("grant.confirm", { name: member.name })} checked={ok} onChange={setOk} />
            <FormAlert msg={f.error} />
            <FormActions className="md:justify-end">
              <Button disabled={!ok || !fp || f.busy} onClick={() => void grant()}>
                <KeyRound data-icon="inline-start" aria-hidden /><BusyLabel busy={f.busy}>{f.t("grant.submit")}</BusyLabel>
              </Button>
            </FormActions>
          </>
        )}
      </div>
    </ResponsiveDialog>
  );
}

function InviteDialog({ familyId, myRole, open, onOpenChange }: { familyId: string; myRole: Role; open: boolean; onOpenChange: (o: boolean) => void }) {
  const f = useRun();
  const locale = useLocale();
  const roles = ROLES.filter((r) => canAssignRole(myRole, r));
  const [role, setRole] = useState<Role>("viewer");
  const [sent, setSent] = useState<Sent | null>(null);
  const setOpen = (o: boolean) => { if (!o) { setSent(null); f.setError(""); setRole("viewer"); } onOpenChange(o); };
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    void f.run(async () => {
      const r = await createInvitation({ familyId, email, role, locale });
      if (!("error" in r)) setSent({ email, ...r });
      return r;
    });
  };
  return (
    <ResponsiveDialog open={open} onOpenChange={setOpen} title={f.t("invites.new")} description={f.t("invites.intro")}>
      {sent ? (
        <div className="flex flex-col gap-4">
          <SentLink sent={sent} />
          <FormActions className="md:justify-end">
            <Button variant="outline" onClick={() => setSent(null)}>{f.t("invites.another")}</Button>
            <Button onClick={() => setOpen(false)}>{f.t("done")}</Button>
          </FormActions>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-6">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="invite-email">{f.t("fields.email")}</FieldLabel>
              <Input id="invite-email" name="email" type="email" required maxLength={254} autoComplete="off" placeholder="nama@email.com" aria-describedby="invite-email-hint" />
              <FieldDescription id="invite-email-hint">{f.t("invites.emailHint")}</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="invite-role">{f.t("fields.role")}</FieldLabel>
              <RoleSelect id="invite-role" roles={roles} value={role} onValueChange={setRole} />
              <FieldDescription>{f.t("invites.roleHint")}</FieldDescription>
            </Field>
          </FieldGroup>
          <FormAlert msg={f.error} />
          <FormActions className="md:justify-end"><Button type="submit" disabled={f.busy}><BusyLabel busy={f.busy}>{f.t("invites.submit")}</BusyLabel></Button></FormActions>
        </form>
      )}
    </ResponsiveDialog>
  );
}

/** Delivery status + copyable link, shared by the invite and resend dialogs. */
function SentLink({ sent }: { sent: Sent }) {
  const f = useRun();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(sent.link); setCopied(true); } catch { /* clipboard blocked: field stays selectable */ }
  };
  const status = sent.emailed ? f.t("invites.sentTo", { email: sent.email }) : f.t("invites.notEmailed", { email: sent.email });
  return (
    <>
      <p role="status" className="text-sm">{status}</p>
      {!sent.emailed && sent.emailError && <p className="text-sm text-muted-foreground">{f.t(`invites.emailError.${sent.emailError}`)}</p>}
      <Field>
        <FieldLabel htmlFor="invite-link">{f.t("invites.link")}</FieldLabel>
        <div className="flex gap-2">
          <Input id="invite-link" readOnly value={sent.link} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
          <Button type="button" variant="outline" size="icon" onClick={copy} aria-label={f.t("invites.copy")}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          </Button>
        </div>
        <FieldDescription aria-live="polite">{copied ? f.t("invites.copied") : f.t("invites.linkHint", { email: sent.email })}</FieldDescription>
      </Field>
    </>
  );
}

function InvitesTable({ familyId, myRole, invites, onInvite }: { familyId: string; myRole: Role; invites: Invite[]; onInvite: () => void }) {
  const f = useRun();
  const locale = useLocale();
  const [revoke, setRevoke] = useState<Invite | null>(null);
  const [resent, setResent] = useState<Sent | null>(null);
  const resend = (i: Invite) => void f.run(async () => {
    const r = await resendInvitation({ familyId, invitationId: i.id, locale });
    if (!("error" in r)) setResent({ email: i.email, ...r });
    return r;
  }, { toastError: true });
  if (invites.length === 0) {
    return (
      <Card><CardContent>
        <EmptyState icon={MailPlus} title={f.t("invites.empty")} description={f.t("invites.intro")}
          action={!DEMO && <Button variant="outline" onClick={onInvite}>{f.t("invites.new")}</Button>} />
      </CardContent></Card>
    );
  }
  return (
    <Card>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{f.t("fields.email")}</TableHead>
              <TableHead>{f.t("columns.role")}</TableHead>
              <TableHead className="max-sm:hidden">{f.t("columns.expires")}</TableHead>
              <TableHead className="w-12"><span className="sr-only">{f.t("columns.actions")}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invites.map((i) => (
              <TableRow key={i.id}>
                <TableCell className="max-w-48 truncate font-medium">{i.email}</TableCell>
                <TableCell><Badge variant="brand">{f.t(`roles.${i.role}`)}</Badge></TableCell>
                <TableCell className="max-sm:hidden">
                  {i.expired ? <Badge variant="destructive">{f.t("invites.expired")}</Badge>
                    : <time dateTime={i.expiresAt} title={new Date(i.expiresAt).toLocaleString(locale)} className="text-muted-foreground">{f.t("invites.expiresIn", { days: i.daysLeft })}</time>}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  {!DEMO && canAssignRole(myRole, i.role) && (
                    <Button variant="ghost" size="sm" disabled={f.busy} onClick={() => resend(i)} aria-label={f.t("invites.resendFor", { email: i.email })}>{f.t("invites.resend")}</Button>
                  )}
                  {!DEMO && <Button variant="ghost" size="sm" disabled={f.busy} onClick={() => setRevoke(i)} aria-label={f.t("invites.revokeFor", { email: i.email })}>{f.t("invites.revoke")}</Button>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <FormAlert msg={f.error} />
      </CardContent>
      <ConfirmDialog open={revoke !== null} onOpenChange={(o) => { if (!o) setRevoke(null); }} destructive
        title={f.t("invites.revoke")} description={revoke ? f.t("invites.revokeConfirm", { email: revoke.email }) : undefined}
        confirmLabel={f.t("invites.revoke")} cancelLabel={f.t("cancel")}
        onConfirm={() => revoke && void f.run(() => revokeInvitation({ familyId, invitationId: revoke.id }), { ok: f.t("invites.revoked"), toastError: true })} />
      <ResponsiveDialog open={resent !== null} onOpenChange={(o) => { if (!o) setResent(null); }} title={f.t("invites.resent")} description={f.t("invites.resentIntro")}>
        {resent && (
          <div className="flex flex-col gap-4">
            <SentLink sent={resent} />
            <FormActions className="md:justify-end"><Button onClick={() => setResent(null)}>{f.t("done")}</Button></FormActions>
          </div>
        )}
      </ResponsiveDialog>
    </Card>
  );
}

function SettingsCard({ family }: { family: Props["family"] }) {
  const f = useRun();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    void f.run(() => updateFamily({ familyId: family.id, name: String(fd.get("name") ?? ""), require2fa: fd.get("require2fa") === "on" }),
      { ok: f.t("settings.saved") });
  };
  return (
    <Card>
      <form onSubmit={onSubmit} className="flex flex-col gap-6">
        <CardHeader>
          <CardTitle>{f.t("settings.title")}</CardTitle>
          <CardDescription>{f.t("settings.intro")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FamilyFields prefix="family-settings" name={family.name} require2fa={family.require2fa} />
          <FormAlert msg={f.error} />
        </CardContent>
        <CardFooter className="border-t">
          <Button type="submit" disabled={f.busy}><BusyLabel busy={f.busy}>{f.t("settings.submit")}</BusyLabel></Button>
        </CardFooter>
      </form>
    </Card>
  );
}

/** Leave confirm + action; used by the settings tab and the pending-key screen. */
function LeaveButton({ familyId, userId, variant = "destructive" }: { familyId: string; userId: string; variant?: "destructive" | "outline" }) {
  const f = useRun();
  const locale = useLocale();
  const leave = () => void f.run(async () => {
    const r = await removeMember({ familyId, userId });
    if (!("error" in r)) f.router.push(`/${locale}/family`);
    return r;
  }, { ok: f.t("members.left"), toastError: true });
  return (
    <ConfirmDialog destructive title={f.t("members.leave")} description={f.t("members.leaveConfirm")}
      confirmLabel={f.t("members.leave")} cancelLabel={f.t("cancel")} onConfirm={leave}
      trigger={<Button variant={variant} disabled={f.busy}><LogOut data-icon="inline-start" aria-hidden />{f.t("members.leave")}</Button>} />
  );
}

function LeaveCard({ familyId, userId }: { familyId: string; userId: string }) {
  const f = useRun();
  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="text-destructive">{f.t("leave.title")}</CardTitle>
        <CardDescription>{f.t("leave.hint")}</CardDescription>
      </CardHeader>
      <CardFooter><LeaveButton familyId={familyId} userId={userId} /></CardFooter>
    </Card>
  );
}

/** Member's view while waiting. Their own fingerprint is trustworthy: the private key only unlocks if public_key matches. */
function PendingKey({ name, familyId, userId }: { name: string; familyId: string; userId: string }) {
  const f = useRun();
  const fp = useMyFingerprint();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={name} />
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>{f.t("grant.title")}</CardTitle>
          <CardDescription>{f.t("pending.intro")}</CardDescription>
        </CardHeader>
        <CardContent><Fingerprint value={fp} /></CardContent>
        <CardFooter><LeaveButton familyId={familyId} userId={userId} variant="outline" /></CardFooter>
      </Card>
    </div>
  );
}
