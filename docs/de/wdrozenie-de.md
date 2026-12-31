> Übersetzung von `docs/pl/wdrozenie.md`. Verbindlich ist die polnische Fassung.

# dMb Projekt 2027 – Bereitstellung und Umgebungen

Stand: 31.12.2026. Entscheidungen: 77 (Organisationsschemas), 83 (E-Mail), 84 und 89 (Frontend, Branches, Adressen).

## Umgebungen und Adressen

| Element | Dienst | Adresse / Hinweise |
| --- | --- | --- |
| Frontend | Vercel, Projekt `dmb-project-2027` (Root Directory `frontend`) | https://project2027.dmbglobal.pl (alt: https://dmb-project-2027.vercel.app) |
| Backend | Render, Dienst `dmb-backend` (Frankfurt, kostenloser Tarif: schläft nach ca. 15 min ein) | https://dmb-backend-6fxq.onrender.com |
| Datenbank | Supabase Postgres | Pooler 6543 (Anwendung), Sitzungsverbindung 5432 (Migrationen); nur die Schemas `app` und `org_*` |
| E-Mail | MailerSend, Konto „dMb Global Dev“ | Domain `dmbglobal.pl`, Absender `project2027@dmbglobal.pl`; kostenpflichtiger Hobby-Tarif (Limit von 10 000 Nachrichten, API: 120 Sendungen/min; seit 14.12.2026) |
| CI und Migrationen | GitHub Actions | `ci.yml`, `db-migrate.yml`; die GitHub-Umgebung `production` enthält das Secret `DATABASE_DIRECT_URL` |

## Branches

- `production`: der Produktions-Branch. Ein Push hierher startet die CI, die Migrationen der Produktionsdatenbank (`db-migrate.yml`) sowie die Bereitstellungen von Render (nach grüner CI, `autoDeployTrigger: checksPass`) und Vercel.
- `main`: der Integrations-Branch; stellt nichts bereit (die CI läuft auch hier und bei jedem PR).
- Code gelangt von `main` nach `production` durch einen bewussten Schritt (Merge/PR). Migration und Code gehen nicht atomar live, daher müssen Migrationen additiv sein (Entscheidung 89).

## Umgebungsvariablen

**Render (Backend, Laufzeit):**

| Variable | Wert / Bedeutung |
| --- | --- |
| `DATABASE_URL` | Supabase-Pooler (6543) |
| `APP_BASE_URL` | `https://project2027.dmbglobal.pl`, ohne Schrägstrich am Ende; daraus entstehen die Links in E-Mails |
| `WEBAUTHN_RP_ID` | `dmbglobal.pl`: Domain der Passkeys; vor dem ersten Ausrollen setzen und nie ändern (eine Änderung macht alle Passkeys unbrauchbar) |
| `TOTP_ENCRYPTION_KEY` | 32 zufällige Bytes in Base64 (`openssl rand -base64 32`), verschlüsseln die Geheimnisse der Authenticator-Apps; Kopie im Passwortmanager aufbewahren und nie ändern. Ohne sie bietet die Produktion keine Apps an |
| `TRUST_PROXY_HOPS` | `4` (Vercel, Cloudflare und Render vor der Anwendung; geprüft am 08.12.2026); wird manuell unter Environment gesetzt, das Blueprint bietet sie nicht an |
| `CORS_ORIGINS`, `CORS_ORIGIN_PATTERN` | Adresse des Frontends und Muster der Vercel-Vorschauen; in Produktion spricht der Browser über das Rewrite, daher ist CORS nicht kritisch |
| `MAIL_DRIVER` | `mailersend` (Standard `console`: Nachricht nur im Log) |
| `MAILERSEND_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` | das Token „Sending access“ erstellt der Eigentümer und trägt es ausschließlich in Render ein; Absender `project2027@dmbglobal.pl` |
| `SESSION_TTL_DAYS`, `MAIL_DISPATCH_INTERVAL_MS` | optional (Standard 14 Tage und 10 s) |

**Vercel (Frontend):** `API_URL` = Adresse des Backends auf Render (nur serverseitig, ohne `NEXT_PUBLIC_`). Sie wird beim Build in das Rewrite `/api/graphql` geschrieben, daher muss nach einer Änderung neu gebaut werden (Redeploy ohne Cache). Sie muss in `turbo.json` aufgeführt sein (`env` der Aufgabe `build`), sonst filtert Turborepo sie heraus und das Rewrite zeigt auf `localhost`.

**GitHub:** Secret `DATABASE_DIRECT_URL` in der Umgebung `production`; diese Umgebung muss den Branch `production` zulassen.

