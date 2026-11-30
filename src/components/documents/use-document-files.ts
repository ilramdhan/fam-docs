"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import type { Bytes } from "@/lib/crypto/codec";
import { decryptFile } from "@/lib/crypto/file";
import { downloadUrl } from "@/server/actions/documents";
import { fileName } from "./filename";
import { errText, type Decrypted } from "./shared";

type DocFile = Decrypted["files"][number];
type Out = { ok: true; url: string } | { error: string };

/**
 * Fetch → decrypt in the browser → same-origin blob: URL. One hook for every place that opens or saves a file
 * (list row action, detail page). Errors become toasts; `busy` holds the file id being worked on (or "all").
 */
export function useDocumentFiles(familyId: string) {
  const t = useTranslations("Docs");
  const [busy, setBusy] = useState<string | null>(null);

  const blobUrl = async (doc: Decrypted, f: DocFile): Promise<Out> => {
    if (!doc.dek) return { error: "DECRYPT" };
    const r = await downloadUrl({ familyId, documentId: doc.id, fileId: f.id });
    if ("error" in r) return r;
    const res = await fetch(r.url);
    if (!res.ok) return { error: "STORAGE" };
    let plain: Bytes;
    try { plain = await decryptFile(doc.dek, new Uint8Array(await res.arrayBuffer()), doc.id, f.id); } catch { return { error: "DECRYPT" }; }
    return { ok: true, url: URL.createObjectURL(new Blob([plain], { type: f.mimeType })) };
  };

  const save = (doc: Decrypted, f: DocFile, url: string) => {
    const ready = doc.files.filter((x) => x.ready);
    const name = fileName({ title: doc.meta?.title, category: doc.category, mimeType: f.mimeType, index: ready.indexOf(f), total: ready.length });
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const guard = async <T,>(id: string, fn: () => Promise<T | false>): Promise<T | false> => {
    setBusy(id);
    try { return await fn(); } catch { toast.error(t("errors.GENERIC")); return false; } finally { setBusy(null); }
  };

  /** Decrypted blob URL for inline preview. Caller owns it and must revoke it. */
  const preview = (doc: Decrypted, f: DocFile) => guard(f.id, async () => {
    const r = await blobUrl(doc, f);
    if ("error" in r) { toast.error(errText(t, r.error)); return false; }
    return r.url;
  });

  const download = (doc: Decrypted, f: DocFile) => guard(f.id, async () => {
    const r = await blobUrl(doc, f);
    if ("error" in r) { toast.error(errText(t, r.error)); return false; }
    save(doc, f, r.url);
    return true;
  });

  /** Sequential on purpose: one decrypted file in memory at a time, and browsers allow consecutive downloads. */
  const downloadAll = (doc: Decrypted) => guard("all", async () => {
    const ready = doc.files.filter((x) => x.ready);
    for (const [i, f] of ready.entries()) {
      const r = await blobUrl(doc, f);
      if ("error" in r) { toast.error(errText(t, r.error)); return false; }
      save(doc, f, r.url);
      if (i < ready.length - 1) await new Promise((ok) => setTimeout(ok, 300)); // let the browser start each save
    }
    toast.success(t("detail.downloaded", { n: ready.length }));
    return true;
  });

  return { busy, preview, download, downloadAll };
}
