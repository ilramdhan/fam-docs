"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useDeferredValue, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { CalendarClock, ChevronLeft, ChevronRight, Download, Eye, FilePlus2, FileText, RefreshCw, Trash2, TriangleAlert, UserPlus, Users } from "lucide-react";
import { Field, FormActions, FormAlert, FormStack, SelectField, TextareaField } from "@/components/form-ui";
import { Panel } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input, Select } from "@/components/ui/input";
import { fromBase64, toBase64, type Bytes } from "@/lib/crypto/codec";
import { decryptFile, decryptJson, encryptFile, encryptJson, newDek, unwrapDek } from "@/lib/crypto/file";
import { CATEGORIES, MAX_FILE_BYTES, MAX_FILES, MIME_TYPES, PREVIEWABLE, type Category } from "@/lib/docs";
import { can, type Role } from "@/lib/rbac";
import {
  confirmUpload, createDocument, createPerson, deleteDocument, deletePerson, downloadUrl, updateDocument, updatePerson, uploadUrl,
} from "@/server/actions/documents";
import type { DocView } from "@/server/documents";
import type { GrantB64 } from "@/lib/crypto/keys";
import { useFamilyKey } from "@/components/family-forms";

type Ctx = { familyId: string; grant: GrantB64 };
type PersonRow = { id: string; profile: string; deleted: boolean };
type Profile = { name: string; birthDate?: string; relation?: string };
type Meta = { title: string; number?: string; issuer?: string; notes?: string };
type Res = { ok: true } | { error: string };

/** Decrypt person profiles (null until done); unreadable ones get `p: null` (shown as "cannot decrypt"). */
function usePeople(key: CryptoKey | null, rows: PersonRow[]) {
  const [out, setOut] = useState<(PersonRow & { p: Profile | null })[] | null>(null);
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

function useRun() {
  const t = useTranslations("Docs");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<Res | void>, refresh = true) => {
    setBusy(true); setError("");
    try {
      const r = await fn();
      if (r && "error" in r) setError(t.has(`errors.${r.error}`) ? t(`errors.${r.error}`) : t("errors.GENERIC"));
      else if (refresh) router.refresh(); // router keeps the in-memory vault; a reload would lock it
    } catch { setError(t("errors.GENERIC")); } finally { setBusy(false); }
  };
  return { t, busy, error, run, router };
}

const Alert = FormAlert;
const Section = ({ title, description, children }: { title: string; description?: string; children: ReactNode }) => (
  <Panel title={title} description={description}>{children}</Panel>
);
const val = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (s: string) => s || undefined;
const personName = (p: { p: Profile | null }, t: (k: string) => string) => p.p?.name ?? t("list.locked");

