"use client";

import { MoreHorizontal, Pencil, Trash2, UserPlus, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { ResponsiveDialog } from "@/components/common/responsive-dialog";
import { initials } from "@/components/app-shell/types";
import { BusyLabel, useFamilyKey, useRun } from "@/components/family-forms";
import { FormActions, FormAlert } from "@/components/form-ui";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePeople, type Person, type PersonRow, type Profile } from "@/components/documents/shared";
import type { GrantB64 } from "@/lib/crypto/keys";
import { descendants, GENDERS, graph, relationError, sealProfile } from "@/lib/person";
import { cropToSquare, loadBitmap } from "@/lib/photo";
import { loadPlaces, relationLabels } from "@/lib/masters";
import { Combobox } from "@/components/people/combobox";
import { PhotoCrop } from "@/components/people/photo-crop";
import { can, type Role } from "@/lib/rbac";
import { DEMO } from "@/lib/demo";
import { createPerson, deletePerson, updatePerson } from "@/server/actions/documents";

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
                            <Avatar>{p.p?.photo && <AvatarImage src={p.p.photo} alt="" />}<AvatarFallback>{p.p ? initials(p.p.name) : "?"}</AvatarFallback></Avatar>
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
                                    {!DEMO && <DropdownMenuItem variant="destructive" onSelect={() => setDel(p)}><Trash2 aria-hidden />{f.t("people.delete")}</DropdownMenuItem>}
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
      {edit && key && <PersonDialog familyId={familyId} vaultKey={key} people={decrypted ?? []} person={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      <ConfirmDialog open={del !== null} onOpenChange={(o) => { if (!o) setDel(null); }} destructive
        title={f.t("people.delete")} description={f.t("people.deleteConfirm")} confirmLabel={f.t("people.delete")} cancelLabel={f.t("cancel")}
        onConfirm={() => del && void f.run(() => deletePerson({ familyId, id: del.id }), { ok: tf("people.deleted"), toastError: true })} />
    </div>
  );
}


const RASTER_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif";

