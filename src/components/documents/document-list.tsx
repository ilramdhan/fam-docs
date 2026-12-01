"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useDeferredValue, useState } from "react";
import { Download, Eye, FilePlus2, FileText, MoreHorizontal, RefreshCw, Search, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { useFamilyKey } from "@/components/family-forms";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CATEGORIES } from "@/lib/docs";
import { can, type Role } from "@/lib/rbac";
import { DEMO } from "@/lib/demo";
import { deleteDocument } from "@/server/actions/documents";
import type { DocView } from "@/server/documents";
import { DocumentFormDialog } from "./document-form";
import { bytes, canRemove, Expiry, expiryStatus, IncompleteBadge, personName, useDocs, usePeople, useRun, type Ctx, type Decrypted, type ExpiryStatus, type PersonRow } from "./shared";
import { useDocumentFiles } from "./use-document-files";

const ALL = "all";
const FAMILY = "family"; // filter value for family-wide documents (personId null); can't collide with a uuid
const STATUSES: ExpiryStatus[] = ["expired", "soon", "valid", "none"];

export function DocumentList({ ctx, docs, people: rows, quota, role, userId, back }: {
  ctx: Ctx; docs: DocView[]; people: PersonRow[]; quota: { used: number; quota: number }; role: Role; userId: string;
  back: { href: string; label: string };
}) {
  const t = useTranslations("Docs");
  const locale = useLocale();
  const { key, gate } = useFamilyKey(ctx.familyId, ctx.grant);
  const people = usePeople(key, rows);
  const list = useDocs(key, docs);
  const files = useDocumentFiles(ctx.familyId);
  const del = useRun();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const params = useSearchParams();
  const [creating, setCreating] = useState(params.get("new") === "1"); // dashboard quick action
  const [personSel, setPerson] = useState(params.get("person") ?? ALL); // ?person= from the family tree
  const [renewing, setRenewing] = useState<Decrypted | null>(null);
  const [removing, setRemoving] = useState<Decrypted | null>(null);
  // Unknown ids (stale link, deleted person) fall back to ALL; checked once people are decrypted.
  const person = personSel === ALL || personSel === FAMILY || (people ?? []).some((p) => p.id === personSel) ? personSel : ALL;
  const dq = useDeferredValue(q.trim().toLowerCase());
  const names = new Map((people ?? []).map((p) => [p.id, personName(p, t)]));
  const owner = (d: Decrypted) => d.personId ? names.get(d.personId) : t("list.family");
  const base = `/${locale}/family/${ctx.familyId}/documents`;
  const create = !DEMO && can(role, "doc.create"); // demo: no uploads (create + renew both upload files)
  const filtering = Boolean(dq || person !== ALL || cat !== ALL || status !== ALL);
  const shown = (list ?? []).filter((d) => (person === ALL || (d.personId ?? FAMILY) === person) && (cat === ALL || d.category === cat) &&
    (status === ALL || expiryStatus(d.expiresAt) === status) &&
    (!dq || [d.meta?.title, d.meta?.number, d.meta?.issuer, owner(d), t(`categories.${d.category}`)]
      .some((s) => s?.toLowerCase().includes(dq))));
  const pct = quota.quota > 0 ? Math.min(100, (quota.used / quota.quota) * 100) : 0;
  const storage = t("list.storage", { used: bytes(quota.used, locale), quota: bytes(quota.quota, locale) });

  const addButton = create && (
    <Button onClick={() => setCreating(true)} disabled={!key}><FilePlus2 data-icon="inline-start" aria-hidden />{t("list.new")}</Button>
  );
  const remove = (d: Decrypted) => void del.run(() => deleteDocument({ familyId: ctx.familyId, id: d.id }),
    { toastError: true, success: t("detail.deleted") });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("documents")} description={t("documentsIntro")} back={back} actions={addButton || undefined} />
      {gate ?? (
        <>
          <div className="flex flex-col gap-2 sm:max-w-sm">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{t("list.storageLabel")}</span>
              <span className="tabular-nums">{storage}</span>
            </div>
            <Progress value={pct} aria-label={storage} />
          </div>

          <div role="search" className="flex flex-col gap-3">
            <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_12rem_12rem]">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input type="search" className="pl-9" aria-label={t("list.search")} placeholder={t("list.searchHint")} value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <Select value={person} onValueChange={setPerson}>
                <SelectTrigger className="w-full" aria-label={t("fields.person")}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={ALL}>{t("list.allPeople")}</SelectItem>
                    <SelectItem value={FAMILY}>{t("list.family")}</SelectItem>
                    {(people ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{personName(p, t)}</SelectItem>)}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <Select value={cat} onValueChange={setCat}>
                <SelectTrigger className="w-full" aria-label={t("fields.category")}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={ALL}>{t("list.allCategories")}</SelectItem>
                    {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{t(`categories.${c}`)}</SelectItem>)}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <ToggleGroup type="single" variant="outline" value={status} onValueChange={(v) => setStatus(v || ALL)} aria-label={t("list.status")} className="flex-wrap">
              <ToggleGroupItem value={ALL} className="h-11 min-w-11">{t("list.statusAll")}</ToggleGroupItem>
              {STATUSES.map((s) => <ToggleGroupItem key={s} value={s} className="h-11">{t(`list.status_${s}`)}</ToggleGroupItem>)}
            </ToggleGroup>
          </div>

          {!list ? (
            <div className="flex flex-col gap-2" aria-busy>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : shown.length === 0 ? (
            <EmptyState icon={FileText} title={filtering ? t("list.noMatch") : t("list.empty")}
              description={filtering ? undefined : t("list.emptyHint")} action={filtering ? undefined : addButton || undefined} />
          ) : (
            <div className="rounded-xl border bg-card shadow-xs">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("fields.title")}</TableHead>
                    <TableHead className="max-md:hidden">{t("fields.person")}</TableHead>
                    <TableHead className="max-lg:hidden">{t("fields.category")}</TableHead>
                    <TableHead className="max-sm:hidden">{t("list.expiry")}</TableHead>
                    <TableHead className="text-right max-lg:hidden">{t("list.files")}</TableHead>
                    <TableHead className="w-12"><span className="sr-only">{t("list.actions")}</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((d) => {
                    const title = d.meta?.title ?? t("list.locked");
                    const incomplete = d.files.some((x) => !x.ready);
                    return (
                      <TableRow key={d.id}>
                        <TableCell className="max-w-0 min-w-40 whitespace-normal">
                          <Link href={`${base}/${d.id}`} className="font-medium break-words underline-offset-4 hover:underline">{title}</Link>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                            <span className="md:hidden">{owner(d) ?? "…"}</span>
                            <span className="lg:hidden">{t(`categories.${d.category}`)}</span>
                            <span className="sm:hidden"><Expiry d={d.expiresAt} /></span>
                            {incomplete && <IncompleteBadge />}
                          </div>
                        </TableCell>
                        <TableCell className="max-md:hidden">{owner(d) ?? "…"}</TableCell>
                        <TableCell className="max-lg:hidden">{t(`categories.${d.category}`)}</TableCell>
                        <TableCell className="max-sm:hidden"><Expiry d={d.expiresAt} /></TableCell>
                        <TableCell className="text-right tabular-nums max-lg:hidden">{d.files.length}</TableCell>
                        <TableCell>
                          <DropdownMenu modal={false}>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" aria-label={t("list.actionsFor", { title })}><MoreHorizontal aria-hidden /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuGroup>
                                <DropdownMenuItem asChild><Link href={`${base}/${d.id}`}><Eye aria-hidden />{t("list.open")}</Link></DropdownMenuItem>
                                <DropdownMenuItem disabled={!d.dek || !d.files.some((x) => x.ready) || files.busy !== null} onSelect={() => void files.downloadAll(d)}>
                                  <Download aria-hidden />{d.files.length > 1 ? t("detail.downloadAll") : t("detail.download")}
                                </DropdownMenuItem>
                                {create && !incomplete && d.meta && (
                                  <DropdownMenuItem onSelect={() => setRenewing(d)}><RefreshCw aria-hidden />{t("detail.renew")}</DropdownMenuItem>
                                )}
                              </DropdownMenuGroup>
                              {!DEMO && canRemove(d, role, userId) && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuGroup>
                                    <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(d)}>
                                      <Trash2 aria-hidden />{incomplete && !can(role, "doc.delete") ? t("detail.discard") : t("detail.delete")}
                                    </DropdownMenuItem>
                                  </DropdownMenuGroup>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {create && <DocumentFormDialog ctx={ctx} vaultKey={key} people={people} open={creating} onOpenChange={setCreating} />}
          {renewing && (
            <DocumentFormDialog ctx={ctx} vaultKey={key} people={people} renew={renewing} open onOpenChange={(o) => { if (!o) setRenewing(null); }} />
          )}
          <ConfirmDialog open={removing !== null} onOpenChange={(o) => { if (!o) setRemoving(null); }}
            title={t("detail.deleteTitle", { title: removing?.meta?.title ?? t("list.locked") })} description={t("detail.deleteConfirm")}
            confirmLabel={t("detail.delete")} cancelLabel={t("cancel")} destructive onConfirm={() => { if (removing) remove(removing); }} />
        </>
      )}
    </div>
  );
}
