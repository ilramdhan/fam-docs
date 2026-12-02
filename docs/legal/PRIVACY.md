# Privacy Policy (Kebijakan Privasi) — FamDocs Instance

> **Bahasa Indonesia**: [PRIVACY.id.md](PRIVACY.id.md) (versi utama / governing text)

> The Indonesian version is the primary and governing text. This English version is a translation for convenience.

Effective 30 November 2026 for [famdocs.ilramdhan.dev](https://famdocs.ilramdhan.dev). Version `2026-11-30`.

## Summary

FamDocs (famdocs.ilramdhan.dev) is a family document vault operated by Ilham Ramadhan. It collects your **account email and name**, sign-in security data, and the documents you upload. Documents and their details are **encrypted in your browser** before upload, so we cannot read them. If you use **Sign in with Google**, we receive only your Google account ID, email, name and profile picture (see section 3.4). We use data only to run the service and send the reminders you ask for. We **do not sell** data, show ads, or use trackers. You can export or delete your data at any time. Contact: [me@ilramdhan.dev](mailto:me@ilramdhan.dev).

---

## 1. Who is the controller

The data controller for this instance is:

- **Name:** Ilham Ramadhan (individual)
- **Contact email:** [me@ilramdhan.dev](mailto:me@ilramdhan.dev)
- **Address:** Klaten, Jawa Tengah, Indonesia
- **Instance:** [famdocs.ilramdhan.dev](https://famdocs.ilramdhan.dev)

The controller decides why and how personal data is processed on this instance. This instance is operated by Ilham Ramadhan as the data controller. Other people who self-host FamDocs are controllers of their own instances, not of this one. Access to this instance is by invitation only (registration is closed).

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

A family member (person) profile may include name, relation, gender, date and place of birth, date of death, notes, family relationships (parents, spouses) and a small photo thumbnail. All of it is encrypted together in your browser as one ciphertext. The server can see only the ciphertext size, which may reveal whether a photo is attached.

The controller and the server hold only ciphertext for these items. They cannot decrypt them without your passphrase or recovery key.

### 3.2 Data stored in plaintext (needed for features)

| Data | Why it is needed |
|---|---|
| Account email, name | Sign-in, account management, notifications |
| Password (hashed, not plaintext) | Sign-in; hashing is done by the authentication library |
| Two-factor (TOTP) and passkey public credentials | Second-factor sign-in |
| Sessions (including IP address and browser user agent, kept until the session expires, at most 7 days) | Keeping you signed in securely |
| Google account link and OAuth tokens (tokens stored encrypted on the server), only if you choose Google sign-in | Sign in with Google |
| Document category (e.g. "SIM"), issue and expiry dates | Listing, filtering, and expiry reminders |
| Reminder settings and a record of reminders already sent | Deciding when to remind you and avoiding duplicates |
| **Only if switched on for a person:** day and month (`MM-DD`, no year) of that person's birthday or date of death, the kind (birthday or death anniversary) and the person's internal ID; never the name | Birthday and death-anniversary email reminders (off by default) |
| File size, file type (MIME), timestamps | Storage quota, validation, sorting |
| Family name (**not encrypted**; avoid putting full names or other sensitive details in it), membership and roles | Access control, display, invitation emails |
| Invitations (email and a hashed invitation token) | Inviting family members |
| Audit log entries (action, time, target; no IP address) | Security and accountability |
| Rate-limit records (keyed by IP address, short-lived) | Protection against brute-force attempts |
| Consent version and consent time | Proof of consent under UU PDP |

We do not store document names, numbers, or file contents in plaintext.

### 3.3 Cookies

FamDocs uses only **essential session and security cookies** (signing in, keeping the session, protecting against forged requests). This instance uses no analytics or advertising cookies or trackers. If that changes, this policy will be updated and your consent requested.

### 3.4 Google user data (Sign in with Google)

If you choose **Sign in with Google**, FamDocs asks Google only for the basic scopes `openid`, `email` and `profile`. FamDocs does not request access to Gmail, Google Drive, Contacts, Calendar or any other Google service.

| Google data received | How FamDocs uses it | Where it is stored |
|---|---|---|
| Google account ID (`sub`) | Links your Google sign-in to your FamDocs account | Database, until you delete your account |
| Email address and its verified status | Identifies your account; matched against your invitation; used for invitations, password reset and expiry reminders | Database, as your account email |
| Name | Shown in the app and to members of your family | Database, as your account name |
| Profile picture URL | Stored with your profile; not shared with anyone outside your family | Database |
| OAuth access, refresh and ID tokens | Completing sign-in only; FamDocs does not call other Google APIs with them | Database, **encrypted** at rest |

**How we use, share and protect Google user data:**

- Google user data is used **only** to sign you in and to run your account in this app. It is not used for advertising, profiling, selling, or training AI or machine learning models, and it is never sold.
- It is not shared with third parties, except the sub-processors in section 5 that host the app and database, solely to provide the service, or where required by law.
- No person reads your Google user data except when you ask for support, for security investigation, or when required by law.
- It is protected by TLS in transit, encryption at rest by the database provider, and additional encryption of OAuth tokens.
- **Retention and deletion:** it is kept while your account exists. Deleting your account (**Settings > Privacy**) removes it from the database at once. You can also revoke FamDocs' access at any time at [myaccount.google.com/permissions](https://myaccount.google.com/permissions).

FamDocs' use and transfer of information received from Google APIs adheres to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.

## 4. Purposes and legal basis

| Purpose | Data | Legal basis (UU PDP Pasal 20) |
|---|---|---|
| Provide the vault, storage, and sharing features | Section 3.1 and 3.2 | Performance of the service you requested (contract/agreement) and your consent |
| Send expiry reminders | Category, expiry date, email address | Your consent (via reminder settings) and contract performance |
| Send birthday / death-anniversary reminders (opt-in per person) | Day and month, kind, person ID, email address | Your consent (switching it on per person) and contract performance |
| Sign-in and two-factor authentication | Account, credentials, sessions | Contract performance |
| Security, abuse prevention, audit trail | Audit logs, session IP addresses, rate-limit records | Legitimate interest of the controller in securing the service |
| Keeping proof of consent | Consent version and time | Legal obligation / legitimate interest |

**Reminder emails** contain only the document category and date (for example: "- 1 SIM document, expires 12 Dec 2026"). They never contain names, document numbers, or other details, only a link to the app. Reminders go to family owners, admins and editors, and to the user linked to the document holder's person record, as long as their email is verified and email reminders are on.

**Birthday and death-anniversary reminders** are off by default. The list of upcoming dates in the app is computed in your browser from the encrypted profiles, and the server learns nothing from it. Only when someone who may manage people switches on an email reminder for a person does the browser send the day and month of that date (for example `12-05`, no year, no name) to the server. The email then says only "A family member's birthday: in 7 days (5 Dec)" or "today", with a link to the app. Switching it off, deleting the person, or deleting the family removes the stored day and month at once.

## 5. Sub-processors

The controller uses the following service providers as sub-processors.

| Provider | Role | Location | Basis and safeguards |
|---|---|---|---|
| Vercel | Application hosting and serverless functions | United States | Provider's Data Processing Agreement (DPA) / standard contractual terms; file contents and most document details are end-to-end encrypted before leaving the browser |
| Neon | Postgres database | Singapore (AWS ap-southeast-1) | Provider's DPA / standard contractual terms; file contents and most document details are end-to-end encrypted before leaving the browser |
| Cloudflare | R2 object storage for encrypted files, Turnstile bot protection, and DNS | Global network (R2 bucket location chosen automatically by Cloudflare) | Provider's DPA / standard contractual terms; files are stored only as end-to-end ciphertext |
| Resend | Transactional email (invitations, verification, password reset, reminders) | United States | Provider's DPA / standard contractual terms; reminder emails contain only category and date |
| Google | Sign in with Google (enabled on this instance; only if you choose it) | United States / global | Provider's terms and DPA; used only if you choose Google sign-in |

## 6. Cross-border transfers

Some sub-processors process data outside Indonesia (United States, Singapore, and Cloudflare's global network). Under UU PDP Pasal 56, transfers outside Indonesia must ensure an adequate level of protection. The controller has assessed the protection offered by these providers (data processing agreements, encryption in transit, and end-to-end encryption of file contents and most document details). By consenting at sign-up, you also consent to the transfer of the plaintext data listed in section 3.2 to those countries. Encrypted data stored abroad is not readable by the providers, but **the plaintext data in section 3.2 is readable by those providers' infrastructure**.

## 7. Retention

| Data | Kept for |
|---|---|
| Audit log entries | 365 days, then deleted. After account deletion, only your user ID is kept until then |
| Invitations | Deleted 30 days after expiry or acceptance |
| Deleted persons | Permanently deleted 30 days after deletion, if no document still refers to them |
| Deleted documents | Removed from the database immediately; their encrypted files are deleted from storage right after (if that deletion fails, unreadable orphan ciphertext may remain) |
| Expired sessions and verification tokens | Deleted once expired |
| Abandoned pending uploads | Deleted after 1 day |
| Birthday / death-anniversary reminder day and month | Until switched off, the person is deleted, or the family is deleted; the record of sent anniversary emails is deleted 30 days after the date |
| Account data and encrypted files | Until you delete your account (or the controller closes the instance) |
| Backups | No separate backups beyond the database provider's point-in-time restore window (Neon), at most 7 days; after that, deleted data is gone |

## 8. Your rights as a data subject

Under UU PDP Pasal 5 to 13 you have the right to:

1. **Access and export** your data. **Settings > Privacy** downloads one JSON file (requires a recent sign-in). It contains your profile, memberships, plaintext metadata (for example document categories, dates, file sizes, and your own audit log), and encrypted fields as base64 ciphertext. Document files are not in the JSON. They stay encrypted in storage, and you download and decrypt them in the app. The export never includes your password, two-factor secret, backup codes, sessions, passkeys, or OAuth tokens.
2. **Correction** of inaccurate data (for example, editing a document or your account name).
3. **Deletion** of your account and data. **Settings > Privacy** deletes it (requires a recent sign-in and typing your email address).
4. **Withdraw consent** at any time, without affecting processing done before withdrawal.
5. **Object** to certain processing, including direct use for reminders you do not want.
6. **Complain** to the competent authority (section 11).

**How to exercise your rights:**
- In the app: use **Settings > Privacy** to export data and delete your account, where available.
- By email: send your request to [me@ilramdhan.dev](mailto:me@ilramdhan.dev), from the email address registered on the account.

**Response time:** no later than 3 x 24 hours to acknowledge or act on your request where UU PDP requires it. If more time is needed, we tell you.

Account deletion permanently removes your user record, sessions, keys, memberships, grants, and preferences. A family where you are the only member is deleted entirely, including its documents and encrypted files. Deletion is refused while you are the last active owner of a family with other members; hand over ownership or remove the members first. The instance owner cannot delete while other users exist. Invitations sent to your email are deleted. Audit rows keep only your user ID until they expire. Remaining data may persist briefly in the database provider's restore window (section 7).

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

If you believe your data was processed unlawfully, you may complain to the personal data protection authority established under UU PDP or, while it is not yet operating, to the Ministry of Communication and Digital Affairs (Kementerian Komunikasi dan Digital). We ask that you contact the controller at [me@ilramdhan.dev](mailto:me@ilramdhan.dev) first.

## 12. Changes to this policy

The controller may update this policy. When the change is material, the policy version is increased, the effective date is updated, and every user must accept the new version before using the app. Past versions can be requested from [me@ilramdhan.dev](mailto:me@ilramdhan.dev).

## 13. Contact

Privacy questions: [me@ilramdhan.dev](mailto:me@ilramdhan.dev). Controller: Ilham Ramadhan.

---

*Policy version 2026-11-30, effective 30 November 2026.*
