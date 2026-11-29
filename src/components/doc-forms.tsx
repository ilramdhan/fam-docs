"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useDeferredValue, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fromBase64, toBase64, type Bytes } from "@/lib/crypto/codec";
import { decryptFile, decryptJson, encryptFile, encryptJson, newDek, unwrapDek } from "@/lib/crypto/file";
import { unwrapVaultKey } from "@/lib/crypto/keys";
import { getVault } from "@/lib/crypto/session";
import { CATEGORIES, MAX_FILE_BYTES, MAX_FILES, MIME_TYPES, PREVIEWABLE, type Category } from "@/lib/docs";
import { can, type Role } from "@/lib/rbac";
import {
  confirmUpload, createDocument, createPerson, deleteDocument, deletePerson, downloadUrl, updateDocument, updatePerson, uploadUrl,
} from "@/server/actions/documents";
import type { DocView } from "@/server/documents";

type Grant = { wrapped: string; keyVersion: number };
type Ctx = { familyId: string; grant: Grant };
type PersonRow = { id: string; profile: string; deleted: boolean };
type Profile = { name: string; birthDate?: string; relation?: string };
type Meta = { title: string; number?: string; issuer?: string; notes?: string };
type Res = { ok: true } | { error: string };

const vaultOrThrow = () => { const v = getVault(); if (!v) throw new Error("locked"); return v; };

/** Family vault key, unwrapped once per mount from my grant (non-extractable, memory only). */
function useVaultKey({ familyId, grant }: Ctx) {
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    unwrapVaultKey(vaultOrThrow().privateKey, fromBase64(grant.wrapped), familyId, grant.keyVersion)
      .then((k) => { if (live) setKey(k); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [familyId, grant.wrapped, grant.keyVersion]);
  return { key, failed };
}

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

const Alert = ({ msg }: { msg: string }) => <p role="alert" aria-live="assertive" className="min-h-5 text-sm text-destructive">{msg}</p>;
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-3 rounded-xl border p-4"><h2 className="font-medium">{title}</h2>{children}</section>
);
const val = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (s: string) => s || undefined;
const selectCls = "h-11 rounded-xl border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";
const personName = (p: { p: Profile | null }, t: (k: string) => string) => p.p?.name ?? t("list.locked");

function Field({ id, label, ...p }: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return <div className="flex flex-col gap-2"><Label htmlFor={id}>{label}</Label><Input id={id} name={id} {...p} /></div>;
}

