# FamDocs — Design Spec

> E-filing **zero-knowledge (end-to-end encrypted)** untuk dokumen pribadi & keluarga (KTP, SIM, STNK, paspor, visa, akta, KK, BPJS, dll), dengan pengingat masa berlaku, berbagi keluarga dengan RBAC, audit trail, PWA. Open source, bisa di-fork & deploy gratis oleh non-coder.

Status: **APPROVED v1** (2026-11-29). Perubahan desain → update file ini + catat di `STATE.md`.

---

## 1. Keputusan utama (sudah diputuskan user)

| Topik | Keputusan |
|---|---|
| Enkripsi | **End-to-end / zero-knowledge.** Server, DB, dan R2 hanya melihat ciphertext untuk isi file & metadata sensitif. Lupa passphrase **dan** recovery key = data hilang (by design). |
| Hosting | Vercel Hobby (free) |
| Database | Neon Postgres (free) |
| Object storage | Cloudflare R2 (free 10 GB, tanpa egress fee) |
| Email | Resend (free 3.000/bulan, 100/hari) |
| Bot protection | Cloudflare Turnstile (akun Cloudflare yang sama dengan R2) + rate limit DB |
| Login | Email+password + 2FA TOTP, Passkey, Google OAuth (opsional — tombol hilang bila env kosong) |
| Bahasa | Indonesia (default) + English; bahasa lain = tambah 1 file JSON |
| Lisensi | AGPL-3.0 (fork wajib tetap open source bila di-host untuk orang lain) — bisa diganti MIT bila user mau |

## 2. Stack (boring, minim dependensi)

| Kebutuhan | Pilihan | Alasan |
|---|---|---|
| Framework | Next.js 16 App Router, React 19, TypeScript (strict) | Native Vercel |
| Styling | Tailwind CSS 4 + shadcn/ui (Radix) | Apple-like clean, a11y bawaan |
| Auth | better-auth (+ plugin `twoFactor`, `passkey`, `captcha`, rate limit storage `database`) | Semua fitur login yang diminta dalam 1 lib |
| ORM | drizzle-orm + drizzle-kit, driver `postgres` | Portabel ke Postgres mana pun |
| Validasi | zod | Semua input di trust boundary |
| i18n | next-intl | Routing `/[locale]` |
| Storage | `aws4fetch` (presign R2) | ~3 KB vs AWS SDK ~MB |
| Email | `fetch` ke Resend REST API | Tanpa SDK |
| Crypto | **WebCrypto API native** (browser) | Tanpa lib crypto pihak ketiga |
| PWA | `app/manifest.ts` + `public/sw.js` tulisan tangan | Tanpa plugin |
| Test | vitest (unit), Playwright (e2e smoke) | |
| Icons | lucide-react | |

Tidak dipakai (YAGNI): Redis, queue, tRPC, state lib global, AWS SDK, Resend SDK.

## 3. Arsitektur

```
Browser (PWA)
 ├─ UI (React Server + Client Components)
 ├─ lib/crypto  ← SEMUA enkripsi/dekripsi di sini (WebCrypto)
 │    key material hanya di memori (CryptoKey non-extractable), auto-lock idle 10 menit
 ├─ PUT ciphertext ──► R2 (presigned URL, langsung, bypass limit body 4.5 MB Vercel)
 └─ Server Actions / Route Handlers ──► Vercel Functions
        ├─ better-auth (sesi, 2FA, passkey, OAuth, Turnstile, rate limit)
        ├─ RBAC guard (setiap action)  ├─ audit log (setiap event)
        ├─ Postgres (Neon)  ← ciphertext + metadata non-sensitif
        └─ R2 presign / HEAD / DELETE
Vercel Cron (1x/hari, limit Hobby) ──► /api/cron/daily
        ├─ kirim reminder (Resend)  ├─ purge audit/expired invites/soft-deleted
```

## 4. Model keamanan & kriptografi (E2E)

