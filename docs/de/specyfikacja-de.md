> Übersetzung von `docs/pl/specyfikacja.md`. Verbindlich ist die polnische Fassung.

# dMb Projekt 2027 – vorläufige Spezifikation

Stand: 30.12.2026 · Marek Kustosz. Erste Fassung: 01.11.2026 (nach der Funktionsbeschreibung vom 30.10.2026). Am 19.11.2026 ins Repository kopiert; am 19.–20.11.2026 um die Entscheidungen 62–81 und danach laufend bis zum 30.12.2026 ergänzt.

Lebende Arbeitsversion: https://claude.ai/code/artifact/79b03467-e381-4fce-92c2-a7f26ab27b24
Event-Storming-Board: https://miro.com/app/board/uXjVHiUeyUM=/

## Ziel und Umfang

Die Anwendung hat drei übergeordnete Ziele:

1. **Ausbildung der Partner**: Bereitstellung von Bildungsinhalten, die an das Qualifikationsniveau des Partners angepasst sind.
2. **Kontaktverwaltung**: Führung der Historie aller Personen, die auf irgendeine Weise mit DMB in Berührung gekommen sind (eingeladen wurden, den Plan gesehen haben), unabhängig davon, ob sie nicht reagiert haben, Kunde oder Partner geworden sind.
3. **E-Marketing** (spätere Phase): aktives E-Marketing über die Tätigkeit von DMB Global auf Grundlage der Daten über Kontakte und der gesammelten Marketing-Einwilligungen.

dMb Projekt 2027 ist eine Anwendung für die Struktur von DMB Global (Dynamic Modern Business Global). Sie hat drei Bereiche:

1. **Dokumentenarchiv**: Videos, Sprachaufnahmen, Texte und Präsentationen. Der Zugriff hängt von der Rolle des Benutzers ab.
2. **Strukturverwaltung**: Registrierung und Verifizierung von Partnern, Kontoaktivierung durch ein Platin, einen Administrator oder einen SuperAdministrator, Rollen, Status und Beförderungen, getrennte Speicherung der Platin-Strukturen.
3. **Kontakte**: die Historie der Personen, die über BOM- und POM-Treffen zur Zusammenarbeit eingeladen wurden (z. B. die Wellbeing-Lösungen MRA und MyBODY.ID), mit dem Ergebnis jeder Interaktion und den Marketing-Einwilligungen.

Zum Start am wichtigsten sind Registrierung, Verifizierung und Aktivierung der Konten sowie die Rolle Platinum, denn von ihr hängt die Art der Datenspeicherung ab.

**Termin**: Die Funktionen aus der Beschreibung vom 30.10.2026 (Konten, Rollen, Status, Kontoverwaltung, Mailing) sollen bis zum 30.11.2026 fertig sein.

Die Anwendung ist von Anfang an mehrsprachig. Zum Start: Polnisch (Hauptsprache), Deutsch und Englisch. Später können die Sprachen der baltischen Staaten, Tschechisch, Slowakisch und Ungarisch hinzukommen, daher darf das Hinzufügen einer Sprache keine Codeänderungen erfordern.

Die erste Version ist eine Webanwendung, die auf Computern und in den Browsern mobiler Geräte funktioniert (responsives Layout). Das Backend ist eine separate Anwendung mit einer API, mit der sich später auf dieselbe Weise eine mobile Anwendung verbindet.

Benachrichtigungen: von Anfang an per E-Mail. SMS oder WhatsApp; derselbe Kanal dient zur Telefonverifizierung, die Wahl hängt von Verfügbarkeit und Preis der Dienste ab. Web-Push-Benachrichtigungen im Browser, falls technisch machbar (auf dem iPhone funktionieren sie erst, nachdem die Anwendung zum Home-Bildschirm hinzugefügt wurde).

## Begriffsverzeichnis

Diese Bezeichnungen gelten in diesem Dokument, auf dem Event-Storming-Board und später im Code.

| Begriff | Bedeutung |
| --- | --- |
| Partner | Person mit dem Status Amway-Unternehmer oder Amway Stammkunde Plus, die eine Nummer besitzt: ABO# (EN), Numer PA (PL), Geschäftspartnernummer (DE/AT). Früher „Mitarbeiter“ (współpracownik). |
| Kunde | Person mit dem Status Amway-Kunde, die eine Kundennummer / Customer Number (EN) besitzt. Hat ein Konto in der Anwendung mit Angabe des einladenden Partners. Kann jederzeit Partner werden. |
| Kontakt | Person, die über die Geschäftsmöglichkeiten (BOM) oder Produktmöglichkeiten (POM) von dMb/Amway informiert wurde und weder Kunde noch Partner ist. |
| Partnernummer | ABO# / Numer PA / Geschäftspartnernummer, dem ausstellenden Land zugeordnet. Früher „ID in der Struktur“. |
| Ländergruppe (SLOS/CLOS) | Länder, die Amway zu einem Markt zusammengefasst hat (Single / Consolidated Line of Sponsorship); ein Partner kann Personen aus den Ländern seiner Gruppe sponsern. Gruppe Polens: PL, SI, SK, HU, RO, HR, BG, CZ, LV, EE, LT, UA, TR (Entscheidung 92). |
| Sponsor (Rekomendujący) | Der Partner, der eine Person direkt in die Struktur eingeführt hat (meist derjenige, der sie zum BOM eingeladen hat). |
| Rolle | Amway-Qualifikation, Zugriffsebene auf Informations- und Bildungsressourcen: Allgemein, Foundation, Builder, Silver, Platinum, Smaragd, Diamant. Administrator ist ein eigenes Flag „Ist Administrator“, der SuperAdministrator ein Systemkonto (Entscheidung 122). |
| Platin (Platyna) | Person mit der Rolle Platinum. Administrator ihrer Organisation: aktiviert Konten, ändert Rollen und Status, befördert zu Platinum. Die Beförderung zu Platinum trennt ihre Organisation in ein eigenes Datenbankschema ab. |
| Direktes Platin | Die erste Person mit der Rolle Platinum in der oberen Sponsorenlinie eines Benutzers. |
| Status | Zusätzliche Information über den Kontoinhaber: Tätig, Nicht tätig, LeaderClub, GoMagic, DiamondSchool. Wird vom direkten Platin aktualisiert. |
| Platin-Struktur | Alle Personen unter einem bestimmten Platin (bis zum nächsten Platin weiter unten). |
| BOM | Business Opportunity Meeting: Treffen zu den Geschäftsmöglichkeiten, online oder vor Ort. Früher „BP“ (Präsentation des Businessplans). |
| POM | Product Opportunity Meeting: Treffen zu Produkten und Lösungen von dMb/Amway, z. B. aus dem Bereich Wellbeing (MRA, MyBODY.ID). Die Liste der Lösungen ist offen. |
| MRA | Wellbeing-Lösung, die beim POM vorgestellt wird: ein schneller Gesundheitstest nach Einwilligung und einer Erklärung über fehlende Kontraindikationen, endet mit einem Bericht mit Empfehlungen. Die Bezeichnung „Bioresonanz“ verwenden wir nicht. |
| Test MyBODY.ID | Wellbeing-Lösung, die beim POM vorgestellt wird: ein kostenpflichtiger Gentest, anonym von einem externen Labor durchgeführt, mit vorausgehendem Gruppengespräch und Einzeltreffen. |
| Marketing-Einwilligungen | Einwilligung in Benachrichtigungen per E-Mail oder SMS über Veranstaltungen, Produkte und Dienstleistungen. |