## Bereitstellungsablauf

1. Änderungen kommen per PR nach `main` (CI grün). Die Versionen in `package.json` erhöht der Eigentümer mit einem Commit „Bump version“.
2. Wenn `main` in Produktion gehen soll: Merge/PR `main` → `production`. Die Bereitstellungen von Render und Vercel sowie die Migrationen starten von selbst.
3. Prüfen: Workflow „DB migrate“ grün, Render „Live“, Vercel „Ready“, und die Kopfzeile der Seite zeigt das erwartete `wersja [frontend] | [backend]`.
4. Test ohne Passwort: `curl -s -H 'content-type: application/json' -d '{"query":"{viewer{id} version}"}' https://project2027.dmbglobal.pl/api/graphql` sollte `viewer: null` und die Backend-Version zurückgeben.

## Erster Start (einmalig)

1. Erster SuperAdministrator: auf Render in der Shell `SUPERADMIN_EMAIL=... SUPERADMIN_PASSWORD=... pnpm --filter backend create-superadmin` (idempotent, `--reset-password` setzt ein neues Passwort). Von diesem Rechner aus bequem über `create-superadmin:file`: `backend/.env.superadmin` (nur `SUPERADMIN_EMAIL` und `SUPERADMIN_PASSWORD`) und `backend/.env.production.local` (`DATABASE_URL`, `MAIL_FROM_EMAIL`, `MAILERSEND_API_KEY` der Produktion); beide außerhalb von Git.
2. Organisationsschemas entstehen bei der Registrierung des ersten Platins (einen Link der Art „Platin“ stellt der SuperAdministrator aus); ihre Migrationen spielt der Organisations-Runner ein, nach Bereitstellungen `db:migrate:all`.

## Bereitstellung der Etappe 1 für Kontakte und Kunden

Die Migrationen 0021–0030 und die Organisationsmigration 0008 führt `db-migrate.yml` aus; neue Umgebungsvariablen gibt es nicht. `APP_BASE_URL` steht jetzt auch in den QR-Codes und in den Links der E-Mails an Personen aus der Kartei, muss also vor dem Drucken von Codes die Zieladresse sein.

**Unterbrechung bei der Bereitstellung:** Das neue Frontend fragt das Feld `guestLocked` ab, das das alte Backend nicht kennt. Vercel ist meist früher fertig als Render (das auf CI und Migrationen wartet), sodass die Anwendung einige Minuten lang „keine Verbindung zum Server“ zeigen kann. Außerhalb der Nutzungszeiten bereitstellen und prüfen, dass Render „Live“ ist.

**Vor der Bereitstellung:** anwaltlich geprüfte Einwilligungs- und Nachrichtentexte (Entwürfe: `docs/de/projekty-tresci-zgod-de.md`); Zustimmung der Eigentümerseite zum Beginn des Versands.

**Nach der Bereitstellung**, in dieser Reihenfolge (ohne die ersten beiden Schritte funktionieren Formular und Kartei nicht und es wird nichts versendet):

1. Der SuperAdministrator speichert unter „Kontakteinstellungen“ die Angaben zur Gesellschaft.
2. Er veröffentlicht fünf Texte in PL, DE und EN: Nutzungsbedingungen, Datenschutzhinweis, zwei Marketing-Einwilligungen und die Regeln für Partner.
3. Er prüft die drei E-Mail-Nachrichten (ohne Speichern gehen die eingebauten Entwürfe hinaus) und sendet sich Testnachrichten.
4. Smoke-Test mit eigenen Adressen: Partner akzeptiert die Regeln, erstellt den QR-Code, füllt das Formular in einem privaten Fenster aus, klickt den Link aus der E-Mail, fordert unter `/my` einen Link an, löscht die Testdaten.
5. Gastmodus auf dem Telefon: Sperre, Versuch `/contacts` zu öffnen, Entsperren mit Passwort und Passkey.

**Das Löschen unbestätigter Einträge** läuft im Backend: eine Minute nach dem Start und danach stündlich. Im kostenlosen Render-Tarif nur, wenn der Dienst nicht schläft, es kann sich also verzögern. Die Begrenzungen für Formulareinsendungen und Linkanforderungen liegen im Prozessspeicher (ein Neustart setzt sie zurück) und setzen ein korrektes `TRUST_PROXY_HOPS` voraus.

**Sicherungen und Anonymisierung:** Eine Datenbanksicherung enthält die Schlüssel der Personen (`app.contact_keys`). Nach dem Einspielen einer älteren Sicherung kehren die Daten später gelöschter Personen zurück und müssen erneut gelöscht werden; alte Sicherungen daher nicht aufbewahren.

