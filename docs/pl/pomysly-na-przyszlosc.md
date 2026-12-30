# dMb Projekt 2027 – możliwe funkcje na przyszłość

Stan na 31.12.2026. Funkcje przeanalizowane, ale niezatwierdzone do realizacji. Nic z tego pliku nie jest decyzją ani częścią specyfikacji; propozycje wymagają potwierdzenia przed implementacją.

## Usunięcie osoby razem z całą podstrukturą

Analiza z 16.12.2026 (backend 0.0.26). Status: **nie implementujemy teraz**.

### Pomysł

SuperAdministrator (na początek tylko on) wskazuje osobę w strukturze i usuwa ją razem z całą jej podstrukturą, także z osobami czekającymi na ustawienie hasła i osobami w poczekalni. Ponowny import tego samego pliku odtwarza usuniętą część. Główne zastosowanie: cofnięcie złego importu.

### Warunek odtworzenia

Import rozpoznaje osoby po numerze PA i po e-mailu (`backend/src/import/import.service.ts`, `takenOf`):

- numer PA należący do dowolnego konta (także usuniętego ze struktury) albo do otwartego wpisu w poczekalni: wiersz jest pomijany,
- e-mail należący do dowolnego konta: osoba trafia do poczekalni zamiast dostać konto.

Funkcja musi więc **zwolnić numery PA i e-maile**. Obecne „Usuń ze struktury” (decyzja 72, `AccountsService.removeFromStructure`) tego nie robi: wiersz zostaje z numerem i e-mailem, a dolna linia przechodzi do rekomendującego.

### Co funkcja musiałaby zrobić

1. Zebrać całą podstrukturę, razem z osobami usuniętymi z niej wcześniej (mają `recommender_id = null`, trzeba je znaleźć po `removed_recommender_id`). Inaczej zablokują swoje numery.
2. Kontom wyczyścić numer PA i kraj, podmienić e-mail na techniczny (kolumna jest `not null`), usunąć hasło, unieważnić sesje i linki do ustawienia hasła. Wiersza w `app.accounts` nie da się skasować: wskazuje na niego `app.audit_log`, a log jest niemodyfikowalny (trigger). W praktyce to anonimizacja (reguła 9); przy implementacji sprawdzić pozostałe dane osobowe (imię, nazwisko, telefon, poczekalnia, zaproszenia, skrzynka nadawcza, wartości w logu) i pozostałe klucze obce do kont.
3. Zamknąć otwarte wpisy `app.import_waiting` z tej gałęzi (także te, które wskazują usuwane konto jako kotwicę lub zastępczego rekomendującego) i unieważnić linki zaproszeń do nich oraz od usuwanych osób.
4. Usunąć wpisy `app.pending_placements` tych kont, żeby automat (decyzja 101) później nikogo nie przepinał.
5. Wszystko w jednej transakcji pod `RelationLoader.lockOrg`, z podglądem przed wykonaniem (liczba kont, w tym z hasłem, liczba wpisów z poczekalni) i wpisem w logu. Nowa akcja w macierzy `can()` z testami.

### Czego ponowny import nie odtworzy

- Osoby dostają nowe konta: rola General, bez hasła, bez profilu i zgód. Kto się już aktywował, przechodzi to od nowa.
- Przepadają ręczne zmiany: role, statusy, piny, przepięcia, e-maile wpisane osobom z poczekalni (decyzja 107). Struktura wraca taka, jak w pliku.
- Nie wracają osoby, których nie ma w pliku, np. zarejestrowane z linku po imporcie.
- Po usunięciu osoby X kotwicą ponownego importu musi być ktoś nad X. X wróci, jeśli jest importowanym wierszem tego pliku.

### Do rozstrzygnięcia przed implementacją

1. **Platyna w podstrukturze.** Propozycja: usuwanie zatrzymuje się na granicy odpiętej organizacji platynowej, tak jak dolna linia.
2. **Konta, które mają już hasło.** Propozycja: domyślnie blokada; SuperAdministrator musi jawnie zaznaczyć „usuń także aktywowane konta”.

## Wysyłanie linku do spotkania z aplikacji

Zapisane 31.12.2026. Status: **nie implementujemy teraz**. Dziś Partner wysyła link do stałego pokoju Zoom ręcznie, e-mailem lub przez WhatsApp. W przyszłości aplikacja mogłaby wysyłać go Kontaktowi z gotową treścią.
