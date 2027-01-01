> Übersetzung von `docs/pl/stan-realizacji.md`. Verbindlich ist die polnische Fassung.

# dMb Projekt 2027 – Umsetzungsstand des Umfangs zum 30.11.2026

Stand: 01.01.2027. Umsetzungsplan: Konten (3 Methoden), Kontoverwaltung, Beförderung zu Platinum mit abgetrenntem Schema, Organisations-Mailing; Marketing-Mailing außerhalb des Umfangs (Entscheidung 78).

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
| Smoke-Test | Schritte 1–2 in Produktion (02.12), Schritte 3–4 mit Beförderung zu Platinum auf einer lokalen Kopie der Produktion (08.12); IP-Adresse im Protokoll korrigiert (`TRUST_PROXY_HOPS=4`), Cookie `__Host-sid` mit `HttpOnly`, `Secure`, `SameSite=Lax` | 89 |
| Smaragd und Diamant | Qualifikationen oberhalb von Platinum nur für Köpfe von Organisationen, Rechte eines Platins, Wechsel ohne neue Organisation, Abzeichen Platinum, Smaragd und Diamant in der Struktur | 123 |
| Flag „Ist Administrator“ | Amway-Qualifikation sind nur Allgemein…Platinum; das Flag setzen der SuperAdministrator (überall) und ein Platin (in seiner Organisation), Administrator-Rechte in der Downline des Kontos mit Flag, Log-Eintrag; bisherige Administratoren erhielten das Flag per Migration | 122 |
| Land der Partnernummer | Auswahl aus den Ländern der SLOS/CLOS-Gruppe der Organisation (Gruppe Polens: 13 Länder), geprüft bei der Registrierung und bei der Korrektur der Nummer durch den SuperAdministrator | 92 |
| Übersetzungen | Test auf übereinstimmende Schlüssel und Platzhalter in `messages/{pl,de,en}.json` in der CI; Durchsicht von Oberfläche und E-Mails auf DE und EN, Benennung und Name der Anwendung | 93 |
| Dokumentation | `docs/pl/` (verbindlich) mit Übersetzungen in `docs/en/` und `docs/de/` | – |
| Länderliste | Einträge „PL - Polen“ in der Sprache der Oberfläche, nach Code sortiert | 94 |
| Aktivierung | erst nach vervollständigtem Profil (auch erneute Aktivierung und Aktivierung eines Platins), Hinweis auf der Kontoseite | 95 |
| Strukturimport aus Amway | Importseite mit Vorschau, Konten ohne Passwort, Versand des Links zum Festlegen des Passworts (7 Tage), Passwortseite | 96 |
| Import: PL- und EN-Dateien, SLOS/CLOS-Länder, die Person, für die importiert wird | polnische und englische Kopfzeilen, Zeilen aus den Ländern der Gruppe der Organisation, Überspringen der ersten Zeile mit der Nummer des Ankers, Hinweis zur Dateisprache | 98, 99 |
| Importbericht, Warnung bei der Beförderung | Karte mit Ergebnis und den übersprungenen Personen, Zahlen der Übersprungenen nach Grund im Log, Warnung im Beförderungsdialog | 100 |
| Wartezimmer des Imports und Platzierungsautomat | Personen mit fehlender oder verwendeter E-Mail im Wartezimmer, Einladungslink, Platzierung am gemerkten Platz bei der Registrierung | 101 |
| Zwei-Faktor-Authentifizierung, Stufe 1 | E-Mail-Code nach dem Passwort, Wiederherstellungscodes, vertrauenswürdige Geräte (30 Tage), Zurücksetzen fremder 2FA, Empfehlungsfenster, Abschnitt „Sicherheit“ im Profil; Migration 0016 | 124 |
| Passwort zurücksetzen | „Passwort vergessen“ auf der Anmeldeseite, Link für eine Stunde, E-Mail nach der Änderung; Migration 0017 | 125 |
| Zwei-Faktor-Authentifizierung, Stufe 2 | Passkeys (WebAuthn): Anmeldung ohne Passwort, zweiter Faktor, Liste im Profil, E-Mail-Code ausschalten; Migration 0018 | 126 |
| Zwei-Faktor-Authentifizierung, Stufe 3 | TOTP-App mit QR-Code, verschlüsselte Geheimnisse; Migrationen 0019–0020 | 127 |
| Reihenfolge der Anmeldung | Passkey als Standard im bekannten Browser; nach dem Passwort nacheinander App, E-Mail, Wiederherstellungscode | 128 |
| E-Mail-Verifizierung | 6-stelliger Code beim Festlegen des Passworts über einen Link und bei der Registrierung | 116 |

## Kontakte und Kunden, Etappe 1: im Produktions-Release vom 31.12.2026

In `main` zusammengeführt; Migrationen 0021–0030 und Organisationsmigration 0008.

