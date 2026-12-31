> Translation of `docs/pl/wdrozenie.md`. The Polish version is binding.

# dMb Projekt 2027 – deployment and environments

Status as of 31.12.2026. Decisions: 77 (organization schemas), 83 (mail), 84 and 89 (frontend, branches, addresses).

## Environments and addresses

| Element | Service | Address / notes |
| --- | --- | --- |
| Frontend | Vercel, project `dmb-project-2027` (Root Directory `frontend`) | https://project2027.dmbglobal.pl (old: https://dmb-project-2027.vercel.app) |
| Backend | Render, service `dmb-backend` (Frankfurt, free plan: sleeps after about 15 min) | https://dmb-backend-6fxq.onrender.com |
| Database | Supabase Postgres | pooler 6543 (application), session connection 5432 (migrations); only the `app` and `org_*` schemas |
| Mail | MailerSend, account "dMb Global Dev" | domain `dmbglobal.pl`, sender `project2027@dmbglobal.pl`; paid Hobby plan (limit of 10,000 messages, API: 120 sends/min; since 14.12.2026) |
| CI and migrations | GitHub Actions | `ci.yml`, `db-migrate.yml`; the GitHub environment `production` holds the secret `DATABASE_DIRECT_URL` |

## Branches

- `production`: the production branch. A push here runs CI, the migrations of the production database (`db-migrate.yml`) and the deployments of Render (after green CI, `autoDeployTrigger: checksPass`) and Vercel.
- `main`: the integration branch; deploys nothing (CI also runs here and on every PR).
- Code goes from `main` to `production` as a deliberate step (merge/PR). Migration and code do not go live atomically, so migrations must be additive (decision 89).

## Environment variables

**Render (backend, runtime):**

| Variable | Value / meaning |
| --- | --- |
| `DATABASE_URL` | Supabase pooler (6543) |
| `APP_BASE_URL` | `https://project2027.dmbglobal.pl`, without a trailing slash; links in e-mails are built from it |
| `WEBAUTHN_RP_ID` | `dmbglobal.pl`: the domain of passkeys; set it before the first deployment of passkeys and never change it (a change makes every key useless) |
| `TOTP_ENCRYPTION_KEY` | 32 random bytes in base64 (`openssl rand -base64 32`) that encrypt authenticator secrets; keep a copy in a password manager and never change it. Without it production offers no apps |
| `TRUST_PROXY_HOPS` | `4` (Vercel, Cloudflare and Render in front of the application; checked 08.12.2026); set manually in Environment, the Blueprint does not offer it |
| `CORS_ORIGINS`, `CORS_ORIGIN_PATTERN` | frontend address and the pattern of Vercel previews; in production the browser talks through the rewrite, so CORS is not critical |
| `MAIL_DRIVER` | `mailersend` (default `console`: the message only goes to the log) |
| `MAILERSEND_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` | the "Sending access" token is created by the owner and entered only in Render; sender `project2027@dmbglobal.pl` |
| `SESSION_TTL_DAYS`, `MAIL_DISPATCH_INTERVAL_MS` | optional (defaults 14 days and 10 s) |

**Vercel (frontend):** `API_URL` = the backend address on Render (server-only, without `NEXT_PUBLIC_`). It is written into the `/api/graphql` rewrite at build time, so after a change the frontend has to be rebuilt (redeploy without cache). It must be listed in `turbo.json` (`env` of the `build` task), otherwise Turborepo filters it out and the rewrite goes to `localhost`.

**GitHub:** the secret `DATABASE_DIRECT_URL` in the `production` environment; that environment must allow the `production` branch.

## Deployment procedure

1. Changes enter `main` through a PR (green CI). The owner bumps the versions in `package.json` with a "Bump version" commit.
2. When `main` is to become production: merge/PR `main` → `production`. The Render and Vercel deployments and the migrations start on their own.
3. Check: the "DB migrate" workflow is green, Render is "Live", Vercel is "Ready", and the page header shows the expected `wersja [frontend] | [backend]`.
4. Test without a password: `curl -s -H 'content-type: application/json' -d '{"query":"{viewer{id} version}"}' https://project2027.dmbglobal.pl/api/graphql` should return `viewer: null` and the backend version.

