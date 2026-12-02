# FamDocs: Panduan Instance Demo

Panduan ini membuat **instance demo publik** (misalnya `demo-famdocs.example.com`) di samping instance pribadi Anda. Demo memakai kode yang sama dengan `DEMO_MODE=true`, database dan bucket **terpisah**, satu akun bersama yang login-nya sudah terisi, dan direset otomatis setiap malam pukul 00:00 WIB.

Ikuti [SETUP.id.md](SETUP.id.md) dulu untuk memahami tiap layanan. Panduan ini hanya mencatat **apa yang berbeda** untuk demo.

## 0. Gambaran

```
GitHub Actions (00:00 WIB)
  └─ neonctl branches reset live --parent   ← kembalikan data ke snapshot `seed`
  └─ pnpm db:migrate                          ← terapkan migrasi baru ke snapshot
  └─ demo-shift-dates.sql                     ← geser tanggal dokumen ke "hari ini"

Neon project "famdocs-demo"
  seed  (branch induk, snapshot data demo, jangan dipakai aplikasi)
   └─ live  (dipakai aplikasi demo → DATABASE_URL)
```

**Kenapa terpisah total dari instance pribadi:** satu bug atau satu salah tempel `DATABASE_URL` tidak boleh menyentuh dokumen asli. Jangan pakai ulang database, bucket R2, `BETTER_AUTH_SECRET`, atau `CRON_SECRET` milik instance pribadi.

**Kenapa data demo diisi lewat UI, bukan seeder kode:** semua data FamDocs terenkripsi end-to-end di browser. Cara paling aman dan paling sederhana adalah mengisi data lewat aplikasi itu sendiri sekali, lalu menyimpannya sebagai snapshot.

### Apa yang dikunci saat `DEMO_MODE=true`

Ditolak di server (bukan hanya disembunyikan di UI):

| Area | Diblokir |
|---|---|
| Akun | Daftar, ganti password/email, ubah profil, hapus akun, reset password, verifikasi email, lihat/cabut sesi, tautkan Google |
| Keamanan | Aktifkan/nonaktifkan 2FA, kode cadangan, daftar/ubah/hapus passkey, pemulihan brankas (ganti passphrase) |
| Keluarga | Buat keluarga, ubah nama/aturan keluarga, undang, kirim ulang/cabut undangan, ubah role, transfer owner, hapus member, keluar |
| Dokumen | Buat dokumen & perbarui (keduanya mengunggah file), hapus dokumen, hapus orang |
| Lainnya | Email tidak pernah dikirim; file R2 tidak pernah dihapus; maks. 50 orang per keluarga sampai reset |

Tetap bisa dicoba: login, buka brankas, lihat/unduh/pratinjau dokumen, **edit** dokumen, tambah/edit orang (termasuk foto profil), silsilah, audit, dashboard, ekspor data, ganti tema dan bahasa.

Risiko yang diterima (dipulihkan oleh reset malam): karena semua pengunjung memakai satu akun, pengunjung iseng bisa **merusak isi** dokumen/orang lewat edit (judul aneh, atau ciphertext acak lewat skrip sehingga item itu gagal didekripsi), dan bisa menambah baris audit tanpa batas sampai reset. Bila ini terjadi berulang, jalankan **Actions → Demo reset → Run workflow** kapan saja.

## 1. Neon: project, branch `seed` dan `live`

1. Di `https://neon.com`, buat **project baru** (mis. `famdocs-demo`), wilayah **Singapore**.
2. Branch default (`main` / `production`) akan menjadi **`seed`**. Ganti namanya: **Branches** → branch default → **Rename** → `seed`.
3. Buat branch anak: **Branches** → **Create branch** → nama `live`, parent `seed`, **Current data**.
4. Salin string **unpooled** (host tanpa `-pooler`) untuk **kedua** branch lewat **Connect** (pilih branch di dropdown):
   - `seed` → dipakai sementara saat mengisi data (langkah 3–4).
   - `live` → `DATABASE_URL` final aplikasi demo **dan** secret `DEMO_DATABASE_URL` di GitHub (langkah 6).
