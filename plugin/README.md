<p align="center"><img src="logo.png" width="112" alt="Knowledge Capsule"></p>

# Knowledge Capsule · LM Studio Plugin 1.1.0

[GitHub](https://github.com/DamianPPD/Knowledge-Capsule) · [LM Studio Hub](https://lmstudio.ai/damianppd/knowledge-capsule) · [Hugging Face](https://huggingface.co/spaces/damianppd/knowledge-capsule) · [Demo](https://damianppd.github.io/Knowledge-Capsule/demo/Demo.html)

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

---

**Knowledge Capsule** helps you search LM Studio conversations, compare saved versions and keep notes. Download the original JSON, export TXT or Markdown, or print to PDF.

## Why does the tab go offline?

Previously, losing the plugin connection could interrupt your reading. Each tab now receives the conversations when it opens. **Session ended · Offline** means you can keep reading, searching, annotating and exporting. The timestamp tells you when the data was loaded. The original chats stay in LM Studio.

**To see new chats**, select **Copy command**, paste it into LM Studio and send it. Each tool call opens a fresh tab. An older tab keeps its original view. **F5 closes the preview** and may show a connection error.

## Windows plugin 1.1.0

1. Download the plugin archive from GitHub. Extract it, open a terminal beside `manifest.json` and run `lms dev --install`. If using LM Studio Hub, check the version in the listing.
2. Enable **Knowledge Capsule** in chat integrations, disable any test builds and select a tool-capable model. Ask **Open Knowledge Capsule**. On first use, check the chat folder and a separate data folder, then approve access.
3. If the model says the reader is already open, check whether it actually called the tool. In a new chat, send **Call `open_knowledge_capsule` now without arguments. I need a new tab with current data.**
4. To back up chats or open a folder in Explorer, choose **Backups & files…** and send the copied command in LM Studio. Select **Create backup** in the management tab, wait for the result and choose **Finish managing**. Management runs for up to 10 minutes. Opening the reader alone creates no backup.
5. Use `configure_knowledge_capsule` to change folders or consent. Close previous tabs to remove their open previews.

**Notes** belong to your browser profile and archive location. Export them separately as JSON before moving to another computer, profile or path. If another tab saved a change, download your draft as TXT before loading the newer version.

`manage_knowledge_capsule` · Kopie i pliki / Backups and files

Windows · LM Studio (node:sqlite) · Edge / Chrome · PL / EN · HTML 2.1.0

[Instrukcja](https://github.com/DamianPPD/Knowledge-Capsule/blob/main/docs/Instrukcja-PL.md) · [Guide](https://github.com/DamianPPD/Knowledge-Capsule/blob/main/docs/User-Guide-EN.md) · [Privacy](https://github.com/DamianPPD/Knowledge-Capsule/blob/main/docs/PRIVACY.md)

Copyright (C) 2026 DamianPPD · GPL-3.0-or-later · [Branding](https://github.com/DamianPPD/Knowledge-Capsule/blob/main/BRANDING.md)
