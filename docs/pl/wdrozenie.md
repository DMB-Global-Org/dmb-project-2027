# dMb Projekt 2027 – wdrożenie i środowiska

Stan na 31.12.2026. Decyzje: 77 (schematy organizacji), 83 (poczta), 84 i 89 (frontend, gałęzie, adresy).

## Środowiska i adresy

| Element | Usługa | Adres / uwagi |
| --- | --- | --- |
| Frontend | Vercel, projekt `dmb-project-2027` (Root Directory `frontend`) | https://project2027.dmbglobal.pl (stary: https://dmb-project-2027.vercel.app) |
| Backend | Render, usługa `dmb-backend` (Frankfurt, plan darmowy: usypia po ok. 15 min) | https://dmb-backend-6fxq.onrender.com |
| Baza | Supabase Postgres | pooler 6543 (aplikacja), połączenie sesyjne 5432 (migracje); tylko schematy `app` i `org_*` |
| Poczta | MailerSend, konto „dMb Global Dev” | domena `dmbglobal.pl`, nadawca `project2027@dmbglobal.pl`; płatny plan Hobby (10 000 wiadomości w limicie, API: 120 wysyłek/min; od 14.12.2026) |
| CI i migracje | GitHub Actions | `ci.yml`, `db-migrate.yml`; środowisko GitHub `production` trzyma sekret `DATABASE_DIRECT_URL` |

## Gałęzie

- `production`: produkcyjna. Push tu uruchamia CI, migracje produkcyjnej bazy (`db-migrate.yml`) oraz wdrożenia Rendera (po zielonym CI, `autoDeployTrigger: checksPass`) i Vercela.
- `main`: integracyjna, niczego nie wdraża (CI działa też tutaj i na każdym PR).
- Kod trafia z `main` do `production` świadomym krokiem (merge/PR). Migracja i kod nie wchodzą atomowo, więc migracje muszą być addytywne (decyzja 89).

## Zmienne środowiskowe

**Render (backend, czas działania):**

| Zmienna | Wartość / znaczenie |
| --- | --- |
| `DATABASE_URL` | pooler Supabase (6543) |
| `APP_BASE_URL` | `https://project2027.dmbglobal.pl`, bez ukośnika; z niej powstają linki w e-mailach |
| `WEBAUTHN_RP_ID` | `dmbglobal.pl`: domena kluczy dostępu; ustawić przed pierwszym wdrożeniem kluczy i nigdy nie zmieniać (zmiana unieważnia wszystkie klucze) |
| `TOTP_ENCRYPTION_KEY` | 32 losowe bajty w base64 (`openssl rand -base64 32`), szyfrują sekrety aplikacji uwierzytelniających; kopię trzymać w menedżerze haseł i nie zmieniać. Bez niej produkcja nie oferuje aplikacji |
| `TRUST_PROXY_HOPS` | `4` (Vercel, Cloudflare i Render przed aplikacją; sprawdzone 08.12.2026); ustawiana ręcznie w Environment, Blueprint jej nie oferuje |
| `CORS_ORIGINS`, `CORS_ORIGIN_PATTERN` | adres frontendu i wzorzec podglądów Vercela; w produkcji przeglądarka rozmawia przez rewrite, więc CORS nie jest krytyczny |
| `MAIL_DRIVER` | `mailersend` (domyślnie `console`: wiadomość tylko w logu) |
| `MAILERSEND_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` | token „Sending access” tworzy właściciel i wpisuje wyłącznie w Renderze; nadawca `project2027@dmbglobal.pl` |
| `SESSION_TTL_DAYS`, `MAIL_DISPATCH_INTERVAL_MS` | opcjonalne (domyślnie 14 dni i 10 s) |

**Vercel (frontend):** `API_URL` = adres backendu na Renderze (tylko serwerowa, bez `NEXT_PUBLIC_`). Zapisuje się w rewrite `/api/graphql` w czasie budowania, więc po zmianie trzeba przebudować (redeploy bez cache). Musi być wymieniona w `turbo.json` (`env` zadania `build`), inaczej Turborepo ją odfiltruje i rewrite pójdzie na `localhost`.

