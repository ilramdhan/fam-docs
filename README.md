<p align="center"><img src="docs/banner.png" alt="FamDocs: the family dashboard on desktop and mobile" width="100%"></p>

<p align="center">
  <a href="README.id.md">Bahasa Indonesia</a> · <b>English</b>
</p>

# FamDocs

FamDocs is a self-hosted place to keep a family's important papers: ID cards, driver's licences, passports, family cards, insurance, vehicle registration. You scan or photograph a document once, everyone in the family who needs it can open it, and the app emails you before it expires.

Files and the sensitive parts of each record are encrypted in the browser before upload. The server stores ciphertext and the few plaintext fields it needs to send reminders (see [What the server can see](#what-the-server-can-see)).

I built it for my own family in Indonesia, so the document types follow Indonesian paperwork (KTP, KK, SIM, STNK, BPKB, BPJS, NPWP) and the privacy pages follow UU PDP. The UI is in Indonesian and English.

> **Status:** usable, not audited. The full flow works end to end (sign-up, vault, family sharing, documents, reminders, audit, export, account deletion). No independent security review has been done yet.

## Contents

- [Screenshots](#screenshots)
- [What it does](#what-it-does)
- [How the encryption works](#how-the-encryption-works)
- [What the server can see](#what-the-server-can-see)
- [Limits you should know about](#limits-you-should-know-about)
- [Stack](#stack)
- [Deploy your own](#deploy-your-own)
- [Local development](#local-development)
- [Project layout](#project-layout)
- [Documentation](#documentation)
- [License](#license)

## Screenshots

All screenshots are from a local build with sample data.

### Family dashboard

What needs attention first: how many documents expire within 30 days, how many already have, storage used, and recent activity.

<img src="docs/screenshots/dashboard.png" alt="Family dashboard with document counts, documents per category, storage and recent activity" width="100%">

### Documents

The list is sorted so expired and soon-to-expire documents come first. Each row shows the person, category and an expiry badge. Search and the person/category filters run on decrypted data in the browser.

<img src="docs/screenshots/documents.png" alt="Document list with expiry badges, search and filters" width="100%">

| Document detail |
|---|
| <img src="docs/screenshots/document-detail.png" alt="Document detail with decrypted image preview"> |
| The image preview is decrypted in memory. Renew keeps the old version in history. |

### Family, people and audit

| Family members | People |
|---|---|
| <img src="docs/screenshots/family.png" alt="Family page with members, roles and invitations"> | <img src="docs/screenshots/people.png" alt="People list"> |
| Roles are owner, admin, editor and viewer. New members get the family key only after an admin confirms their key fingerprint. | People are the owners of documents (you, your spouse, your kids). Names are encrypted. |

| Family tree | Family tree on mobile |
|---|---|
| <img src="docs/screenshots/family-tree.png" alt="Family tree with a person panel showing details and documents"> | <img src="docs/screenshots/mobile-tree.png" alt="Family tree outline on mobile, grouped by generation"> |
| Click a person for details and their documents. Export the tree as a PNG or print it. Relationships are encrypted like everything else. | On phones the tree opens as a list grouped by generation. |

<img src="docs/screenshots/audit.png" alt="Audit log table with filters" width="100%">

The audit log records who did what and when. Rows are append-only at the database level (a trigger rejects `UPDATE` and `DELETE`) and are purged after 365 days.

### Sign-in and the vault

Signing in and unlocking the vault are separate steps. Your login password proves who you are to the server. Your vault passphrase never leaves the browser and is what actually decrypts your data.

| Sign in | Two-factor | Unlock vault |
|---|---|---|
| <img src="docs/screenshots/sign-in.png" alt="Sign-in page"> | <img src="docs/screenshots/two-factor.png" alt="Two-factor code page"> | <img src="docs/screenshots/unlock.png" alt="Vault unlock page"> |

| Create vault | Recovery kit |
|---|---|
| <img src="docs/screenshots/setup-vault.png" alt="Vault setup with passphrase"> | <img src="docs/screenshots/setup-kit.png" alt="Recovery kit step"> |

### Settings, dark mode and mobile

| Settings | Dark mode |
|---|---|
| <img src="docs/screenshots/settings.png" alt="Settings page"> | <img src="docs/screenshots/dashboard-dark.png" alt="Family dashboard in dark mode"> |

<p>
  <img src="docs/screenshots/mobile-dashboard.png" alt="Family dashboard on a phone" width="260">
  &nbsp;
  <img src="docs/screenshots/mobile-documents.png" alt="Document list on a phone" width="260">
</p>

On phones the sidebar becomes a bottom tab bar. The app can be installed to the home screen (PWA).

## What it does

**Documents**
- 15 categories: KTP, KK, SIM, STNK, BPKB, passport, visa, birth and marriage certificates, NPWP, BPJS, insurance, diplomas, property papers, and "other".
- Up to 10 files per document (front, back, extra pages), 10 MB each. Images preview inline; PDFs and other types download.
- Issue and expiry dates, issuer, document number and free-text notes.
- Renew a document: the new version links back to the old one, so you keep the history.
- Each family gets a storage quota (1 GB by default).

**Reminders**
- A daily cron job emails each member before a document expires. Defaults are 90, 30, 7, 1 and 0 days before; each user can change them.
- Emails contain the category and the date only. Never the title, number or person's name.

**Family sharing**
- One account can belong to several families.
- Invitations go by email and are single-use. Before the new member gets the family key, an admin compares a short key fingerprint with them (in person or by phone).
- A family can require two-factor authentication for all of its members.
- Ownership can be transferred, and the last owner cannot leave by accident.

**Accounts**
- Email and password, TOTP two-factor with backup codes, passkeys, and optional Google sign-in.
- Accounts created with Google can turn on two-factor without a password. They can add a password later through "Forgot password".
- Sign-up is closed by default. The first account becomes the instance owner, and everyone else needs an invitation.
- Cloudflare Turnstile on sign-up, sign-in and password reset, plus per-IP rate limits.

**Privacy (UU PDP)**
- Privacy policy and terms pages in both languages, with recorded consent. Users are asked again when the policy version changes.
- Data export as JSON and self-service account deletion.
- Automatic retention: abandoned uploads are cleaned up daily, audit rows after 365 days.

## How the encryption works

Everything below runs in the browser through the WebCrypto API. There is no third-party crypto library.

1. **Vault passphrase → key.** PBKDF2-SHA256 with 600,000 iterations turns your passphrase into an AES-256-GCM key. That key unlocks your private keys. The passphrase is separate from your login password and is never sent to the server.
2. **Your key pairs.** Each user has an RSA-OAEP-3072 key pair for receiving family keys and an ECDSA P-256 key pair for signing key grants. The private keys are stored on the server only in encrypted form.
3. **Family key.** Each family has a random AES-256 vault key, wrapped once per member with that member's public key. Grants are signed, so a server that swaps in its own public key is detected.
4. **Per-document key.** Every document gets its own random AES-256-GCM key, wrapped with the family key. Files and sensitive fields are encrypted with it.
5. **Recovery key.** At setup you get a 32-byte recovery key (the "recovery kit"). It is the only way to reset a forgotten passphrase.

Decrypted keys live only in memory. They are dropped when you lock the vault, reload the page, or are idle for 10 minutes.

## What the server can see

Encrypted, so the server only sees ciphertext:
- File contents
- Document title, number, issuer and notes
- Names and details of people

Stored in plaintext so reminders and dashboards work:
- Document category, issue and expiry dates, reminder settings
- Only for people whose birthday/anniversary email reminder is switched on (off by default): day and month of that date, no year, no name
- File size, MIME type and timestamps
- Family name
- Your account email and display name
- Audit entries (action, target id, time). IP addresses are stored only as salted hashes.

## Limits you should know about

- **Losing both the passphrase and the recovery key means losing the data.** Nobody can recover it, including whoever runs the server. Print the recovery kit.
- **It is a web app.** A compromised or malicious server could ship modified JavaScript that captures your passphrase. End-to-end encryption protects stored data and backups from the server. It does not protect you from the code you load. Self-host it, or trust whoever hosts it.
- **Removing a member does not rotate the family key.** They keep whatever they already decrypted or downloaded.
- **Not audited.** The crypto design is in [docs/SPEC.md](docs/SPEC.md), and the tests in `src/lib/crypto/crypto.test.ts` cover the core functions. That is not the same as an independent review.

## Stack

| | |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript strict |
| UI | Tailwind CSS 4, shadcn/ui (Radix), lucide icons |
| Auth | better-auth: email/password, TOTP, passkeys, Google, DB-backed rate limits |
| Database | Postgres (Neon in production), Drizzle ORM and migrations |
| File storage | Cloudflare R2, or any S3-compatible store. Uploads go directly from the browser with presigned URLs. |
| Email | Resend |
| Bot protection | Cloudflare Turnstile |
| Crypto | WebCrypto API |
| i18n | next-intl (Indonesian, English) |
| Hosting | Vercel (the free Hobby plan is enough), with a daily cron |

## Deploy your own

You need free accounts on Vercel, Neon, Cloudflare (R2 and Turnstile) and Resend. [docs/SETUP.md](docs/SETUP.md) walks through each one step by step and is written for people who don't code.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Filramdhan%2Ffam-docs&env=DATABASE_URL,BETTER_AUTH_SECRET,R2_ACCOUNT_ID,R2_ACCESS_KEY_ID,R2_SECRET_ACCESS_KEY,R2_BUCKET,RESEND_API_KEY,EMAIL_FROM,NEXT_PUBLIC_TURNSTILE_SITE_KEY,TURNSTILE_SECRET_KEY,CRON_SECRET,APP_URL&envDescription=See%20docs%2FSETUP.md&envLink=https%3A%2F%2Fgithub.com%2Filramdhan%2Ffam-docs%2Fblob%2Fmain%2Fdocs%2FSETUP.md)

Production builds run the database migrations automatically (see `vercel.json`). Put the Vercel functions in the same region as your database. `vercel.json` pins `sin1` (Singapore). Change it if your Neon project is elsewhere, otherwise every page pays a cross-continent round trip per query.

Environment variables (all listed in [.env.example](.env.example)):

| Variable | What it is |
|---|---|
| `DATABASE_URL` | Postgres connection string (use Neon's pooled URL) |
| `BETTER_AUTH_SECRET` | Random 32+ character secret for sessions |
| `APP_URL` | Public URL, e.g. `https://docs.example.com` |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Cloudflare R2 bucket and API token |
| `R2_ENDPOINT` | Optional. Any other S3-compatible endpoint (MinIO, RustFS). |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sending reminder and account emails |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile |
| `CRON_SECRET` | Protects `/api/cron/daily` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional. Enables Google sign-in. |
| `ALLOW_PUBLIC_SIGNUP` | `false` by default: only invited people can sign up |

## Local development

Requirements: Node 22, pnpm, and Postgres 17. Docker works fine:

```bash
docker run -d --name famdocs-pg -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=famdocs -p 5432:5432 postgres:17
```

```bash
pnpm install
cp .env.example .env.local     # fill in the values
pnpm db:migrate                # create tables
pnpm dev                       # http://localhost:3000
```

Cloudflare publishes Turnstile test keys that always pass:

```bash
NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

In development you can run with `SKIP_ENV_VALIDATION=1` and no `RESEND_API_KEY`. Emails are then printed to the console instead of sent, so you can open verification and reset links from there. For file uploads you need a bucket. A local MinIO or RustFS container with `R2_ENDPOINT` set works.

Checks that CI runs:

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Project layout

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

## Documentation

- [Setup guide](docs/SETUP.md) ([Indonesian](docs/SETUP.id.md))
- [Public demo instance](docs/DEMO.id.md) (Indonesian): `DEMO_MODE`, shared demo account, nightly reset
- [Specification and threat model](docs/SPEC.md)
- [Security policy](SECURITY.md): how to report a vulnerability
- [Contributing](CONTRIBUTING.md)
- Legal templates for whoever runs an instance (not legal advice): [privacy policy](docs/legal/PRIVACY.md), [terms](docs/legal/TERMS.md), [incident response](docs/legal/INCIDENT-RESPONSE.md)

## License

[AGPL-3.0](LICENSE). You can use, change and self-host it freely. If you run a modified version for other people, you have to make your source code available to them.
