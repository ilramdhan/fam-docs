import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl({
  poweredByHeader: false,
  // One switch for server and client: DEMO_MODE is inlined for the UI (hide blocked actions).
  env: { NEXT_PUBLIC_DEMO_MODE: process.env.DEMO_MODE === "true" ? "true" : "false" },
  outputFileTracingIncludes: { "/[locale]/privacy": ["./docs/legal/PRIVACY*.md"], "/[locale]/terms": ["./docs/legal/TERMS*.md"] },
  // The SW script must always be revalidated so updates roll out.
  // Static files (paths with a dot) skip proxy.ts, so give them the baseline headers here too.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    },
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
  ],
});