## Rollen und Hierarchie

Eine Rolle beschreibt die Zugriffsebene auf Informations- und Bildungsressourcen. Die Rollen sind vordefiniert, und jede höhere Rolle umfasst die Berechtigungen der niedrigeren (Stand nach der Beschreibung vom 30.10.2026).

1. **Allgemein** (Ogólne; in der Oberfläche „keine“, Entscheidung 113): wird bei der Kontoerstellung automatisch vergeben.
2. **Foundation**
3. **Builder**
4. **Silver**
5. **Platinum**: Im Moment der Beförderung wird die gesamte Organisation des Benutzers in einen eigenen Bereich abgetrennt und vom Einblick der Benutzer in der oberen Sponsorenlinie abgeschirmt. Gibt praktisch vollen Zugriff auf das Archiv.
6. **Smaragd** und 7. **Diamant** (Entscheidung 123): Stufen oberhalb von Platinum, nur für Platin (Köpfe von Organisationen), mit den Rechten und Wirkungen eines Platins. Ein Wechsel zwischen Platinum, Smaragd und Diamant erzeugt keine neue Organisation und trennt nichts ab. Ihn setzt, wer den Status eines Platins ändert (der SuperAdministrator, ein Platin oder ein Administrator weiter oben in der Linie).
8. **Administrator** (das Flag „Ist Administrator“, Entscheidung 122): keine Rolle der Liste, sondern ein eigenes Flag, das ein Konto beliebiger Qualifikation an beliebiger Stelle der Struktur haben kann. Gibt Rechte über alle Konten unter ihm, in der gesamten Downline. Die Downline endet an der Grenze einer abgetrennten Platinum-Organisation, genau wie bei einem gewöhnlichen Partner. Das Flag setzen und entziehen der SuperAdministrator (bei jedem Konto) und ein Platin (bei jedem Konto seiner Organisation, außer bei sich selbst und einem anderen Platin); ein Administrator gibt es nicht weiter. Ein Administrator-Konto kann auch ohne Partnernummer angelegt werden (Entscheidung 97): es hat die Qualifikation „Allgemein“ und das Flag, einen Empfehler und einen Platz im Baum, wirkt nur in seiner Downline, unterliegt nicht der SLOS/CLOS-Länderregel und importiert keine Struktur; ein solches Konto legt ein Platin in seiner Organisation oder der SuperAdministrator an.
9. **SuperAdministrator**: ein Systemkonto, keine Qualifikation; vorerst gibt es eines, es wird beim Start der Anwendung erstellt, und mit ihm beginnt die gesamte Struktur. Legt die ersten Konten an, ernennt Administratoren unabhängig von der Stelle in der Struktur und lädt Platin ein und befördert sie.

Die Rolle Gold wurde bewusst entfernt, und die Namen Foundation und Builder haben Bronze Foundation und Bronze Builder ersetzt.

Die Rollen Allgemein, Foundation, Builder und Silver sind Zugriffsmerkmale für Ressourcen und haben keine Auswirkung auf die Struktur. Strukturell zählt nur Platinum (Abtrennung der Organisation); ein Platin wird am Eintrag im Platin-Register erkannt, nicht am Rollenwert allein.

**Status** ist eine zusätzliche Information über den Kontoinhaber, unabhängig von der Rolle: Tätig, Nicht tätig, LeaderClub, GoMagic, DiamondSchool. Er wird vom direkten Platin aktualisiert, also der ersten Person mit der Rolle Platinum in der oberen Sponsorenlinie. „Tätig“ und „Nicht tätig“ beschreiben die Art der Aktivität des Partners und eine gewisse Zugriffsebene innerhalb der Organisation (vorerst nur informativ); nicht zu verwechseln mit dem Kontozustand (die Kontoaktivierung ist ein eigenes Feld). Ein neues Konto erhält den Status Tätig.

Titel (Pins) oberhalb von Platin, z. B. Saphir, Perle, Rubin (Smaragd und Diamant sind Qualifikationen, Entscheidung 123), sind keine Rollen und geben keine zusätzlichen Berechtigungen. Der Pin bleibt ein eigenes Feld neben dem Status. Das Platin trägt ihn manuell in seinem Konto ein.

**Berechtigungen nach Rollen**

| Rolle | Legt Konten an | Aktiviert, sperrt und entsperrt | Ändert Rollen | Setzt das Administrator-Flag | Ändert Status | Befördert zu Platinum | Ändert den Sponsor | Setzt 2FA zurück |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Allgemein, Foundation, Builder, Silver | ja, in der eigenen Organisation | nein | nein | nein | nein | nein | ja, in seiner Downline | ja, in der eigenen Downline |
| Platinum, Smaragd, Diamant | ja, in der eigenen Organisation | ja, in der eigenen Organisation | ja, in der eigenen Organisation | ja, in der eigenen Organisation, außer bei sich selbst und einem anderen Platin | ja, in der eigenen Organisation | ja, in der eigenen Organisation | ja, in seiner Organisation | ja, in der eigenen Organisation |
| Administrator (Flag) | ja, in seiner Downline | ja | ja | nein | ja | ja | ja, in seiner Downline | ja, in der eigenen Downline |
| SuperAdministrator | ja | ja | ja | ja | ja | ja | ja | ja |

Niemand kann seine eigene Rolle ändern, und ein Platin ändert auch seinen eigenen Status nicht. Rolle und Status eines Platins ändert ein Platin in seiner oberen Empfehlungslinie (das nächste oder ein höheres, z. B. das Platin eines Platins), jeder Administrator in der oberen Linie oder der SuperAdministrator. Sie sehen dabei das Konto des Platins selbst, aber nicht seine abgetrennte Organisation. Jede Platin-Struktur ist vollständig getrennt. Das bisherige Platin sieht nur eine Markierung an der Stelle, an der sich die neue Platinum-Organisation abgetrennt hat.

