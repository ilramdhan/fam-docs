"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent, type ReactNode } from "react";
import { UserPlus, Users } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ResponsiveDialog } from "@/components/common/responsive-dialog";
import { Field, FormActions, FormAlert, FormStack, SelectField } from "@/components/form-ui";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toBase64 } from "@/lib/crypto/codec";
import { encryptFile, encryptJson, newDek } from "@/lib/crypto/file";
import { CATEGORIES, MAX_FILE_BYTES, MAX_FILES, MIME_TYPES } from "@/lib/docs";
import { confirmUpload, createDocument, updateDocument, uploadUrl } from "@/server/actions/documents";
import { metaFrom, MetaFields, useRun, val, type Ctx, type Decrypted, type Person } from "./shared";

type DialogProps = { open?: boolean; onOpenChange?: (o: boolean) => void; trigger?: ReactNode };

function Dates({ doc }: { doc?: Pick<Decrypted, "issuedAt" | "expiresAt"> }) {
  const t = useTranslations("Docs");
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id="issuedAt" label={t("fields.issuedAt")} hint={t("hints.optional")} type="date" defaultValue={doc?.issuedAt ?? ""} />
      <Field id="expiresAt" label={t("fields.expiresAt")} hint={t("hints.expires")} type="date" defaultValue={doc?.expiresAt ?? ""} />
    </div>
  );
}

function PersonCategory({ people, doc }: { people: Person[]; doc?: Pick<Decrypted, "personId" | "category"> }) {
  const t = useTranslations("Docs");
  return (
    <>
      <SelectField id="person" label={t("fields.person")} required defaultValue={doc?.personId}>
        {people.map((p) => <option key={p.id} value={p.id}>{p.p!.name}</option>)}
      </SelectField>
      <SelectField id="category" label={t("fields.category")} required defaultValue={doc?.category ?? "ktp"}>
        {CATEGORIES.map((c) => <option key={c} value={c}>{t(`categories.${c}`)}</option>)}
      </SelectField>
    </>
  );
}

/**
 * Create or renew (when `renew` is set) a document in a Dialog/Drawer. Everything is encrypted in the browser before it
 * leaves: new DEK (wrapped by the vault key), meta, files. Ids come first because they are bound into each AAD (risk i).
 * Then: createDocument (reserves quota, files pending) → PUT each ciphertext to its presigned URL → confirmUpload.
 */
