# FamDocs: Setup Guide (for non-coders)

[Bahasa Indonesia](SETUP.id.md) · **English**

This guide takes about one hour. You will create free accounts at GitHub, Vercel, Neon, Cloudflare, and Resend, copy a few values, and paste them into Vercel. You do not need to write code.

Keep a note file open. Paste each value there as you get it. Never share these values with anyone.

## 0. Overview

Do the steps in this order:

1. GitHub fork and Vercel account
2. Neon database
3. Cloudflare R2 file storage
4. Resend email
5. Cloudflare Turnstile (anti-bot)
6. Google login (optional)
7. Your domain (`APP_URL`)
8. Deploy on Vercel
9. Create the first owner account
10. Vault and recovery kit
11. Updates and backups
12. Troubleshooting

### Environment variables

Vercel asks for these values in step 8. Run `openssl rand` only if you have a terminal. Otherwise use a password manager's generator.

| Variable | Required? | Where to get it |
|---|---|---|
| `DATABASE_URL` | Yes | Neon, step 2 |
| `BETTER_AUTH_SECRET` | Yes, at least 32 characters | Generate it (see below) |
| `R2_ACCOUNT_ID` | Yes | Cloudflare, step 3 |
| `R2_ACCESS_KEY_ID` | Yes | R2 API token, step 3 |
| `R2_SECRET_ACCESS_KEY` | Yes | R2 API token, step 3 |
| `R2_BUCKET` | Yes | Your bucket name, step 3 |
| `RESEND_API_KEY` | Yes | Resend, step 4 |
| `EMAIL_FROM` | Yes | Address on your verified domain, step 4 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Yes | Turnstile, step 5 |
| `TURNSTILE_SECRET_KEY` | Yes | Turnstile, step 5 |
| `CRON_SECRET` | Yes, at least 32 characters | Generate it (see below) |
| `GOOGLE_CLIENT_ID` | No | Google, step 6. Empty means the Google button is hidden |
| `GOOGLE_CLIENT_SECRET` | No | Google, step 6 |
| `ALLOW_PUBLIC_SIGNUP` | No | Leave it unset (the default is `false`, invitation only) |
| `APP_URL` | **Required in production** (Vercel: auto) | Your final domain, step 7 |
| `R2_ENDPOINT` | No. Leave empty for R2 | Only for other S3-compatible storage, such as a local MinIO |

Generate the secrets:

```bash
openssl rand -base64 32     # for BETTER_AUTH_SECRET
openssl rand -hex 32        # for CRON_SECRET
```

Do not use a short or guessable value. Do not reuse these secrets anywhere else.

## 1. GitHub fork and Vercel account

1. Open the project page on GitHub: `https://github.com/ilramdhan/fam-docs`.
2. Click **Fork** (top right). Choose your own account. You now have your own copy.
3. Go to `https://vercel.com` and sign up. Choose the **Hobby** plan (free).
4. Connect your GitHub account to Vercel when asked.

## 2. Neon database

1. Go to `https://neon.com` and sign up.
2. Click **New project**. Choose a region close to your users, for example **Singapore**.
3. After the project is created, click **Connect**. You will see a connection string.
4. There are two kinds of connection string:
   - **Pooled**: the host name contains `-pooler`. Example: `ep-xxxx-pooler.ap-southeast-1.aws.neon.tech`.
   - **Unpooled (direct)**: the host name does not contain `-pooler`.
5. Copy the **pooled** string. It looks like this (example only):

   ```
   postgresql://USER:PASSWORD@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

6. Keep it as `DATABASE_URL`. You will paste it in step 8.

Important: the build runs database migrations on every deploy. `DATABASE_URL` must therefore be available during the **Build** step, not only at runtime.

If the build fails during migration with a message about the pooler, set `DATABASE_URL` to the **unpooled** string instead. Both work with this app.

If you use Vercel's Neon integration, it creates its own variables, for example `DATABASE_URL_UNPOOLED`. Make sure a variable named exactly `DATABASE_URL` also exists in Vercel.

## 3. Cloudflare R2 file storage

1. Sign up or log in at `https://dash.cloudflare.com`.
2. Open **R2 Object Storage**. On the overview page, copy your **Account ID**. This is `R2_ACCOUNT_ID`.
3. Click **Create bucket**. Name it, for example `famdocs-files`. This is `R2_BUCKET`.
4. Keep the bucket **private**:
   - Do not enable public access.
   - Do not enable the `r2.dev` public URL.
5. Create an API token:
   - On the R2 overview page, click **Manage API tokens**, then **Create API token**.
   - Permission: **Object Read & Write**.
   - Scope: **Apply to specific buckets only**, then pick only your bucket.
   - Do not choose **Admin** and do not choose all buckets.