5. Catat **Project ID** (Settings → General), mis. `cool-sky-123456`.
6. Buat **API key**: Account settings → **API keys** → **Create**. Simpan sebagai `DEMO_NEON_API_KEY`. Bila Neon menawarkan key yang dibatasi ke satu project, pilih project demo saja.

Catatan: `live` harus selalu anak langsung dari `seed`. Jangan jadikan `live` branch default, dan jangan tulis apa pun ke `seed` kecuali saat membuat snapshot (langkah 5).

## 2. Cloudflare: bucket R2 dan Turnstile untuk demo

1. Buat bucket **baru**, mis. `famdocs-demo-files`, privat (sama seperti SETUP langkah 3).
2. Buat token API **Object Read & Write** yang hanya berlaku untuk bucket demo.
3. CORS bucket demo: origin = domain demo, mis. `https://demo-famdocs.example.com`.
4. Turnstile: buat widget baru (atau tambahkan hostname demo ke widget yang ada). Biarkan Turnstile aktif agar demo tidak jadi sasaran bot.

Resend dan Google **tidak perlu** untuk demo.

## 3. Vercel: project kedua

1. Vercel → **Add New → Project** → impor repo yang **sama** sekali lagi. Beri nama, mis. `famdocs-demo`.
2. Isi variabel lingkungan berikut (Production, juga Build):

| Variabel | Nilai demo |
|---|---|
| `DATABASE_URL` | **Sementara:** string unpooled branch **`seed`** (diganti ke `live` di langkah 5) |
| `BETTER_AUTH_SECRET` | **Baru**, `openssl rand -base64 32` |
| `R2_ACCOUNT_ID` | Sama dengan akun Cloudflare Anda |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | Token bucket demo (langkah 2.2) |
| `R2_BUCKET` | `famdocs-demo-files` |
| `RESEND_API_KEY` | Isi apa saja, mis. `demo-disabled` (wajib ada, tidak dipakai di demo) |
| `EMAIL_FROM` | `FamDocs Demo <no-reply@example.com>` (tidak dipakai) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Widget demo (langkah 2.4) |
| `CRON_SECRET` | **Baru**, `openssl rand -hex 32` |
| `APP_URL` | `https://demo-famdocs.example.com` |
| `MAIN_URL` | URL instance pribadi Anda, mis. `https://famdocs.example.com` (link di banner demo) |
| `DEMO_MODE` | **`false` dulu** (diubah ke `true` di langkah 5) |
| `DEMO_EMAIL` / `DEMO_PASSWORD` / `DEMO_PASSPHRASE` | Isi nanti di langkah 5 |

