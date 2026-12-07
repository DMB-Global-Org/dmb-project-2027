> Übersetzung von `docs/pl/stan-realizacji.md`. Verbindlich ist die polnische Fassung.

# dMb Projekt 2027 – Umsetzungsstand des Umfangs zum 30.11.2026

Stand: 07.12.2026. Umsetzungsplan: Konten (3 Methoden), Kontoverwaltung, Beförderung zu Platinum mit abgetrenntem Schema, Organisations-Mailing; Marketing-Mailing außerhalb des Umfangs (Entscheidung 78).

## Erledigt und in Produktion

| Bereich | Inhalt | Entscheidungen |
| --- | --- | --- |
| Fundament | Integrationstests auf echtem Postgres, CI, Organisationsschemas `org_*` und deren Migrationsspur, Organisationsregister | 77 |
| Berechtigungen | Engine `can()` (Matrix als Daten) mit einem Test für jede Zelle, Fakten über Beziehungen (`RelationLoader`) | 64, 70, 71, 79, 81 |
| Anmeldung | eigene Lösung: Passwörter (scrypt), serverseitige Sitzungen, Cookie `__Host-sid`, Begrenzung der Anmeldeversuche, erster SuperAdministrator | 63, 80 |
| Einladungen und Registrierung | Link 72 h, nur einmal angezeigt, Arten Partner/Platin, atomare Registrierung, Partnernummer (6–12 Ziffern), automatische Anmeldung | 68, 69, 72–76, 82 |
| E-Mail | Postausgang mit Wiederholungen, MailerSend-Adapter, Vorlagen PL/DE/EN | 67, 83 |
| Kontoverwaltung | Profil und Einwilligungen, Aktivierung/Deaktivierung, Rolle, Status, Datenbearbeitung, Strukturliste, Widerruf von Einladungen | 73, 85 |
| Struktur | Wechsel des Sponsors, Entfernung aus der Struktur, Sperre für Baumänderungen | 71, 72, 79, 86 |
| Beförderung zu Platinum | Verschiebung der Organisation in ein eigenes Schema in einer Transaktion, Kennzeichnung für die Upline, Platin eines Platins | 64, 77, 87 |
| Organisations-Mailing | Empfänger nach Rolle und Reichweite, Sprachversionen, Verlauf mit Zustellung | 67, 78, 88 |
| Frontend | Anmeldung, Registrierung per Link, Profil, Struktur, Kontodetails mit Aktionen, Einladungen, Mailing, PL/DE/EN, helles und dunkles Design (Marineblau und Gold) | 84 |
| Bereitstellung | Branch `production`, Domain `project2027.dmbglobal.pl`, Versionen in der Kopfzeile | 89 |
| Sicherung | manuelles `db:backup` (Zip in `backend/_backup/`) und `db:restore` mit Host-Bestätigung | 90 |
| Land der Partnernummer | Auswahl aus den Ländern der SLOS/CLOS-Gruppe der Organisation (Gruppe Polens: 13 Länder), geprüft bei der Registrierung und bei der Korrektur der Nummer durch den SuperAdministrator | 92 |
| Übersetzungen | Test auf übereinstimmende Schlüssel und Platzhalter in `messages/{pl,de,en}.json` in der CI | – |
| Dokumentation | `docs/pl/` (verbindlich) mit Übersetzungen in `docs/en/` und `docs/de/` | – |

## Gestrichen oder verschoben

- Methode 3 der Kontoerstellung (manuelle Anlage durch eine berechtigte Person), QR-Code (es gibt nur den Link), interaktiver Baum (es gibt eine eingerückte Liste).
- Passwort-Reset per E-Mail (Entscheidung 80), Telefonverifizierung, E-Mail-Verifizierung.
- Marketing-Mailing, Kontakte, Einwilligungen (Texte und Versionen), Materialarchiv (Entscheidung 78).

## Offen bis 30.11

- Smoke-Test in Produktion gemäß `docs/de/wdrozenie-de.md`: Schritte 1–2 bestanden (02.12), IP-Adresse korrigiert (08.12, `TRUST_PROXY_HOPS=4`); Schritte 3–4 auf einer lokalen Kopie der Produktion bestanden (08.12, einschließlich Beförderung zu Platinum); offen ist die Prüfung des Cookies `__Host-sid` in Produktion. Durchsicht der Übersetzungen DE und EN.
- Entscheidungen und Punkte aus dem Abschnitt „Offene Punkte“ in `docs/de/ustalenia-i-kontekst-de.md`, darunter die Bestätigung der Arbeitsannahmen der Entscheidungen 82–89.
- Außerhalb des Codes: MailerSend-Tarif oberhalb der Sandbox, Datenbanksicherungen in Supabase (eigene manuelle Sicherung: `db:backup`, Entscheidung 90), Schutz des Branches `production`.

## Qualität

- Backend: ca. 270 Unit-Tests und 250 Integrationstests (Vitest, echtes Postgres), E2E, Lint (oxlint), `db:check`.
- Frontend: Test der Übersetzungskonsistenz (`pnpm --filter frontend test`, Node-Testrunner); ansonsten bei jedem Schritt manuell im Browser geprüft.
