# Instrukcja obsługi — Kapsuła Wiedzy 2.0 beta 9

## 1. Co otwierać?

| Plik | Sposób użycia |
|---|---|
| `Knowledge-Capsule.html` | Czysty, samodzielny czytnik w przeglądarce |
| `Archive-Manager.cmd` | Dwujęzyczne menu kopii na Windows |
| `archive_manager.py` | Kod menedżera uruchamiany przez CMD, wymaga Python 3.10+ |
| `demo/Demo.html` | Osobny czytnik z fikcyjnymi danymi |
| `demo/conversations/*.conversation.json` | Przykładowe pliki do ręcznego importu |
| `demo/Demo-notes.json` | Fikcyjne notatki i ulubione do importu tylko w DEMO |
| `Knowledge-Capsule-Archive.html` | Prywatny czytnik generowany poza folderem programu |

## 2. Ręczne wczytanie rozmów

Otwórz czysty HTML, wybierz język. Na ekranie powitalnym wybierz rozmowy LM Studio. Wklej w pasek adresu okna wyboru folderu `%USERPROFILE%\.lmstudio\conversations`, jeśli to Twoja lokalizacja. Zatwierdź wybór i ewentualny komunikat przeglądarki o dostępie do plików. Przy niestandardowej konfiguracji wybierz rzeczywisty katalog. Możesz też użyć przycisku Otwórz pliki JSON lub przeciągnąć pliki do strefy importu. Wybór folderu archiwum służy do odczytu datowanych kopii: `backups/RRRR-MM-DD_GG-MM-SS/conversations/`. Wybór daty zmienia cały zestaw rozmów. Ręczne importy znikają po odświeżeniu; oryginalne pliki nie są zmieniane.

## 3. Konfiguracja i wykonanie kopii

Rozpakuj program do zwykłego folderu. Python 3.10 lub nowszy musi działać jako `py -3` albo `python` w Windows. Opcja okna wyboru folderów wymaga dostępnego Tkinter; jeżeli go nie ma, wpisz pełną ścieżkę ręcznie. Bez Python używaj czytnika HTML i własnych kopii.

| Opcja CMD | Działanie |
|---|---|
| 1 | Pełna kopia źródłowego folderu i wygenerowanie prywatnego HTML. Zamknij LM Studio i potwierdź. |
| 2 | Otwórz prywatny wygenerowany czytnik. |
| 3 | Wybierz folder rozmów LM Studio. Enter otwiera okno wyboru; można wpisać ścieżkę. |
| 4 | Wybierz osobny folder danych, np. na dysku zewnętrznym. |
| 5 | Odbuduj czytnik z zachowanych datowanych kopii, bez tworzenia nowej kopii źródła. |
| 6 | Przełącz język menu. |
| 7 | Otwórz czysty czytnik. |
| 0 | Zakończ. |

Konfiguracja zapisuje się poza programem: `%LOCALAPPDATA%\Knowledge-Capsule\settings.json` (na systemie bez LOCALAPPDATA: `~/.config/Knowledge-Capsule/settings.json`). Zmiana folderu nie przenosi poprzednich kopii. Własne archiwum trzymaj poza repozytorium Git. Kopie mają datę i godzinę; menedżer odrzuca kolizję nazw, zamiast nadpisywać. Jeśli źródło zmieni się w trakcie kopiowania, wykrycie zmiany powoduje przerwanie. Nie jest to jednak migawka systemu plików — zamknięcie LM Studio jest istotne. Wadliwe JSON-y zostają w kopii plikowej, ale są pomijane w czytniku i opisane w raporcie. W przypadku awarii generowania HTML zachowana kopia pozwala użyć opcji 5.

## 4. Przeglądanie i organizacja

- Lista rozmów po lewej: wybierz tytuł. Gwiazdka oznacza ulubione, ołówek zmienia tytuł, przekreślone oko ukrywa rozmowę. W zakładce Ukryte rozmowy przywrócisz ją ikoną oka. Ikona notatki otwiera edytor. Złota ramka wyróżnia ulubione; turkusowy akcent wskazuje aktywny wpis.
- Pole wyboru kopii: data oznacza moment pełnej kopii, nie datę powstania wszystkich czatów. „Wszystkie kopie” pozwalają zobaczyć historię, pomijając identyczne dokumenty. Ostatnia kopia w nagłówku to najnowsza dostępna migawka.
- Wyszukiwanie: wpisz frazę. Licznik pokazuje rozmowy i trafienia w aktualnym filtrze. Strzałki oraz Enter/Shift+Enter przechodzą pomiędzy trafieniami w bieżącym czacie; krzyżyk lub Esc czyści frazę. Zapisane zakreślenia są osobną funkcją.
- Zakreślenia: zaznacz fragment jednej wiadomości i wybierz kolor. Strzałki przechodzą między widocznymi zaznaczeniami. Kliknięcie zakreślenia usuwa je po potwierdzeniu; gumka usuwa wszystkie w rozmowie. Zmienione wersje tekstu mogą nie zawierać zakreślonego fragmentu.
- Notatki: rozwiń Notatki, wpisz własny tekst; jest zapisywany lokalnie. Ukrywanie nie usuwa oryginału. Opróżnij widok usuwa wczytany widok, nie pliki.

