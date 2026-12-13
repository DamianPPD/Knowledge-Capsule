# Installation and use on Windows

[Polski](Instrukcja-PL.md) · [Requirements](REQUIREMENTS.md) · [Privacy](PRIVACY.md)

## Offline HTML Reader 2.0.0

1. Download [Knowledge-Capsule-2.0.0.html](https://github.com/DamianPPD/Knowledge-Capsule/releases/download/v2.0.0/Knowledge-Capsule-2.0.0.html) and open it from disk in current Edge or Chrome. Once downloaded, the reader works without LM Studio or an internet connection.
2. Choose JSON files, pick a folder or drop files under **Load conversations**. To load dated backups, select a `backups` directory under **Data and archive**.
3. Open a conversation and use search, favorites, hidden chats and notes. In **Save conversations**, export TXT or Markdown. The top toolbar offers Print / PDF.
4. The download button next to **Original JSON** saves the exact original file when it is available. In the DEMO, import a fixture file from `demo/conversations` to try downloading original bytes.

## Demo without installation

[Launch the demo](https://damianppd-knowledge-capsule.static.hf.space/index.html) in your browser. Try search, themes, notes and export with fictional chats.

## LM Studio Plugin 1.0.0

1. On Windows, open the [plugin page on LM Studio Hub](https://lmstudio.ai/damianppd/knowledge-capsule) and select **Run in LM Studio**. Allow the browser to open LM Studio and follow the steps shown in the app.
2. Enable **Knowledge Capsule** under **Program** in LM Studio and ask “Open Knowledge Capsule”. Approve local access and choose the LM Studio conversations folder and a separate Capsule data folder. For a standard Windows installation, look in `%USERPROFILE%\.lmstudio\conversations` unless you selected another location.
3. Select current conversations, all snapshots or one dated snapshot. Use **Create backup** for a manual backup. An identical set leaves the count unchanged. Open the history below a chat title to select a previous version and download its original JSON. The counter buttons open the configured folders.
4. **Data and archive** offers the same standalone HTML file as the 2.0.0 release.

### Source installation and developer tests

Extract the plugin ZIP and run `lms dev --install` from the directory containing `manifest.json`. Use `lms dev` for development mode. The separate local preflight uses Node.js 24 LTS and `node preflight.cjs`.

## Keeping data on upgrade

Keep the same plugin ID and configured data paths when upgrading a plugin installation. Existing snapshots, index and local metadata remain usable. When switching to the standalone file under a new name or a different browser, export metadata from the old reader. Load the same conversations in the new reader before importing notes and settings.

## Reporting an issue

Open [GitHub Issues](https://github.com/DamianPPD/Knowledge-Capsule/issues). Include your reader or plugin version, LM Studio or browser version, and the steps to reproduce the issue. Use a fictional example in place of private chats or backups.

[Beta 9 archives](LEGACY-ARCHIVE.md) · [Verification](RELEASE-VERIFICATION.md)
