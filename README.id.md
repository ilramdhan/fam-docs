# FamDocs

[Bahasa Indonesia](README.id.md) · **English** (see [README.md](README.md))

Brankas dokumen pribadi dan keluarga dengan enkripsi end-to-end (zero-knowledge): KTP, SIM, paspor, akta, dan lainnya. Aplikasi mengingatkan sebelum dokumen kedaluwarsa dan memungkinkan anggota keluarga berbagi dokumen dengan hak akses berbasis peran.

> Status: tahap pengembangan awal. Daftar/masuk, brankas, berbagi keluarga, dokumen, pengingat, audit, dasbor, dan PWA sudah berjalan. Fitur privasi (UU PDP) sudah ada. Review keamanan akhir dijadwalkan. Lihat [docs/SPEC.md](docs/SPEC.md).

## Fitur

- Simpan dokumen (KTP, SIM, STNK, paspor, visa, akta lahir dan nikah, KK, BPJS, NPWP, dan lainnya), dengan file depan, belakang, atau banyak halaman.
- Pengingat kedaluwarsa lewat email, secara default 90, 30, 7, 1, dan 0 hari sebelum masa berlaku habis. Email hanya berisi kategori dan tanggal.
- Berbagi keluarga dengan peran: owner, admin, editor, viewer.
- Jejak audit untuk aksi penting, disimpan 365 hari.
- Privasi: halaman `/privacy` dan `/terms`, pencatatan persetujuan (persetujuan ulang saat kebijakan berubah), ekspor data, penghapusan akun, dan retensi data otomatis.
- Masuk dengan email dan kata sandi, verifikasi dua langkah (TOTP), passkey, dan login Google opsional.
- Antarmuka Bahasa Indonesia dan Inggris. Aplikasi web yang bisa dipasang (PWA); service worker tidak pernah menyimpan respons API atau dokumen.

## Model keamanan

File dan metadata sensitif dienkripsi di browser sebelum dikirim ke server. Enkripsi memakai WebCrypto API:

- **Passphrase brankas** Anda (terpisah dari kata sandi login) diperkuat dengan PBKDF2-SHA256, 600.000 iterasi, menjadi kunci AES-256-GCM.
- Setiap pengguna punya pasangan kunci RSA-OAEP-3072. Kunci brankas keluarga dibungkus untuk kunci publik setiap anggota.
- Setiap dokumen punya kunci acak AES-256-GCM sendiri. File dan metadata dienkripsi dengan kunci itu.
- **Kunci pemulihan** 32 byte, ditampilkan sekali, bisa dipakai untuk mengatur ulang passphrase brankas.

Server, database, dan R2 hanya melihat ciphertext untuk isi file dan metadata sensitif.

**Disimpan tanpa enkripsi dengan sengaja**, agar server bisa mengirim pengingat dan menampilkan dasbor:

- Kategori dokumen, tanggal terbit dan kedaluwarsa, pengaturan pengingat
- Ukuran file, tipe MIME, waktu
- Nama keluarga
- Email dan nama akun
- Log audit: aksi, target, waktu. Alamat IP hanya disimpan sebagai hash dengan garam.

Judul dokumen, nomor, penerbit, catatan, dan nama orang disimpan terenkripsi.

**Batasan. Baca ini sebelum mengandalkannya:**

- Jika passphrase **dan** kunci pemulihan hilang, data Anda tidak bisa dipulihkan. Ini disengaja. Admin maupun developer tidak bisa memperbaikinya.
- Ini aplikasi web. Server yang jahat atau sudah disusupi bisa mengirim JavaScript yang diubah dan mencuri kunci. Verifikasi fingerprint hanya melindungi pemberian kunci ke anggota baru, bukan kode aplikasinya.
- Menghapus anggota keluarga tidak mengganti kunci brankas. Anggota yang dihapus mungkin tetap menyimpan apa yang sudah sempat didekripsi.
- Kode ini belum diaudit oleh pihak independen.

## Stack

| Kebutuhan | Pilihan |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript (strict) |
| Tampilan | Tailwind CSS 4, shadcn/ui |
| Auth | better-auth (2FA, passkey, Turnstile, rate limit di database) |
| Database | Neon Postgres, Drizzle ORM |
| Penyimpanan file | Cloudflare R2 (hanya file terenkripsi) |
| Email | Resend (REST API) |
| Anti-bot | Cloudflare Turnstile |
| Enkripsi | WebCrypto API (browser, tanpa library kripto pihak ketiga) |
| i18n | next-intl (id, en) |
| Hosting | Vercel (Hobby, gratis) |

## Deploy

Siapkan akun di [panduan SETUP](docs/SETUP.id.md) dulu, lalu klik tombol.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Filramdhan%2Ffam-docs&env=DATABASE_URL,BETTER_AUTH_SECRET,R2_ACCOUNT_ID,R2_ACCESS_KEY_ID,R2_SECRET_ACCESS_KEY,R2_BUCKET,RESEND_API_KEY,EMAIL_FROM,NEXT_PUBLIC_TURNSTILE_SITE_KEY,TURNSTILE_SECRET_KEY,CRON_SECRET,APP_URL&envDescription=See%20docs%2FSETUP.md&envLink=https%3A%2F%2Fgithub.com%2Filramdhan%2Ffam-docs%2Fblob%2Fmain%2Fdocs%2FSETUP.md)

## Pengembangan lokal

Anda memerlukan Node 22, pnpm, dan database Postgres (project Neon, atau Postgres 17 di Docker).

```bash
pnpm install
cp .env.example .env.local     # lalu isi nilainya
pnpm drizzle-kit migrate       # membuat tabel database
pnpm dev                       # http://localhost:3000
```

Untuk pengembangan lokal, Anda bisa memakai kunci uji Turnstile dari Cloudflare di `.env.local`:

```bash
NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

Saat pengembangan, Anda bisa menjalankan dengan `SKIP_ENV_VALIDATION=1` tanpa `RESEND_API_KEY`; email lalu ditulis ke konsol, tidak dikirim.

Pemeriksaan: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.

## Dokumentasi

- [Panduan setup untuk non-coder](docs/SETUP.id.md)
- [Spesifikasi](docs/SPEC.md)
- [Kebijakan keamanan](SECURITY.md)
- [Berkontribusi](CONTRIBUTING.md)
- Template hukum (untuk pihak yang menjalankan instance, bukan nasihat hukum): [Kebijakan Privasi](docs/legal/PRIVACY.id.md), [Syarat dan Ketentuan](docs/legal/TERMS.id.md), [Penanganan Insiden](docs/legal/INCIDENT-RESPONSE.id.md)

## Lisensi

GNU Affero General Public License v3.0 (AGPL-3.0). Lihat [LICENSE](LICENSE). Jika Anda menjalankan versi yang sudah diubah untuk orang lain, Anda wajib memberi mereka kode sumbernya.
