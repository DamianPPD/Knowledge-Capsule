# Installation and use on Windows

[Polski](Instrukcja-PL.md) · [Requirements](REQUIREMENTS.md) · [Privacy](PRIVACY.md)

## Offline HTML Reader 2.1.0

1. Download [Knowledge-Capsule-2.1.0.html](https://github.com/DamianPPD/Knowledge-Capsule/raw/main/downloads/2.1.0/Knowledge-Capsule-2.1.0.html) and open it from disk in current Edge or Chrome. Once downloaded, the reader works without LM Studio or an internet connection.
2. Choose JSON files, pick a folder or drop files under **Load conversations**. To load dated backups, select a `backups` directory under **Data and archive**.
3. Open a conversation and use search, favorites, hidden chats and notes. In **Save conversations**, export TXT or Markdown. The top toolbar offers Print / PDF.
4. The download button next to **Original JSON** saves the exact original file when it is available. In the DEMO, import a fixture file from `demo/conversations` to try downloading original bytes.

[Demo](https://damianppd.github.io/Knowledge-Capsule/demo/Demo.html)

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

## Upgrading and recovering data

Before upgrading, export your notes and keep the existing data folder. Reuse that location. On first use in a browser profile, the plugin tries to read existing annotations from `kc-reader-metadata-v1.json`. Further edits go to the browser. The previous file is not synchronized. Import your metadata if needed and review conflicts. Test data uses separate storage.

Select a chat and a version from its history. Search again after changing scope. If you see **Partial load**, check the source files and open the required JSON separately in the HTML reader. If saving is unavailable, download your text as TXT. If the local port is busy, finish managing before opening another tab.

Keep a separate copy of your data for rollback to [release 2.0.0](https://github.com/DamianPPD/Knowledge-Capsule/releases/tag/v2.0.0). The previous plugin cannot automatically read newer browser entries.

[GitHub Issues](https://github.com/DamianPPD/Knowledge-Capsule/issues) · [Weryfikacja / Verification](RELEASE-VERIFICATION.md)
