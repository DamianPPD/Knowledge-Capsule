<p align="center"><img src="assets/release-banner-pl.png" alt="Kapsuła Wiedzy — lokalna biblioteka rozmów AI" width="100%"></p>

<p align="center">
  <img src="assets/release-badge-1.svg" alt="Release: 2.0.0">
  <img src="assets/release-badge-2.svg" alt="Plugin: 1.0.0">
  <img src="assets/release-badge-3.svg" alt="GPL: 3.0-or-later">
  <img src="assets/release-badge-4.svg" alt="Reader: Offline">
  <img src="assets/release-badge-5.svg" alt="UI: PL / EN">
</p>

# Kapsuła Wiedzy 2.0.0

Bezpłatna, otwartoźródłowa biblioteka rozmów LM Studio. Stabilne wydanie zawiera dwa komponenty. **Czytnik HTML offline 2.0.0** otwiera wskazane pliki i kopie. **Wtyczka LM Studio 1.0.0** na Windows pozwala przeglądać bieżące rozmowy, porównywać wersje i tworzyć ręczne kopie zapasowe.

[Pobierz stabilną wersję](https://github.com/DamianPPD/Knowledge-Capsule/releases/tag/v2.0.0) · [Zainstaluj w LM Studio](https://lmstudio.ai/damianppd/knowledge-capsule) · [Strona projektu](https://huggingface.co/spaces/damianppd/knowledge-capsule) · [Uruchom demo](https://damianppd-knowledge-capsule.static.hf.space/index.html) · [Dokumentacja](docs/Instrukcja-PL.md) · [Zgłoś problem](https://github.com/DamianPPD/Knowledge-Capsule/issues)

[English](README.md) · [Historia zmian](CHANGELOG.md) · [Licencja](LICENSE)

## Pobieranie

| Plik | Zastosowanie |
| --- | --- |
| [Knowledge-Capsule-2.0.0.html](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-2.0.0.html) | Jeden samodzielny plik HTML |
| [Knowledge-Capsule-2.0.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-2.0.0.zip) | Czytnik, demo i dokumentacja |
| [Knowledge-Capsule-Plugin-1.0.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-Plugin-1.0.0.zip) | Kod wtyczki, instalacja i automaty Windows |
| [SHA256SUMS.txt](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/SHA256SUMS.txt) | Sumy SHA-256 trzech plików |

Wtyczka 1.0.0 dla Windows jest publicznie dostępna w [LM Studio Hub](https://lmstudio.ai/damianppd/knowledge-capsule). Paczka ZIP zawiera źródła i narzędzia deweloperskie.

## Pierwsze kroki

**Czytnik offline:** pobierz samodzielny HTML, otwórz go w aktualnej przeglądarce Edge lub Chrome i wskaż pliki rozmów lub folder kopii. Do czytania wskazanych danych nie potrzebujesz LM Studio ani serwera.

**Wtyczka LM Studio:** otwórz [publiczną kartę wtyczki](https://lmstudio.ai/damianppd/knowledge-capsule), wybierz **Run in LM Studio** i wykonaj kroki wyświetlone w aplikacji. Przy pierwszym uruchomieniu Kapsuły zatwierdź dostęp do wybranych folderów. Kolejne kroki opisuje [instrukcja instalacji i obsługi](docs/Instrukcja-PL.md). Kopie powstają wyłącznie na Twoje polecenie.

## Porównanie wersji

| Funkcja | Wtyczka LM Studio 1.0.0 | Czytnik HTML 2.0.0 |
| --- | --- | --- |
| Źródła | Aktualne rozmowy, datowane kopie, ręcznie wybrane pliki i foldery, przeciąganie | Ręcznie wybrane pliki, foldery i datowane kopie, przeciąganie |
| Archiwum | Ręczne kopie z weryfikacją bajtów, wykrywanie identycznych zestawów, przyrostowy indeks SQLite, historia wersji | Otwieranie istniejących kopii i wybór zapisanej wersji |
| Czytanie i eksport | Wyszukiwanie z nawigacją, druk/PDF, TXT i Markdown, pobranie oryginalnego JSON wybranej wersji | Te same narzędzia czytania i eksportu. Oryginalny JSON wymaga wczytania pliku lub folderu kopii. |
| Organizacja | Ulubione, ukrywanie, własne tytuły, notatki, kategorie, zakreślenia, pozycja czytania oraz eksport i import metadanych | Adnotacje i preferencje w przeglądarce, eksport i import |
| Interfejs | PL/EN, cztery motywy, rozmiar tekstu, skala interfejsu i regulowana szerokość panelu | Te same ustawienia wyglądu |

Zobacz [instrukcję instalacji i obsługi](docs/Instrukcja-PL.md). Zaakceptowaną bazę sprawdzono natywnie na Windows. [Wyniki Windows i regresji wydania](docs/RELEASE-VERIFICATION.md)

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
