# dMb Projekt 2027 – stan realizacji zakresu na 30.11.2026

Stan na 01.01.2027. Plan realizacji: konta (3 metody), administrowanie kontem, promocja do Platinum z odpięciem schematu, mailing organizacyjny; mailing marketingowy poza zakresem (decyzja 78).

## Zrobione i wdrożone na produkcji

| Obszar | Zawartość | Decyzje |
| --- | --- | --- |
| Fundament | testy integracyjne na prawdziwym Postgresie, CI, schematy organizacji `org_*` i tor ich migracji, rejestr organizacji | 77 |
| Uprawnienia | silnik `can()` (macierz jako dane) z testem każdej komórki, fakty o relacjach (`RelationLoader`) | 64, 70, 71, 79, 81 |
| Logowanie | własne: hasła (scrypt), sesje po stronie serwera, ciasteczko `__Host-sid`, ograniczenie prób logowania, pierwszy SuperAdministrator | 63, 80 |
| Zaproszenia i rejestracja | link 72 h, pokazywany raz, rodzaje Partner/Platyna, rejestracja atomowa, numer Partnera (6–12 cyfr), auto-logowanie | 68, 69, 72–76, 82 |
| Poczta | skrzynka nadawcza z ponawianiem, adapter MailerSend, szablony PL/DE/EN | 67, 83 |
| Administrowanie kontem | profil i zgody, aktywacja/dezaktywacja, rola, status, edycja danych, lista struktury, unieważnianie zaproszeń | 73, 85 |
| Struktura | zmiana rekomendującego, usunięcie ze struktury, blokada zmian drzewa | 71, 72, 79, 86 |
| Promocja do Platinum | przeniesienie organizacji do osobnego schematu w jednej transakcji, znacznik u górnej linii, Platyna Platyny | 64, 77, 87 |
| Mailing organizacyjny | adresaci według roli i zasięgu, wersje językowe, historia z dostarczaniem | 67, 78, 88 |
| Frontend | logowanie, rejestracja z linku, profil, struktura, szczegóły konta z akcjami, zaproszenia, mailing, PL/DE/EN, jasny i ciemny motyw (granat i złoto) | 84 |
| Wdrożenie | gałąź `production`, domena `project2027.dmbglobal.pl`, wersje w nagłówku | 89 |
| Kopia zapasowa | ręczny `db:backup` (zip w `backend/_backup/`) i `db:restore` z potwierdzeniem hosta | 90 |
| Test dymny | kroki 1–2 na produkcji (02.12), kroki 3–4 z awansem do Platinum na lokalnej kopii produkcji (08.12); adres IP w logu poprawiony (`TRUST_PROXY_HOPS=4`), ciasteczko `__Host-sid` z `HttpOnly`, `Secure`, `SameSite=Lax` | 89 |
| Szmaragd i Diament | kwalifikacje powyżej Platinum tylko dla korzeni organizacji, uprawnienia Platyny, zmiana bez nowej organizacji, znaczki Platinum, Szmaragd i Diament w strukturze | 123 |
| Flaga „Jest Administratorem” | kwalifikacja Amway to tylko Ogólne…Platinum; flagę nadaje SuperAdministrator (wszędzie) i Platyna (w swojej organizacji), uprawnienia Administratora w dolnej linii konta z flagą, wpis w logu; dotychczasowi Administratorzy dostali flagę przez migrację | 122 |
| Kraj numeru Partnera | wybór z listy krajów grupy SLOS/CLOS organizacji (grupa Polski: 13 krajów), sprawdzany przy rejestracji i przy poprawianiu numeru przez SuperAdministratora | 92 |
| Tłumaczenia | test zgodności kluczy i zmiennych w `messages/{pl,de,en}.json` w CI; przegląd DE i EN interfejsu i e-maili, nazewnictwo i nazwa aplikacji | 93 |
| Dokumentacja | `docs/pl/` (wiążąca) z tłumaczeniami w `docs/en/` i `docs/de/` | – |
| Lista krajów | pozycje „PL - Polska” w języku interfejsu, kolejność według kodu | 94 |
| Aktywacja | tylko po uzupełnieniu profilu (także ponowna i aktywacja Platyny), podpowiedź na ekranie konta | 95 |
| Import struktury z Amway | ekran importu z podglądem, konta bez hasła, wysyłka linku do ustawienia hasła (7 dni), strona ustawienia hasła | 96 |
| Import: pliki PL i EN, kraje SLOS/CLOS, osoba, dla której importujemy | nagłówki polskie i angielskie, wiersze z krajów grupy organizacji, pominięcie pierwszego wiersza z numerem kotwicy, podpowiedź o języku pliku | 98, 99 |
| Raport z importu, ostrzeżenie przy awansie | karta z wynikiem i pominiętymi osobami, liczby pominiętych według powodów w logu, ostrzeżenie w oknie awansu | 100 |
| Poczekalnia importu i automat wpinania | osoby z brakującym lub zajętym e-mailem w poczekalni, link zaproszenia, wpinanie w zapamiętane miejsce przy rejestracji | 101 |
| Weryfikacja dwuskładnikowa, etap 1 | kod e-mail po haśle, kody zapasowe, zaufane urządzenia (30 dni), reset cudzego 2FA, okno z rekomendacją, sekcja „Bezpieczeństwo” w profilu; migracja 0016 | 124 |
| Reset hasła | „Nie pamiętam hasła” na stronie logowania, link na godzinę, e-mail po zmianie; migracja 0017 | 125 |
| Weryfikacja dwuskładnikowa, etap 2 | klucze dostępu (WebAuthn): logowanie bez hasła, drugi składnik, lista w profilu, wyłączanie kodu e-mail; migracja 0018 | 126 |
| Weryfikacja dwuskładnikowa, etap 3 | aplikacja TOTP z kodem QR, sekrety zaszyfrowane; migracje 0019–0020 | 127 |
| Kolejność logowania | klucz domyślnie w znanej przeglądarce, po haśle kolejno aplikacja, e-mail, kod zapasowy | 128 |
| Weryfikacja e-maila | kod 6 cyfr przy ustawianiu hasła z linku i przy rejestracji | 116 |

