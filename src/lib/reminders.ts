/** Reminder rules (SPEC §7). Pure: used by the daily cron (authoritative) and the settings form (choices). */
import en from "../../messages/en.json";
import id from "../../messages/id.json";
import type { Category } from "./docs";

export const DEFAULT_REMINDER_DAYS = [90, 30, 7, 1, 0] as const;
/** Choices offered in settings. Server accepts any 0..365 (≤ 10 unique), mirrored by a DB CHECK. */
export const REMINDER_DAY_OPTIONS = [90, 60, 30, 14, 7, 3, 1, 0] as const;
export const MAX_REMINDER_DAY = 365;
export const MAX_REMINDER_DAYS = 10;
export const EMAIL_CAP = 90; // SPEC §7: Resend free tier, per run

const DAY_MS = 86_400_000;
export const utcToday = (now = new Date()) => now.toISOString().slice(0, 10);
/** Whole days from `today` to `expiresAt` (both YYYY-MM-DD, UTC). */
export const daysLeft = (expiresAt: string, today: string) => Math.round((Date.parse(expiresAt) - Date.parse(today)) / DAY_MS);
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);

/**
 * The reminder step due for a document with `left` days left: the smallest configured day ≥ left.
 * A missed run (or a cap overflow) still sends the step the user is now in, exactly once per step,
 * because the cron logs (doc, user, step, expires_at). null = nothing due (expired or too far out).
 */
export function threshold(left: number, days: readonly number[]): number | null {
  if (left < 0) return null;
  let best: number | null = null;
  for (const d of days) if (d >= left && (best === null || d < best)) best = d;
  return best;
}

type Locale = "id" | "en";
const COPY = {
  id: {
    subject: (n: number) => `FamDocs: ${n} dokumen segera kedaluwarsa`,
    intro: "Pengingat dokumen keluarga yang segera kedaluwarsa:",
    line: (n: number, cat: string, date: string) => `- ${n} dokumen ${cat}, kedaluwarsa ${date}`,
    outro: (url: string) => `Buka FamDocs untuk detailnya: ${url}\n\nUbah pengingat di Pengaturan.`,
    tag: "id-ID",
  },
  en: {
    subject: (n: number) => `FamDocs: ${n} document${n === 1 ? "" : "s"} expiring soon`,
    intro: "Family documents expiring soon:",
    line: (n: number, cat: string, date: string) => `- ${n} ${cat} document${n === 1 ? "" : "s"}, expires ${date}`,
    outro: (url: string) => `Open FamDocs for details: ${url}\n\nChange reminders in Settings.`,
    tag: "en-GB",
  },
} as const;
const LABELS = { id: id.Docs.categories, en: en.Docs.categories } as const;

/**
 * Digest email. Only category + expiry date + counts (SPEC §4.3): never names, numbers, people or families.
 * The items carry nothing else, so nothing else can leak.
 */
export function digestEmail(locale: string, items: { category: Category; expiresAt: string }[], appUrl: string) {
  const l: Locale = locale === "en" ? "en" : "id";
  const c = COPY[l];
  const fmt = new Intl.DateTimeFormat(c.tag, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const groups = new Map<string, { category: Category; expiresAt: string; n: number }>();
  for (const i of items) {
    const k = `${i.expiresAt}|${i.category}`;
    const g = groups.get(k);
    if (g) g.n++;
    else groups.set(k, { ...i, n: 1 });
  }
  const lines = [...groups.values()].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt) || a.category.localeCompare(b.category))
    .map((g) => c.line(g.n, LABELS[l][g.category], fmt.format(new Date(g.expiresAt))));
  return { subject: c.subject(items.length), text: [c.intro, "", ...lines, "", c.outro(appUrl)].join("\n") };
}

const VERIFY = {
  id: { subject: "FamDocs: verifikasi email", text: (u: string) => `Verifikasi alamat email FamDocs-mu (berlaku 1 jam):\n${u}\n\nAbaikan email ini bila kamu tidak mendaftar.` },
  en: { subject: "FamDocs: verify your email", text: (u: string) => `Verify your FamDocs email address (valid 1 hour):\n${u}\n\nIgnore this email if you did not sign up.` },
} as const;
export const verifyEmail = (locale: unknown, url: string) => {
  const v = VERIFY[locale === "en" ? "en" : "id"];
  return { subject: v.subject, text: v.text(url) };
};
