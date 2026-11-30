# FamDocs: Panduan Setup (untuk non-coder)

[Bahasa Indonesia](SETUP.id.md) · **English** (see [SETUP.md](SETUP.md))

Panduan ini memakan waktu sekitar satu jam. Anda akan membuat akun gratis di GitHub, Vercel, Neon, Cloudflare, dan Resend, menyalin beberapa nilai, lalu memasukkannya ke Vercel. Anda tidak perlu menulis kode.

Siapkan file catatan. Simpan setiap nilai yang Anda dapat di sana. Jangan pernah membagikan nilai-nilai ini kepada siapa pun.

## 0. Gambaran umum

Kerjakan langkah berikut secara berurutan:

1. Fork GitHub dan akun Vercel
2. Database Neon
3. Penyimpanan file Cloudflare R2
4. Email Resend
5. Cloudflare Turnstile (anti-bot)
6. Login Google (opsional)
7. Domain Anda (`APP_URL`)
8. Deploy di Vercel
9. Membuat akun owner pertama
10. Brankas dan kit pemulihan
11. Pembaruan dan cadangan
12. Pemecahan masalah

### Variabel lingkungan (environment variables)

Vercel meminta nilai-nilai ini pada langkah 8. Jalankan `openssl rand` hanya jika Anda punya terminal. Jika tidak, gunakan generator kata sandi di password manager.

| Variabel | Wajib? | Didapat dari |
|---|---|---|
| `DATABASE_URL` | Ya | Neon, langkah 2 |
| `BETTER_AUTH_SECRET` | Ya, minimal 32 karakter | Buat sendiri (lihat di bawah) |
| `R2_ACCOUNT_ID` | Ya | Cloudflare, langkah 3 |
| `R2_ACCESS_KEY_ID` | Ya | Token API R2, langkah 3 |
| `R2_SECRET_ACCESS_KEY` | Ya | Token API R2, langkah 3 |
| `R2_BUCKET` | Ya | Nama bucket Anda, langkah 3 |
| `RESEND_API_KEY` | Ya | Resend, langkah 4 |
| `EMAIL_FROM` | Ya | Alamat di domain yang sudah terverifikasi, langkah 4 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Ya | Turnstile, langkah 5 |
| `TURNSTILE_SECRET_KEY` | Ya | Turnstile, langkah 5 |
| `CRON_SECRET` | Ya, minimal 32 karakter | Buat sendiri (lihat di bawah) |
| `GOOGLE_CLIENT_ID` | Tidak | Google, langkah 6. Jika kosong, tombol Google disembunyikan |
| `GOOGLE_CLIENT_SECRET` | Tidak | Google, langkah 6 |
| `ALLOW_PUBLIC_SIGNUP` | Tidak | Biarkan kosong (default `false`, hanya lewat undangan) |
| `APP_URL` | **Wajib di produksi** (Vercel: otomatis) | Domain final Anda, langkah 7 |
| `R2_ENDPOINT` | Tidak. Kosongkan untuk R2 | Hanya untuk penyimpanan kompatibel S3 lain, misalnya MinIO lokal |

Membuat secret:

```bash
openssl rand -base64 32     # untuk BETTER_AUTH_SECRET
openssl rand -hex 32        # untuk CRON_SECRET
```

Jangan memakai nilai yang pendek atau mudah ditebak. Jangan pakai ulang secret ini di tempat lain.

## 1. Fork GitHub dan akun Vercel

1. Buka halaman proyek di GitHub: `https://github.com/ilramdhan/fam-docs`.
2. Klik **Fork** (pojok kanan atas). Pilih akun Anda sendiri. Sekarang Anda punya salinan sendiri.
3. Buka `https://vercel.com` lalu daftar. Pilih paket **Hobby** (gratis).
4. Hubungkan akun GitHub Anda ke Vercel saat diminta.

## 2. Database Neon

1. Buka `https://neon.com` lalu daftar.
2. Klik **New project**. Pilih wilayah yang dekat dengan pengguna Anda, misalnya **Singapore**.
3. Setelah project dibuat, klik **Connect**. Anda akan melihat connection string.
4. Ada dua jenis connection string:
   - **Pooled**: nama host mengandung `-pooler`. Contoh: `ep-xxxx-pooler.ap-southeast-1.aws.neon.tech`.
   - **Unpooled (langsung)**: nama host tidak mengandung `-pooler`.