### 4.1 Hierarki kunci
```
passphrase vault (≠ password login) ──PBKDF2-SHA256, 600k iter, salt 16B──► KEK (AES-256-GCM)
recovery key (32B random, tampil sekali, format 24 grup base32) ──HKDF──► RKEK
User keypair RSA-OAEP-3072/SHA-256
   privateKey (pkcs8) dibungkus KEK  → user_keys.wrapped_private_key
   privateKey dibungkus RKEK         → user_keys.recovery_wrapped_private_key
   publicKey (spki)                  → user_keys.public_key (plaintext)
User signing keypair ECDSA P-256/SHA-256 (Fase 14, hanya untuk menandatangani grant)
   privateKey (pkcs8) dibungkus SKEK = HKDF(pkcs8 RSA, "famdocs/skek/v1"), AAD sha256(rsa spki)|sha256(sig spki)
                                     → user_keys.wrapped_signing_key  (selamat dari recovery; dibuat saat unlock bila belum ada)
   publicKey (spki)                  → user_keys.signing_public_key (plaintext)
Vault key per keluarga (AES-256-GCM, random)
   dibungkus publicKey tiap member    → family_key_grants.wrapped_vault_key
   tanda tangan ECDSA                 → family_key_grants.signature (granter, lalu diganti tanda tangan penerima sendiri)
Per dokumen: DEK (AES-256-GCM, random)
   dibungkus vault key                → documents.wrapped_dek
   file  = AES-GCM(DEK, iv unik per file) → R2
   meta  = AES-GCM(DEK, JSON {title, number, issuer, notes, …}) → documents.encrypted_meta
Person (anggota keluarga yg dokumennya disimpan): nama dll terenkripsi dengan vault key
```
- Semua ciphertext disimpan sebagai `bytea` dengan format versi: `v1 | iv(12B) | ciphertext+tag`. AAD = `documentId|fileId` agar ciphertext tak bisa ditukar antar record.
- Parameter KDF disimpan per user (`kdf_alg`, `kdf_iterations`) → bisa upgrade ke Argon2id (wasm) tanpa migrasi paksa. `ponytail:` PBKDF2 native dipilih agar tanpa dependensi; upgrade ke Argon2id saat ada lib wasm yang diaudit.
- Passkey/Google login **tidak** membuka vault; vault selalu butuh passphrase (konsep seperti 1Password).
- Lupa passphrase → pakai recovery key → set passphrase baru. Keduanya hilang → data tak bisa dipulihkan (UI wajib memperingatkan + paksa unduh/print recovery kit saat setup).

### 4.2 Berbagi keluarga
1. Admin mengundang email → `invitations` (token random 32B, simpan **hash** SHA-256, kedaluwarsa 7 hari).
2. Invitee daftar/login → setup vault pribadi (keypair) → terima undangan → status `pending_key`.
3. Owner/admin yang vault-nya terbuka membandingkan **fingerprint** invitee (dibacakan langsung/telepon), lalu browser membungkus vault key ke public key invitee dan **menandatanganinya** → `family_key_grants` (+ `signature`, `granted_by`). Fingerprint v2 = 160 bit pertama SHA-256(`"famdocs|fp|v2"` ‖ len‖spki RSA ‖ len‖spki ECDSA), base32 8×4 — satu pembacaan mengautentikasi kunci enkripsi **dan** kunci tanda tangan. Granter hanya boleh me-wrap dari grant yang ia tandatangani sendiri (tidak bisa "mencuci" kunci tanaman server).
   - Pesan bertanda tangan (kanonik, length-prefixed): `"famdocs|grant|v1"` ‖ familyId ‖ u32 keyVersion ‖ sha256(spki RSA penerima) ‖ wrapped ‖ signerUserId. OAEP label juga mengikat familyId+keyVersion.
   - Penerima (`openGrant`, satu-satunya jalan ke vault key): grant bertanda tangan **dirinya sendiri** → langsung dipakai. Bertanda tangan granter → **sekali** tampilkan fingerprint granter (nama/kunci granter disuplai server, tidak dipercaya); setelah dicocokkan manual, penerima menandatangani grant itu sendiri (`acceptGrant`, hanya baris dengan wrapped yang sama) → perangkat lain cukup cek tanda tangan sendiri. Gagal verifikasi = pesan error jelas, kunci **tidak** dipakai.
   - Pin per perangkat: sha256(`famdocs|vk-pin|familyId|` ‖ vault key) per user+keluarga+versi di localStorage (TOFU); kunci berbeda selalu ditolak, juga yang bertanda tangan sendiri.
   - Migrasi: user lama tanpa kunci tanda tangan → dibuat saat unlock/recover berikutnya (`saveSigningKey`, tidak pernah menimpa). Asal kunci (`setup`/`migrated`) terikat di AAD → server tak bisa melabel ulang; perangkat yang pernah melihat kunci tanda tangan menolak bila server menghapusnya.
   - Grant lama tanpa tanda tangan: diterima **hanya** untuk user `migrated`, di perangkat tanpa pin keluarga itu, lewat konfirmasi eksplisit + peringatan, sampai 2027-02-01 (lalu ditandatangani penerima); selain itu ditolak (user baru: unsigned = serangan). Setelah batas → owner hapus + undang ulang. `ponytail:` jendela downgrade (server membuang tanda tangan untuk memaksa prompt di perangkat baru user lama) sengaja dibatasi waktu.
   - Asumsi kepercayaan sisa: keamanan = perbandingan fingerprint manual (granter ↔ penerima). Bila pengguna mencentang tanpa membandingkan, server jahat tetap bisa menanam kunci (sama seperti TOFU); pin hanya melindungi perangkat yang pernah memegang kunci asli. Server masih bisa menahan/menghapus grant (DoS) dan melihat metadata §4.3.