export function DocumentFormDialog({ ctx, vaultKey, people, renew, ...dialog }: DialogProps & {
  ctx: Ctx; vaultKey: CryptoKey | null; people: Person[] | null; renew?: Decrypted;
}) {
  const f = useRun();
  const locale = useLocale();
  const [progress, setProgress] = useState("");
  const live = (people ?? []).filter((p) => !p.deleted && p.p);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const files = fd.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
    void f.run(async () => {
      if (!vaultKey) throw new Error("no key");
      if (files.length === 0 || files.length > MAX_FILES || files.some((x) => x.size > MAX_FILE_BYTES || !MIME_TYPES.includes(x.type as never))) {
        return { error: "TOO_BIG" };
      }
      const id = crypto.randomUUID();
      const { dek, wrapped } = await newDek(vaultKey, id);
      const sealed = await Promise.all(files.map(async (file) => {
        const fileId = crypto.randomUUID();
        return { fileId, mimeType: file.type, box: await encryptFile(dek, new Uint8Array(await file.arrayBuffer()), id, fileId) };
      }));
      const r = await createDocument({
        familyId: ctx.familyId, id, personId: val(fd, "person"), category: val(fd, "category"),
        encryptedMeta: toBase64(await encryptJson(dek, metaFrom(fd), `meta|${id}`)), wrappedDek: toBase64(wrapped),
        issuedAt: val(fd, "issuedAt") || null, expiresAt: val(fd, "expiresAt") || null, renewedFromId: renew?.id ?? null,
        files: sealed.map((s) => ({ id: s.fileId, size: s.box.length, mimeType: s.mimeType })),
      });
      if ("error" in r) return r;
      try {
        for (const [i, s] of sealed.entries()) {
          setProgress(f.t("new.uploading", { n: i + 1, total: sealed.length }));
          const u = await uploadUrl({ familyId: ctx.familyId, documentId: id, fileId: s.fileId });
          if ("error" in u) return u;
          const put = await fetch(u.url, { method: "PUT", body: s.box });
          if (!put.ok) break; // confirmUpload reports UPLOAD_MISSING; the detail page offers to discard
        }
      } finally { setProgress(""); }
      await confirmUpload({ familyId: ctx.familyId, documentId: id });
      dialog.onOpenChange?.(false);
      f.router.push(`/${locale}/family/${ctx.familyId}/documents/${id}`); // detail page shows any incomplete file
    }, { refresh: false, success: f.t(renew ? "new.renewed" : "new.created") });
  };
  const title = f.t(renew ? "new.renewTitle" : "new.title");
  return (
    <ResponsiveDialog {...dialog} title={title} description={renew ? f.t("new.renewIntro") : f.t("hints.files")}>
      {people && live.length === 0 ? (
        <EmptyState icon={Users} title={f.t("new.needPerson")} description={f.t("new.needPersonHint")}
          action={<Button asChild><Link href={`/${locale}/family/${ctx.familyId}/people`}><UserPlus data-icon="inline-start" aria-hidden />{f.t("people.add")}</Link></Button>} />
      ) : (
        <FormStack onSubmit={onSubmit} className="-mx-1 px-1 pb-4 md:max-h-[70dvh] md:overflow-y-auto" aria-busy={f.busy}>
          <PersonCategory people={live} doc={renew} key={`p-${live.length}`} />
          <MetaFields meta={renew?.meta ?? undefined} />
          <Dates />
          {/* capture omitted on purpose: lets mobile users choose camera OR an existing photo/PDF */}
          <Field id="files" label={f.t("fields.files")} hint={f.t("hints.files")} type="file" multiple required accept={MIME_TYPES.join(",")} />
          <FormAlert msg={f.error} />
          <FormActions>
            <Button type="submit" disabled={f.busy || !vaultKey}>
              {f.busy && <Spinner data-icon="inline-start" />}{f.busy ? progress || f.t("busy") : f.t("new.submit")}
            </Button>
            <Button type="button" variant="outline" disabled={f.busy} onClick={() => dialog.onOpenChange?.(false)}>{f.t("cancel")}</Button>
          </FormActions>
        </FormStack>
      )}
    </ResponsiveDialog>
  );
}

/** Edit category/person/meta/dates of an existing document (files are immutable; renew to replace them). */
export function EditDocumentDialog({ ctx, doc, people, ...dialog }: DialogProps & { ctx: Ctx; doc: Decrypted; people: Person[] }) {
  const f = useRun();
  const options = people.filter((p) => p.p && (!p.deleted || p.id === doc.personId));
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    void f.run(async () => {
      if (!doc.dek) throw new Error("no dek");
      const r = await updateDocument({
        familyId: ctx.familyId, id: doc.id, personId: val(fd, "person"), category: val(fd, "category"),
        encryptedMeta: toBase64(await encryptJson(doc.dek, metaFrom(fd), `meta|${doc.id}`)),
        issuedAt: val(fd, "issuedAt") || null, expiresAt: val(fd, "expiresAt") || null,
      });
      if (!("error" in r)) dialog.onOpenChange?.(false);
      return r;
    }, { success: f.t("detail.saved") });
  };
  return (
    <ResponsiveDialog {...dialog} title={f.t("detail.editTitle")} description={f.t("detail.editHint")}>
      <FormStack onSubmit={save} className="-mx-1 px-1 pb-4 md:max-h-[70dvh] md:overflow-y-auto" aria-busy={f.busy}>
        <PersonCategory people={options} doc={doc} key={`p-${options.length}`} />
        <MetaFields meta={doc.meta ?? undefined} />
        <Dates doc={doc} />
        <FormAlert msg={f.error} />
        <FormActions>
          <Button type="submit" disabled={f.busy || !doc.dek}>{f.busy && <Spinner data-icon="inline-start" />}{f.t("detail.edit")}</Button>
          <Button type="button" variant="outline" disabled={f.busy} onClick={() => dialog.onOpenChange?.(false)}>{f.t("cancel")}</Button>
        </FormActions>
      </FormStack>
    </ResponsiveDialog>
  );
}
