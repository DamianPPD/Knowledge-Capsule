<p align="center"><img src="assets/release-banner-en.png" alt="Knowledge Capsule — local AI conversation library" width="100%"></p>

<p align="center">
  <img src="assets/release-badge-1.svg" alt="Release: 2.1.0">
  <img src="assets/release-badge-2.svg" alt="Plugin: 1.1.0">
  <img src="assets/release-badge-3.svg" alt="GPL: 3.0-or-later">
  <img src="assets/release-badge-4.svg" alt="Reader: Offline">
  <img src="assets/release-badge-5.svg" alt="UI: PL / EN">
</p>

# Knowledge Capsule 2.1.0

[Polski](README_PL.md) · [User guide](docs/User-Guide-EN.md) · [What changed](docs/RELEASE-NOTES-v2.1.0.md) · [Demo](https://damianppd.github.io/Knowledge-Capsule/demo/Demo.html) · [LM Studio Hub](https://lmstudio.ai/damianppd/knowledge-capsule) · [Hugging Face](https://huggingface.co/spaces/damianppd/knowledge-capsule) · [Issues](https://github.com/DamianPPD/Knowledge-Capsule/issues)

**Knowledge Capsule** helps you search LM Studio conversations, compare saved versions and keep notes. Download the original JSON, export TXT or Markdown, or print to PDF.

| Download | Contents |
|---|---|
| [Knowledge-Capsule-2.1.0.html](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/Knowledge-Capsule-2.1.0.html) | Single HTML file to open from disk |
| [Knowledge-Capsule-2.1.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/Knowledge-Capsule-2.1.0.zip) | Reader, demo and guides |
| [Knowledge-Capsule-Plugin-1.1.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/Knowledge-Capsule-Plugin-1.1.0.zip) | Windows plugin with sources and tests |
| [Knowledge-Capsule-Hub-1.1.0.zip](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/Knowledge-Capsule-Hub-1.1.0.zip) | Plugin bundle for LM Studio Hub |
| [SHA256SUMS.txt](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/SHA256SUMS.txt) | Checksums |

> Plugin 1.1.0 passed Linux and Chromium checks. Full Windows integration with LM Studio still needs verification. [PL / EN](docs/RELEASE-VERIFICATION.md)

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
