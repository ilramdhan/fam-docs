"use client";

import { Network, Pencil, Printer, Users, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useMemo, useRef, useState } from "react";
import { initials } from "@/components/app-shell/types";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Expiry, personName, useDocs, usePeople, type Person, type PersonRow } from "@/components/documents/shared";
import { useFamilyKey } from "@/components/family-forms";
import { displayRelation } from "@/lib/masters";
import { PersonDialog } from "@/components/people/people-manager";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMediaQuery } from "@/hooks/use-media-query";
import type { GrantB64 } from "@/lib/crypto/keys";
import { graph } from "@/lib/person";
import { can, type Role } from "@/lib/rbac";
import { years } from "@/lib/tree-layout";
import type { DocView } from "@/server/documents";
import { TreeOutline } from "./tree-outline";

// React Flow + dagre stay out of every other route's chunks.
const TreeGraph = dynamic(() => import("./tree-graph"), { ssr: false, loading: () => <Skeleton className="h-full w-full" /> });

function PersonPanel({ person, people, docs, base, canEdit, onSelect, onEdit, onClose }: {
  person: Person; people: Person[]; docs: ReturnType<typeof useDocs>; base: string; canEdit: boolean;
  onSelect: (id: string) => void; onEdit: () => void; onClose?: () => void;
}) {
  const t = useTranslations("Tree");
  const td = useTranslations("Docs");
  const locale = useLocale();
  const p = person.p;
  const g = useMemo(() => graph(people), [people]);
  const byId = useMemo(() => new Map(people.map((x) => [x.id, x])), [people]);
  const mine = (docs ?? []).filter((d) => d.personId === person.id);
  const date = (d?: string) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString(locale, { dateStyle: "medium" }) : "");
  const rows: [string, string][] = [
    [td("fields.birthDate"), date(p?.birthDate)], [td("fields.deathDate"), date(p?.deathDate)], [td("fields.birthPlace"), p?.birthPlace ?? ""],
    [td("fields.gender"), p?.gender ? td(`genders.${p.gender}`) : ""], [td("fields.relation"), displayRelation(p?.relation, locale)], [td("fields.notes"), p?.notes ?? ""],
  ];
  const rel = (label: string, ids: string[]) => ids.length > 0 && (
    <div key={label}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="flex flex-wrap gap-2 pt-1">
        {ids.map((id) => (
          <Button key={id} type="button" variant="outline" className="h-11" onClick={() => onSelect(id)}>{personName(byId.get(id), td)}</Button>
        ))}
      </dd>
    </div>
  );
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Avatar size="lg" className="size-16">{p?.photo && <AvatarImage src={p.photo} alt="" />}<AvatarFallback>{p ? initials(p.name) : "?"}</AvatarFallback></Avatar>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold break-words">{personName(person, td)}</h2>
          <p className="text-sm text-muted-foreground tabular-nums">{years(p)}</p>
        </div>
        {onClose && <Button type="button" variant="ghost" size="icon" className="size-11" onClick={onClose} aria-label={t("close")}><X aria-hidden /></Button>}
      </div>
      <dl className="flex flex-col gap-3">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="break-words whitespace-pre-line">{v}</dd></div>
        ))}
        {rel(t("parents"), g.parents.get(person.id) ?? [])}
        {rel(t("spouses"), g.spouses.get(person.id) ?? [])}
        {rel(t("children"), g.children.get(person.id) ?? [])}
      </dl>
      <section aria-labelledby="tree-docs" className="flex flex-col gap-2">
        <h3 id="tree-docs" className="font-medium">{t("documents")}</h3>
        {!docs ? <Skeleton className="h-10 w-full" /> : mine.length === 0 ? <p className="text-sm text-muted-foreground">{t("noDocs")}</p> : (
          <ul className="flex flex-col gap-2">
            {mine.map((d) => (
              <li key={d.id} className="flex flex-col gap-1 rounded-lg border p-3">
                <Link href={`${base}/documents/${d.id}`} className="font-medium break-words underline-offset-4 hover:underline">{d.meta?.title ?? td("list.locked")}</Link>
                <span><Expiry d={d.expiresAt} /></span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="flex flex-wrap gap-2">
        <Button asChild className="h-11"><Link href={`${base}/documents?person=${person.id}`}>{t("openDocs")}</Link></Button>
        {canEdit && p && <Button type="button" variant="outline" className="h-11" onClick={onEdit}><Pencil data-icon="inline-start" aria-hidden />{t("edit")}</Button>}
      </div>
    </div>
  );
}

export function FamilyTree({ familyId, grant, rows, docs, role, back }: {
  familyId: string; grant: GrantB64; rows: PersonRow[]; docs: DocView[]; role: Role; back: { href: string; label: string };
}) {
  const t = useTranslations("Tree");
  const locale = useLocale();
  const { key, gate } = useFamilyKey(familyId, grant);
  const decrypted = usePeople(key, rows);
  const list = useDocs(key, docs);
  const people = useMemo(() => (decrypted ?? []).filter((p) => !p.deleted), [decrypted]);
  const desktop = useMediaQuery("(min-width: 768px)");
  const [tab, setTab] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const opener = useRef<HTMLElement | null>(null); // Radix has no trigger for the sheet, so hand focus back to the button that opened it
  const select = useCallback((id: string) => { if (document.activeElement instanceof HTMLElement) opener.current = document.activeElement; setSel(id); }, []);
  const person = people.find((p) => p.id === sel) ?? null;
  const hasRelations = useMemo(() => people.some((p) => (p.p?.parents?.length ?? 0) + (p.p?.spouses?.length ?? 0) > 0), [people]);
  const base = `/${locale}/family/${familyId}`;
  const canEdit = can(role, "person.manage");
  const panel = person && (
    <PersonPanel person={person} people={people} docs={list} base={base} canEdit={canEdit} onSelect={select} onEdit={() => setEditing(true)} onClose={desktop ? () => setSel(null) : undefined} />
  );
  const print = key && people.length > 0 && (
    <Button variant="outline" onClick={() => window.print()}><Printer data-icon="inline-start" aria-hidden />{t("print")}</Button>
  );
  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden"><PageHeader title={t("title")} description={t("intro")} back={back} actions={print || undefined} /></div>
      {gate ?? (!decrypted ? (
        <Skeleton className="h-96 w-full" aria-busy />
      ) : people.length === 0 ? (
        <EmptyState icon={Users} title={t("empty")} description={t("emptyHint")} action={<Button asChild className="h-11"><Link href={`${base}/people`}>{t("goPeople")}</Link></Button>} />
      ) : (
        <>
          {!hasRelations && (
            <p className="rounded-lg border bg-muted/50 p-3 text-sm print:hidden">{t("noRelations")} <Link href={`${base}/people`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">{t("goPeople")}</Link></p>
          )}
          <Tabs value={tab ?? (desktop ? "tree" : "list")} onValueChange={setTab} className="print:hidden">
            <TabsList className="group-data-[orientation=horizontal]/tabs:h-12">
              <TabsTrigger value="tree" className="min-h-11 px-4"><Network aria-hidden />{t("tabTree")}</TabsTrigger>
              <TabsTrigger value="list" className="min-h-11 px-4">{t("tabList")}</TabsTrigger>
            </TabsList>
            <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
              <TabsContent value="tree" className="m-0 h-[70dvh] min-h-96 overflow-hidden rounded-xl border"><TreeGraph people={people} selectedId={sel} onSelect={select} /></TabsContent>
              <TabsContent value="list" className="m-0"><TreeOutline people={people} selectedId={sel} onSelect={select} /></TabsContent>
              {desktop && panel && <aside aria-label={t("panel")} className="h-fit rounded-xl border bg-card p-4 md:max-h-[70dvh] md:overflow-y-auto">{panel}</aside>}
            </div>
          </Tabs>
          {/* Print: plain outline in light colours; the app shell is hidden in globals.css. */}
          <div className="tree-print hidden print:block"><h1 className="mb-4 text-2xl font-semibold">{t("title")}</h1><TreeOutline people={people} selectedId={null} onSelect={select} interactive={false} /></div>
          {!desktop && (
            <Sheet open={!!person} onOpenChange={(o) => { if (!o) setSel(null); }}>
              <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto p-4" onCloseAutoFocus={(e) => { if (opener.current?.isConnected) { e.preventDefault(); opener.current.focus(); } }}>
                <SheetHeader className="p-0"><SheetTitle className="sr-only">{t("panel")}</SheetTitle><SheetDescription className="sr-only">{t("panel")}</SheetDescription></SheetHeader>
                {panel}
              </SheetContent>
            </Sheet>
          )}
          {editing && person && key && <PersonDialog familyId={familyId} vaultKey={key} people={decrypted ?? []} person={person} onClose={() => setEditing(false)} />}
        </>
      ))}
    </div>
  );
}