**Lokaler Versuch mit dem Telefon:** `APP_BASE_URL=http://<Adresse des Rechners>:3000` in der Env des Backends und `DEV_ALLOWED_ORIGINS=<Adresse des Rechners>` in `frontend/.env.local`; Passkeys funktionieren dann nicht (sie brauchen eine Domain oder `localhost`). Danach wieder `localhost` eintragen.

## Smoke-Test in Produktion (ca. 10 Minuten)

1. Anmeldung des SuperAdministrators.
2. Einladung eines Platins mit E-Mail-Versand (an die eigene Testadresse), Registrierung über den Link in einem privaten Fenster, Vervollständigung des Profils (der SuperAdministrator erhält die E-Mail „Profil vervollständigt“), Aktivierung durch den SuperAdministrator.
3. Das Platin lädt einen Partner ein (Link zum Kopieren), der Partner registriert sich und vervollständigt das Profil, das Platin aktiviert ihn und ändert die Rolle.
4. Wechsel des Sponsors, Organisations-Mailing an eine Person, zum Schluss gegebenenfalls Beförderung zu Platinum (Abtrennung der Organisation).
5. In den DevTools das Cookie `__Host-sid` mit `HttpOnly`, `Secure`, `SameSite=Lax` (auch in Safari); im Audit (`app.audit_log`) zeigt die Spalte `ip` die echte Adresse.

## Sicherung und Wiederherstellung (Entscheidung 90)

- **Sicherung:** `pnpm --filter backend db:backup` schreibt `backend/_backup/<server>-<port>-<ref>-<datenbank>_<JJJJ-MM-TT>_<HH-MM-SS>.zip` (SQL-Dump der Schemas `app`, `drizzle`, `org_*`). Verwendet `DATABASE_DIRECT_URL` (5432); `--url-env=NAME` verweist auf eine andere Variable. Der Ordner steht in `.gitignore`.
- **Voraussetzungen:** `pg_dump` und `psql` in einer Version nicht niedriger als der Server (`brew install libpq`; das Skript sucht auch in `/opt/homebrew/opt/libpq/bin`), `zip` und `unzip` vom System.
- **Wiederherstellung:** `pnpm --filter backend db:restore [datei.zip]` (ohne Datei: die neueste Sicherung). Das Skript zeigt den Zielhost und verlangt dessen Eingabe (oder `--confirm-host=HOST`), lädt dann alles in einer Transaktion und überschreibt die Tabellen aus der Sicherung. Bei vielen `org_*`-Schemas kann die Transaktion `max_locks_per_transaction` des Servers überschreiten („out of shared memory“): dann diesen Parameter erhöhen oder `--no-transaction` verwenden (ohne Atomarität). In Produktion nur bewusst; Versuche auf einer lokalen Datenbank (`docker compose up -d --wait`, `--url-env=DATABASE_URL_TEST`).
- **Bestätigung:** Man gibt `host:port` der Zieldatenbank ein (z. B. `localhost:5435`), nicht nur den Hostnamen.
- **`--wipe`:** löscht vor dem Laden der Sicherung alle Anwendungsschemas (`app`, `drizzle`, `org_*`), sodass auch nach der Sicherung angelegte Schemas verschwinden (echte Rücksetzung des Zustands). Ohne diese Option werden nur die in der Sicherung vorhandenen Tabellen wiederhergestellt.
- **Dateiprüfung:** Vor der Verbindung zur Datenbank prüft Restore das gesamte Zip (`unzip -t`, einschließlich CRC-Prüfsummen). Ein beschädigtes oder abgeschnittenes Backup beendet das Skript ohne jede Änderung an der Datenbank, auch mit `--wipe`.
- **Filterung des Dumps:** Restore überspringt `DROP TRIGGER IF EXISTS` aus dem Aufräumabschnitt (Supabase lehnt das ab, solange das Schema noch nicht existiert: `--wipe`, leere Datenbank) sowie die Spaltenoptionen `SET (pg_attver=…)` aus Dumps der lokalen Datenbank. Daten in `COPY`-Blöcken bleiben unverändert; Backup-Dateien müssen nicht angepasst werden.
- **Personenbezogene Daten:** Die Sicherung enthält Kontakte, Einwilligungen und das Protokoll. Lokal aufbewahren, nicht versenden und nicht committen; alte Sicherungen löschen.

### Produktion

Aus dem Hauptverzeichnis; die Adresse der Datenbank steht nur in `backend/.env.production.local`.

