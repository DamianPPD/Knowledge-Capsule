# Installation and use on Windows

[Polski](Instrukcja-PL.md) · [Requirements](REQUIREMENTS.md) · [Privacy](PRIVACY.md)

## Offline HTML Reader 2.0.0

1. Save `Knowledge-Capsule-2.0.0.html` and open it from disk in current Edge or Chrome.
2. Choose JSON files, pick a folder or drop files under **Load conversations**. To load dated backups, select a `backups` directory under **Data and archive**.
3. Open a conversation and use search, favorites, hidden chats and notes. In **Save conversations**, export TXT or Markdown. The top toolbar offers Print / PDF.
4. The download button next to **Original JSON** saves the exact original file when it is available. In the DEMO, import a fixture file from `demo/conversations` to try downloading original bytes.

## LM Studio Plugin 1.0.0

1. Extract the plugin ZIP. From the folder containing `manifest.json`, use `lms dev --install` to install locally, or `lms dev` for development mode. The separate preflight uses Node.js 24 LTS and the command `node preflight.cjs`.
2. Enable **Knowledge Capsule** under **Program** in LM Studio and ask “Open Knowledge Capsule”. Approve local access and choose the LM Studio conversations folder and a separate Capsule data folder. For a standard Windows installation, look in `%USERPROFILE%\.lmstudio\conversations` unless you selected another location.
3. Select current conversations, all snapshots or one dated snapshot. Use **Create backup** for a manual backup. An identical set leaves the count unchanged. Open the history below a chat title to select a previous version and download its original JSON. The counter buttons open the configured folders.
4. **Data and archive** offers the same standalone HTML file as the 2.0.0 release.

## Keeping data on upgrade

Keep the same plugin ID and configured data paths when upgrading a plugin installation. Existing snapshots, index and local metadata remain usable. When switching to the standalone file under a new name or a different browser, export metadata from the old reader. Load the same conversations in the new reader before importing notes and settings.

[Beta 9 archives](LEGACY-ARCHIVE.md) · [Verification](RELEASE-VERIFICATION.md)
