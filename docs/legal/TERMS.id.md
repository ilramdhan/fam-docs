# Syarat & Ketentuan — Instance FamDocs

> 🌐 **English**: [TERMS.md](TERMS.md) (terjemahan; versi Bahasa Indonesia ini yang berlaku)

> **Templat, bukan nasihat hukum.** Ini adalah templat untuk orang atau organisasi yang men-deploy instance FamDocs. Pihak tersebut adalah **operator** instance dan **Pengendali Data Pribadi** berdasarkan Undang-Undang No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP). Isi semua placeholder di `[KURUNG SIKU]` dan minta pengacara meninjau teks ini sebelum digunakan.
> Proyek FamDocs dan para penulisnya **bukan** pihak dalam syarat ini, tidak menjalankan layanan hosting apa pun, dan tidak memberikan jaminan untuk instance mana pun.
> Versi Bahasa Indonesia ini adalah teks utama dan yang berlaku.

| Field | Nilai |
|---|---|
| Versi syarat | `[VERSI]` (mis. `1.0`) |
| Tanggal berlaku | `[TANGGAL BERLAKU]` |
| Domain instance | `[DOMAIN]` |

> **Versi:** aplikasi mencatat persetujuan di `users.pdp_consent_version`. Bila syarat ini berubah secara material, naikkan versinya dan minta pengguna menyetujui ulang.

---

## 1. Para pihak dan ruang lingkup

1. Syarat ini adalah perjanjian antara **Anda** (pengguna) dan operator instance, yaitu `[NAMA PENGENDALI]`, kontak `[EMAIL KONTAK]`, instance `[DOMAIN]` (selanjutnya "Operator").
2. Syarat ini mengatur penggunaan **layanan** yang dijalankan Operator pada instance. Syarat ini tidak mengatur **perangkat lunak** FamDocs, yang dilisensikan terpisah di bawah GNU AGPL-3.0 (bagian 11).
3. Hal privasi dijelaskan dalam Kebijakan Privasi (`[DOMAIN]/privacy`), yang merupakan bagian dari syarat ini.

## 2. Kelayakan dan akses

1. Secara default, instance bersifat **hanya undangan**. Operator dapat mengaktifkan pendaftaran publik. Anda harus diundang oleh pemilik atau admin keluarga, atau diizinkan oleh Operator, untuk membuat akun.
2. Anda harus memenuhi usia minimum yang ditetapkan Operator `[USIA MINIMUM, mis. 18 tahun — KONFIRMASI]` untuk membuat akun dan mengelola keluarga. Orang di bawah 18 tahun (termasuk anak yang belum memiliki akun sendiri) hanya boleh dicatat dalam brankas keluarga oleh **wali** (pemilik atau admin) yang menyatakan memiliki kewenangan untuk itu (lihat bagian 4).
3. Anda wajib memberikan informasi yang benar.

## 3. Keamanan akun

1. Anda bertanggung jawab menjaga kata sandi, kode verifikasi dua langkah, passkey, dan sesi Anda tetap aman.
2. **Passphrase brankas dan recovery key Anda adalah tanggung jawab Anda.** Keduanya melindungi data terenkripsi Anda. Operator dan perangkat lunak **tidak dapat memulihkannya**. **Bila Anda kehilangan passphrase brankas dan recovery key sekaligus, data terenkripsi Anda hilang secara permanen.**
3. Simpan recovery key di tempat yang aman (misalnya salinan cetak yang disimpan offline). Jangan bagikan passphrase atau recovery key kepada siapa pun, termasuk Operator.
4. Segera beri tahu Operator di `[EMAIL KONTAK]` bila Anda yakin akun Anda disusupi.

## 4. Peran dalam keluarga dan data bersama