- **Sicherung:** `pnpm --filter backend db:backup:prod` (nur lesend). Die Datei liegt in `backend/_backup/`, ihr Name beginnt mit dem Supabase-Host. Vor jeder Bereitstellung mit Migrationen anlegen.
- **Wiederherstellung:** `pnpm --filter backend db:restore:prod _backup/<Datei>.zip` (Pfad relativ zu `backend/`). Die Datei muss angegeben und danach `host:port` der Datenbank eingetippt werden.
- **Achtung:** Die Wiederherstellung löscht die Schemas der Anwendung und lädt die Sicherung (`--wipe`); alles danach Entstandene geht verloren. Stammt die Sicherung von vor einer Bereitstellung mit Migrationen, müssen auch Backend und Frontend auf diese Version zurück. Der Hinweis zur Anonymisierung gilt (Daten später gelöschter Personen kommen zurück).

## Lokale Entwicklungsdatenbank (Kopie der Produktion)

Der dauerhafte Container `postgres-dev` (Port 5435, Datenbank `dmb_dev`, Volume `dmb-dev-data`) dient Versuchen mit einer Kopie der Produktionsdaten. Er ist getrennt von `postgres-test` (Port 5434), den die Integrationstests leeren. Die Standardadresse der lokalen Datenbank ist `postgres://postgres:postgres@localhost:5435/dmb_dev` (`DATABASE_URL_LOCAL`, braucht keinen Eintrag in `.env`).

Ein Einstiegspunkt: `pnpm local <befehl>` (aus dem Hauptverzeichnis; Entscheidung 91). Einmalig: `cp backend/.env.docker.example backend/.env.docker` (Backend auf der lokalen Datenbank, `MAIL_DRIVER=smtp`) sowie `backend/.env.superadmin` mit `SUPERADMIN_EMAIL` und `SUPERADMIN_PASSWORD`. Backend und Frontend startest du getrennt aus der IDE (`pnpm --filter backend dev:local`, das Frontend wie üblich mit `API_URL` auf `http://localhost:8000`).

| Befehl | Was er tut |
| --- | --- |
| `pnpm local up` | startet den Container `postgres-dev`; ist die Datenbank leer, führt er `pull` aus |
| `pnpm local pull` | holt die Produktion (nur lesend, Adresse aus `.env.production.local`) nach `_backup/prod/` und spielt sie lokal ein, wobei die lokalen Daten ersetzt werden |
| `pnpm local snap [name]` | Snapshot der lokalen Datenbank nach `_backup/local/` |
| `pnpm local restore [name]` | zurück zu einem Snapshot (ohne Namen: der letzte) |
| `pnpm local 2fa-off` | schaltet 2FA für alle Konten der lokalen Datenbank (Produktionskopie) ab |
| `pnpm local reset` | zurück zur letzten Kopie der Produktion |
| `pnpm local migrate` | Migrationen des aktuellen Branches auf der lokalen Datenbank |
| `pnpm local empty` | Struktur ohne Daten (Leeren, Migrationen) und SuperAdministrator aus `.env.superadmin` |
| `pnpm local down` / `nuke` | Anhalten (Daten bleiben) / Entfernen des Volumes und aller Kopien von der Festplatte |

Die Befehle schreiben ausschließlich nach `localhost:5435`, ohne Rückfrage zur Host-Bestätigung. Die älteren Skripte (`db:backup`, `db:restore:local` usw.) funktionieren weiterhin.

Zugriff auf die lokale Datenbank aus einem SQL-Client (DataGrip in der IDE usw.): Host `localhost`, Port `5435`, Datenbank `dmb_dev`, Benutzer `postgres`, Passwort `postgres`, SSL aus; Adresse `postgres://postgres:postgres@localhost:5435/dmb_dev`. Das sind die Zugangsdaten des lokalen Containers, kein Anwendungskonto (zur Anmeldung in der Anwendung dient der SuperAdministrator aus `backend/.env.superadmin`). Die Tabellen liegen in den Schemas `app` und `org_*`, daher im Client alle Schemas einblenden (standardmäßig ist nur das leere `public` sichtbar).

### Welche env-Datei verwendet wird (Backend)