6. Click **Create API Token**. Copy the values now, because the secret is shown only once:
   - **Access Key ID** becomes `R2_ACCESS_KEY_ID`.
   - **Secret Access Key** becomes `R2_SECRET_ACCESS_KEY`.
7. Set the CORS policy on the bucket. This lets the browser upload files directly to R2:
   - Open the bucket, go to **Settings**, then **CORS policy**, then **Add CORS policy**.
   - Paste this JSON. Replace the origin with your own address from step 7:

   ```json
   [{"AllowedOrigins":["https://your-app.vercel.app"],"AllowedMethods":["PUT","GET","HEAD"],"AllowedHeaders":["content-type"],"MaxAgeSeconds":3600}]
   ```

An **origin** is the scheme plus the host, for example `https://famdocs.example.com`. Do not add a slash at the end. Do not use `*`. If you only test uploads on Vercel preview links, add that preview domain too. Otherwise, list only your production address.

The free R2 tier includes 10 GB of storage and no egress fees.

## 4. Resend email

Resend sends invitations and reminder emails.

1. Go to `https://resend.com` and sign up.
2. Click **Domains**, then **Add domain**. Enter your domain, for example `yourdomain.com`.
3. Resend shows DNS records (TXT, MX, CNAME). Add them in your domain provider's DNS settings. This is where you bought the domain, or in Cloudflare DNS.
4. Wait until the domain status is **Verified**. This can take a few minutes to a few hours.
5. Click **API Keys**, then **Create API Key**. Choose **Sending access**. Copy the key (shown once). This is `RESEND_API_KEY`.
6. Set `EMAIL_FROM` to a sender address on your verified domain, for example:

   ```
   FamDocs <no-reply@yourdomain.com>
   ```

   Enter it **without quotes** in Vercel: the value is stored exactly as typed, so `"FamDocs <…>"` sends the quotes too and Resend rejects it. After changing any environment variable, **Redeploy**; the old deployment keeps the old values.

Important: without a verified domain, Resend only delivers email to your own account address. Invitations to other people will then fail.

Email must work **before anyone signs up**, including you. Sign-up sends a verification link that is valid for 1 hour. Accepting an invitation requires a verified email (error `EMAIL_UNVERIFIED`). Reminders are not sent to unverified accounts. You can resend the verification link from **Settings**.

The free tier allows 3,000 emails per month and 100 per day.

## 5. Cloudflare Turnstile (anti-bot)

Turnstile is in the same Cloudflare account as R2.

1. In the Cloudflare dashboard, open **Turnstile**, then **Add widget**.
2. Name it `FamDocs`.
3. **Hostnames**: enter only your production domain, for example `famdocs.example.com`. Do not leave this open to any hostname. Do not add `localhost` to this widget. If you need a local test widget, create a separate one.
4. **Widget mode**: choose **Managed**.
5. Click **Create**. Copy the **Site Key** into `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, and the **Secret Key** into `TURNSTILE_SECRET_KEY`.

If the captcha fails with a message about the hostname, the domain you are visiting is not in the widget's hostname list.

## 6. Google login (optional)

Skip this step if you only want email login. The Google button is then hidden.

1. Go to `https://console.cloud.google.com` and create a project.
2. Open **APIs & Services**, then **OAuth consent screen**. Fill in the app name and your support email. Choose **External**. While the app is in testing mode, add your own Google account as a test user.
3. Open **Credentials**, then **Create credentials**, then **OAuth client ID**. Choose **Web application**.
4. **Authorized JavaScript origins**: add `https://<your-domain>`.
5. **Authorized redirect URIs**: add `https://<your-domain>/api/auth/callback/google`.
6. Click **Create**. Copy the **Client ID** into `GOOGLE_CLIENT_ID`, and the **Client secret** into `GOOGLE_CLIENT_SECRET`.

## 7. APP_URL (your final domain)

`APP_URL` is your public address, for example:

```
https://famdocs.example.com
```

Rules:

- No slash at the end.
- Required in production. On Vercel it falls back to the project production domain; anywhere else the app refuses to start without it (otherwise links in emails could use the address of whoever sent the request).
- Self-hosting (not Vercel): put the app behind a reverse proxy that **overwrites** `X-Forwarded-For` with the real client IP. Otherwise sign-in rate limits can be bypassed.
- It sets the **passkey domain**. If you change `APP_URL` later, every existing passkey stops working.

Decide your final domain **before** users register passkeys. If you have no custom domain yet, use the Vercel address (for example `https://your-project.vercel.app`) and keep it.

## 8. Deploy on Vercel

