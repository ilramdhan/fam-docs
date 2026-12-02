// Preloaded into the test server via NODE_OPTIONS (playwright.config.ts). Test-only: nothing in src/ knows about it.
// env validation needs a non-empty RESEND_API_KEY; answer every api.resend.com call here so nothing leaves the machine.
const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url ?? String(input);
  if (url.startsWith("https://api.resend.com/")) return Response.json(url.endsWith("/domains") ? { data: [] } : { id: "e2e" });
  return real(input, init);
};
