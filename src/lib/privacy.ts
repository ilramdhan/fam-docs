import { removeError, type Role } from "@/lib/rbac";

type Row = { userId: string; role: Role; status: "pending_key" | "active" };

/**
 * Account deletion (SPEC §9), per family the user belongs to: sole member → the whole family goes; otherwise the user
 * leaves exactly like removeMember(self) — so the last *active* owner blocks (a pending owner never strands a family).
 */
export function deletionPlan(userId: string, families: { familyId: string; rows: Row[] }[]) {
  const plan = { purge: [] as string[], leave: [] as string[], blocked: [] as string[] };
  for (const { familyId, rows } of families) {
    const me = rows.find((r) => r.userId === userId);
    if (!me) continue;
    if (rows.length === 1) { plan.purge.push(familyId); continue; }
    const owners = me.status === "active" ? rows.filter((r) => r.role === "owner" && r.status === "active").length : Infinity;
    (removeError(me.role, me.role, owners, true) ? plan.blocked : plan.leave).push(familyId);
  }
  return plan;
}

export const exportFilename = (now = new Date()) => `famdocs-export-${now.toISOString().slice(0, 10)}.json`;

export const EXPORT_INSTRUCTIONS = {
  en: "Encrypted fields (vault keys, grants, person profiles, document metadata, DEKs) are exported as-is, base64 ciphertext. "
    + "Document files stay encrypted in storage under their objectKey; download and decrypt them in the FamDocs app with your vault passphrase (or recovery key).",
  id: "Field terenkripsi (kunci vault, grant, profil orang, metadata dokumen, DEK) diekspor apa adanya sebagai ciphertext base64. "
    + "File dokumen tetap terenkripsi di storage sesuai objectKey; unduh dan dekripsi di aplikasi FamDocs dengan passphrase vault (atau recovery key).",
};
