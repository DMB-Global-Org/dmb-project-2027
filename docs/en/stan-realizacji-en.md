> Translation of `docs/pl/stan-realizacji.md`. The Polish version is binding.

# dMb Projekt 2027 – implementation status of the scope for 30.11.2026

Status as of 29.12.2026. Implementation plan: accounts (3 methods), account administration, promotion to Platinum with a detached schema, organizational mailing; marketing mailing out of scope (decision 78).

## Done and deployed to production

| Area | Contents | Decisions |
| --- | --- | --- |
| Foundation | integration tests on a real Postgres, CI, organization schemas `org_*` and their migration track, organization registry | 77 |
| Permissions | the `can()` engine (matrix as data) with a test for every cell, relation facts (`RelationLoader`) | 64, 70, 71, 79, 81 |
| Login | own implementation: passwords (scrypt), server-side sessions, `__Host-sid` cookie, login attempt limiting, first SuperAdministrator | 63, 80 |
| Invitations and registration | 72 h link, shown once, Partner/Platinum kinds, atomic registration, Partner number (6–12 digits), automatic login | 68, 69, 72–76, 82 |
| Mail | outbox with retries, MailerSend adapter, PL/DE/EN templates | 67, 83 |
| Account administration | profile and consents, activation/deactivation, role, status, data editing, structure list, revoking invitations | 73, 85 |
| Structure | changing the sponsor, removal from the structure, lock on tree changes | 71, 72, 79, 86 |
| Promotion to Platinum | moving the organization to its own schema in one transaction, marker for the upline, Platinum of a Platinum | 64, 77, 87 |
| Organizational mailing | recipients by role and reach, language versions, history with delivery | 67, 78, 88 |
| Frontend | login, registration from a link, profile, structure, account details with actions, invitations, mailing, PL/DE/EN, light and dark theme (navy and gold) | 84 |
| Deployment | `production` branch, domain `project2027.dmbglobal.pl`, versions in the header | 89 |
| Backup | manual `db:backup` (zip in `backend/_backup/`) and `db:restore` with host confirmation | 90 |
| Smoke test | steps 1–2 in production (02.12), steps 3–4 with promotion to Platinum on a local copy of production (08.12); IP address in the log fixed (`TRUST_PROXY_HOPS=4`), `__Host-sid` cookie with `HttpOnly`, `Secure`, `SameSite=Lax` | 89 |
| Emerald and Diamond | qualifications above Platinum only for heads of organizations, Platinum permissions, change without a new organization, Platinum, Emerald and Diamond badges in the structure | 123 |
| Flag “Is an Administrator” | Amway qualification is only General…Platinum; the flag is set by the SuperAdministrator (anywhere) and a Platinum (in their organization), Administrator permissions in the downline of the account with the flag, log entry; former Administrators got the flag through a migration | 122 |
| Country of the Partner number | chosen from the countries of the organization's SLOS/CLOS group (Poland's group: 13 countries), checked at registration and when a SuperAdministrator corrects the number | 92 |
| Translations | test of matching keys and placeholders in `messages/{pl,de,en}.json` in CI; review of the DE and EN interface and e-mails, naming and the application name | 93 |
| Documentation | `docs/pl/` (binding) with translations in `docs/en/` and `docs/de/` | – |

## Ready, awaiting deployment

| Area | Contents | Decisions |
| --- | --- | --- |
| Country list | entries "PL - Poland" in the interface language, ordered by code | 94 |
| Activation | only after the profile is completed (also reactivation and activating a Platinum), hint on the account screen | 95 |
| Structure import from Amway | import screen with preview, accounts without password, sending the link to set a password (7 days), password page | 96 |
| Import: PL and EN files, SLOS/CLOS countries, the person the import is made for | Polish and English headers, rows from the countries of the organization's group, skipping the first row with the anchor's number, hint about the file language | 98, 99 |
| Import report, warning at promotion | card with the result and the skipped people, counts of the skipped by reason in the log, warning in the promotion dialog | 100 |
| Import waiting room and placement automaton | people with a missing or used e-mail in the waiting room, invitation link, placement in the remembered spot at registration | 101 |
| Two-factor authentication, stage 1 | e-mail code after the password, recovery codes, trusted devices (30 days), reset of someone else's 2FA, recommendation window, “Security” section in the profile; migration 0016 | 124 |
| Password reset | “I forgot my password” on the login page, a link for one hour, e-mail after the change; migration 0017 | 125 |
| Two-factor authentication, stage 2 | passkeys (WebAuthn): sign-in without a password, second factor, list in the profile, turning the e-mail code off; migration 0018; set `WEBAUTHN_RP_ID` on Render before deployment | 126 |
| Two-factor authentication, stage 3 | TOTP app with a QR code, encrypted secrets; migrations 0019–0020; set `TOTP_ENCRYPTION_KEY` on Render before deployment | 127 |
| Order of signing in | passkey by default in a known browser; after the password the app, e-mail and recovery code in turn | 128 |

## Cut or postponed

- Method 3 of creating accounts (manual creation by an authorized person), QR code (only the link exists), interactive tree (an indented list exists).
- Password reset by e-mail (decision 80), phone verification, e-mail verification.
- Marketing mailing, Contacts, Consents (texts and versions), materials repository (decision 78).
- Ideas analysed for the future (e.g. deleting a person with their whole substructure): `docs/en/pomysly-na-przyszlosc-en.md`.

## Left until 30.11

- Administrator without a Partner number (decision 97; after decision 122 this is an account with the Administrator flag and the qualification “General”): the decision is written down, there is no code yet; how the account is created and the effect of the missing number on mailing, log and views are open.
- Decisions and items from the "Open items" section in `docs/en/ustalenia-i-kontekst-en.md`, including approval of the working assumptions of decisions 82–89.
- Outside the code: database backups in Supabase (own manual backup: `db:backup`, decision 90), protection of the `production` branch.

## Quality

- Backend: about 273 unit tests and 250 integration tests (Vitest, real Postgres), e2e, lint (oxlint), `db:check`.
- Frontend: translation consistency test (`pnpm --filter frontend test`, Node test runner); otherwise checked manually in the browser at every stage.
