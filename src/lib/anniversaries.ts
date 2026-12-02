/**
 * Birthdays & death anniversaries. Pure: the in-app card (client, from decrypted profiles) and the daily cron (server,
 * from the opt-in `person_reminders` month-day rows) share these rules. The server never sees a year or a name.
 */
import { addDays, daysLeft } from "./reminders";

export const ANNIVERSARY_KINDS = ["birthday", "death"] as const;
export type AnniversaryKind = (typeof ANNIVERSARY_KINDS)[number];
export const MONTH_DAY_RE = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** Email steps (days before). Fixed: "in a week" and "today"; catch-up as with documents (see `threshold`). */
export const ANNIVERSARY_STEPS = [7, 0] as const;
export const UPCOMING_DAYS = 30;

const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** "YYYY-MM-DD" → "MM-DD". */
export const monthDay = (iso: string) => iso.slice(5, 10);

/** The occurrence of `md` on or after `today` (UTC days). 29 Feb falls on 28 Feb in common years. */
export function nextOccurrence(md: string, today: string): string {
  const at = (y: number) => `${y}-${md === "02-29" && !leap(y) ? "02-28" : md}`;
  const y = +today.slice(0, 4);
  return at(y) >= today ? at(y) : at(y + 1);
}

/** Month-days whose next occurrence is within [today, today+days] — the cron's `IN (…)` list. */
export function dueMonthDays(today: string, days: number): string[] {
  const out = new Set<string>();
  for (let i = 0; i <= days; i++) {
    const d = addDays(today, i);
    out.add(monthDay(d));
    if (monthDay(d) === "02-28" && !leap(+d.slice(0, 4))) out.add("02-29");
  }
  return [...out];
}

export type Upcoming = { id: string; kind: AnniversaryKind; on: string; days: number; years: number };

/** Next `days` days of birthdays (living people only) and death anniversaries, soonest first. `years` = age / years since. */
export function upcoming(
  people: { id: string; deleted?: boolean; p: { birthDate?: string; deathDate?: string } | null }[], today: string, days = UPCOMING_DAYS,
): Upcoming[] {
  const out: Upcoming[] = [];
  for (const x of people) {
    if (x.deleted || !x.p) continue;
    const add = (kind: AnniversaryKind, iso?: string) => {
      if (!iso) return;
      const on = nextOccurrence(monthDay(iso), today), left = daysLeft(on, today);
      if (left <= days) out.push({ id: x.id, kind, on, days: left, years: +on.slice(0, 4) - +iso.slice(0, 4) });
    };
    if (!x.p.deathDate) add("birthday", x.p.birthDate);
    add("death", x.p.deathDate);
  }
  return out.sort((a, b) => a.days - b.days || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
}

/** The month-day the server should hold for (person, kind), or null when there is nothing to remind (no date / birthday of a deceased person). */
export function wantedMonthDay(p: { birthDate?: string; deathDate?: string } | null, kind: AnniversaryKind): string | null {
  if (!p) return null;
  if (kind === "birthday") return p.birthDate && !p.deathDate ? monthDay(p.birthDate) : null;
  return p.deathDate ? monthDay(p.deathDate) : null;
}

const COPY = {
  id: {
    subject: (n: number) => `FamDocs: ${n} tanggal keluarga mendatang`,
    intro: "Pengingat tanggal penting keluarga:",
    kind: { birthday: "Ulang tahun anggota keluarga", death: "Peringatan wafat anggota keluarga" },
    when: (d: number, date: string) => (d === 0 ? "hari ini" : `dalam ${d} hari (${date})`),
    outro: (url: string) => `Buka FamDocs untuk melihat siapa: ${url}\n\nPengingat ini bisa dimatikan per orang di halaman Orang.`,
    tag: "id-ID",
  },
  en: {
    subject: (n: number) => `FamDocs: ${n} upcoming family date${n === 1 ? "" : "s"}`,
    intro: "Upcoming family dates:",
    kind: { birthday: "A family member's birthday", death: "A family member's death anniversary" },
    when: (d: number, date: string) => (d === 0 ? "today" : `in ${d} day${d === 1 ? "" : "s"} (${date})`),
    outro: (url: string) => `Open FamDocs to see who: ${url}\n\nTurn these off per person on the People page.`,
    tag: "en-GB",
  },
} as const;

/** Never names, years or ages (SPEC §4.3): only kind + day. The items carry nothing else, so nothing else can leak. */
export function anniversaryEmail(locale: string, items: { kind: AnniversaryKind; on: string; days: number }[], appUrl: string) {
  const c = COPY[locale === "en" ? "en" : "id"];
  const fmt = new Intl.DateTimeFormat(c.tag, { day: "numeric", month: "short", timeZone: "UTC" });
  const lines = [...items].sort((a, b) => a.days - b.days || a.kind.localeCompare(b.kind))
    .map((i) => `- ${c.kind[i.kind]}: ${c.when(i.days, fmt.format(new Date(`${i.on}T00:00:00Z`)))}`);
  return { subject: c.subject(items.length), text: [c.intro, "", ...lines, "", c.outro(appUrl)].join("\n") };
}
