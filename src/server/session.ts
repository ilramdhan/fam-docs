import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { getEnv } from "@/env";
import { routing } from "@/i18n/routing";
import { getAuth, SESSION_FRESH_AGE } from "@/server/auth";

/** For route handlers / API: null when signed out (caller returns 401). */
export async function getSession() {
  return getAuth().api.getSession({ headers: await headers() });
}

/** For pages / server actions: redirects to sign-in when signed out (or when `fresh` and the session is older than 10 min). */
export async function requireSession(locale = "id", opts: { fresh?: boolean } = {}) {
  const s = await getSession();
  const stale = s && opts.fresh && Date.now() - new Date(s.session.createdAt).getTime() >= SESSION_FRESH_AGE * 1000;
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
  };
}
