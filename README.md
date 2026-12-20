# Wren

Small, fast, self-hosted team webmail. Shared mailboxes, roles, send-as, and an audit log, on
top of any SMTP server or [Resend](https://resend.com). Runs on **Cloudflare Workers** or with
**Docker Compose** on any VPS, from one codebase.

[![CI](https://github.com/braidenhxyz/wren-mail/actions/workflows/ci.yml/badge.svg)](https://github.com/braidenhxyz/wren-mail/actions/workflows/ci.yml)
[![Docker image](https://github.com/braidenhxyz/wren-mail/actions/workflows/docker.yml/badge.svg)](https://github.com/braidenhxyz/wren-mail/pkgs/container/wren-mail)
[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/braidenhxyz/wren-mail)

- **Shared mailboxes** like `support@` and `sales@`, with per-member **Read**, **Send as** and
  **Manage** permissions, enforced on the server.
- **Send as** any mailbox you're allowed to, with per-mailbox signatures and an optional
  "Taylor Brooks (Support)" sender name. Everyone can see who on the team sent what.
- **Admin, manager and user roles.** Managers run the mailboxes they're assigned; admins run
  everything.
- **Audit log** of every send, permission change, sign-in and admin action.
- **Safe HTML email**: sanitized, sandboxed, and remote images (tracking pixels) blocked until
  you choose to load them.
- **Any mail provider**: Resend or SMTP to send; Resend webhooks, Cloudflare Email Routing or
  IMAP to receive.

## Contents

- [Choose a hosting path](#choose-a-hosting-path)
- [Docker Compose (any VPS)](#docker-compose-any-vps)
- [Cloudflare Workers](#cloudflare-workers)
- [After installing: first steps](#after-installing-first-steps)
- [How mail gets in and out](#how-mail-gets-in-and-out)
- [Configuration](#configuration)
- [Roles and permissions](#roles-and-permissions)
- [Security](#security)
- [Development](#development)

## Choose a hosting path

|                           | Docker Compose                       | Cloudflare Workers                                            |
| ------------------------- | ------------------------------------ | ------------------------------------------------------------- |
| You manage                | a small VPS (1 vCPU, 512 MB is fine) | nothing: no servers                                           |
| Cost                      | your VPS                             | Workers Paid plan ($5/month) + D1/R2 usage                    |
| Database / files          | SQLite + attachments on a volume     | D1 + R2                                                       |
| Send with Resend          | ✅                                   | ✅                                                            |
| Send with SMTP            | ✅ any port, TLS / STARTTLS          | ✅ implicit TLS on port 465 only ([why](#smtp-on-cloudflare)) |
| Receive via Resend        | ✅                                   | ✅                                                            |
| Receive via Email Routing | –                                    | ✅ (domain on Cloudflare DNS)                                 |
| Receive via IMAP          | ✅                                   | ❌ (Workers can't hold IMAP connections)                      |

Not sure? If you already use Cloudflare for your domain, pick Cloudflare. If you want to pull
mail from an existing mailbox over IMAP, pick Docker.

## Docker Compose (any VPS)

You need a Linux server with [Docker](https://docs.docker.com/engine/install/) installed.

**1. Get the two files.**

```bash
mkdir wren && cd wren
curl -fsSLO https://raw.githubusercontent.com/braidenhxyz/wren-mail/main/docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/braidenhxyz/wren-mail/main/.env.example -o .env
```

**2. Start it.**

```bash
docker compose up -d
```

The image (`ghcr.io/braidenhxyz/wren-mail`, amd64 and arm64) is pulled, database migrations run
automatically, and Wren listens on port `8787`.

**3. Find your setup token.** On first start Wren prints a one-time token that protects the
setup page, so a stranger can't create the first admin before you do.

```bash
docker compose logs wren | grep -A2 "setup token"
```

**4. Open `http://your-server:8787`**, paste the token, and create your admin account.

### Put it behind HTTPS

Always serve Wren over HTTPS on the internet. With [Caddy](https://caddyserver.com) this is two
lines; Caddy gets the certificate for you:

```caddy
mail.example.com {
	reverse_proxy localhost:8787
}
```

Then set these in `.env` and run `docker compose up -d` again:

```bash
APP_URL=https://mail.example.com
TRUST_PROXY=true
```

### Back up

Everything lives in the `wren-data` volume: the SQLite database, attachments, and
`secret.key` (unless you set `WREN_SECRET_KEY`). **Back up the secret key**: without it, saved
mail provider passwords can't be decrypted.

```bash
docker compose stop
docker run --rm -v wren_wren-data:/data -v "$PWD":/backup busybox tar czf /backup/wren-backup.tgz -C /data .
docker compose start
```

### Update

```bash
docker compose pull && docker compose up -d
```

Migrations run on startup. Pin a version instead of `latest` with
`image: ghcr.io/braidenhxyz/wren-mail:0.1` if you prefer to update deliberately.

## Cloudflare Workers

Wren runs as one Worker: the API and background jobs in the Worker, the web app as static
assets, mail in **D1** (database) and **R2** (attachments).

> **You need the Workers Paid plan ($5/month).** The free plan allows 10 ms of CPU per
> request. Secure password hashing alone takes longer than that, so sign-in would fail.

### One-click deploy

1. Click **[Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/braidenhxyz/wren-mail)**.
2. Sign in to Cloudflare and connect GitHub when asked. Cloudflare copies Wren into a repository
   of your own and creates the D1 database and R2 bucket for you.
3. When asked for **`WREN_SECRET_KEY`**, paste 32 or more random characters and keep a copy
   somewhere safe. You can generate one with `openssl rand -base64 32`, or use a password
   manager's generator.
4. Wait for the build and deploy to finish. Database migrations run as part of the deploy.
5. Find your one-time setup token: in the Cloudflare dashboard go to **Workers & Pages →
   wren-mail → Logs**, open your Worker's URL once, and look for the line
   `No users yet. Open the app and use this one-time setup token…`.
6. Open the Worker's URL (`https://wren-mail.<your-subdomain>.workers.dev`), paste the token,
   and create your admin account.

### Manual deploy, step by step

**1. Install the tools.** You need [Node.js](https://nodejs.org) 22.19 or newer, and pnpm:

```bash
corepack enable
```

**2. Get the code and dependencies.**

```bash
git clone https://github.com/braidenhxyz/wren-mail.git
cd wren-mail
pnpm install
```

**3. Sign in to Cloudflare.**

```bash
npx wrangler login
```

**4. Create the database and the bucket.**

```bash
npx wrangler d1 create wren
```

It prints a `database_id`. Open `wrangler.toml` and add it under `[[d1_databases]]`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "wren"
database_id = "paste-the-id-here"
migrations_dir = "migrations"
```

Then create the bucket:

```bash
npx wrangler r2 bucket create wren-mail
```

**5. Set the secrets.** The first one encrypts saved mail credentials; keep a copy. The second
is the setup token you'll type on first visit, so you don't need to look in the logs.

```bash
npx wrangler secret put WREN_SECRET_KEY
```

```bash
npx wrangler secret put WREN_SETUP_TOKEN
```

**6. Deploy.** This builds the web app, applies database migrations and deploys:

```bash
pnpm deploy:cf
```

**7. Open the URL it prints** and create your admin account with the setup token.

To use your own domain, add a [custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
to the Worker in the dashboard, and set `APP_URL` under `[vars]` in `wrangler.toml`.

To update later: `git pull && pnpm install && pnpm deploy:cf`.

### Receive mail with Email Routing

If your domain's DNS is on Cloudflare, mail can go straight to the Worker:

1. Dashboard → your domain → **Email → Email Routing**, and enable it (Cloudflare adds the MX
   records).
2. Under **Routing rules**, either add a rule per address (`support@example.com` → **Send to a
   Worker** → `wren-mail`), or set the **Catch-all** to send to `wren-mail`.
3. In Wren, make sure a mailbox exists for each address. Mail for unknown addresses is bounced.

### SMTP on Cloudflare

Workers can open TCP connections, so SMTP works, with limits:

- **Port 465 (implicit TLS) only.** On Workers, STARTTLS can't be enforced: if a server (or
  someone in between) doesn't offer it, the connection would continue unencrypted and expose
  your password. Wren refuses rather than risk that. Gmail, Microsoft 365, Amazon SES,
  Postmark, Mailgun, Brevo, Fastmail and most providers support port 465.
- Port 25 is blocked by Cloudflare, as are private and Cloudflare IP addresses.

[Resend](https://resend.com) avoids all of this and is the easiest option on Cloudflare.

## After installing: first steps

1. **Settings → Mail providers**: add Resend (an API key) or an SMTP server, and click
   **Test**. The first provider becomes the default.
2. **Settings → Inbound mail**: set up how mail arrives (Resend webhook, IMAP, or Email
   Routing on Cloudflare).
3. **Settings → Users**: add your teammates. Each gets a personal mailbox at their email
   address.
4. **Settings → Shared mailboxes**: create `support@` and friends, then add members.
5. Optional: **Settings → Domains** to send a whole domain through a specific provider.

## How mail gets in and out

**Sending.** Each mailbox sends with its own provider if set, otherwise its domain's, otherwise
the default. Every send is stored in Sent and recorded in the audit log, including failures.

**Receiving.** Every source hands Wren the raw message; Wren delivers it to the mailbox whose
address matches a recipient (case and `+tags` ignored), threads it with
`In-Reply-To`/`References`, and keeps attachments and the original `.eml`. Redelivered mail is
recognised and stored once.

| Source                         | Setup                                                                                                                                                                                                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Resend**                     | In Resend, enable receiving for your domain and add a webhook for `email.received` pointing to `https://your-wren/api/webhooks/resend`. In Wren (Settings → Inbound mail) paste the webhook signing secret and pick which Resend provider's API key to use. |
| **Email Routing** (Cloudflare) | See [Receive mail with Email Routing](#receive-mail-with-email-routing).                                                                                                                                                                                    |
| **IMAP** (Docker)              | Settings → Inbound mail → Add IMAP account. Read-only: Wren copies new mail every minute and never deletes or flags anything on the server. The first check imports the 50 newest messages.                                                                 |

## Configuration

### Docker / Node

All optional. See [`.env.example`](.env.example) for details.

| Variable                     | Default                           | Purpose                                          |
| ---------------------------- | --------------------------------- | ------------------------------------------------ |
| `APP_URL`                    | from the request                  | Public URL. Set it when behind HTTPS.            |
| `WREN_SECRET_KEY`            | generated into `/data/secret.key` | Encrypts saved credentials. 32+ characters.      |
| `TRUST_PROXY`                | `false`                           | Trust `X-Forwarded-For` from your reverse proxy. |
| `WREN_SETUP_TOKEN`           | generated and logged              | Fixed first-run setup token.                     |
| `PORT`, `HOST`               | `8787`, `0.0.0.0`                 | Where the server listens.                        |
| `DATA_DIR`                   | `/data`                           | Database, attachments, secret key.               |
| `DATABASE_URL`               | `file:$DATA_DIR/wren.db`          | libsql/SQLite URL.                               |
| `SCHEDULER_INTERVAL_SECONDS` | `60`                              | How often IMAP polling and cleanup run.          |

### Cloudflare

| Name                     | Kind                   | Purpose                                     |
| ------------------------ | ---------------------- | ------------------------------------------- |
| `WREN_SECRET_KEY`        | secret, **required**   | Encrypts saved credentials. 32+ characters. |
| `WREN_SETUP_TOKEN`       | secret, optional       | Fixed first-run setup token.                |
| `APP_URL`                | var in `wrangler.toml` | Public URL when using a custom domain.      |
| `DB`, `BUCKET`, `ASSETS` | bindings               | D1, R2 and the web app, in `wrangler.toml`. |

Mail providers, inbound sources, users and mailboxes are configured in the app, not in the
environment.

## Roles and permissions

| Role        | Can                                                                                                                                                                                                                                                                                    |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **User**    | Use their personal mailbox, and the shared mailboxes they're a member of.                                                                                                                                                                                                              |
| **Manager** | Everything a user can, plus run the shared mailboxes where they have Manage: add and change members (but not grant Manage, change other managers, or change themselves), folders and signatures, and see those mailboxes' audit log.                                                   |
| **Admin**   | Everything: users and roles, shared mailboxes, domains, mail providers, inbound sources, the full audit log. Admins manage every shared mailbox, but read or send from one only after adding themselves as a member (which is audited), and never see other users' personal mailboxes. |

Per-mailbox permissions: **Read** (see and organize mail), **Send as** (send from the address),
**Manage** (members, folders, signature). Every check happens on the server; the interface only
hides what you can't do.

## Security

- **Credentials at rest**: provider API keys and passwords are encrypted with AES-256-GCM using
  a key derived (HKDF) from `WREN_SECRET_KEY`, and each value is bound to its row. They're never
  sent back to the browser.
- **Passwords**: PBKDF2-SHA256 with a per-user salt (100,000 iterations, the Workers maximum),
  plus per-account and per-IP sign-in rate limits. Hashes record their parameters so they can be
  strengthened later; existing passwords upgrade at next sign-in.
- **Sessions**: random 256-bit tokens in `HttpOnly`, `SameSite=Lax` (and `Secure` over HTTPS)
  cookies; only a hash is stored. Disabling a user or resetting their password signs them out
  everywhere.
- **CSRF**: every write requires a custom header and a same-site `Origin`.
- **First run**: creating the first admin requires a one-time token from the server logs (or
  `WREN_SETUP_TOKEN`).
- **HTML email**: sanitized with DOMPurify, rendered in a sandboxed iframe with scripts disabled
  and a strict Content-Security-Policy. Remote images are blocked until you click
  **Load images**, so senders can't track opens. Attachments always download (only PNG, JPEG, GIF
  and WebP can display inline), with `nosniff` and a sandboxing CSP.
- **Mail headers**: line breaks in subjects or names are rejected (no header injection), and
  you can only send from mailboxes you have Send as on.
- **Webhooks**: Resend webhooks are verified (Svix signatures, 5-minute replay window).
- **Audit log**: append-only; there is no API to edit or delete entries.

Found a vulnerability? Please report it privately through
[GitHub security advisories](https://github.com/braidenhxyz/wren-mail/security/advisories/new)
rather than a public issue.

## Development

Requirements: Node.js 22 (22.19+ for Wrangler) and pnpm (`corepack enable`).

```bash
pnpm install
pnpm db:seed      # demo users, shared mailboxes and mail (password in src/runtimes/node/seed.ts)
pnpm dev          # API on :8787, web app on http://localhost:5173
```

```bash
pnpm test         # unit and integration tests (real SMTP round-trips, webhooks, IMAP, sanitizer)
pnpm typecheck    # Node and Workers
pnpm lint
pnpm dev:cf       # the Cloudflare Worker locally, with local D1 and R2
```

Test Email Routing locally while `pnpm dev:cf` runs:

```bash
curl -X POST 'http://localhost:8787/cdn-cgi/local/email?from=pat@example.com&to=support@example.com' --data-binary @message.eml
```

### Layout

```
src/
  server/            runtime-agnostic app: Hono routes, services, schema, mail handling
  runtimes/node/     Docker: libsql, local files, nodemailer, IMAP, interval scheduler
  runtimes/cloudflare/  Workers: D1, R2, SMTP over sockets, cron and email handlers
  web/               React app (Vite + Tailwind)
  shared/            types shared by the API and the web app
migrations/          SQL migrations for both D1 and SQLite
tests/               Vitest suites
```

App code only depends on the small `Platform` interface in `src/server/platform.ts`; each
runtime provides the database, file storage, SMTP/IMAP clients and scheduling. Schema changes:
edit `src/server/db/schema.ts`, then `pnpm db:generate`.

## License

[AGPL-3.0](LICENSE). If you run a modified Wren for others over a network, you must offer them
your source code.