export function bytes(n: number, locale: string) {
  const u = ["B", "KB", "MB", "GB"]; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toLocaleString(locale, { maximumFractionDigits: 1 })} ${u[i]}`;
}

// ---------- people ----------

export function PeopleManager({ ctx, rows, role }: { ctx: Ctx; rows: PersonRow[]; role: Role }) {
  const f = useRun();
  const { key, gate } = useFamilyKey(ctx.familyId, ctx.grant);
  const people = (usePeople(key, rows) ?? []).filter((p) => !p.deleted);
  const [editing, setEditing] = useState<string | null>(null);
  const manage = can(role, "person.manage");
  const save = (personId: string | null) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, fd = new FormData(form);
    const profile: Profile = { name: val(fd, "name"), birthDate: opt(val(fd, "birthDate")), relation: opt(val(fd, "relation")) };
    void f.run(async () => {
      if (!key) throw new Error("no key");
      const id = personId ?? crypto.randomUUID(); // bound into the AAD before the server sees it (risk i)
      const sealed = toBase64(await encryptJson(key, profile, `person|${id}`));
      const r = await (personId ? updatePerson : createPerson)({ familyId: ctx.familyId, id, profile: sealed });
      if (!("error" in r)) { form.reset(); setEditing(null); }
      return r;
    });
  };
  const remove = (id: string) => {
    if (window.confirm(f.t("people.deleteConfirm"))) void f.run(() => deletePerson({ familyId: ctx.familyId, id }));
  };
  const form = (p?: (typeof people)[number]) => (
    <FormStack onSubmit={save(p?.id ?? null)}>
      <Field id="name" label={f.t("fields.name")} placeholder={f.t("placeholders.name")} required maxLength={100} defaultValue={p?.p?.name} />
      <Field id="birthDate" label={f.t("fields.birthDate")} hint={f.t("hints.optional")} type="date" defaultValue={p?.p?.birthDate} />
      <Field id="relation" label={f.t("fields.relation")} hint={f.t("hints.relation")} placeholder={f.t("placeholders.relation")} maxLength={50} defaultValue={p?.p?.relation} />
      <FormActions>
        <Button type="submit" disabled={f.busy || !key}>{f.busy ? f.t("busy") : p ? f.t("people.save") : f.t("people.add")}</Button>
        {p && <Button type="button" variant="outline" disabled={f.busy} onClick={() => setEditing(null)}>{f.t("cancel")}</Button>}
      </FormActions>
    </FormStack>
  );
  if (gate) return gate;
  return (
    <div className="flex flex-col gap-6">
      {people.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon"><Users aria-hidden /></EmptyMedia>
            <EmptyTitle>{f.t("people.empty")}</EmptyTitle>
            <EmptyDescription>{f.t("people.emptyHint")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border bg-card px-5 shadow-xs">
          {people.map((p) => (
            <li key={p.id} className="flex flex-col gap-4 py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium break-words">{personName(p, f.t)}</span>
                  <span className="text-sm text-muted-foreground">{[p.p?.relation, p.p?.birthDate].filter(Boolean).join(" · ")}</span>
                </span>
                {manage && p.p && (
                  <span className="flex gap-2">
                    <Button size="sm" variant="outline" aria-expanded={editing === p.id} onClick={() => setEditing(editing === p.id ? null : p.id)}>{f.t("people.edit")}</Button>
                    <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={f.busy} onClick={() => remove(p.id)}>{f.t("people.delete")}</Button>
                  </span>
                )}
              </div>
              {editing === p.id && form(p)}
            </li>
          ))}
        </ul>
      )}
      {manage && <Section title={f.t("people.add")} description={f.t("people.addHint")}>{form()}</Section>}
      <Alert msg={f.error} />
    </div>
  );
}

// ---------- documents list ----------

type Decrypted = DocView & { meta: Meta | null };

function useDocs(key: CryptoKey | null, docs: DocView[]) {
  const [out, setOut] = useState<Decrypted[] | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    void Promise.all(docs.map(async (d) => {
      try {
        const dek = await unwrapDek(key, fromBase64(d.wrappedDek), d.id);
        return { ...d, meta: await decryptJson<Meta>(dek, fromBase64(d.encryptedMeta), `meta|${d.id}`) };
      } catch { return { ...d, meta: null }; }
    })).then((x) => { if (live) setOut(x); });
    return () => { live = false; };
  }, [key, docs]);
  return out;
}

const today = () => new Date().toISOString().slice(0, 10);

export function DocumentList({ ctx, docs, people: rows, quota, role }: {
  ctx: Ctx; docs: DocView[]; people: PersonRow[]; quota: { used: number; quota: number }; role: Role;
}) {
  const t = useTranslations("Docs");
  const locale = useLocale();
  const { key, gate } = useFamilyKey(ctx.familyId, ctx.grant);
  const people = usePeople(key, rows) ?? [];
  const list = useDocs(key, docs);
  const [q, setQ] = useState("");
  const [person, setPerson] = useState("");
  const [cat, setCat] = useState("");
  const dq = useDeferredValue(q.toLowerCase());
  const names = new Map(people.map((p) => [p.id, personName(p, t)]));
  const base = `/${locale}/family/${ctx.familyId}/documents`;
  const shown = (list ?? []).filter((d) => (!person || d.personId === person) && (!cat || d.category === cat) &&
    (!dq || [d.meta?.title, d.meta?.number, d.meta?.issuer, names.get(d.personId), t(`categories.${d.category}`)]
      .some((s) => s?.toLowerCase().includes(dq))));
  if (gate) return gate;
  const filtering = Boolean(q || person || cat);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground tabular-nums">{t("list.storage", { used: bytes(quota.used, locale), quota: bytes(quota.quota, locale) })}</p>
        {can(role, "doc.create") && <Button asChild className="max-sm:w-full"><Link href={`${base}/new`}><FilePlus2 data-icon="inline-start" aria-hidden />{t("list.new")}</Link></Button>}
      </div>
      <div role="search" className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]">
        <Input type="search" aria-label={t("list.search")} placeholder={t("list.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <Select aria-label={t("fields.person")} value={person} onChange={(e) => setPerson(e.target.value)}>
          <option value="">{t("list.allPeople")}</option>
          {people.map((p) => <option key={p.id} value={p.id}>{personName(p, t)}</option>)}
        </Select>
        <Select aria-label={t("fields.category")} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">{t("list.allCategories")}</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
        </Select>
      </div>
      {list && shown.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon"><FileText aria-hidden /></EmptyMedia>
            <EmptyTitle>{filtering ? t("list.noMatch") : t("list.empty")}</EmptyTitle>
            {!filtering && <EmptyDescription>{t("list.emptyHint")}</EmptyDescription>}
          </EmptyHeader>
          {!filtering && can(role, "doc.create") && <EmptyContent><Button asChild><Link href={`${base}/new`}><FilePlus2 data-icon="inline-start" aria-hidden />{t("list.new")}</Link></Button></EmptyContent>}
        </Empty>
      )}
      <ul className="flex flex-col gap-3">
        {shown.map((d) => (
          <li key={d.id}>
            <Link href={`${base}/${d.id}`} className="flex min-h-16 items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-xs transition-colors duration-150 hover:bg-accent">
              <span className="flex min-w-0 flex-col gap-1">
                <span className="font-medium break-words">{d.meta?.title ?? t("list.locked")}</span>
                <span className="text-sm text-muted-foreground">{names.get(d.personId) ?? "…"} · {t(`categories.${d.category}`)}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  <Expiry d={d.expiresAt} badge />
                  {d.files.some((x) => !x.ready) && <Badge variant="destructive"><TriangleAlert aria-hidden />{t("list.incomplete")}</Badge>}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

const daysLeft = (d: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 864e5);

/** Expiry as text; with `badge` a status pill (never colour alone: icon + words). Soon = within 30 days. */
function Expiry({ d, badge }: { d: string | null; badge?: boolean }) {
  const t = useTranslations("Docs");
  const locale = useLocale();
  if (!d) return badge ? <Badge><CalendarClock aria-hidden />{t("list.noExpiry")}</Badge> : <>{t("list.noExpiry")}</>;
  const date = new Date(`${d}T00:00:00`).toLocaleDateString(locale);
  const n = daysLeft(d);
  if (!badge) return n < 0 ? <span className="text-destructive">{t("list.expired", { date })}</span> : <>{t("list.expires", { date })}</>;
  if (n < 0) return <Badge variant="destructive"><TriangleAlert aria-hidden />{t("list.expired", { date })}</Badge>;
  if (n <= 30) return <Badge variant="warning"><CalendarClock aria-hidden />{t("list.soon", { n })}</Badge>;
  return <Badge variant="success"><CalendarClock aria-hidden />{t("list.expires", { date })}</Badge>;
}

// ---------- create / renew ----------

/**
 * Everything is encrypted in the browser before anything leaves it: new DEK (wrapped by the vault key), meta, files.
 * Ids are generated first because they are bound into each AAD (risk i). Then: createDocument (reserves quota,
 * files pending) → PUT each ciphertext to its presigned URL → confirmUpload (server HEAD-checks sizes).
 */
export function DocumentForm({ ctx, people: rows, renew }: { ctx: Ctx; people: PersonRow[]; renew?: DocView }) {
  const f = useRun();
  const locale = useLocale();
  const { key, gate } = useFamilyKey(ctx.familyId, ctx.grant);
  const decrypted = usePeople(key, rows);
  const people = (decrypted ?? []).filter((p) => !p.deleted && p.p);
  const renewList = useMemo(() => (renew ? [renew] : NONE), [renew]); // stable ref: useDocs re-runs on change
  const prev = useDocs(key, renewList)?.[0];
  const [progress, setProgress] = useState("");
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const files = fd.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
    void f.run(async () => {
      if (!key) throw new Error("no key");
      if (files.length === 0 || files.length > MAX_FILES || files.some((x) => x.size > MAX_FILE_BYTES || !MIME_TYPES.includes(x.type as never))) {
        return { error: "TOO_BIG" };
      }
      const id = crypto.randomUUID();
      const { dek, wrapped } = await newDek(key, id);
      const meta: Meta = { title: val(fd, "title"), number: opt(val(fd, "number")), issuer: opt(val(fd, "issuer")), notes: opt(val(fd, "notes")) };
      const sealed = await Promise.all(files.map(async (file) => {
        const fileId = crypto.randomUUID();
        return { fileId, mimeType: file.type, box: await encryptFile(dek, new Uint8Array(await file.arrayBuffer()), id, fileId) };
      }));
      const r = await createDocument({
        familyId: ctx.familyId, id, personId: val(fd, "person"), category: val(fd, "category"),
        encryptedMeta: toBase64(await encryptJson(dek, meta, `meta|${id}`)), wrappedDek: toBase64(wrapped),
        issuedAt: val(fd, "issuedAt") || null, expiresAt: val(fd, "expiresAt") || null, renewedFromId: renew?.id ?? null,
        files: sealed.map((s) => ({ id: s.fileId, size: s.box.length, mimeType: s.mimeType })),
      });
      if ("error" in r) return r;
      for (const [i, s] of sealed.entries()) {
        setProgress(f.t("new.uploading", { n: i + 1, total: sealed.length }));
        const u = await uploadUrl({ familyId: ctx.familyId, documentId: id, fileId: s.fileId });
        if ("error" in u) return u;
        const put = await fetch(u.url, { method: "PUT", body: s.box });
        if (!put.ok) break; // confirmUpload reports UPLOAD_MISSING; the detail page offers to discard
      }
      setProgress("");
      await confirmUpload({ familyId: ctx.familyId, documentId: id });
      f.router.push(`/${locale}/family/${ctx.familyId}/documents/${id}`); // detail page shows any incomplete file
    }, false);
  };
  if (gate) return gate;
  if (decrypted && people.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon"><Users aria-hidden /></EmptyMedia>
          <EmptyTitle>{f.t("new.needPerson")}</EmptyTitle>
          <EmptyDescription>{f.t("new.needPersonHint")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent><Button asChild><Link href={`/${locale}/family/${ctx.familyId}/people`}><UserPlus data-icon="inline-start" aria-hidden />{f.t("people.add")}</Link></Button></EmptyContent>
      </Empty>
    );
  }
  return (
    <Panel>
      <FormStack onSubmit={onSubmit}>
        {renew && <p className="text-sm text-muted-foreground">{f.t("new.renewIntro")}</p>}
        <SelectField id="person" label={f.t("fields.person")} required defaultValue={renew?.personId} key={`p-${people.length}`}>
          {people.map((p) => <option key={p.id} value={p.id}>{p.p!.name}</option>)}
        </SelectField>
        <SelectField id="category" label={f.t("fields.category")} required defaultValue={renew?.category ?? "ktp"}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{f.t(`categories.${c}`)}</option>)}
        </SelectField>
        <MetaFields meta={prev?.meta ?? undefined} key={prev ? "m" : "e"} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="issuedAt" label={f.t("fields.issuedAt")} hint={f.t("hints.optional")} type="date" />
          <Field id="expiresAt" label={f.t("fields.expiresAt")} hint={f.t("hints.expires")} type="date" />
        </div>
        {/* capture omitted on purpose: lets mobile users choose camera OR an existing photo/PDF */}
        <Field id="files" label={f.t("fields.files")} hint={f.t("hints.files")} type="file" multiple required accept={MIME_TYPES.join(",")} />
        <FormActions>
          <Button type="submit" disabled={f.busy || !key}>{f.busy ? progress || f.t("busy") : f.t("new.submit")}</Button>
          <Button asChild variant="outline"><Link href={`/${locale}/family/${ctx.familyId}/documents`}>{f.t("cancel")}</Link></Button>
        </FormActions>
        <Alert msg={f.error} />
      </FormStack>
    </Panel>
  );
}
const NONE: DocView[] = [];

function MetaFields({ meta }: { meta?: Meta }) {
  const t = useTranslations("Docs");
  return (
    <>
      <Field id="title" label={t("fields.title")} placeholder={t("placeholders.title")} required maxLength={200} defaultValue={meta?.title} />
      <Field id="number" label={t("fields.number")} hint={t("hints.number")} maxLength={100} defaultValue={meta?.number} autoComplete="off" />
      <Field id="issuer" label={t("fields.issuer")} placeholder={t("placeholders.issuer")} maxLength={200} defaultValue={meta?.issuer} />
      <TextareaField id="notes" label={t("fields.notes")} hint={t("hints.notes")} rows={3} maxLength={2000} defaultValue={meta?.notes} />
    </>
  );
}

// ---------- detail ----------

type Links = { renewedFrom: { id: string } | null; renewedInto: { id: string }[] };

export function DocumentDetail({ ctx, doc, people: rows, links, role, userId }: {
  ctx: Ctx; doc: DocView; people: PersonRow[]; links: Links; role: Role; userId: string;
}) {
  const f = useRun();
  const locale = useLocale();
  const { key, gate } = useFamilyKey(ctx.familyId, ctx.grant);
  const people = usePeople(key, rows) ?? [];
  const [bad, setBad] = useState(false);
  const [dek, setDek] = useState<CryptoKey | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [preview, setPreview] = useState<{ id: string; url: string } | null>(null);
  const base = `/${locale}/family/${ctx.familyId}/documents`;
  useEffect(() => {
    if (!key) return;
    let live = true;
    void (async () => {
      const k = await unwrapDek(key, fromBase64(doc.wrappedDek), doc.id);
      const m = await decryptJson<Meta>(k, fromBase64(doc.encryptedMeta), `meta|${doc.id}`);
      if (live) { setDek(k); setMeta(m); }
    })().catch(() => { if (live) setBad(true); });
    return () => { live = false; };
  }, [key, doc]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  const fetchPlain = async (fileId: string, mimeType: string) => {
    const r = await downloadUrl({ familyId: ctx.familyId, documentId: doc.id, fileId });
    if ("error" in r) return r;
    const res = await fetch(r.url);
    if (!res.ok) return { error: "STORAGE" };
    let plain: Bytes;
    try { plain = await decryptFile(dek!, new Uint8Array(await res.arrayBuffer()), doc.id, fileId); } catch { return { error: "DECRYPT" }; }
    return { ok: true as const, url: URL.createObjectURL(new Blob([plain], { type: mimeType })) };
  };
  const open = (fileId: string, mimeType: string, i: number) => f.run(async () => {
    const r = await fetchPlain(fileId, mimeType);
    if ("error" in r) return r;
    if (PREVIEWABLE.has(mimeType)) { setPreview({ id: fileId, url: r.url }); return; }
    const ext = mimeType === "application/pdf" ? "pdf" : mimeType.split("/")[1];
    Object.assign(document.createElement("a"), { href: r.url, download: `${doc.category}-${i + 1}.${ext}` }).click();
    setTimeout(() => URL.revokeObjectURL(r.url), 1000);
  }, false);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const m: Meta = { title: val(fd, "title"), number: opt(val(fd, "number")), issuer: opt(val(fd, "issuer")), notes: opt(val(fd, "notes")) };
    void f.run(async () => updateDocument({
      familyId: ctx.familyId, id: doc.id, personId: val(fd, "person"), category: val(fd, "category"),
      encryptedMeta: toBase64(await encryptJson(dek!, m, `meta|${doc.id}`)),
      issuedAt: val(fd, "issuedAt") || null, expiresAt: val(fd, "expiresAt") || null,
    }));
  };
  const incomplete = doc.files.some((x) => !x.ready);
  const discard = incomplete && doc.createdBy === userId && can(role, "doc.create");
  const remove = () => {
    if (!window.confirm(f.t("detail.deleteConfirm"))) return;
    void f.run(async () => {
      const r = await deleteDocument({ familyId: ctx.familyId, id: doc.id });
      if (!("error" in r)) f.router.push(base);
      return r;
    }, false);
  };
  const edit = can(role, "doc.create");
  if (gate) return gate;
  if (bad) return <Alert msg={f.t("errors.DECRYPT")} />;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 border-b pb-6">
        <Link className="tap -ml-1 gap-1 self-start rounded-lg pr-2 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground" href={base}>
          <ChevronLeft className="size-4" aria-hidden />{f.t("documents")}
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-balance break-words sm:text-3xl">{meta?.title ?? "…"}</h1>
            <p className="flex flex-wrap items-center gap-2 text-base text-muted-foreground">
              {f.t(`categories.${doc.category}`)}<Expiry d={doc.expiresAt} badge />
            </p>
          </div>
          {edit && !incomplete && <Button asChild className="shrink-0"><Link href={`${base}/new?renew=${doc.id}`}><RefreshCw data-icon="inline-start" aria-hidden />{f.t("detail.renew")}</Link></Button>}
        </div>
      </header>
      <Section title={f.t("detail.filesTitle")}>
        <ul className="flex flex-col gap-3">
          {doc.files.map((x, i) => (
            <li key={x.id} className="flex flex-col gap-3">
              <span className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{f.t("detail.file", { n: i + 1 })}</span>
                  <span className="text-muted-foreground">{x.mimeType} · {bytes(x.size, locale)}{x.ready ? "" : ` · ${f.t("detail.pending")}`}</span>
                </span>
                {x.ready && <Button size="sm" variant="outline" disabled={!dek || f.busy} onClick={() => open(x.id, x.mimeType, i)}>
                  {PREVIEWABLE.has(x.mimeType) ? <Eye data-icon="inline-start" aria-hidden /> : <Download data-icon="inline-start" aria-hidden />}
                  {PREVIEWABLE.has(x.mimeType) ? f.t("detail.preview") : f.t("detail.download")}
                </Button>}
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element -- blob: URL of decrypted bytes; next/image can't optimise it */}
              {preview?.id === x.id && <img src={preview.url} alt={`${meta?.title ?? ""} ${i + 1}`} className="max-h-[70vh] w-full rounded-lg border object-contain" />}
            </li>
          ))}
        </ul>
      </Section>
      {(links.renewedFrom || links.renewedInto.length > 0) && (
        <Section title={f.t("detail.history")}>
          {links.renewedFrom && <Link className="tap text-sm text-primary underline underline-offset-4" href={`${base}/${links.renewedFrom.id}`}>{f.t("detail.renewedFrom")}</Link>}
          {links.renewedInto.map((l) => <Link key={l.id} className="tap text-sm text-primary underline underline-offset-4" href={`${base}/${l.id}`}>{f.t("detail.renewedInto")}</Link>)}
        </Section>
      )}
      {edit && meta && (
        <Section title={f.t("detail.editTitle")} description={f.t("detail.editHint")}>
          <FormStack onSubmit={save}>
            <SelectField id="person" label={f.t("fields.person")} required defaultValue={doc.personId} key={`p-${people.length}`}>
              {people.filter((p) => p.p && (!p.deleted || p.id === doc.personId)).map((p) => <option key={p.id} value={p.id}>{p.p!.name}</option>)}
            </SelectField>
            <SelectField id="category" label={f.t("fields.category")} defaultValue={doc.category}>
              {CATEGORIES.map((c: Category) => <option key={c} value={c}>{f.t(`categories.${c}`)}</option>)}
            </SelectField>
            <MetaFields meta={meta} />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="issuedAt" label={f.t("fields.issuedAt")} hint={f.t("hints.optional")} type="date" defaultValue={doc.issuedAt ?? ""} />
              <Field id="expiresAt" label={f.t("fields.expiresAt")} hint={f.t("hints.expires")} type="date" defaultValue={doc.expiresAt ?? ""} />
            </div>
            <FormActions><Button type="submit" disabled={f.busy}>{f.t("detail.edit")}</Button></FormActions>
          </FormStack>
        </Section>
      )}
      {(discard || can(role, "doc.delete")) && (
        <Panel tone="danger" title={f.t("detail.dangerTitle")} description={f.t("detail.dangerHint")}>
          <Button variant="destructive" className="self-start max-sm:w-full" disabled={f.busy} onClick={remove}>
            <Trash2 data-icon="inline-start" aria-hidden />{discard ? f.t("detail.discard") : f.t("detail.delete")}
          </Button>
        </Panel>
      )}
      <Alert msg={f.error} />
    </div>
  );
}
