# FamDocs — Execution State

Sumber kebenaran desain: `docs/SPEC.md`. File ini = progres + handoff antar sesi.

## Aturan eksekusi
- Setiap fase dikerjakan oleh **sub-agent** (Agent tool) dengan model dinamis:
  **haiku** = ringan/mekanis (docs, template, config), **sonnet** = sedang (CRUD, UI, integrasi), **opus** = berat/berisiko (crypto, auth, RBAC, security review).
- Orchestrator (sesi utama) hanya: baca STATE+SPEC bagian relevan → spawn sub-agent dengan brief sempit → verifikasi (`pnpm lint && pnpm typecheck && pnpm test && pnpm build`) → update file ini → tulis prompt handoff.
- Sub-agent wajib memuat skill yang tercantum (via Skill tool) sebelum menulis kode.
- Setelah fase terverifikasi: **commit + push** ke `origin main` (permintaan user 2026-11-29).
- Semua deps/plugin/framework harus versi **latest**: jalankan `pnpm outdated` tiap fase; penyimpangan wajib dicatat alasannya di sini.

## Fase

| # | Fase | Model | Skills | Status |
|---|---|---|---|---|
| 0 | Spec & plan | opus | — | ✅ done |
| 1 | Scaffold: Next 16, TS strict, Tailwind 4, shadcn, theme dark/light, next-intl (id/en), struktur folder, env.ts, vitest, ESLint, CI, templates GitHub, LICENSE | sonnet | nextjs-app-router-patterns, tailwind-4-docs, shadcn, github-actions-hardening | ✅ done |
| 2 | DB schema (drizzle) + migrasi + trigger audit append-only + seed dev | sonnet | supabase-postgres-best-practices, database-migration | ✅ done (seed ditunda → setelah Fase 4) |
| 3 | Auth (better-auth: email/pw, 2FA, passkey, Google, Turnstile, rate limit, closed signup) + proxy.ts CSP/security headers | opus | security-review, code-review-security, find-docs | ✅ done |
| 4 | Crypto core `lib/crypto` + tests + setup-vault/unlock/recover UI | opus | security-review, sharp-edges | ⬜ |
| 5 | Family, RBAC, invitations, key grant + fingerprint | opus | security-review | ⬜ |
| 6 | Documents & persons: presign R2, upload/download terenkripsi, renew, kuota | opus | security-review, vercel-react-best-practices | ⬜ |
| 7 | Reminders: cron harian, email Resend, prefs | sonnet | — | ⬜ |
| 8 | Audit trail UI + dashboard monitoring + health check | sonnet | dataviz, ui-ux-pro-max | ⬜ |
| 9 | UI polish Apple-style, responsive, a11y, PWA (manifest + sw) | sonnet | impeccable, awesome-design-md, accessibility, web-design-guidelines | ⬜ |
| 10 | UU PDP: consent, privacy/terms ID/EN, export, hapus akun, retensi cron | sonnet | — | ⬜ |
| 11 | README ID/EN, SETUP guide non-coder, Deploy button, vercel.json | haiku | — | ⬜ |
| 12 | Security review akhir + fix | opus | security-review, code-review-security, gha-security-review, supply-chain-risk-auditor | ⬜ |

## Log
- 2026-11-29 — Fase 0 selesai: SPEC.md disetujui (E2E zero-knowledge, Neon+R2+Resend, login email/2FA/passkey/Google, ID+EN, MVP lengkap).
- 2026-11-29 — Fase 1 selesai (sonnet). Diverifikasi orchestrator: lint/typecheck/test/build hijau; dev server `/id` 200, CSP nonce + HSTS + nosniff aktif. Belum di-commit.
- 2026-11-29 — Repo GitHub: https://github.com/ilramdhan/fam-docs (remote `origin` ditambahkan, `OWNER` di issue template diganti). Belum di-push.
- 2026-11-29 — Fase 2 selesai (sonnet). Diverifikasi orchestrator: lint/typecheck/test/build hijau; migrasi diuji ulang di Docker postgres:17 (18 tabel, migrate 2x idempoten, UPDATE/DELETE audit_logs ditolak, `purge_audit_logs()` hanya hapus baris >365 hari). Seed dev ditunda (data E2E butuh crypto Fase 4). Belum di-commit.
- 2026-11-29 — Fase 0–2 di-commit & push (baseline).
- 2026-11-29 — Fase 3 selesai (opus). Diverifikasi orchestrator: lint/typecheck/test(6)/build hijau. Uji nyata di Docker postgres:17 + prod build oleh sub-agent: owner pertama, signup ke-2 403, undangan butuh token+email, 6 signup paralel → 1 owner, rate limit sign-in 429 setelah 5, reset password cabut sesi, TOTP OK. Passkey & Google hanya typecheck.

