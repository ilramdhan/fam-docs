"use client";

import { MoreHorizontal, Pencil, Trash2, UserPlus, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { ResponsiveDialog } from "@/components/common/responsive-dialog";
import { initials } from "@/components/app-shell/types";
import { BusyLabel, useFamilyKey, useRun } from "@/components/family-forms";
import { FormActions, FormAlert } from "@/components/form-ui";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fromBase64, toBase64 } from "@/lib/crypto/codec";
import { decryptJson, encryptJson } from "@/lib/crypto/file";
import type { GrantB64 } from "@/lib/crypto/keys";
import { can, type Role } from "@/lib/rbac";
import { createPerson, deletePerson, updatePerson } from "@/server/actions/documents";

type PersonRow = { id: string; profile: string; deleted: boolean };
type Profile = { name: string; birthDate?: string; relation?: string };
type Person = PersonRow & { p: Profile | null };

/** Decrypt person profiles (null until done); unreadable ones get `p: null`. Same AAD as everywhere: `person|<id>`. */
function usePeople(key: CryptoKey | null, rows: PersonRow[]) {
  const [out, setOut] = useState<Person[] | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    void Promise.all(rows.map(async (r) => ({
      ...r, p: await decryptJson<Profile>(key, fromBase64(r.profile), `person|${r.id}`).catch(() => null),
    }))).then((x) => { if (live) setOut(x); });
    return () => { live = false; };
  }, [key, rows]);
  return out;
}

const txt = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** People page body: header + table + add/edit dialog + delete confirm. Replaces doc-forms PeopleManager. */
export function PeopleTable({ familyId, grant, rows, role, back }: {
  familyId: string; grant: GrantB64; rows: PersonRow[]; role: Role; back?: { href: string; label: string };
}) {
  const f = useRun("Docs");
  const tf = useTranslations("Family");
  const locale = useLocale();
  const { key, gate } = useFamilyKey(familyId, grant);
  const decrypted = usePeople(key, rows);
  const people = (decrypted ?? []).filter((p) => !p.deleted);
  const manage = can(role, "person.manage");
  const [edit, setEdit] = useState<Person | "new" | null>(null);
  const [del, setDel] = useState<Person | null>(null);
  const add = manage && key && <Button onClick={() => setEdit("new")}><UserPlus data-icon="inline-start" aria-hidden />{f.t("people.add")}</Button>;
  const date = (d?: string) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString(locale, { dateStyle: "medium" }) : "—");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={f.t("people.title")} description={f.t("people.intro")} back={back} actions={add || undefined} />
      {gate ?? (
        !decrypted && rows.length > 0 ? (
          <Card><CardContent className="flex flex-col gap-3">{rows.slice(0, 3).map((r) => <Skeleton key={r.id} className="h-10 w-full" />)}</CardContent></Card>
        ) : people.length === 0 ? (
          <EmptyState icon={Users} title={f.t("people.empty")} description={f.t("people.emptyHint")} action={add || undefined} />
        ) : (
          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{f.t("fields.name")}</TableHead>
                    <TableHead>{f.t("fields.relation")}</TableHead>
                    <TableHead className="max-sm:hidden">{f.t("fields.birthDate")}</TableHead>
                    {manage && <TableHead className="w-12"><span className="sr-only">{tf("people.actions")}</span></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {people.map((p) => {
                    const name = p.p?.name ?? f.t("list.locked");
                    return (
                      <TableRow key={p.id}>
                        <TableCell>
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar><AvatarFallback>{p.p ? initials(p.p.name) : "?"}</AvatarFallback></Avatar>
                            <span className="truncate font-medium">{name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{p.p?.relation || "—"}</TableCell>
                        <TableCell className="text-muted-foreground tabular-nums max-sm:hidden">{date(p.p?.birthDate)}</TableCell>
                        {manage && (
                          <TableCell className="text-right">
                            {p.p && (
                              <DropdownMenu modal={false}>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" disabled={f.busy} aria-label={tf("people.actionsFor", { name })}><MoreHorizontal aria-hidden /></Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuGroup>
                                    <DropdownMenuItem onSelect={() => setEdit(p)}><Pencil aria-hidden />{f.t("people.edit")}</DropdownMenuItem>
                                    <DropdownMenuItem variant="destructive" onSelect={() => setDel(p)}><Trash2 aria-hidden />{f.t("people.delete")}</DropdownMenuItem>
                                  </DropdownMenuGroup>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <FormAlert msg={f.error} />
            </CardContent>
          </Card>
        )
      )}
      {edit && key && <PersonDialog familyId={familyId} vaultKey={key} person={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      <ConfirmDialog open={del !== null} onOpenChange={(o) => { if (!o) setDel(null); }} destructive
        title={f.t("people.delete")} description={f.t("people.deleteConfirm")} confirmLabel={f.t("people.delete")} cancelLabel={f.t("cancel")}
        onConfirm={() => del && void f.run(() => deletePerson({ familyId, id: del.id }), { ok: tf("people.deleted"), toastError: true })} />
    </div>
  );
}

function PersonDialog({ familyId, vaultKey, person, onClose }: { familyId: string; vaultKey: CryptoKey; person: Person | null; onClose: () => void }) {
  const f = useRun("Docs");
  const tf = useTranslations("Family");
  const p = person?.p;
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const profile: Profile = {
      name: txt(fd, "name"), birthDate: txt(fd, "birthDate") || undefined, relation: txt(fd, "relation") || undefined,
    };
    void f.run(async () => {
      const id = person?.id ?? crypto.randomUUID(); // bound into the AAD before the server sees it (risk i)
      const sealed = toBase64(await encryptJson(vaultKey, profile, `person|${id}`));
      const r = await (person ? updatePerson : createPerson)({ familyId, id, profile: sealed });
      if (!("error" in r)) onClose();
      return r;
    }, { ok: tf(person ? "people.saved" : "people.added") });
  };
  return (
    <ResponsiveDialog open onOpenChange={(o) => { if (!o) onClose(); }} title={person ? f.t("people.edit") : f.t("people.add")} description={f.t("people.addHint")}>
      <form onSubmit={onSubmit} className="flex flex-col gap-6">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="person-name">{f.t("fields.name")}</FieldLabel>
            <Input id="person-name" name="name" required maxLength={100} defaultValue={p?.name} placeholder={f.t("placeholders.name")} autoComplete="off" />
          </Field>
          <Field>
            <FieldLabel htmlFor="person-relation">{f.t("fields.relation")}</FieldLabel>
            <Input id="person-relation" name="relation" maxLength={50} defaultValue={p?.relation} placeholder={f.t("placeholders.relation")} aria-describedby="person-relation-hint" autoComplete="off" />
            <FieldDescription id="person-relation-hint">{f.t("hints.relation")}</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="person-birth">{f.t("fields.birthDate")}</FieldLabel>
            <Input id="person-birth" name="birthDate" type="date" defaultValue={p?.birthDate} aria-describedby="person-birth-hint" />
            <FieldDescription id="person-birth-hint">{f.t("hints.optional")}</FieldDescription>
          </Field>
        </FieldGroup>
        <FormAlert msg={f.error} />
        <FormActions className="md:justify-end"><Button type="submit" disabled={f.busy}><BusyLabel busy={f.busy}>{person ? f.t("people.save") : f.t("people.add")}</BusyLabel></Button></FormActions>
      </form>
    </ResponsiveDialog>
  );
}
