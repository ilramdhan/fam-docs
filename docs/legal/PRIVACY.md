# Privacy Policy (Kebijakan Privasi) — FamDocs Instance

> 🌐 **Bahasa Indonesia**: [PRIVACY.id.md](PRIVACY.id.md) (versi utama / governing text)

> **Template, not legal advice.** This is a template for the person or organisation that deploys a FamDocs instance. That person is the **data controller** (*Pengendali Data Pribadi*) under Indonesia's Law No. 27/2022 on Personal Data Protection (UU PDP). Fill every placeholder in `[BRACKETS]`, confirm each sub-processor, and have the text reviewed by a lawyer before use.
> The FamDocs project and its authors are **not** the controller and operate **no** hosted service. They do not receive, store, or see your data.
> The Indonesian version is the primary and governing text. This English version is a translation for convenience.

| Field | Value |
|---|---|
| Policy version | `[VERSI]` (e.g. `1.0`) |
| Effective date | `[TANGGAL BERLAKU]` |
| Instance domain | `[DOMAIN]` |

> **Versioning:** the app records the accepted version in `users.pdp_consent_version`. Whenever this policy changes in a way that matters to users, **bump the version string** (`PDP_CONSENT_VERSION` in `src/lib/signup.ts`, shown as "Version: ..." on `/privacy` and `/terms`) and require every user to accept again before using the app.

---

## 1. Who is the controller

The data controller for this instance is:

- **Name:** `[NAMA PENGENDALI]`
- **Contact email:** `[EMAIL KONTAK]`
- **Address:** `[ALAMAT]`
- **Instance:** `[DOMAIN]`

The controller decides why and how personal data is processed on this instance. The FamDocs software authors are not a controller or processor for this instance.

## 2. What FamDocs is

FamDocs is a family document vault where you store copies of personal documents (for example ID cards, driving licences, vehicle registration, passport, birth/marriage certificates, family card, insurance) and get reminders before they expire. Your files and most document details are **end-to-end encrypted**: they are encrypted in your browser before upload, and the server cannot read them.

## 3. What data we process

### 3.1 Data the controller **cannot** read (end-to-end encrypted)

| Data | Form stored on the server |
|---|---|
| Contents of uploaded files (scans, photos) | Ciphertext in object storage |
| Document title, number, issuer, notes, and other document details | Ciphertext |
| Family member (person) names and details | Ciphertext |
| Your private encryption keys | Wrapped (encrypted) with your vault passphrase or recovery key |

The controller and the server hold only ciphertext for these items. They cannot decrypt them without your passphrase or recovery key.

### 3.2 Data stored in plaintext (needed for features)

| Data | Why it is needed |
|---|---|
| Account email, name | Sign-in, account management, notifications |
| Password (hashed, not plaintext) | Sign-in; hashing is done by the authentication library |
| Two-factor (TOTP) and passkey public credentials | Second-factor sign-in |
| Sessions (including IP address and browser user agent, kept until the session expires, at most 7 days) | Keeping you signed in securely |
| Document category (e.g. "SIM"), issue and expiry dates | Listing, filtering, and expiry reminders |
| Reminder settings | Deciding when to remind you |
| File size, file type (MIME), timestamps | Storage quota, validation, sorting |
| Family name (**not encrypted**; avoid putting full names or other sensitive details in it), membership and roles | Access control, display, invitation emails |
| Invitations (email and a hashed invitation token) | Inviting family members |
| Audit log entries (action, time, target; no IP address) | Security and accountability |
| Rate-limit records (keyed by IP address, short-lived) | Protection against brute-force attempts |
| Consent version and consent time | Proof of consent under UU PDP |

We do not store document names, numbers, or file contents in plaintext.

### 3.3 Cookies

FamDocs uses only **essential session and security cookies** (signing in, keeping the session, protecting against forged requests). It does not use analytics, advertising, or tracking cookies. `[KONFIRMASI: jika pengendali menambah analitik, iklan, atau pelacak, wajib memperbarui bagian ini dan meminta persetujuan]`

## 4. Purposes and legal basis

| Purpose | Data | Legal basis (UU PDP Pasal 20) |
|---|---|---|
| Provide the vault, storage, and sharing features | Section 3.1 and 3.2 | Performance of the service you requested (contract/agreement) and your consent |
| Send expiry reminders | Category, expiry date, email address | Your consent (via reminder settings) and contract performance |
| Sign-in and two-factor authentication | Account, credentials, sessions | Contract performance |
| Security, abuse prevention, audit trail | Audit logs, session IP addresses, rate-limit records | Legitimate interest of the controller in securing the service |
| Keeping proof of consent | Consent version and time | Legal obligation / legitimate interest |

**Reminder emails** contain only the document category and date (for example: "1 dokumen SIM kedaluwarsa 12 Des 2026"). They never contain names, document numbers, or other details.

## 5. Sub-processors

The controller uses the following service providers. Each must be confirmed by the controller for their instance.

