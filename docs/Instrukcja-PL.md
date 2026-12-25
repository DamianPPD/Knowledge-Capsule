# Instalacja i obsługa na Windows

[English](User-Guide-EN.md) · [Wymagania](REQUIREMENTS.md) · [Prywatność](PRIVACY.md)

## Czytnik HTML 2.1.0

1. Pobierz [Knowledge-Capsule-2.1.0.html](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/Knowledge-Capsule-2.1.0.html) i otwórz go z dysku w aktualnym Edge lub Chrome. Po pobraniu czytnik działa bez LM Studio i internetu.
2. W panelu **Wczytaj rozmowy** wskaż pliki, folder albo przeciągnij JSON. W **Dane i archiwum** możesz osobno wczytać katalog `backups`.
3. Wybierz rozmowę. Wyszukuj tekst, przypinaj ulubione, ukrywaj rozmowy i dodawaj notatki. W **Zapis rozmów** znajdziesz TXT i Markdown, a na górze druk/PDF.
4. Ikona przy **Oryginalny JSON** pobiera pełne bajty otwartego pliku, jeśli został wskazany czytnikowi. W czytniku DEMO wczytaj dodatkowo odpowiadający plik z katalogu `demo/conversations`, aby przetestować pobieranie.

[Demo](https://damianppd.github.io/Knowledge-Capsule/demo/Demo.html)

**Kapsuła Wiedzy** pozwala przeszukiwać rozmowy z LM Studio, zestawiać wersje z kopii i wracać do własnych notatek. Możesz pobrać oryginalny JSON, zapisać TXT lub Markdown i wydrukować rozmowę do PDF.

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

## Aktualizacja i odzyskiwanie danych

Przed aktualizacją wyeksportuj notatki i zachowaj dotychczasowy folder danych. Użyj tego samego katalogu po aktualizacji. Przy pierwszym otwarciu w profilu wtyczka próbuje odczytać istniejące notatki z pliku `kc-reader-metadata-v1.json`. Późniejsze zmiany zapisuje w przeglądarce. Poprzedni plik nie jest synchronizowany. W razie potrzeby użyj importu metadanych i sprawdź konflikty. Dane testowe mają odrębny zapis.

W zwykłej karcie wybierz rozmowę i dostępną wersję z historii. Po zmianie zakresu ponów wyszukiwanie. Jeśli zobaczysz **Niepełny odczyt**, sprawdź pliki źródłowe i otwórz potrzebny JSON osobno w czytniku HTML. Gdy zapis jest niedostępny, zachowaj tekst jako TXT. Przy zajętym porcie zakończ zarządzanie i ponów otwarcie.

Powrót do [wydania 2.0.0](https://github.com/DamianPPD/Knowledge-Capsule/releases/tag/v2.0.0) wymaga zachowania osobnej kopii danych. Starsza wersja nie odczytuje automatycznie nowszych wpisów z przeglądarki.

[GitHub Issues](https://github.com/DamianPPD/Knowledge-Capsule/issues) · [Weryfikacja / Verification](RELEASE-VERIFICATION.md)
