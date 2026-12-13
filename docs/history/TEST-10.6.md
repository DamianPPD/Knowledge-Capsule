# Zaakceptowany TEST 10.6 / Accepted TEST 10.6

Paczka wejściowa TEST 10.6 miała SHA-256 `29bccd46e99ba541fb09c344d7a669de5065ee2ea0df9e2b6a6f6cd81ec4f51a`. Wcześniejsze TEST 10.5 sygnalizowało `HISTORY_CHANGED`. Test 10.6 weryfikuje pliki z rozbieżnym `ctimeMs` poprzez ograniczony, niezależny odczyt i kontrolę SHA-256. Stały zestaw metadanych i zgodność tożsamości nadal obowiązują.

Wyniki przekazane przez użytkownika z natywnego odbioru / User-reported native Windows acceptance:

| Kontrola / Check | Wynik / Result |
| --- | --- |
| Preflight | PASS |
| Automatyczny zestaw / Automated suites | 10/10 PASS |
| `HISTORY_CHANGED` | PASS, 764 stabilizacje `ctimeMs` / recoveries |
| Ręczny zapis rzeczywistej kopii / Real manual backup | PASS |
| Wcześniejsze pliki / Previous files | 1753 |
| Zmienione / Changed | 0 |
| Brakujące / Missing | 0 |
| Nowe / New | 70 |
| Łącznie sprawdzone / Total checked | 1823 |
| Odbiór wyglądu wtyczki i HTML / Plugin and reader visual acceptance | PASS |

Raport dotyczy zaakceptowanej bazy. Ocena końcowej paczki i regresje wydania są opisane osobno. / This record describes the accepted baseline. Release-package regressions are documented separately. [Weryfikacja wydania / Release verification](../RELEASE-VERIFICATION.md)
