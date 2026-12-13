# Instalacja i obsługa na Windows

[English](User-Guide-EN.md) · [Wymagania](REQUIREMENTS.md) · [Prywatność](PRIVACY.md)

## Czytnik HTML 2.0.0

1. Zapisz `Knowledge-Capsule-2.0.0.html` i otwórz go lokalnie w aktualnym Edge lub Chrome.
2. W panelu **Wczytaj rozmowy** wskaż pliki, folder albo przeciągnij JSON. W **Dane i archiwum** możesz osobno wczytać katalog `backups`.
3. Wybierz rozmowę. Wyszukuj tekst, przypinaj ulubione, ukrywaj rozmowy i dodawaj notatki. W **Zapis rozmów** znajdziesz TXT i Markdown, a na górze druk/PDF.
4. Ikona przy **Oryginalny JSON** pobiera pełne bajty otwartego pliku, jeśli został wskazany czytnikowi. W czytniku DEMO wczytaj dodatkowo odpowiadający plik z katalogu `demo/conversations`, aby przetestować pobieranie.

## Wtyczka LM Studio 1.0.0

1. Rozpakuj paczkę wtyczki. W katalogu z `manifest.json` uruchom `lms dev --install`. Jeśli chcesz pracować w DEV, użyj `lms dev`. Do lokalnego preflight zainstaluj oddzielny Node.js 24 LTS i uruchom `node preflight.cjs`.
2. W LM Studio włącz **Knowledge Capsule** w zakładce **Program** i poproś „Otwórz Kapsułę Wiedzy”. Podczas pierwszego uruchomienia przyznaj zgodę i wskaż katalog rozmów LM Studio oraz osobny katalog danych Kapsuły. Domyślna lokalizacja źródła pod Windows to `%USERPROFILE%\.lmstudio\conversations`, jeśli program nie został skonfigurowany inaczej.
3. Wybierz aktualne rozmowy, całe archiwum lub konkretną datę. **Utwórz kopię** wykonuje ręczny zapis. Przy identycznym zestawie liczba kopii nie rośnie. Pod tytułem rozmowy otwórz historię, aby wybrać wcześniejszą wersję i pobrać jej oryginalny JSON. Przyciski w licznikach otwierają skonfigurowane katalogi.
4. Aby pobrać samodzielny czytnik 2.0.0, użyj przycisku w panelu **Dane i archiwum**. Pobierany HTML jest identyczny z osobnym plikiem wydania.

## Zachowanie danych

Przy przejściu z poprzedniej wersji wtyczki zachowaj te same ścieżki i identyfikator wtyczki. Wtyczka rozpoznaje istniejące kopie, indeks i lokalne metadane. W HTML otwartym nową nazwą lub w innej przeglądarce wyeksportuj wcześniej metadane z dawnego czytnika. Najpierw wczytaj te same rozmowy w nowym pliku, potem zaimportuj notatki i ustawienia.

[Archiwa Beta 9](LEGACY-ARCHIVE.md) · [Weryfikacja](RELEASE-VERIFICATION.md)
