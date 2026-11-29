# Kebijakan Privasi — Instance FamDocs

> 🌐 **English**: [PRIVACY.md](PRIVACY.md) (terjemahan; versi Bahasa Indonesia ini yang berlaku)

> **Templat, bukan nasihat hukum.** Ini adalah templat untuk orang atau organisasi yang men-deploy instance FamDocs. Pihak tersebut adalah **Pengendali Data Pribadi** berdasarkan Undang-Undang No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP). Isi semua placeholder di `[KURUNG SIKU]`, konfirmasi setiap sub-prosesor, dan minta pengacara meninjau teks ini sebelum digunakan.
> Proyek FamDocs dan para penulisnya **bukan** pengendali data dan **tidak** menjalankan layanan hosting. Mereka tidak menerima, menyimpan, atau melihat data Anda.
> Versi Bahasa Indonesia ini adalah teks utama dan yang berlaku.

| Field | Nilai |
|---|---|
| Versi kebijakan | `[VERSI]` (mis. `1.0`) |
| Tanggal berlaku | `[TANGGAL BERLAKU]` |
| Domain instance | `[DOMAIN]` |

> **Versi:** aplikasi mencatat versi yang disetujui di `users.pdp_consent_version`. Setiap kali kebijakan ini berubah secara material, **naikkan string versinya** (`PDP_CONSENT_VERSION` di `src/lib/signup.ts`, ditampilkan sebagai "Versi: ..." di `/privacy` dan `/terms`) dan minta setiap pengguna menyetujui sebelum memakai aplikasi.

---

## 1. Siapa pengendali data

Pengendali data untuk instance ini adalah:

- **Nama:** `[NAMA PENGENDALI]`
- **Email kontak:** `[EMAIL KONTAK]`
- **Alamat:** `[ALAMAT]`
- **Instance:** `[DOMAIN]`

Pengendali menentukan mengapa dan bagaimana data pribadi diproses di instance ini. Penulis perangkat lunak FamDocs bukan pengendali maupun prosesor untuk instance ini.

## 2. Apa itu FamDocs

FamDocs adalah brankas dokumen keluarga tempat Anda menyimpan salinan dokumen pribadi (misalnya KTP, SIM, STNK, paspor, akta lahir/nikah, Kartu Keluarga, asuransi) dan menerima pengingat sebelum masa berlakunya habis. File dan sebagian besar detail dokumen Anda **terenkripsi end-to-end**: dienkripsi di browser Anda sebelum diunggah, dan server tidak dapat membacanya.

## 3. Data yang kami proses

### 3.1 Data yang **tidak dapat** dibaca pengendali (terenkripsi end-to-end)

| Data | Bentuk yang disimpan di server |
|---|---|
| Isi file yang diunggah (pindaian, foto) | Ciphertext di penyimpanan objek |
| Judul, nomor, penerbit, catatan, dan detail dokumen lainnya | Ciphertext |
| Nama dan detail anggota keluarga (person) | Ciphertext |
| Kunci enkripsi pribadi Anda | Dibungkus (terenkripsi) dengan passphrase brankas atau recovery key |

Pengendali dan server hanya menyimpan ciphertext untuk data ini. Mereka tidak dapat mendekripsinya tanpa passphrase atau recovery key Anda.

### 3.2 Data yang disimpan dalam bentuk plaintext (dibutuhkan untuk fitur)

| Data | Alasan dibutuhkan |
|---|---|
| Email dan nama akun | Masuk, pengelolaan akun, notifikasi |
| Kata sandi (dalam bentuk hash, bukan teks asli) | Masuk; hashing dilakukan oleh pustaka autentikasi |
| Kredensial publik verifikasi dua langkah (TOTP) dan passkey | Verifikasi kedua saat masuk |
| Sesi (termasuk alamat IP dan user agent browser, disimpan sampai sesi berakhir, maksimal 7 hari) | Menjaga Anda tetap masuk dengan aman |
| Kategori dokumen (mis. "SIM"), tanggal terbit dan kedaluwarsa | Daftar, filter, dan pengingat kedaluwarsa |
| Pengaturan pengingat | Menentukan kapan pengingat dikirim |
| Ukuran file, tipe file (MIME), cap waktu | Kuota penyimpanan, validasi, pengurutan |
| Nama keluarga (**tidak terenkripsi**; hindari nama lengkap atau detail sensitif), keanggotaan, dan peran dalam keluarga | Kontrol akses, tampilan, email undangan |
| Undangan (email dan token undangan dalam bentuk hash) | Mengundang anggota keluarga |
| Catatan audit (aksi, waktu, target; tanpa alamat IP) | Keamanan dan akuntabilitas |
| Catatan pembatasan laju (rate limit, berdasarkan alamat IP, berumur pendek) | Perlindungan terhadap percobaan tebak sandi |
| Versi dan waktu persetujuan | Bukti persetujuan berdasarkan UU PDP |