## Kontakty i Klienci, etap 1: w wydaniu na produkcję z 31.12.2026

Scalone do `main`; migracje 0021–0030 i migracja organizacji 0008.

| Obszar | Zawartość | Decyzje |
| --- | --- | --- |
| Dane, uprawnienia, log | kartoteka osoby, widoczność tylko dla opiekuna, dane w logu szyfrowane kluczem osoby, anonimizacja | 134, 142, 148, 150 |
| Ustawienia SuperAdministratora | dane spółki, wersjonowany regulamin i treści zgód, katalog zainteresowań | 135, 138, 145 |
| Kartoteki Partnera | zasady do akceptacji, lista, karta, szybki wpis, „Kopiuj wiadomość”, link do rejestracji Partnera, dziedziczenie po usuniętym koncie | 137, 141, 151, 155 |
| Formularz i kod QR | stały, unieważnialny kod Partnera, formularz publiczny w PL/DE/EN, ograniczenie zgłoszeń | 136, 140, 152 |
| Tryb gościa | blokada sesji po stronie serwera, powrót hasłem lub kluczem dostępu, przycisk „Dodaj osobę”, ikona na ekranie głównym | 136 |
| E-maile | podziękowanie z potwierdzeniem, informacja po szybkim wpisie z potwierdzeniem, edycja treści PL/DE/EN z podglądem i wysyłką próbną | 146, 153, 156 |
| Samoobsługa | link bez hasła: dane, zgody, zmiana e-maila, usunięcie danych | 154 |
| Retencja | ostrzeżenie od 23. dnia, usuwanie niepotwierdzonych po 30 dniach | 139 |
| Ekrany | grupa „Kontakty i Klienci” w menu; lista obok karty, przewijane osobno; braki zgód oznaczone na czerwono; bez przypomnień o zgodach | 158 |
| Profile społecznościowe | TikTok, X, Instagram, Facebook, LinkedIn: strona „Socialmedia” w profilu, pola na karcie kontaktu | 159 |

Sprawdzone testami (473 jednostkowe, 398 integracyjnych), lintem i buildem. **Nie sprawdzone ręcznie:** ekrany trybu gościa, ustawień wiadomości i „Moich danych” oraz e-maile w skrzynce; całość na telefonie.

Przed wdrożeniem: przegląd treści zgód i wiadomości przez prawnika, decyzja właściciela o rozpoczęciu wysyłek, kroki z `docs/pl/wdrozenie.md`.

Etap 2 (w toku; od 01.01.2027): zrobione, jeszcze niewdrożone: historia zdarzeń BOM, POM i QMRA ze „zgodą na test” (decyzje 160–161), zmiana opiekuna potwierdzana przez osobę (decyzja 162), przekazanie Kontaktu, przepięcie przez Platynę i e-maile o zmianie (decyzje 149 i 163) oraz edycja wszystkich wiadomości na ekranie „Wiadomości” (decyzje 146 i 164). Zostało: anonimizacja po 3 latach.

## Wycięte lub odroczone

- Metoda 3 zakładania kont (manualne założenie przez uprawnioną osobę), kod QR (jest sam link), interaktywne drzewo (jest lista z wcięciem).
- Weryfikacja telefonu.
- Mailing marketingowy i repozytorium materiałów (decyzja 78). Kontakty i Zgody: etap 1 gotowy w kodzie (sekcja wyżej).
- Pomysły przeanalizowane na przyszłość (m.in. usunięcie osoby z całą podstrukturą): `docs/pl/pomysly-na-przyszlosc.md`.

## Zostało do 30.11

- Administrator bez numeru Partnera (decyzja 97; po decyzji 122 to konto z flagą Administratora i kwalifikacją „Ogólne”): decyzja zapisana, kodu jeszcze nie ma; otwarty sposób założenia konta i wpływ braku numeru na mailing, log i widoki.
- Decyzje i sprawy z sekcji „Sprawy otwarte” w `docs/pl/ustalenia-i-kontekst.md`, w tym zatwierdzenie założeń roboczych z decyzji 82–89.
- Poza kodem: kopie bazy w Supabase (własna ręczna kopia: `db:backup`, decyzja 90), ochrona gałęzi `production`.

## Jakość

- Backend: ok. 273 testów jednostkowych i 250 integracyjnych (Vitest, prawdziwy Postgres), e2e, lint (oxlint), `db:check`.
- Frontend: test zgodności tłumaczeń (`pnpm --filter frontend test`, Node test runner); poza tym sprawdzany ręcznie w przeglądarce przy każdym etapie.
