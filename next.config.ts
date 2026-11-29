import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl({
  poweredByHeader: false,
  outputFileTracingIncludes: { "/[locale]/privacy": ["./docs/legal/PRIVACY*.md"], "/[locale]/terms": ["./docs/legal/TERMS*.md"] },
  // The SW script must always be revalidated so updates roll out.
  headers: async () => [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }],
});