Kami tidak menyimpan nama dokumen, nomor dokumen, atau isi file dalam bentuk plaintext.

### 3.3 Cookie

FamDocs hanya menggunakan **cookie sesi dan keamanan yang esensial** (untuk masuk, menjaga sesi, dan melindungi dari permintaan palsu). FamDocs tidak menggunakan cookie analitik, iklan, atau pelacakan. `[KONFIRMASI: jika pengendali menambah analitik, iklan, atau pelacak, bagian ini wajib diperbarui dan persetujuan diminta]`

## 4. Tujuan dan dasar pemrosesan

| Tujuan | Data | Dasar pemrosesan (UU PDP Pasal 20) |
|---|---|---|
| Menyediakan brankas, penyimpanan, dan fitur berbagi | Bagian 3.1 dan 3.2 | Pelaksanaan layanan yang Anda minta (perjanjian) dan persetujuan Anda |
| Mengirim pengingat kedaluwarsa | Kategori, tanggal kedaluwarsa, alamat email | Persetujuan Anda (melalui pengaturan pengingat) dan pelaksanaan perjanjian |
| Masuk dan verifikasi dua langkah | Akun, kredensial, sesi | Pelaksanaan perjanjian |
| Keamanan, pencegahan penyalahgunaan, jejak audit | Catatan audit, alamat IP sesi, catatan rate limit | Kepentingan sah pengendali untuk mengamankan layanan |
| Menyimpan bukti persetujuan | Versi dan waktu persetujuan | Kewajiban hukum / kepentingan sah |

**Email pengingat** hanya berisi kategori dokumen dan tanggal (misalnya: "1 dokumen SIM kedaluwarsa 12 Des 2026"). Email tidak pernah berisi nama, nomor dokumen, atau detail lainnya.

## 5. Sub-prosesor

Pengendali menggunakan penyedia layanan berikut. Setiap entri wajib dikonfirmasi oleh pengendali untuk instance-nya.

| Penyedia | Peran | Lokasi | Status |
|---|---|---|---|
| Vercel | Hosting aplikasi | Amerika Serikat `[KONFIRMASI]` | `[KONFIRMASI]` |
| Neon | Basis data Postgres | Wilayah yang dipilih pengendali: `[WILAYAH NEON]` | `[KONFIRMASI]` |
| Cloudflare | Penyimpanan objek (R2) untuk file terenkripsi; Turnstile perlindungan bot | `[KONFIRMASI]` | `[KONFIRMASI]` |
| Resend | Pengiriman email (undangan, reset sandi, pengingat) | `[KONFIRMASI]` | `[KONFIRMASI]` |
| Google | Hanya bila masuk dengan Google diaktifkan oleh pengendali | `[KONFIRMASI]` | `[KONFIRMASI — hapus baris ini bila tidak dipakai]` |

## 6. Transfer lintas negara

Sebagian sub-prosesor mungkin memproses data di luar Indonesia (misalnya Vercel di Amerika Serikat). Berdasarkan UU PDP Pasal 56, transfer data ke luar wilayah Indonesia harus memastikan tingkat pelindungan yang memadai, atau memperoleh persetujuan Anda. `[KONFIRMASI: pengendali wajib menilai dan mendokumentasikan dasar transfer lintas negara ini]`. Karena isi file dienkripsi end-to-end, data terenkripsi yang disimpan di luar negeri tidak dapat dibaca oleh penyedia tersebut, tetapi data plaintext pada bagian 3.2 dapat dibaca.

## 7. Masa simpan

| Data | Disimpan selama |
|---|---|
| Catatan audit | 365 hari, lalu dihapus. Setelah akun dihapus, hanya ID pengguna Anda yang disimpan sampai saat itu |
| Undangan | Dihapus 30 hari setelah kedaluwarsa atau diterima |
| Item yang dihapus sementara (dokumen, person, keluarga) | Dihapus permanen 30 hari setelah dihapus |
| Sesi dan token verifikasi yang kedaluwarsa | Dihapus setelah kedaluwarsa |
| Unggahan tertunda yang ditinggalkan | Dihapus setelah 1 hari |
| Data akun dan file terenkripsi | Sampai Anda menghapus akun (atau pengendali menutup instance) |
| Cadangan yang disimpan pengendali | `[KONFIRMASI: masa simpan cadangan]` |

## 8. Hak Anda sebagai subjek data

Berdasarkan UU PDP Pasal 5 sampai 13, Anda berhak untuk:

