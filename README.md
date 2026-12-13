<p align="center"><img src="assets/knowledge-capsule-logo.png" width="128" alt="Knowledge Capsule logo"></p>

# Knowledge Capsule 2.0.0

A local library for LM Studio conversations. Use the **Offline HTML Reader 2.0.0** to open files and backups you select, or install the **LM Studio Plugin 1.0.0** on Windows to browse current chats and manage dated backups in one place.

[Polski](README_PL.md) · [Try the fictional demo](https://damianppd.github.io/Knowledge-Capsule/demo/Demo.html) · [What's new](CHANGELOG.md) · [Project license](LICENSE)

## Downloads

| File | Use |
| --- | --- |
| [Knowledge-Capsule-2.0.0.html](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-2.0.0.html) | Single-file offline reader |
| [Knowledge-Capsule-2.0.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-2.0.0.zip) | Reader, demo and documentation |
| [Knowledge-Capsule-Plugin-1.0.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-Plugin-1.0.0.zip) | Plugin sources, Windows installation and test tools |
| [SHA256SUMS.txt](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/SHA256SUMS.txt) | SHA-256 for all three downloads |

[LM Studio Hub listing](https://lmstudio.ai/damianppd/knowledge-capsule) becomes available after separate Hub publication.

## Choose your reader

| Feature | LM Studio Plugin 1.0.0 | Offline HTML Reader 2.0.0 |
| --- | --- | --- |
| Data sources | Current chats, dated backups, handpicked files, folders and drag-and-drop | Selected JSON files, folders, dated backups and drag-and-drop |
| Archive | Manual backups and byte verification, skip identical sets, incremental SQLite index, conversation version history | Open existing backup folders, switch between available snapshots |
| Reading | Search and navigate hits, print or save to PDF, export TXT or Markdown, download the selected original JSON | Same reading and export tools. Original download requires the selected file or backup folder. |
| Organization | Favorites, hidden chats, custom titles, notes and categories, highlights, reading position, metadata export and import | Local browser annotations and settings, export and import |
| Display | Polish and English, four themes, text size, interface scale, resizable sidebar | The same display controls |

Use the [installation and user guide](docs/User-Guide-EN.md). The accepted code was tested natively on Windows. See the [release verification](docs/RELEASE-VERIFICATION.md) for the Windows result and the automated release regressions.

![Plugin reader interface with fictional data](screenshots/plugin.png)

![Standalone HTML reader with fictional data](screenshots/offline-html.png)

The screenshots show the actual interfaces rendered in Chromium with synthetic fixtures. The plugin screenshot uses the local reader without a running LM Studio host.

## Data, compatibility and license

Consult the [privacy notice](docs/PRIVACY.md), [system requirements and limits](docs/REQUIREMENTS.md), and [Beta 9 archive migration notes](docs/LEGACY-ARCHIVE.md). The original Python manager is available in the [Beta 9 release](https://github.com/DamianPPD/Knowledge-Capsule/releases/tag/v2.0.0-beta.9).

**Copyright (C) 2026 DamianPPD.** Licensed under [GPL-3.0-or-later](LICENSE). [Credits](CREDITS.md) · [Branding](BRANDING.md) · [Third-party notices](docs/THIRD-PARTY-NOTICES.md)