1. Peran dalam keluarga adalah **pemilik**, **admin**, **editor**, dan **pelihat (viewer)**. Pemilik dan admin dapat mengundang anggota dan menghapus anggota (admin tidak dapat menghapus pemilik).
2. Hanya anggota yang memiliki izin yang dapat membaca, menambah, atau mengubah dokumen. Peran ditegakkan oleh layanan.
3. **Menghapus anggota** menghentikan aksesnya ke layanan. Kunci brankas **tidak dirotasi otomatis**. Anggota yang dihapus dapat tetap menyimpan salinan data yang sudah pernah ia lihat atau unduh, dan dapat tetap mendekripsi data yang sebelumnya dapat ia akses. Pemilik dan admin sebaiknya menghapus anggota hanya bila menerima konsekuensi ini.
4. Pemilik dan admin bertanggung jawab atas orang yang mereka tambahkan ke keluarga, dan atas person (anggota keluarga) yang mereka catat. Mencatat person tanpa akun (misalnya anak) hanya diperbolehkan bagi wali.

## 5. Penggunaan yang dapat diterima

Anda setuju hanya menggunakan layanan untuk tujuan yang sah. Anda **tidak boleh**:

1. Mengunggah konten yang melanggar hukum, atau dokumen yang tidak Anda berwenang untuk simpan atau kelola.
2. Mengunggah dokumen milik orang yang tidak Anda berwenang kelola. Anda hanya boleh menyimpan dokumen anggota keluarga Anda atau orang yang secara hukum menjadi tanggung jawab Anda.
3. Mengunggah perangkat lunak berbahaya (malware), atau menggunakan layanan untuk menyerang sistem atau pengguna lain.
4. Melakukan scraping, crawling, atau akses otomatis di luar penggunaan normal antarmuka, atau membebani layanan secara berlebihan.
5. Mencoba membobol, melewati, atau menguji keamanan layanan, atau mengakses data keluarga lain tanpa izin. Pelaporan kerentanan secara bertanggung jawab dipersilakan melalui saluran di bagian 12.
6. Menggunakan layanan untuk mengirim pesan yang tidak diminta.

Operator dapat menangguhkan atau menghentikan akun yang melanggar aturan ini.

## 6. Penyimpanan dan batasan

1. Setiap file maksimal **10 MB**.
2. Setiap keluarga memiliki kuota penyimpanan. Bawaannya **1 GB** per keluarga. Operator dapat mengubah batas ini `[KONFIRMASI: kuota yang dipakai instance ini]`.
3. File yang melebihi batas akan ditolak atau dihapus.

## 7. Ketersediaan layanan

1. Layanan disediakan **gratis**, **"sebagaimana adanya"** dan **"sebagaimana tersedia"**. **Tidak ada jaminan tingkat layanan (SLA)** dan tidak ada jaminan waktu aktif, kinerja, atau bahwa pengingat akan terkirim tepat waktu.
2. Pengingat dikirim sebagai upaya terbaik (*best effort*). **Jangan mengandalkan FamDocs sebagai satu-satunya pengingat** untuk tenggat penting.
3. Operator dapat mengubah, menangguhkan, atau menghentikan layanan. Untuk penghentian, Operator memberi pemberitahuan minimal `[HARI]` hari, dan memberi tahu cara mengekspor data Anda selama masa itu.

## 8. Cadangan dan ekspor

1. **Anda bertanggung jawab atas cadangan Anda sendiri.** Gunakan fitur ekspor di aplikasi untuk menyimpan salinan data Anda (metadata dan file terenkripsi, atau ekspor terdekripsi di browser Anda).
2. Operator tidak menjamin bahwa cadangan yang disimpan Operator akan selalu tersedia dalam semua keadaan.
3. Jagalah recovery key Anda (bagian 3). Tanpanya, cadangan file terenkripsi mungkin tidak dapat digunakan.

## 9. Penghentian dan penghapusan akun

1. Anda dapat berhenti menggunakan layanan kapan saja dan menghapus akun di **Pengaturan > Privasi** bila tersedia, atau dengan menghubungi `[EMAIL KONTAK]`.
2. Penghapusan akun menghapus data akun pribadi dan file terenkripsi Anda, mengikuti aturan masa simpan dalam Kebijakan Privasi. Bila Anda satu-satunya pemilik keluarga, keluarga tersebut ikut dihapus.
3. Operator dapat menangguhkan atau menghentikan akses Anda bila Anda melanggar syarat ini, dengan pemberitahuan bila memungkinkan secara wajar.

