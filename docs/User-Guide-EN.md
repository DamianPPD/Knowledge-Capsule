# User guide — Knowledge Capsule 2.0 beta 9

## 1. Files and requirements

`Knowledge-Capsule.html` is the clean standalone browser reader. `Archive-Manager.cmd` launches `archive_manager.py` on Windows with Python 3.10+ (standard library only). `demo/Demo.html` contains ten fictional conversations; the corresponding JSON files and optional `Demo-notes.json` are in `demo/`. The private generated `Knowledge-Capsule-Archive.html` is created in the data folder, not the program folder.

## 2. Manual viewing

Extract the package, open the clean HTML in a recent desktop browser and choose EN or PL. Select LM Studio chats and pick the original conversations directory. On Windows, `%USERPROFILE%\.lmstudio\conversations` is the default candidate; use your actual configured location if different. Approve the browser's folder selection prompt. Alternatively select individual `.conversation.json` files or drag them into the import area. The Archive backups option accepts dated directories in the structure `backups/YYYY-MM-DD_HH-MM-SS/conversations/`. Choose a date using the snapshot selector. Manual imports are in memory and disappear when the page is refreshed or closed. The reader never writes back to the source files.

## 3. Create and manage snapshots (Windows)

Install Python 3.10 or later if needed. No pip dependencies. The folder picker uses Tkinter if available; otherwise type a full path. Keep the CMD and PY file together. Launch Archive-Manager.cmd:

| Menu | Action |
|---|---|
| 1 | Close LM Studio, confirm and create a full snapshot; generate the private reader. |
| 2 | Open the generated private archive. |
| 3 | Choose the source conversations folder. Enter opens the folder dialog; a typed path also works. |
| 4 | Choose a separate private data folder. |
| 5 | Rebuild the private reader from existing dated backups, without a new source copy. |
| 6 | Toggle PL/EN menu. |
| 7 | Open clean reader. |
| 0 | Exit. |

The suggested source and data directories are displayed in the menu. Configuration is stored in `%LOCALAPPDATA%\Knowledge-Capsule\settings.json` (fallback: `~/.config/Knowledge-Capsule/settings.json`). Changing folders does not move earlier backups. Data must be outside the application and detected Git repositories. Snapshots contain ordinary files in the chosen source tree; symlinks/reparse points are skipped. Timestamp collisions are rejected. Close LM Studio to avoid copying files being modified; change checks are not a transactional filesystem snapshot. Invalid JSON remains in the raw backup and is reported as skipped in the viewer. If HTML generation fails after the backup, use menu option 5 after correcting the problem.

## 4. Read and organize chats

Choose a chat in the sidebar. Star it for Favorites, use the pencil to rename, and the crossed eye to hide it. Hidden chats can be restored via the Hidden chats filter. The note icon opens your private note. The gold border indicates a favorite; the active item is accented. Hiding or clearing the view does not delete files.

A snapshot date means the time of a full backup, not the date when every included chat was written. All snapshots retains differing conversation versions while identical documents are skipped. The header shows the latest available snapshot date. Search filters chats by text and displays chat and match counts; the arrows and Enter/Shift+Enter navigate matches within the current chat, X or Esc clears the search. Search hits are not saved highlights.

To highlight a passage, select text within one message and click one of the three colors. Use the independent highlight arrows to move between visible highlights; clicking a highlight can remove it, while the eraser removes all after confirmation. A changed conversation version may no longer contain the highlighted text. Notes save locally as you edit them.

## 5. Appearance and export

The upper right controls select light, graphite, navy or AMOLED themes, reading size, interface scale (80–150%), language and Help. Drag the sidebar divider to resize; double-click to reset. Preferences, last chat and scroll position are stored by the browser where supported.

Save chat exports the active chat; Save archive exports all loaded chats, including hidden ones. Choose TXT or Markdown (MD). Markdown preserves the original textual formatting notation for headings, lists, tables and code. Recorded reasoning is included when available. Export annotations separately; text exports are not full source backups. Print/PDF opens the browser print dialog for the active chat. Select 6–14 px; 6 px is very small, choose a readable size as needed. Expand recorded reasoning before printing if you want it included. Notes are not printed.

## 6. Back up, migrate and update

Use Notes and settings backup → Export notes before moving HTML, switching browser/computer or clearing browser data. The JSON contains favorites, hidden status, custom titles, notes and highlights, not the complete conversations or every display setting. Import replaces matching annotation entries. Copy the `backups` folder to a separate drive periodically and check reports. When updating, replace the clean program and manager together, retain the separate private data folder, and rebuild the private reader (option 5). Reimport annotations if the reader's location has changed. Do not put generated private HTML in the public directory.

## 7. Troubleshooting

If no chats appear, confirm the actual source folder and filename extension, then try direct JSON import. Unsupported structures can be inspected as raw JSON. If the latest chat is absent, reimport or take a fresh snapshot and reload the private reader. If CMD fails to start, check `py -3 --version` or `python --version`, and keep CMD/PY together. Backup errors may indicate permissions, free space, changing source files or overlapping folders; inspect the console message and archive report. If annotations disappear, restore your annotation JSON or return to the same browser and file location. A local hyperlink needs its local server; an external link needs network access. Attachments are not rendered. For very large archives, import a single snapshot or smaller subset; do not delete the originals merely because a reader exists.

## 8. Privacy and scope

Public reader data is empty; examples are synthetic. Generated HTML embeds the complete raw conversation JSON, which may contain private messages or settings beyond what is displayed. Reports may contain filenames and diagnostics. Do not commit any private data, generated reader or settings. The reader does not automatically fetch external resources, but clicked links can use the network. It is not an AI model and does not verify AI answers. The Windows launcher, native folder chooser and browser storage for local files still need testing on Windows. The source code and documentation carry the [GNU GPL, version 3 or later](../LICENSE). The [brand rules](../BRANDING.md) cover the DAMIAN logo and the Knowledge Capsule visual identity.