**GitHub:** sekret `DATABASE_DIRECT_URL` w środowisku `production`; to środowisko ma dopuszczać gałąź `production`.

## Procedura wdrożenia

1. Zmiany wchodzą na `main` przez PR (CI zielone). Wersje w `package.json` podbija właściciel commitem „Bump version”.
2. Kiedy `main` ma być produkcją: merge/PR `main` → `production`. Wdrożenia Rendera i Vercela oraz migracje ruszają same.
3. Sprawdzić: workflow „DB migrate” zielony, Render „Live”, Vercel „Ready”, a nagłówek strony pokazuje oczekiwane `wersja [frontend] | [backend]`.
4. Test bez hasła: `curl -s -H 'content-type: application/json' -d '{"query":"{viewer{id} version}"}' https://project2027.dmbglobal.pl/api/graphql` powinno zwrócić `viewer: null` i wersję backendu.

## Pierwsze uruchomienie (jednorazowo)

1. Pierwszy SuperAdministrator: na Renderze w Shellu `SUPERADMIN_EMAIL=... SUPERADMIN_PASSWORD=... pnpm --filter backend create-superadmin` (idempotentne, `--reset-password` ustawia nowe hasło). Z tego komputera wygodnie przez `create-superadmin:file`: `backend/.env.superadmin` (tylko `SUPERADMIN_EMAIL` i `SUPERADMIN_PASSWORD`) oraz `backend/.env.production.local` (`DATABASE_URL`, `MAIL_FROM_EMAIL`, `MAILERSEND_API_KEY` produkcji); oba poza gitem.
2. Schematy organizacji powstają przy rejestracji pierwszej Platyny (link rodzaju „Platyna” wystawia SuperAdministrator); ich migracje nakłada runner organizacji, a po wdrożeniach `db:migrate:all`.

## Wdrożenie etapu 1 Kontaktów i Klientów

Migracje 0021–0030 i migrację organizacji 0008 uruchomi `db-migrate.yml`; nowych zmiennych środowiskowych nie ma. `APP_BASE_URL` trafia teraz także do kodów QR i linków w e-mailach do osób z kartoteki, więc przed drukowaniem kodów musi być adresem docelowym.

**Przerwa przy wdrożeniu:** nowy frontend pyta o pole `guestLocked`, którego stary backend nie zna. Vercel kończy zwykle wcześniej niż Render (ten czeka na CI i migracje), więc przez kilka minut aplikacja może pokazywać brak połączenia z serwerem. Wdrażać poza godzinami używania i sprawdzić, że Render jest „Live”.

**Przed wdrożeniem:** treści zgód i wiadomości po przeglądzie prawnika (projekty: `docs/pl/projekty-tresci-zgod.md`); zgoda właściciela na rozpoczęcie wysyłek.

**Po wdrożeniu**, w tej kolejności (bez dwóch pierwszych kroków formularz i kartoteki nie działają i nic nie jest wysyłane):

1. SuperAdministrator w „Ustawieniach kontaktów” zapisuje dane spółki.
2. Publikuje pięć treści w PL, DE i EN: regulamin, informację o przetwarzaniu danych, dwie zgody marketingowe i zasady dla Partnerów.
3. Przegląda trzy wiadomości e-mail (bez zapisu wychodzą projekty wbudowane) i wysyła próbne do siebie.
4. Test dymny na własnych adresach: Partner akceptuje zasady, tworzy kod QR, wypełnia formularz w oknie prywatnym, klika link z e-maila, prosi o link pod `/my`, usuwa dane testowe.
5. Tryb gościa na telefonie: blokada, próba wejścia na `/contacts`, odblokowanie hasłem i kluczem dostępu.

**Usuwanie niepotwierdzonych wpisów** działa w backendzie: minutę po starcie i potem co godzinę. Na darmowym planie Rendera tylko gdy usługa nie śpi, więc może się opóźnić. Limity zgłoszeń z formularza i próśb o link są w pamięci procesu (zerują się po restarcie) i zależą od poprawnego `TRUST_PROXY_HOPS`.

**Kopie a anonimizacja:** kopia bazy zawiera klucze osób (`app.contact_keys`). Po odtworzeniu starszej kopii dane osób usuniętych później wracają i trzeba je usunąć ponownie; dlatego starych kopii nie przechowywać.