| Bereich | Inhalt | Entscheidungen |
| --- | --- | --- |
| Daten, Rechte, Log | Karteikarte je Person, sichtbar nur für die Betreuung, Daten im Log mit dem Schlüssel der Person verschlüsselt, Anonymisierung | 134, 142, 148, 150 |
| Einstellungen des SuperAdministrators | Angaben zur Gesellschaft, versionierte Nutzungsbedingungen und Einwilligungstexte, Interessenkatalog | 135, 138, 145 |
| Karteikarten des Partners | zu akzeptierende Regeln, Liste, Karte, Schnelleintrag, „Nachricht kopieren“, Registrierungslink für Partner, Vererbung bei entferntem Konto | 137, 141, 151, 155 |
| Formular und QR-Code | dauerhafter, widerrufbarer Code des Partners, öffentliches Formular in PL/DE/EN, Begrenzung der Einsendungen | 136, 140, 152 |
| Gastmodus | serverseitige Sperre der Sitzung, Rückkehr mit Passwort oder Passkey, Schaltfläche „Person hinzufügen“, Symbol auf dem Startbildschirm | 136 |
| E-Mails | Dank mit Bestätigung, Information nach dem Schnelleintrag mit Bestätigung, Texte in PL/DE/EN bearbeitbar mit Vorschau und Testversand | 146, 153, 156 |
| Selbstbedienung | Link ohne Passwort: Daten, Einwilligungen, Änderung der E-Mail, Löschen der Daten | 154 |
| Aufbewahrung | Warnung ab dem 23. Tag, Löschen unbestätigter Einträge nach 30 Tagen | 139 |
| Ansichten | Menügruppe „Kontakte und Kunden“; Liste neben der Karte, getrennt scrollbar; fehlende Einwilligungen rot markiert; keine Erinnerungen an Einwilligungen | 158 |
| Social-Media-Profile | TikTok, X, Instagram, Facebook, LinkedIn: Seite „Social Media“ im Profil, Felder auf der Kontaktkarte | 159 |

Geprüft durch Tests (473 Unit-, 398 Integrationstests), Lint und Build. **Nicht manuell geprüft:** die Ansichten für Gastmodus, Nachrichteneinstellungen und „Meine Daten“ sowie die E-Mails im Postfach; das Ganze auf dem Telefon.

Vor der Bereitstellung: Prüfung der Einwilligungs- und Nachrichtentexte durch eine Anwältin oder einen Anwalt, Entscheidung der Eigentümerseite über den Beginn des Versands, Schritte aus `docs/de/wdrozenie-de.md`.

Etappe 2 (seit 01.01.2027 in Arbeit): fertig, noch nicht bereitgestellt: Ereignishistorie BOM, POM und QMRA mit „Zustimmung zum Test“ (Entscheidungen 160–161), der von der Person bestätigte Betreuerwechsel (Entscheidung 162), Übergabe, Neuzuordnung durch die Platin und E-Mails zum Wechsel (Entscheidungen 149 und 163) sowie die Bearbeitung aller Nachrichten auf dem Bildschirm „Nachrichten“ (Entscheidungen 146 und 164). Offen: Anonymisierung nach 3 Jahren.

## Gestrichen oder verschoben

- Methode 3 der Kontoerstellung (manuelle Anlage durch eine berechtigte Person), QR-Code (es gibt nur den Link), interaktiver Baum (es gibt eine eingerückte Liste).
- Telefonverifizierung.
- Marketing-Mailing und Materialarchiv (Entscheidung 78). Kontakte und Einwilligungen: Etappe 1 im Code fertig (Abschnitt oben).
- Für später analysierte Ideen (u. a. Löschen einer Person mit ihrer gesamten Unterstruktur): `docs/de/pomysly-na-przyszlosc-de.md`.

## Offen bis 30.11

- Administrator ohne Partnernummer (Entscheidung 97; nach Entscheidung 122 ist das ein Konto mit dem Administrator-Flag und der Qualifikation „Allgemein“): die Entscheidung ist festgehalten, Code gibt es noch nicht; offen sind die Art der Kontoanlage und die Auswirkung der fehlenden Nummer auf Mailing, Log und Ansichten.
- Entscheidungen und Punkte aus dem Abschnitt „Offene Punkte“ in `docs/de/ustalenia-i-kontekst-de.md`, darunter die Bestätigung der Arbeitsannahmen der Entscheidungen 82–89.
- Außerhalb des Codes: Datenbanksicherungen in Supabase (eigene manuelle Sicherung: `db:backup`, Entscheidung 90), Schutz des Branches `production`.

## Qualität

- Backend: ca. 273 Unit-Tests und 250 Integrationstests (Vitest, echtes Postgres), E2E, Lint (oxlint), `db:check`.
- Frontend: Test der Übersetzungskonsistenz (`pnpm --filter frontend test`, Node-Testrunner); ansonsten bei jedem Schritt manuell im Browser geprüft.
