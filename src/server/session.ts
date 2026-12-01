import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { getEnv } from "@/env";
import { routing } from "@/i18n/routing";
import { getAuth, SESSION_FRESH_AGE } from "@/server/auth";

/** For route handlers / API: null when signed out (caller returns 401). */
// cache(): layout + page + guards all ask; one DB lookup per request instead of 3–4.
export const getSession = cache(async () => {
  const h = await headers(); // first: bails out of prerender before getAuth() builds auth without env
  return getAuth().api.getSession({ headers: h });
});

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>;
/** Signed in within the last 10 min (SPEC §4.4 re-auth window). */
export const isFresh = (s: Session) => Date.now() - new Date(s.session.createdAt).getTime() < SESSION_FRESH_AGE * 1000;

/** For pages / server actions: redirects to sign-in when signed out (or when `fresh` and the session is older than 10 min). */
export async function requireSession(locale = "id", opts: { fresh?: boolean } = {}) {
  const s = await getSession();
  const stale = s && opts.fresh && !isFresh(s);
  const l = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale; // never build a redirect from raw input
  if (!s || stale) redirect(`/${l}/sign-in${stale ? "?reauth=1" : ""}`);
  return s;
}

/** Props every auth page needs: public Turnstile key, CSP nonce for its script, Google availability. */
export async function authPageProps() {
  const env = getEnv();
  return {
    captcha: { siteKey: env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, nonce: (await headers()).get("x-nonce") ?? undefined },
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    demo: env.DEMO_MODE && env.DEMO_EMAIL && env.DEMO_PASSWORD ? { email: env.DEMO_EMAIL, password: env.DEMO_PASSWORD } : undefined,
  };
}