1. **Mengakses dan mengekspor** data Anda. **Pengaturan > Privasi** mengunduh satu file JSON (perlu masuk baru-baru ini). Isinya profil, keanggotaan, metadata plaintext (misalnya kategori dokumen, tanggal, ukuran file, dan log audit Anda sendiri), serta field terenkripsi dalam bentuk ciphertext base64. File dokumen tidak ada di dalam JSON. File tetap terenkripsi di penyimpanan, dan Anda mengunduh serta mendekripsinya di aplikasi. Ekspor tidak pernah memuat kata sandi, rahasia verifikasi dua langkah, kode cadangan, sesi, passkey, atau token OAuth.
2. **Memperbaiki** data yang tidak akurat (misalnya mengedit dokumen).
3. **Menghapus** akun dan data Anda. **Pengaturan > Privasi** menghapusnya (perlu masuk baru-baru ini dan mengetik alamat email Anda).
4. **Menarik persetujuan** kapan saja, tanpa memengaruhi pemrosesan yang telah dilakukan sebelumnya.
5. **Menolak** pemrosesan tertentu, termasuk penggunaan pengingat yang tidak Anda inginkan.
6. **Mengajukan pengaduan** kepada lembaga yang berwenang (bagian 11).

**Cara menggunakan hak Anda:**
- Di aplikasi: buka **Pengaturan > Privasi** untuk mengekspor data dan menghapus akun, bila tersedia.
- Melalui email: kirim permintaan Anda ke `[EMAIL KONTAK]`, dari alamat email yang terdaftar pada akun.

**Waktu respons:** `[WAKTU RESPONS]` (kami menargetkan respons sesuai UU PDP; untuk permintaan yang memerlukan beberapa tahap, pengendali merespons paling lama 3 x 24 jam bila memungkinkan, dan memberi tahu Anda bila diperlukan waktu lebih lama).

Penghapusan akun menghapus permanen data pengguna Anda, sesi, kunci, keanggotaan, grant, dan preferensi. Keluarga yang hanya Anda anggotanya akan dihapus seluruhnya, termasuk dokumen dan file terenkripsinya. Penghapusan ditolak selama Anda adalah pemilik aktif terakhir dari keluarga yang masih memiliki anggota lain; serahkan kepemilikan atau keluarkan anggota lebih dulu. Owner instance tidak dapat menghapus akun selama masih ada pengguna lain. Undangan yang dikirim ke email Anda dihapus. Catatan audit hanya menyimpan ID pengguna Anda sampai masa simpannya habis. Sebagian data dapat ditahan untuk jangka waktu terbatas bila diwajibkan hukum (lihat bagian 7).

## 9. Data anak

Brankas keluarga dapat berisi informasi tentang anak yang tidak memiliki akun sendiri. Anak tersebut dikelola oleh wali (pemilik atau admin keluarga). Dengan menambahkan informasi anak, wali menyatakan memiliki kewenangan untuk itu, dan bertindak demi kepentingan terbaik anak. Anak yang memiliki akun sendiri mengikuti hak pada bagian 8.

## 10. Langkah keamanan

Pengendali dan perangkat lunak menerapkan langkah-langkah antara lain:

- Enkripsi end-to-end untuk isi file dan detail sensitif (bagian 3.1).
- Kata sandi dan token undangan disimpan dalam bentuk hash; alamat IP hanya disimpan pada sesi dan catatan rate limit, tidak pada catatan audit.
- Verifikasi dua langkah, passkey, perlindungan bot (Turnstile), dan pembatasan laju.
- Kontrol akses berbasis peran per keluarga, serta jejak audit untuk aksi penting.
- Header keamanan HTTP yang ketat dan kebijakan konten (CSP) yang membatasi.

Tidak ada sistem yang sepenuhnya aman. **Penting:** enkripsi dirancang agar pengendali pun tidak dapat memulihkan data Anda. **Bila Anda kehilangan passphrase brankas dan recovery key sekaligus, data terenkripsi Anda tidak dapat dipulihkan oleh siapa pun.**

## 11. Pengaduan

Bila Anda yakin data Anda diproses secara melawan hukum, Anda dapat mengajukan pengaduan kepada `[LEMBAGA YANG BERWENANG — lembaga PDP setelah dibentuk, atau instansi yang berwenang saat ini]`, dan sebaiknya menghubungi pengendali di `[EMAIL KONTAK]` terlebih dahulu.

## 12. Perubahan kebijakan

Pengendali dapat memperbarui kebijakan ini. Bila perubahan bersifat material, versi kebijakan dinaikkan, tanggal berlaku diperbarui, dan setiap pengguna wajib menyetujui versi baru sebelum memakai aplikasi. Versi sebelumnya dapat diminta melalui `[EMAIL KONTAK]`.

## 13. Kontak

Pertanyaan privasi: `[EMAIL KONTAK]`. Pengendali: `[NAMA PENGENDALI]`.

---

*Versi kebijakan `[VERSI]`, berlaku sejak `[TANGGAL BERLAKU]`. Terakhir ditinjau pengacara pada `[TANGGAL]`.*