5. Salin string **pooled**. Bentuknya seperti ini (hanya contoh):

   ```
   postgresql://USER:PASSWORD@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

6. Simpan sebagai `DATABASE_URL`. Anda akan memasukkannya pada langkah 8.

Penting: build menjalankan migrasi database pada setiap deploy. Karena itu `DATABASE_URL` harus tersedia saat tahap **Build**, tidak hanya saat aplikasi berjalan.

Jika build gagal saat migrasi dengan pesan yang menyebut pooler, isi `DATABASE_URL` dengan string **unpooled**. Keduanya berfungsi untuk aplikasi ini.

Jika Anda memakai integrasi Neon di Vercel, integrasi itu membuat variabelnya sendiri, misalnya `DATABASE_URL_UNPOOLED`. Pastikan juga ada variabel bernama persis `DATABASE_URL` di Vercel.

## 3. Penyimpanan file Cloudflare R2

1. Daftar atau masuk di `https://dash.cloudflare.com`.
2. Buka **R2 Object Storage**. Di halaman ikhtisar, salin **Account ID** Anda. Ini adalah `R2_ACCOUNT_ID`.
3. Klik **Create bucket**. Beri nama, misalnya `famdocs-files`. Ini adalah `R2_BUCKET`.
4. Jadikan bucket **privat**:
   - Jangan aktifkan akses publik.
   - Jangan aktifkan URL publik `r2.dev`.
5. Buat token API:
   - Di halaman ikhtisar R2, klik **Manage API tokens**, lalu **Create API token**.
   - Izin: **Object Read & Write**.
   - Cakupan: **Apply to specific buckets only**, lalu pilih hanya bucket Anda.
   - Jangan pilih **Admin**, dan jangan pilih semua bucket.
6. Klik **Create API Token**. Salin nilainya sekarang, karena secret hanya ditampilkan sekali:
   - **Access Key ID** menjadi `R2_ACCESS_KEY_ID`.
   - **Secret Access Key** menjadi `R2_SECRET_ACCESS_KEY`.
7. Atur kebijakan CORS pada bucket. Ini memungkinkan browser mengunggah file langsung ke R2:
   - Buka bucket, masuk ke **Settings**, lalu **CORS policy**, lalu **Add CORS policy**.
   - Tempel JSON berikut. Ganti origin dengan alamat Anda dari langkah 7:

   ```json
   [{"AllowedOrigins":["https://your-app.vercel.app"],"AllowedMethods":["PUT","GET","HEAD"],"AllowedHeaders":["content-type"],"MaxAgeSeconds":3600}]
   ```

**Origin** adalah skema ditambah host, misalnya `https://famdocs.example.com`. Jangan tambahkan garis miring di akhir. Jangan pakai `*`. Jika Anda hanya menguji unggahan di link preview Vercel, tambahkan domain preview itu juga. Selain itu, cukup isi alamat produksi.

Paket gratis R2 mencakup 10 GB penyimpanan dan tanpa biaya keluar data (egress).

## 4. Email Resend

Resend dipakai untuk mengirim undangan dan email pengingat.

1. Buka `https://resend.com` lalu daftar.
2. Klik **Domains**, lalu **Add domain**. Masukkan domain Anda, misalnya `yourdomain.com`.
3. Resend menampilkan catatan DNS (TXT, MX, CNAME). Tambahkan di pengaturan DNS penyedia domain Anda, yaitu tempat Anda membeli domain, atau di Cloudflare DNS.
4. Tunggu sampai status domain **Verified**. Ini bisa memakan waktu beberapa menit sampai beberapa jam.
5. Klik **API Keys**, lalu **Create API Key**. Pilih **Sending access**. Salin kuncinya (hanya ditampilkan sekali). Ini adalah `RESEND_API_KEY`.
6. Isi `EMAIL_FROM` dengan alamat pengirim di domain yang sudah terverifikasi, misalnya:

   ```
   FamDocs <no-reply@yourdomain.com>
   ```

   Tulis **tanpa tanda petik** di Vercel: nilai disimpan persis seperti diketik, jadi `"FamDocs <…>"` ikut mengirim petiknya dan ditolak Resend. Setelah mengubah env var apa pun, lakukan **Redeploy**; deployment lama tetap memakai nilai lama.

Penting: tanpa domain yang terverifikasi, Resend hanya mengirim email ke alamat akun Anda sendiri. Undangan ke orang lain akan gagal.

Email harus berfungsi **sebelum siapa pun mendaftar**, termasuk Anda. Pendaftaran mengirim link verifikasi yang berlaku 1 jam. Menerima undangan memerlukan email terverifikasi (error `EMAIL_UNVERIFIED`). Pengingat tidak dikirim ke akun yang belum terverifikasi. Link verifikasi bisa dikirim ulang dari **Pengaturan (Settings)**.

Paket gratis mengizinkan 3.000 email per bulan dan 100 per hari.

## 5. Cloudflare Turnstile (anti-bot)

Turnstile berada di akun Cloudflare yang sama dengan R2.

