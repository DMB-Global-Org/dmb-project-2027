# dMb Projekt 2027 – mögliche zukünftige Funktionen

Stand: 31.12.2026. Funktionen, die analysiert, aber nicht zur Umsetzung freigegeben wurden. Nichts in dieser Datei ist eine Entscheidung oder Teil der Spezifikation; die Vorschläge müssen vor der Umsetzung bestätigt werden.

## Löschen einer Person mit ihrer gesamten Unterstruktur

Analyse vom 16.12.2026 (Backend 0.0.26). Status: **wird jetzt nicht umgesetzt**.

### Idee

Ein SuperAdministrator (zunächst nur er) wählt eine Person in der Struktur und löscht sie zusammen mit ihrer gesamten Unterstruktur, einschließlich der Personen, die noch ein Passwort setzen müssen, und der Personen im Warteraum. Ein erneuter Import derselben Datei stellt den gelöschten Teil wieder her. Hauptzweck: einen fehlerhaften Import rückgängig machen.

### Voraussetzung für die Wiederherstellung

Der Import erkennt Personen an der Geschäftspartnernummer und an der E-Mail (`backend/src/import/import.service.ts`, `takenOf`):

- eine Nummer, die zu irgendeinem Konto (auch einem aus der Struktur entfernten) oder zu einem offenen Eintrag im Warteraum gehört: die Zeile wird übersprungen,
- eine E-Mail, die zu irgendeinem Konto gehört: die Person kommt in den Warteraum, statt ein Konto zu erhalten.

Die Funktion muss also **Nummern und E-Mails freigeben**. Das heutige „Aus der Struktur entfernen“ (Entscheidung 72, `AccountsService.removeFromStructure`) tut das nicht: Die Zeile behält Nummer und E-Mail, und die Downline geht an den Sponsor über.

### Was die Funktion tun müsste

1. Die gesamte Unterstruktur erfassen, einschließlich der früher daraus entfernten Personen (sie haben `recommender_id = null` und müssen über `removed_recommender_id` gefunden werden). Sonst blockieren sie ihre Nummern.
2. Bei den Konten Nummer und Land leeren, die E-Mail durch eine technische ersetzen (die Spalte ist `not null`), das Passwort entfernen, Sitzungen und Links zum Setzen des Passworts widerrufen. Die Zeile in `app.accounts` lässt sich nicht löschen: `app.audit_log` verweist auf sie, und das Log ist unveränderlich (Trigger). Praktisch ist das eine Anonymisierung (Regel 9); bei der Umsetzung die übrigen personenbezogenen Daten (Vorname, Nachname, Telefon, Warteraum, Einladungen, Postausgang, Werte im Log) und die übrigen Fremdschlüssel auf Konten prüfen.
3. Die offenen Einträge in `app.import_waiting` aus diesem Zweig schließen (auch die, die ein gelöschtes Konto als Anker oder Ersatz-Sponsor nennen) und die Einladungslinks an sie sowie von den gelöschten Personen widerrufen.
4. Die Einträge dieser Konten in `app.pending_placements` löschen, damit die Automatik (Entscheidung 101) später niemanden umhängt.
5. Alles in einer Transaktion unter `RelationLoader.lockOrg`, mit Vorschau vor der Ausführung (Zahl der Konten, davon mit Passwort, Zahl der Einträge im Warteraum) und einem Logeintrag. Eine neue Aktion in der `can()`-Matrix, mit Tests.

### Was ein erneuter Import nicht wiederherstellt

- Die Personen erhalten neue Konten: Rolle General, ohne Passwort, ohne Profil und Einwilligungen. Wer schon aktiviert war, durchläuft das erneut.
- Manuelle Änderungen gehen verloren: Rollen, Status, Pins, Sponsorwechsel, für Personen im Warteraum eingetragene E-Mails (Entscheidung 107). Die Struktur kommt so zurück, wie sie in der Datei steht.
- Personen, die nicht in der Datei stehen, kommen nicht zurück, z. B. nach dem Import über einen Link registrierte.
- Nach dem Löschen von Person X muss der Anker des neuen Imports jemand über X sein. X kommt zurück, wenn X eine importierte Zeile dieser Datei ist.

### Vor der Umsetzung zu klären

1. **Ein Platin in der Unterstruktur.** Vorschlag: Das Löschen endet an der Grenze einer abgetrennten Platin-Organisation, so wie die Downline.
2. **Konten, die schon ein Passwort haben.** Vorschlag: standardmäßig gesperrt; der SuperAdministrator muss „auch aktivierte Konten löschen“ ausdrücklich ankreuzen.

## Versand des Meeting-Links aus der Anwendung

Notiert am 31.12.2026. Status: **derzeit nicht umgesetzt**. Heute sendet der Partner den Link zu einem dauerhaften Zoom-Raum von Hand, per E-Mail oder WhatsApp. Künftig könnte die Anwendung ihn mit fertigem Text an einen Kontakt senden.
