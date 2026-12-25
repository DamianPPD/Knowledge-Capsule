# Weryfikacja paczki wtyczki 1.1.0

Po rozpakowaniu sprawdź SHA-256 ZIP względem oficjalnego `SHA256SUMS.txt`. W CMD w katalogu z `manifest.json` uruchom:

```cmd
node preflight.cjs
TEST-WINDOWS.cmd
```

Automat z Node.js 24 LTS uruchamia 10 zestawów na fikcyjnych danych. Pierwsza instalacja zależności może wymagać Internetu. Przy uzupełnionym cache użyj `TEST-WINDOWS.cmd --offline`. Wyniki pozostają w `WYNIKI`, pełny log w `LOGI`.

Celowana kontrola archiwum, gdy jest potrzebna:

```cmd
DIAGNOSTYKA-WINDOWS.cmd --history-start "D:\Kapsula\backups"
DIAGNOSTYKA-WINDOWS.cmd --history-check "D:\Kapsula\backups" "WYNIKI\NAZWA-ARCHIWUM.manifest.json"
```

W poleceniu podstaw własną ścieżkę i manifest wypisany przez automat. Sprawdzane są wcześniejsze pliki, braki, zmienione skróty i nowe wpisy. Raport ZIP można przekazać do analizy. Manifest z podpisami plików i folder danych zostaw lokalnie.

Wersja 1.1.0 wymaga jeszcze próby z LM Studio na Windows. Po instalacji otwórz dwie karty, wyszukaj rozmowę i sprawdź zapis notatki w obu. Na fikcyjnych danych sprawdź też ręczne tworzenie kopii i zakończenie zarządzania. Instalacja jest opisana w [README.md](README.md).
