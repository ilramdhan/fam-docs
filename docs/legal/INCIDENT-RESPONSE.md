# Incident Response Guide for the Data Controller — FamDocs Instance

> 🌐 **Bahasa Indonesia**: [INCIDENT-RESPONSE.id.md](INCIDENT-RESPONSE.id.md) (versi utama / governing text)

> **Template, not legal advice.** This guide is for the person or organisation that deploys a FamDocs instance, who is the **data controller** (*Pengendali Data Pribadi*) under Indonesia's Law No. 27/2022 on Personal Data Protection (UU PDP). Fill the placeholders in `[BRACKETS]`, adapt it to your setup, and review your notification obligations with a lawyer.
> The FamDocs project and its authors are **not** the controller and do not run your instance. They cannot notify your users or the authority for you.
> The Indonesian version is the primary and governing text.

| Field | Value |
|---|---|
| Guide version | `[VERSI]` |
| Instance | `[DOMAIN]` |
| Controller contact | `[EMAIL KONTAK]` |
| Incident responder (on call) | `[NAMA PIC]` |

---

## 0. Key timeline: 3 x 24 hours

UU PDP Pasal 46 requires the controller to notify **both the affected data subjects and the authority in writing within 3 x 24 hours** after a failure to protect personal data (*kegagalan pelindungan data pribadi*) is known. **Start the clock as soon as an incident is confirmed**, and do not wait for a full investigation. Notify with what you know, then update.

## 1. Detect and contain (first hour)

1. **Confirm** the incident: unexpected access, leaked credentials, a suspicious deployment, or a report from a user or the security mailbox.
2. **Contain** by rotating the secrets that could be used. Do them in this order, then redeploy on Vercel after updating each value:

| Secret / credential | Where to rotate | Effect |
|---|---|---|
| `BETTER_AUTH_SECRET` | Vercel env | **Signs out every user** (sessions invalidated). Expected and safe. |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` (R2 API token) | Cloudflare R2 | Stops storage access with the old token. Update `R2_*` in Vercel. |
| `DATABASE_URL` password | Neon (reset role password) | Stops database access with the old password. Update `DATABASE_URL`. |
| `RESEND_API_KEY` | Resend dashboard | Stops email sending with the old key. |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile | Invalidates the old server secret. Update the site key too if needed. |
| `CRON_SECRET` | Vercel env (generate new random value) | Stops unauthorised calls to `/api/cron/daily`. |
| `GOOGLE_CLIENT_SECRET` (if used) | Google Cloud Console | Stops misuse of the old OAuth secret. |

3. **Redeploy** on Vercel after changing environment variables (Vercel does not apply new values to running deployments automatically).
4. **Review access**: check Vercel team members, Cloudflare and Neon accounts, and GitHub repository access. Remove anyone unexpected and enable two-factor authentication on each provider account.
5. **Freeze** risky changes: pause deployments that you did not expect until the cause is known.

## 2. Assess what was exposed

Use the split between encrypted and plaintext data (Privacy Policy section 3) to decide what was exposed.

| Scenario | What the attacker can see | Likely severity |
|---|---|---|
| **Database leak only** (Neon data, backups, dumps) | Ciphertext for files and document details, **plus plaintext metadata**: account emails, names of accounts, document categories, expiry dates, family and role structure, invitation emails, hashed passwords, IP hashes, audit events | High. Notify affected users. Encrypted content stays protected unless passphrases are also compromised. |
| **Object storage leak only** (R2 bucket) | Ciphertext of files only. Object keys are random UUID paths without file names. | Medium. Encrypted contents remain protected. |
| **Database and storage leak together** | Ciphertext and plaintext metadata, but still no keys for file contents unless a passphrase is compromised. | High. Treat as a personal-data breach and notify. |
| **Compromised deployment or frontend code** (malicious code in the app, dependency, build, or deployment pipeline) | **Everything the user types in the browser**, including vault passphrases, recovery keys, decrypted document content, and private keys in memory. Attacker can also change how the app behaves. | **Most serious.** Treat as a **full compromise**. Telling users to change their vault passphrase is **not enough**, because the attacker may have captured the old passphrase or recovery key, or may still be running. |

**Important:** if the deployment or frontend was compromised, advise every user to treat their recovery key and vault passphrase as exposed, and to re-check their documents and accounts. Consider re-issuing a clean deployment from a verified commit before users sign in again. Plan with a security specialist.

Write down: what happened, what systems were affected, which data categories and approximate number of data subjects may be affected, and whether the attacker could decrypt anything.

## 3. Preserve evidence

Do this **before** deleting or changing anything you can recover from:

1. **Audit logs** in the app (`/audit`, export CSV) and the audit table, which is append-only. Export it now. Note: audit logs are deleted after 365 days.
2. **Vercel logs** (deployment logs, function logs, and the deployment list). Log retention depends on your Vercel plan; export or screenshot relevant entries.
3. **Neon** query and connection history, and backup or branch snapshots if you have them.
4. **Cloudflare** R2 access logs and Turnstile/WAF events, where available.
5. **Resend** send logs for the affected period.
6. **GitHub** repository history, the deployed commit SHA, and the list of recent pushes and collaborators.
7. A written timeline with times in WIB (UTC+7) and the people involved.

Do not share raw logs publicly. They contain personal data.

## 4. Notify (within 3 x 24 hours)

### 4.1 Who to notify

1. **The authority**: `[LEMBAGA YANG BERWENANG — lembaga PDP setelah dibentuk, atau instansi yang berwenang saat ini]`, in writing.
2. **Affected data subjects**: every user and person whose data may have been disclosed, in writing (email from `[EMAIL KONTAK]` is the default channel).
3. **Your own management or board**, and your cyber insurer, if you have one.

### 4.2 Required contents (UU PDP Pasal 46)

The written notice must include at least:

1. What personal data was disclosed (categories, not the data itself).
2. When and how it was disclosed.
3. What you did to handle the incident and to recover data, and what you will do next.
4. Anything data subjects should do to protect themselves (for example, change passwords, check accounts, re-check documents).
5. Contact for questions.

### 4.3 Notification template

Fill in the template in both languages if your users use both. Keep it plain and factual.

**Template for data subjects (Bahasa Indonesia)**

```
Subjek: Pemberitahuan Insiden Data Pribadi — [DOMAIN]

