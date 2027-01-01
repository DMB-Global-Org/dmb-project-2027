@AGENTS.md

# dMb Projekt 2027

Aplikacja webowa dla struktury DMB Global (marketing sieciowy w ramach Amway). Cele: treści edukacyjne dopasowane do roli Partnera, zarządzanie Kontaktami ze wszystkimi osobami, które zetknęły się z DMB, później e-marketing.

Właściciel produktu: Marek Kustosz. Rozmawiamy po polsku.

## Gdzie są wymagania

- `docs/pl/specyfikacja.md`: obowiązująca specyfikacja (role, uprawnienia, konta, Kontakty, mailing, model danych, RODO). Czytaj ją przed każdą większą zmianą.
- `docs/pl/ustalenia-i-kontekst.md`: dziennik decyzji 1–164 (które są zastąpione i dlaczego).
- `docs/pl/funkcjonalnosci-2026-10-30.md`: zakres na termin **30.11.2026** (wersja DE Marka: `docs/de/funkcjonalnosci-2026-10-30-de.md`).
- `docs/pl/stan-realizacji.md`: co jest zrobione, wycięte i zostało do 30.11. `docs/pl/wdrozenie.md`: środowiska, adresy, zmienne, procedura wdrożenia, test dymny, znane pułapki.
- Nie zgaduj reguł biznesowych. Gdy specyfikacja milczy albo jest niejasna, zapytaj i zaproponuj dopisanie decyzji do `docs/pl/`.
- Dokumentacja jest w trzech językach: `docs/pl/` (źródło, wiążąca), `docs/en/` i `docs/de/` (tłumaczenia; ta sama nazwa pliku z końcówką `-en` / `-de`, np. `docs/en/specyfikacja-en.md`). Każdą zmianę w `docs/pl/` nanieś w tej samej pracy na oba tłumaczenia; nowy plik w `docs/pl/` dostaje od razu wersję EN i DE.
- Przy każdej zmianie treści dokumentu popraw datę „Stan na” w jego nagłówku (PL, EN, DE).
- PDF-y dla odbiorcy (specyfikacja, funkcjonalności, stan realizacji, ustalenia i kontekst; PL i DE): `pnpm docs:pdf` na prośbę właściciela, wynik w `docs/_pdf/` (poza Gitem).

## Stos i struktura repozytorium

Monorepo pnpm + Turborepo (`pnpm-workspace.yaml`: `frontend`, `backend`), Node >= 24.

