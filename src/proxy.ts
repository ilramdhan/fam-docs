import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { r2Origin } from "@/lib/docs";

const intl = createMiddleware(routing);
const dev = process.env.NODE_ENV === "development";
// Risk e: exactly one storage origin (validated in r2Origin, so it can't inject CSP). Misconfigured = no storage access.
const storage = (() => {
  try { return r2Origin({ R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID, R2_ENDPOINT: process.env.R2_ENDPOINT || undefined }) ?? ""; } catch { return ""; }
})();

function csp(nonce: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ""}`,
    // ponytail: inline styles needed by Next/Radix/sonner; tighten with style nonces if they support it.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self' ${storage} https://challenges.cloudflare.com`.replace("  ", " "),
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src https://challenges.cloudflare.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
}

export default function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = csp(nonce);

  // Pass nonce + CSP to Next so it can nonce its own scripts.
  request.headers.set("x-nonce", nonce);
  request.headers.set("content-security-policy", policy);

  const response = request.nextUrl.pathname.startsWith("/api") ? NextResponse.next({ request }) : intl(request);
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  );
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
