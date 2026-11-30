"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { CalendarClock, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Field, TextareaField } from "@/components/form-ui";
import { Badge } from "@/components/ui/badge";
import { fromBase64 } from "@/lib/crypto/codec";
import { decryptJson, unwrapDek } from "@/lib/crypto/file";
import type { GrantB64 } from "@/lib/crypto/keys";
import { can, type Role } from "@/lib/rbac";
import type { DocView } from "@/server/documents";

export type Ctx = { familyId: string; grant: GrantB64 };
export type PersonRow = { id: string; profile: string; deleted: boolean };
export type Profile = { name: string; birthDate?: string; relation?: string };
export type Person = PersonRow & { p: Profile | null };
export type Meta = { title: string; number?: string; issuer?: string; notes?: string };
/** A document with its DEK unwrapped and meta decrypted in the browser; both null if this device can't decrypt it. */
export type Decrypted = DocView & { meta: Meta | null; dek: CryptoKey | null };
export type Links = { renewedFrom: { id: string } | null; renewedInto: { id: string }[] };
type Res = { ok: true } | { error: string };

/** Decrypt person profiles (null until done); unreadable ones get `p: null` (shown as "cannot decrypt"). */
export function usePeople(key: CryptoKey | null, rows: PersonRow[]) {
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

/** Unwrap each document's DEK and decrypt its meta. `docs` must be referentially stable. */
export function useDocs(key: CryptoKey | null, docs: DocView[]) {
  const [out, setOut] = useState<Decrypted[] | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    void Promise.all(docs.map(async (d) => {
      try {
        const dek = await unwrapDek(key, fromBase64(d.wrappedDek), d.id);
        return { ...d, dek, meta: await decryptJson<Meta>(dek, fromBase64(d.encryptedMeta), `meta|${d.id}`) };
      } catch { return { ...d, dek: null, meta: null }; }
    })).then((x) => { if (live) setOut(x); });
    return () => { live = false; };
  }, [key, docs]);
  return out;
}

export const errText = (t: ReturnType<typeof useTranslations>, code: string) =>
  t.has(`errors.${code}`) ? t(`errors.${code}`) : t("errors.GENERIC");

/**
 * Runs a server action: busy flag, inline error (for forms) and optional success toast. Refreshes via the router,
 * never window.location — a reload would lock the in-memory vault. Resolves true on success.
 */
export function useRun() {
  const t = useTranslations("Docs");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<Res | void>, opts: { refresh?: boolean; success?: string; toastError?: boolean } = {}) => {
    setBusy(true); setError("");
    try {
      const r = await fn();
      if (r && "error" in r) {
        const msg = errText(t, r.error);
        if (opts.toastError) toast.error(msg); else setError(msg);
        return false;
      }
      if (opts.refresh ?? true) router.refresh();
      if (opts.success) toast.success(opts.success);
      return true;
    } catch {
      if (opts.toastError) toast.error(t("errors.GENERIC")); else setError(t("errors.GENERIC"));
      return false;
    } finally { setBusy(false); }
  };
  return { t, busy, error, run, router };
}

/** May this user remove `d`? Owner of an incomplete upload can always discard it; otherwise needs doc.delete. */
export const canRemove = (d: Pick<DocView, "files" | "createdBy">, role: Role, userId: string) =>
  can(role, "doc.delete") || (d.files.some((x) => !x.ready) && d.createdBy === userId && can(role, "doc.create"));

export const val = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
export const opt = (s: string) => s || undefined;
export const metaFrom = (fd: FormData): Meta =>
  ({ title: val(fd, "title"), number: opt(val(fd, "number")), issuer: opt(val(fd, "issuer")), notes: opt(val(fd, "notes")) });
export const personName = (p: { p: Profile | null } | undefined, t: (k: string) => string) => p?.p?.name ?? t("list.locked");

export function bytes(n: number, locale: string) {
  const u = ["B", "KB", "MB", "GB"]; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toLocaleString(locale, { maximumFractionDigits: 1 })} ${u[i]}`;
}

const today = () => new Date().toISOString().slice(0, 10);
const daysLeft = (d: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 864e5);
export type ExpiryStatus = "none" | "expired" | "soon" | "valid";
/** Soon = within 30 days. */
export const expiryStatus = (d: string | null): ExpiryStatus => {
  if (!d) return "none";
  const n = daysLeft(d);
  return n < 0 ? "expired" : n <= 30 ? "soon" : "valid";
};
export const fmtDate = (d: string, locale: string) => new Date(`${d}T00:00:00`).toLocaleDateString(locale);

/** Expiry status pill (never colour alone: icon + words). */
export function Expiry({ d }: { d: string | null }) {
  const t = useTranslations("Docs");
  const locale = useLocale();
  const s = expiryStatus(d);
  if (!d) return <Badge><CalendarClock aria-hidden />{t("list.noExpiry")}</Badge>;
  const date = fmtDate(d, locale);
  if (s === "expired") return <Badge variant="destructive"><TriangleAlert aria-hidden />{t("list.expired", { date })}</Badge>;
  if (s === "soon") return <Badge variant="warning"><CalendarClock aria-hidden />{t("list.soon", { n: daysLeft(d) })}</Badge>;
  return <Badge variant="success"><CalendarClock aria-hidden />{t("list.expires", { date })}</Badge>;
}

export function IncompleteBadge() {
  const t = useTranslations("Docs");
  return <Badge variant="destructive"><TriangleAlert aria-hidden />{t("list.incomplete")}</Badge>;
}

export function MetaFields({ meta }: { meta?: Meta }) {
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
