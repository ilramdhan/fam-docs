import { z } from "zod";

export const PAGE_SIZE = 50;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)));
/** Each field is validated on its own: a bad one is dropped (= no filter), never passed to SQL. */
const fields = {
  action: z.string().regex(/^[a-z_.]{1,40}$/), // exact action, or a prefix ending in "." (e.g. "doc.")
  actor: z.uuid(),
  from: day,
  to: day,
  before: z.string().regex(/^\d{1,18}$/), // audit_logs.id cursor
};
export type AuditFilter = { [K in keyof typeof fields]?: string };

export function parseFilter(sp: Record<string, string | string[] | undefined>): AuditFilter {
  const out: AuditFilter = {};
  for (const k of Object.keys(fields) as (keyof typeof fields)[]) {
    const v = sp[k];
    const r = fields[k].safeParse(Array.isArray(v) ? v[0] : v);
    if (r.success) out[k] = r.data;
  }
  return out;
}

/** Day after `d` (YYYY-MM-DD, UTC), for an exclusive upper bound on `to`. */
export const nextDay = (d: string) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);

/** Metadata is rendered only when it is a small flat object of scalars; otherwise hidden. */
export function metaText(m: unknown): string | null {
  if (!m || typeof m !== "object" || Array.isArray(m)) return null;
  const e = Object.entries(m);
  if (e.length === 0 || e.length > 6) return null;
  if (!e.every(([, v]) => ["string", "number", "boolean"].includes(typeof v))) return null;
  return e.map(([k, v]) => `${k}=${String(v).slice(0, 60)}`).join(", ");
}
