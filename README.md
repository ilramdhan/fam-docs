# FamDocs

[Bahasa Indonesia](README.id.md) · **English**

End-to-end encrypted (zero-knowledge) vault for personal and family documents: ID cards, driver's licenses, passports, certificates and more. It reminds you before documents expire and lets family members share them with role-based access.

> Status: early development. Sign-up, the vault, family sharing, documents, reminders, audit, dashboard and PWA work. Privacy (UU PDP) tooling is in place. A final security review is planned. See [docs/SPEC.md](docs/SPEC.md).

## Features

- Store documents (KTP, SIM, STNK, passport, visa, birth and marriage certificates, KK, BPJS, NPWP and more), with front, back and multi-page files.
- Expiry reminders by email, 90, 30, 7, 1 and 0 days before expiry by default. Emails contain only the category and date.
- Family sharing with roles: owner, admin, editor, viewer.
- Audit trail of important actions, kept for 365 days.
- Privacy: `/privacy` and `/terms` pages, consent tracking (re-consent when the policy changes), data export, account deletion, and automatic data retention.
- Login with email and password, two-factor (TOTP), passkeys, and optional Google login.
- Indonesian and English UI. Installable web app (PWA); the service worker never caches API responses or documents.

## Security model

Files and sensitive metadata are encrypted in the browser before they are sent to the server. Encryption uses the WebCrypto API:

- Your **vault passphrase** (separate from your login password) is stretched with PBKDF2-SHA256, 600,000 iterations, into an AES-256-GCM key.
- Each user has an RSA-OAEP-3072 key pair. The family vault key is wrapped for each member's public key.
- Each document has its own random AES-256-GCM key. Files and metadata are encrypted with it.
- A 32-byte **recovery key**, shown once, can reset the vault passphrase.

The server, the database and R2 storage only see ciphertext for file contents and sensitive metadata.

**Stored in plaintext on purpose**, so the server can send reminders and show dashboards:

- Document category, issue and expiry dates, reminder settings
- File size, MIME type, timestamps
- Family name
- Account email and name
- Audit log: action, target, time. IP addresses are stored only as salted hashes.

Document titles, numbers, issuers, notes and person names are encrypted.

**Limits. Read these before you rely on it:**

- If you lose your passphrase **and** your recovery key, your data cannot be recovered. This is by design. No admin or developer can fix it.
- This is a web app. A malicious or compromised server could serve modified JavaScript that steals keys. Fingerprint checks only protect key grants to new family members. They do not protect the app code.
- Removing a family member does not rotate the vault key. A removed member may keep what they already decrypted.
- The code has not been audited by an independent party.

## Stack

| Need | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript (strict) |
| Styling | Tailwind CSS 4, shadcn/ui |
| Auth | better-auth (2FA, passkey, Turnstile, database rate limit) |
| Database | Neon Postgres, Drizzle ORM |
| File storage | Cloudflare R2 (encrypted files only) |
| Email | Resend (REST API) |
| Bot protection | Cloudflare Turnstile |
| Encryption | WebCrypto API (browser, no third-party crypto library) |
| i18n | next-intl (id, en) |
| Hosting | Vercel (Hobby, free) |

## Deploy

Prepare the accounts in [SETUP](docs/SETUP.md) first, then click.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Filramdhan%2Ffam-docs&env=DATABASE_URL,BETTER_AUTH_SECRET,R2_ACCOUNT_ID,R2_ACCESS_KEY_ID,R2_SECRET_ACCESS_KEY,R2_BUCKET,RESEND_API_KEY,EMAIL_FROM,NEXT_PUBLIC_TURNSTILE_SITE_KEY,TURNSTILE_SECRET_KEY,CRON_SECRET,APP_URL&envDescription=See%20docs%2FSETUP.md&envLink=https%3A%2F%2Fgithub.com%2Filramdhan%2Ffam-docs%2Fblob%2Fmain%2Fdocs%2FSETUP.md)

## Local development

You need Node 22, pnpm, and a Postgres database (a Neon project, or Postgres 17 in Docker).

```bash
pnpm install
cp .env.example .env.local     # then fill in the values
pnpm drizzle-kit migrate       # create the database tables
pnpm dev                       # http://localhost:3000
```

For local development, you can use Cloudflare's Turnstile test keys in `.env.local`:

```bash
NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

In development you can run with `SKIP_ENV_VALIDATION=1` and no `RESEND_API_KEY`; emails are then printed to the console instead of sent.

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.

## Documentation

- [Setup guide for non-coders](docs/SETUP.md)
- [Specification](docs/SPEC.md)
- [Security policy](SECURITY.md)
- [Contributing](CONTRIBUTING.md)
- Legal templates (for the person who runs the instance, not legal advice): [Privacy policy](docs/legal/PRIVACY.md), [Terms](docs/legal/TERMS.md), [Incident response](docs/legal/INCIDENT-RESPONSE.md)

## License

GNU Affero General Public License v3.0 (AGPL-3.0). See [LICENSE](LICENSE). If you run a modified version for other people, you must offer them its source code.
