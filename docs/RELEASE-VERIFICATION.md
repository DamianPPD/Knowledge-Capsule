# Knowledge Capsule 2.1.0 · Plugin 1.1.0

26.12.2026 · Copyright (C) 2026 DamianPPD

## Wyniki / Results

- Linux, Node.js, TypeScript — 87/87. Indeks, archiwum, historia wersji, metadane, oryginały JSON i operacje lokalne. / Index, archive, history, metadata, original JSON and local operations.
- Chromium, Playwright — izolowany katalog, fikcyjne rozmowy, 10 i 501 wpisów. Wyszukiwanie offline, ponowne otwarcie, notatki, konflikt kart, import i eksport, ręczna kopia i ponowny odczyt. / Isolated synthetic data with 10 and 501 entries. Offline search, reopening, annotations, conflict handling, import and export, manual backup and reopening.
- Pełna integracja z LM Studio na Windows pozostaje do sprawdzenia. W testach przeglądarkowych otwarcie karty zastępowało wywołanie systemowej przeglądarki. / Full Windows integration with LM Studio remains unverified. Browser tests substituted the system browser launcher.

## Kontrola paczki / Package check

Porównaj wynik polecenia z `SHA256SUMS.txt`. W świeżo rozpakowanym katalogu wtyczki wykonaj drugie polecenie przed instalacją. / Compare the first result to `SHA256SUMS.txt`. Run the second command inside the freshly extracted full plugin folder before installation.

```cmd
certutil -hashfile Knowledge-Capsule-Plugin-1.1.0.zip SHA256
node preflight.cjs
```

## Ze źródeł / Reproduce from source

W katalogu `plugin` repozytorium, z Node.js, npm, Pythonem i Playwright z Chromium / From the repository's `plugin` directory with Node.js, npm, Python and Playwright with Chromium

```sh
npm ci --ignore-scripts
node build-card.cjs
npx --no-install tsc
node --test tests/test101.cjs tests/test102.cjs tests/test103.cjs tests/test104.cjs tests/test105.cjs tests/catalog.cjs tests/metadata.cjs tests/storage.cjs tests/service.cjs tests/history-original-json.cjs
python tests/card.py
```

[Windows](https://github.com/DamianPPD/Knowledge-Capsule/blob/main/plugin/TESTOWANIE-WINDOWS.md) · [Wymagania / Requirements](REQUIREMENTS.md)
