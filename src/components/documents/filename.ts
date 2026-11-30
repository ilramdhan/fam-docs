/** Download names for decrypted files. Pure; never trusts anything but our own MIME allowlist for the extension. */
const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "application/pdf": "pdf",
};

/** ASCII slug: no path separators, dots, control chars or reserved names survive. */
export const slug = (s: string) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");

/** `<title-slug or category>[-<n>].<ext>`; index only when the document has more than one file. */
export function fileName({ title, category, mimeType, index, total }: {
  title?: string | null; category: string; mimeType: string; index: number; total: number;
}) {
  const base = slug(title ?? "") || slug(category) || "document";
  return `${base}${total > 1 ? `-${index + 1}` : ""}.${EXT[mimeType] ?? "bin"}`;
}
