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
| 4 | Crypto core `lib/crypto` + tests + setup-vault/unlock/recover UI | opus | security-review, sharp-edges | ✅ done |
| 5 | Family, RBAC, invitations, key grant + fingerprint | opus | security-review | ✅ done |
| 6 | Documents & persons: presign R2, upload/download terenkripsi, renew, kuota | opus | security-review, vercel-react-best-practices | ✅ done |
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
- 2026-11-29 — Fase 4 selesai (opus). Diverifikasi orchestrator: lint/typecheck/test(21)/build hijau. Sub-agent uji alur penuh di browser (Chromium) + prod build + postgres:17: setup→kit→unlock→lock→salah passphrase ditolak→recover→passphrase lama ditolak; POST langsung ke action dengan iterasi rendah/kdf_alg salah/envelope 0x02 → INVALID, setup ulang → EXISTS, tanpa sesi → REAUTH. Belum diuji: print layout, timer auto-lock, Safari/Firefox. Deps: hanya typescript & @types/node outdated (pengecualian, typescript-eslint 8.74.0 masih `<6.1.0`).
- 2026-11-29 — Fase 5 selesai (opus). Diverifikasi orchestrator: lint/typecheck/test(39)/build hijau; spot-check action family: semua lewat `requireFamily` di dalam tx, revoke/grant di-scope ke familyId. Sub-agent uji nyata Playwright + next dev + postgres:17 (undang/terima/grant/hapus, replay USED, WRONG_EMAIL, swap public key → STALE, LAST_OWNER, require_2fa memblokir, audit rows). Deps: tetap hanya typescript & @types/node outdated (typescript-eslint 8.74.0 masih `<6.1.0`).
- 2026-11-29 — Fase 6 selesai (opus). Diverifikasi orchestrator: lint/typecheck/test(47)/build hijau; spot-check: semua action dokumen/person lewat `guarded()` → `requireFamily(…, tx)`, `deleteDocument` memanggil langsung. Sub-agent uji nyata postgres:17 + rustfs (S3): presign PUT ukuran salah/ key lain → 403, RBAC viewer/keluarga lain/REAUTH, ID bentrok lintas keluarga → INVALID tanpa sisa kuota, 5 upload paralel → kuota tak terlampaui, upload→confirm→download→decrypt cocok, renew, discard, delete paralel → satu decrement, soft-delete person. Hanya typecheck/build: UI browser, R2 asli, CORS R2, CSP live. Deps: tambah `aws4fetch@1.0.20`; tetap hanya typescript & @types/node outdated (typescript-eslint 8.74.0 masih `<6.1.0`).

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

- **Pengecualian versi latest** (dicek 2026-11-29): `typescript` tetap 5.9.3 — TS 7.0.2 lolos typecheck/test/build tapi `typescript-eslint@8.74.0` (dipakai eslint-config-next) peer `typescript <6.1.0` dan lint gagal ("does not support TS 7.0"). Coba lagi saat typescript-eslint rilis dukungan TS 7 (`npm view typescript-eslint peerDependencies`). `@types/node` tetap 22.x mengikuti runtime Node 22 (`.nvmrc`/engines/Vercel); naikkan bersama Node.

- **Crypto (Fase 4)** `src/lib/crypto/` (client only): `codec` (base64/base32 ketat), `kdf` (PBKDF2-SHA256 600k, salt 16B, NFKC → KEK non-extractable; recovery 32B → HKDF info `famdocs/rkek/v1` → RKEK), `keys` (RSA-OAEP-3072/SHA-256; `newVaultKey`, `grantVaultKey`, `unwrapVaultKey`, `fingerprint` = SHA-256→160 bit base32 8×4), `vault` (setup/unlock/recover), `file` (`newDek`, `encryptFile`, `encryptJson`), `session` (kunci di memori, auto-lock 10 mnt idle / manual / reload).
- Envelope: `0x01 | iv12 | ct+tag`, AAD `0x01|"famdocs|"+purpose` (purpose kosong ditolak). Purpose: `privkey|kek|<sha256(spki)>`, `privkey|rkek|…`, `dek|<docId>`, `file|<docId>|<fileId>`, `meta|<docId>`, `person|<personId>`. OAEP label grant: `famdocs|vault-key|<familyId>|<keyVersion>` → key_version harus cocok.
- Recovery key tampil **13 grup × 4** base32 (SPEC "24 grup" tak pas untuk 32B).
- Server: `src/server/vault.ts` (`getVaultKeys`, `vaultPage()` validasi locale), `src/server/actions/vault.ts` (`saveVaultSetup` insert on-conflict-do-nothing → `EXISTS`; `saveVaultRecovery` hanya ganti wrapped_private_key+KDF; zod ketat; wajib sesi fresh → return `REAUTH`, bukan redirect; audit `vault.setup`/`vault.recover`). `session.ts`: `isFresh()`, `getSession` await `headers()` dulu.
- UI: `(vault)/{setup-vault,unlock,recover}`, `src/components/vault-forms.tsx` (`<VaultStatus>`, `<VaultGate>` untuk membungkus halaman (app)). **Navigasi setelah unlock wajib pakai router Next** — `window.location` = reload = vault terkunci.
- Risiko terbuka: (g) recover tanpa proof-of-possession recovery key → lockout DoS oleh penyerang bersesi fresh (upgrade: challenge nonce terenkripsi ke public key); (h) Fase 5: `grantVaultKey` percaya public key penerima → UI wajib verifikasi fingerprint; (i) Fase 6: ID dokumen/person harus ada sebelum enkripsi (UUID dari client atau reserve dulu), file ke R2 sebagai bytes mentah; (j) strength hint heuristik, bukan zxcvbn.