Jangan isi `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, atau `ALLOW_PUBLIC_SIGNUP`.

3. **Settings → Domains**: tambahkan `demo-famdocs.example.com` dan arahkan DNS sesuai petunjuk Vercel.
4. Deploy. Build produksi menjalankan migrasi ke branch `live`.

Cron harian Vercel (`/api/cron/daily`) juga berjalan di project demo. Itu aman: email tidak pernah terkirim di demo, dan retensinya hanya membersihkan data kedaluwarsa.

## 4. Isi data demo (sekali)

Lakukan di domain demo, dengan `DEMO_MODE=false` dan `DATABASE_URL` = branch **`seed`**. **Semua isi harus fiktif**: nama, nomor, foto. Siapa pun bisa melihatnya.

1. **Daftar akun owner** (akun pertama = owner instance). Contoh: `demo@famdocs.example` (alamat tak perlu nyata; verifikasi email tidak diperlukan untuk akun owner). Password: mis. `demo-famdocs-2026`.
   - Email verifikasi gagal terkirim (Resend tidak dikonfigurasi). Itu tidak apa-apa: pendaftaran tetap berhasil dan owner tidak memerlukan verifikasi.
2. **Buat passphrase brankas**, mis. `demo passphrase famdocs`. Unduh kit pemulihan dan simpan **untuk Anda sendiri** (jika snapshot perlu diperbaiki).
3. **Jangan aktifkan 2FA atau passkey** untuk akun ini. Pengunjung tidak punya kode TOTP Anda.
4. **Buat keluarga**, mis. "Keluarga Santoso (Demo)". **Jangan centang "wajib 2FA"**.
5. Isi orang dan dokumen. **Cara cepat:** jalankan seeder otomatis [`scripts/demo-seed`](../scripts/demo-seed/README.md) (jalankan `pnpm install` di root repo dulu: seeder memakai helper `e2e/people-ui.ts` dan label dari `messages/*.json`; gunakan pnpm repo ini) (9 + 2 orang dengan silsilah, 19 dokumen + 1 perpanjangan, semua fiktif; ~2 menit). Langkah 5–6 di bawah adalah cara manualnya.
   Tambahkan **orang** (4–6 orang dengan relasi untuk silsilah, beri foto fiktif/ilustrasi).
6. Tambahkan **dokumen** dengan file contoh (gambar/PDF palsu bertanda "CONTOH"/"SPECIMEN"), sebar tanggal kedaluwarsa:
   - sudah lewat (mis. 10 hari lalu),
   - segera (7 dan 30 hari lagi),
   - jauh (1–5 tahun lagi),
   - tanpa tanggal.
   Tambahkan juga 1–2 dokumen keluarga (tanpa orang) dan satu dokumen yang di-**perbarui** (renew) agar riwayatnya terlihat.
7. Satu akun sudah cukup. Member kedua memerlukan email terverifikasi untuk menerima undangan, jadi lewati kecuali Anda sementara mengisi Resend asli. Sebagai gantinya, undangan yang masih terbuka (mis. ke `nenek@example.com`) tetap tampil di tab Undangan sebagai contoh.

Catat tanggal hari ini dalam format `YYYY-MM-DD`. Ini menjadi `DEMO_SEEDED_ON`.

## 5. Pindahkan aplikasi ke `live`, lalu kunci demo

> **Cek dulu sebelum reset.** *Reset from parent* menimpa `live` dengan isi `seed`. Jika data demo ternyata masuk ke `live` (karena `DATABASE_URL` masih menunjuk ke `live`), reset **menghapusnya** dan tidak bisa dipulihkan: kuncinya ikut terhapus bersama akun. Pastikan:
> - Neon → branch **`seed`** → **Tables** → `documents` dan `persons` berisi baris, `users` = 1.
> - Host di `DATABASE_URL` Vercel sama dengan host branch `seed` (bandingkan `ep-…` di halaman **Connect**).
>
> Jika data ada di `live` dan `seed` kosong, **jangan reset**: arahkan `DATABASE_URL` ke `seed`, redeploy, lalu ulangi langkah 4.

1. Logout dari demo.
2. Neon → project demo → **Branches** → **`live`** → **Reset from parent**. Sekarang `live` = salinan persis `seed`.
3. Di Vercel project demo, ubah env:
   - `DATABASE_URL` = string unpooled branch **`live`**
   - `DEMO_MODE` = `true`
   - `DEMO_EMAIL` = email akun demo
   - `DEMO_PASSWORD` = password akun demo
   - `DEMO_PASSPHRASE` = passphrase brankas demo
4. **Redeploy** (Deployments → ⋯ → Redeploy). `DEMO_MODE` dibaca saat build, jadi redeploy wajib.
5. Cek: banner kuning muncul, form login dan buka brankas sudah terisi, tombol undang/unggah/hapus tidak ada.

Mulai sekarang: **`seed` hanya diubah lewat langkah 8; aplikasi selalu memakai `live`.**

Kredensial demo memang **publik**. Jangan pernah memakai email/password/passphrase yang sama di tempat lain.

## 6. GitHub Actions: reset tiap 00:00 WIB

Di repo GitHub → **Settings → Secrets and variables → Actions**:

| Jenis | Nama | Nilai |
|---|---|---|
| Secret | `DEMO_NEON_API_KEY` | API key Neon (langkah 1.6) |
| Secret | `DEMO_DATABASE_URL` | String unpooled branch **`live`** |
| Variable | `DEMO_NEON_PROJECT_ID` | Project ID Neon (langkah 1.5) |
| Variable | `DEMO_SEEDED_ON` | Tanggal snapshot, mis. `2026-12-01` |

Workflow `.github/workflows/demo-reset.yml` lalu berjalan otomatis setiap hari pukul 17:00 UTC (00:00 WIB):

1. `neonctl branches reset live --parent`: `live` kembali persis seperti `seed`.
2. `pnpm db:migrate`: migrasi yang lebih baru dari snapshot diterapkan ulang (aman diulang).
3. `scripts/demo-shift-dates.sql`: tanggal dokumen digeser sejauh (hari ini − `DEMO_SEEDED_ON`) sehingga "kedaluwarsa 7 hari lagi" tetap 7 hari lagi; sesi dari snapshot dihapus.

Uji sekarang: **Actions → Demo reset → Run workflow**. Jika hijau, buka demo dan pastikan data kembali seperti snapshot.

Fork tanpa variabel `DEMO_NEON_PROJECT_ID` otomatis melewati job ini.

## 7. Tombol "Coba demo" di instance pribadi

Di project Vercel **pribadi**, tambahkan `DEMO_URL=https://demo-famdocs.example.com`, lalu Redeploy. Landing page menampilkan tombol **Coba demo**. Banner demo sudah menautkan balik lewat `MAIN_URL`.

## 8. Mengubah data demo nanti

1. Vercel demo: set `DEMO_MODE=false` dan `DATABASE_URL` ke branch **`seed`** → Redeploy.
2. Ubah data lewat aplikasi. Jika tanggal `DEMO_SEEDED_ON` sudah lama, tanggal di `seed` masih tanggal lama; sesuaikan tanggal dokumen seperlunya.
3. Kembalikan `DATABASE_URL` ke **`live`**, `DEMO_MODE=true` → Redeploy.
4. Perbarui variabel GitHub `DEMO_SEEDED_ON` ke tanggal hari ini.
5. Actions → **Demo reset → Run workflow**.

**Saat ada migrasi baru:** tidak perlu apa-apa. Reset malam menjalankan migrasi setelah reset. Deploy demo juga memigrasi `live`. Jika migrasi suatu saat gagal di workflow, perbarui snapshot seperti di atas (deploy dengan `DATABASE_URL` = `seed` akan memigrasi `seed`).

## 9. Pemecahan masalah

| Gejala | Penyebab | Solusi |
|---|---|---|
| Banner tidak muncul / tombol masih ada | `DEMO_MODE` diubah tanpa redeploy | Redeploy project demo |
| Login demo gagal "email atau kata sandi salah" | `DEMO_EMAIL`/`DEMO_PASSWORD` tidak cocok dengan snapshot, **atau `seed` kosong** (data dulu terisi ke `live`, lalu terhapus oleh reset) | Cek tabel `users` di branch `seed`. Kosong: ulangi langkah 4 dengan `DATABASE_URL` = `seed`. Ada: samakan env dengan akun itu, lalu Redeploy |
| Seeder: `ECONNREFUSED 127.0.0.1:9222` | Chrome debug belum dibuka | Lihat [`scripts/demo-seed`](../scripts/demo-seed/README.md) langkah 2 |
| Turnstile "verifikasi gagal" saat seeder | Browser yang diluncurkan otomasi ditolak Turnstile | Seeder menyambung ke Chrome biasa yang Anda buka sendiri; login manual di sana |
| Minta kode 2FA saat login | 2FA aktif di akun demo | Perbarui snapshot (langkah 8) tanpa 2FA |
| Halaman keluarga minta 2FA | Keluarga demo "wajib 2FA" | Perbarui snapshot, matikan "wajib 2FA" |
| Workflow gagal di `branches reset` | API key salah, atau `live` bukan anak `seed` | Cek `DEMO_NEON_API_KEY`, `DEMO_NEON_PROJECT_ID`, dan struktur branch |
| Workflow gagal di "Shift document dates" | `DEMO_SEEDED_ON` kosong atau bukan `YYYY-MM-DD` | Isi variabelnya |
| File dokumen tidak bisa diunduh | Object di bucket demo terhapus manual | Jangan hapus isi bucket demo; perbarui snapshot jika perlu |
