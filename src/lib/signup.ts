/** Bump when the privacy policy changes materially; stored in users.pdp_consent_version (SPEC §9). */
export const PDP_CONSENT_VERSION = "2026-11-29";

export type SignupDecision = "owner" | "user" | null;

/** Closed signup (SPEC §4.4): first user ever = owner; afterwards only public mode or a pending invite. */
export function decideSignup(i: { userCount: number; publicSignup: boolean; hasInvite: boolean }): SignupDecision {
  if (i.userCount === 0) return "owner";
  return i.publicSignup || i.hasInvite ? "user" : null;
}

/** Client must send explicit consent for the *current* policy version; the timestamp is set server-side. */
export function hasConsent(body: unknown): boolean {
  const b = body as { pdpConsent?: unknown; consentVersion?: unknown } | null | undefined;
  return b?.pdpConsent === true && b.consentVersion === PDP_CONSENT_VERSION;
}