| Datei | Wer sie liest | Inhalt |
| --- | --- | --- |
| `backend/.env` | `pnpm dev`, `start*`, `db:migrate`, `db:generate`, `db:studio`, `db:migrate:all`, `db:backup`, `db:restore`, `create-superadmin` | **lokale Datenbank** (`localhost:5435/dmb_dev`); niemals Produktion |
| `backend/.env.docker` | nur die Befehle `*:local` (`dev:local`, `db:migrate:all:local`) | Überlagerung: hat Vorrang vor `.env`; `PORT`, `CORS_ORIGINS`, `APP_BASE_URL`, `MAIL_DRIVER=smtp` |
| `backend/.env.production.local` | nur `create-superadmin:file` und `pnpm local pull` (lesend) | `DATABASE_URL` (5432), `MAIL_FROM_EMAIL`, `MAILERSEND_API_KEY` der Produktion |
| `backend/.env.superadmin` | `pnpm local empty`, `create-superadmin:file` | nur `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD` |

Die Dateien `.env*` liegen außerhalb von Git. `.env` darf nicht auf die Produktion zeigen: Alle Skripte ohne Suffix `:local` (auch `db:restore` mit `--wipe` und die Migrationen) lesen genau diese Datei. Für Befehle auf der Produktion ausdrücklich `--url-env` oder `.env.production.local` verwenden. E-Mails lokal: `MAIL_DRIVER=smtp` schickt sie an Mailpit aus `docker-compose.yml` (`docker compose up -d mailpit`, Postfach unter `http://localhost:8025`, nichts verlässt den Rechner); `console` gibt sie nur im Log aus. Außerhalb der Produktion verweigert das Backend den Start mit `MAIL_DRIVER=mailersend` (und mit `smtp` an einen anderen als den lokalen Rechner); bewusster echter Versand braucht zusätzlich `MAIL_ALLOW_REAL_SEND=true`. Als Produktion gilt `NODE_ENV=production` oder `RENDER=true`.

Hinweise: niemals `MAIL_DRIVER=mailersend` auf einer Kopie der Produktion setzen (echte Adressen); nach den Tests die Kopie und, falls nicht mehr nötig, die Datenbank löschen (`docker compose down -v`). `dev:local` nicht parallel zu `pnpm dev` auf demselben Port starten.

## Bekannte Fallstricke

- **Falsche IP-Adresse im Protokoll und in den Sitzungen:** `TRUST_PROXY_HOPS` zählt die Proxys vor der Anwendung. Zu wenige ergeben Adressen von Cloudflare (104.22.x, 172.64–71.x, 162.158.x), einer zu wenig die Adresse von Vercel (AWS, z. B. 13.49.x). Prüfung: anmelden und die `ip` der neuesten Zeile in `app.sessions` mit der eigenen öffentlichen Adresse vergleichen. Nach jeder Änderung der Infrastruktur (Vercel, Render, Domain) wiederholen.
- **Anmeldung funktioniert nicht, `/api/graphql` liefert 404 mit `DNS_HOSTNAME_RESOLVED_PRIVATE`:** Das Frontend wurde ohne `API_URL` gebaut (nicht gesetzt, nicht neu gebaut oder von Turborepo herausgefiltert). Variable in Vercel setzen, sicherstellen, dass sie in `turbo.json` steht, Redeploy.
- **Render schläft den Dienst ein** nach ca. 15 Minuten ohne Verkehr: Die erste Anfrage dauert länger, und der E-Mail-Versand (Postausgang) startet erst nach dem Aufwachen.
- **Ein Wechsel der Frontend-Domain** macht Sitzungen ungültig (das Cookie `__Host-sid` ist an den Host gebunden) und erfordert eine Änderung von `APP_BASE_URL`.
- **Build auf Render:** kein `corepack enable` im Build-Befehl (Fehler `EROFS ... unlink '/usr/bin/pnpm'`); Render bringt ein eigenes pnpm mit, das selbst auf die Version aus `packageManager` wechselt.
- **MailerSend-Limits:** Hobby-Tarif, Limit von 10 000 Nachrichten und 120 Sendungen pro Minute über die API (der Dispatcher versendet höchstens ca. 60/min je Instanz); ein Versandfehler ist in `app.notifications.last_error` sichtbar (Zustand `FAILED`). Der Inhalt einer fehlgeschlagenen Nachricht wird gelöscht, der Vorgang muss daher wiederholt werden.
- **Der Postausgang** sendet 10 Nachrichten alle 10 s, daher braucht ein großes Mailing (1000 Personen) ca. 17 Minuten.
- **Die lokale Datenbank migriert sich nicht selbst:** Nach dem Holen oder Hinzufügen einer Migration `pnpm local migrate` ausführen. Ohne das funktionieren Funktionen, die die neuen Tabellen nutzen, nicht (bei Migration `0010` der Strukturimport: Nach dem Drücken von „Importieren“ blieben Frontend und Backend stehen).
