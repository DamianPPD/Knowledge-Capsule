<p align="center"><img src="assets/release-banner-pl.png" alt="Kapsuła Wiedzy — lokalna biblioteka rozmów AI" width="100%"></p>

<p align="center">
  <img src="assets/release-badge-1.svg" alt="Release: 2.1.0">
  <img src="assets/release-badge-2.svg" alt="Plugin: 1.1.0">
  <img src="assets/release-badge-3.svg" alt="GPL: 3.0-or-later">
  <img src="assets/release-badge-4.svg" alt="Reader: Offline">
  <img src="assets/release-badge-5.svg" alt="UI: PL / EN">
</p>

# Kapsuła Wiedzy 2.1.0

[English](README.md) · [Instrukcja](docs/Instrukcja-PL.md) · [Co się zmieniło](docs/RELEASE-NOTES-v2.1.0.md) · [Demo](https://damianppd.github.io/Knowledge-Capsule/demo/Demo.html) · [LM Studio Hub](https://lmstudio.ai/damianppd/knowledge-capsule) · [Hugging Face](https://huggingface.co/spaces/damianppd/knowledge-capsule) · [Issues](https://github.com/DamianPPD/Knowledge-Capsule/issues)

**Kapsuła Wiedzy** pozwala przeszukiwać rozmowy z LM Studio, zestawiać wersje z kopii i wracać do własnych notatek. Możesz pobrać oryginalny JSON, zapisać TXT lub Markdown i wydrukować rozmowę do PDF.

| Pobierz | Zastosowanie |
|---|---|
| [Knowledge-Capsule-2.1.0.html](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/Knowledge-Capsule-2.1.0.html) | Czytnik HTML do otwarcia z dysku |
| [Knowledge-Capsule-2.1.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/Knowledge-Capsule-2.1.0.zip) | Czytnik, demo i instrukcje |
| [Knowledge-Capsule-Plugin-1.1.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/Knowledge-Capsule-Plugin-1.1.0.zip) | Wtyczka Windows ze źródłami i testami |
| [Knowledge-Capsule-Hub-1.1.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/Knowledge-Capsule-Hub-1.1.0.zip) | Paczka wtyczki do LM Studio Hub |
| [SHA256SUMS.txt](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/SHA256SUMS.txt) | Sumy kontrolne |

> Wtyczka 1.1.0 przeszła testy w Linux i Chromium. Pełna integracja z LM Studio na Windows czeka na sprawdzenie. [PL / EN](docs/RELEASE-VERIFICATION.md)

## Dlaczego karta działa offline?

Wcześniej zamknięcie połączenia z wtyczką mogło przerwać czytanie w połowie pracy. Teraz karta dostaje rozmowy przy otwarciu. Gdy zobaczysz **Sesja zakończona · Tryb offline**, możesz dalej czytać, wyszukiwać, robić notatki i eksportować. Godzina na pasku pokazuje, z kiedy pochodzą dane. Rozmowy pozostają w LM Studio.

**Nowe dane** — kliknij **Kopiuj polecenie**, wklej je do czatu LM Studio i wyślij. Każde wywołanie otwiera nową kartę. Starsza zachowuje swój widok. **F5 przerwie podgląd** i może wyświetlić błąd połączenia.

## Wtyczka 1.1.0 na Windows

1. Pobierz paczkę wtyczki z GitHub. Rozpakuj ją, otwórz terminal w folderze z `manifest.json` i wykonaj `lms dev --install`. Jeśli korzystasz z LM Studio Hub, sprawdź numer wersji w opisie.
2. Włącz **Knowledge Capsule** w integracjach czatu, wyłącz edycje testowe i wybierz model obsługujący narzędzia. Napisz **Otwórz Kapsułę Wiedzy**. Przy pierwszym użyciu sprawdź folder rozmów i oddzielny folder danych, a następnie zatwierdź dostęp.
3. Jeżeli model odpowie „już otwarta”, sprawdź, czy faktycznie wywołał narzędzie. W nowym czacie wyślij **Wywołaj teraz `open_knowledge_capsule` bez argumentów. Potrzebuję nowej karty z aktualnymi danymi.**
4. Aby utworzyć kopię lub otworzyć folder w Eksploratorze, wybierz **Kopie i pliki…** i wyślij skopiowane polecenie w LM Studio. W karcie zarządzania kliknij **Utwórz kopię**, poczekaj na wynik i wybierz **Zakończ zarządzanie**. Sesja trwa do 10 minut. Zwykłe otwarcie Kapsuły nie tworzy kopii.
5. Foldery i zgodę zmienisz przez `configure_knowledge_capsule`. Zamknij poprzednie karty, jeśli nie chcesz pozostawić otwartego podglądu.

**Notatki** są związane z profilem przeglądarki i folderem archiwum. Przed zmianą komputera, profilu lub ścieżki wyeksportuj je osobno do JSON. Jeśli inna karta zapisała zmianę, pobierz swój szkic jako TXT przed wczytaniem nowszej wersji.

## Galeria interfejsu

### Wtyczka LM Studio

![Interfejs wtyczki z fikcyjnymi rozmowami](screenshots/plugin.png)

### Samodzielny czytnik HTML

![Czytnik HTML z fikcyjnymi rozmowami](screenshots/offline-html.png)

### Motyw jasny

| Wtyczka LM Studio | Czytnik HTML offline |
| --- | --- |
| [![Wtyczka w jasnym motywie](screenshots/plugin-jasny.png)](screenshots/plugin-jasny.png) | [![Czytnik w jasnym motywie](screenshots/offline-jasny.png)](screenshots/offline-jasny.png) |

To rzeczywiste zrzuty interfejsów z Chromium na danych fikcyjnych. Zrzut wtyczki przedstawia jej lokalny czytnik uruchomiony w teście.

## Dane, kompatybilność i licencja

Czytnik offline przetwarza wskazane pliki w przeglądarce. Wtyczka przechowuje indeks i kopie w lokalnym katalogu danych Kapsuły. [Prywatność](docs/PRIVACY.md) · [Wymagania i ograniczenia](docs/REQUIREMENTS.md) · [Przenoszenie kopii z Beta 9](docs/LEGACY-ARCHIVE.md). Menedżer Pythona jest dostępny w dotychczasowym [wydaniu Beta 9](https://github.com/DamianPPD/Knowledge-Capsule/releases/tag/v2.0.0-beta.9).

**Copyright (C) 2026 DamianPPD.** Licencja [GPL-3.0-or-later](LICENSE). [Autorstwo](CREDITS.md) · [Zasady marki](BRANDING.md) · [Komponenty zewnętrzne](docs/THIRD-PARTY-NOTICES.md)