Kepada [NAMA PENERIMA],

Kami memberitahukan bahwa pada [TANGGAL DAN WAKTU WIB] kami menemukan [DESKRIPSI SINGKAT INSIDEN] pada instance FamDocs di [DOMAIN].

1. Data pribadi yang kemungkinan terungkap: [KATEGORI DATA, mis. alamat email, nama akun, kategori dokumen, tanggal kedaluwarsa]. Isi file dan detail dokumen yang terenkripsi [TERDAMPAK / TIDAK TERDAMPAK, jelaskan dengan jujur].
2. Waktu dan cara: pelanggaran terjadi antara [WAKTU MULAI] dan [WAKTU SELESAI], dengan cara [CARA TERJADINYA, singkat].
3. Tindakan kami: [MIS. menutup akses yang tidak sah, mengganti seluruh kunci dan kata sandi sistem, mengharuskan masuk ulang, mengaudit log, melapor ke lembaga berwenang]. Kami [AKAN / SUDAH] [PEMULIHAN / LANGKAH LAIN].
4. Yang dapat Anda lakukan: [MIS. ganti kata sandi akun, aktifkan verifikasi dua langkah, periksa aktivitas akun, waspadai email atau pesan yang mencurigakan mengatasnamakan FamDocs].
5. Kontak: [EMAIL KONTAK].

Catatan: [JIKA PERLU, misalnya perubahan passphrase atau recovery key. Ingat: menganti passphrase saja tidak cukup bila kode aplikasi ikut terdampak.]

Hormat kami,
[NAMA PENGENDALI]
[JABATAN]
```

**Template for the authority (Bahasa Indonesia)**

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

**Template for data subjects (English translation)**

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

Notices to the authority are written in Bahasa Indonesia. Keep a copy of every notice sent, with the time it was sent.

## 5. Report software vulnerabilities upstream

If the root cause is a bug in the FamDocs **software** (not your configuration), report it privately through **GitHub private vulnerability reporting** (*Security > Report a vulnerability*) on the project repository, as described in `SECURITY.md`. Do not open a public issue. Share only what is needed to reproduce, and coordinate disclosure with the maintainers.

## 6. Recover

1. Confirm that the fix is deployed and that rotated secrets work.
2. Check integrity: confirm the running deployment matches a known commit, and that database migrations match the repository.
3. Re-enable disabled features, and tell users when they must sign in again.
4. Keep monitoring the audit log and Vercel logs for at least 30 days.

## 7. Post-incident review

Within `[WAKTU TINJAU, mis. 14 hari]` after the incident closes:

1. Write a short, blameless report: timeline, root cause, impact, what worked, what did not.
2. List concrete actions with owners and dates (for example: enable 2FA for every provider account, add secret scanning, pin dependencies, reduce who can deploy).
3. Update this guide, your Privacy Policy, and your Terms if the incident changed how data is handled. Bump the policy version if the change is material.
4. Store the report securely. It contains personal data.

---

*Guide version `[VERSI]`. Last reviewed by a lawyer on `[TANGGAL]`.*
