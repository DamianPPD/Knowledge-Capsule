# Weryfikacja wydania / Release verification

Projekt i czytnik HTML mają wersję **2.0.0**, wtyczka LM Studio **1.0.0**, a tag GitHub to **v2.0.0**. Identyfikator Hub to `damianppd/knowledge-capsule`. Manifest pozostał zgodny z wersją bazową, łącznie z dotychczasową lokalną wartością `revision`. Rewizję publiczną przypisuje Hub.

| Zakres / Scope | Wynik / Result |
| --- | --- |
| Zaakceptowana baza / Accepted baseline | Natywny Windows PASS według odbioru użytkownika. Preflight PASS, 10/10 zestawów PASS i 764 stabilizacje `ctimeMs` w kontroli historii. |
| Archiwum Windows / Windows archive | Ręczna kopia PASS. 1753 poprzednie pliki bez zmian i braków, 70 nowych, 1823 sprawdzone. |
| Paczka końcowa / Final payload | Preflight, npm z plikiem blokady, kompilacja i 10 zestawów Node.js na Linux / Linux offline checks PASS. |
| Regresje przeglądarki / Browser regressions | Siedem scenariuszy Chromium. W tym macierze 288, 576 i 32 konfiguracji widoku i sześć pobrań o zgodnym SHA-256. |
| Beta 9 | Fikcyjna kopia utworzona przez historycznego menedżera. Wtyczka zaindeksowała 10 rozmów, HTML otworzył kopię i pobrał JSON o identycznych bajtach. |
| GitHub Pages | Lokalna próba docelowej ścieżki `/Knowledge-Capsule/demo/Demo.html` z 10 przykładowymi rozmowami, selekcją i importem fikcyjnych notatek. |
| HTML i logo / HTML and logo | Jeden identyczny czytnik w dystrybucji i odpowiedzi HTTP `/offline`. Oryginalna grafika logo zgodna bajt w bajt. |

Testy wydania przeprowadzono na Linux z Node.js 24 i Chromium. Wyniki Windows dotyczą zaakceptowanego kodu przed nadaniem publicznych numerów wersji. / Release regressions ran on Linux with Node.js 24 and Chromium. Windows results cover the accepted code before the public version labels were applied.

Kod kopii, schemat indeksu, formaty metadanych, konfiguracja i ustawienia pozostały bajt w bajt z zaakceptowanego źródła. Mechanizm manifestu diagnostycznego zachowuje zgodność z wcześniejszym formatem. / Backup code, index schema, metadata formats and settings are unchanged from the accepted source. The diagnostic manifest stays interoperable.

[Dane historyczne odbioru / Baseline acceptance](history/TEST-10.6.md) · [Znane ograniczenia / Known limits](REQUIREMENTS.md)