## First launch (once)

1. First SuperAdministrator: on Render in the Shell `SUPERADMIN_EMAIL=... SUPERADMIN_PASSWORD=... pnpm --filter backend create-superadmin` (idempotent, `--reset-password` sets a new password). From this computer it is convenient through `create-superadmin:file`: `backend/.env.superadmin` (only `SUPERADMIN_EMAIL` and `SUPERADMIN_PASSWORD`) and `backend/.env.production.local` (`DATABASE_URL`, `MAIL_FROM_EMAIL`, `MAILERSEND_API_KEY` of production); both outside git.
2. Organization schemas are created when the first Platinum registers (a link of the "Platinum" kind is issued by the SuperAdministrator); their migrations are applied by the organization runner, and after deployments by `db:migrate:all`.

## Deploying stage 1 of contacts and customers

`db-migrate.yml` runs migrations 0021–0030 and organization migration 0008; there are no new environment variables. `APP_BASE_URL` now also goes into QR codes and into the links of e-mails to people on record, so it must be the final address before any code is printed.

**Gap during the deployment:** the new frontend asks for the field `guestLocked`, which the old backend does not know. Vercel usually finishes before Render (which waits for CI and the migrations), so for a few minutes the application may show that the server cannot be reached. Deploy outside working hours and check that Render is "Live".

**Before deployment:** consent and message wording reviewed by a lawyer (drafts: `docs/en/projekty-tresci-zgod-en.md`); the owner's consent to start sending.

**After deployment**, in this order (without the first two steps the form and the records do not work and nothing is sent):

1. The SuperAdministrator saves the company details in "Contact settings".
2. Publishes five texts in PL, DE and EN: terms of use, data processing notice, two marketing consents and the rules for Partners.
3. Reviews the three e-mail messages (without saving, the built-in drafts go out) and sends tests to themselves.
4. Smoke test with own addresses: a Partner accepts the rules, creates a QR code, fills in the form in a private window, opens the link from the e-mail, asks for a link at `/my`, deletes the test data.
5. Guest mode on a phone: lock, an attempt to open `/contacts`, unlocking with password and passkey.

**Removing unconfirmed entries** runs in the backend: a minute after start and then hourly. On Render's free plan only while the service is awake, so it may be late. The limits on form submissions and link requests live in process memory (a restart resets them) and depend on a correct `TRUST_PROXY_HOPS`.

**Backups and anonymization:** a database backup contains the people's keys (`app.contact_keys`). Restoring an older backup brings back data of people deleted later, who must be deleted again; so do not keep old backups.

**Local test with a phone:** `APP_BASE_URL=http://<computer address>:3000` in the backend env and `DEV_ALLOWED_ORIGINS=<computer address>` in `frontend/.env.local`; passkeys do not work then (they need a domain or `localhost`). Put `localhost` back afterwards.

## Smoke test on production (about 10 minutes)

1. SuperAdministrator login.
2. Invitation of a Platinum with the e-mail sent (to your own test address), registration from the link in a private window, completing the profile (the SuperAdministrator gets the "profile completed" e-mail), activation by the SuperAdministrator.
3. The Platinum invites a Partner (link to copy), the Partner registers and completes the profile, the Platinum activates them and changes the role.
4. Changing the sponsor, organizational mailing to one person, and finally, optionally, promotion to Platinum (detaching the organization).
5. In DevTools the cookie `__Host-sid` with `HttpOnly`, `Secure`, `SameSite=Lax` (also in Safari); in the audit (`app.audit_log`) the `ip` column shows the real address.

## Backup and restore (decision 90)

