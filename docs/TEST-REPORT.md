# Pre-release verification — 2026-12-08

## Passed in the test environment

- Python core on Linux: successive snapshots, duplicate document keys, changed versions, preservation of unchanged source bytes, refusal of overlapping/program paths, malformed JSON retained in raw copy and reported, escaping of literal closing script tags.
- Chromium: clean empty state, 10 synthetic chats, import of synthetic annotations, search result filtering, PL/EN, light theme, help and actual Markdown download. No JavaScript exceptions during these checks.
- JavaScript syntax checked with Node.js. The screenshots are captured from the actual reader with synthetic data.
- Clean public HTML has zero embedded snapshots, documents and errors. The demo has only synthetic documents. Private archive files are not included.

## Not yet verified

- Windows CMD launch, Tkinter folder dialog, Windows console encoding, and real Windows filesystem permissions and external drives.
- Direct file:// navigation: the test browser blocked it with ERR_BLOCKED_BY_ADMINISTRATOR. Browser UI checks used loaded HTML and simulated localStorage; local-file persistence still requires testing on Windows.
- Full compatibility with all LM Studio versions, operating systems and very large archives; no independent security audit.

## Suggested acceptance test on Windows

Extract into a new directory. Open clean HTML, select PL, import the synthetic demo/conversations directory. Check search, highlights, favorites, notes and TXT/MD/PDF. Launch Archive-Manager.cmd; choose demo/conversations as source and a NEW private folder outside the package as destination. Make a backup, open private reader, make a second backup after at least one second, and select each date. Confirm the original clean HTML remains empty. Reopen reader and test persistence. Then repeat using your real conversations only if satisfied; never publish that private output.