- `backend/`: NestJS 12, GraphQL (Apollo, code-first, schemat zapisywany do `backend/schema.gql`), Drizzle ORM + `postgres` (postgres.js), walidacja env przez zod (`src/config/env.ts`), testy Vitest, lint oxlint. Moduły w `src/`: `auth` (logowanie, sesje, guard), `mfa` (weryfikacja dwuskładnikowa: kod e-mail, klucze dostępu i TOTP, decyzje 124, 126 i 127), `password-reset` (decyzja 125), `authz` (`can()`), `accounts` (administrowanie kontami, promocja), `invitations` (zaproszenia i rejestracja), `structure` (`RelationLoader`: fakty o drzewie), `org` (schematy organizacji), `audit` (log systemowy), `mail` (skrzynka nadawcza, adapter, szablony), `mailing` (mailing organizacyjny), `messages` (edycja treści e-maili, decyzja 146), `db`, `config`.
- `frontend/`: Next.js 16 (App Router), React 19, Tailwind 4, shadcn/ui (Base UI), next-intl, @tanstack/react-query, next-themes, zod. Przed pisaniem kodu Next.js przeczytaj `frontend/AGENTS.md`. Układ: `src/app/(public)` (logowanie, rejestracja z linku) i `src/app/(app)` (po zalogowaniu), `messages/{pl,de,en}.json`, `src/lib/graphql` (`gql` z przeglądarki przez `/api/graphql`, `serverGql` z Server Components z przekazaniem ciasteczek).
- Baza: Supabase Postgres. Tabele aplikacji w schemacie `app` (`backend/src/db/schema/app.schema.ts`); nigdy nie zmieniaj schematów Supabase (`auth`, `storage` itd.).
- Uwierzytelnianie: własne, w backendzie (nie Supabase Auth; decyzja 63). E-mail: MailerSend (decyzja 67) przez skrzynkę nadawczą `app.notifications` (decyzja 83); wiadomości zawsze kolejkuj w transakcji operacji (`OutboxService.enqueue(tx, ...)`), nie wysyłaj bezpośrednio.
- Wdrożenie: backend na Render (`render.yaml`), frontend na Vercel (https://project2027.dmbglobal.pl); szczegóły i zmienne w `docs/pl/wdrozenie.md`; migracje uruchamia workflow `.github/workflows/db-migrate.yml` po pushu do `production`. Gałąź `production` jest produkcyjna (Render i Vercel śledzą tylko ją); `main` jest gałęzią integracyjną i niczego nie wdraża.

## Komendy (z katalogu głównego)

- `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm test`
- `pnpm db:generate` (nowa migracja z `backend/src/db/schema`), `pnpm db:migrate`, `pnpm db:check`, `pnpm db:studio`
- Pierwszy SuperAdministrator (raz po wdrożeniu, na Renderze w Shellu): `SUPERADMIN_EMAIL=... SUPERADMIN_PASSWORD=... pnpm --filter backend create-superadmin` (idempotentne; `--reset-password` ustawia nowe hasło).
- Tor organizacji (schematy `org_*`, decyzja 77): `pnpm --filter backend db:generate:org` (SQL z `backend/src/db/org/schema.ts` do `backend/drizzle-org/`), `pnpm --filter backend db:migrate:all` (najpierw `app`, potem każdy zarejestrowany schemat organizacji). Nigdy nie uruchamiaj `drizzle-kit migrate` z `drizzle.org.config.ts`.
- Backend osobno: `pnpm --filter backend test`, `pnpm --filter backend test:e2e`
- Testy integracyjne (prawdziwy Postgres): `docker compose up -d --wait`, potem `pnpm test:int`. Baza `dmb_test` na porcie 5434 (`DATABASE_URL_TEST`); nazwa bazy musi kończyć się na `_test`, bo testy kasują schematy. Pliki `*.int-spec.ts`.
- Kopia zapasowa bazy (decyzja 90): `pnpm --filter backend db:backup` (zip w `backend/_backup/`, poza Gitem; nazwa z serwerem, datą i godziną), `pnpm --filter backend db:restore [plik.zip] [--url-env=NAZWA] [--confirm-host=HOST]` (nadpisuje tabele, wymaga potwierdzenia hosta). Wymaga `pg_dump` i `psql` (`brew install libpq`).
- Produkcja: `pnpm --filter backend db:backup:prod` i `db:restore:prod _backup/<plik>.zip` (nadpisuje produkcję; uruchamia tylko właściciel). Szczegóły w `docs/pl/wdrozenie.md`.
- Lokalna baza jednym wejściem (decyzja 91): `pnpm local up|pull|snap [nazwa]|restore [nazwa]|reset|migrate|empty|down|nuke` (zapis tylko na `localhost:5435`; `empty` tworzy SuperAdministratora z `backend/.env.superadmin`).
- Lokalna baza deweloperska z kopią produkcji (decyzja 90): kontener `postgres-dev` (port 5435), `pnpm --filter backend db:restore:local` (z `--wipe`), `db:backup:local`, `db:migrate:all:local`, `dev:local` (zmienne z `backend/.env.docker`, wzór w `.env.docker.example`). Szczegóły w `docs/pl/wdrozenie.md`.
- Zmienne: `backend/.env` (`DATABASE_URL` = pooler 6543, `DATABASE_DIRECT_URL` = 5432 dla migracji), `frontend/.env.local` (`API_URL`, adres backendu; ustawiany przy budowaniu). Nie commituj plików `.env`.

## Słownik: pojęcia domenowe i nazwy w kodzie

Dokumentacja i interfejs używają nazw polskich, kod nazw angielskich:

| Domena (PL) | Kod (EN) | Uwagi |
| --- | --- | --- |
| Partner | `Partner` | numer Amway: ABO# / Numer PA / Geschäftspartnernummer + kraj nadania |
| Klient | `Customer` | zainteresowany produktami; numer klienta Amway opcjonalny (decyzja 134) |
| Kontakt | `Contact` | każda osoba, która zostawiła dane; Kontakt, Klient i Partner to etapy jednej kartoteki. Pełne dane widzi tylko Partner-opiekun (decyzja 142) |
| Rekomendujący | `sponsor` | przy zaproszeniu = osoba zapraszająca |
| Platyna, bezpośrednia Platyna | `Platinum`, `directPlatinum` | |
| Rola (Kwalifikacja Amway) | `Role` | `GENERAL`, `FOUNDATION`, `BUILDER`, `SILVER`, `PLATINUM`, `EMERALD`, `DIAMOND`; Szmaragd i Diament tylko dla korzeni organizacji (decyzja 123). Administrator to flaga `isAdministrator`, nie rola (decyzja 122); SuperAdministrator to konto systemowe (`isSuperAdmin`). Wartości `ADMINISTRATOR`/`SUPER_ADMINISTRATOR` zostają tylko w enumie bazy |
| Status | `PartnerStatus` | `ACTIVE` (Czynny, domyślny dla nowego konta), `INACTIVE` (Nieczynny), `LEADER_CLUB`, `GO_MAGIC`, `DIAMOND_SCHOOL` |
| Stan konta | `AccountState` | `PENDING_ACTIVATION`, `ACTIVE`, `DEACTIVATED`; osobny od statusu (stąd „Czynny”/„Nieczynny” zamiast „Aktywny”, decyzja 103) |
| Pin (tytuł) | `pinTitle` | tylko informacyjnie, wolny tekst wpisywany przez Platynę |
| BOM / POM | `BOM` / `POM` | Business / Product Opportunity Meeting |
| Produkt / rozwiązanie | `Solution` | otwarty katalog, np. QMRA, MyBODY.ID |
| Zgoda | `Consent` | typ, treść, data, kanał, wycofanie |

## Reguły domenowe, których nie wolno złamać

1. **Role są liniowe**: wyższa rola obejmuje uprawnienia niższych. Nowe konto dostaje `GENERAL`. Roli Gold nie ma.
2. **Nikt nie zmienia własnej roli**; Platyna nie zmienia też własnego statusu. Rolę i status Platyny zmienia Platyna wyżej w linii, Administrator wyżej w linii albo SuperAdministrator.
3. **Macierz uprawnień** jest w `docs/pl/specyfikacja.md` (sekcja „Uprawnienia według ról”). Każda komórka tej tabeli ma mieć test.
4. **Odpięcie organizacji platynowej**: promocja do Platinum (kto by jej nie nadał) przenosi całą organizację tej osoby do osobnego schematu PostgreSQL. Górna linia widzi potem tylko konto samej Platyny i wpis „kto i kiedy”, nigdy jej organizację.
5. **Dolna linia** (Partnera i Administratora) kończy się na granicy odpiętej organizacji platynowej. Administrator działa tylko w swojej dolnej linii.
6. **Rekomendujący** musi być w tej samej strukturze platynowej co bezpośrednia Platyna.
7. **Kontakty, zgody, katalog rozwiązań, materiały i log** są wspólne (schemat główny), a nie w schematach platynowych.
8. **Brak danych o zdrowiu**: przy QMRA zapisujemy tylko pole „zgoda na test – jest” (data, Partner). Żadnych odpowiedzi, skanów ani wyników badań.
9. **Log systemowy** zapisuje każdą operację (kto, kiedy, co, obiekt, wartość przed i po, IP, User-Agent) i nie jest kasowany. Usunięcie danych osoby = nieodwracalna anonimizacja wszędzie, także w logu. Dane Kontaktów i Klientów trafiają do logu zaszyfrowane kluczem osoby; anonimizacja niszczy klucz (decyzja 150).
10. **Wielojęzyczność od początku**: PL (domyślny), DE, EN; żadnych tekstów UI na sztywno w kodzie, nowy język bez zmian w kodzie.

## Schematy organizacji platynowych (decyzja 77)

Każda organizacja platynowa ma własny schemat PostgreSQL tworzony w trakcie działania aplikacji. Szczegóły w `docs/pl/ustalenia-i-kontekst.md` (decyzja 77); w skrócie:

- Tabele organizacji definiuje fabryka (jedna definicja, zapytania kwalifikowane nazwą schematu). Nazwę schematu generuje serwer i waliduje w rejestrze Platyn, nigdy nie pochodzi od użytkownika.
- Migracje w dwóch torach: `app` przez `drizzle-kit` (`schemaFilter: ['app']`) oraz tor organizacji (osobny config, własny runner, stan w `app.org_schema_migrations`). Runner nie czyta `journal.json`.
- Promocja do Platinum to jedna transakcja (schemat, przeniesienie wierszy, katalog kont, rejestr, log).
- Zostajemy na `drizzle-orm` 0.45 i `drizzle-kit` 0.31; nie aktualizuj do wersji 1.0 bez uzgodnienia.
- Nie zastępuj schematów kolumną `tenant_id`; jeśli uważasz, że to lepsze, przedstaw argumenty i poczekaj na decyzję.

## Sposób pracy

- Przy większych zadaniach najpierw plan (tryb planowania), potem kod.
- Zmiany schematu bazy tylko przez Drizzle i `pnpm db:generate`; nie edytuj ręcznie wygenerowanych plików w `backend/drizzle/` ani `backend/drizzle-org/` (ręczny SQL, np. triggery, tylko przez `drizzle-kit generate --custom`).
- Każda reguła uprawnień i walidacji ma test w Vitest.
- Każdy resolver GraphQL jest domyślnie chroniony (globalny `AuthGuard`); publiczny wymaga jawnego `@Public()`. O tym, kto co może, decyduje wyłącznie `can()` z `backend/src/authz/` (macierz jako dane); resolvery nie sprawdzają ról ręcznie. API zwraca kody błędów (`appError`), nie teksty.
- Mutacje drzewa jednej organizacji (zmiana rekomendującego, usunięcie ze struktury, promocja, rejestracja z linku) biorą najpierw blokadę `RelationLoader.lockOrg`, potem blokadę wiersza; błędy z `can()` wychodzą jako `FORBIDDEN` z `reason`, a konto spoza zasięgu jako `NOT_FOUND`.
- Frontend: żadnych tekstów na sztywno (tylko `messages/*.json`, błędy API jako kody `errors.*` i `reasons.*`); przyciski akcji wynikają z `allowedActions` z backendu, frontend nie powiela macierzy uprawnień. `API_URL` jest zmienną czasu budowania i musi być w `turbo.json`.
- Migracje muszą być addytywne (kod i migracja nie wchodzą atomowo, decyzja 89). W testach poczty używaj `dispatchUntil` (dispatcher bierze partię po 10 wiadomości).
- Commity, pushe i podbijanie wersji w `package.json` robi właściciel produktu.
- Gdy zapada nowa decyzja biznesowa, dopisz ją do `docs/pl/ustalenia-i-kontekst.md` (kolejny numer) i popraw `docs/pl/specyfikacja.md`.
