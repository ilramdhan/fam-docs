"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, Eye, FileImage, FileText, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader, Panel } from "@/components/common/page-header";
import { useFamilyKey } from "@/components/family-forms";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { restoreFocus } from "@/components/common/restore-focus";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { PREVIEWABLE } from "@/lib/docs";
import { can, type Role } from "@/lib/rbac";
import { DEMO } from "@/lib/demo";
import { deleteDocument } from "@/server/actions/documents";
import type { DocView } from "@/server/documents";
import { DocumentFormDialog, EditDocumentDialog } from "./document-form";
import { bytes, canRemove, Expiry, fmtDate, IncompleteBadge, personName, useDocs, usePeople, useRun, type Ctx, type Links, type PersonRow } from "./shared";
import { useDocumentFiles } from "./use-document-files";

export function DocumentDetail({ ctx, doc: raw, people: rows, links, role, userId }: {
  ctx: Ctx; doc: DocView; people: PersonRow[]; links: Links; role: Role; userId: string;
}) {
  const t = useTranslations("Docs");
  const locale = useLocale();
  const { key, gate } = useFamilyKey(ctx.familyId, ctx.grant);
  const people = usePeople(key, rows);
  const one = useMemo(() => [raw], [raw]); // stable ref: useDocs re-runs on change
  const doc = useDocs(key, one)?.[0];
  const files = useDocumentFiles(ctx.familyId);
  const del = useRun();
  const [preview, setPreview] = useState<{ id: string; n: number; url: string } | null>(null);
  const [dialog, setDialog] = useState<"edit" | "renew" | "delete" | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  const base = `/${locale}/family/${ctx.familyId}/documents`;
  const back = { href: base, label: t("documents") };
  if (gate) return <div className="flex flex-col gap-6"><PageHeader title={t("documents")} back={back} />{gate}</div>;
  if (!doc) return <div className="flex flex-col gap-4" aria-busy><Skeleton className="h-10 w-2/3" /><Skeleton className="h-40 w-full" /></div>;
  if (!doc.meta) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("list.locked")} back={back} />
        <Alert variant="destructive"><AlertTitle>{t("errors.DECRYPT")}</AlertTitle></Alert>
      </div>
    );
  }

  const meta = doc.meta;
  const incomplete = doc.files.some((x) => !x.ready);
  const ready = doc.files.filter((x) => x.ready);
  const edit = can(role, "doc.create");
  const removable = !DEMO && canRemove(doc, role, userId);
  const discard = incomplete && !can(role, "doc.delete");
  const person = people?.find((p) => p.id === doc.personId);
  const openPreview = async (id: string, n: number) => {
    const url = await files.preview(doc, doc.files.find((x) => x.id === id)!);
    if (url) setPreview({ id, n, url });
  };
  const remove = () => void del.run(async () => {
    const r = await deleteDocument({ familyId: ctx.familyId, id: doc.id });
    if (!("error" in r)) del.router.push(base);
    return r;
  }, { refresh: false, toastError: true, success: t("detail.deleted") });

  const details: [string, ReactNode][] = [
    [t("fields.person"), !doc.personId ? t("list.family") : person ? personName(person, t) : "…"],
    [t("fields.category"), t(`categories.${doc.category}`)],
    [t("fields.number"), meta.number],
    [t("fields.issuer"), meta.issuer],
    [t("fields.issuedAt"), doc.issuedAt && fmtDate(doc.issuedAt, locale)],
    [t("fields.expiresAt"), doc.expiresAt ? fmtDate(doc.expiresAt, locale) : t("list.noExpiry")],
    [t("detail.added"), new Date(doc.createdAt).toLocaleDateString(locale)],
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={back} title={meta.title}
        description={<span className="flex flex-wrap items-center gap-2"><Badge variant="brand">{t(`categories.${doc.category}`)}</Badge><Expiry d={doc.expiresAt} />{incomplete && <IncompleteBadge />}</span>}
        actions={<>
          {ready.length > 0 && (
            <Button variant="outline" disabled={files.busy !== null} onClick={() => void files.downloadAll(doc)}>
              {files.busy === "all" ? <Spinner data-icon="inline-start" /> : <Download data-icon="inline-start" aria-hidden />}
              {ready.length > 1 ? t("detail.downloadAll") : t("detail.download")}
            </Button>
          )}
          {edit && <Button variant="outline" onClick={() => setDialog("edit")}><Pencil data-icon="inline-start" aria-hidden />{t("detail.editButton")}</Button>}
          {edit && !DEMO && !incomplete && <Button onClick={() => setDialog("renew")}><RefreshCw data-icon="inline-start" aria-hidden />{t("detail.renew")}</Button>}
        </>} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title={t("detail.filesTitle")} description={t("detail.filesHint")}>
            <ul className="grid gap-3 sm:grid-cols-2">
              {doc.files.map((x, i) => {
                const img = PREVIEWABLE.has(x.mimeType);
                const Icon = x.mimeType.startsWith("image/") ? FileImage : FileText;
                const busy = files.busy === x.id;
                return (
                  <li key={x.id}>
                    <Card className="h-full">
                      <CardHeader className="flex flex-row items-start gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><Icon aria-hidden /></span>
                        <div className="flex min-w-0 flex-col gap-1">
                          <CardTitle className="text-sm">{t("detail.file", { n: i + 1 })}</CardTitle>
                          <CardDescription className="tabular-nums">
                            {x.mimeType.split("/")[1]?.toUpperCase()} · {bytes(x.size, locale)}
                          </CardDescription>
                          {!x.ready && <Badge variant="destructive">{t("detail.pending")}</Badge>}
                        </div>
                      </CardHeader>
                      {x.ready && (
                        <CardFooter className="flex flex-wrap gap-2">
                          {img && (
                            <Button size="sm" variant="outline" disabled={files.busy !== null} onClick={() => void openPreview(x.id, i + 1)}
                              aria-label={t("detail.previewFile", { n: i + 1 })}>
                              {busy ? <Spinner data-icon="inline-start" /> : <Eye data-icon="inline-start" aria-hidden />}{t("detail.preview")}
                            </Button>
                          )}
                          <Button size="sm" variant="outline" disabled={files.busy !== null} onClick={() => void files.download(doc, x)}
                            aria-label={t("detail.downloadFile", { n: i + 1 })}>
                            {busy && !img ? <Spinner data-icon="inline-start" /> : <Download data-icon="inline-start" aria-hidden />}{t("detail.download")}
                          </Button>
                        </CardFooter>
                      )}
                    </Card>
                  </li>
                );
              })}
            </ul>
          </Panel>
          {meta.notes && (
            <Panel title={t("fields.notes")}><p className="text-sm whitespace-pre-wrap break-words">{meta.notes}</p></Panel>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel title={t("detail.editTitle")}>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
              {details.filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right break-words">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          {(links.renewedFrom || links.renewedInto.length > 0) && (
            <Panel title={t("detail.history")}>
              <ul className="flex flex-col gap-2 text-sm">
                {links.renewedFrom && (
                  <li><Link className="tap gap-2 text-primary underline-offset-4 hover:underline" href={`${base}/${links.renewedFrom.id}`}>
                    <ArrowDownLeft className="size-4" aria-hidden />{t("detail.renewedFrom")}
                  </Link></li>
                )}
                {links.renewedInto.map((l) => (
                  <li key={l.id}><Link className="tap gap-2 text-primary underline-offset-4 hover:underline" href={`${base}/${l.id}`}>
                    <ArrowUpRight className="size-4" aria-hidden />{t("detail.renewedInto")}
                  </Link></li>
                ))}
              </ul>
            </Panel>
          )}
          {removable && (
            <Panel tone="danger" title={t("detail.dangerTitle")} description={t("detail.dangerHint")}>
              <Button variant="destructive" className="self-start max-sm:w-full" disabled={del.busy} onClick={() => setDialog("delete")}>
                <Trash2 data-icon="inline-start" aria-hidden />{discard ? t("detail.discard") : t("detail.delete")}
              </Button>
            </Panel>
          )}
        </div>
      </div>

      <Dialog open={preview !== null} onOpenChange={(o) => { if (!o) setPreview(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-4xl" onCloseAutoFocus={restoreFocus}>
          <DialogHeader>
            <DialogTitle>{meta.title} · {t("detail.file", { n: preview?.n ?? 1 })}</DialogTitle>
            <DialogDescription className="sr-only">{t("detail.preview")}</DialogDescription>
          </DialogHeader>
          {/* eslint-disable-next-line @next/next/no-img-element -- blob: URL of decrypted bytes (PREVIEWABLE images only); next/image can't optimise it */}
          {preview && <img src={preview.url} alt={`${meta.title} ${preview.n}`} className="max-h-[75dvh] w-full rounded-lg object-contain" />}
          {preview && (
            <Button variant="outline" className="justify-self-end" disabled={files.busy !== null}
              onClick={() => void files.download(doc, doc.files.find((x) => x.id === preview.id)!)}>
              <Download data-icon="inline-start" aria-hidden />{t("detail.download")}
            </Button>
          )}
        </DialogContent>
      </Dialog>

      {edit && people && (
        <EditDocumentDialog ctx={ctx} doc={doc} people={people} open={dialog === "edit"} onOpenChange={(o) => setDialog(o ? "edit" : null)} />
      )}
      {edit && !incomplete && (
        <DocumentFormDialog ctx={ctx} vaultKey={key} people={people} renew={doc} open={dialog === "renew"} onOpenChange={(o) => setDialog(o ? "renew" : null)} />
      )}
      <ConfirmDialog open={dialog === "delete"} onOpenChange={(o) => setDialog(o ? "delete" : null)}
        title={t("detail.deleteTitle", { title: meta.title })} description={t("detail.deleteConfirm")}
        confirmLabel={discard ? t("detail.discard") : t("detail.delete")} cancelLabel={t("cancel")} destructive onConfirm={remove} />
    </div>
  );
}
