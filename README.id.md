<p align="center"><img src="docs/banner.png" alt="FamDocs: dasbor keluarga di desktop dan ponsel" width="100%"></p>

<p align="center">
  <b>Bahasa Indonesia</b> · <a href="README.md">English</a>
</p>

# FamDocs

FamDocs adalah tempat self-host untuk menyimpan dokumen penting keluarga: KTP, SIM, paspor, kartu keluarga, asuransi, STNK. Anda memindai atau memotret dokumen sekali, semua anggota keluarga yang membutuhkannya bisa membukanya, dan aplikasi mengirim email sebelum dokumen kedaluwarsa.

File dan bagian sensitif dari setiap catatan dienkripsi di browser sebelum diunggah. Server hanya menyimpan ciphertext dan beberapa field plaintext yang dibutuhkan untuk mengirim pengingat (lihat [Apa yang dapat dilihat server](#apa-yang-dapat-dilihat-server)).

Saya membuatnya untuk keluarga saya sendiri di Indonesia, jadi jenis dokumennya mengikuti dokumen Indonesia (KTP, KK, SIM, STNK, BPKB, BPJS, NPWP) dan halaman privasinya mengikuti UU PDP. Antarmukanya tersedia dalam Bahasa Indonesia dan Inggris.

> **Status:** bisa dipakai, belum diaudit. Seluruh alur berjalan dari awal sampai akhir (daftar, vault, berbagi keluarga, dokumen, pengingat, audit, ekspor, penghapusan akun). Belum ada review keamanan independen.

## Daftar isi

- [Tangkapan layar](#tangkapan-layar)
- [Fitur](#fitur)
- [Cara kerja enkripsi](#cara-kerja-enkripsi)
- [Apa yang dapat dilihat server](#apa-yang-dapat-dilihat-server)
- [Batasan yang perlu Anda ketahui](#batasan-yang-perlu-anda-ketahui)
- [Stack](#stack)
- [Deploy sendiri](#deploy-sendiri)
- [Pengembangan lokal](#pengembangan-lokal)
- [Struktur proyek](#struktur-proyek)
- [Dokumentasi](#dokumentasi)
- [Lisensi](#lisensi)

## Tangkapan layar

Semua tangkapan layar berasal dari build lokal dengan data contoh.

### Dasbor keluarga

Yang perlu diperhatikan lebih dulu: berapa dokumen yang kedaluwarsa dalam 30 hari, berapa yang sudah kedaluwarsa, penyimpanan terpakai, dan aktivitas terbaru.

<img src="docs/screenshots/dashboard.png" alt="Dasbor keluarga dengan jumlah dokumen, dokumen per kategori, penyimpanan, dan aktivitas terbaru" width="100%">

### Dokumen

Daftar diurutkan agar dokumen yang sudah dan akan segera kedaluwarsa muncul paling atas. Setiap baris menampilkan nama orang, kategori, dan badge masa berlaku. Pencarian dan filter orang/kategori berjalan pada data yang sudah didekripsi di browser.

<img src="docs/screenshots/documents.png" alt="Daftar dokumen dengan badge masa berlaku, pencarian, dan filter" width="100%">

| Detail dokumen |
|---|
| <img src="docs/screenshots/document-detail.png" alt="Detail dokumen dengan pratinjau gambar yang sudah didekripsi"> |
| Pratinjau gambar didekripsi di memori. Perpanjangan menyimpan versi lama di riwayat. |

### Keluarga, orang, dan audit

| Anggota keluarga | Orang |
|---|---|
| <img src="docs/screenshots/family.png" alt="Halaman keluarga dengan anggota, peran, dan undangan"> | <img src="docs/screenshots/people.png" alt="Daftar orang"> |
| Perannya owner, admin, editor, dan viewer. Anggota baru baru mendapat kunci keluarga setelah admin mengonfirmasi fingerprint kunci mereka. | Orang adalah pemilik dokumen (Anda, pasangan, anak). Nama dienkripsi. |

| Silsilah keluarga | Silsilah di ponsel |
|---|---|
| <img src="docs/screenshots/family-tree.png" alt="Silsilah keluarga dengan panel orang berisi detail dan dokumen"> | <img src="docs/screenshots/mobile-tree.png" alt="Daftar silsilah di ponsel, dikelompokkan per generasi"> |
| Klik seseorang untuk detail dan dokumennya. Ekspor silsilah sebagai PNG atau cetak. Relasi dienkripsi seperti data lainnya. | Di ponsel silsilah tampil sebagai daftar per generasi. |

<img src="docs/screenshots/audit.png" alt="Tabel log audit dengan filter" width="100%">

Log audit mencatat siapa melakukan apa dan kapan. Barisnya hanya bisa ditambah (append-only) di level database (trigger menolak `UPDATE` dan `DELETE`) dan dihapus setelah 365 hari.

### Masuk dan vault

Masuk dan membuka vault adalah dua langkah terpisah. Kata sandi login membuktikan identitas Anda ke server. Passphrase vault tidak pernah meninggalkan browser dan itulah yang benar-benar mendekripsi data Anda.

| Masuk | Two-factor | Buka vault |
|---|---|---|
| <img src="docs/screenshots/sign-in.png" alt="Halaman masuk"> | <img src="docs/screenshots/two-factor.png" alt="Halaman kode two-factor"> | <img src="docs/screenshots/unlock.png" alt="Halaman buka vault"> |

| Buat vault | Recovery kit |
|---|---|
| <img src="docs/screenshots/setup-vault.png" alt="Pembuatan vault dengan passphrase"> | <img src="docs/screenshots/setup-kit.png" alt="Langkah recovery kit"> |

### Pengaturan, mode gelap, dan mobile

| Pengaturan | Mode gelap |
|---|---|
| <img src="docs/screenshots/settings.png" alt="Halaman pengaturan"> | <img src="docs/screenshots/dashboard-dark.png" alt="Dasbor keluarga dalam mode gelap"> |

<p>
  <img src="docs/screenshots/mobile-dashboard.png" alt="Dasbor keluarga di ponsel" width="260">
  &nbsp;
  <img src="docs/screenshots/mobile-documents.png" alt="Daftar dokumen di ponsel" width="260">
</p>

Di ponsel, sidebar berubah menjadi tab bar di bagian bawah. Aplikasi bisa dipasang ke layar utama (PWA).

## Fitur

**Dokumen**
- 15 kategori: KTP, KK, SIM, STNK, BPKB, paspor, visa, akta lahir dan akta nikah, NPWP, BPJS, asuransi, ijazah, dokumen properti, dan "lainnya".
- Hingga 10 file per dokumen (depan, belakang, halaman tambahan), masing-masing 10 MB. Gambar ditampilkan langsung; PDF dan tipe lain diunduh.
- Tanggal terbit dan kedaluwarsa, penerbit, nomor dokumen, dan catatan bebas.
- Perpanjang dokumen: versi baru terhubung ke versi lama, sehingga riwayat tetap tersimpan.
- Setiap keluarga mendapat kuota penyimpanan (default 1 GB).

**Pengingat**
- Cron harian mengirim email ke setiap anggota sebelum dokumen kedaluwarsa. Defaultnya 90, 30, 7, 1, dan 0 hari sebelumnya; setiap pengguna bisa mengubahnya.
- Email hanya berisi kategori dan tanggal. Tidak pernah judul, nomor, atau nama orang.

**Berbagi keluarga**
- Satu akun bisa menjadi anggota beberapa keluarga.
- Undangan dikirim lewat email dan hanya berlaku sekali. Sebelum anggota baru mendapat kunci keluarga, admin membandingkan fingerprint kunci yang pendek dengan anggota tersebut (bertemu langsung atau lewat telepon).
- Keluarga bisa mewajibkan two-factor authentication untuk semua anggotanya.
- Kepemilikan bisa dipindahkan, dan owner terakhir tidak bisa keluar secara tidak sengaja.

**Akun**
- Email dan kata sandi, two-factor TOTP dengan kode cadangan, passkey, dan login Google opsional.
- Akun yang dibuat lewat Google bisa mengaktifkan two-factor tanpa kata sandi. Kata sandi bisa ditambahkan nanti lewat "Lupa kata sandi".
- Pendaftaran ditutup secara default. Akun pertama menjadi owner instance, dan yang lain perlu undangan.
- Cloudflare Turnstile pada pendaftaran, login, dan reset kata sandi, ditambah rate limit per IP.

**Privasi (UU PDP)**
- Halaman kebijakan privasi dan syarat ketentuan dalam dua bahasa, dengan persetujuan yang dicatat. Pengguna diminta setuju lagi saat versi kebijakan berubah.
- Ekspor data sebagai JSON dan penghapusan akun mandiri.
- Retensi otomatis: unggahan yang tidak selesai dibersihkan setiap hari, baris audit setelah 365 hari.

## Cara kerja enkripsi

Semua langkah di bawah berjalan di browser lewat WebCrypto API. Tidak ada library kripto pihak ketiga.

1. **Passphrase vault → kunci.** PBKDF2-SHA256 dengan 600.000 iterasi mengubah passphrase Anda menjadi kunci AES-256-GCM. Kunci itu membuka private key Anda. Passphrase terpisah dari kata sandi login dan tidak pernah dikirim ke server.
2. **Pasangan kunci Anda.** Setiap pengguna punya pasangan kunci RSA-OAEP-3072 untuk menerima kunci keluarga dan pasangan kunci ECDSA P-256 untuk menandatangani pemberian kunci. Private key disimpan di server hanya dalam bentuk terenkripsi.
3. **Kunci keluarga.** Setiap keluarga punya kunci vault AES-256 acak, dibungkus satu kali untuk tiap anggota dengan kunci publik anggota tersebut. Pemberian kunci ditandatangani, sehingga server yang menyisipkan kunci publiknya sendiri akan terdeteksi.
4. **Kunci per dokumen.** Setiap dokumen punya kunci AES-256-GCM acak sendiri, dibungkus dengan kunci keluarga. File dan field sensitif dienkripsi dengan kunci itu.
5. **Kunci pemulihan.** Saat setup Anda mendapat kunci pemulihan 32 byte ("recovery kit"). Ini satu-satunya cara untuk mengatur ulang passphrase yang terlupa.

Kunci yang sudah didekripsi hanya ada di memori. Kunci dibuang saat Anda mengunci vault, memuat ulang halaman, atau tidak aktif selama 10 menit.

## Apa yang dapat dilihat server

Terenkripsi, jadi server hanya melihat ciphertext:
- Isi file
- Judul, nomor, penerbit, dan catatan dokumen
- Nama dan detail orang

Disimpan sebagai plaintext agar pengingat dan dasbor berfungsi:
- Kategori dokumen, tanggal terbit dan kedaluwarsa, pengaturan pengingat
- Ukuran file, tipe MIME, dan timestamp
- Nama keluarga
- Email akun dan nama tampilan Anda
- Entri audit (aksi, id target, waktu). Alamat IP hanya disimpan sebagai hash dengan salt.

## Batasan yang perlu Anda ketahui

- **Kehilangan passphrase sekaligus kunci pemulihan berarti kehilangan data.** Tidak ada yang bisa memulihkannya, termasuk pihak yang menjalankan server. Cetak recovery kit Anda.
- **Ini aplikasi web.** Server yang diretas atau berniat jahat bisa mengirim JavaScript yang sudah diubah untuk menangkap passphrase Anda. Enkripsi end-to-end melindungi data tersimpan dan backup dari server. Enkripsi ini tidak melindungi Anda dari kode yang Anda muat. Self-host sendiri, atau percayai pihak yang menjalankannya.
- **Menghapus anggota tidak merotasi kunci keluarga.** Mereka tetap memegang apa pun yang sudah mereka dekripsi atau unduh.
- **Belum diaudit.** Desain kripto ada di [docs/SPEC.md](docs/SPEC.md), dan tes di `src/lib/crypto/crypto.test.ts` mencakup fungsi inti. Itu tidak sama dengan review independen.

## Stack

| | |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript strict |
| UI | Tailwind CSS 4, shadcn/ui (Radix), ikon lucide |
| Auth | better-auth: email/kata sandi, TOTP, passkey, Google, rate limit berbasis DB |
| Database | Postgres (Neon di production), Drizzle ORM dan migrasi |
| Penyimpanan file | Cloudflare R2, atau penyimpanan lain yang kompatibel dengan S3. Unggahan langsung dari browser memakai presigned URL. |
| Email | Resend |
| Proteksi bot | Cloudflare Turnstile |
| Kripto | WebCrypto API |
| i18n | next-intl (Indonesia, Inggris) |
| Hosting | Vercel (paket Hobby gratis sudah cukup), dengan cron harian |

## Deploy sendiri

Anda membutuhkan akun gratis di Vercel, Neon, Cloudflare (R2 dan Turnstile), dan Resend. [docs/SETUP.md](docs/SETUP.md) memandu tiap langkahnya dan ditulis untuk orang yang tidak bisa coding.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Filramdhan%2Ffam-docs&env=DATABASE_URL,BETTER_AUTH_SECRET,R2_ACCOUNT_ID,R2_ACCESS_KEY_ID,R2_SECRET_ACCESS_KEY,R2_BUCKET,RESEND_API_KEY,EMAIL_FROM,NEXT_PUBLIC_TURNSTILE_SITE_KEY,TURNSTILE_SECRET_KEY,CRON_SECRET,APP_URL&envDescription=See%20docs%2FSETUP.md&envLink=https%3A%2F%2Fgithub.com%2Filramdhan%2Ffam-docs%2Fblob%2Fmain%2Fdocs%2FSETUP.md)

Build production menjalankan migrasi database secara otomatis (lihat `vercel.json`). Tempatkan Vercel functions di region yang sama dengan database Anda. `vercel.json` memakai `sin1` (Singapura). Ubah jika project Neon Anda ada di tempat lain, kalau tidak setiap halaman menanggung round trip antarbenua untuk tiap query.

Environment variable (semuanya tercantum di [.env.example](.env.example)):

| Variabel | Fungsi |
|---|---|
| `DATABASE_URL` | Connection string Postgres (pakai pooled URL dari Neon) |
| `BETTER_AUTH_SECRET` | Secret acak minimal 32 karakter untuk sesi |
| `APP_URL` | URL publik, misalnya `https://docs.example.com` |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Bucket Cloudflare R2 dan API token |
| `R2_ENDPOINT` | Opsional. Endpoint lain yang kompatibel dengan S3 (MinIO, RustFS). |
| `RESEND_API_KEY`, `EMAIL_FROM` | Pengiriman email pengingat dan email akun |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile |
| `CRON_SECRET` | Melindungi `/api/cron/daily` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Opsional. Mengaktifkan login Google. |
| `ALLOW_PUBLIC_SIGNUP` | Default `false`: hanya orang yang diundang yang bisa mendaftar |

## Pengembangan lokal

Kebutuhan: Node 22, pnpm, dan Postgres 17. Docker bisa dipakai:

```bash
docker run -d --name famdocs-pg -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=famdocs -p 5432:5432 postgres:17
```

```bash
pnpm install
cp .env.example .env.local     # fill in the values
pnpm db:migrate                # create tables
pnpm dev                       # http://localhost:3000
```

Cloudflare menyediakan key uji Turnstile yang selalu lolos:

```bash
NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

Saat development, Anda bisa menjalankan dengan `SKIP_ENV_VALIDATION=1` tanpa `RESEND_API_KEY`. Email lalu dicetak ke console, bukan dikirim, sehingga Anda bisa membuka tautan verifikasi dan reset dari sana. Untuk unggah file Anda butuh bucket. Container MinIO atau RustFS lokal dengan `R2_ENDPOINT` yang diatur bisa dipakai.

Pemeriksaan yang dijalankan CI:

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Struktur proyek

```
src/
  app/[locale]/          pages (landing, auth, vault, app, legal)
  app/api/               auth, cron, health, data export
  components/            UI; components/ui is shadcn
  lib/crypto/            all client-side encryption (start here when reviewing)
  server/                server actions, DB schema, auth config, email
  proxy.ts               CSP with per-request nonce, security headers, locale routing
drizzle/                 SQL migrations
messages/                id.json, en.json
docs/                    spec, setup guide, legal texts, screenshots
```

## Dokumentasi

- [Panduan setup](docs/SETUP.md) ([Bahasa Indonesia](docs/SETUP.id.md))
- [Instance demo publik](docs/DEMO.id.md): `DEMO_MODE`, akun demo bersama, reset tiap malam
- [Spesifikasi dan threat model](docs/SPEC.md)
- [Kebijakan keamanan](SECURITY.md): cara melaporkan kerentanan
- [Kontribusi](CONTRIBUTING.md)
- Template hukum untuk pihak yang menjalankan instance (bukan nasihat hukum): [kebijakan privasi](docs/legal/PRIVACY.md), [syarat ketentuan](docs/legal/TERMS.md), [respons insiden](docs/legal/INCIDENT-RESPONSE.md)

## Lisensi

[AGPL-3.0](LICENSE). Anda bebas memakai, mengubah, dan self-host. Jika Anda menjalankan versi yang dimodifikasi untuk orang lain, Anda wajib menyediakan source code-nya kepada mereka.