4. Hapus member: hapus grant + membership (server menolak presign). `ponytail:` tidak ada rotasi vault key otomatis; tambah "Rotate vault key" (re-wrap semua DEK) bila ada kebutuhan revoke kriptografis.

### 4.3 Data plaintext (sengaja, untuk fitur server) — minimisasi UU PDP
`documents.category`, `expires_at`, `issued_at`, reminder setting, ukuran file, mime type, timestamps; juga (keputusan Fase 12) `families.name` (dipakai di daftar/email undangan sebelum invitee punya vault key — UI menyarankan tanpa nama lengkap; `ponytail:` enkripsi dengan vault key = upgrade), `invitations.email`, `persons.linked_user_id`, IP + user agent di `sessions` dan key `rate_limits` (better-auth, kedaluwarsa). **Tidak ada** nama, nomor dokumen, judul, atau isi dalam plaintext. Email reminder hanya berisi kategori + tanggal ("1 dokumen SIM kedaluwarsa 12 Des 2026"), tanpa nama/nomor.

### 4.4 Kontrol keamanan lain
- Signup **tertutup**: user pertama = instance owner; selanjutnya hanya via undangan (`ALLOW_PUBLIC_SIGNUP=false` default).
- Turnstile di sign-up, sign-in, forgot-password. Rate limit better-auth storage DB (login: 5/menit/IP).
- 2FA TOTP bisa diwajibkan per keluarga (`families.require_2fa`) — default **on** untuk role owner/admin.
- Sesi: cookie `__Secure-`, httpOnly, SameSite=Lax, 7 hari, re-auth (fresh session ≤10 menit) untuk aksi sensitif (hapus akun, ubah role, export, hapus dokumen).
- Header (di `proxy.ts`): CSP nonce-based ketat (`default-src 'self'`, `connect-src` + R2 origin + Turnstile), HSTS preload, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, `Permissions-Policy` minimal, `X-Content-Type-Options`.
- Service worker **tidak pernah** cache response API/file; hanya app shell statis.
- Presign: URL berlaku 5 menit, key object = `f/{familyId}/{uuid}` (tanpa nama file). Setelah upload, server `HEAD` untuk verifikasi ukuran ≤ 10 MB & kuota keluarga (default 1 GB), jika gagal → delete object.
- Semua Server Action: `requireSession → zod.parse → requireRole(familyId, perm) → tx { mutate + audit }`.
- IDOR: setiap query difilter `family_id` dari membership, tidak pernah dari input mentah.
- Env divalidasi zod saat boot (`src/env.ts`), gagal = build gagal dengan pesan jelas untuk non-coder.
- Audit log tidak menyimpan IP (kolom `ip_hash`/`user_agent` tidak diisi, keputusan Fase 12); IP mentah hanya di sesi/rate limit.

