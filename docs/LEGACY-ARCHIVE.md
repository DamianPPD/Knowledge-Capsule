# Menedżer archiwum Beta 9 / Beta 9 archive manager

## Decyzja / Decision

Menedżer Pythona pozostaje osobnym narzędziem w [wydaniu v2.0.0-beta.9](https://github.com/DamianPPD/Knowledge-Capsule/releases/tag/v2.0.0-beta.9). Zachowuje własne ustawienia, polecenia i możliwość zbudowania prywatnego HTML z osadzonym archiwum. Wtyczka 1.0.0 jest aktywnym narzędziem do tworzenia kopii. Ma odrębny katalog danych, pełną weryfikację bajtów, indeks i historię wersji. Rozdzielenie chroni przed przypadkowym użyciem dwóch mechanizmów zapisu dla tego samego katalogu.

The Python manager remains a separate historical tool in Beta 9. It rebuilds the legacy self-contained private archive. The 1.0.0 plugin is the current backup tool and has its own data root, byte verification and index.

## Odczyt lub przeniesienie / Open or migrate

1. Zachowaj stary katalog danych, w tym `backups` i ewentualny prywatny HTML. Datowane foldery zawierające `conversations` i opcjonalny poprawny `STATUS.txt` pasują do nowego formatu odczytu. / Keep the old data root, including `backups` and any private archive HTML. The dated directories and an optional valid `STATUS.txt` can be read by the new tools.
2. W HTML 2.0.0 wskaż stary `backups`. Jeśli chcesz włączyć te kopie do biblioteki wtyczki, upewnij się, że nie ma kolizji nazw i **skopiuj** całe datowane foldery do `backups` otwieranego z licznika **Kopie**. Potem użyj **Odbuduj indeks**. / Open the old `backups` folder in the HTML reader or copy whole dated folders into the plugin's backups folder without replacing existing snapshots. Rebuild the index.
3. Starsze notatki przenieś przez eksport i import po wczytaniu tych samych rozmów. Indywidualne konflikty identyfikatorów wymagają wyboru dopasowania. Przy odczycie prywatnego HTML Beta 9 pobieranie oryginalnych bajtów wymaga pliku z oddzielnej kopii. / Export old notes, load the same conversations and import the metadata. Resolve individual identity conflicts if necessary. Original bytes for a legacy embedded preview require the separate file.