- **Fase 5 (Family/RBAC/undangan)**: logika murni `src/lib/rbac.ts` (+test matriks SPEC §5): `PERMISSIONS`, `canAssignRole` (≤ role sendiri), `removeError` (admin tak bisa hapus owner; owner aktif terakhir tak bisa keluar/dihapus), `accessError` (NOT_FOUND|NEED_2FA|PENDING_KEY|FORBIDDEN), `inviteError`. Satu gerbang server `requireFamily(userId, familyId, perm|null, tx?)` di `src/server/family.ts` — role/status/2FA selalu dibaca dari DB (FOR SHARE dalam tx); non-member = family terhapus = NOT_FOUND. **Fase 6 wajib** memanggil `requireFamily(…, "doc.*", tx)` di setiap action/presign.
- Actions `src/server/actions/family.ts`: createFamily (familyId = `crypto.randomUUID()` di client karena terikat label OAEP; family + membership owner active + grant v1 + audit dalam 1 tx), updateFamily (owner, fresh), createInvitation (token 32B base64url, simpan sha256 via `hashToken` dari `src/server/auth.ts`, TTL 7 hari; undang ulang = hapus undangan terbuka lama; partial unique `invitations_family_email_open_uq`, migrasi 0004), revokeInvitation, acceptInvitation (token + email sesi cocok; FOR UPDATE + accepted_at dalam 1 tx; tanpa vault pun boleh → pending_key), grantFamilyKey (cek: grantor member.grant, key_version = versi terkini, target pending_key di keluarga itu, `publicKey` dikirim == public key target saat ini → selain itu STALE; lalu active), removeMember (fresh; lock semua membership keluarga → anti race owner terakhir; hapus grant + membership; keluar sendiri diizinkan). Kode REAUTH dikembalikan (tidak redirect).
- **require_2fa** = `users.two_factor_enabled` (TOTP terdaftar). Passkey sign-in melewati prompt TOTP tapi dianggap faktor kuat. Mengaktifkan require_2fa ditolak bila diri sendiri belum 2FA. Checkbox create default off (DB default on). Form TOTP minimal `TwoFactorSetup` (secret teks, tanpa QR) → pindah ke /settings Fase 9.
- **Tanpa rotasi vault key saat hapus member** (`ponytail:` di removeMember, sesuai SPEC §4.2/§14). Upgrade: "Rotate vault key" (key_version baru, re-wrap DEK, re-grant).
- Fingerprint: tombol grant aktif hanya setelah checkbox konfirmasi manual; fingerprint dihitung ulang tepat sebelum wrap (risiko h tertangani di UI + cek STALE server).
- Halaman: `(app)/layout.tsx` (header + VaultStatus), `(app)/family`, `(app)/family/[id]` (dibungkus `<VaultGate>`), `(vault)/invite/[token]` (tak membuka info undangan sebelum login). Sign-up `?invite=` → diarahkan ke `/invite/<token>` untuk accept eksplisit.
- Hanya typecheck (Fase 5): form TOTP, passkey + require_2fa, updateFamily, REAUTH, race owner terakhir, EMAIL_FAILED/Resend prod.
- Risiko terbuka baru: (k) belum ada ubah role / transfer owner (SPEC "change role") → `changeRole` (fresh, `canAssignRole`); (l) link undangan memakai Origin bila `APP_URL` kosong → wajibkan APP_URL di prod (Fase 11); (m) accept bergantung token + email (tanpa verifikasi email, risiko b); (n) TOTP setup tanpa QR. Risiko (c) & (h) → tertangani.

