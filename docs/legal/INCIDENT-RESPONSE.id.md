# Panduan Respons Insiden untuk Pengendali Data — Instance FamDocs

> 🌐 **English**: [INCIDENT-RESPONSE.md](INCIDENT-RESPONSE.md) (terjemahan; versi Bahasa Indonesia ini yang berlaku)

> **Templat, bukan nasihat hukum.** Panduan ini untuk orang atau organisasi yang men-deploy instance FamDocs, yang merupakan **Pengendali Data Pribadi** berdasarkan Undang-Undang No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP). Isi placeholder di `[KURUNG SIKU]`, sesuaikan dengan pengaturan Anda, dan tinjau kewajiban pemberitahuan bersama pengacara.
> Proyek FamDocs dan para penulisnya **bukan** pengendali data dan tidak menjalankan instance Anda. Mereka tidak dapat memberitahu pengguna atau lembaga berwenang atas nama Anda.
> Versi Bahasa Indonesia ini adalah teks utama dan yang berlaku.

| Field | Nilai |
|---|---|
| Versi panduan | `[VERSI]` |
| Instance | `[DOMAIN]` |
| Kontak pengendali | `[EMAIL KONTAK]` |
| PIC respons insiden (siaga) | `[NAMA PIC]` |

---

## 0. Tenggat utama: 3 x 24 jam

UU PDP Pasal 46 mewajibkan pengendali memberitahukan **secara tertulis kepada subjek data yang terdampak dan kepada lembaga yang berwenang dalam waktu 3 x 24 jam** sejak kegagalan pelindungan data pribadi diketahui. **Mulai hitung waktu begitu insiden terkonfirmasi**, dan jangan menunggu investigasi selesai. Beritahu dengan informasi yang sudah Anda ketahui, lalu perbarui.

## 1. Deteksi dan tahan (jam pertama)

1. **Konfirmasi** insiden: akses tidak wajar, kredensial bocor, deployment mencurigakan, atau laporan dari pengguna atau kotak email keamanan.
2. **Tahan** dengan merotasi rahasia yang bisa disalahgunakan. Lakukan urutan berikut, lalu deploy ulang di Vercel setelah setiap nilai diperbarui:

| Rahasia / kredensial | Tempat rotasi | Akibat |
|---|---|---|
| `BETTER_AUTH_SECRET` | Env Vercel | **Semua pengguna keluar (sesi dibatalkan).** Ini diharapkan dan aman. |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` (token API R2) | Cloudflare R2 | Menghentikan akses penyimpanan dengan token lama. Perbarui `R2_*` di Vercel. |
| Kata sandi `DATABASE_URL` | Neon (reset kata sandi role) | Menghentikan akses basis data dengan kata sandi lama. Perbarui `DATABASE_URL`. |
| `RESEND_API_KEY` | Dasbor Resend | Menghentikan pengiriman email dengan kunci lama. |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile | Membatalkan rahasia server yang lama. Perbarui juga site key bila perlu. |
| `CRON_SECRET` | Env Vercel (buat nilai acak baru) | Menghentikan pemanggilan tidak sah ke `/api/cron/daily`. |
| `GOOGLE_CLIENT_SECRET` (bila dipakai) | Google Cloud Console | Menghentikan penyalahgunaan rahasia OAuth lama. |

3. **Deploy ulang** di Vercel setelah mengubah variabel lingkungan (Vercel tidak otomatis menerapkan nilai baru ke deployment yang sedang berjalan).
4. **Tinjau akses**: periksa anggota tim Vercel, akun Cloudflare, Neon, dan akses repositori GitHub. Hapus yang tidak dikenal dan aktifkan verifikasi dua langkah di setiap akun penyedia.
5. **Bekukan** perubahan berisiko: tunda deployment yang tidak Anda harapkan sampai penyebabnya diketahui.

## 2. Nilai apa yang terpapar

Gunakan pemisahan data terenkripsi dan plaintext (Kebijakan Privasi bagian 3) untuk menentukan apa yang terpapar.

| Skenario | Yang dapat dilihat penyerang | Perkiraan tingkat keparahan |
|---|---|---|
| **Kebocoran basis data saja** (data Neon, cadangan, dump) | Ciphertext untuk file dan detail dokumen, **ditambah metadata plaintext**: email akun, nama akun, kategori dokumen, tanggal kedaluwarsa, struktur keluarga dan peran, email undangan, kata sandi ter-hash, hash IP, peristiwa audit | Tinggi. Beritahu pengguna terdampak. Isi terenkripsi tetap terlindungi selama passphrase tidak ikut bocor. |
| **Kebocoran penyimpanan objek saja** (bucket R2) | Ciphertext file saja. Kunci objek berupa jalur UUID acak tanpa nama file. | Sedang. Isi terenkripsi tetap terlindungi. |
| **Basis data dan penyimpanan bocor bersamaan** | Ciphertext dan metadata plaintext, tetapi tetap tanpa kunci isi file kecuali passphrase ikut bocor. | Tinggi. Perlakukan sebagai pelanggaran data pribadi dan beritahu. |
| **Deployment atau kode frontend disusupi** (kode berbahaya pada aplikasi, dependensi, build, atau pipeline deployment) | **Semua yang diketik pengguna di browser**, termasuk passphrase brankas, recovery key, isi dokumen yang sudah didekripsi, dan kunci privat di memori. Penyerang juga dapat mengubah perilaku aplikasi. | **Paling serius.** Perlakukan sebagai **kompromi total**. Meminta pengguna mengganti passphrase brankas **tidak cukup**, karena penyerang mungkin sudah menangkap passphrase atau recovery key lama, atau masih aktif. |

**Penting:** bila deployment atau frontend disusupi, minta setiap pengguna menganggap recovery key dan passphrase brankas mereka sudah terpapar, dan memeriksa ulang dokumen serta akun mereka. Pertimbangkan men-deploy ulang dari commit yang terverifikasi sebelum pengguna masuk lagi. Libatkan spesialis keamanan.

Catat: apa yang terjadi, sistem mana yang terdampak, kategori data dan perkiraan jumlah subjek data yang mungkin terdampak, dan apakah penyerang dapat mendekripsi sesuatu.

## 3. Amankan bukti

Lakukan ini **sebelum** menghapus atau mengubah apa pun yang masih bisa dipulihkan:

1. **Catatan audit** di aplikasi (`/audit`, ekspor CSV) dan tabel audit yang bersifat append-only. Ekspor sekarang. Catatan: catatan audit dihapus setelah 365 hari.
2. **Log Vercel** (log deployment, log fungsi, dan daftar deployment). Retensi log bergantung pada paket Vercel Anda; ekspor atau ambil tangkapan layar entri yang relevan.
3. **Riwayat kueri dan koneksi Neon**, serta snapshot cadangan atau cabang bila ada.
4. **Log akses R2** Cloudflare dan kejadian Turnstile/WAF, bila tersedia.
5. **Log pengiriman Resend** untuk periode terdampak.
6. **Riwayat repositori GitHub**, SHA commit yang di-deploy, dan daftar push serta kolaborator terbaru.
7. Linimasa tertulis dengan waktu WIB (UTC+7) dan orang-orang yang terlibat.

Jangan membagikan log mentah ke publik. Log berisi data pribadi.

## 4. Beritahu (dalam 3 x 24 jam)

### 4.1 Siapa yang diberitahu

1. **Lembaga yang berwenang**: `[LEMBAGA YANG BERWENANG — lembaga PDP setelah dibentuk, atau instansi yang berwenang saat ini]`, secara tertulis.
2. **Subjek data yang terdampak**: setiap pengguna dan person yang datanya mungkin terungkap, secara tertulis (email dari `[EMAIL KONTAK]` adalah saluran utama).
3. **Manajemen atau dewan Anda**, dan perusahaan asuransi siber bila ada.

### 4.2 Isi wajib (UU PDP Pasal 46)

Pemberitahuan tertulis harus memuat sedikitnya:

1. Data pribadi apa yang terungkap (kategorinya, bukan datanya).
2. Kapan dan bagaimana data tersebut terungkap.
3. Upaya penanganan dan pemulihan yang sudah dilakukan, serta langkah berikutnya.
4. Hal yang dapat dilakukan subjek data untuk melindungi diri (mis. mengganti kata sandi, memeriksa akun, memeriksa ulang dokumen).
5. Kontak untuk pertanyaan.

### 4.3 Templat pemberitahuan

Isi templat dalam kedua bahasa bila pengguna Anda memakai keduanya. Jaga agar tetap sederhana dan faktual.

**Templat untuk subjek data (Bahasa Indonesia)**

```
Subjek: Pemberitahuan Insiden Data Pribadi — [DOMAIN]

Kepada [NAMA PENERIMA],

Kami memberitahukan bahwa pada [TANGGAL DAN WAKTU WIB] kami menemukan [DESKRIPSI SINGKAT INSIDEN] pada instance FamDocs di [DOMAIN].

1. Data pribadi yang kemungkinan terungkap: [KATEGORI DATA, mis. alamat email, nama akun, kategori dokumen, tanggal kedaluwarsa]. Isi file dan detail dokumen yang terenkripsi [TERDAMPAK / TIDAK TERDAMPAK, jelaskan dengan jujur].
2. Waktu dan cara: pelanggaran terjadi antara [WAKTU MULAI] dan [WAKTU SELESAI], dengan cara [CARA TERJADINYA, singkat].
3. Tindakan kami: [MIS. menutup akses yang tidak sah, mengganti seluruh kunci dan kata sandi sistem, meminta masuk ulang, mengaudit log, melapor ke lembaga berwenang]. Kami [AKAN / SUDAH] [PEMULIHAN / LANGKAH LAIN].
4. Yang dapat Anda lakukan: [MIS. ganti kata sandi akun, aktifkan verifikasi dua langkah, periksa aktivitas akun, waspadai email atau pesan yang mencurigakan mengatasnamakan FamDocs].
5. Kontak: [EMAIL KONTAK].