- **Backup:** `pnpm --filter backend db:backup` writes `backend/_backup/<server>-<port>-<ref>-<database>_<YYYY-MM-DD>_<HH-MM-SS>.zip` (SQL dump of the `app`, `drizzle`, `org_*` schemas). It uses `DATABASE_DIRECT_URL` (5432); `--url-env=NAME` points to another variable. The folder is in `.gitignore`.
- **Requirements:** `pg_dump` and `psql` in a version not lower than the server (`brew install libpq`; the script also looks in `/opt/homebrew/opt/libpq/bin`), `zip` and `unzip` from the system.
- **Restore:** `pnpm --filter backend db:restore [file.zip]` (without a file: the newest backup). The script shows the target host and requires typing it (or `--confirm-host=HOST`), then loads everything in one transaction and overwrites the tables from the backup. With many `org_*` schemas the transaction may exceed the server's `max_locks_per_transaction` ("out of shared memory"): then raise that parameter or use `--no-transaction` (without atomicity). On production only deliberately; try things out on a local database (`docker compose up -d --wait`, `--url-env=DATABASE_URL_TEST`).
- **Confirmation:** type the `host:port` of the target database (e.g. `localhost:5435`), not the host name alone.
- **`--wipe`:** before loading the backup it drops all application schemas (`app`, `drizzle`, `org_*`), so schemas created after the backup was taken disappear too (a true rollback of the state). Without it only the tables present in the backup are restored.
- **File check:** before connecting to the database, restore tests the whole zip (`unzip -t`, including CRC checksums). A damaged or truncated backup stops the script with no change to the database, also with `--wipe`.
- **Dump filtering:** restore skips `DROP TRIGGER IF EXISTS` from the clean-up section (Supabase rejects it when the schema does not exist yet: `--wipe`, empty database) and the `SET (pg_attver=…)` column options from dumps of the local database. Data in `COPY` blocks passes through unchanged; backup files need no editing.
- **Personal data:** the backup contains Contacts, consents and the log. Keep it locally, do not send or commit it; delete old backups.

### Production

From the repository root; the database address is only in `backend/.env.production.local`.

- **Copy:** `pnpm --filter backend db:backup:prod` (read only). The file goes to `backend/_backup/`, and its name starts with the Supabase host. Make one before every release with migrations.
- **Restore:** `pnpm --filter backend db:restore:prod _backup/<file>.zip` (path relative to `backend/`). The file has to be named, and then the database's `host:port` typed.
- **Warning:** the restore drops the application schemas and loads the copy (`--wipe`), so everything created after it is lost. If the copy was made before a release with migrations, the backend and frontend have to go back to that version too. The note on anonymization applies (data of people removed later comes back).

## Local development database (copy of production)

The persistent container `postgres-dev` (port 5435, database `dmb_dev`, volume `dmb-dev-data`) is for trials on a copy of production data. It is separate from `postgres-test` (port 5434), which the integration tests wipe. The default address of the local database is `postgres://postgres:postgres@localhost:5435/dmb_dev` (`DATABASE_URL_LOCAL`, needs no entry in `.env`).

One entry point: `pnpm local <command>` (from the root directory; decision 91). Once: `cp backend/.env.docker.example backend/.env.docker` (backend on the local database, `MAIL_DRIVER=smtp`) and `backend/.env.superadmin` with `SUPERADMIN_EMAIL` and `SUPERADMIN_PASSWORD`. You start the backend and frontend separately from the IDE (`pnpm --filter backend dev:local`, the frontend as usual with `API_URL` set to `http://localhost:8000`).

| Command | What it does |
| --- | --- |
| `pnpm local up` | starts the `postgres-dev` container; when the database is empty, runs `pull` |
| `pnpm local pull` | fetches production (read-only, address from `.env.production.local`) into `_backup/prod/` and loads it locally, replacing the local data |
| `pnpm local snap [name]` | snapshot of the local database into `_backup/local/` |
| `pnpm local restore [name]` | back to a snapshot (without a name: the last one) |
| `pnpm local 2fa-off` | turns 2FA off for all accounts of the local database (copy of production) |
| `pnpm local reset` | back to the last copy of production |
| `pnpm local migrate` | migrations of the current branch on the local database |
| `pnpm local empty` | structure without data (wipe, migrations) and the SuperAdministrator from `.env.superadmin` |
| `pnpm local down` / `nuke` | stop (data stays) / remove the volume and all copies from the disk |

The commands write only to `localhost:5435`, without asking to confirm the host. The older scripts (`db:backup`, `db:restore:local` etc.) still work.