## Bereich 1: Dokumentenarchiv

Ein Benutzer sieht nur die Materialien, zu denen ihn seine Rolle berechtigt.

- **Arten von Materialien**: Video, Sprachaufnahme, Textdokument, Präsentation. Ein Material kann mehrere Sprachversionen haben. Standardmäßig sieht der Benutzer die Version in seiner Sprache (fehlt sie, die polnische) und kann auf eine andere umschalten.
- **Zugriffsregel**: Jedes Material hat eine Mindestrolle, und Personen mit dieser oder einer höheren Rolle sehen es. Die Beförderung in eine höhere Rolle erhält den Zugriff auf alle Materialien der niedrigeren Rollen und fügt die Materialien der neuen Ebene hinzu.
- **Grundfunktionen**: Durchsuchen nach Kategorien, Suche, Abspielen von Video und Audio in der Anwendung, Vorschau von Präsentationen.
- **Hinzufügen von Materialien**: Materialien fügen der SuperAdministrator und die Administratoren hinzu und vergeben ihnen eine Mindestrolle.

## Bereich 2: Konten und Struktur

Ein Konto hat drei Zustände: **wartet auf Aktivierung** → **aktiv** ↔ **gesperrt**. Stufe 1: Ein wartendes Konto kann sich nur anmelden, um das Profil zu vervollständigen; es hat keine operativen Möglichkeiten (Sponsern, Links erzeugen, Konten anlegen usw.) und keinen Zugriff auf das Archiv. Wenn der Inhaber alle erforderlichen Angaben macht und die Einwilligungen erteilt, erhält das Konto automatisch die Markierung „Profil vervollständigt“, und die berechtigte Person (ein Platin in der eigenen Organisation, ein Administrator oder der SuperAdministrator) erhält eine Nachricht. Sie aktiviert das Konto (erst nach vervollständigtem Profil, Entscheidung 95) und gibt ihm die passende Rolle; die Aktivierung (Stufe 2) schaltet alle operativen Möglichkeiten und den Zugriff auf die Materialien der Rolle Allgemein frei. Der Kontozustand ist getrennt vom Status, der nur eine vom direkten Platin aktualisierte Information ist. Jeder Partner, unabhängig von der Rolle, sieht die gesamte Struktur unter sich, mit Ausnahme abgetrennter Platinum-Organisationen, samt allen Kontodaten.

**Weg eines Kontos von der Erstellung bis zur Aktivierung**

| Schritt | Konto aus einem Registrierungslink | Konto aus einem Import | Kontozustand | Profil |
| --- | --- | --- | --- | --- |
| 1. Kontoerstellung | der Inhaber füllt das Formular aus dem Link aus, legt dabei das Passwort fest und ist sofort angemeldet | eine Person der oberen Linie importiert die Struktur; das Konto hat noch kein Passwort | Wartet auf Aktivierung | zu ergänzen |
| 2. Zugang zum Konto | hat er bereits (Passwort aus Schritt 1) | der Inhaber erhält einen 7 Tage gültigen Link und legt das Passwort fest | Wartet auf Aktivierung | zu ergänzen |
| 3. Vervollständigung des Profils | der Inhaber gibt Vorname, Nachname und Telefon an oder prüft sie und akzeptiert die Einwilligungen | ebenso | Wartet auf Aktivierung | vollständig; die berechtigte Person erhält eine E-Mail (nur einmal) |
| 4. Aktivierung | die berechtigte Person aktiviert das Konto | ebenso | Aktiv | vollständig |

Das Festlegen des Passworts allein ändert weder den Kontozustand noch den Profilzustand. Das Profil wird in Schritt 3 vollständig, und die Aktivierung ist erst danach möglich (Entscheidungen 73, 85, 95, 96). Ein einmal vervollständigtes Profil bleibt vollständig. Bis zur Aktivierung ist es schreibgeschützt (Entscheidung 117); nach der Aktivierung ändert es der Inhaber frei.

**Methoden der Kontoerstellung**

| Methode | Der Anlegende muss kennen | Was der Kontoinhaber erhält | Was der Inhaber angibt |
| --- | --- | --- | --- |
| Manuelle Kontoerstellung (Login = E-Mail) | E-Mail-Adresse | Benachrichtigung über die Kontoerstellung | Passwort, für WhatsApp verwendete Telefonnummer |
| Einladung per E-Mail | E-Mail-Adresse | E-Mail mit Link zum Registrierungsformular | Passwort, E-Mail-Adresse, für WhatsApp verwendete Telefonnummer |
| Link oder QR-Code | für WhatsApp verwendete Telefonnummer | Nachricht mit Link oder QR-Code zum Formular | Passwort, E-Mail-Adresse, für WhatsApp verwendete Telefonnummer |

Vor der Aktivierung wird das Konto des Partners um die zuvor festgelegten Daten ergänzt:

- Vor- und Nachname,
- Partnernummer (ABO# / Numer PA / Geschäftspartnernummer) und das Land, das sie ausgestellt hat (leer nur bei einem Administrator ohne Nummer, Entscheidung 97),
- Nummer des direkten Sponsors (bei Einladung per E-Mail oder Link ergibt sie sich aus dem Link: die einladende Person oder eine Person aus ihrer Downline, die beim Erzeugen des Links angegeben wurde),
- Einwilligungen.

**Erste Konten und Anmeldung**

- Konten entstehen aus Registrierungslinks, nicht aus einem öffentlich zugänglichen Formular. Das Formular enthält: E-Mail-Adresse, Passwort (mit Bestätigung), Land (Auswahl aus einer Liste, standardmäßig PL) und die Partnernummer des Kontoinhabers. Die übrigen Daten werden vor der Aktivierung ergänzt. Der Link kann mehrfach geöffnet werden, um die Registrierung zu beginnen, verliert aber seine Gültigkeit, sobald das Konto gespeichert ist, und ohne Speicherung 72 Stunden nach seiner Erzeugung. Der Empfänger des Links (E-Mail oder Telefon) ist bei der Erzeugung Pflicht; der Link selbst wird nur einmal angezeigt (Entscheidung 82).
- Ein zweiter Weg: Import eines Strukturexports aus Amway (Entscheidung 96). Die Konten entstehen ohne Passwort; der Inhaber legt es über einen 7 Tage gültigen Link fest, den ihm eine Person der oberen Linie sendet, und vervollständigt dann Profil und Einwilligungen. Die Datei darf auf Polnisch oder Englisch sein, und es werden Zeilen aus den Ländern der SLOS/CLOS-Gruppe der Organisation importiert (Entscheidung 98). Ist die erste Zeile der Datei die Person, für die importiert wird, wird sie übersprungen und nur ihre Downline importiert (Entscheidung 99). Nach dem Import bleibt ein Bericht mit den übersprungenen Personen und den Gründen, und das Log enthält die Zahlen der Übersprungenen nach Grund (Entscheidung 100). Personen mit fehlender oder verwendeter E-Mail kommen ins Wartezimmer, aus dem die obere Linie sie per Link einlädt, und der Automat setzt sie und ihre Leute an den gemerkten Platz der Struktur (Entscheidung 101). Statt eines Links kann die obere Linie auch die E-Mail-Adresse dieser Person eintragen: Dann entsteht ein Konto ohne Passwort, wie beim Import, am selben Platz, und der Link zum Festlegen des Passworts wird separat gesendet (Entscheidung 107). Den Empfehlenden einer Person aus der Datei bestimmen die Spalte „ABO Level“ / „Poziom PA“ und die Reihenfolge der Zeilen: Es ist die nächste Person darüber mit einer um eins niedrigeren Ebene (Entscheidung 109).
- Land der Partnernummer (Entscheidungen 92 und 94): zweistelliger ISO-Code, ausgewählt aus der Liste (Eintrag „PL - Polen“: Code und Name in der Sprache der Oberfläche, nach Code sortiert) der Länder der SLOS/CLOS-Gruppe der Organisation, also der Gruppe des Landes ihres Platins an der Wurzel (für eine Organisation aus Polen: PL, SI, SK, HU, RO, HR, BG, CZ, LV, EE, LT, UA, TR). Ein Link der Art „Platinum“ lässt jedes konfigurierte Land zu. Die Nummer besteht nur aus Ziffern, 6–12 Zeichen; das Paar Land + Nummer ist eindeutig.
- Der Link trägt den Sponsor und die Organisation, daher fragt das Formular nicht nach der Nummer des Sponsors oder des Platins. Das direkte Platin ergibt sich aus dem Organisationsschema und ist kein Kontofeld. Der Einladende kann beim Erzeugen des Links sich selbst oder eine Person aus seiner Downline als Sponsor angeben.
- Die ersten Konten sind Platins. Der SuperAdministrator erzeugt einen Link der Art „Platin“; nach dem Ausfüllen des Formulars legt die Anwendung ein neues Schema an und erstellt darin das Konto als Wurzel der Organisation mit der Rolle Platinum (Beförderung einer Organisation mit leerer Downline). Die Nummer des Sponsors des Platins (einer Person außerhalb der Organisation, oft außerhalb der Anwendung) ist eine Angabe, die um die Verknüpfung ergänzt wird, sobald diese Person in der Anwendung erscheint. Das Konto eines solchen Platins ist nicht sofort aktiv: Es durchläuft dieselben zwei Stufen wie jedes Konto.
- Anmeldung: E-Mail und Passwort (beim Festlegen muss das Passwort bestätigt werden; es hat 10–128 Zeichen, ohne vorgeschriebene Zeichenklassen, Entscheidung 115), eine eigene Lösung im Backend. Die E-Mail-Adresse wird beim Festlegen des Passworts über einen Link und bei der Registrierung über einen Link mit einem sechsstelligen Code bestätigt (Entscheidung 116). Benachrichtigungen und Einladungen versendet MailerSend. Wer das Passwort vergisst, nutzt „Passwort vergessen“ auf der Anmeldeseite (Entscheidung 125): An die Anmeldeadresse geht ein einmaliger, eine Stunde gültiger Link (höchstens 1 pro Minute und 3 pro Stunde; ein neuer hebt den vorherigen auf). Die Antwort der Anwendung verrät nicht, ob ein Konto existiert. Ein gesperrtes Konto erhält keinen Link, ein Konto ohne Passwort erhält ihn von einer Person der oberen Linie. Nach der Änderung enden alle Sitzungen und vertrauenswürdigen Geräte, der Inhaber erhält eine E-Mail, und 2FA bleibt eingeschaltet. Zwei-Faktor-Authentifizierung (2FA): siehe unten (Entscheidung 124).

**Zwei-Faktor-Authentifizierung (2FA)** (Entscheidung 124; Stufe 1, der E-Mail-Code, am 29.12.2026 umgesetzt, noch nicht ausgerollt; Stufe 2, Passkeys, 29.12.2026, ebenfalls noch nicht ausgerollt; Stufe 3, TOTP, 29.12.2026, ebenfalls noch nicht ausgerollt; die Liste der Funktionen nur mit 2FA: eine spätere Stufe)

- Jeder kann 2FA unter „Mein Profil“ ein- und ausschalten. Das Ausschalten muss mit dem zweiten Faktor bestätigt werden.
- Verfahren zur Wahl nach dem Einschalten: Code per E-Mail (immer an die Anmeldeadresse), Passkeys (mehrere möglich) und eine TOTP-App (QR-Code und Textschlüssel). SMS wird wegen der Kosten nicht verwendet.
- Anmeldung: Passwort, dann der zweite Faktor; die Sitzung entsteht erst nach beidem. Ein Passkey erlaubt auch die Anmeldung ohne Passwort.
- Einmalige Wiederherstellungscodes und die Option „diesem Gerät 30 Tage vertrauen“.
- Neue Wiederherstellungscodes werden einmal angezeigt, mit Symbolen zum Kopieren und zum Herunterladen als .txt-Datei. „Weiter“ funktioniert erst nach dem Kopieren oder Herunterladen und fragt vor dem Ausblenden der Codes nach („Zurück“ / „Weiter“) (Entscheidung 133).
- Wer sich nur mit Passwort anmeldet, sieht danach ein Fenster mit der Empfehlung, 2FA einzuschalten: Es lässt sich schließen oder führt zu den Einstellungen im Profil. Der Hinweis auf nicht verfügbare Funktionen erscheint nur bei Personen, die solche Funktionen haben.
- Funktionen nur mit eingeschalteter 2FA: Strukturimport, Organisations-Mailing, Sperren und Entsperren von Konten, Ändern von Rollen und Status, Bearbeiten fremder Daten, Zurücksetzen fremder 2FA. Die Einschränkung wird erst aktiviert, wenn alle Verfahren in der Produktion funktionieren. 2FA verleiht keine Berechtigungen: Die Berechtigungsmatrix gilt weiterhin.
- Der Link zum Setzen des Passworts umgeht 2FA nicht: Bei eingeschalteter 2FA ist nach dem Setzen des Passworts der zweite Faktor nötig.
- Zurücksetzen fremder 2FA: dieselben Personen, die dieser Person einen Link zum Setzen des Passworts ausstellen können; Eintrag im Protokoll und E-Mail an den Kontoinhaber. Der SuperAdministrator erhält den Zugang über ein Skript auf dem Server zurück.
- Passkeys sind an die Domain `dmbglobal.pl` gebunden.
- Passkeys (Entscheidung 126): Hinzufügen im Profil bei eingeschalteter 2FA und nach erneuter Bestätigung, höchstens 10. Ein Schlüssel, der die Person prüft (Touch ID, PIN), meldet ohne E-Mail und Passwort an; er kann auch die Anmeldung nach dem Passwort bestätigen. Wer einen Passkey hat, erhält den E-Mail-Code nicht automatisch, sondern auf Wunsch. Mit Passkey und Wiederherstellungscodes lässt sich der E-Mail-Code ausschalten; das Entfernen des letzten Passkeys schaltet ihn wieder ein. Ausschalten und Zurücksetzen der 2FA entfernen die Passkeys. Beim Hinzufügen und Entfernen eines Passkeys und beim Umschalten des E-Mail-Codes erhält der Inhaber eine E-Mail.
- Authenticator-App (Entscheidung 127): eine je Konto, im Profil nach Bestätigung hinzugefügt (QR-Code und Textschlüssel), wirksam erst nach Eingabe eines Codes aus ihr; sie hat einen eigenen Namen und wird wie ein Passkey angezeigt (Name, Datum, letzte Nutzung), der Name erscheint auch bei der Anmeldung; zum Wechseln entfernt man die App und fügt die neue hinzu (Entscheidung 130). Ein Code gilt einmal, mit 30 s Toleranz in beide Richtungen. Das Geheimnis liegt verschlüsselt in der Datenbank, der Schlüssel dazu nicht. Wer eine App oder einen Passkey hat, erhält den E-Mail-Code nicht automatisch und kann ihn ausschalten (mit Wiederherstellungscodes). Ausschalten und Zurücksetzen der 2FA entfernen die App.
- Vertrauenswürdige Geräte (Entscheidung 131): Liste im Profil (Browser und System, Datum, Gültigkeit, welches das aktuelle ist); eines oder alle lassen sich ohne erneute Bestätigung entfernen. Ein entferntes Gerät durchläuft wieder den zweiten Schritt. Die IP-Adresse wird nicht gezeigt.
- Entfernte Passkeys (Entscheidung 132): Die Anmeldung mit einem unbekannten Passkey hat eine eigene Meldung; die Anwendung meldet dem Browser entfernte Passkeys (bei der Anmeldung, beim Entfernen und beim Ausschalten der 2FA) und empfiehlt, sie im Passwortmanager zu löschen. Die Schaltfläche bleibt, weil das Konto vor der Anmeldung unbekannt ist.
- Reihenfolge der Anmeldung (Entscheidung 128): In einem Browser, in dem ein Passkey benutzt wurde, fragt die Anmeldeseite sofort danach; nach Abbrechen oder „Mit Passwort anmelden“ erscheint das Formular. Nach dem Passwort: der Code aus der App, ohne App der Passkey; dann der E-Mail-Code (auf Wunsch gesendet), zuletzt ein Wiederherstellungscode. Der Browser merkt sich nur, dass ein Passkey benutzt wurde, nichts über die Person.
- Regeln für Codes: 10 Minuten gültig, erneuter Versand nach 60 s, höchstens 5 pro Stunde, 5 Versuche je Code und 10 Fehleingaben je Konto in 15 Minuten. Das Einschalten der 2FA beendet die übrigen Sitzungen; beim Ein-, Ausschalten und Zurücksetzen erhält der Inhaber eine E-Mail.

**Kontoverwaltung**

- Ändern und Ergänzen der Kontodaten: Die eigenen Daten bearbeitet immer der Inhaber (auch vor der Aktivierung). Vorname, Nachname und Telefon eines fremden Kontos korrigiert ein Platin in der eigenen Organisation, ein Administrator in seiner Downline oder der SuperAdministrator; Partnernummer und Land nur der SuperAdministrator (Entscheidung 85), und auch er nur innerhalb der Ländergruppe der Organisation (Entscheidung 92). Die E-Mail-Adresse eines fremden Kontos kann nur korrigiert werden, solange der Inhaber noch kein Passwort festgelegt hat, und zwar von denselben Personen wie bei Name und Telefon; ein zuvor gesendeter Link zum Festlegen des Passworts funktioniert dann nicht mehr (Entscheidung 108).
- Einwilligungen zum 30.11: eine einzige Annahme der Nutzungsbedingungen und Einwilligungen, gespeichert mit Zeitstempel; Texte und Versionen der Einwilligungen kommen mit dem Modul Einwilligungen. Das Profil ist vollständig, wenn Vorname, Nachname, Telefon und Einwilligungen vorliegen; das Platin der Organisation erhält darüber eine Nachricht (ist es das Platin selbst oder ist es inaktiv, die SuperAdministratoren).
- Jeder aktive Partner sieht sich selbst und seine Downline; der SuperAdministrator sieht alle Organisationen.
- Eine Einladung widerruft ihr Urheber oder der SuperAdministrator. Eine neue Einladung an eine E-Mail-Adresse widerruft die offenen Einladungen desselben Urhebers an dieselbe Adresse (Entscheidung 118). Für eine Adresse, die schon ein Konto hat, wird keine Einladung erstellt (Entscheidung 119).
- Aktivieren, Sperren und Entsperren eines Kontos, Ändern der Rolle, Ändern des Status und Befördern zu Platinum: nur ein Platin in der eigenen Organisation, ein Administrator und der SuperAdministrator.
- Ein neues Konto erhält die Rolle Allgemein; den Zugriff auf die Materialien dieser Rolle und die operativen Möglichkeiten schaltet erst die Aktivierung frei.

**Validierungsregel**: Der Sponsor muss zur selben Platin-Struktur gehören wie das direkte Platin. Die Anwendung prüft das beim Ergänzen der Daten und lehnt unstimmige Nummern ab. Ein Kunde ist der Platin-Struktur seines einladenden Partners zugeordnet. Wird ein Kunde Partner, kann er einen anderen Sponsor angeben, auch aus einer anderen Platin-Struktur. Dann gelangt er dorthin, wohin der neue Sponsor weist, und der einladende Partner bleibt in seiner Historie. Der einladende Partner und sein Platin werden über den Wechsel des Kunden in eine andere Struktur benachrichtigt.

Bei manueller Kontoerstellung erhält der Inhaber eine Benachrichtigung mit der Bitte, ein Passwort festzulegen und seine WhatsApp-Nummer anzugeben. Bis dahin trägt das Konto die Markierung „Verifizierung übersprungen“, die nach Bestätigung der Daten verschwindet.

**Beförderungen und Abtrennung der Struktur**

- Ein Platin ist der Administrator seiner Organisation: Darin vergibt es Rollen, ändert Status und befördert zu Platinum, ausschließlich manuell und ohne Vorschlagslogik in der Anwendung. Es ändert weder seine eigene Rolle noch seinen Status. Personen mit höheren Pins handeln nicht in fremden Strukturen.
- Ein Administrator (Flag) kann dasselbe gegenüber allen Konten in seiner Downline tun, unabhängig von seiner Stelle in der Struktur, setzt aber nicht das Administrator-Flag. Das Flag setzen der SuperAdministrator (überall) und ein Platin (in der eigenen Organisation, außer bei sich selbst und einem anderen Platin).
- Der SuperAdministrator entsteht beim Start der Anwendung, legt die ersten Konten an, vergibt Qualifikationen und das Administrator-Flag und befördert Platin.
- Die Beförderung zu Platinum, egal wer sie vergibt, verschiebt die gesamte Organisation dieser Person in ein eigenes Schema in PostgreSQL (das direkte Platin ergibt sich aus dem Schema und ist kein eigenes Kontofeld). Ab diesem Moment verwaltet das neue Platin seine Organisation selbst. Das bisherige Platin sieht nur einen Eintrag: wer wann befördert wurde (Markierung am Konto, Entscheidung 87). Die beförderte Person erhält eine E-Mail, und ungenutzte Registrierungslinks von Einladenden außerhalb ihres Zweigs verfallen. Es gibt keine Daten oder Zusammenfassungen der abgetrennten Organisation.
- Eine Herabstufung eines Platins sehen wir nicht vor: Die Rolle Platinum kann nicht gesenkt werden (das Konto kann nur gesperrt werden).

**Wechsel des Sponsors, Entfernung aus der Struktur, Kontosperre**

- Wechsel des Sponsors: Jeder Partner kann ihn für seine Downline vornehmen, unabhängig von der Rolle, sofern er Vorfahre (oder er selbst) sowohl der verschobenen Person als auch des neuen Sponsors ist. Die Downline der verschobenen Person geht mit ihr. Der Vorgang wirkt nur innerhalb einer Organisation; der neue Sponsor darf weder die verschobene Person sein noch zu ihrer Downline gehören. Wurzeln von Organisationen (Platins) werden so nicht verschoben. Das Konto behält das feste Feld „eingeladen von“, und der bisherige Sponsor bleibt im Protokoll. Der neue Sponsor muss ein aktives Konto sein; ein SuperAdministrator kann Personen auch unter ein Konto verschieben, das auf Aktivierung wartet, und unter ein solches Konto eine Struktur importieren (Entscheidung 110) sowie mit einem solchen Konto als Sponsor einladen (Entscheidung 112). Per E-Mail benachrichtigt werden die verschobene Person, der neue Sponsor und der bisherige Sponsor, jeweils nur bei aktivem Konto (Entscheidungen 86 und 111).
- Entfernung aus der Struktur: Die von der entfernten Person gesponserten Personen gehen zu deren Sponsor über. Das Konto wird als aus der Struktur entfernt markiert (Datum, von wem, Sponsor zum Zeitpunkt der Entfernung), gesperrt und verschwindet aus Baum und Listen; die Zeile bleibt, und die Partnernummer bleibt reserviert. Das ist keine Löschung der Daten der Person (Anonymisierung ist ein eigener Vorgang). Man kann weder sich selbst noch die Wurzel einer Organisation entfernen. Entfernen dürfen ein Platin in seiner Organisation, ein Administrator in seiner Downline und der SuperAdministrator; die Wiederherstellung entfernter Konten ist nicht Teil der Version 1. Die Entfernung versendet keine Nachrichten (Entscheidung 86).
- Kontosperre (im Code `DEACTIVATED`, Entscheidung 106): Sperren und entsperren dürfen ein Platin in der eigenen Organisation, ein Administrator und der SuperAdministrator. Ein gesperrtes Konto kann sich nicht anmelden (serverseitige Sitzungen, daher ist die Sperre sofort wirksam), bleibt im Baum mit Rolle, Status und Daten, und seine Downline ändert sich nicht. Es fällt aus dem Organisations-Mailing heraus, und seine ungenutzten Registrierungslinks verfallen. Das Entsperren erfordert keine Registrierung; Rolle und Status bleiben. Das Entsperren stellt den Zustand vor der Sperre wieder her (Entscheidung 114): Ein Konto, das bereits aktiviert war, kehrt als aktiv zurück, ein Konto, das nie aktiviert war, als wartend auf Aktivierung und wartet auf die Entscheidung einer berechtigten Person. Ein Konto ohne vervollständigtes Profil kehrt immer als wartend zurück, damit sich der Inhaber anmelden und es vervollständigen kann (Entscheidung 106). Das Platin selbst (die Wurzel der Organisation) aktivieren, sperren und entsperren der SuperAdministrator oder ein Administrator in seiner oberen Linie (Entscheidung 95). Gesperrtes Platin: Die Organisation arbeitet weiter und wird vom Administrator und SuperAdministrator verwaltet; ein Platin weiter oben in der Linie kann Rolle und Status ändern, aber nicht sein Konto sperren.

## Bereich 3: Kontakte

Die Anwendung speichert jede Interaktion mit einem Kontakt: wann sie stattfand, auf wessen Initiative und wie sie endete. So weiß der nächste Partner, dass die Person bereits bei einem BOM war.

Schema der Kontaktwege: BOM und POM (z. B. MRA, MyBODY.ID) führen über die Erfassung der Interaktion zu drei Ergebnissen: Partner, Kunde, kein Interesse. Alle Wege enden mit derselben Erfassung der Interaktion. Ein Kunde kann später seinen Status zu Partner ändern.

**Wege**

1. **BOM-Treffen** (Business Opportunity Meeting): Kontakt, Einladung, Terminvereinbarung (online oder vor Ort), Präsentation der Geschäftsmöglichkeiten, Ergebnis.
2. **POM-Treffen** (Product Opportunity Meeting): Präsentation von Produkten und Lösungen. Jede Lösung kann einen eigenen Ablauf haben, z. B. zwei Lösungen aus dem Bereich Wellbeing:
    1. **MRA**: Einladung, Anlegen eines Kundenkontos mit Einwilligungen, Unterzeichnung einer Erklärung über fehlende Kontraindikationen auf Papier (das Dokument bleibt beim Partner, in der Anwendung nur eine Markierung), Test, Bericht mit Empfehlungen (z. B. Gewohnheiten ändern, Arzt konsultieren), Ergebnis.
    2. **MyBODY.ID**: Gespräch über Gesundheit in einer Gruppe von etwa 5 Personen, Einzeltreffen mit einem kurzen MRA-Test, Entscheidung über den MyBODY.ID-Test auf eigene Kosten, Übergabe der Probe an das Labor, der Bericht geht direkt an die Person, Ergebnis.

Die Liste der Produkte und Lösungen ist offen. Eine neue Lösung wird als weiterer Katalogeintrag hinzugefügt, ohne Codeänderungen.

**Ergebnisse jedes Weges**

- **Partner**: Die Person erhält eine Amway-Partnernummer und ein Konto in der Anwendung (Bereich 2), und ihr Sponsor ist der Partner, der die Interaktion geführt hat.
- **Kunde**: erhält ein Konto in der Anwendung mit Angabe des einladenden Partners, kauft ohne Rabatt und kann später Partner werden.
- **Kein Interesse**: Die Person kann Marketing-Einwilligungen hinterlassen, und der Kontakt läuft über Mailinglisten und SMS weiter.

**Kundenkonto**

- Ein Kunde registriert sich nur: Er füllt ein einfaches Formular mit Kontaktdaten aus, gibt den einladenden Partner an und kreuzt die Einwilligungen an.
- E-Mail und Telefon werden verifiziert, damit die Einwilligungen sicher von der richtigen Person stammen.
- Ein Administrator kann ein Kundenkonto ohne Verifizierung anlegen. Das Konto trägt dann die Markierung „Verifizierung übersprungen“.
- Ein Kunde hat keinen Zugriff auf das Archiv oder die Struktur.

Ein Kontakt kann einen Weg mehrfach durchlaufen, auch mit einem anderen Partner. Für eine schnelle Übersicht ist beim Kontakt der letzte Partner gespeichert, der zum BOM eingeladen hat, und der letzte, der einen MRA-Test durchgeführt hat. Die vollständige Historie wird aus dem Systemprotokoll rekonstruiert, ohne eigene Funktion. Das Protokoll sehen uneingeschränkt der SuperAdministrator, ein Administrator in seiner Downline sowie ein Platin im Umfang seiner Struktur und der damit verbundenen Kontakte, Kunden und Partner. Protokolleinträge löschen wir nicht. Wir überwachen seine Größe und reagieren, wenn es stark wächst, um keine Informationen zu verlieren und Ressourcen vernünftig zu nutzen.

**Sichtbarkeit der Kontakte**

- Kontakte sind für ganz DMB gemeinsam, über Platin-Strukturen hinweg.
- Ein Platin hat uneingeschränkten Zugriff auf Kontakte, auch aus anderen Platinum-Organisationen.
- Ein Partner mit einer Rolle unterhalb von Silver kann einen Kontakt nach Telefon oder E-Mail suchen, bevor er ihn registriert. Er erhält nur die Information über eine Spur in DMB, z. B. „hat einen MRA-Test gemacht“, „war beim BOM“, „hat ein Konto“.
- Details (wer, wann, bei wem) sehen die Rollen Silver und Platinum sowie Administrator und SuperAdministrator. Die Schwelle ist konfigurierbar. Niedrigere Rollen wenden sich für Details an ihr nächstes Platin.

## Mailing

Die gesammelten Kontaktdaten dienen zwei Arten von Versendungen.

| Art | Empfänger | Grundlage |
| --- | --- | --- |
| Organisations-Mailing | Partner, unter Berücksichtigung der Rollen | Kommunikation innerhalb der Organisation |
| Marketing-Mailing | Kunden und Kontakte | gesammelte Marketing-Einwilligungen, getrennt für jeden Kanal |

Das Marketing-Mailing verwirklicht das dritte übergeordnete Ziel der Anwendung, das E-Marketing. Zum Termin 30.11 kommen das Organisations-Mailing und die gemeinsame Grundlage der Versendungen (Benachrichtigungswarteschlange und E-Mail-Adapter); das Marketing-Mailing (Kontakte, Einwilligungen, Versand) ist auf die nächste Phase verschoben.

Versendungen übernimmt MailerSend. Mailings versenden: ein Platin an seine Organisation sowie ein Administrator und der SuperAdministrator an ihre Reichweite. Gesperrte Konten erhalten kein Organisations-Mailing, auf Aktivierung wartende ebenfalls nicht (Entscheidung 88). Der Absender wählt die niedrigste Rolle der Empfänger (es erhalten sie Personen mit dieser und höheren Rollen); der Inhalt ist auf Polnisch, mit optionalen Versionen DE und EN. Das Mailing geht an die Partner in der Reichweite des Absenders, ohne die Platins abgetrennter Organisationen.

## Datenmodell (Entwurf)

Gemeinsame Daten liegen im Hauptschema, und jede Platin-Struktur hat ein eigenes PostgreSQL-Schema. Den Strukturbaum bilden die Verknüpfungen Partner → Sponsor. Das direkte Platin ist für die ganze Struktur gemeinsam.

| Entität | Schema | Wichtigste Felder |
| --- | --- | --- |
| Rolle | Haupt | Name, Ebene in der Hierarchie |
| Platin (Organisationsregister) | Haupt | Schemaname, Wurzel (Konto des Platins), Quellschema (aus dem die Organisation abgetrennt wurde), wer befördert hat, Datum der Beförderung, Sponsor des Platins zum Zeitpunkt der Beförderung; per Platin-Link gegründete Organisationen haben kein Quellschema. Die angegebene Nummer des Sponsors des Platins (außerhalb der Organisation) wartet auf Klärung |
| Konto (Verzeichnis) | Haupt | E-Mail, Datum der E-Mail-Bestätigung (Entscheidung 116), Passwort (Hash), Organisationsschema, SuperAdministrator, Sprache, Partnernummer und Land (gemeinsam eindeutig, wenn eine Nummer existiert; leer bei einem Administrator ohne Nummer, Entscheidung 97) |
| Wartezimmer des Imports | Haupt | Organisation, Anker und Importierender, Partnernummer und Land, Vor- und Nachname, Telefon, Grund (keine E-Mail / E-Mail verwendet), Empfehler aus der Datei, Ersatz-Empfehler, Datum der Verwendung oder Entfernung (Entscheidung 101) |
| Ausstehende Platzierung | Haupt | Organisation, Konto, Nummer und Land des Empfehlers, unter den es nach dessen Registrierung kommen soll (Entscheidung 101) |
| Zwei-Faktor-Authentifizierung | Haupt | Konto, Verfahren (E-Mail, Passkeys: Kennung und öffentlicher Schlüssel, TOTP: verschlüsseltes Geheimnis), Hashes der Wiederherstellungscodes, vertrauenswürdige Geräte, Fehlversuche (Entscheidung 124) |
| Token zum Zurücksetzen des Passworts | Haupt | Token-Hash, Konto, Gültigkeit, Nutzung, Widerruf (Entscheidung 125) |
| Sitzung | Haupt | Token-Hash, Konto, Gültigkeit, Widerruf |
| Postausgang (Benachrichtigungen) | Haupt | Nachrichtentyp, Empfänger, Sprache, Vorlagendaten (nach dem Versand gelöscht), Zustand, Versuche, Mailing |
| Organisations-Mailing | Haupt | Absender, niedrigste Rolle der Empfänger, Betreff und Inhalt (PL sowie optional DE und EN), Anzahl der Empfänger |
| Einladung (Link) | Haupt | Einladender, Sponsor, Organisationsschema, Art (Platin / Partner), Empfänger (E-Mail oder Telefon), Ablauf (72 Std.), Nutzung (verfällt, sobald das Konto gespeichert ist) |
| Partner | Platin | Vorname, Nachname, E-Mail, Telefon (WhatsApp), Partnernummer, Land der Nummer, Sponsor, eingeladen von (fest), Rolle, Status (Tätig, Nicht tätig, LeaderClub, GoMagic, DiamondSchool), Kontozustand (wartet auf Aktivierung / aktiv / gesperrt), Profil vervollständigt (Datum), Einwilligungen angenommen (Datum), aus der Struktur entfernt (Datum, von wem, Sponsor zum Zeitpunkt der Entfernung), Titel (Pin, nur beim Platin), Verifizierung (durchgeführt / vom Administrator übersprungen) |
| Rollenhistorie | Platin | Partner, Rolle, Datum, wer vergeben hat |
| Material | Haupt | Typ, Mindestrolle; Sprachversionen: Sprache, Titel, Datei |
| Kontakt | Haupt | Vorname, Kontaktdaten, Status (Kontakt, Kunde, Partner), einladender Partner, letzter BOM-Partner, letzter POM-Partner je Lösung (z. B. MRA), Amway-Kundennummer (beim Kunden), Verifizierung (durchgeführt / vom Administrator übersprungen), MRA-Erklärung abgegeben (Markierung, Datum, Partner) |
| Systemprotokoll | Haupt | jeder Vorgang in der Anwendung: wer, wann, was, an welchem Objekt, Wert vorher und nachher, IP-Adresse, Browser und System (Header User-Agent) |
| Einwilligung | Haupt | Kontakt, Art der Einwilligung, Text, Datum, Kanal, Widerruf |
| Produkt / Lösung | Haupt | Name, Bereich (z. B. Wellbeing), ob eine Erklärung oder Einwilligungen nötig sind, aktiv; offener Katalog, z. B. MRA, MyBODY.ID |

Kontakte müssen zwischen Strukturen sichtbar sein, damit ein Partner weiß, dass die Person bereits bei jemand anderem beim BOM war. Deshalb sind Kontakte für ganz DMB gemeinsam und liegen im Hauptschema.

## Einwilligungen, DSGVO und Gesundheitsdaten

Die Anwendung speichert keine Gesundheitsdaten. Vor einem MRA-Test unterschreibt die Person auf Papier eine Erklärung über fehlende Kontraindikationen (Stents, Herzschrittmacher, Schwangerschaft), und in der Anwendung bleibt nur eine Markierung.

- **Erklärung über fehlende Kontraindikationen**: Das unterschriebene Dokument bewahrt der Partner auf, der den Test durchführt. Die Anwendung speichert nur die Markierung „Erklärung abgegeben und unterschrieben“, mit Datum, Formularversion und Partner, ohne Antworten und ohne Scan.
- **Mit einem Anwalt zu klären**: ob schon die Markierung selbst als Gesundheitsdatum gilt.
- Die Ergebnisse des MyBODY.ID-Tests gehen direkt an die Person, daher speichert die Anwendung sie nicht.
- Jede Marketing-Einwilligung muss Datum, Kanal und Text haben, und die Person muss sie widerrufen können.

**Antrag auf Löschung der Daten**: Die Daten der Person werden überall unumkehrbar anonymisiert (Konto, Kontakte, Werte „vorher und nachher“ und IP-Adressen im Protokoll), und die Protokolleinträge bleiben. Die Ereignishistorie bleibt erhalten, aber es lässt sich nicht mehr feststellen, wen sie betraf.

**Sicherungen** (Entscheidung 90): manueller Datenbank-Dump (Schemas `app`, `drizzle`, `org_*`) in eine Zip-Datei in `backend/_backup/`, außerhalb von Git. Die Sicherung enthält personenbezogene Daten und bleibt daher auf der lokalen Festplatte des Eigentümers; nach einer Anonymisierung auf Antrag enthalten ältere Sicherungen die Daten weiterhin, deshalb muss die Anonymisierung nach dem Einspielen einer Sicherung wiederholt werden, und alte Sicherungen werden gemäß Aufbewahrungsfrist gelöscht (offene Frage).

Vor dem Start sollten diese Festlegungen mit einem Anwalt bestätigt werden.

## Offene Fragen

- [ ] Vom Administrator hinzugefügte Materialien: in der ganzen Anwendung sichtbar (nach Mindestrolle) oder nur in seiner Downline?
- [ ] Reichweite der Empfänger des Marketing-Mailings (Kontakte und Kunden sind strukturübergreifend gemeinsam): Wen darf ein Platin einladen, wen ein Administrator?
- [ ] Verifizierung der E-Mail durch einen Bestätigungslink vor Marketing-Versendungen (Einwilligungen ohne Adressverifizierung sind rechtlich schwach); mit einem Anwalt zu klären.
- [x] MailerSend-Tarif: seit 14.12.2026 kostenpflichtiger Hobby-Tarif (Limit von 10 000 Nachrichten, API: 120 Sendungen pro Minute; Entscheidung 102).
- [ ] Soll die Nummer des Sponsors des Platins ein eigenes Länderfeld haben (standardmäßig das Land des Kontoinhabers)?
- [ ] Kanal der Telefonverifizierung (SMS oder WhatsApp): Auswahl bei der Umsetzung, nach Verfügbarkeit und Preis der Dienste.
- [ ] Aufbewahrung und Löschung von Datenbanksicherungen nach einem Antrag auf Datenlöschung (Entscheidung 90).
- [ ] Mit einem Anwalt: Markierung der MRA-Erklärung, Anonymisierung bei einem Antrag auf Datenlöschung, Aufbewahrung des Protokolls ohne Löschung.
- [ ] Mit einem Anwalt: Darf ein Konto aus den Daten eines Amway-Exports (E-Mail, Telefon) vor der Einwilligung der Person angelegt und ihr eine E-Mail mit Link gesendet werden (Entscheidung 96); der Export trägt eine Vertraulichkeitsklausel von Amway.

Alle früheren Fragen sind geklärt; die Entscheidungshistorie steht in `docs/de/ustalenia-i-kontekst-de.md`.