Catatan: [JIKA PERLU, misalnya penggantian passphrase atau recovery key. Perlu diingat: mengganti passphrase saja tidak cukup bila kode aplikasi ikut terdampak.]

Hormat kami,
[NAMA PENGENDALI]
[JABATAN]
```

**Templat untuk lembaga yang berwenang (Bahasa Indonesia)**

```
Perihal: Pemberitahuan Kegagalan Pelindungan Data Pribadi (UU PDP Pasal 46)

Yth. [LEMBAGA YANG BERWENANG],

Sesuai Pasal 46 UU No. 27 Tahun 2022, kami [NAMA PENGENDALI] sebagai Pengendali Data Pribadi untuk instance [DOMAIN] memberitahukan kegagalan pelindungan data pribadi sebagai berikut:

- Waktu terdeteksi: [TANGGAL DAN WAKTU WIB]
- Waktu kejadian: [WAKTU MULAI] s.d. [WAKTU SELESAI]
- Data yang terungkap: [KATEGORI DAN PERKIRAAN JUMLAH SUBJEK DATA]
- Penyebab dan cara: [RINGKASAN]
- Tindakan yang sudah dilakukan: [RINGKASAN]
- Rencana pemulihan dan pencegahan: [RINGKASAN]
- Pemberitahuan kepada subjek data: [TANGGAL, CARA]

Kontak: [NAMA PIC], [EMAIL KONTAK].

[NAMA PENGENDALI]
[TANDA TANGAN]
```

**Templat untuk subjek data (terjemahan Inggris)**

```
Subject: Notice of Personal Data Incident — [DOMAIN]

Dear [RECIPIENT NAME],

We are informing you that on [DATE AND TIME WIB] we found [SHORT INCIDENT DESCRIPTION] on the FamDocs instance at [DOMAIN].

1. Personal data that may have been disclosed: [DATA CATEGORIES]. Encrypted file contents and document details [AFFECTED / NOT AFFECTED — explain honestly].
2. When and how: the breach occurred between [START] and [END], by [SHORT DESCRIPTION].
3. Our actions: [e.g. closed unauthorised access, rotated all system keys and passwords, required sign-in again, audited logs, reported to the competent authority].
4. What you can do: [e.g. change your account password, enable two-factor authentication, check account activity, be wary of suspicious emails or messages claiming to be from FamDocs].
5. Contact: [EMAIL KONTAK].

Hormat kami / Sincerely,
[NAMA PENGENDALI]
[JABATAN]
```

Pemberitahuan kepada lembaga ditulis dalam Bahasa Indonesia. Simpan salinan setiap pemberitahuan yang dikirim, beserta waktu pengirimannya.

## 5. Laporkan kerentanan perangkat lunak ke hulu

Bila akar masalahnya adalah bug pada **perangkat lunak** FamDocs (bukan konfigurasi Anda), laporkan secara privat melalui **pelaporan kerentanan privat GitHub** (*Security > Report a vulnerability*) di repositori proyek, sebagaimana dijelaskan di `SECURITY.md`. Jangan membuka issue publik. Bagikan hanya yang diperlukan untuk mereproduksi, dan koordinasikan pengungkapan dengan pengelola proyek.

## 6. Pemulihan

1. Pastikan perbaikan sudah di-deploy dan rahasia yang dirotasi berfungsi.
2. Periksa integritas: pastikan deployment yang berjalan sesuai dengan commit yang diketahui, dan migrasi basis data sesuai dengan repositori.
3. Aktifkan kembali fitur yang dinonaktifkan, dan beri tahu pengguna kapan mereka harus masuk ulang.
4. Terus pantau catatan audit dan log Vercel minimal 30 hari.

## 7. Tinjauan pascainsiden

Dalam `[WAKTU TINJAU, mis. 14 hari]` setelah insiden ditutup:

1. Tulis laporan singkat tanpa menyalahkan: linimasa, akar masalah, dampak, apa yang berhasil, dan apa yang tidak.
2. Daftarkan tindakan konkret beserta penanggung jawab dan tanggalnya (mis. aktifkan verifikasi dua langkah untuk setiap akun penyedia, tambahkan pemindaian rahasia, kunci versi dependensi, batasi siapa yang dapat deploy).
3. Perbarui panduan ini, Kebijakan Privasi, dan Syarat & Ketentuan bila insiden mengubah cara data ditangani. Naikkan versi kebijakan bila perubahannya material.
4. Simpan laporan dengan aman. Laporan ini berisi data pribadi.

---

*Versi panduan `[VERSI]`. Terakhir ditinjau pengacara pada `[TANGGAL]`.*
