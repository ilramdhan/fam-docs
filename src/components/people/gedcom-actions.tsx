"use client";

import { DownloadIcon, UploadIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { ResponsiveDialog } from "@/components/common/responsive-dialog";
import { BusyLabel, useRun } from "@/components/family-forms";
import { FormActions, FormAlert } from "@/components/form-ui";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { exportGedcom, GEDCOM_MAX_BYTES, GedcomError, importGedcom, type GedcomImport } from "@/lib/gedcom";
import { sealProfile, type Profile } from "@/lib/person";
import { createPerson } from "@/server/actions/documents";

/** Plaintext download built in the browser: the file is NOT encrypted (the toast says so). */
export function GedcomExport({ people }: { people: { id: string; p: Profile | null }[] }) {
  const t = useTranslations("Docs");
  const go = () => {
    if (!people.some((x) => x.p)) { toast.error(t("people.gedcom.exportEmpty")); return; }
    const url = URL.createObjectURL(new Blob([exportGedcom(people)], { type: "text/plain;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `famdocs-${new Date().toISOString().slice(0, 10)}.ged` });
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t("people.gedcom.exported"));
  };
  return <Button variant="outline" onClick={go}><DownloadIcon data-icon="inline-start" aria-hidden />{t("people.gedcom.export")}</Button>;
}

export function GedcomImportButton({ familyId, vaultKey }: { familyId: string; vaultKey: CryptoKey }) {
  const f = useRun("Docs");
  const input = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<GedcomImport | null>(null);
  const [done, setDone] = useState(0);
  const [err, setErr] = useState("");
  const close = () => { if (!f.busy) { setData(null); setErr(""); setDone(0); f.setError(""); } };

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > GEDCOM_MAX_BYTES) throw new GedcomError("TOO_BIG");
      setData(importGedcom(await file.text()));
      setDone(0); setErr("");
    } catch (x) {
      setData(null);
      toast.error(f.t(`people.gedcom.errors.${x instanceof GedcomError ? x.code : "READ"}`));
    }
  };
  const total = data?.people.length ?? 0;
  const run = () => data && void f.run(async () => {
    for (const [i, x] of data.people.entries()) {
      const r = await createPerson({ familyId, id: x.id, profile: await sealProfile(vaultKey, x.id, x.profile) });
      if ("error" in r) return r;
      setDone(i + 1);
    }
    setData(null);
  }, { ok: f.t("people.gedcom.done", { count: total }) });

  return (
    <>
      <input ref={input} type="file" accept=".ged,.gedcom,text/plain" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void pick(e)} />
      <Button variant="outline" onClick={() => input.current?.click()}><UploadIcon data-icon="inline-start" aria-hidden />{f.t("people.gedcom.import")}</Button>
      <ResponsiveDialog open={data !== null} onOpenChange={(o) => { if (!o) close(); }} title={f.t("people.gedcom.previewTitle")}>
        <div className="flex flex-col gap-4 pb-1">
          <p role="status" className="text-sm">
            {f.t("people.gedcom.preview", { count: total })}{data && data.skipped > 0 && f.t("people.gedcom.previewSkipped", { skipped: data.skipped })}
          </p>
          {f.busy && (
            <div className="flex flex-col gap-2">
              <Progress value={total ? (done / total) * 100 : 0} aria-label={f.t("people.gedcom.progress", { done, total })} />
              <p role="status" className="text-sm text-muted-foreground">{f.t("people.gedcom.progress", { done, total })}</p>
            </div>
          )}
          <FormAlert msg={f.error || err} />
          <FormActions className="md:justify-end">
            <Button type="button" variant="outline" disabled={f.busy} onClick={close}>{f.t("cancel")}</Button>
            <Button type="button" disabled={f.busy || total === 0} onClick={run}><BusyLabel busy={f.busy}>{f.t("people.gedcom.confirm")}</BusyLabel></Button>
          </FormActions>
        </div>
      </ResponsiveDialog>
    </>
  );
}
