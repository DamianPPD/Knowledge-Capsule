<p align="center">
  <img src="assets/knowledge-capsule-logo.png" width="128" alt="Knowledge Capsule logo">
</p>

# Knowledge Capsule

**An offline conversation archive for LM Studio · 2.0 Beta 9**

[![License: GPL-3.0-or-later](assets/license-gpl-3-or-later.svg)](LICENSE)

[Download Beta 9 ZIP](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0-beta.9/Knowledge-Capsule-2.0-beta9-public.zip) · [Try the live demo](https://damianppd.github.io/Knowledge-Capsule/demo/Demo.html) · [Polski](README_PL.md) · [User guide](docs/User-Guide-EN.md) · [Changelog](CHANGELOG.md)

Knowledge Capsule is a portable, standalone HTML reader for saved LM Studio conversations. Browse, search, organize and export conversations without running a language model or sending your archive to a service. The optional Windows archive manager creates dated snapshots and builds a separate private reader.

![Reader displaying fictional demonstration conversations](screenshots/02-demo-en.png)

[Welcome screen](screenshots/01-welcome-en.png) · [Search results](screenshots/03-search-en.png) · [Light theme in Polish](screenshots/04-light-pl.png) · [Built-in help](screenshots/05-help-pl.png)

## Quick start

1. Extract the entire release ZIP into a folder of your choice.
2. Open [Knowledge-Capsule.html](Knowledge-Capsule.html) in a recent desktop browser (Edge or Chrome recommended for the first test). Open the extracted file directly from your computer.
3. Choose **LM Studio chats**, then select your conversations folder. On Windows, try `%USERPROFILE%\.lmstudio\conversations` in File Explorer. If LM Studio uses another location, select that location instead.
4. Explore ten fictional conversations in [the demo](demo/README.md), or import individual `.conversation.json` files.

No Python, LM Studio process or internet connection is required to read existing JSON conversations. The HTML does not automatically access folders: you explicitly select the files. Manual imports are in memory until the page closes or refreshes.

## Optional automated snapshots (Windows)

Install Python 3.10 or newer if it is not already available. No third-party Python packages are needed. Double-click `Archive-Manager.cmd`. Choose the source and private data folder using options 3 and 4; the default paths are displayed. Close LM Studio, then select option 1. Select option 2 to open the generated archive. Use option 5 to rebuild it from backups after an update.

The manager writes outside the program directory by design:

```text
Knowledge-Capsule-Data/       # PRIVATE — do not publish
├── backups/
│   └── YYYY-MM-DD_HH-MM-SS/
│       ├── conversations/
│       └── STATUS.txt
├── Knowledge-Capsule-Archive.html
└── archive-report.txt
```

Each snapshot is a copy of the selected source's ordinary files, not just the conversations created that day. Symlinks and Windows reparse points are skipped. The generated viewer embeds conversation JSON, deduplicating identical documents but retaining changed versions. Raw backup files remain separate. The public HTML template is never overwritten.

## Features

- Polish and English interface; four themes; adjustable interface scale, text size and sidebar width.
- Dated snapshot selector; import folders and individual files; search with hit counts and navigation.
- Favorites, hidden chats, custom titles, notes, three highlight colors and saved reading position.
- TXT and Markdown export; print or save current conversation as PDF via the browser.
- Local annotation backup and restore; original JSON display for inspection.

## Privacy and limitations

The release includes only empty archive data and fictional examples. The generated private HTML contains **the full raw JSON**, not only the text visible on screen. Never publish your generated archive, source conversations, annotations, configuration or reports. Do not copy these into a repository. The manager rejects a destination inside its program directory or a detected Git working tree. This is a precaution, not a guarantee against manually sharing private files.

The reader does not automatically make network requests; external hyperlinks can access the network if clicked. It does not generate AI answers or verify them. Attachments are not reproduced by the reader. LM Studio JSON formats can change; unsupported structures may appear as original JSON. Browser storage for local files varies; export annotations before moving files, changing browsers or clearing browser data. Very large archives can be slow because the HTML contains all selected snapshots. Use manual import for smaller subsets. The manager currently targets Windows; the HTML itself can be opened in compatible browsers on other systems, but those platforms have not been comprehensively tested.

## Beta status

The archive manager core and browser UI were tested with synthetic data. Windows CMD, the native folder picker and local browser storage on Windows still need verification. See the [test report](docs/TEST-REPORT.md).

## Credits and license

**Damian (DamianPPD)** led the concept, product direction and user testing. **ChatGPT** contributed technical support, interface design, implementation and feature development. Knowledge Capsule is an independent community project.

The source code and documentation are available under the [GNU General Public License, version 3 or later](LICENSE). Copyright (C) 2026 DamianPPD, to the extent of the rights held.

The DAMIAN logo and the Knowledge Capsule visual identity are subject to separate [brand rules](BRANDING.md). The GPL grant does not include trademark rights. See the [third-party component review](docs/THIRD-PARTY-NOTICES.md).