- **Fase 6 (Documents/persons)**: logika murni `src/lib/docs.ts` (+test): CATEGORIES, MAX_FILE_BYTES 10 MB, MAX_FILES 10, ENVELOPE_OVERHEAD 29, PRESIGN_TTL_S 300, MIME allowlist jpeg/png/webp/heic/heif/pdf (preview inline hanya jpeg/png/webp — blob: same-origin, cegah html/svg), `objectKey()` = `f/<familyId>/<docId>/<fileId>` (UUID saja, dibuat server), `r2Origin()` (juga untuk CSP), `datesError()`.
- `src/server/storage.ts` (aws4fetch): `presignPut(key,size)` (content-length ikut ditandatangani), `presignGet`, `headSize`, `deleteObjects` (best effort setelah commit). Env opsional `R2_ENDPOINT` (S3-compatible lokal; https, http hanya localhost).
- `src/server/documents.ts`: `familyPage(locale, familyId, perm)` (vaultPage + requireFamily + grant; NEED_2FA/PENDING_KEY → halaman family, lainnya 404), `personsOf`, `documentsOf` (+kuota), `documentOf` (+renewedFrom/Into).
- `src/server/actions/documents.ts`: semua via `guarded(input, schema, perm, fn)` = sesi → zod strict → tx → `requireFamily` → mutasi + audit di tx yang sama. Perm: `doc.read` (halaman, downloadUrl), `doc.create` (create/renew/update/uploadUrl/confirmUpload, discard upload sendiri yang masih pending), `doc.delete` + fresh (hapus dokumen selesai), `person.manage`. Audit: person.create/update/delete, doc.create/renew/update/delete/discard/download.
- ID (risiko i ✅): docId/fileId/personId dari `crypto.randomUUID()` client; insert onConflictDoNothing → ID terpakai (lintas keluarga) = INVALID + `tx.rollback()` (kuota ikut batal).
- Kuota reserve→confirm: createDocument `UPDATE families SET used=used+n WHERE used+n<=quota RETURNING` dalam tx yang sama dengan insert file `pending` → QUOTA bila tak cukup; confirmUpload HEAD tiap objek, ukuran persis → `ready`, hilang → UPLOAD_MISSING, salah ukuran → objek dihapus, tetap pending; delete = hard delete (files cascade) + decrement di tx, objek dihapus setelah commit.
- CSP (risiko e ✅): `connect-src 'self' <origin R2 tunggal> https://challenges.cloudflare.com`; konfigurasi salah → tanpa origin storage.
- Halaman: `(app)/family/[id]/{people,documents,documents/new(?renew=),documents/[docId]}` dalam `<VaultGate>`; komponen `src/components/doc-forms.tsx`; namespace i18n `Docs`, `Family.nav`.
- Risiko terbuka baru: (o) bucket R2 wajib CORS PUT/GET/HEAD dari APP_URL → Fase 11 SETUP + /api/health Fase 8; (p) file `pending` terbengkalai menahan kuota & objek → cron Fase 7 hapus pending >1 hari + refund kuota + hapus objek; sweep objek yatim `f/<familyId>/` (delete storage best effort); (q) daftar dokumen 1 halaman, didekripsi di browser → keyset pagination bila ratusan; HEIC/PDF hanya download; (r) edit metadata pakai DEK lama (hanya renew buat DEK baru); hapus dokumen = hard delete, person = soft delete — konfirmasi ke SPEC; (s) server tak bisa memverifikasi bytes = ciphertext valid / MIME benar → editor jahat bisa upload sampah (gagal decrypt), dibatasi allowlist MIME. Risiko (e) & (i) → tertangani.

## Catatan / keputusan terbuka
- Lisensi default AGPL-3.0 (ganti ke MIT jika user minta).

## Prompt handoff (copy ke sesi baru)

```
Lanjutkan proyek FamDocs di /Users/ilhamramadhan/WebstormProjects/fam-docs.
Baca docs/STATE.md (aturan eksekusi, catatan teknis Fase 2–6 termasuk Documents/kuota/storage, risiko terbuka b/o/p, pengecualian versi) lalu bagian relevan docs/SPEC.md (reminders, notifikasi email, preferensi, cron, ERD reminders/notification prefs, halaman settings di bagian 7).
Sebelum mulai: `pnpm outdated` — upgrade semua deps ke latest (kecuali pengecualian yang tercatat; cek ulang apakah typescript-eslint sudah mendukung TS 7).
Kerjakan Fase 7 — Reminders: cron harian (Vercel Cron, route `/api/cron/*` dilindungi CRON_SECRET, idempoten) yang mengirim email Resend untuk dokumen mendekati kedaluwarsa (expires_at plaintext sesuai SPEC §4.3; email TANPA metadata terenkripsi/nama dokumen), preferensi reminder per user (hari sebelum, on/off, locale ID/EN), catat pengiriman agar tidak dobel. Sekaligus risiko (p): cron bersihkan document_files `pending` >1 hari (refund storage_used_bytes atomik di tx, hapus objek R2 setelah commit). Pertimbangkan risiko (b) verifikasi email. Setiap akses data keluarga lewat `requireFamily` bila dipicu user; cron = server-only tanpa sesi.
Eksekusi via sub-agent model sonnet (opus untuk bagian cron/keamanan bila perlu) dengan skill security-review + find-docs (Vercel Cron, Resend). Orchestrator verifikasi (pnpm lint && pnpm typecheck && pnpm test && SKIP_ENV_VALIDATION=1 pnpm build), update docs/STATE.md, commit + push ke origin main, lalu berikan prompt handoff Fase 8.
```
