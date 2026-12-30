# dMb Projekt 2027 – specyfikacja wstępna

Stan na 30.12.2026 · Marek Kustosz. Pierwsza wersja: 01.11.2026 (po opisie funkcjonalności z 30.10.2026). Skopiowano do repozytorium 19.11.2026; uzupełniono 19–20.11.2026 o decyzje 62–81, a później na bieżąco do 30.12.2026.

Wersja robocza na żywo: https://claude.ai/code/artifact/79b03467-e381-4fce-92c2-a7f26ab27b24
Tablica Event Storming: https://miro.com/app/board/uXjVHiUeyUM=/

## Cel i zakres

Aplikacja ma trzy nadrzędne cele:

1. **Edukacja Partnerów**: udostępnianie treści edukacyjnych dostosowanych do poziomu kwalifikacji Partnera.
2. **Zarządzanie Kontaktami**: prowadzenie historii wszystkich osób, które w jakikolwiek sposób zetknęły się z DMB (były zapraszane, widziały plan), niezależnie od tego, czy nie zareagowały, zostały Klientem, czy Partnerem.
3. **E-marketing** (dalszy etap): aktywny e-marketing o działalności DMB Global, oparty na danych o Kontaktach i zebranych zgodach marketingowych.

dMb Projekt 2027 to aplikacja dla struktury DMB Global (Dynamic Modern Business Global). Ma trzy obszary:

1. **Repozytorium dokumentów**: wideo, nagrania głosowe, teksty i prezentacje. Dostęp do nich zależy od roli użytkownika.
2. **Zarządzanie strukturą**: rejestracja i weryfikacja Partnerów, aktywacja kont przez Platynę, Administratora lub SuperAdministratora, role, statusy i awanse, osobne przechowywanie struktur platynowych.
3. **Kontakty**: historia osób zapraszanych do współpracy przez spotkania BOM i POM (np. rozwiązania wellbeing MRA i MyBODY.ID), wraz z wynikiem każdej interakcji i zgodami marketingowymi.

Na start najważniejsze są rejestracja, weryfikacja i aktywacja kont oraz rola Platyny, bo od niej zależy sposób przechowywania danych.

**Termin**: funkcjonalności z opisu z 30.10.2026 (konta, role, statusy, administrowanie kontem, mailing) mają być gotowe do 30.11.2026.

Aplikacja jest wielojęzyczna od początku. Na start: polski (podstawowy), niemiecki i angielski. Później mogą dojść języki krajów bałtyckich, czeski, słowacki i węgierski, więc dodanie języka nie może wymagać zmian w kodzie.

Pierwsza wersja to aplikacja webowa, działająca na komputerach i w przeglądarkach urządzeń mobilnych (układ responsywny). Backend jest osobną aplikacją z API, z którym później połączy się w ten sam sposób aplikacja mobilna.

Powiadomienia: od startu e-mail. SMS lub WhatsApp; ten sam kanał posłuży do weryfikacji telefonu, a wybór zależy od dostępności i ceny usług. Powiadomienia web push w przeglądarce, jeśli będą technicznie wykonalne (na iPhonie działają dopiero po dodaniu aplikacji do ekranu głównego).

## Słownik pojęć

Te nazwy obowiązują w dokumencie, na tablicy Event Storming i później w kodzie.

| Pojęcie | Znaczenie |
| --- | --- |
| Partner | Osoba ze statusem Przedsiębiorcy lub Stałego Klienta Plus Amway, posiadająca numer: ABO# (EN), Numer PA (PL), Geschäftspartnernummer (DE/AT). Dawniej „współpracownik”. |
| Klient | Osoba ze statusem Klienta Amway, posiadająca Numer Klienta (PL) / Customer Number (EN). Ma konto w aplikacji ze wskazaniem Partnera zapraszającego. W każdej chwili może zostać Partnerem. |
| Kontakt | Osoba poinformowana o możliwościach biznesowych (BOM) lub produktowych (POM) dMb/Amway, niebędąca ani Klientem, ani Partnerem. |
| Numer Partnera | ABO# / Numer PA / Geschäftspartnernummer, przypisany do kraju nadania. Dawniej „ID w strukturze”. |
| Grupa krajów (SLOS/CLOS) | Kraje, które Amway połączył w jeden rynek (Single / Consolidated Line of Sponsorship); Partner może rekomendować osoby z krajów swojej grupy. Grupa Polski: PL, SI, SK, HU, RO, HR, BG, CZ, LV, EE, LT, UA, TR (decyzja 92). |
| Rekomendujący | Partner, który bezpośrednio wprowadził osobę do struktury (zwykle ten, który zaprosił ją na BOM). |
| Rola | Kwalifikacja Amway, poziom dostępu do zasobów informacyjnych i edukacyjnych: Ogólne, Foundation, Builder, Silver, Platinum, Szmaragd, Diament. Administrator to osobna flaga „Jest Administratorem”, a SuperAdministrator to konto systemowe (decyzja 122). |
| Platyna | Osoba z rolą Platinum. Administrator swojej organizacji: aktywuje konta, zmienia role i statusy, promuje do Platinum. Promocja do Platinum wydziela jej organizację do osobnego schematu bazy. |
| Bezpośrednia Platyna | Pierwsza osoba z rolą Platinum w górnej linii sponsorowania danego użytkownika. |
| Status | Dodatkowa informacja o właścicielu konta: Czynny, Nieczynny, LeaderClub, GoMagic, DiamondSchool. Aktualizuje go bezpośrednia Platyna. |
| Struktura platynowa | Wszystkie osoby pod daną Platyną (do kolejnej Platyny w dole). |
| BOM | Business Opportunity Meeting: spotkanie o możliwościach biznesowych, online lub na żywo. Dawniej „BP” (prezentacja biznesplanu). |
| POM | Product Opportunity Meeting: spotkanie o produktach i rozwiązaniach dMb/Amway, np. z obszaru wellbeing (MRA, MyBODY.ID). Lista rozwiązań jest otwarta. |
| MRA | Rozwiązanie wellbeing prezentowane na POM: szybki test zdrowotny po zgodzie i oświadczeniu o braku przeciwwskazań, kończy się raportem z sugestiami. Nazwy „biorezonans” nie używamy. |
| Test MyBODY.ID | Rozwiązanie wellbeing prezentowane na POM: płatne badanie genetyczne wykonywane anonimowo przez zewnętrzne laboratorium, poprzedzone rozmową w grupie i spotkaniem indywidualnym. |
| Zgody marketingowe | Zgoda na powiadomienia e-mail lub SMS o wydarzeniach, produktach i usługach. |

