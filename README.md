<p align="center"><img src="assets/release-banner-en.png" alt="Knowledge Capsule — local AI conversation library" width="100%"></p>

<p align="center">
  <img src="assets/release-badge-1.svg" alt="Release: 2.0.0">
  <img src="assets/release-badge-2.svg" alt="Plugin: 1.0.0">
  <img src="assets/release-badge-3.svg" alt="GPL: 3.0-or-later">
  <img src="assets/release-badge-4.svg" alt="Reader: Offline">
  <img src="assets/release-badge-5.svg" alt="UI: PL / EN">
</p>

# Knowledge Capsule 2.0.0

A free, open-source local library for LM Studio conversations. The stable release includes two ways to use it. Use the **Offline HTML Reader 2.0.0** to open files and backups you select, or install the **LM Studio Plugin 1.0.0** on Windows to browse current chats and manage dated backups in one place.

[Download stable release](https://github.com/DamianPPD/Knowledge-Capsule/releases/tag/v2.0.0) · [Install in LM Studio](https://lmstudio.ai/damianppd/knowledge-capsule) · [Project website](https://huggingface.co/spaces/damianppd/knowledge-capsule) · [Launch demo](https://damianppd-knowledge-capsule.static.hf.space/index.html) · [Documentation](docs/User-Guide-EN.md) · [Report an issue](https://github.com/DamianPPD/Knowledge-Capsule/issues)

[Polski](README_PL.md) · [Changelog](CHANGELOG.md) · [License](LICENSE)

## Downloads

| File | Use |
| --- | --- |
| [Knowledge-Capsule-2.0.0.html](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-2.0.0.html) | Single-file offline reader |
| [Knowledge-Capsule-2.0.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-2.0.0.zip) | Reader, demo and documentation |
| [Knowledge-Capsule-Plugin-1.0.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-Plugin-1.0.0.zip) | Plugin sources, Windows installation and test tools |
| [SHA256SUMS.txt](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/SHA256SUMS.txt) | SHA-256 for all three downloads |

Plugin 1.0.0 for Windows is listed publicly on [LM Studio Hub](https://lmstudio.ai/damianppd/knowledge-capsule). The ZIP includes the source and developer tools.

## Get started

**Offline reader:** download the standalone HTML, open it in a current Edge or Chrome browser, and choose your conversation files or backup folder. No LM Studio or server is needed to read the selected files.

**LM Studio plugin:** open the [public plugin page](https://lmstudio.ai/damianppd/knowledge-capsule), select **Run in LM Studio**, then follow the app prompts. When opening Knowledge Capsule for the first time, grant access to the folders you choose. See the [installation and user guide](docs/User-Guide-EN.md) for the setup steps. Backups are created only when you request them.

## Choose your reader

| Feature | LM Studio Plugin 1.0.0 | Offline HTML Reader 2.0.0 |
| --- | --- | --- |
| Data sources | Current chats, dated backups, handpicked files, folders and drag-and-drop | Selected JSON files, folders, dated backups and drag-and-drop |
| Archive | Manual backups and byte verification, skip identical sets, incremental SQLite index, conversation version history | Open existing backup folders, switch between available snapshots |
| Reading | Search and navigate hits, print or save to PDF, export TXT or Markdown, download the selected original JSON | Same reading and export tools. Original download requires the selected file or backup folder. |
| Organization | Favorites, hidden chats, custom titles, notes and categories, highlights, reading position, metadata export and import | Local browser annotations and settings, export and import |
| Display | Polish and English, four themes, text size, interface scale, resizable sidebar | The same display controls |

Use the [installation and user guide](docs/User-Guide-EN.md). The accepted code was tested natively on Windows. See the [release verification](docs/RELEASE-VERIFICATION.md) for the Windows result and the automated release regressions.

## Interface gallery

### LM Studio plugin

![Plugin reader interface with fictional data](screenshots/plugin.png)

### Standalone HTML reader

![Standalone HTML reader with fictional data](screenshots/offline-html.png)

### Light theme

| LM Studio plugin | Offline HTML reader |
| --- | --- |
| [![Plugin in light theme](screenshots/plugin-jasny.png)](screenshots/plugin-jasny.png) | [![Reader in light theme](screenshots/offline-jasny.png)](screenshots/offline-jasny.png) |

The screenshots show the actual interfaces rendered in Chromium with synthetic fixtures. The plugin screenshot uses the local reader without a running LM Studio host.

## Data, compatibility and license

The offline reader processes the files you select in your browser. The plugin stores its index and backups in the local Capsule data folder. Consult the [privacy notice](docs/PRIVACY.md), [system requirements and limits](docs/REQUIREMENTS.md), and [Beta 9 archive migration notes](docs/LEGACY-ARCHIVE.md). The original Python manager is available in the [Beta 9 release](https://github.com/DamianPPD/Knowledge-Capsule/releases/tag/v2.0.0-beta.9).

**Copyright (C) 2026 DamianPPD.** Licensed under [GPL-3.0-or-later](LICENSE). [Credits](CREDITS.md) · [Branding](BRANDING.md) · [Third-party notices](docs/THIRD-PARTY-NOTICES.md)