## Catatan teknis (wajib dibaca fase berikut)
- Versi: next 16.4.6, react 19.3.1, typescript 5.9.3 (bukan 7), tailwind 4.3.5, zod 4.6.7, next-intl 4.16.2, next-themes 0.4.6, vitest 5.1.2, eslint 10.16.0, drizzle-kit 0.31.11.
- Shell: `cat` di-alias ke `bat` → pakai `/bin/cat`.
- `drizzle.config.ts` → schema `src/server/db/schema.ts`, migrasi `./drizzle`.
- `src/proxy.ts`: next-intl dilewati untuk `/api`; nonce via header `x-nonce`, dibaca di `src/app/[locale]/layout.tsx`. `<html lang>` ada di locale layout (root layout hanya passthrough).
- `getEnv()` di `src/env.ts`; `SKIP_ENV_VALIDATION=1` untuk build CI.
- shadcn: import `cn` dari `@/lib/utils`; `src/components/ui/**` dikecualikan dari eslint. Tambah komponen dengan `npx shadcn@latest add <name>`.
- CSP `style-src 'unsafe-inline'` (ponytail, karena Radix/Next inline style).
- Versi DB/auth: drizzle-orm 0.45.4, postgres 4.1.1, better-auth 1.7.28, @better-auth/passkey 1.7.28 (paket terpisah), server-only.
- DB: `getDb()` di `src/server/db/index.ts` (lazy, `prepare:false`, `max:1`, cache globalThis). Migrasi: `0000_extensions` (citext) → `0001_init` → `0002_audit_append_only`. Migrasi custom baru: `pnpm drizzle-kit generate --custom --name=<x>`.
- better-auth (Fase 3): `drizzleAdapter(db, { provider: "pg", schema, usePlural: true })` (tabel `users/sessions/accounts/verifications/two_factors/passkeys/rate_limits`; key export `twoFactors`, `rateLimits` — tambah `modelName` bila adapter tak menemukan); `advanced.database.generateId: false` (uuid dari DB) atau `"uuid"`; `user.additionalFields`: `locale` (default "id"), `instanceRole` (`input:false`, enum owner|user), `pdpConsentAt` (date), `pdpConsentVersion` (string); `rateLimit: { storage: "database" }`. `users.email` = text unique (better-auth lowercase sendiri); `invitations.email` = citext.
- `audit_logs.family_id/actor_user_id` **tanpa FK** (SET NULL = UPDATE, diblok trigger append-only) → jangan andalkan join ke users. Purge hanya via `select purge_audit_logs()` (SECURITY DEFINER). `ponytail:` app role terpisah non-owner = upgrade path.
- `documents.person_id` NOT NULL + restrict (persons soft-delete). `families.require_2fa` default true, kuota default 1 GiB, CHECK `storage_used_bytes >= 0`.
- Deploy: `vercel.json` buildCommand `drizzle-kit migrate && next build` → DATABASE_URL harus tersedia saat build (Fase 11: dokumentasikan; jika pooler Neon bermasalah saat migrate, pakai URL unpooled).
- Ide lanjutan: unique index `(family_id, email) WHERE accepted_at IS NULL` di invitations bila perlu cegah undangan ganda (Fase 5).
- Auth (Fase 3): `src/server/auth.ts` (lazy), `src/server/session.ts` (`getSession`, `requireSession(locale,{fresh})`, `authPageProps`), `src/lib/auth-client.ts`, `src/server/email.ts` (Resend via fetch; dev tanpa key → log). Gate signup di `databaseHooks.user.create.before` (logika murni `src/lib/signup.ts`); migrasi `0003_single_owner` = partial unique index satu owner.
- **Token undangan** disimpan `sha256(utf8 token)` di `invitations.token_hash`; sign-up membaca `?invite=` → field `inviteToken`. Fase 5 wajib mint dengan cara sama.
- Captcha Turnstile di `/sign-up/email`, `/sign-in/email`, `/request-password-reset`, `/reset-password`. Test keys Cloudflare: site `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`.
- Cookie `__Secure-famdocs.*` (prod), sesi 7 hari, freshAge 10 menit. IP dari `x-forwarded-for` (Vercel); self-host butuh `ipAddressHeaders`.
- Passkey rpID dari `APP_URL` → mengganti APP_URL merusak passkey lama.
- Terbuka: (a) enumerasi email di sign-up ("user already exists") → pertimbangkan respons generik; (b) belum ada verifikasi email (penting bila public signup) → Fase 7; (c) `families.require_2fa` belum ditegakkan, passkey melewati TOTP → Fase 5; (d) Turnstile `allowedHostnames` off → nyalakan di prod; (e) CSP R2 wildcard → persempit Fase 6; (f) halaman /privacy /terms → Fase 10.

## Catatan / keputusan terbuka
- Lisensi default AGPL-3.0 (ganti ke MIT jika user minta).

## Prompt handoff (copy ke sesi baru)

```
Lanjutkan proyek FamDocs di /Users/ilhamramadhan/WebstormProjects/fam-docs.
Baca docs/STATE.md (progres, aturan eksekusi, catatan teknis — terutama catatan better-auth dari Fase 2) lalu bagian relevan docs/SPEC.md (§2, §4.4, §9, §11).
Kerjakan Fase 3 — Auth: src/server/auth.ts (better-auth + drizzleAdapter sesuai catatan STATE: email/password, plugin twoFactor (TOTP), passkey (@better-auth/passkey), Google OAuth opsional bila env ada, captcha Turnstile di sign-up/sign-in/forgot-password, rate limit storage database (login 5/menit/IP), signup tertutup: user pertama = instanceRole owner, selanjutnya hanya via undangan kecuali ALLOW_PUBLIC_SIGNUP, cookie __Secure- 7 hari, freshAge 10 menit), route src/app/api/auth/[...all]/route.ts, auth client, halaman (auth) sign-in/sign-up (checkbox consent PDP + versi)/forgot/reset/2FA ID+EN minimal, helper requireSession; review src/proxy.ts CSP/security headers (tambah Turnstile + R2 origin di connect-src). Update .env.example bila perlu.
Eksekusi via sub-agent model opus dengan skill security-review, code-review-security, find-docs (cek API better-auth 1.7 yang terpasang di node_modules). Orchestrator verifikasi (pnpm lint && pnpm typecheck && pnpm test && SKIP_ENV_VALIDATION=1 pnpm build; uji alur sign-up/sign-in nyata ke Postgres Docker bila memungkinkan), update docs/STATE.md, lalu berikan prompt handoff Fase 4. Jangan commit kecuali saya minta.
```
