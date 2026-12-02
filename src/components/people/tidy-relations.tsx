"use client";

import { WandSparklesIcon } from "lucide-react";
import { useLocale } from "next-intl";
import { useState } from "react";
import { ResponsiveDialog } from "@/components/common/responsive-dialog";
import { useRun } from "@/components/family-forms";
import { FormActions } from "@/components/form-ui";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { Person } from "@/components/documents/shared";
import { displayRelation, tidyRelation } from "@/lib/masters";
import { sealProfile } from "@/lib/person";
import { updatePerson } from "@/server/actions/documents";

/** People whose stored relation is legacy text that maps onto a master code. */
export const tidyCandidates = (people: Person[]) =>
  people.flatMap((x) => { const to = x.p && tidyRelation(x.p.relation); return to ? [{ person: x, to }] : []; });

/** "Rapikan relasi": rewrite legacy relation text to master codes. Each save is independent and idempotent (non-atomic by design). */
export function TidyRelations({ familyId, vaultKey, people }: { familyId: string; vaultKey: CryptoKey; people: Person[] }) {
  const f = useRun("Docs");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0); // snapshot: a mid-run refresh shrinks `items`
  const [failed, setFailed] = useState<string[]>([]);
  const items = tidyCandidates(people);
  if (items.length === 0 && !open) return null;
  const chosen = items.filter((i) => !off.has(i.person.id));
  const close = () => { if (!f.busy) { setOpen(false); setDone(0); setTotal(0); setFailed([]); setOff(new Set()); } };
  const apply = async () => {
    setDone(0); setFailed([]); setTotal(chosen.length);
    const bad: string[] = [];
    for (const { person, to } of chosen) {
      try {
        const r = await updatePerson({ familyId, id: person.id, profile: await sealProfile(vaultKey, person.id, { ...person.p!, relation: to }) });
        if ("error" in r) bad.push(person.p!.name);
      } catch { bad.push(person.p!.name); }
      setDone((n) => n + 1);
    }
    setFailed(bad);
  };
  const finished = total > 0 && done === total && !f.busy;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}><WandSparklesIcon data-icon="inline-start" aria-hidden />{f.t("people.tidy.button")}</Button>
      <ResponsiveDialog open={open} onOpenChange={(o) => { if (!o) close(); }} title={f.t("people.tidy.title")} description={f.t("people.tidy.description")}>
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1">
            <legend className="sr-only">{f.t("people.tidy.title")}</legend>
            {items.length === 0 ? <p className="text-sm text-muted-foreground">{f.t("people.tidy.none")}</p> : items.map(({ person, to }) => (
              <label key={person.id} className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={!off.has(person.id)} disabled={f.busy}
                  onChange={() => setOff((s) => { const n = new Set(s); if (!n.delete(person.id)) n.add(person.id); return n; })} />
                <span className="min-w-0 text-sm">
                  <span className="font-medium">{person.p!.name}</span>{" "}
                  <span className="text-muted-foreground">{person.p!.relation} → {displayRelation(to, locale)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {(f.busy || total > 0) && (
            <div className="flex flex-col gap-1">
              <Progress value={total ? (done / total) * 100 : 0} aria-label={f.t("people.tidy.progress", { done, total })} />
              <p role="status" className="text-sm text-muted-foreground">{f.t("people.tidy.progress", { done, total })}</p>
            </div>
          )}
          <p role="alert" className="text-sm text-destructive empty:hidden">{failed.length ? f.t("people.tidy.failed", { names: failed.join(", ") }) : ""}</p>
          {finished && failed.length === 0 && <p role="status" className="text-sm">{f.t("people.tidy.done", { n: done })}</p>}
          <FormActions className="md:justify-end">
            <Button type="button" variant="outline" onClick={close} disabled={f.busy}>{f.t("people.tidy.close")}</Button>
            <Button type="button" onClick={() => void f.run(async () => { await apply(); })} disabled={f.busy || chosen.length === 0}>{f.t("people.tidy.apply", { n: chosen.length })}</Button>
          </FormActions>
        </div>
      </ResponsiveDialog>
    </>
  );
}
