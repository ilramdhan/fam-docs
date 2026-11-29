import "server-only";
import { getEnv } from "@/env";

/** Minimal Resend REST call (SPEC §2: no SDK). Phase 7 extends this for reminders. */
export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  const env = getEnv();
  if (process.env.NODE_ENV !== "production" && !env.RESEND_API_KEY) {
    console.info(`[email:dev] to=${to} subject=${subject}\n${text}`); // dev only: may contain a one-time link
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend failed: HTTP ${res.status}`); // never include body/link: may echo the token
}