## 5. RBAC

Role per keluarga: `owner` > `admin` > `editor` > `viewer`.

| Permission | owner | admin | editor | viewer |
|---|:-:|:-:|:-:|:-:|
| doc.read / download | ✓ | ✓ | ✓ | ✓ |
| doc.create / update / renew | ✓ | ✓ | ✓ | |
| doc.delete | ✓ | ✓ | | |
| person.manage | ✓ | ✓ | ✓ | |
| member.invite / grant key / change role (≤ own role) | ✓ | ✓ | | |
| member.remove | ✓ | ✓ (non-owner) | | |
| audit.read | ✓ | ✓ | | |
| family.settings / delete / transfer owner | ✓ | | | |

Implementasi: satu map konstan `PERMISSIONS: Record<Role, Set<Perm>>` di `src/server/rbac.ts` + tabel test matriks. Tidak ada tabel role dinamis (YAGNI).

## 6. ERD

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ accounts : "oauth/password"
  users ||--o{ passkeys : has
  users ||--o| two_factors : has
  users ||--|| user_keys : "E2E keypair"
  users ||--o{ memberships : in
  families ||--o{ memberships : has
  families ||--o{ family_key_grants : "wrapped vault key"
  users ||--o{ family_key_grants : receives
  families ||--o{ invitations : has
  families ||--o{ persons : has
  families ||--o{ documents : has
  persons ||--o{ documents : owns
  documents ||--o{ document_files : "front/back/pages"
  documents ||--o{ reminder_logs : sent
  families ||--o{ audit_logs : records
  users ||--o{ notification_prefs : has
```

Tabel (semua PK `uuid`, timestamp `timestamptz`, soft delete `deleted_at` pada documents/persons/families):

- **better-auth**: `users`, `sessions`, `accounts`, `verifications`, `two_factors`, `passkeys`, `rate_limits` (generate via better-auth CLI → drizzle).
- `users` + kolom: `locale`, `instance_role` (`owner|user`), `pdp_consent_at`, `pdp_consent_version`.
- **user_keys**: `user_id PK FK`, `public_key bytea`, `wrapped_private_key bytea`, `recovery_wrapped_private_key bytea`, `kdf_alg text`, `kdf_salt bytea`, `kdf_iterations int`, `key_version int`, `created_at`.
- **families**: `id`, `name` (plaintext, mis. "Keluarga Ramadhan" — boleh diisi bebas), `require_2fa bool`, `storage_quota_bytes bigint`, `storage_used_bytes bigint`, `created_by`, timestamps.
- **memberships**: `(family_id, user_id) PK`, `role enum`, `status enum(pending_key, active)`, `created_at`. Index `(user_id)`.
- **family_key_grants**: `(family_id, user_id, key_version) PK`, `wrapped_vault_key bytea`, `granted_by`, `created_at`.
- **invitations**: `id`, `family_id`, `email citext`, `role`, `token_hash bytea UNIQUE`, `invited_by`, `expires_at`, `accepted_at`. Index `(family_id)`.
- **persons**: `id`, `family_id`, `encrypted_profile bytea` (nama, tgl lahir, relasi), `linked_user_id` nullable, timestamps. Index `(family_id) WHERE deleted_at IS NULL`.
- **documents**: `id`, `family_id`, `person_id` NULL (NULL = dokumen seluruh keluarga, mis. KK; FK restrict tetap), `category enum` (ktp, kk, sim, stnk, bpkb, passport, visa, birth_cert, marriage_cert, npwp, bpjs, insurance, diploma, property, other), `wrapped_dek bytea`, `encrypted_meta bytea`, `issued_at date`, `expires_at date NULL`, `reminder_days int[] DEFAULT '{90,30,7,1,0}'`, `renewed_from_id` (riwayat perpanjangan), `created_by`, timestamps, `deleted_at`.
  Index: `(family_id, expires_at) WHERE deleted_at IS NULL`, `(family_id, person_id)`, `(expires_at) WHERE deleted_at IS NULL AND expires_at IS NOT NULL` (cron).
- **document_files**: `id`, `document_id`, `family_id`, `object_key text UNIQUE`, `size_bytes`, `mime_type`, `encrypted_name bytea`, `position smallint`, `status enum(pending, ready)`, `created_at`.
- **reminder_logs**: `id`, `document_id`, `days_before int`, `expires_at date`, `sent_at`. **UNIQUE `(document_id, days_before, expires_at)`** → cron idempotent.
- **notification_prefs**: `user_id PK`, `email_enabled bool`, `digest bool`.
- **audit_logs**: `id bigint identity`, `family_id NULL`, `actor_user_id NULL`, `action text` (mis. `auth.login.failed`, `doc.download`), `target_type`, `target_id`, `ip_hash bytea`, `user_agent text`, `metadata jsonb` (tidak pernah berisi data sensitif), `created_at`. Index `(family_id, created_at DESC)`, `(actor_user_id, created_at DESC)`. **Append-only**: trigger `BEFORE UPDATE OR DELETE` → raise exception, kecuali purge retensi via fungsi `SECURITY DEFINER`. Retensi 365 hari.

Skalabilitas: semua tabel tenant punya `family_id` + index; query dashboard pakai agregasi SQL (bukan di app); cron pakai keyset pagination batch 200; storage counter diupdate dalam transaksi yang sama dengan insert/delete file.

## 7. Fitur & halaman

```
/[locale]
  /                      landing singkat + tombol masuk
  /sign-in /sign-up /forgot-password /reset-password /invite/[token]
  /setup-vault           buat passphrase + unduh recovery kit (PDF/print)
  /unlock                buka vault (passphrase) | /recover (recovery key)
  /dashboard             ringkasan: kedaluwarsa ≤30 hari, sudah kedaluwarsa, per kategori, per orang, aktivitas terbaru, storage, status keamanan (2FA, Turnstile, backup recovery key)
  /documents             list + filter kategori/orang/status, search (client-side setelah dekripsi)
  /documents/new         upload (kamera di mobile: input capture), multi-halaman (depan/belakang)
  /documents/[id]        preview terdekripsi, unduh, perpanjang (renew → dokumen baru linked), riwayat
  /people                anggota keluarga (termasuk anak tanpa akun)
  /family                member, role, undangan, grant key, fingerprint
  /audit                 audit trail (filter actor/action/tanggal), export CSV
  /settings              profil, bahasa, tema, keamanan (2FA, passkey, sesi aktif), notifikasi, privasi (export data, hapus akun)
  /privacy /terms        kebijakan privasi (template UU PDP)
/api/auth/[...all]  /api/cron/daily  /api/health
```

Reminder: cron harian 01:00 UTC (08:00 WIB). Untuk tiap dokumen dengan `expires_at - today ∈ reminder_days` dan belum ada `reminder_logs`, kirim 1 email digest per user (owner/admin/editor keluarga + linked user person). Hard cap 90 email/hari (limit Resend free) → sisanya hari berikutnya, dicatat di dashboard.

## 8. UI/UX

- Gaya Apple (HIG-inspired): font sistem `-apple-system, "SF Pro", Inter, system-ui`; banyak whitespace; kartu radius 16–20px; material translucent (`backdrop-blur`) hanya pada nav; satu warna aksen (systemBlue); ikon lucide stroke 1.5; animasi halus ≤200ms, hormati `prefers-reduced-motion`.
- Dark/light/system via class `dark` + CSS variables (shadcn tokens), tanpa flash (script inline kecil / `next-themes` bila sudah dipakai shadcn).
- Responsive: mobile = bottom tab bar (Dashboard, Dokumen, Tambah, Keluarga, Pengaturan); ≥md = sidebar; ≥xl = konten max-w + panel detail.
- A11y WCAG 2.2 AA: kontras, fokus terlihat, target ≥44px, label form, `aria-live` untuk toast.
- Indikator status vault (🔒 terkunci / terbuka + tombol lock) selalu terlihat di header.

## 9. UU PDP (UU No. 27/2022)

- Halaman persetujuan saat signup (checkbox eksplisit, versi tercatat di `users.pdp_consent_version`).
- Template Kebijakan Privasi ID/EN (pengendali data = orang yang men-deploy; jelaskan data apa disimpan, plaintext vs terenkripsi, retensi, hak subjek data).
- Hak subjek data: **export** (JSON metadata + file ciphertext + petunjuk dekripsi; atau export terdekripsi di browser ke ZIP), **hapus akun** (hard delete user + keluarga yg ia owner-i bila tak ada owner lain + object R2), koreksi (edit dokumen).
- Data anak: person tanpa akun dikelola wali (owner/admin).
- Minimisasi: lihat §4.3; IP disimpan sebagai hash; retensi audit 365 hari, undangan kedaluwarsa dihapus 30 hari, soft-deleted dihapus permanen 30 hari.
- Notifikasi insiden: `SECURITY.md` + panduan di docs untuk pengendali data (3×24 jam).

## 10. Struktur proyek

```
src/
  app/[locale]/(marketing)/ (auth)/ (vault)/ (app)/ (legal)/
  app/api/auth/[...all]/route.ts  app/api/cron/daily/route.ts  app/api/health/route.ts
  app/manifest.ts  proxy.ts
  components/ui/ (shadcn)  components/*.tsx
  lib/crypto/{codec,kdf,keys,vault,file}.ts + crypto.test.ts   ← client only
  lib/utils.ts
  server/{db/schema.ts, db/index.ts, auth.ts, rbac.ts, audit.ts, storage.ts, email.ts, actions/*.ts}
  i18n/{routing,request}.ts  messages/{id,en}.json
  env.ts
drizzle/            migrations SQL
public/sw.js  public/icons/
docs/  SPEC.md STATE.md SETUP.id.md SETUP.en.md SECURITY-MODEL.md
.github/  workflows/{ci,codeql}.yml dependabot.yml ISSUE_TEMPLATE/ PULL_REQUEST_TEMPLATE.md
SECURITY.md CONTRIBUTING.md CODE_OF_CONDUCT.md LICENSE README.md README.id.md .env.example vercel.json
```

## 11. Deploy untuk non-coder

1. Fork → klik **Deploy to Vercel** di README (tombol mengisi env yang wajib + memasang integrasi Neon otomatis).
2. Panduan langkah-demi-langkah ber-screenshot di `docs/SETUP.id.md` (R2 bucket + CORS + token, Turnstile, Resend, Google opsional).
3. `vercel.json`: `buildCommand` = `drizzle-kit migrate && next build` (migrasi otomatis tiap deploy), cron harian.
4. `/api/health` + kartu "Status instalasi" di dashboard owner: cek DB, R2 (CORS), email, Turnstile, `CRON_SECRET` → checklist hijau/merah.
5. Env wajib: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `RESEND_API_KEY`, `EMAIL_FROM`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `CRON_SECRET`. Opsional: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOW_PUBLIC_SIGNUP`, `APP_URL` (default dari `VERCEL_PROJECT_PRODUCTION_URL`).

## 12. CI/CD

- `ci.yml` (pull_request + push main): install (frozen lockfile) → lint → typecheck → vitest → build (env dummy). `permissions: contents: read`, actions di-pin SHA.
- `codeql.yml` (JS/TS), `dependabot.yml` (npm + github-actions, mingguan, grouped).
- Deploy: Vercel Git integration (preview per PR, production on main) — tanpa secret Vercel di GitHub.
- Template: bug report & feature request (issue forms YAML), PR template dengan checklist keamanan/i18n/a11y, `SECURITY.md` (private vulnerability reporting).

## 13. Fase (sub-agent driven)

Lihat `STATE.md` untuk status, model, dan skill per fase. Urutan: 1 Scaffold → 2 DB → 3 Auth & hardening → 4 Crypto core → 5 Family/RBAC/invite → 6 Documents → 7 Reminders → 8 Audit & dashboard → 9 UI polish/PWA/a11y → 10 UU PDP → 11 Docs & deploy → 12 Security review akhir.

## 14. Di luar MVP (ponytail)
Web Push, OCR (tidak mungkin di server karena E2E; bisa on-device nanti), rotasi vault key, Argon2id, "ingat perangkat" (CryptoKey non-extractable di IndexedDB), passkey PRF untuk unlock vault, aplikasi native.