**Próba lokalna z telefonem:** `APP_BASE_URL=http://<adres komputera>:3000` w env backendu i `DEV_ALLOWED_ORIGINS=<adres komputera>` w `frontend/.env.local`; klucze dostępu wtedy nie działają (wymagają domeny albo `localhost`). Po próbie przywrócić `localhost`.

## Test dymny na produkcji (ok. 10 minut)

1. Logowanie SuperAdministratora.
2. Zaproszenie Platyny z wysyłką e-maila (na własny adres testowy), rejestracja z linku w oknie prywatnym, uzupełnienie profilu (SuperAdministrator dostaje e-mail „profil uzupełniony”), aktywacja przez SuperAdministratora.
3. Platyna zaprasza Partnera (link do skopiowania), Partner rejestruje się i uzupełnia profil, Platyna aktywuje i zmienia rolę.
4. Zmiana rekomendującego, mailing organizacyjny do jednej osoby, na koniec ewentualny awans do Platinum (odpięcie organizacji).
5. W DevTools ciasteczko `__Host-sid` z `HttpOnly`, `Secure`, `SameSite=Lax` (także w Safari); w audycie (`app.audit_log`) kolumna `ip` pokazuje prawdziwy adres.

## Backup i odtwarzanie (decyzja 90)

- **Kopia:** `pnpm --filter backend db:backup` zapisuje `backend/_backup/<serwer>-<port>-<ref>-<baza>_<RRRR-MM-DD>_<GG-MM-SS>.zip` (zrzut SQL schematów `app`, `drizzle`, `org_*`). Używa `DATABASE_DIRECT_URL` (5432); `--url-env=NAZWA` wskazuje inną zmienną. Folder jest w `.gitignore`.
- **Wymagania:** `pg_dump` i `psql` w wersji nie niższej niż serwer (`brew install libpq`; skrypt szuka też w `/opt/homebrew/opt/libpq/bin`), `zip` i `unzip` z systemu.
- **Odtwarzanie:** `pnpm --filter backend db:restore [plik.zip]` (bez pliku: najnowsza kopia). Skrypt pokazuje host docelowy i wymaga jego wpisania (albo `--confirm-host=HOST`), potem wczytuje całość w jednej transakcji i nadpisuje tabele z kopii. Przy wielu schematach `org_*` transakcja może przekroczyć `max_locks_per_transaction` serwera („out of shared memory”): wtedy zwiększyć ten parametr albo użyć `--no-transaction` (bez atomowości). Na produkcji tylko świadomie; próby robić na lokalnej bazie (`docker compose up -d --wait`, `--url-env=DATABASE_URL_TEST`).
- **Potwierdzenie:** wpisuje się `host:port` bazy docelowej (np. `localhost:5435`), nie samą nazwę hosta.
- **`--wipe`:** przed wczytaniem kopii usuwa wszystkie schematy aplikacji (`app`, `drizzle`, `org_*`), więc schematy utworzone po zrobieniu kopii też znikają (prawdziwe cofnięcie stanu). Bez niego odtwarzane są tylko tabele obecne w kopii.
- **Sprawdzenie pliku:** przed połączeniem z bazą restore sprawdza cały zip (`unzip -t`, w tym sumy CRC). Uszkodzona albo ucięta kopia kończy skrypt bez żadnej zmiany w bazie, także z `--wipe`.
- **Filtrowanie zrzutu:** restore pomija `DROP TRIGGER IF EXISTS` z sekcji czyszczącej (Supabase odrzuca to, gdy schematu jeszcze nie ma: `--wipe`, pusta baza) oraz opcje kolumn `SET (pg_attver=…)` ze zrzutów lokalnej bazy. Dane w blokach `COPY` przechodzą bez zmian; plików kopii nie trzeba poprawiać.
- **Dane osobowe:** kopia zawiera Kontakty, zgody i log. Trzymać lokalnie, nie wysyłać i nie commitować; stare kopie usuwać.

### Produkcja

Z katalogu głównego; adres bazy jest tylko w `backend/.env.production.local`.