| Provider | Role | Location | Status |
|---|---|---|---|
| Vercel | Application hosting | United States `[KONFIRMASI]` | `[KONFIRMASI]` |
| Neon | Postgres database | Region chosen by the controller: `[WILAYAH NEON]` | `[KONFIRMASI]` |
| Cloudflare | Object storage (R2) for encrypted files; Turnstile bot protection | `[KONFIRMASI]` | `[KONFIRMASI]` |
| Resend | Sending emails (invitations, password reset, reminders) | `[KONFIRMASI]` | `[KONFIRMASI]` |
| Google | Only if Google sign-in is enabled by the controller | `[KONFIRMASI]` | `[KONFIRMASI — hapus baris ini bila tidak dipakai]` |

## 6. Cross-border transfers

Some sub-processors may process data outside Indonesia (for example, Vercel in the United States). Under UU PDP Pasal 56, transfers outside Indonesia must ensure an adequate level of protection, or else obtain your consent. `[KONFIRMASI: pengendali wajib menilai dan mendokumentasikan dasar transfer lintas negara ini]`. Because file contents are encrypted end-to-end, the encrypted data stored abroad is not readable by those providers, but plaintext data in section 3.2 is.

## 7. Retention

| Data | Kept for |
|---|---|
| Audit log entries | 365 days, then deleted. After account deletion, only your user ID is kept until then |
| Invitations | Deleted 30 days after expiry or acceptance |
| Soft-deleted items (documents, persons, families) | Permanently deleted 30 days after deletion |
| Expired sessions and verification tokens | Deleted once expired |
| Abandoned pending uploads | Deleted after 1 day |
| Account data and encrypted files | Until you delete your account (or the controller closes the instance) |
| Backups kept by the controller | `[KONFIRMASI: masa simpan cadangan]` |

## 8. Your rights as a data subject

Under UU PDP Pasal 5 to 13 you have the right to:

1. **Access and export** your data. **Settings > Privacy** downloads one JSON file (requires a recent sign-in). It contains your profile, memberships, plaintext metadata (for example document categories, dates, file sizes, and your own audit log), and encrypted fields as base64 ciphertext. Document files are not in the JSON. They stay encrypted in storage, and you download and decrypt them in the app. The export never includes your password, two-factor secret, backup codes, sessions, passkeys, or OAuth tokens.
2. **Correction** of inaccurate data (for example, editing a document).
3. **Deletion** of your account and data. **Settings > Privacy** deletes it (requires a recent sign-in and typing your email address).
4. **Withdraw consent** at any time, without affecting processing done before withdrawal.
5. **Object** to certain processing, including direct use for reminders you do not want.
6. **Complain** to the competent authority (section 11).

**How to exercise your rights:**
- In the app: use **Settings > Privacy** to export data and delete your account, where available.
- By email: send your request to `[EMAIL KONTAK]`, from the email address registered on the account.

**Response time:** `[WAKTU RESPONS]` (we aim for a response in accordance with UU PDP; for requests that need several steps, the controller responds within 3 x 24 hours where possible, and notifies you if more time is required).

Account deletion permanently removes your user record, sessions, keys, memberships, grants, and preferences. A family where you are the only member is deleted entirely, including its documents and encrypted files. Deletion is refused while you are the last active owner of a family with other members; hand over ownership or remove the members first. The instance owner cannot delete while other users exist. Invitations sent to your email are deleted. Audit rows keep only your user ID until they expire. Some data may be retained for a limited period where the law requires it (see section 7).

## 9. Children's data

Family vaults may contain information about children who do not have their own account. Such persons are managed by a guardian (an owner or admin of the family). By adding a child's information, the guardian confirms they have the authority to do so, and that they act in the child's best interest. Children who have their own accounts follow the same rights in section 8.

## 10. Security measures

The controller and the software use measures including:

- End-to-end encryption of file contents and sensitive details (section 3.1).
- Hashed passwords and hashed invitation tokens; IP addresses are kept only in sessions and rate-limit records, not in audit logs.
- Two-factor authentication, passkeys, bot protection (Turnstile), and rate limits.
- Role-based access control per family, and an audit trail of important actions.
- Strict HTTP security headers and a restrictive content security policy.

No system is perfectly secure. **Important:** the encryption is designed so that the controller cannot recover your data. **If you lose both your vault passphrase and your recovery key, your encrypted data cannot be recovered by anyone.**

## 11. Complaints

If you believe your data was processed unlawfully, you may complain to the competent authority, `[LEMBAGA YANG BERWENANG — lembaga PDP setelah dibentuk, atau instansi yang berwenang saat ini]`, and to the controller at `[EMAIL KONTAK]` first.

## 12. Changes to this policy

The controller may update this policy. When the change is material, the policy version is increased, the effective date is updated, and every user must accept the new version before using the app. Past versions can be requested from `[EMAIL KONTAK]`.

## 13. Contact

Privacy questions: `[EMAIL KONTAK]`. Controller: `[NAMA PENGENDALI]`.

---

*Policy version `[VERSI]`, effective `[TANGGAL BERLAKU]`. Last reviewed by a lawyer on `[TANGGAL]`.*
