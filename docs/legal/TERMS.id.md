# Syarat & Ketentuan — Instance FamDocs

> 🌐 **English**: [TERMS.md](TERMS.md) (terjemahan; versi Bahasa Indonesia ini yang berlaku)

> Versi Bahasa Indonesia ini adalah teks utama dan yang berlaku.

| Field | Nilai |
|---|---|
| Versi syarat | `2026-11-30` |
| Tanggal berlaku | 30 November 2026 |
| Domain instance | [famdocs.ilramdhan.dev](https://famdocs.ilramdhan.dev) |

---

## 1. Para pihak dan ruang lingkup

1. Syarat ini adalah perjanjian antara **Anda** (pengguna) dan operator instance, yaitu Ilham Ramadhan (perseorangan, Klaten, Jawa Tengah, Indonesia), kontak [me@ilramdhan.dev](mailto:me@ilramdhan.dev), instance [famdocs.ilramdhan.dev](https://famdocs.ilramdhan.dev) (selanjutnya "Operator"), yang juga merupakan Pengendali Data Pribadi.
2. Syarat ini mengatur penggunaan **layanan** yang dijalankan Operator pada instance. Syarat ini tidak mengatur **perangkat lunak** FamDocs, yang dilisensikan terpisah di bawah GNU AGPL-3.0 (bagian 11).
3. Hal privasi dijelaskan dalam Kebijakan Privasi ([famdocs.ilramdhan.dev/privacy](https://famdocs.ilramdhan.dev/privacy)), yang merupakan bagian dari syarat ini.

## 2. Kelayakan dan akses

1. Instance ini bersifat **hanya undangan** (pendaftaran tertutup). Akun pertama menjadi pemilik instance. Untuk membuat akun, Anda harus diundang oleh pemilik atau admin keluarga.
2. Anda harus berusia minimal **18 tahun** untuk memiliki akun dan mengelola keluarga. Orang di bawah 18 tahun (termasuk anak yang belum memiliki akun sendiri) hanya boleh dicatat dalam brankas keluarga oleh **wali** (pemilik atau admin) yang menyatakan memiliki kewenangan untuk itu (lihat bagian 4).
3. Anda wajib memberikan informasi yang benar.

## 3. Keamanan akun

1. Anda bertanggung jawab menjaga kata sandi, kode verifikasi dua langkah, passkey, dan sesi Anda tetap aman.
2. **Passphrase brankas dan recovery key Anda adalah tanggung jawab Anda.** Keduanya melindungi data terenkripsi Anda. Operator dan perangkat lunak **tidak dapat memulihkannya**. **Bila Anda kehilangan passphrase brankas dan recovery key sekaligus, data terenkripsi Anda hilang secara permanen.**
3. Simpan recovery key di tempat yang aman (misalnya salinan cetak yang disimpan offline). Jangan bagikan passphrase atau recovery key kepada siapa pun, termasuk Operator.
4. Segera beri tahu Operator di [me@ilramdhan.dev](mailto:me@ilramdhan.dev) bila Anda yakin akun Anda disusupi.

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
2. Setiap keluarga memiliki kuota penyimpanan. Instance ini memakai kuota bawaan **1 GB** per keluarga. Operator dapat mengubah batas ini.
3. File yang melebihi batas akan ditolak.

## 7. Ketersediaan layanan

1. Layanan disediakan **gratis**, **"sebagaimana adanya"** dan **"sebagaimana tersedia"**. **Tidak ada jaminan tingkat layanan (SLA)** dan tidak ada jaminan waktu aktif, kinerja, atau bahwa pengingat akan terkirim tepat waktu.
2. Pengingat dikirim sebagai upaya terbaik (*best effort*). **Jangan mengandalkan FamDocs sebagai satu-satunya pengingat** untuk tenggat penting.
3. Operator dapat mengubah, menangguhkan, atau menghentikan layanan. Untuk penghentian, Operator memberi pemberitahuan minimal **30 hari** melalui email, dan memberi tahu cara mengekspor data Anda (Pengaturan > Privasi) selama masa itu.

## 8. Cadangan dan ekspor

1. **Anda bertanggung jawab atas cadangan Anda sendiri.** Gunakan fitur ekspor di aplikasi untuk menyimpan salinan data Anda (berkas JSON berisi metadata dan field terenkripsi, serta file dokumen yang Anda unduh dan dekripsi di aplikasi).
2. Operator tidak menyediakan cadangan terpisah bagi Anda selain jendela pemulihan point-in-time penyedia basis data (paling lama 7 hari, lihat Kebijakan Privasi). Jangan mengandalkannya.
3. Jagalah recovery key Anda (bagian 3). Tanpanya, cadangan file terenkripsi mungkin tidak dapat digunakan.

## 9. Penghentian dan penghapusan akun

1. Anda dapat berhenti menggunakan layanan kapan saja dan menghapus akun di **Pengaturan > Privasi**, atau dengan menghubungi [me@ilramdhan.dev](mailto:me@ilramdhan.dev).
2. Penghapusan akun menghapus data akun pribadi dan file terenkripsi Anda, mengikuti aturan masa simpan dalam Kebijakan Privasi. Bila Anda satu-satunya pemilik keluarga, keluarga tersebut ikut dihapus.
3. Operator dapat menangguhkan atau menghentikan akses Anda bila Anda melanggar syarat ini, dengan pemberitahuan bila memungkinkan secara wajar.

## 10. Penafian dan batasan tanggung jawab

1. Layanan disediakan tanpa jaminan apa pun, sejauh diizinkan hukum.
2. Sejauh diizinkan hukum Indonesia dan tanpa mengecualikan tanggung jawab atas kesengajaan atau kelalaian berat Operator, Operator tidak bertanggung jawab atas kerugian tidak langsung, insidental, atau konsekuensial, kehilangan data (termasuk kehilangan akibat hilangnya passphrase atau recovery key), tenggat atau denda yang terlewat, atau kerugian akibat penyedia pihak ketiga.
3. Sejauh diizinkan hukum Indonesia, karena layanan ini gratis, total tanggung jawab Operator dibatasi sebesar jumlah yang Anda bayarkan dalam 12 bulan terakhir, yaitu Rp 0. Batasan ini tidak berlaku atas kesengajaan, kelalaian berat, atau hal yang menurut hukum tidak dapat dikecualikan.
4. Tidak ada bagian dari syarat ini yang membatasi hak Anda yang tidak dapat dikecualikan berdasarkan UU PDP atau hukum lain yang berlaku.

## 11. Pemberitahuan perangkat lunak open-source

1. FamDocs adalah perangkat lunak gratis dan open-source yang dilisensikan di bawah **GNU Affero General Public License v3.0 (AGPL-3.0)**. Anda boleh memperoleh, menggunakan, menyalin, mengubah, dan membagikan perangkat lunak tersebut sesuai lisensi itu.
2. Lisensi AGPL-3.0 mengatur **perangkat lunak**. Syarat ini mengatur **layanan** yang dijalankan Operator. Bila Anda menjalankan versi perangkat lunak yang telah dimodifikasi untuk orang lain, Anda wajib menyediakan kode sumber hasil modifikasi kepada pengguna tersebut di bawah AGPL-3.0.
3. Kode sumber instance ini (termasuk modifikasi oleh Operator, bila ada): [github.com/ilramdhan/fam-docs](https://github.com/ilramdhan/fam-docs). Ini merupakan penawaran yang disyaratkan oleh bagian 13 AGPL-3.0 bagi pengguna yang berinteraksi dengan perangkat lunak melalui jaringan.
4. Bila AGPL-3.0 dan syarat ini bertentangan mengenai penggunaan perangkat lunak, AGPL-3.0 yang berlaku.

## 12. Laporan keamanan

Bila Anda menemukan kerentanan keamanan pada perangkat lunak FamDocs, laporkan secara privat melalui pelaporan kerentanan privat GitHub (*Security > Report a vulnerability*) di repositori proyek ([github.com/ilramdhan/fam-docs](https://github.com/ilramdhan/fam-docs)). Untuk masalah pada instance ini, hubungi [me@ilramdhan.dev](mailto:me@ilramdhan.dev). Jangan mengungkap kerentanan ke publik sebelum diperbaiki.

## 13. Hukum yang berlaku dan penyelesaian sengketa

1. Syarat ini diatur oleh hukum **Republik Indonesia**.
2. Bila terjadi sengketa, para pihak akan terlebih dahulu berusaha menyelesaikannya secara kekeluargaan melalui **musyawarah** selama minimal 30 hari.
3. Bila tidak tercapai kesepakatan, sengketa diajukan ke **Pengadilan Negeri Klaten**.
4. Syarat ini disepakati dalam Bahasa Indonesia. Versi Bahasa Indonesia yang berlaku.

## 14. Perubahan syarat

Operator dapat memperbarui syarat ini. Untuk perubahan material, versi dinaikkan, tanggal berlaku diperbarui, dan Anda diminta menyetujui ulang saat masuk berikutnya. Bila Anda tidak menyetujui, sebaiknya berhenti menggunakan layanan dan Anda dapat meminta ekspor data Anda.

## 15. Kontak

Pertanyaan tentang syarat ini: [me@ilramdhan.dev](mailto:me@ilramdhan.dev).

---

*Versi syarat 2026-11-30, berlaku sejak 30 November 2026.*