## Role i hierarchia

Rola opisuje poziom dostępu do zasobów informacyjnych i edukacyjnych. Role są predefiniowane, a każda wyższa rola obejmuje uprawnienia niższych (stan po opisie z 30.10.2026).

1. **Ogólne** (w interfejsie „brak”, decyzja 113): nadawana automatycznie w chwili tworzenia konta.
2. **Foundation**
3. **Builder**
4. **Silver**
5. **Platinum**: w chwili promocji cała organizacja użytkownika zostaje oddzielona do osobnego obszaru i odseparowana od wglądu użytkowników w górnej linii sponsorowania. Daje praktycznie pełny dostęp do repozytorium.
6. **Szmaragd** i 7. **Diament** (decyzja 123): poziomy powyżej Platinum, tylko dla Platyn (korzeni organizacji), z uprawnieniami i skutkami Platyny. Zmiana między Platinum, Szmaragdem i Diamentem nie tworzy nowej organizacji i nie odpina niczego. Ustawia ją ten, kto zmienia status Platyny (SuperAdministrator, Platyna albo Administrator wyżej w linii).
8. **Administrator** (flaga „Jest Administratorem”, decyzja 122): nie jest rolą na liście, tylko osobną flagą, którą może mieć konto o dowolnej kwalifikacji i w dowolnym miejscu struktury. Daje uprawnienia do wszystkich kont poniżej niego, w całej dolnej linii rekomendacji. Dolna linia kończy się na granicy odpiętej organizacji platynowej, tak jak u zwykłego Partnera. Flagę nadaje i odbiera SuperAdministrator (na dowolnym koncie) oraz Platyna (na dowolnym koncie swojej organizacji, poza sobą i poza inną Platyną); Administrator sam jej nie przekazuje. Konto Administratora może być też założone bez numeru Partnera (decyzja 97): ma kwalifikację „Ogólne” i flagę, rekomendującego i miejsce w drzewie, działa tylko w swojej dolnej linii, nie podlega regule krajów SLOS/CLOS i nie importuje struktury; takie konto zakłada Platyna w swojej organizacji albo SuperAdministrator.
9. **SuperAdministrator**: konto systemowe, nie kwalifikacja; na razie jedno, tworzone z chwilą uruchomienia aplikacji, od niego zaczyna się cała struktura. Zakłada pierwsze konta, wyznacza Administratorów bez względu na miejsce w strukturze oraz zaprasza i promuje Platyny.

Rola Gold została celowo usunięta, a nazwy Brąz Foundation i Brąz Builder zastąpiły Foundation i Builder.

Role Ogólne, Foundation, Builder i Silver są flagami dostępu do zasobów i nie mają skutków dla struktury. Strukturalnie liczy się tylko Platinum (odpięcie organizacji); Platynę rozpoznaje wpis w rejestrze Platyn, a nie sama wartość roli.

**Status** to dodatkowa informacja o właścicielu konta, niezależna od roli: Czynny, Nieczynny, LeaderClub, GoMagic, DiamondSchool. Aktualizuje go bezpośrednia Platyna, czyli pierwsza osoba z rolą Platinum w górnej linii sponsorowania. „Czynny” i „Nieczynny” opisują rodzaj aktywności Partnera i pewien poziom dostępu w ramach organizacji (na razie tylko informacyjnie); nie mylić ze stanem konta (aktywacja konta to osobne pole). Nowe konto dostaje status Czynny.

Tytuły (piny) powyżej Platyny, np. Szafir, Perła, Rubin (Szmaragd i Diament są kwalifikacjami, decyzja 123), nie są rolami i nie dają dodatkowych uprawnień. Pin zostaje osobnym polem obok Statusu. Platyna wpisuje go ręcznie na swoim koncie.

**Uprawnienia według ról**

| Rola | Zakłada konta | Aktywuje, blokuje i odblokowuje | Zmienia role | Nadaje flagę Administratora | Zmienia statusy | Promuje do Platinum | Zmienia rekomendującego | Resetuje 2FA |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ogólne, Foundation, Builder, Silver | tak, we własnej organizacji | nie | nie | nie | nie | nie | tak, w swojej dolnej linii | tak, w swojej dolnej linii |
| Platinum, Szmaragd, Diament | tak, we własnej organizacji | tak, we własnej organizacji | tak, we własnej organizacji | tak, we własnej organizacji, poza sobą i inną Platyną | tak, we własnej organizacji | tak, we własnej organizacji | tak, w swojej organizacji | tak, we własnej organizacji |
| Administrator (flaga) | tak, w swojej dolnej linii | tak | tak | nie | tak | tak | tak, w swojej dolnej linii | tak, w swojej dolnej linii |
| SuperAdministrator | tak | tak | tak | tak | tak | tak | tak | tak |

Nikt nie może zmienić własnej roli, a Platyna nie zmienia też własnego statusu. Rolę i status Platyny zmienia Platyna w jej górnej linii rekomendacji (najbliższa albo wyższa, np. Platyna Platyny), każdy Administrator w górnej linii albo SuperAdministrator. Widzą przy tym konto samej Platyny, ale nie jej odpiętą organizację. Każda struktura platynowa jest całkowicie odrębna. Dotychczasowa Platyna widzi tylko znacznik w miejscu, w którym odpięła się nowa organizacja platynowa.