1. Click the **Deploy with Vercel** button in the project README. Or in Vercel, click **Add New**, then **Project**, and import your fork.
2. Paste each environment variable from the table in step 0. Use the values you collected in steps 2 to 7.
3. For each variable, tick **Production** and **Preview**. If Vercel shows a **Build** option, tick it too. Migrations need `DATABASE_URL` during the build.
4. Click **Deploy** and wait a few minutes. Production builds run the database migration first, then build the app. Preview builds skip migrations, so give Preview its own database (never the production one) and keep Vercel "Git Fork Protection" on.

Notes:

- The daily job (`/api/cron/daily`) runs once a day at 01:00 UTC (08:00 WIB). Vercel sends `CRON_SECRET` automatically. You do not need to do anything. The same job also runs data retention: it deletes audit logs older than 365 days, expired invitations, expired sessions, abandoned uploads, and persons removed more than 30 days ago.
- Leave `ALLOW_PUBLIC_SIGNUP` unset. Then only invited people can join.

If the build fails, see the troubleshooting table in step 12.

## 9. Create the first owner

The **first account that signs up becomes the owner** of the whole instance.

1. Open your app address right after the deploy finishes.
2. Click the sign-up page and create your account. Do this **before** you share the link with anyone.
3. Open the verification email and click the link within 1 hour. If it expired or never arrived, resend it from **Settings** (Resend from step 4 must work first).
4. Afterward, sign-up is by invitation only. New people need an invitation from a family admin.
5. If the instance owner deletes their account, the oldest remaining account becomes the instance owner.

## 10. Vault and recovery kit

Your login password and your vault passphrase are different things.

1. On your first login, you create a **vault passphrase**. It protects your documents. Use a long passphrase you will remember.
2. The app shows a **recovery key** once. Download or print the **recovery kit** immediately.
3. Store the recovery kit offline, for example in a safe, or in a password manager.
4. Enable **2FA (TOTP)** and add a **passkey** in your settings.

Important: nobody can recover your data if you lose **both** the passphrase and the recovery key. This includes the admin and the developers. This is how the encryption is designed.

## 11. Updates and backups

**Updates:**

1. On GitHub, open your fork and click **Sync fork**.
2. Vercel redeploys automatically. The build runs migrations again, so database changes apply by themselves.

**Privacy policy changes:**

1. Edit `docs/legal/PRIVACY.md` and `docs/legal/PRIVACY.id.md` in your fork.
2. In `src/lib/signup.ts`, change `PDP_CONSENT_VERSION` to a new value, for example today's date. Do this only for material changes.
3. Deploy. Every user must accept the new version before using the app.

The privacy features need no new environment variables.

**Backups:**

- Neon keeps point-in-time restore. The free plan has a limited history window.
- R2 stores only ciphertext. Files are useless without your keys.
- The **recovery kit** is what makes a restored backup usable. Keep it safe.

## 12. Troubleshooting

| Symptom | Likely cause | What to do |
|---|---|---|
| Build fails with `Invalid environment variables` | A required variable is missing or too short. The message lists which one | Fix that variable in Vercel, then redeploy |
| Build fails during `migrate` | The pooled connection string does not work for migrations | Set `DATABASE_URL` to the **unpooled** Neon string, then redeploy |
| Upload fails with a CORS error | The R2 CORS origin does not match your address exactly | Check scheme, host, and no trailing slash in the R2 CORS JSON |
| Captcha fails | Your domain is not in the Turnstile hostname list | Add the production domain to the Turnstile widget |
| Invitation email does not arrive | The sender domain is not verified in Resend, or `EMAIL_FROM` uses the testing sender `onboarding@resend.dev` (it only delivers to your own Resend account address). The invite dialog says why sending failed | Finish the DNS verification in step 4 and set `EMAIL_FROM` to an address on that domain, without quotes, then Redeploy. Check the server logs (Vercel → Logs) for `[email] Resend failed <status> <name>`. Meanwhile copy the link from the dialog and send it yourself. **Resend** in the Invitations tab issues a fresh 7-day link (also for expired ones) and mails it again |
| Verification email does not arrive, or the link expired | Resend is not set up, or more than 1 hour passed | Fix Resend (step 4), then resend the link from **Settings** |
| Accepting an invitation shows `EMAIL_UNVERIFIED` | The invited account has not verified its email | Verify the email (resend from **Settings**), then open the invitation link again |
| No reminder emails | The account email is unverified, or email is turned off in Settings | Verify the email and check notifications in **Settings** |
| Passkey fails after changing the domain | `APP_URL` changed, so the passkey domain changed | Change `APP_URL` back. Existing passkeys work only with the original domain |
| Cannot unlock vault | Wrong passphrase | Use the recovery key to set a new passphrase |

If you are stuck, open an issue on GitHub. Do not post passphrases, recovery keys, or secrets in issues. For security problems, see [SECURITY.md](../SECURITY.md).