- **Kopia:** `pnpm --filter backend db:backup:prod` (tylko odczyt). Plik ląduje w `backend/_backup/`, a jego nazwa zaczyna się od hosta Supabase. Robić przed każdym wdrożeniem z migracjami.
- **Odtworzenie:** `pnpm --filter backend db:restore:prod _backup/<plik>.zip` (ścieżka względem `backend/`). Nazwę pliku trzeba podać, a potem wpisać `host:port` bazy.
- **Uwaga:** odtworzenie usuwa schematy aplikacji i wczytuje kopię (`--wipe`), więc wszystko, co powstało po jej zrobieniu, ginie. Jeśli kopia jest sprzed wdrożenia z migracjami, razem z nią trzeba cofnąć backend i frontend do tamtej wersji. Po odtworzeniu obowiązuje uwaga o anonimizacji (dane osób usuniętych później wracają).

## Lokalna baza deweloperska (kopia produkcji)

Trwały kontener `postgres-dev` (port 5435, baza `dmb_dev`, wolumen `dmb-dev-data`) służy do prób na kopii danych produkcyjnych. Jest osobny od `postgres-test` (port 5434), który testy integracyjne czyszczą. Domyślny adres lokalnej bazy to `postgres://postgres:postgres@localhost:5435/dmb_dev` (`DATABASE_URL_LOCAL`, nie wymaga wpisu w `.env`).

Jedno wejście: `pnpm local <polecenie>` (z katalogu głównego; decyzja 91). Jednorazowo: `cp backend/.env.docker.example backend/.env.docker` (backend na lokalną bazę, `MAIL_DRIVER=smtp`) oraz `backend/.env.superadmin` z `SUPERADMIN_EMAIL` i `SUPERADMIN_PASSWORD`. Backend i frontend uruchamiasz osobno z IDE (`pnpm --filter backend dev:local`, frontend jak zwykle z `API_URL` na `http://localhost:8000`).

| Polecenie | Co robi |
| --- | --- |
| `pnpm local up` | startuje kontener `postgres-dev`; gdy baza pusta, robi `pull` |
| `pnpm local pull` | pobiera produkcję (tylko odczyt, adres z `.env.production.local`) do `_backup/prod/` i wgrywa lokalnie, zastępując dane lokalne |
| `pnpm local snap [nazwa]` | snapshot lokalnej bazy do `_backup/local/` |
| `pnpm local restore [nazwa]` | powrót do snapshotu (bez nazwy: ostatni) |
| `pnpm local 2fa-off` | wyłącza 2FA wszystkim kontom w lokalnej bazie (kopia produkcji) |
| `pnpm local reset` | powrót do ostatniej kopii produkcji |
| `pnpm local migrate` | migracje bieżącej gałęzi na lokalnej bazie |
| `pnpm local empty` | struktura bez danych (czyszczenie, migracje) i SuperAdministrator z `.env.superadmin` |
| `pnpm local down` / `nuke` | zatrzymanie (dane zostają) / usunięcie wolumenu i wszystkich kopii z dysku |

Polecenia zapisują wyłącznie do `localhost:5435`, bez pytań o potwierdzenie hosta. Starsze skrypty (`db:backup`, `db:restore:local` itd.) nadal działają.

Dostęp do lokalnej bazy z klienta SQL (DataGrip w IDE itp.): host `localhost`, port `5435`, baza `dmb_dev`, użytkownik `postgres`, hasło `postgres`, SSL wyłączony; adres `postgres://postgres:postgres@localhost:5435/dmb_dev`. To dane lokalnego kontenera, nie konto w aplikacji (do logowania w aplikacji służy SuperAdministrator z `backend/.env.superadmin`). Tabele są w schemacie `app` i `org_*`, więc w kliencie włączyć wszystkie schematy (domyślnie widać tylko pusty `public`).

### Który plik env jest używany (backend)

