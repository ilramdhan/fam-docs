"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { MAX_REMINDER_DAY, MAX_REMINDER_DAYS } from "@/lib/reminders";
import { getDb } from "@/server/db";
import { auditLogs, notificationPrefs, users } from "@/server/db/schema";
import { getSession } from "@/server/session";

type Result = { ok: true } | { error: "INVALID" | "REAUTH" };

const schema = z.strictObject({
  emailEnabled: z.boolean(),
  reminderDays: z.array(z.number().int().min(0).max(MAX_REMINDER_DAY)).max(MAX_REMINDER_DAYS)
    .refine((d) => new Set(d).size === d.length, "duplicate days"),
  locale: z.enum(["id", "en"]),
});

/** User-scoped (no family data): own notification prefs + UI/email language. Audit has no family. */
export async function saveNotificationPrefs(input: unknown): Promise<Result> {
  const s = await getSession();
  if (!s) return { error: "REAUTH" };
  const p = schema.safeParse(input);
  if (!p.success) return { error: "INVALID" };
  const { locale, ...prefs } = p.data;
  const reminderDays = [...prefs.reminderDays].sort((a, b) => b - a);
  await getDb().transaction(async (tx) => {
    await tx.insert(notificationPrefs).values({ userId: s.user.id, emailEnabled: prefs.emailEnabled, reminderDays })
      .onConflictDoUpdate({ target: notificationPrefs.userId, set: { emailEnabled: prefs.emailEnabled, reminderDays } });
    await tx.update(users).set({ locale }).where(eq(users.id, s.user.id));
    await tx.insert(auditLogs).values({
      actorUserId: s.user.id, action: "settings.notifications", targetType: "user", targetId: s.user.id,
      metadata: { emailEnabled: prefs.emailEnabled, reminderDays, locale },
    });
  });
  return { ok: true };
}