1. Di dashboard Cloudflare, buka **Turnstile**, lalu **Add widget**.
2. Beri nama `FamDocs`.
3. **Hostnames**: isi hanya domain produksi Anda, misalnya `famdocs.example.com`. Jangan biarkan terbuka untuk hostname mana pun. Jangan tambahkan `localhost` ke widget ini. Jika Anda butuh widget uji lokal, buat widget terpisah.
4. **Widget mode**: pilih **Managed**.
5. Klik **Create**. Salin **Site Key** ke `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, dan **Secret Key** ke `TURNSTILE_SECRET_KEY`.

Jika captcha gagal dengan pesan tentang hostname, domain yang Anda buka belum ada di daftar hostname widget.

## 6. Login Google (opsional)

Lewati langkah ini jika Anda hanya ingin login dengan email. Tombol Google akan disembunyikan.

1. Buka `https://console.cloud.google.com` lalu buat project.
2. Buka **APIs & Services**, lalu **OAuth consent screen**. Isi nama aplikasi dan email dukungan Anda. Pilih **External**. Selama aplikasi masih mode uji, tambahkan akun Google Anda sendiri sebagai test user.
3. Buka **Credentials**, lalu **Create credentials**, lalu **OAuth client ID**. Pilih **Web application**.
4. **Authorized JavaScript origins**: tambahkan `https://<domain-anda>`.
5. **Authorized redirect URIs**: tambahkan `https://<domain-anda>/api/auth/callback/google`.
6. Klik **Create**. Salin **Client ID** ke `GOOGLE_CLIENT_ID`, dan **Client secret** ke `GOOGLE_CLIENT_SECRET`.

## 7. APP_URL (domain final Anda)

`APP_URL` adalah alamat publik Anda, misalnya:

```
https://famdocs.example.com
```

Aturan:

- Tanpa garis miring di akhir.
- Wajib di produksi. Di Vercel otomatis memakai domain produksi proyek; di tempat lain aplikasi menolak berjalan tanpa nilai ini (jika tidak, link di email bisa memakai alamat dari pengirim permintaan).
- Self-host (bukan Vercel): jalankan di belakang reverse proxy yang **menimpa** `X-Forwarded-For` dengan IP klien asli. Jika tidak, rate limit sign-in bisa dilewati.
- Nilai ini menentukan **domain passkey**. Jika Anda mengubah `APP_URL` nanti, semua passkey yang sudah ada berhenti berfungsi.

Tentukan domain final **sebelum** pengguna mendaftarkan passkey. Jika belum punya domain sendiri, pakai alamat Vercel (misalnya `https://nama-proyek.vercel.app`) dan tetap gunakan alamat itu.

## 8. Deploy di Vercel

1. Klik tombol **Deploy with Vercel** di README proyek. Atau di Vercel, klik **Add New**, lalu **Project**, dan impor fork Anda.
2. Tempel setiap variabel lingkungan dari tabel di langkah 0. Gunakan nilai yang sudah Anda kumpulkan pada langkah 2 sampai 7.
3. Untuk setiap variabel, centang **Production** dan **Preview**. Jika Vercel menampilkan opsi **Build**, centang juga. Migrasi memerlukan `DATABASE_URL` saat build.
4. Klik **Deploy** dan tunggu beberapa menit. Build produksi menjalankan migrasi database lebih dulu, lalu membangun aplikasi. Build preview tidak menjalankan migrasi, jadi beri Preview database sendiri (jangan database produksi) dan biarkan "Git Fork Protection" Vercel tetap aktif.

Catatan:

- Tugas harian (`/api/cron/daily`) berjalan sekali sehari pukul 01:00 UTC (08:00 WIB). Vercel mengirim `CRON_SECRET` secara otomatis. Anda tidak perlu melakukan apa-apa. Tugas yang sama juga menjalankan retensi data: menghapus catatan audit lebih dari 365 hari, undangan kedaluwarsa, sesi kedaluwarsa, unggahan yang ditinggalkan, dan person yang dihapus lebih dari 30 hari lalu.
- Biarkan `ALLOW_PUBLIC_SIGNUP` kosong. Dengan begitu hanya orang yang diundang yang bisa bergabung.

Jika build gagal, lihat tabel pemecahan masalah di langkah 12.

## 9. Membuat owner pertama

**Akun pertama yang mendaftar menjadi owner** dari seluruh instance.

1. Buka alamat aplikasi Anda segera setelah deploy selesai.
2. Buka halaman daftar (sign-up) lalu buat akun Anda. Lakukan ini **sebelum** Anda membagikan link kepada siapa pun.
3. Buka email verifikasi dan klik link-nya dalam 1 jam. Jika kedaluwarsa atau tidak sampai, kirim ulang dari **Pengaturan** (Resend di langkah 4 harus sudah berfungsi).
4. Setelah itu, pendaftaran hanya lewat undangan. Orang baru memerlukan undangan dari admin keluarga.
5. Bila owner instance menghapus akunnya, akun tertua yang tersisa menjadi owner instance.