| Plik | Kto go czyta | Zawartość |
| --- | --- | --- |
| `backend/.env` | `pnpm dev`, `start*`, `db:migrate`, `db:generate`, `db:studio`, `db:migrate:all`, `db:backup`, `db:restore`, `create-superadmin` | **lokalna baza** (`localhost:5435/dmb_dev`); nigdy produkcja |
| `backend/.env.docker` | tylko komendy `*:local` (`dev:local`, `db:migrate:all:local`) | nakładka: wygrywa z `.env`; `PORT`, `CORS_ORIGINS`, `APP_BASE_URL`, `MAIL_DRIVER=smtp` |
| `backend/.env.production.local` | tylko `create-superadmin:file` i `pnpm local pull` (odczyt) | `DATABASE_URL` (5432), `MAIL_FROM_EMAIL`, `MAILERSEND_API_KEY` produkcji |
| `backend/.env.superadmin` | `pnpm local empty`, `create-superadmin:file` | tylko `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD` |

Pliki `.env*` są poza Gitem. `.env` nie może wskazywać na produkcję: wszystkie skrypty bez sufiksu `:local` (w tym `db:restore` z `--wipe` i migracje) czytają właśnie ten plik. Do poleceń na produkcji używaj jawnie `--url-env` albo `.env.production.local`. Maile lokalnie: `MAIL_DRIVER=smtp` wysyła je do Mailpita z `docker-compose.yml` (`docker compose up -d mailpit`, skrzynka pod `http://localhost:8025`, nic nie wychodzi z komputera); `console` tylko wypisuje je w logu. Poza produkcją backend odmawia startu z `MAIL_DRIVER=mailersend` (i z `smtp` na inny komputer niż lokalny); świadoma prawdziwa wysyłka wymaga dodatkowo `MAIL_ALLOW_REAL_SEND=true`. Za produkcję uznawane jest `NODE_ENV=production` albo `RENDER=true`.

Uwagi: nigdy nie ustawiać `MAIL_DRIVER=mailersend` na kopii produkcji (prawdziwe adresy); po testach usunąć kopię i, jeśli niepotrzebna, bazę (`docker compose down -v`). Nie uruchamiać `dev:local` równolegle z `pnpm dev` na tym samym porcie.

## Znane pułapki

- **Zły adres IP w logu i sesjach:** `TRUST_PROXY_HOPS` liczy pośredników przed aplikacją. Za mało daje adresy Cloudflare (104.22.x, 172.64–71.x, 162.158.x), o jeden za mało adres Vercela (AWS, np. 13.49.x). Sprawdzenie: zalogować się i porównać `ip` najnowszego wiersza w `app.sessions` z własnym publicznym adresem. Powtórzyć po każdej zmianie infrastruktury (Vercel, Render, domena).
- **Logowanie nie działa, `/api/graphql` zwraca 404 z `DNS_HOSTNAME_RESOLVED_PRIVATE`:** frontend zbudowano bez `API_URL` (nie ustawiona, nieprzebudowana albo odfiltrowana przez Turborepo). Ustawić zmienną w Vercelu, upewnić się, że jest w `turbo.json`, zrobić redeploy.
- **Render usypia usługę** po ok. 15 minutach bez ruchu: pierwsze żądanie trwa dłużej, a wysyłka e-maili (skrzynka nadawcza) rusza dopiero po obudzeniu.
- **Zmiana domeny frontendu** unieważnia sesje (ciasteczko `__Host-sid` jest przypisane do hosta) i wymaga zmiany `APP_BASE_URL`.
- **Build na Renderze:** bez `corepack enable` w poleceniu budowania (błąd `EROFS ... unlink '/usr/bin/pnpm'`); Render ma własny pnpm, który sam przełącza się na wersję z `packageManager`.
- **Limity MailerSend:** plan Hobby, 10 000 wiadomości w limicie i 120 wysyłek przez API na minutę (dispatcher wysyła najwyżej ok. 60/min na instancję); błąd wysyłki widać w `app.notifications.last_error` (stan `FAILED`). Treść nieudanej wiadomości jest kasowana, więc operację trzeba powtórzyć.
- **Skrzynka nadawcza** wysyła po 10 wiadomości co 10 s, więc duży mailing (1000 osób) dochodzi ok. 17 minut.
- **Lokalna baza nie migruje się sama:** po pobraniu lub dodaniu migracji uruchomić `pnpm local migrate`. Bez tego funkcje korzystające z nowych tabel nie działają (przy migracji `0010` import struktury, po naciśnięciu „Importuj” zatrzymały się frontend i backend).
