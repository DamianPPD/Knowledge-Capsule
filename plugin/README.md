<p align="center"><img src="logo.png" width="128" alt="Knowledge Capsule logo"></p>

# Knowledge Capsule · LM Studio Plugin 1.0.0

## Polski

Kapsuła Wiedzy to lokalna biblioteka rozmów LM Studio na Windows. Przeszukuj bieżące rozmowy i zachowane wersje, twórz ręczne kopie zapasowe, dodawaj notatki i zakreślenia. Zapisuj rozmowy do TXT i Markdown, drukuj je lub pobieraj oryginalne JSON. Samodzielny czytnik HTML 2.0.0 otwiera wybrane pliki i istniejące kopie. Oba czytniki obsługują PL/EN i cztery motywy.

### Pierwsze uruchomienie

1. Otwórz [publiczną kartę wtyczki](https://lmstudio.ai/damianppd/knowledge-capsule), wybierz **Run in LM Studio** i wykonaj kroki pokazane w aplikacji. [Instrukcja instalacji ze źródeł](../docs/Instrukcja-PL.md#instalacja-ze-źródeł-i-testy-deweloperskie) jest przeznaczona do pracy deweloperskiej.
2. Włącz wtyczkę w **Program** w LM Studio. Poproś „Otwórz Kapsułę Wiedzy”. Jeśli chcesz zmienić ścieżki lub zgodę, poproś o konfigurację Kapsuły.
3. W oknie ustawień wskaż folder rozmów i oddzielny katalog danych. Zatwierdź lokalny dostęp. Czytnik otworzy się w przeglądarce i zbuduje lokalny indeks. Użyj **Utwórz kopię**, gdy chcesz zachować aktualny zestaw.

Zaakceptowaną bazę przetestowano natywnie na Windows. Potrzebujesz LM Studio z obsługą wtyczek, jego runtime z `node:sqlite`, przeglądarki Edge lub Chrome, uprawnień do wybranych folderów i miejsca na kopie. Osobny Node.js 24 LTS służy do uruchamiania automatów z paczki GitHub.

Wtyczka czyta wskazane rozmowy, zapisuje lokalny indeks, notatki i kopie. Widok działa przez pętlę zwrotną i wymaga zgody. Operacja otwarcia zwraca modelowi status. Treść pozostaje lokalna. Wczytanie, eksport i pobieranie oryginału nie tworzą kopii. Kopię zatwierdza użytkownik.

## English

Knowledge Capsule is a local conversation library for LM Studio on Windows. Search current chats and saved versions, create manual backups, annotate conversations, export TXT and Markdown, print or download the original JSON. The separate Offline HTML Reader 2.0.0 opens the files and backups you select. Both interfaces offer Polish, English and four themes.

### First run

1. Open the [public plugin page](https://lmstudio.ai/damianppd/knowledge-capsule), select **Run in LM Studio**, and follow the steps in the app. See the [source installation instructions](../docs/User-Guide-EN.md#source-installation-and-developer-tests) for development.
2. Enable the plugin under **Program** and ask “Open Knowledge Capsule”. To change folders or consent, ask to configure Knowledge Capsule.
3. Choose the LM Studio conversations folder and a separate Capsule data folder, then approve local access. The browser opens the reader and it builds its index. Choose **Create backup** when you want to preserve the current set.

The accepted baseline was tested natively on Windows. Requirements are a plugin-capable LM Studio with its embedded runtime providing `node:sqlite`, current Edge or Chrome, permission to use the selected folders and storage for backups. The separate GitHub test tools use Node.js 24 LTS.

The plugin reads selected conversation folders and stores its index, annotations and snapshots locally. The browser service listens on loopback and checks consent. Opening the plugin returns a status to the model. Conversation contents stay on the device. Backups require an explicit user action.

## Updates / Aktualizacje

Używaj tego samego identyfikatora `damianppd/knowledge-capsule` przy kolejnych rewizjach Hub i zachowaj ustawione ścieżki danych. Numer rewizji nadaje Hub, a wersja pakietu jest w `package.json`. / Keep the same Hub identifier and configured data paths when updating. Hub assigns its revision independently of the package version.

[GitHub](https://github.com/DamianPPD/Knowledge-Capsule) · [Stable release](https://github.com/DamianPPD/Knowledge-Capsule/releases/tag/v2.0.0) · [Project website](https://huggingface.co/spaces/damianppd/knowledge-capsule) · [Launch demo](https://damianppd-knowledge-capsule.static.hf.space/index.html) · [LICENSE](LICENSE) · [Branding](BRANDING.md) · [Credits](CREDITS.md)

Copyright (C) 2026 DamianPPD · GPL-3.0-or-later