## 5. Wygląd i eksport

W prawym górnym rogu wybierz motyw jasny, grafitowy, granatowy lub AMOLED, rozmiar tekstu Aa, skalę 80–150%, PL/EN i pomoc. Przeciągnij krawędź lewego panelu; dwuklik przywraca domyślny rozmiar. Przeglądarka zapamiętuje preferencje, ostatni czat i pozycję czytania, o ile umożliwia zapis lokalny.

„Zapisz rozmowę” eksportuje bieżący czat, „Zapisz archiwum” wszystkie wczytane rozmowy (także ukryte). Wybierz TXT lub MD. Markdown zachowuje zapis formatowania (np. nagłówki, listy, tabele, kod). TXT i MD obejmują zapisane rozumowanie, jeśli istnieje. Nie zastępują kopii pełnego JSON ani osobnego eksportu adnotacji. „Drukuj / PDF” otwiera dialog drukowania aktualnego czatu. Dobierz rozmiar 6–14 px i wybierz zapis PDF w przeglądarce. 6 px jest bardzo małą czcionką; do czytania wybierz większą. Rozwinięte rozumowanie może być drukowane, zwinięte nie; notatki nie są drukowane.

## 6. Zabezpieczanie danych i aktualizacja

Przed zmianą komputera, przeglądarki, lokalizacji pliku HTML lub czyszczeniem danych przeglądarki rozwiń Kopia notatek i ustawień → Eksport notatek. Plik JSON zawiera ulubione, ukryte, tytuły, notatki i zakreślenia. Import zastępuje wpisy o zgodnym identyfikatorze. Nie zawiera pełnych czatów ani wszystkich ustawień wyglądu. Kopiuj folder `backups` na osobny nośnik i sprawdzaj raporty. Zaktualizuj czysty program i menedżer razem, pozostawiając prywatny folder danych; odbuduj prywatny HTML opcją 5. Jeśli zmieniłeś ścieżkę, zaimportuj adnotacje. Nie przenoś prywatnego HTML do katalogu publicznego.

## 7. Problemy

- Brak rozmów: sprawdź źródło i format `.conversation.json`, spróbuj ręcznego importu. W przypadku braku obsługi struktury sprawdź oryginalny JSON.
- Nie widać nowego czatu: ręcznie zaimportuj ponownie albo utwórz nową kopię i odśwież prywatny HTML.
- CMD nie startuje: sprawdź `py -3 --version` lub `python --version`; pliki CMD i PY muszą leżeć obok siebie.
- Błąd kopii: sprawdź wolne miejsce, uprawnienia, czy LM Studio jest zamknięte i czy foldery są osobne. Zajrzyj do komunikatu i `archive-report.txt`, jeśli powstał.
- Brak notatek: użyj tej samej przeglądarki i ścieżki lub zaimportuj eksport adnotacji.
- Nie działa link: lokalny serwer musi być uruchomiony, a zewnętrzny adres wymaga sieci. Czytnik nie odtwarza załączników.
- Duże archiwum: importuj jedną kopię lub mniejszy zestaw JSON-ów. Nie kasuj oryginałów tylko dlatego, że są widoczne w HTML.

## 8. Prywatność

Wersja publiczna ma puste archiwum. DEMO jest w całości fikcyjne. Prywatny wygenerowany HTML zawiera kompletne JSON-y (łącznie z potencjalnie poufnymi ustawieniami rozmowy). Raport może zawierać nazwy plików i informacje diagnostyczne. Nie publikuj żadnych własnych danych. Launcher, systemowe okno wyboru folderu i pamięć przeglądarki dla plików lokalnych wymagają testów na Windows. Kod i dokumentacja są dostępne na [licencji GNU GPL w wersji 3 lub nowszej](../LICENSE). Logo DAMIAN i identyfikację graficzną Knowledge Capsule obejmują [zasady marki](../BRANDING.md).
