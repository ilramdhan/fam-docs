import "server-only";
import { getEnv } from "@/env";

/** not_configured: no API key · rejected: Resend refused (401/403/422: bad key, unverified domain, testing sender) · network: unreachable, 429, 5xx. */
export type EmailErrorCode = "not_configured" | "rejected" | "network";

/** Thrown by sendEmail; `code` is safe to show in the UI (no link, no provider body). */
export class EmailError extends Error {
  constructor(readonly code: EmailErrorCode) { super(`email ${code}`); this.name = "EmailError"; }
}

/**
 * Minimal Resend REST call (SPEC §2: no SDK). Returns false when nothing was delivered because dev has no
 * RESEND_API_KEY (the mail is console-logged instead); throws EmailError on provider/network failure.
 */
export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const env = getEnv();
  if (env.DEMO_MODE) return false; // demo: never mail anyone (seed addresses are fake; visitors are anonymous)
  if (!env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") { console.error("[email] RESEND_API_KEY missing"); throw new EmailError("not_configured"); }
    console.info(`[email:dev] to=${to} subject=${subject}\n${text}`); // dev only: may contain a one-time link
    return false;
  }
  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    console.error("[email] Resend unreachable", e instanceof Error ? e.name : "error");
    throw new EmailError("network");
  }
  if (!res.ok) {
    // Resend error bodies don't echo the request (no link), but `message` may quote addresses: those are redacted.
    const body = (await res.json().catch(() => null)) as { name?: unknown; message?: unknown } | null;
    const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\S+@\S+/g, "<email>").slice(0, n) : "");
    console.error("[email] Resend failed", res.status, str(body?.name, 60) || "unknown", str(body?.message, 200));
    throw new EmailError(res.status === 429 || res.status >= 500 ? "network" : "rejected");
  }
  void res.body?.cancel();
  return true;
}
