<p align="center"><img src="assets/knowledge-capsule-logo.png" width="128" alt="Logo Kapsuły Wiedzy"></p>

# Kapsuła Wiedzy 2.0.0

Lokalna biblioteka rozmów LM Studio. **Czytnik HTML offline 2.0.0** otwiera wskazane pliki i kopie. **Wtyczka LM Studio 1.0.0** na Windows pozwala przeglądać bieżące rozmowy, porównywać wersje i tworzyć ręczne kopie zapasowe.

[English](README.md) · [Fikcyjne demo](https://damianppd.github.io/Knowledge-Capsule/demo/Demo.html) · [Historia zmian](CHANGELOG.md) · [Licencja](LICENSE)

## Pobieranie

| Plik | Zastosowanie |
| --- | --- |
| [Knowledge-Capsule-2.0.0.html](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-2.0.0.html) | Jeden samodzielny plik HTML |
| [Knowledge-Capsule-2.0.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-2.0.0.zip) | Czytnik, demo i dokumentacja |
| [Knowledge-Capsule-Plugin-1.0.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-Plugin-1.0.0.zip) | Kod wtyczki, instalacja i automaty Windows |
| [SHA256SUMS.txt](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/SHA256SUMS.txt) | Sumy SHA-256 trzech plików |

[Strona LM Studio Hub](https://lmstudio.ai/damianppd/knowledge-capsule) będzie dostępna po osobnej publikacji w Hub.

## Porównanie wersji

| Funkcja | Wtyczka LM Studio 1.0.0 | Czytnik HTML 2.0.0 |
| --- | --- | --- |
| Źródła | Aktualne rozmowy, datowane kopie, ręcznie wybrane pliki i foldery, przeciąganie | Ręcznie wybrane pliki, foldery i datowane kopie, przeciąganie |
| Archiwum | Ręczne kopie z weryfikacją bajtów, wykrywanie identycznych zestawów, przyrostowy indeks SQLite, historia wersji | Otwieranie istniejących kopii i wybór zapisanej wersji |
| Czytanie i eksport | Wyszukiwanie z nawigacją, druk/PDF, TXT i Markdown, pobranie oryginalnego JSON wybranej wersji | Te same narzędzia czytania i eksportu. Oryginalny JSON wymaga wczytania pliku lub folderu kopii. |
| Organizacja | Ulubione, ukrywanie, własne tytuły, notatki, kategorie, zakreślenia, pozycja czytania oraz eksport i import metadanych | Adnotacje i preferencje w przeglądarce, eksport i import |
| Interfejs | PL/EN, cztery motywy, rozmiar tekstu, skala interfejsu i regulowana szerokość panelu | Te same ustawienia wyglądu |

Zobacz [instrukcję instalacji i obsługi](docs/Instrukcja-PL.md). Zaakceptowaną bazę sprawdzono natywnie na Windows. [Wyniki Windows i regresji wydania](docs/RELEASE-VERIFICATION.md)

![Interfejs wtyczki z fikcyjnymi rozmowami](screenshots/plugin.png)

![Czytnik HTML z fikcyjnymi rozmowami](screenshots/offline-html.png)

To rzeczywiste zrzuty interfejsów z Chromium na danych fikcyjnych. Zrzut wtyczki przedstawia jej lokalny czytnik uruchomiony w teście.

## Dane, kompatybilność i licencja

[Prywatność](docs/PRIVACY.md) · [Wymagania i ograniczenia](docs/REQUIREMENTS.md) · [Przenoszenie kopii z Beta 9](docs/LEGACY-ARCHIVE.md). Menedżer Pythona jest dostępny w dotychczasowym [wydaniu Beta 9](https://github.com/DamianPPD/Knowledge-Capsule/releases/tag/v2.0.0-beta.9).

**Copyright (C) 2026 DamianPPD.** Licencja [GPL-3.0-or-later](LICENSE). [Autorstwo](CREDITS.md) · [Zasady marki](BRANDING.md) · [Komponenty zewnętrzne](docs/THIRD-PARTY-NOTICES.md)