## Obszar 1: Repozytorium dokumentów

Użytkownik widzi tylko te materiały, do których uprawnia go jego rola.

- **Typy materiałów**: wideo, nagranie głosowe, dokument tekstowy, prezentacja. Materiał może mieć kilka wersji językowych. Użytkownik domyślnie widzi wersję w swoim języku (a gdy jej brak, po polsku) i może przełączyć się na inną.
- **Reguła dostępu**: każdy materiał ma przypisaną minimalną rolę, a widzą go osoby z tą rolą lub wyższą. Awans na wyższą rolę zachowuje dostęp do wszystkich materiałów z niższych ról i dodaje materiały z nowego poziomu.
- **Podstawowe funkcje**: przeglądanie według kategorii, wyszukiwanie, odtwarzanie wideo i audio w aplikacji, podgląd prezentacji.
- **Dodawanie materiałów**: materiały dodaje i nadaje im minimalną rolę SuperAdministrator i Administratorzy.

## Obszar 2: Konta i struktura

Konto ma trzy stany: **oczekuje na aktywację** → **aktywne** ↔ **zablokowane**. Etap 1: konto oczekujące może się zalogować wyłącznie po to, by uzupełnić profil; nie ma żadnych możliwości operacyjnych (rekomendowanie, generowanie linków, zakładanie kont itp.) ani dostępu do repozytorium. Gdy właściciel poda wszystkie wymagane informacje i wyrazi zgody, konto dostaje automatycznie znacznik „profil uzupełniony”, a uprawniona osoba (Platyna we własnej organizacji, Administrator lub SuperAdministrator) dostaje wiadomość. To ona aktywuje konto (dopiero po uzupełnieniu profilu, decyzja 95) i nadaje mu właściwą rolę; aktywacja (etap 2) włącza wszystkie możliwości operacyjne i dostęp do materiałów roli Ogólne. Stan konta jest odrębny od Statusu, który jest tylko informacją aktualizowaną przez bezpośrednią Platynę. Każdy Partner, niezależnie od roli, widzi całą strukturę pod sobą, z wyjątkiem odpiętych organizacji platynowych, wraz ze wszystkimi danymi kont.

**Droga konta od założenia do aktywacji**

| Krok | Konto z linku rejestracyjnego | Konto z importu | Stan konta | Profil |
| --- | --- | --- | --- | --- |
| 1. Założenie konta | właściciel wypełnia formularz z linku, w tym ustawia hasło, i jest od razu zalogowany | osoba z górnej linii importuje strukturę; konto nie ma jeszcze hasła | Oczekuje na aktywację | do uzupełnienia |
| 2. Dostęp do konta | już go ma (hasło z kroku 1) | właściciel dostaje link ważny 7 dni i ustawia hasło | Oczekuje na aktywację | do uzupełnienia |
| 3. Uzupełnienie profilu | właściciel podaje lub sprawdza imię, nazwisko i telefon oraz akceptuje zgody | tak samo | Oczekuje na aktywację | uzupełniony; uprawniona osoba dostaje e-mail (tylko raz) |
| 4. Aktywacja | uprawniona osoba aktywuje konto | tak samo | Aktywne | uzupełniony |

Samo ustawienie hasła nie zmienia ani stanu konta, ani stanu profilu. Profil staje się uzupełniony w kroku 3, a aktywacja jest możliwa dopiero po nim (decyzje 73, 85, 95, 96). Raz uzupełniony profil pozostaje uzupełniony. Do aktywacji jest tylko do odczytu (decyzja 117); po aktywacji właściciel zmienia go swobodnie.

**Metody zakładania kont**

| Metoda | Zakładający musi znać | Co dostaje właściciel konta | Co podaje właściciel |
| --- | --- | --- | --- |
| Manualne założenie konta (login = e-mail) | adres e-mail | powiadomienie o utworzeniu konta | hasło, numer telefonu używany w WhatsApp |
| Zaproszenie e-mailem | adres e-mail | e-mail z linkiem do formularza rejestracyjnego | hasło, adres e-mail, numer telefonu używany w WhatsApp |
| Link lub kod QR | numer telefonu używany w WhatsApp | wiadomość z linkiem lub kodem QR do formularza | hasło, adres e-mail, numer telefonu używany w WhatsApp |

Przed aktywacją konto Partnera uzupełnia się o dane ustalone wcześniej:

- imię i nazwisko,
- numer Partnera (ABO# / Numer PA / Geschäftspartnernummer) i kraj, w którym go nadano (puste tylko u Administratora bez numeru, decyzja 97),
- numer bezpośrednio rekomendującego (przy zaproszeniu e-mailem lub linkiem wynika z linku: osoba zapraszająca albo osoba z jej dolnej linii wskazana przy generowaniu linku),
- zgody.

**Pierwsze konta i logowanie**

- Konta powstają z linków rejestracyjnych, nie z ogólnodostępnego formularza. Formularz zawiera: adres e-mail, hasło (z potwierdzeniem), kraj (wybór z listy, domyślnie PL) i numer Partnera właściciela konta. Pozostałe dane uzupełnia się przed aktywacją. Link można otwierać wielokrotnie, aby rozpocząć rejestrację, ale traci ważność z chwilą zapisania konta, a bez zapisu po 72 godzinach od wygenerowania. Adresat linku (e-mail lub telefon) jest wymagany przy generowaniu; treść linku widać tylko raz (decyzja 82).
- Drugi sposób: import eksportu struktury z Amway (decyzja 96). Konta powstają bez hasła; właściciel ustawia je z linku ważnego 7 dni, który wysyła mu osoba z górnej linii, a potem uzupełnia profil i zgody. Plik może być po polsku lub po angielsku, a importowane są wiersze z krajów grupy SLOS/CLOS organizacji (decyzja 98). Gdy pierwszy wiersz pliku to osoba, dla której importujemy, pomijamy go i importujemy tylko jej dolną linię (decyzja 99). Po imporcie zostaje raport z pominiętymi osobami i powodami, a w logu liczby pominiętych według powodów (decyzja 100). Osoby z brakującym lub zajętym e-mailem trafiają do poczekalni, skąd upline zaprasza je linkiem, a automat wpina je i ich ludzi w zapamiętane miejsce struktury (decyzja 101). Zamiast linku upline może też wpisać adres e-mail tej osoby: powstaje wtedy konto bez hasła, jak z importu, wpięte w to samo miejsce, a link do ustawienia hasła wysyła się osobno (decyzja 107). Rekomendującego osoby z pliku wyznacza kolumna „Poziom PA” / „ABO Level” i kolejność wierszy: jest nim najbliższa osoba powyżej z poziomem niższym o jeden (decyzja 109).
- Kraj numeru Partnera (decyzje 92 i 94): dwuliterowy kod ISO, wybierany z listy (pozycja „PL - Polska”: kod i nazwa w języku interfejsu, kolejność według kodu) krajów grupy SLOS/CLOS organizacji, czyli grupy kraju jej Platyny w korzeniu (dla organizacji z Polski: PL, SI, SK, HU, RO, HR, BG, CZ, LV, EE, LT, UA, TR). Link rodzaju „Platyna” dopuszcza dowolny skonfigurowany kraj. Numer to same cyfry, 6–12 znaków; para kraj + numer jest unikalna.
- Link niesie rekomendującego i organizację, więc formularz nie pyta o numer rekomendującego ani Platyny. Bezpośrednia Platyna wynika ze schematu organizacji i nie jest polem konta. Zapraszający może przy generowaniu linku wskazać siebie albo osobę ze swojej dolnej linii jako rekomendującego.
- Pierwsze konta to Platyny. SuperAdministrator generuje link rodzaju „Platyna”; po wypełnieniu formularza aplikacja tworzy nowy schemat i zakłada w nim konto jako korzeń organizacji z rolą Platinum (promocja organizacji o pustej dolnej linii). Numer rekomendującego Platyny (osoby spoza organizacji, często spoza aplikacji) jest deklaracją uzupełnianą o powiązanie, gdy ta osoba pojawi się w aplikacji. Konto takiej Platyny nie jest aktywne od razu: przechodzi te same dwa etapy co każde konto.
- Logowanie: e-mail i hasło (przy ustalaniu hasło trzeba potwierdzić; hasło ma 10–128 znaków, bez wymogu składu, decyzja 115), własne rozwiązanie w backendzie. Adres e-mail jest weryfikowany sześciocyfrowym kodem przy ustawianiu hasła z linku i przy rejestracji z linku (decyzja 116). Powiadomienia i zaproszenia wysyła MailerSend. Kto zapomni hasła, używa „Nie pamiętam hasła” na stronie logowania (decyzja 125): na adres logowania przychodzi jednorazowy link ważny godzinę (najwyżej 1 na minutę i 3 na godzinę; nowy unieważnia poprzedni). Odpowiedź aplikacji nie zdradza, czy konto istnieje. Zablokowane konto linku nie dostaje, a konto bez hasła dostaje link od osoby z górnej linii. Po zmianie hasła kończą się wszystkie sesje i zaufane urządzenia, właściciel dostaje e-mail, a 2FA zostaje włączone. Weryfikacja dwuskładnikowa (2FA): niżej (decyzja 124).

**Weryfikacja dwuskładnikowa (2FA)** (decyzja 124; etap 1, kod e-mail, zaimplementowany 29.12.2026, jeszcze niewdrożony; etap 2, klucze dostępu, 29.12.2026, też niewdrożony; etap 3, TOTP, 29.12.2026, też niewdrożony; lista funkcji tylko z 2FA: dalszy etap)

- Każdy może włączyć i wyłączyć 2FA w „Moim profilu”. Wyłączenie wymaga potwierdzenia drugim składnikiem.
- Metody do wyboru po włączeniu: kod wysyłany e-mailem (zawsze na adres logowania), klucze dostępu (passkey, można mieć kilka) i aplikacja TOTP (kod QR oraz klucz tekstowy). SMS nie jest używany ze względu na koszty.
- Logowanie: hasło, potem drugi składnik; sesja powstaje dopiero po obu. Klucz dostępu pozwala też zalogować się bez hasła.
- Jednorazowe kody zapasowe oraz opcja „ufaj temu urządzeniu przez 30 dni”.
- Nowe kody zapasowe pokazujemy raz, z ikonami kopiowania i pobrania pliku .txt. Przycisk „Dalej” działa dopiero po skopiowaniu albo pobraniu i przed ukryciem kodów prosi o potwierdzenie („Wracam” / „Idę dalej”) (decyzja 133).
- Kto loguje się samym hasłem, po zalogowaniu widzi okno z rekomendacją włączenia 2FA: można je zamknąć albo przejść do ustawień w profilu. Informacja o niedostępnych funkcjach pojawia się tylko u osób, które takie funkcje mają.
- Funkcje tylko z włączonym 2FA: import struktury, mailing organizacyjny, blokowanie i odblokowanie kont, zmiana ról i statusów, edycja cudzych danych, reset cudzego 2FA. Ograniczenie włączamy dopiero, gdy wszystkie metody działają na produkcji. 2FA nie nadaje uprawnień: nadal obowiązuje macierz uprawnień.
- Link ustawienia hasła nie omija 2FA: przy włączonym 2FA po ustawieniu hasła potrzebny jest drugi składnik.
- Reset cudzego 2FA: te same osoby, które mogą tej osobie wystawić link ustawienia hasła; wpis w logu i e-mail do właściciela konta. SuperAdministrator odzyskuje dostęp skryptem na serwerze.
- Klucze dostępu są przypisane do domeny `dmbglobal.pl`.
- Klucze (decyzja 126): dodaje się je w profilu po włączeniu 2FA i ponownym potwierdzeniu, najwyżej 10. Klucz, który sprawdza osobę (Touch ID, PIN), loguje bez e-maila i hasła; można nim też potwierdzić logowanie po haśle. Kto ma klucz, nie dostaje kodu e-mail automatycznie, tylko na życzenie. Mając klucz i kody zapasowe, można kod e-mail wyłączyć; usunięcie ostatniego klucza włącza go z powrotem. Wyłączenie i reset 2FA usuwają klucze. O dodaniu i usunięciu klucza oraz o kodzie e-mail właściciel dostaje e-mail.
- Aplikacja uwierzytelniająca (decyzja 127): jedna na konto, dodawana w profilu po potwierdzeniu (kod QR i klucz tekstowy), działa dopiero po wpisaniu z niej kodu; ma własną nazwę i jest pokazana jak klucz (nazwa, data dodania, ostatnie użycie), a nazwa pojawia się też przy logowaniu; żeby zmienić aplikację, usuwa się ją i dodaje nową (decyzja 130). Kod działa raz, z tolerancją 30 s w każdą stronę. Sekret jest w bazie zaszyfrowany kluczem spoza bazy. Kto ma aplikację lub klucz, nie dostaje kodu e-mail automatycznie i może go wyłączyć (mając kody zapasowe). Wyłączenie i reset 2FA usuwają aplikację.
- Zaufane urządzenia (decyzja 131): lista w profilu (przeglądarka i system, data dodania, termin ważności, które jest bieżące); można usunąć jedno albo wszystkie, bez ponownego potwierdzenia. Usunięte urządzenie znów przechodzi drugi krok. Adresu IP nie pokazujemy.
- Usunięte klucze (decyzja 132): logowanie nieznanym kluczem ma osobny komunikat; aplikacja zgłasza przeglądarce usunięte klucze (przy logowaniu, usunięciu klucza i wyłączeniu 2FA) i podpowiada usunięcie ich w menedżerze haseł. Przycisk logowania kluczem zostaje, bo przed logowaniem nie wiadomo, czyje to konto.
- Kolejność logowania (decyzja 128): w przeglądarce, w której użyto klucza, strona logowania od razu o niego prosi; po anulowaniu albo wybraniu „Zaloguj hasłem” jest formularz. Po haśle: kod z aplikacji, a bez niej klucz; potem kod e-mail (wysyłany na życzenie), na końcu kod zapasowy. Przeglądarka zapamiętuje tylko, że używano klucza, bez danych osoby.
- Zasady kodów: ważny 10 minut, ponowna wysyłka po 60 s, najwyżej 5 na godzinę, 5 prób na kod i 10 błędnych wpisów na konto w 15 minut. Włączenie 2FA kończy pozostałe sesje; o włączeniu, wyłączeniu i resecie właściciel dostaje e-mail.

**Administrowanie kontem**

- Zmiana i uzupełnianie danych konta: własne dane zawsze właściciel (także przed aktywacją). Imię, nazwisko i telefon cudzego konta poprawia Platyna we własnej organizacji, Administrator w dolnej linii albo SuperAdministrator; numer Partnera i kraj tylko SuperAdministrator (decyzja 85), także on wyłącznie w obrębie grupy krajów organizacji (decyzja 92). Adres e-mail cudzego konta można poprawić tylko dopóki właściciel nie ustawił hasła, a mogą to te same osoby co przy imieniu i telefonie; wysłany wcześniej link do ustawienia hasła przestaje wtedy działać (decyzja 108).
- Zgody na 30.11: jedna akceptacja regulaminu i zgód zapisana ze znacznikiem czasu; treści i wersje zgód dojdą z modułem Zgód. Profil jest uzupełniony, gdy są imię, nazwisko, telefon i zgody; wiadomość o tym dostaje Platyna organizacji (gdy to sama Platyna albo jest nieaktywna, SuperAdministratorzy).
- Każdy aktywny Partner widzi siebie i swoją dolną linię; SuperAdministrator widzi wszystkie organizacje.
- Zaproszenie unieważnia jego autor albo SuperAdministrator. Nowe zaproszenie na adres e-mail unieważnia otwarte zaproszenia tego samego autora na ten sam adres (decyzja 118). Zaproszenie na adres, który ma już konto, nie powstaje (decyzja 119).
- Aktywowanie, blokowanie i odblokowywanie konta, zmiana roli, zmiana statusu i promowanie do Platinum: tylko Platyna we własnej organizacji, Administrator i SuperAdministrator.
- Nowe konto dostaje rolę Ogólne; dostęp do materiałów tej roli i możliwości operacyjne włącza dopiero aktywacja.

**Reguła walidacji**: rekomendujący musi należeć do tej samej struktury platynowej co bezpośrednia Platyna. Aplikacja sprawdza to przy uzupełnianiu danych, a niezgodne numery odrzuca. Klient jest przypisany do struktury platynowej swojego Partnera zapraszającego. Gdy Klient zostaje Partnerem, może wskazać innego rekomendującego, także z innej struktury platynowej. Wtedy trafia tam, gdzie wskazuje nowy rekomendujący, a Partner zapraszający zostaje w jego historii. Partner zapraszający i jego Platyna dostają powiadomienie o przejściu Klienta do innej struktury.

Przy manualnym założeniu konta właściciel dostaje powiadomienie z prośbą o ustalenie hasła i podanie numeru WhatsApp. Do tego czasu konto ma oznaczenie „weryfikacja pominięta”, które znika po potwierdzeniu danych.

**Awanse i wydzielenie struktury**

- Platyna jest administratorem swojej organizacji: nadaje w niej role, zmienia statusy i promuje do Platinum, wyłącznie ręcznie i bez logiki podpowiadania w aplikacji. Nie zmienia własnej roli ani statusu. Osoby z wyższymi pinami nie działają w cudzych strukturach.
- Administrator (flaga) może to samo wobec wszystkich kont w swojej dolnej linii rekomendacji, niezależnie od miejsca w strukturze, ale nie nadaje flagi Administratora. Flagę nadaje SuperAdministrator (wszędzie) i Platyna (we własnej organizacji, poza sobą i inną Platyną).
- SuperAdministrator powstaje z chwilą uruchomienia aplikacji, zakłada pierwsze konta, nadaje kwalifikacje i flagę Administratora oraz promuje Platyny.
- Promocja do Platinum, niezależnie od tego, kto ją nada, przenosi całą organizację tej osoby do osobnego schematu w PostgreSQL (bezpośrednia Platyna wynika ze schematu, nie jest osobnym polem konta). Nowa Platyna od tej chwili sama zarządza swoją organizacją. Dotychczasowa Platyna widzi tylko wpis: kto i kiedy został wypromowany (znacznik przy koncie, decyzja 87). Awansowana osoba dostaje wiadomość e-mail, a nieużyte linki rejestracyjne zapraszających spoza jej gałęzi wygasają. Nie ma żadnych danych ani podsumowań odpiętej organizacji.
- Degradacji Platyny nie przewidujemy: rola Platinum nie może zostać obniżona (konto można tylko zablokować).

**Zmiana rekomendującego, usunięcie ze struktury, blokada konta**

- Zmiana rekomendującego: może ją wykonać każdy Partner wobec swojej dolnej linii, niezależnie od roli, pod warunkiem że jest przodkiem (lub sobą) zarówno przenoszonej osoby, jak i nowego rekomendującego. Dolna linia przenoszonej osoby idzie razem z nią. Operacja działa tylko w obrębie jednej organizacji; nowy rekomendujący nie może być przenoszoną osobą ani należeć do jej dolnej linii. Korzeni organizacji (Platyn) w ten sposób nie przenosimy. Konto zachowuje stałe pole „kto zaprosił”, a poprzedni rekomendujący zostaje w logu. Nowy rekomendujący musi być kontem aktywnym; SuperAdministrator może przepiąć także pod konto oczekujące na aktywację i pod takie konto importować strukturę (decyzja 110) oraz zapraszać z takim kontem jako rekomendującym (decyzja 112). Powiadomienie e-mail dostają przeniesiona osoba, nowy rekomendujący i poprzedni rekomendujący, każde z nich tylko wtedy, gdy ma aktywne konto (decyzje 86 i 111).
- Usunięcie ze struktury: osoby przez nią zarekomendowane przechodzą do jej rekomendującego. Konto jest oznaczone jako usunięte ze struktury (data, kto, rekomendujący w chwili usunięcia), zablokowane, i znika z drzewa oraz list; wiersz zostaje, a numer Partnera pozostaje zarezerwowany. To nie jest usunięcie danych osoby (anonimizacja to osobna operacja). Nie można usunąć siebie ani korzenia organizacji. Usuwać mogą Platyna w swojej organizacji, Administrator w swojej dolnej linii i SuperAdministrator; przywracanie usuniętych nie wchodzi do wersji 1. Usunięcie nie wysyła żadnych wiadomości (decyzja 86).
- Blokada konta (w kodzie `DEACTIVATED`, decyzja 106): zablokować i odblokować mogą Platyna we własnej organizacji, Administrator i SuperAdministrator. Zablokowane konto nie może się zalogować (sesje po stronie serwera, więc odcięcie jest natychmiastowe), zostaje w drzewie z rolą, statusem i danymi, a jego dolna linia się nie zmienia. Wypada z mailingu organizacyjnego, a jego nieużyte linki rejestracyjne tracą ważność. Odblokowanie nie wymaga rejestracji; rola i status zostają. Odblokowanie przywraca stan sprzed blokady (decyzja 114): konto, które było już aktywowane, wraca jako aktywne, a konto, które nigdy nie było aktywowane, jako oczekujące na aktywację i czeka na decyzję osoby uprawnionej. Konto bez uzupełnionego profilu zawsze wraca jako oczekujące, żeby właściciel mógł się zalogować i go uzupełnić (decyzja 106). Samą Platynę (korzeń organizacji) aktywują, blokują i odblokowują SuperAdministrator lub Administrator w jej górnej linii (decyzja 95). Zablokowana Platyna: organizacja działa dalej, zarządzają nią Administrator i SuperAdministrator; Platyna wyżej w linii może zmieniać jej rolę i status, ale nie blokować jej konta.

## Obszar 3: Kontakty

Aplikacja zapamiętuje każdą interakcję z Kontaktem: kiedy się odbyła, z czyjej inicjatywy i jak się skończyła. Dzięki temu kolejny Partner wie, że dana osoba już była na BOM.

Schemat ścieżek kontaktu: BOM i POM (np. MRA, MyBODY.ID) prowadzą przez zapis interakcji do trzech wyników: Partner, Klient, brak zainteresowania. Wszystkie ścieżki kończą się tym samym zapisem interakcji. Klient może później zmienić status na Partnera.

**Ścieżki**

1. **Spotkanie BOM** (Business Opportunity Meeting): kontakt, zaproszenie, umówienie terminu (online lub na żywo), prezentacja możliwości biznesowych, wynik.
2. **Spotkanie POM** (Product Opportunity Meeting): prezentacja produktów i rozwiązań. Każde rozwiązanie może mieć własny przebieg, np. dwa rozwiązania z obszaru wellbeing:
    1. **MRA**: zaproszenie, założenie konta Klienta ze zgodami, podpisanie na papierze oświadczenia o braku przeciwwskazań (dokument zostaje u Partnera, w aplikacji tylko znacznik), test, raport z sugestiami (np. zmiana nawyków, konsultacja z lekarzem), wynik.
    2. **MyBODY.ID**: rozmowa o zdrowiu w grupie około 5 osób, spotkanie indywidualne z krótkim testem MRA, decyzja o teście MyBODY.ID na własny koszt, przekazanie materiału do laboratorium, raport trafia bezpośrednio do osoby, wynik.

Lista produktów i rozwiązań jest otwarta. Nowe rozwiązanie dodaje się jako kolejną pozycję katalogu, bez zmian w kodzie.

**Wyniki każdej ścieżki**

- **Partner**: osoba dostaje numer Partnera Amway i konto w aplikacji (obszar 2), a jej rekomendującym jest Partner, który poprowadził interakcję.
- **Klient**: dostaje konto w aplikacji ze wskazaniem Partnera zapraszającego, kupuje bez rabatu i może później zostać Partnerem.
- **Brak zainteresowania**: osoba może zostawić zgody marketingowe, a kontakt trwa przez listy mailingowe i SMS.

**Konto Klienta**

- Klient tylko się rejestruje: wypełnia prosty formularz z danymi kontaktowymi, wskazuje Partnera zapraszającego i zaznacza zgody.
- E-mail i telefon są weryfikowane, żeby zgody na pewno wyraziła właściwa osoba.
- Administrator może założyć konto Klienta bez weryfikacji. Konto ma wtedy oznaczenie „weryfikacja pominięta”.
- Klient nie ma dostępu do repozytorium ani do struktury.

Kontakt może przejść ścieżkę wielokrotnie, także z innym Partnerem. Do szybkiego podglądu przy Kontakcie zapisany jest ostatni Partner, który zaprosił na BOM, i ostatni, który wykonał test MRA. Pełną historię odtwarza się z logu systemowego, bez osobnej funkcji. Log przegląda bez ograniczeń SuperAdministrator, Administrator w swojej dolnej linii, a Platyna w zakresie swojej struktury oraz powiązanych z nią Kontaktów, Klientów i Partnerów. Wpisów logu nie usuwamy. Monitorujemy jego rozmiar i reagujemy, gdy mocno urośnie, tak żeby nie tracić informacji i rozsądnie korzystać z zasobów.

**Widoczność Kontaktów**

- Kontakty są wspólne dla całej DMB, ponad strukturami platynowymi.
- Platyna ma nieograniczony dostęp do Kontaktów, także z innych organizacji platynowych.
- Partner z rolą poniżej Silver może wyszukać Kontakt po telefonie lub e-mailu, zanim go zarejestruje. Dostaje tylko informację o śladzie w DMB, np. „odbył test MRA”, „był na BOM”, „ma konto”.
- Szczegóły (kto, kiedy, u kogo) widzą role Silver i Platinum oraz Administrator i SuperAdministrator. Próg jest konfigurowalny. Niższe role po szczegóły zwracają się do swojej najbliższej Platyny.

## Mailing

Zebrane dane kontaktowe służą dwóm rodzajom wysyłek.

| Rodzaj | Adresaci | Podstawa |
| --- | --- | --- |
| Mailing organizacyjny | Partnerzy, z uwzględnieniem ról | komunikacja w ramach organizacji |
| Mailing marketingowy | Klienci i Kontakty | zebrane zgody marketingowe, osobno dla każdego kanału |

Mailing marketingowy realizuje trzeci nadrzędny cel aplikacji, czyli e-marketing. Na termin 30.11 wchodzi mailing organizacyjny i wspólny fundament wysyłek (kolejka powiadomień i adapter poczty); mailing marketingowy (Kontakty, Zgody, wysyłka) jest przesunięty na kolejny etap.

Wysyłki obsługuje MailerSend. Mailingi wysyłają: Platyna do swojej organizacji oraz Administrator i SuperAdministrator do swojego zasięgu. Zablokowane konta nie dostają mailingu organizacyjnego, a oczekujące na aktywację też nie (decyzja 88). Wysyłający wybiera najniższą rolę adresatów (dostają ją osoby z tą rolą i wyższymi); treść jest po polsku, z opcjonalnymi wersjami DE i EN. Mailing idzie do Partnerów z zasięgu wysyłającego, bez Platyn z odpiętych organizacji.

## Model danych (szkic)

Dane wspólne są w schemacie głównym, a każda struktura platynowa ma własny schemat PostgreSQL. Drzewo struktury tworzą powiązania Partner → rekomendujący. Bezpośrednia Platyna jest wspólna dla całej struktury.

| Encja | Schemat | Najważniejsze pola |
| --- | --- | --- |
| Rola | główny | nazwa, poziom w hierarchii |
| Platyna (rejestr organizacji) | główny | nazwa schematu, korzeń (konto Platyny), schemat źródłowy (z którego organizację odpięto), kto wypromował, data promocji, rekomendujący Platyny w chwili promocji; organizacje założone linkiem Platyny nie mają schematu źródłowego. Zadeklarowany numer rekomendującego Platyny (spoza organizacji) czeka na rozstrzygnięcie |
| Konto (katalog) | główny | e-mail, data weryfikacji e-maila (decyzja 116), hasło (skrót), schemat organizacji, SuperAdministrator, język, numer Partnera i kraj (unikalne razem, gdy numer jest; puste u Administratora bez numeru, decyzja 97) |
| Poczekalnia importu | główny | organizacja, kotwica i wgrywający, numer Partnera i kraj, imię, nazwisko, telefon, powód (brak e-maila / e-mail zajęty), rekomendujący z pliku, zastępczy rekomendujący, data użycia lub usunięcia (decyzja 101) |
| Oczekujące wpięcie | główny | organizacja, konto, numer i kraj rekomendującego, pod którego ma trafić po jego rejestracji (decyzja 101) |
| Weryfikacja dwuskładnikowa | główny | konto, metody (e-mail, klucze dostępu: identyfikator i klucz publiczny, TOTP: sekret zaszyfrowany), skróty kodów zapasowych, zaufane urządzenia, nieudane próby (decyzja 124) |
| Token resetu hasła | główny | skrót tokenu, konto, ważność, użycie, unieważnienie (decyzja 125) |
| Sesja | główny | skrót tokenu, konto, ważność, unieważnienie |
| Skrzynka nadawcza (powiadomienia) | główny | typ wiadomości, adresat, język, dane do szablonu (kasowane po wysłaniu), stan, próby, mailing |
| Mailing organizacyjny | główny | nadawca, najniższa rola adresatów, temat i treść (PL oraz opcjonalnie DE i EN), liczba adresatów |
| Zaproszenie (link) | główny | zapraszający, rekomendujący, schemat organizacji, rodzaj (Platyna / Partner), adresat (e-mail lub telefon), termin ważności (72 godz.), wykorzystanie (wygasa z chwilą zapisu konta) |
| Partner | platynowy | imię, nazwisko, e-mail, telefon (WhatsApp), numer Partnera, kraj numeru, rekomendujący, kto zaprosił (stałe), rola, status (Czynny, Nieczynny, LeaderClub, GoMagic, DiamondSchool), stan konta (oczekuje na aktywację / aktywne / zablokowane), profil uzupełniony (data), zgody zaakceptowane (data), usunięte ze struktury (data, kto, rekomendujący w chwili usunięcia), tytuł (pin, tylko u Platyny), weryfikacja (wykonana / pominięta przez Administratora) |
| Historia ról | platynowy | Partner, rola, data, kto nadał |
| Materiał | główny | typ, minimalna rola; wersje językowe: język, tytuł, plik |
| Kontakt | główny | imię, dane kontaktowe, status (Kontakt, Klient, Partner), Partner zapraszający, ostatni Partner BOM, ostatni Partner POM dla każdego rozwiązania (np. MRA), numer Klienta Amway (u Klienta), weryfikacja (wykonana / pominięta przez Administratora), oświadczenie MRA złożone (znacznik, data, Partner) |
| Log systemowy | główny | każda operacja w aplikacji: kto, kiedy, co zrobił, na jakim obiekcie, wartość przed i po, adres IP, przeglądarka i system (nagłówek User-Agent) |
| Zgoda | główny | Kontakt, typ zgody, treść, data, kanał, wycofanie |
| Produkt / rozwiązanie | główny | nazwa, obszar (np. wellbeing), czy wymaga oświadczenia lub zgód, aktywność; katalog otwarty, np. MRA, MyBODY.ID |

Kontakty muszą być widoczne między strukturami, żeby Partner wiedział, że osoba była już na BOM u kogoś innego. Dlatego Kontakty są wspólne dla całej DMB i leżą w schemacie głównym.

## Zgody, RODO i dane zdrowotne

Aplikacja nie przechowuje danych o zdrowiu. Przed testem MRA osoba podpisuje na papierze oświadczenie o braku przeciwwskazań (stenty, rozrusznik serca, ciąża), a w aplikacji zostaje tylko znacznik.

- **Oświadczenie o braku przeciwwskazań**: podpisany dokument zachowuje Partner prowadzący test. Aplikacja zapisuje tylko znacznik „oświadczenie złożone i podpisane”, z datą, wersją formularza i Partnerem, bez odpowiedzi i bez skanu.
- **Do potwierdzenia z prawnikiem**: czy sam znacznik nie jest już traktowany jako dana o zdrowiu.
- Wyniki testu MyBODY.ID trafiają bezpośrednio do osoby, więc aplikacja ich nie przechowuje.
- Każda zgoda marketingowa musi mieć datę, kanał i treść, a osoba musi móc ją wycofać.

**Żądanie usunięcia danych**: dane osoby są nieodwracalnie anonimizowane we wszystkich miejscach (konto, Kontakty, wartości „przed i po” oraz adresy IP w logu), a zapisy logu zostają. Historia zdarzeń pozostaje, ale nie da się już ustalić, kogo dotyczyła.

**Kopie zapasowe** (decyzja 90): ręczny zrzut bazy (schematy `app`, `drizzle`, `org_*`) do zip w `backend/_backup/`, poza Gitem. Kopia zawiera dane osobowe, więc zostaje na lokalnym dysku właściciela; po anonimizacji na żądanie starsze kopie wciąż zawierają dane, dlatego po przywróceniu kopii anonimizację trzeba powtórzyć, a stare kopie usuwać według retencji (otwarte pytanie).

Przed wdrożeniem te ustalenia warto potwierdzić z prawnikiem.

## Otwarte pytania

- [ ] Materiały dodane przez Administratora: widoczne w całej aplikacji (według minimalnej roli), czy tylko w jego dolnej linii?
- [ ] Zasięg adresatów mailingu marketingowego (Kontakty i Klienci są wspólni ponad strukturami): kogo może zapraszać Platyna, a kogo Administrator?
- [ ] Weryfikacja e-maila potwierdzeniem linkiem przed wysyłką marketingową (zgody bez weryfikacji adresu są prawnie kruche); do potwierdzenia z prawnikiem.
- [x] Plan MailerSend: od 14.12.2026 płatny plan Hobby (10 000 wiadomości w limicie, API: 120 wysyłek na minutę; decyzja 102).
- [ ] Czy numer rekomendującego Platyny ma własne pole kraju (domyślnie kraj właściciela konta)?
- [ ] Kanał weryfikacji telefonu (SMS lub WhatsApp): wybór przy budowie, według dostępności i ceny usług.
- [ ] Retencja i usuwanie kopii zapasowych bazy po żądaniu usunięcia danych (decyzja 90).
- [ ] Z prawnikiem: znacznik oświadczenia MRA, anonimizacja przy żądaniu usunięcia danych, przechowywanie logu bez usuwania.
- [ ] Z prawnikiem: czy wolno założyć konto z danych eksportu Amway (e-mail, telefon) przed zgodą osoby i wysłać jej e-mail z linkiem (decyzja 96); eksport ma klauzulę poufności Amway.

Wszystkie wcześniejsze pytania są rozstrzygnięte; historia decyzji jest w `docs/pl/ustalenia-i-kontekst.md`.