## 10. Penafian dan batasan tanggung jawab

1. Layanan disediakan tanpa jaminan apa pun, sejauh diizinkan hukum.
2. Sejauh diizinkan hukum Indonesia, Operator tidak bertanggung jawab atas kerugian tidak langsung, insidental, atau konsekuensial, kehilangan data (termasuk kehilangan akibat hilangnya passphrase atau recovery key), tenggat atau denda yang terlewat, atau kerugian akibat penyedia pihak ketiga.
3. Bila tanggung jawab tidak dapat dikecualikan menurut hukum Indonesia, total tanggung jawab Operator dibatasi sebesar `[BATAS GANTI RUGI, mis. jumlah yang dibayarkan pengguna, atau Rp 0 untuk layanan gratis — KONFIRMASI DENGAN PENGACARA]`.
4. Tidak ada bagian dari syarat ini yang membatasi hak Anda yang tidak dapat dikecualikan berdasarkan UU PDP atau hukum lain yang berlaku.

## 11. Pemberitahuan perangkat lunak open-source

1. FamDocs adalah perangkat lunak gratis dan open-source yang dilisensikan di bawah **GNU Affero General Public License v3.0 (AGPL-3.0)**. Anda boleh memperoleh, menggunakan, menyalin, mengubah, dan membagikan perangkat lunak tersebut sesuai lisensi itu.
2. Lisensi AGPL-3.0 mengatur **perangkat lunak**. Syarat ini mengatur **layanan** yang dijalankan Operator. Bila Anda menjalankan versi perangkat lunak yang telah dimodifikasi untuk orang lain, Anda wajib menyediakan kode sumber hasil modifikasi kepada pengguna tersebut di bawah AGPL-3.0.
3. Kode sumber instance ini (termasuk modifikasi oleh Operator, bila ada): `[URL KODE SUMBER]`. Ini merupakan penawaran yang disyaratkan oleh bagian 13 AGPL-3.0 bagi pengguna yang berinteraksi dengan perangkat lunak melalui jaringan.
4. Bila AGPL-3.0 dan syarat ini bertentangan mengenai penggunaan perangkat lunak, AGPL-3.0 yang berlaku.

## 12. Laporan keamanan

Bila Anda menemukan kerentanan keamanan pada perangkat lunak FamDocs, laporkan secara privat melalui pelaporan kerentanan privat GitHub (*Security > Report a vulnerability*) di repositori proyek. Untuk masalah pada instance ini, hubungi `[EMAIL KONTAK]`. Jangan mengungkap kerentanan ke publik sebelum diperbaiki.

## 13. Hukum yang berlaku dan penyelesaian sengketa

1. Syarat ini diatur oleh hukum **Republik Indonesia**.
2. Bila terjadi sengketa, para pihak akan terlebih dahulu berusaha menyelesaikannya secara kekeluargaan melalui **musyawarah** selama minimal 30 hari.
3. Bila tidak tercapai kesepakatan, sengketa diajukan ke pengadilan yang berwenang di `[KOTA/YURISDIKSI]`.
4. Syarat ini disepakati dalam Bahasa Indonesia. Versi Bahasa Indonesia yang berlaku.

## 14. Perubahan syarat

Operator dapat memperbarui syarat ini. Untuk perubahan material, versi dinaikkan, tanggal berlaku diperbarui, dan Anda diminta menyetujui ulang saat masuk berikutnya. Bila Anda tidak menyetujui, sebaiknya berhenti menggunakan layanan dan Anda dapat meminta ekspor data Anda.

## 15. Kontak

Pertanyaan tentang syarat ini: `[EMAIL KONTAK]`.

---

*Versi syarat `[VERSI]`, berlaku sejak `[TANGGAL BERLAKU]`. Terakhir ditinjau pengacara pada `[TANGGAL]`.*