/** Checkbox list as a multi-select: native inputs, ≥44px rows, keyboard + screen reader for free. */
function PickList({ id, legend, hint, options, value, max, onChange }: {
  id: string; legend: string; hint: string; options: Person[]; value: string[]; max: number; onChange: (v: string[]) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1" aria-describedby={`${id}-hint`}>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">{hint}</p>
      {options.length === 0 ? <p className="text-sm text-muted-foreground">—</p> : options.map((o) => {
        const on = value.includes(o.id);
        return (
          <label key={o.id} className="flex min-h-11 cursor-pointer items-center gap-3 has-disabled:cursor-not-allowed has-disabled:opacity-50">
            <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={on} disabled={!on && value.length >= max}
              onChange={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])} />
            <span className="truncate text-sm">{o.p!.name}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

export function PersonDialog({ familyId, vaultKey, people, person, onClose }: {
  familyId: string; vaultKey: CryptoKey; people: Person[]; person: Person | null; onClose: () => void;
}) {
  const f = useRun("Docs");
  const tf = useTranslations("Family");
  const p = person?.p;
  const [id] = useState(() => person?.id ?? crypto.randomUUID()); // bound into the AAD before the server sees it (risk i)
  const g = useMemo(() => graph(people), [people]);
  const desc = useMemo(() => descendants(people, id), [people, id]);
  const initialSpouses = useMemo(() => g.spouses.get(id) ?? [], [g, id]);
  const [parents, setParents] = useState<string[]>(() => g.parents.get(id) ?? []);
  const [spouses, setSpouses] = useState<string[]>(initialSpouses);
  const [photo, setPhoto] = useState(p?.photo);
  const [photoErr, setPhotoErr] = useState("");
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [places, setPlaces] = useState<readonly string[]>([]);
  const locale = useLocale();
  const relations = useMemo(() => relationLabels(locale), [locale]);
  useEffect(() => { void loadPlaces().then(setPlaces); }, []);
  useEffect(() => () => bitmap?.close(), [bitmap]);
  const live = people.filter((x) => !x.deleted && x.p && x.id !== id);
  const relErr = relationError(people, id, { parents, spouses });
  const relMsg = relErr ? f.t(`people.relErrors.${relErr}`) : "";

  const onPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoErr("");
    try { setBitmap(await loadBitmap(file)); } catch { setPhotoErr(f.t("people.photoInvalid")); }
  };
  const applyCrop = (c: { x: number; y: number; size: number }) => {
    if (!bitmap) return;
    try { setPhoto(cropToSquare(bitmap, c)); } catch (err) {
      setPhotoErr(f.t(err instanceof Error && err.message === "TOO_BIG" ? "people.photoTooBig" : "people.photoInvalid"));
    }
    setBitmap(null);
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (relErr) return; // inline message already shown; never call the server
    const fd = new FormData(e.currentTarget);
    const o = (k: string) => txt(fd, k) || undefined;
    const profile: Profile = {
      name: txt(fd, "name"), relation: o("relation"), gender: (o("gender") as Profile["gender"]), birthDate: o("birthDate"),
      birthPlace: o("birthPlace"), deathDate: o("deathDate"), notes: o("notes"), photo,
      parents: parents.length ? parents : undefined, spouses: spouses.length ? spouses : undefined,
    };
    if (profile.birthDate && profile.deathDate && profile.deathDate < profile.birthDate) { f.setError(f.t("people.deathBeforeBirth")); return; }
    void f.run(async () => {
      const r = await (person ? updatePerson : createPerson)({ familyId, id, profile: await sealProfile(vaultKey, id, profile) });
      if ("error" in r) return r;
      // ponytail: a removed spouse link may live on the other profile (single-writer), so re-save that profile without us.
      // Two non-atomic calls: if the second fails the link survives and shows again; the user just retries. Batch action if this bites.
      for (const other of people.filter((x) => initialSpouses.includes(x.id) && !spouses.includes(x.id) && x.p?.spouses?.includes(id))) {
        const q = { ...other.p!, spouses: other.p!.spouses!.filter((s) => s !== id) };
        const r2 = await updatePerson({ familyId, id: other.id, profile: await sealProfile(vaultKey, other.id, q) });
        if ("error" in r2) return r2;
      }
      onClose();
      return r;
    }, { ok: tf(person ? "people.saved" : "people.added") });
  };

  return (
    <ResponsiveDialog open onOpenChange={(o) => { if (!o) onClose(); }} title={person ? f.t("people.edit") : f.t("people.add")} description={f.t("people.addHint")}>
      {bitmap ? (
        <PhotoCrop bitmap={bitmap} onApply={applyCrop} onCancel={() => setBitmap(null)}
          labels={{ title: f.t("people.crop.title"), hint: f.t("people.crop.hint"), zoom: f.t("people.crop.zoom"), apply: f.t("people.crop.apply"), cancel: f.t("people.crop.cancel") }} />
      ) : (
      <form onSubmit={onSubmit} className="flex flex-col gap-6">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="person-name">{f.t("fields.name")}</FieldLabel>
            <Input id="person-name" name="name" required maxLength={100} defaultValue={p?.name} placeholder={f.t("placeholders.name")} autoComplete="off" />
          </Field>
          <div className="flex items-center gap-4">
            <Avatar size="lg" className="size-16">{photo && <AvatarImage src={photo} alt={f.t("fields.photo")} />}<AvatarFallback>{p ? initials(p.name) : "?"}</AvatarFallback></Avatar>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <FieldLabel htmlFor="person-photo">{f.t("fields.photo")}</FieldLabel>
              <Input id="person-photo" type="file" accept={RASTER_ACCEPT} onChange={(e) => void onPhoto(e)} aria-describedby="person-photo-hint" />
              <p id="person-photo-hint" className="text-sm text-muted-foreground">{photoErr || f.t("hints.photo")}</p>
              {photo && <Button type="button" variant="outline" className="self-start" onClick={() => setPhoto(undefined)}>{f.t("people.photoRemove")}</Button>}
            </div>
          </div>
          <Field>
            <FieldLabel htmlFor="person-relation">{f.t("fields.relation")}</FieldLabel>
            <Combobox id="person-relation" name="relation" options={relations} maxLength={50} defaultValue={p?.relation} placeholder={f.t("placeholders.relation")}
              searchLabel={f.t("combobox.search")} freeLabel={(v) => f.t("combobox.use", { value: v })} describedBy="person-relation-hint" />
            <FieldDescription id="person-relation-hint">{f.t("hints.relation")}</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="person-gender">{f.t("fields.gender")}</FieldLabel>
            <Select id="person-gender" name="gender" defaultValue={p?.gender ?? ""}>
              <option value="">{f.t("genders.unset")}</option>
              {GENDERS.map((x) => <option key={x} value={x}>{f.t(`genders.${x}`)}</option>)}
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="person-birth">{f.t("fields.birthDate")}</FieldLabel>
            <Input id="person-birth" name="birthDate" type="date" defaultValue={p?.birthDate} aria-describedby="person-birth-hint" />
            <FieldDescription id="person-birth-hint">{f.t("hints.optional")}</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="person-birthplace">{f.t("fields.birthPlace")}</FieldLabel>
            <Combobox id="person-birthplace" name="birthPlace" options={places} maxLength={100} defaultValue={p?.birthPlace} placeholder={f.t("placeholders.birthPlace")}
              searchLabel={f.t("combobox.search")} freeLabel={(v) => f.t("combobox.use", { value: v })} />
          </Field>
          <Field>
            <FieldLabel htmlFor="person-death">{f.t("fields.deathDate")}</FieldLabel>
            <Input id="person-death" name="deathDate" type="date" defaultValue={p?.deathDate} aria-describedby="person-death-hint" />
            <FieldDescription id="person-death-hint">{f.t("hints.optional")}</FieldDescription>
          </Field>
          <PickList id="person-parents" legend={f.t("fields.parents")} hint={f.t("hints.parents")} max={2} value={parents} onChange={setParents}
            options={live.filter((x) => !desc.has(x.id) || parents.includes(x.id))} />
          <PickList id="person-spouses" legend={f.t("fields.spouses")} hint={f.t("hints.spouses")} max={4} value={spouses} onChange={setSpouses} options={live} />
          <p role="alert" className="text-sm text-destructive empty:hidden">{relMsg}</p>
          <Field>
            <FieldLabel htmlFor="person-notes">{f.t("fields.notes")}</FieldLabel>
            <Textarea id="person-notes" name="notes" rows={3} maxLength={1000} defaultValue={p?.notes} aria-describedby="person-notes-hint" />
            <FieldDescription id="person-notes-hint">{f.t("hints.notes")}</FieldDescription>
          </Field>
        </FieldGroup>
        <FormAlert msg={f.error} />
        <FormActions className="md:justify-end"><Button type="submit" disabled={f.busy || !!relErr}><BusyLabel busy={f.busy}>{person ? f.t("people.save") : f.t("people.add")}</BusyLabel></Button></FormActions>
      </form>
      )}
    </ResponsiveDialog>
  );
}
