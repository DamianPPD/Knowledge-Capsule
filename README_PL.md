<p align="center">
  <img src="assets/knowledge-capsule-logo.png" width="128" alt="Logo Kapsuły Wiedzy">
</p>

# Kapsuła Wiedzy

**Archiwum rozmów AI z LM Studio · 100% offline · 2.0 Beta 9**

[![Licencja: GPL-3.0-or-later](assets/license-gpl-3-or-later.svg)](LICENSE)

[Pobierz Beta 9 ZIP](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0-beta.9/Knowledge-Capsule-2.0-beta9-public.zip) · [Otwórz demo online](https://damianppd.github.io/Knowledge-Capsule/demo/Demo.html) · [English](README.md) · [Pełna instrukcja](docs/Instrukcja-PL.md) · [Historia zmian](CHANGELOG.md)

Przenośny czytnik HTML rozmów zapisanych w LM Studio. Umożliwia ich przeglądanie, wyszukiwanie, porządkowanie i eksport bez uruchamiania modelu AI. Opcjonalny menedżer kopii na Windows tworzy datowane kopie i oddzielny prywatny czytnik.

![Jasny motyw i demonstracyjne rozmowy](screenshots/04-light-pl.png)

[Ekran powitalny](screenshots/01-welcome-en.png) · [Widok rozmowy](screenshots/02-demo-en.png) · [Wyniki wyszukiwania](screenshots/03-search-en.png) · [Wbudowana pomoc](screenshots/05-help-pl.png)

## Pierwsze uruchomienie

1. Rozpakuj ZIP do dowolnego folderu.
2. Otwórz `Knowledge-Capsule.html` w aktualnym Edge lub Chrome i wybierz PL w prawym górnym rogu.
3. Kliknij „Rozmowy LM Studio” i wybierz folder zawierający pliki `.conversation.json`. Typową lokalizacją na Windows jest `%USERPROFILE%\.lmstudio\conversations`; jeśli korzystasz z innego katalogu, wskaż go ręcznie.
4. Możesz też wybrać pojedyncze pliki JSON albo otworzyć [demo](demo/README.md) z dziesięcioma fikcyjnymi rozmowami.

Sam czytnik nie potrzebuje Pythona, aktywnego LM Studio ani internetu. Import ręczny nie modyfikuje źródła i nie zapisuje rozmów na stałe w HTML.

## Automatyczne kopie (Windows)

Wymagany Python 3.10+ (bez dodatkowych bibliotek). Uruchom `Archive-Manager.cmd`, wybierz 6 w celu zmiany języka, 3 i 4 do konfiguracji folderów. Zamknij LM Studio, wybierz 1 i potwierdź. Po udanej kopii wybierz 2, aby otworzyć prywatny czytnik. Opcja 5 odbudowuje go z istniejących kopii po aktualizacji programu.

Dane domyślnie trafiają do `Knowledge-Capsule-Data` w katalogu użytkownika, poza folderem programu. Możesz wskazać inny dysk. Wewnątrz powstają `backups`, `Knowledge-Capsule-Archive.html` i `archive-report.txt`. Czysty plik programu nie jest nadpisywany. Każda kopia obejmuje zwykłe pliki wskazanego katalogu; dowiązania i punkty ponownej analizy są pomijane. Identyczne JSON-y zajmują w czytniku tylko jedną kopię dokumentu, a zmienione wersje pozostają dostępne.

## Najważniejsze funkcje

- PL/EN, cztery motywy, skala interfejsu, regulacja szerokości listy i rozmiaru tekstu.
- Import rozmów lub datowanych kopii, wyszukiwanie z licznikiem i strzałkami.
- Ulubione, ukrywanie, własne tytuły, notatki, zakreślenia i pamięć pozycji czytania.
- Eksport TXT/MD, druk lub zapis PDF z przeglądarki.
- Eksport i import notatek oraz podgląd oryginalnego JSON.

## Prywatność i ograniczenia

Nie publikuj prywatnego czytnika, kopii, notatek, raportów ani konfiguracji. Prywatny HTML zawiera pełne źródłowe JSON-y, również dane niewidoczne w widoku rozmowy. Menedżer odrzuca folder danych wewnątrz katalogu programu i wykrytego repozytorium Git. To zabezpieczenie nie zastępuje kontroli plików przed publikacją. Program nie wysyła automatycznie danych do internetu; kliknięcie zewnętrznego linku może otworzyć połączenie. Nie odtwarza załączników ani nie sprawdza poprawności odpowiedzi AI. Format rozmów może zmienić się w nowszej wersji LM Studio. Przed przeniesieniem programu wyeksportuj własne adnotacje; pamięć przeglądarki dla plików lokalnych może działać różnie. Duże archiwa zwiększają rozmiar HTML i zużycie pamięci.

## Status wersji beta

Sprawdzono działanie menedżera kopii i interfejsu przeglądarkowego na fikcyjnych danych. Do weryfikacji na Windows pozostają launcher CMD, systemowe okno wyboru folderu i pamięć przeglądarki dla plików lokalnych. Zobacz [raport z testów](docs/TEST-REPORT.md).

## Autorstwo i licencja

**Damian (DamianPPD)** odpowiada za pomysł, koncepcję, kierunek rozwoju i testy użytkowe. **ChatGPT** wspierał projektowanie interfejsu, implementację i rozwój funkcji. Kapsuła Wiedzy jest niezależnym projektem społecznościowym.

Kod źródłowy i dokumentacja są dostępne na licencji [GNU GPL w wersji 3 lub nowszej](LICENSE). Copyright (C) 2026 DamianPPD, w zakresie przysługujących praw.

Logo DAMIAN i identyfikację graficzną Knowledge Capsule obejmują odrębne [zasady marki](BRANDING.md). Licencja GPL nie udziela praw do znaków marki. Zobacz [przegląd komponentów zewnętrznych](docs/THIRD-PARTY-NOTICES.md).