Access to the local database from an SQL client (DataGrip in the IDE etc.): host `localhost`, port `5435`, database `dmb_dev`, user `postgres`, password `postgres`, SSL off; address `postgres://postgres:postgres@localhost:5435/dmb_dev`. These are the credentials of the local container, not an application account (to log in to the application use the SuperAdministrator from `backend/.env.superadmin`). The tables are in the `app` and `org_*` schemas, so enable all schemas in the client (by default only the empty `public` is visible).

### Which env file is used (backend)

| File | Who reads it | Contents |
| --- | --- | --- |
| `backend/.env` | `pnpm dev`, `start*`, `db:migrate`, `db:generate`, `db:studio`, `db:migrate:all`, `db:backup`, `db:restore`, `create-superadmin` | **local database** (`localhost:5435/dmb_dev`); never production |
| `backend/.env.docker` | only the `*:local` commands (`dev:local`, `db:migrate:all:local`) | overlay: wins over `.env`; `PORT`, `CORS_ORIGINS`, `APP_BASE_URL`, `MAIL_DRIVER=smtp` |
| `backend/.env.production.local` | only `create-superadmin:file` and `pnpm local pull` (read) | `DATABASE_URL` (5432), `MAIL_FROM_EMAIL`, `MAILERSEND_API_KEY` of production |
| `backend/.env.superadmin` | `pnpm local empty`, `create-superadmin:file` | only `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD` |

The `.env*` files are outside Git. `.env` must not point to production: every script without the `:local` suffix (including `db:restore` with `--wipe` and the migrations) reads exactly this file. For commands on production use `--url-env` explicitly or `.env.production.local`. Mail locally: `MAIL_DRIVER=smtp` sends it to Mailpit from `docker-compose.yml` (`docker compose up -d mailpit`, inbox at `http://localhost:8025`, nothing leaves the computer); `console` only prints it in the log. Outside production the backend refuses to start with `MAIL_DRIVER=mailersend` (and with `smtp` to a machine other than the local one); deliberate real sending additionally needs `MAIL_ALLOW_REAL_SEND=true`. Production means `NODE_ENV=production` or `RENDER=true`.

Notes: never set `MAIL_DRIVER=mailersend` on a copy of production (real addresses); after testing delete the copy and, if no longer needed, the database (`docker compose down -v`). Do not run `dev:local` alongside `pnpm dev` on the same port.

## Known pitfalls

- **Wrong IP address in the log and sessions:** `TRUST_PROXY_HOPS` counts the proxies in front of the application. Too few gives Cloudflare addresses (104.22.x, 172.64–71.x, 162.158.x), one too few the Vercel address (AWS, e.g. 13.49.x). Check: log in and compare the `ip` of the newest row in `app.sessions` with your own public address. Repeat after every infrastructure change (Vercel, Render, domain).
- **Login does not work, `/api/graphql` returns 404 with `DNS_HOSTNAME_RESOLVED_PRIVATE`:** the frontend was built without `API_URL` (not set, not rebuilt or filtered out by Turborepo). Set the variable in Vercel, make sure it is in `turbo.json`, redeploy.
- **Render puts the service to sleep** after about 15 minutes without traffic: the first request takes longer, and sending e-mails (outbox) starts only after it wakes up.
- **Changing the frontend domain** invalidates sessions (the `__Host-sid` cookie is bound to the host) and requires changing `APP_BASE_URL`.
- **Build on Render:** no `corepack enable` in the build command (error `EROFS ... unlink '/usr/bin/pnpm'`); Render has its own pnpm, which switches to the version from `packageManager` by itself.
- **MailerSend limits:** Hobby plan, limit of 10,000 messages and 120 sends per minute through the API (the dispatcher sends at most about 60/min per instance); a sending error is visible in `app.notifications.last_error` (state `FAILED`). The content of a failed message is deleted, so the operation has to be repeated.
- **The outbox** sends 10 messages every 10 s, so a large mailing (1000 people) takes about 17 minutes to go out.
- **The local database does not migrate itself:** after pulling or adding a migration, run `pnpm local migrate`. Without it, features that use the new tables do not work (with migration `0010`, the structure import: pressing “Import” stopped the frontend and the backend).
