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
import { exportGedcom, GEDCOM_MAX_BYTES, GedcomError, IMPORT_MAX_CHARS, importGedcom, type GedcomImport } from "@/lib/gedcom";
import { sealProfile, type Profile } from "@/lib/person";
import { createPeople } from "@/server/actions/documents";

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
      setData(importGedcom(new Uint8Array(await file.arrayBuffer()), { birth: f.t("people.gedcom.noteBirth"), death: f.t("people.gedcom.noteDeath") }));
      setDone(0); setErr("");
    } catch (x) {
      setData(null);
      toast.error(f.t(`people.gedcom.errors.${x instanceof GedcomError ? x.code : "READ"}`));
    }
  };
  const total = data?.people.length ?? 0;
  const run = () => data && void f.run(async () => {
    setErr("");
    // Seal locally (progress), then one atomic server call: everyone is added or nobody is.
    const people: { id: string; profile: string }[] = [];
    for (const [i, x] of data.people.entries()) {
      people.push({ id: x.id, profile: await sealProfile(vaultKey, x.id, x.profile) });
      setDone(i + 1);
    }
    if (people.reduce((n, x) => n + x.profile.length, 0) > IMPORT_MAX_CHARS) { setErr(f.t("people.gedcom.errors.SEALED_TOO_BIG")); return { error: "INVALID" }; }
    const r = await createPeople({ familyId, people });
    if ("error" in r) return r;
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
          <p className="text-sm text-muted-foreground">{f.t("people.gedcom.atomic")}</p>
          {f.busy && (
            <div className="flex flex-col gap-2">
              <Progress value={total ? (done / total) * 100 : 0} aria-label={f.t("people.gedcom.progress", { done, total })} />
              <p role="status" className="text-sm text-muted-foreground">{f.t("people.gedcom.progress", { done, total })}</p>
            </div>
          )}
          <FormAlert msg={err || f.error} />
          <FormActions className="md:justify-end">
            <Button type="button" variant="outline" disabled={f.busy} onClick={close}>{f.t("cancel")}</Button>
            <Button type="button" disabled={f.busy || total === 0} onClick={run}><BusyLabel busy={f.busy}>{f.t("people.gedcom.confirm")}</BusyLabel></Button>
          </FormActions>
        </div>
      </ResponsiveDialog>
    </>
  );
}