export function bytes(n: number, locale: string) {
  const u = ["B", "KB", "MB", "GB"]; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toLocaleString(locale, { maximumFractionDigits: 1 })} ${u[i]}`;
}

// ---------- people ----------

export function PeopleManager({ ctx, rows, role }: { ctx: Ctx; rows: PersonRow[]; role: Role }) {
  const f = useRun();
  const { key, failed } = useVaultKey(ctx);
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
    <form onSubmit={save(p?.id ?? null)} className="flex flex-col gap-3">
      <Field id="name" label={f.t("fields.name")} required maxLength={100} defaultValue={p?.p?.name} />
      <Field id="birthDate" label={f.t("fields.birthDate")} type="date" defaultValue={p?.p?.birthDate} />
      <Field id="relation" label={f.t("fields.relation")} maxLength={50} defaultValue={p?.p?.relation} />
      <Button type="submit" className="self-start" disabled={f.busy || !key}>{f.busy ? f.t("busy") : p ? f.t("people.save") : f.t("people.add")}</Button>
    </form>
  );
  if (failed) return <Alert msg={f.t("errors.DECRYPT")} />;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">{f.t("people.intro")}</p>
      {people.length === 0 ? <p className="text-sm text-muted-foreground">{f.t("people.empty")}</p> : (
        <ul className="flex flex-col divide-y rounded-xl border px-4">
          {people.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-col">
                  <span className="font-medium">{personName(p, f.t)}</span>
                  <span className="text-xs text-muted-foreground">{[p.p?.relation, p.p?.birthDate].filter(Boolean).join(" · ")}</span>
                </span>
                {manage && p.p && (
                  <span className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setEditing(editing === p.id ? null : p.id)}>{f.t("people.save")}</Button>
                    <Button size="sm" variant="ghost" disabled={f.busy} onClick={() => remove(p.id)}>{f.t("people.delete")}</Button>
                  </span>
                )}
              </div>
              {editing === p.id && form(p)}
            </li>
          ))}
        </ul>
      )}
      {manage && <Section title={f.t("people.add")}>{form()}</Section>}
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
  const { key, failed } = useVaultKey(ctx);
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
  if (failed) return <Alert msg={t("errors.DECRYPT")} />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{t("list.storage", { used: bytes(quota.used, locale), quota: bytes(quota.quota, locale) })}</p>
        {can(role, "doc.create") && <Button asChild size="sm"><Link href={`${base}/new`}>{t("list.new")}</Link></Button>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Input aria-label={t("list.search")} placeholder={t("list.search")} value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <select aria-label={t("fields.person")} className={selectCls} value={person} onChange={(e) => setPerson(e.target.value)}>
          <option value="">{t("list.allPeople")}</option>
          {people.map((p) => <option key={p.id} value={p.id}>{personName(p, t)}</option>)}
        </select>
        <select aria-label={t("fields.category")} className={selectCls} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">{t("list.allCategories")}</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
        </select>
      </div>
      {list && shown.length === 0 && <p className="text-sm text-muted-foreground">{t("list.empty")}</p>}
      <ul className="flex flex-col gap-2">
        {shown.map((d) => (
          <li key={d.id}>
            <Link href={`${base}/${d.id}`} className="flex flex-col gap-1 rounded-xl border p-3 hover:bg-accent">
              <span className="font-medium">{d.meta?.title ?? t("list.locked")}</span>
              <span className="text-xs text-muted-foreground">
                {t(`categories.${d.category}`)} · {names.get(d.personId) ?? "…"} · <Expiry d={d.expiresAt} />
                {d.files.some((x) => !x.ready) && <> · <span className="text-destructive">{t("list.incomplete")}</span></>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Expiry({ d }: { d: string | null }) {
  const t = useTranslations("Docs");
  const locale = useLocale();
  if (!d) return <>{t("list.noExpiry")}</>;
  const date = new Date(`${d}T00:00:00`).toLocaleDateString(locale);
  return d < today() ? <span className="text-destructive">{t("list.expired", { date })}</span> : <>{t("list.expires", { date })}</>;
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
  const { key, failed } = useVaultKey(ctx);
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
  if (failed) return <Alert msg={f.t("errors.DECRYPT")} />;
  if (decrypted && people.length === 0) {
    return <p className="text-sm">{f.t("new.needPerson")} <Link className="tap underline" href={`/${locale}/family/${ctx.familyId}/people`}>{f.t("people.add")}</Link></p>;
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      {renew && <p className="text-sm text-muted-foreground">{f.t("new.renewIntro")}</p>}
      <Label htmlFor="person">{f.t("fields.person")}</Label>
      <select id="person" name="person" required className={selectCls} defaultValue={renew?.personId} key={`p-${people.length}`}>
        {people.map((p) => <option key={p.id} value={p.id}>{p.p!.name}</option>)}
      </select>
      <Label htmlFor="category">{f.t("fields.category")}</Label>
      <select id="category" name="category" required className={selectCls} defaultValue={renew?.category ?? "ktp"}>
        {CATEGORIES.map((c) => <option key={c} value={c}>{f.t(`categories.${c}`)}</option>)}
      </select>
      <MetaFields meta={prev?.meta ?? undefined} key={prev ? "m" : "e"} />
      <Field id="issuedAt" label={f.t("fields.issuedAt")} type="date" />
      <Field id="expiresAt" label={f.t("fields.expiresAt")} type="date" />
      {/* capture omitted on purpose: lets mobile users choose camera OR an existing photo/PDF */}
      <Field id="files" label={f.t("fields.files")} type="file" multiple required accept={MIME_TYPES.join(",")} />
      <Button type="submit" className="self-start" disabled={f.busy || !key}>{f.busy ? progress || f.t("busy") : f.t("new.submit")}</Button>
      <Alert msg={f.error} />
    </form>
  );
}
const NONE: DocView[] = [];

function MetaFields({ meta }: { meta?: Meta }) {
  const t = useTranslations("Docs");
  return (
    <>
      <Field id="title" label={t("fields.title")} required maxLength={200} defaultValue={meta?.title} />
      <Field id="number" label={t("fields.number")} maxLength={100} defaultValue={meta?.number} autoComplete="off" />
      <Field id="issuer" label={t("fields.issuer")} maxLength={200} defaultValue={meta?.issuer} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">{t("fields.notes")}</Label>
        <textarea id="notes" name="notes" rows={3} maxLength={2000} defaultValue={meta?.notes}
          className="rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50" />
      </div>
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
  const { key, failed } = useVaultKey(ctx);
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
  if (failed || bad) return <Alert msg={f.t("errors.DECRYPT")} />;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{meta?.title ?? "…"}</h1>
      <p className="text-sm text-muted-foreground">{f.t(`categories.${doc.category}`)} · <Expiry d={doc.expiresAt} /></p>
      <Section title={f.t("fields.files")}>
        <ul className="flex flex-col gap-2">
          {doc.files.map((x, i) => (
            <li key={x.id} className="flex flex-col gap-2">
              <span className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{i + 1}. {x.mimeType} · {bytes(x.size, locale)}{x.ready ? "" : ` · ${f.t("detail.pending")}`}</span>
                {x.ready && <Button size="sm" variant="outline" disabled={!dek || f.busy} onClick={() => open(x.id, x.mimeType, i)}>
                  {PREVIEWABLE.has(x.mimeType) ? f.t("detail.preview") : f.t("detail.download")}
                </Button>}
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element -- blob: URL of decrypted bytes; next/image can't optimise it */}
              {preview?.id === x.id && <img src={preview.url} alt={`${meta?.title ?? ""} ${i + 1}`} className="max-h-[70vh] w-full rounded-xl border object-contain" />}
            </li>
          ))}
        </ul>
      </Section>
      {(links.renewedFrom || links.renewedInto.length > 0) && (
        <Section title={f.t("detail.history")}>
          {links.renewedFrom && <Link className="tap text-sm underline" href={`${base}/${links.renewedFrom.id}`}>{f.t("detail.renewedFrom")}</Link>}
          {links.renewedInto.map((l) => <Link key={l.id} className="tap text-sm underline" href={`${base}/${l.id}`}>{f.t("detail.renewedInto")}</Link>)}
        </Section>
      )}
      {edit && meta && (
        <Section title={f.t("detail.edit")}>
          <form onSubmit={save} className="flex flex-col gap-3">
            <Label htmlFor="person">{f.t("fields.person")}</Label>
            <select id="person" name="person" required className={selectCls} defaultValue={doc.personId} key={`p-${people.length}`}>
              {people.filter((p) => p.p && (!p.deleted || p.id === doc.personId)).map((p) => <option key={p.id} value={p.id}>{p.p!.name}</option>)}
            </select>
            <Label htmlFor="category">{f.t("fields.category")}</Label>
            <select id="category" name="category" className={selectCls} defaultValue={doc.category}>
              {CATEGORIES.map((c: Category) => <option key={c} value={c}>{f.t(`categories.${c}`)}</option>)}
            </select>
            <MetaFields meta={meta} />
            <Field id="issuedAt" label={f.t("fields.issuedAt")} type="date" defaultValue={doc.issuedAt ?? ""} />
            <Field id="expiresAt" label={f.t("fields.expiresAt")} type="date" defaultValue={doc.expiresAt ?? ""} />
            <Button type="submit" className="self-start" disabled={f.busy}>{f.t("detail.edit")}</Button>
          </form>
        </Section>
      )}
      <div className="flex flex-wrap gap-2">
        {edit && !incomplete && <Button asChild variant="outline"><Link href={`${base}/new?renew=${doc.id}`}>{f.t("detail.renew")}</Link></Button>}
        {(discard || can(role, "doc.delete")) && (
          <Button variant="destructive" disabled={f.busy} onClick={remove}>{discard ? f.t("detail.discard") : f.t("detail.delete")}</Button>
        )}
      </div>
      <Alert msg={f.error} />
    </div>
  );
}
