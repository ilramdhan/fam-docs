# Demo seeder

Fills the demo `seed` branch with fictional data through the real UI (docs/DEMO.id.md, step 4). Separate package so
the app never depends on Playwright. Node ≥ 22.18 (runs `.ts` directly).

1. Vercel demo: `DEMO_MODE=false`, `DATABASE_URL` = **`seed`** branch (unpooled), redeployed. Sign up the demo account,
   create the vault and the family "Keluarga Santoso (Demo)" by hand (no 2FA, no "require 2FA").
2. Quit Chrome, then start one the script can attach to (Turnstile rejects automation-launched browsers):
   ```sh
   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9222 \
     --user-data-dir=/tmp/famdocs-demo-chrome https://demo-famdocs.example.com/id/sign-in
   ```
   Sign in and unlock the vault in that window.
3. Run `pnpm install` at the repo root once (only `import type` from `@playwright/test` is used, erased at runtime): the seeder imports combobox/crop helpers and UI labels
   from `../../e2e/people-ui.ts` + `messages/*.json`, which type-check against the repo's `@playwright/test`. The CI e2e
   job exercises the same helpers, so a form change that breaks the seeder fails CI first. In another terminal (env file holds `APP_URL`, `DEMO_EMAIL`, `DEMO_PASSWORD`, `DEMO_PASSPHRASE`):
   ```sh
   cd scripts/demo-seed && npm install && node --env-file=../../.env.demo.local seed.ts
   ```
   Ends with `DONE. seeded_on=YYYY-MM-DD` → GitHub variable `DEMO_SEEDED_ON`.
4. Quit that Chrome (port 9222 lets any local program drive it) and `rm -rf /tmp/famdocs-demo-chrome`.
