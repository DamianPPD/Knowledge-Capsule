# Wymagania i ograniczenia / Requirements and limits

| Składnik / Component | Wymagania / Requirements |
| --- | --- |
| Wtyczka 1.1.0 / Plugin | Windows z LM Studio obsługującym wtyczki i wbudowanym runtime z `node:sqlite`. CLI `lms` służy do instalacji ze źródeł i pracy deweloperskiej. / Windows with plugin-capable LM Studio and an embedded runtime with `node:sqlite`. The `lms` CLI is used for source installs and development. |
| Czytnik 2.1.0 / Reader | Aktualny Edge lub Chrome z obsługą wskazywania plików i folderów. / Current Edge or Chrome with browser file and folder selection. |
| Preflight i automaty / Preflight and test tools | Oddzielny Node.js 24 LTS i npm do automatów. Pierwsze uruchomienie może pobrać zależności z npm. / Separate Node.js 24 LTS and npm for the test tools. First use may download dependencies. |
| Miejsce / Storage | Użytkownik wybiera położenie danych. Zapis kopii wymaga miejsca na nowy pełny zestaw plików bieżących i indeks. / Choose a data folder with space for a full set of current files and the index. |

Testy natywne zaakceptowanej bazy obejmowały Windows. Regresje Linux potwierdzają działanie testowanych modułów i interfejsu Chromium. / Native testing of the accepted baseline covered Windows. Linux regression tests exercised modules and the Chromium UI.

- Wtyczka korzysta z Integracji Windows. Kopie tworzy użytkownik. Zmiany plików w czasie odczytu mogą wymagać ponowienia. / The plugin uses Windows integration. Backups are manual. Concurrent changes may require retrying the operation.
- HTML nie uruchamia modelu i nie tworzy kopii ze źródła LM Studio. Starszy osadzony podgląd może nie zawierać oryginalnego pliku. Wczytaj zachowany JSON, aby pobrać jego bajty. / The HTML reader opens selected data. Legacy previews can lack original bytes. Load the preserved JSON to download the actual file.
- Wczytane pliki offline są związane z sesją. Uprawnienia i trwałość magazynu zależą od przeglądarki. Osadzone obrazy i załączniki z rozmów mogą wymagać źródłowego programu. Niektóre formaty JSON pojawiają się jako podgląd danych. / Imported files belong to the browser session. Permissions and storage depend on the browser. Attachments and unfamiliar JSON formats can require the original application or raw preview.
- Przekazanie do karty obejmuje do 50 000 wpisów i 96 MiB unikalnych plików źródłowych. Zużycie pamięci przeglądarki może być wielokrotnie większe. Przy niepełnym odczycie liczby indeksu mogą obejmować pominięte dane. / A tab can receive up to 50,000 entries and 96 MiB of unique source files. Browser memory usage can be several times larger. On partial loads, index counts can include skipped data.
- Wymagany wolny port lokalny 42682. Czas na otwarcie zwykłej karty wynosi do 120 sekund, a na zarządzanie do 10 minut. Zamknięcie narzędzia w LM Studio może skrócić ten czas. / Local port 42682 must be free. Allow up to 120 seconds for opening a regular tab and up to 10 minutes for management. Cancelling the tool in LM Studio can cut the session short.
- Notatki wtyczki wymagają IndexedDB i Web Crypto. Używaj zwykłego profilu przeglądarki. / Plugin notes require IndexedDB and Web Crypto. Use a regular browser profile.

[Dokumentacja runtime LM Studio](https://lmstudio.ai/docs/typescript/plugins)
