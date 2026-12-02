# Kebijakan Privasi — Instance FamDocs

> **English**: [PRIVACY.md](PRIVACY.md) (terjemahan; versi Bahasa Indonesia ini yang berlaku)

> Versi Bahasa Indonesia ini adalah teks utama dan yang berlaku.

Berlaku sejak 30 November 2026 untuk [famdocs.ilramdhan.dev](https://famdocs.ilramdhan.dev). Versi `2026-11-30`.

## Ringkasan

FamDocs (famdocs.ilramdhan.dev) adalah brankas dokumen keluarga yang dioperasikan oleh Ilham Ramadhan. FamDocs mengumpulkan **email dan nama akun**, data keamanan untuk masuk, dan dokumen yang Anda unggah. Dokumen beserta detailnya **dienkripsi di browser Anda** sebelum diunggah, sehingga kami tidak dapat membacanya. Bila Anda memakai **Masuk dengan Google**, kami hanya menerima ID akun Google, email, nama, dan foto profil Anda (lihat bagian 3.4). Data hanya dipakai untuk menjalankan layanan dan mengirim pengingat yang Anda minta. Kami **tidak menjual** data, tidak menampilkan iklan, dan tidak memakai pelacak. Anda dapat mengekspor atau menghapus data kapan saja. Kontak: [me@ilramdhan.dev](mailto:me@ilramdhan.dev).

---

## 1. Siapa pengendali data

Pengendali data untuk instance ini adalah:

- **Nama:** Ilham Ramadhan (perseorangan)
- **Email kontak:** [me@ilramdhan.dev](mailto:me@ilramdhan.dev)
- **Alamat:** Klaten, Jawa Tengah, Indonesia
- **Instance:** [famdocs.ilramdhan.dev](https://famdocs.ilramdhan.dev)

Pengendali menentukan mengapa dan bagaimana data pribadi diproses di instance ini. Instance ini dioperasikan oleh Ilham Ramadhan sebagai pengendali data. Akses ke instance ini hanya melalui undangan (pendaftaran tertutup). Pihak lain yang menjalankan FamDocs sendiri (self-hosting) adalah pengendali untuk instance mereka masing-masing, bukan untuk instance ini.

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

Profil anggota keluarga (person) dapat berisi nama, hubungan, jenis kelamin, tanggal dan tempat lahir, tanggal wafat, catatan, relasi keluarga (orang tua, pasangan), dan thumbnail foto kecil. Semuanya dienkripsi bersama di browser Anda sebagai satu ciphertext. Server hanya dapat melihat ukuran ciphertext, yang mungkin menunjukkan ada tidaknya foto.

Pengendali dan server hanya menyimpan ciphertext untuk data ini. Mereka tidak dapat mendekripsinya tanpa passphrase atau recovery key Anda.

### 3.2 Data yang disimpan dalam bentuk plaintext (dibutuhkan untuk fitur)

| Data | Alasan dibutuhkan |
|---|---|
| Email dan nama akun | Masuk, pengelolaan akun, notifikasi |
| Kata sandi (dalam bentuk hash, bukan teks asli) | Masuk; hashing dilakukan oleh pustaka autentikasi |
| Kredensial publik verifikasi dua langkah (TOTP) dan passkey | Verifikasi kedua saat masuk |
| Sesi (termasuk alamat IP dan user agent browser, disimpan sampai sesi berakhir, maksimal 7 hari) | Menjaga Anda tetap masuk dengan aman |
| Tautan akun Google dan token OAuth (token disimpan terenkripsi di server), hanya bila Anda memilih masuk dengan Google | Masuk dengan Google |
| Kategori dokumen (mis. "SIM"), tanggal terbit dan kedaluwarsa | Daftar, filter, dan pengingat kedaluwarsa |
| Pengaturan pengingat dan catatan pengingat yang sudah dikirim | Menentukan kapan pengingat dikirim dan mencegah pengiriman ganda |
| **Hanya bila dinyalakan untuk seseorang:** tanggal dan bulan (`MM-DD`, tanpa tahun) ulang tahun atau tanggal wafat orang tersebut, jenisnya (ulang tahun atau peringatan wafat) dan ID internal person; tidak pernah namanya | Pengingat email ulang tahun dan peringatan wafat (mati secara default) |
| Ukuran file, tipe file (MIME), cap waktu | Kuota penyimpanan, validasi, pengurutan |
| Nama keluarga (**tidak terenkripsi**; hindari nama lengkap atau detail sensitif), keanggotaan, dan peran dalam keluarga | Kontrol akses, tampilan, email undangan |
| Undangan (email dan token undangan dalam bentuk hash) | Mengundang anggota keluarga |
| Catatan audit (aksi, waktu, target; tanpa alamat IP) | Keamanan dan akuntabilitas |
| Catatan pembatasan laju (rate limit, berdasarkan alamat IP, berumur pendek) | Perlindungan terhadap percobaan tebak sandi |
| Versi dan waktu persetujuan | Bukti persetujuan berdasarkan UU PDP |

Kami tidak menyimpan nama dokumen, nomor dokumen, atau isi file dalam bentuk plaintext.

### 3.3 Cookie

FamDocs hanya menggunakan **cookie sesi dan keamanan yang esensial** (untuk masuk, menjaga sesi, dan melindungi dari permintaan palsu). Instance ini tidak menggunakan cookie atau pelacak analitik maupun iklan. Bila ini berubah, kebijakan ini diperbarui dan persetujuan Anda diminta.

### 3.4 Data pengguna Google (Masuk dengan Google)

Bila Anda memilih **Masuk dengan Google**, FamDocs hanya meminta cakupan dasar `openid`, `email`, dan `profile` dari Google. FamDocs tidak meminta akses ke Gmail, Google Drive, Kontak, Kalender, atau layanan Google lainnya.

| Data Google yang diterima | Cara FamDocs menggunakannya | Tempat disimpan |
|---|---|---|
| ID akun Google (`sub`) | Menautkan masuk dengan Google ke akun FamDocs Anda | Basis data, sampai akun dihapus |
| Alamat email dan status verifikasinya | Mengidentifikasi akun; dicocokkan dengan undangan; dipakai untuk undangan, reset kata sandi, dan pengingat kedaluwarsa | Basis data, sebagai email akun |
| Nama | Ditampilkan di aplikasi dan kepada anggota keluarga Anda | Basis data, sebagai nama akun |
| URL foto profil | Disimpan bersama profil; tidak dibagikan ke pihak di luar keluarga Anda | Basis data |
| Token akses, refresh, dan ID OAuth | Hanya untuk menyelesaikan proses masuk; FamDocs tidak memanggil API Google lain dengan token ini | Basis data, **terenkripsi** |

**Cara kami menggunakan, membagikan, dan melindungi data pengguna Google:**

- Data pengguna Google **hanya** dipakai untuk memasukkan Anda dan menjalankan akun Anda di aplikasi ini. Data tidak dipakai untuk iklan, profiling, dijual, atau melatih model AI/machine learning.
- Data tidak dibagikan ke pihak ketiga, kecuali sub-prosesor di bagian 5 yang meng-host aplikasi dan basis data, semata untuk menyediakan layanan, atau bila diwajibkan hukum.
- Tidak ada orang yang membaca data pengguna Google Anda, kecuali atas permintaan bantuan dari Anda, untuk investigasi keamanan, atau bila diwajibkan hukum.
- Data dilindungi TLS saat transit, enkripsi saat disimpan oleh penyedia basis data, dan enkripsi tambahan untuk token OAuth.
- **Masa simpan dan penghapusan:** data disimpan selama akun Anda ada. Menghapus akun (**Pengaturan > Privasi**) langsung menghapusnya dari basis data. Anda juga dapat mencabut akses FamDocs kapan saja di [myaccount.google.com/permissions](https://myaccount.google.com/permissions).

Penggunaan dan transfer informasi yang diterima FamDocs dari Google API mematuhi [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), termasuk persyaratan Limited Use.

## 4. Tujuan dan dasar pemrosesan

| Tujuan | Data | Dasar pemrosesan (UU PDP Pasal 20) |
|---|---|---|
| Menyediakan brankas, penyimpanan, dan fitur berbagi | Bagian 3.1 dan 3.2 | Pelaksanaan layanan yang Anda minta (perjanjian) dan persetujuan Anda |
| Mengirim pengingat kedaluwarsa | Kategori, tanggal kedaluwarsa, alamat email | Persetujuan Anda (melalui pengaturan pengingat) dan pelaksanaan perjanjian |
| Mengirim pengingat ulang tahun / peringatan wafat (opt-in per orang) | Tanggal dan bulan, jenis, ID person, alamat email | Persetujuan Anda (menyalakannya per orang) dan pelaksanaan perjanjian |
| Masuk dan verifikasi dua langkah | Akun, kredensial, sesi | Pelaksanaan perjanjian |
| Keamanan, pencegahan penyalahgunaan, jejak audit | Catatan audit, alamat IP sesi, catatan rate limit | Kepentingan sah pengendali untuk mengamankan layanan |
| Menyimpan bukti persetujuan | Versi dan waktu persetujuan | Kewajiban hukum / kepentingan sah |

**Email pengingat** hanya berisi kategori dokumen dan tanggal (misalnya: "- 1 dokumen SIM, kedaluwarsa 12 Des 2026"). Email tidak pernah berisi nama, nomor dokumen, atau detail lainnya, hanya tautan ke aplikasi. Pengingat dikirim ke pemilik, admin, dan editor keluarga, serta ke pengguna yang tertaut pada person pemilik dokumen, selama alamat email mereka terverifikasi dan pengingat email aktif.

**Pengingat ulang tahun dan peringatan wafat** mati secara default. Daftar tanggal mendatang di aplikasi dihitung di browser Anda dari profil terenkripsi, dan server tidak mengetahui apa pun darinya. Hanya bila seseorang yang berwenang mengelola orang menyalakan pengingat email untuk seseorang, browser mengirim tanggal dan bulan tanggal tersebut (misalnya `12-05`, tanpa tahun, tanpa nama) ke server. Email kemudian hanya berbunyi "Ulang tahun anggota keluarga: dalam 7 hari (5 Des)" atau "hari ini", dengan tautan ke aplikasi. Mematikannya, menghapus orang tersebut, atau menghapus keluarga langsung menghapus tanggal dan bulan yang tersimpan.

## 5. Sub-prosesor

Pengendali menggunakan penyedia layanan berikut sebagai sub-prosesor.

| Penyedia | Peran | Lokasi | Dasar dan pengamanan |
|---|---|---|---|
| Vercel | Hosting aplikasi dan fungsi serverless | Amerika Serikat | Perjanjian Pemrosesan Data (DPA) / ketentuan kontraktual standar penyedia; isi file dan sebagian besar detail dokumen dienkripsi end-to-end sebelum meninggalkan browser |
| Neon | Basis data Postgres | Singapura (AWS ap-southeast-1) | DPA / ketentuan kontraktual standar penyedia; isi file dan sebagian besar detail dokumen dienkripsi end-to-end sebelum meninggalkan browser |
| Cloudflare | Penyimpanan objek R2 untuk file terenkripsi, perlindungan bot Turnstile, dan DNS | Jaringan global (lokasi bucket R2 dipilih otomatis oleh Cloudflare) | DPA / ketentuan kontraktual standar penyedia; file disimpan hanya sebagai ciphertext end-to-end |
| Resend | Email transaksional (undangan, verifikasi, reset sandi, pengingat) | Amerika Serikat | DPA / ketentuan kontraktual standar penyedia; email pengingat hanya berisi kategori dan tanggal |
| Google | Masuk dengan Google (aktif di instance ini; hanya bila Anda memilihnya) | Amerika Serikat / global | Ketentuan dan DPA penyedia; hanya dipakai bila Anda memilih masuk dengan Google |

## 6. Transfer lintas negara

Sebagian sub-prosesor memproses data di luar Indonesia (Amerika Serikat, Singapura, dan jaringan global Cloudflare). Berdasarkan UU PDP Pasal 56, transfer data ke luar wilayah Indonesia harus memastikan tingkat pelindungan yang memadai. Pengendali telah menilai pelindungan yang diberikan penyedia tersebut (perjanjian pemrosesan data, enkripsi saat transit, dan enkripsi end-to-end atas isi file dan sebagian besar detail dokumen). Dengan memberikan persetujuan saat mendaftar, Anda juga menyetujui transfer data plaintext yang tercantum pada bagian 3.2 ke negara-negara tersebut. Data terenkripsi yang disimpan di luar negeri tidak dapat dibaca oleh penyedia, tetapi **data plaintext pada bagian 3.2 dapat dibaca oleh infrastruktur penyedia tersebut**.

## 7. Masa simpan

| Data | Disimpan selama |
|---|---|
| Catatan audit | 365 hari, lalu dihapus. Setelah akun dihapus, hanya ID pengguna Anda yang disimpan sampai saat itu |
| Undangan | Dihapus 30 hari setelah kedaluwarsa atau diterima |
| Person yang dihapus | Dihapus permanen 30 hari setelah dihapus, bila tidak ada dokumen yang masih merujuk padanya |
| Dokumen yang dihapus | Dihapus segera dari basis data; file terenkripsinya dihapus dari penyimpanan segera setelahnya (bila penghapusan gagal, ciphertext yatim dapat tersisa tanpa dapat dibaca) |
| Sesi dan token verifikasi yang kedaluwarsa | Dihapus setelah kedaluwarsa |
| Unggahan tertunda yang ditinggalkan | Dihapus setelah 1 hari |
| Tanggal dan bulan pengingat ulang tahun / peringatan wafat | Sampai dimatikan, orangnya dihapus, atau keluarganya dihapus; catatan email peringatan yang sudah dikirim dihapus 30 hari setelah tanggalnya |
| Data akun dan file terenkripsi | Sampai Anda menghapus akun (atau pengendali menutup instance) |
| Cadangan | Tidak ada cadangan terpisah selain jendela pemulihan point-in-time dari penyedia basis data (Neon), paling lama 7 hari; setelah itu data yang dihapus hilang |

## 8. Hak Anda sebagai subjek data

Berdasarkan UU PDP Pasal 5 sampai 13, Anda berhak untuk:

1. **Mengakses dan mengekspor** data Anda. **Pengaturan > Privasi** mengunduh satu file JSON (perlu masuk baru-baru ini). Isinya profil, keanggotaan, metadata plaintext (misalnya kategori dokumen, tanggal, ukuran file, dan log audit Anda sendiri), serta field terenkripsi dalam bentuk ciphertext base64. File dokumen tidak ada di dalam JSON. File tetap terenkripsi di penyimpanan, dan Anda mengunduh serta mendekripsinya di aplikasi. Ekspor tidak pernah memuat kata sandi, rahasia verifikasi dua langkah, kode cadangan, sesi, passkey, atau token OAuth.
2. **Memperbaiki** data yang tidak akurat (misalnya mengedit dokumen atau nama akun).
3. **Menghapus** akun dan data Anda. **Pengaturan > Privasi** menghapusnya (perlu masuk baru-baru ini dan mengetik alamat email Anda).
4. **Menarik persetujuan** kapan saja, tanpa memengaruhi pemrosesan yang telah dilakukan sebelumnya.
5. **Menolak** pemrosesan tertentu, termasuk penggunaan pengingat yang tidak Anda inginkan.
6. **Mengajukan pengaduan** kepada lembaga yang berwenang (bagian 11).

**Cara menggunakan hak Anda:**
- Di aplikasi: buka **Pengaturan > Privasi** untuk mengekspor data dan menghapus akun, bila tersedia.
- Melalui email: kirim permintaan Anda ke [me@ilramdhan.dev](mailto:me@ilramdhan.dev), dari alamat email yang terdaftar pada akun.

**Waktu respons:** paling lambat 3 x 24 jam untuk menanggapi atau menindaklanjuti permintaan Anda sepanjang UU PDP mewajibkannya. Bila diperlukan waktu lebih lama, kami memberi tahu Anda.

Penghapusan akun menghapus permanen data pengguna Anda, sesi, kunci, keanggotaan, grant, dan preferensi. Keluarga yang hanya Anda anggotanya akan dihapus seluruhnya, termasuk dokumen dan file terenkripsinya. Penghapusan ditolak selama Anda adalah pemilik aktif terakhir dari keluarga yang masih memiliki anggota lain; serahkan kepemilikan atau keluarkan anggota lebih dulu. Owner instance tidak dapat menghapus akun selama masih ada pengguna lain. Undangan yang dikirim ke email Anda dihapus. Catatan audit hanya menyimpan ID pengguna Anda sampai masa simpannya habis. Data tersisa dapat bertahan sementara di jendela pemulihan penyedia basis data (bagian 7).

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

Bila Anda yakin data Anda diproses secara melawan hukum, Anda dapat mengajukan pengaduan kepada lembaga pelindungan data pribadi yang berwenang berdasarkan UU PDP atau, selama lembaga tersebut belum beroperasi, kepada Kementerian Komunikasi dan Digital. Kami berharap Anda menghubungi pengendali di [me@ilramdhan.dev](mailto:me@ilramdhan.dev) terlebih dahulu.

## 12. Perubahan kebijakan

Pengendali dapat memperbarui kebijakan ini. Bila perubahan bersifat material, versi kebijakan dinaikkan, tanggal berlaku diperbarui, dan setiap pengguna wajib menyetujui versi baru sebelum memakai aplikasi. Versi sebelumnya dapat diminta melalui [me@ilramdhan.dev](mailto:me@ilramdhan.dev).

## 13. Kontak

Pertanyaan privasi: [me@ilramdhan.dev](mailto:me@ilramdhan.dev). Pengendali: Ilham Ramadhan.

---

*Versi kebijakan 2026-11-30, berlaku sejak 30 November 2026.*
