# Wymagania i ograniczenia / Requirements and limits

| Składnik / Component | Wymagania / Requirements |
| --- | --- |
| Wtyczka 1.0.0 / Plugin | Windows z LM Studio obsługującym wtyczki i wbudowanym runtime z `node:sqlite`. CLI `lms` służy do instalacji ze źródeł i pracy deweloperskiej. / Windows with plugin-capable LM Studio and an embedded runtime with `node:sqlite`. The `lms` CLI is used for source installs and development. |
| Czytnik 2.0.0 / Reader | Aktualny Edge lub Chrome z obsługą wskazywania plików i folderów. / Current Edge or Chrome with browser file and folder selection. |
| Preflight i automaty / Preflight and test tools | Oddzielny Node.js 24 LTS i npm do automatów. Pierwsze uruchomienie może pobrać zależności z npm. / Separate Node.js 24 LTS and npm for the test tools. First use may download dependencies. |
| Miejsce / Storage | Użytkownik wybiera położenie danych. Zapis kopii wymaga miejsca na nowy pełny zestaw plików bieżących i indeks. / Choose a data folder with space for a full set of current files and the index. |

Testy natywne zaakceptowanej bazy obejmowały Windows. Regresje Linux potwierdzają działanie testowanych modułów i interfejsu Chromium. / Native testing of the accepted baseline covered Windows. Linux regression tests exercised modules and the Chromium UI.

- Wtyczka korzysta z Integracji Windows. Kopie tworzy użytkownik. Zmiany plików w czasie odczytu mogą wymagać ponowienia. / The plugin uses Windows integration. Backups are manual. Concurrent changes may require retrying the operation.
- HTML nie uruchamia modelu i nie tworzy kopii ze źródła LM Studio. Starszy osadzony podgląd może nie zawierać oryginalnego pliku. Wczytaj zachowany JSON, aby pobrać jego bajty. / The HTML reader opens selected data. Legacy previews can lack original bytes. Load the preserved JSON to download the actual file.
- Wczytane pliki offline są związane z sesją. Uprawnienia i trwałość magazynu zależą od przeglądarki. Osadzone obrazy i załączniki z rozmów mogą wymagać źródłowego programu. Niektóre formaty JSON pojawiają się jako podgląd danych. / Imported files belong to the browser session. Permissions and storage depend on the browser. Attachments and unfamiliar JSON formats can require the original application or raw preview.
- Po zamknięciu lokalnej sesji wtyczki uruchom ją ponownie, aby korzystać z lokalnego serwisu. / Reopen the plugin after its local session has closed.

[Dokumentacja runtime LM Studio](https://lmstudio.ai/docs/typescript/plugins)