## 10. Brankas dan kit pemulihan

Kata sandi login dan passphrase brankas adalah dua hal yang berbeda.

1. Saat login pertama kali, Anda membuat **passphrase brankas**. Passphrase ini melindungi dokumen Anda. Gunakan passphrase yang panjang dan bisa Anda ingat.
2. Aplikasi menampilkan **kunci pemulihan** sekali saja. Segera unduh atau cetak **kit pemulihan**.
3. Simpan kit pemulihan secara offline, misalnya di brankas fisik, atau di password manager.
4. Aktifkan **2FA (TOTP)** dan tambahkan **passkey** di pengaturan Anda.

Penting: tidak ada yang bisa memulihkan data Anda jika passphrase **dan** kunci pemulihan sama-sama hilang. Ini termasuk admin dan developer. Begitulah cara enkripsinya dirancang.

## 11. Pembaruan dan cadangan

**Pembaruan:**

1. Di GitHub, buka fork Anda dan klik **Sync fork**.
2. Vercel melakukan deploy ulang secara otomatis. Build menjalankan migrasi lagi, jadi perubahan database berlaku dengan sendirinya.

**Perubahan kebijakan privasi:**

1. Ubah `docs/legal/PRIVACY.md` dan `docs/legal/PRIVACY.id.md` di fork Anda.
2. Di `src/lib/signup.ts`, ganti `PDP_CONSENT_VERSION` dengan nilai baru, misalnya tanggal hari ini. Lakukan hanya untuk perubahan material.
3. Deploy. Semua pengguna harus menyetujui versi baru sebelum memakai aplikasi.

Fitur privasi ini tidak memerlukan variabel lingkungan baru.

**Cadangan:**

- Neon menyediakan pemulihan point-in-time. Paket gratis punya batas riwayat yang terbatas.
- R2 hanya menyimpan ciphertext. File tidak berguna tanpa kunci Anda.
- **Kit pemulihan** adalah yang membuat cadangan yang dipulihkan bisa dipakai lagi. Simpan dengan aman.

## 12. Pemecahan masalah

| Gejala | Kemungkinan penyebab | Yang harus dilakukan |
|---|---|---|
| Build gagal dengan `Invalid environment variables` | Variabel wajib hilang atau terlalu pendek. Pesannya menyebut variabel mana | Perbaiki variabel itu di Vercel, lalu deploy ulang |
| Build gagal saat `migrate` | Connection string pooled tidak bisa dipakai untuk migrasi | Isi `DATABASE_URL` dengan string Neon **unpooled**, lalu deploy ulang |
| Unggahan gagal dengan error CORS | Origin di CORS R2 tidak sama persis dengan alamat Anda | Periksa skema, host, dan tanpa garis miring di JSON CORS R2 |
| Captcha gagal | Domain Anda belum ada di daftar hostname Turnstile | Tambahkan domain produksi ke widget Turnstile |
| Email undangan tidak sampai | Domain pengirim belum terverifikasi di Resend, atau `EMAIL_FROM` memakai pengirim uji `onboarding@resend.dev` (hanya terkirim ke alamat akun Resend Anda sendiri). Dialog undangan menampilkan penyebab gagalnya | Selesaikan verifikasi DNS di langkah 4 dan set `EMAIL_FROM` ke alamat di domain tersebut, tanpa tanda petik, lalu Redeploy. Cek log server (Vercel → Logs) untuk `[email] Resend failed <status> <name>`. Sementara itu salin tautan dari dialog dan kirim sendiri. **Kirim ulang** di tab Undangan membuat tautan baru 7 hari (juga untuk yang kedaluwarsa) dan mengirim emailnya lagi |
| Email verifikasi tidak sampai, atau link kedaluwarsa | Resend belum siap, atau sudah lewat 1 jam | Perbaiki Resend (langkah 4), lalu kirim ulang link dari **Pengaturan** |
| Menerima undangan menampilkan `EMAIL_UNVERIFIED` | Akun yang diundang belum memverifikasi email | Verifikasi email (kirim ulang dari **Pengaturan**), lalu buka lagi link undangan |
| Tidak ada email pengingat | Email akun belum terverifikasi, atau email dimatikan di Pengaturan | Verifikasi email dan cek notifikasi di **Pengaturan** |
| Passkey gagal setelah domain diganti | `APP_URL` berubah, sehingga domain passkey ikut berubah | Kembalikan `APP_URL` ke nilai semula. Passkey lama hanya berfungsi dengan domain asli |
| Brankas tidak bisa dibuka | Passphrase salah | Gunakan kunci pemulihan untuk membuat passphrase baru |

Jika Anda buntu, buka issue di GitHub. Jangan tulis passphrase, kunci pemulihan, atau secret di issue. Untuk masalah keamanan, lihat [SECURITY.md](../SECURITY.md).
