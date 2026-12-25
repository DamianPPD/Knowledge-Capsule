# Prywatność / Privacy · 2.1.0

## Polski

Po zatwierdzeniu folderów wtyczka 1.1.0 czyta rozmowy oraz archiwum i aktualizuje lokalny indeks SQLite. Narzędzie zwraca modelowi status. Przekazuje dane do przeglądarki przez lokalny adres 127.0.0.1. Po potwierdzeniu odbioru zwykła karta działa samodzielnie. Zarządzanie umożliwia dostęp do zatwierdzonych folderów do 10 minut. Kopia rozmów wymaga kliknięcia. Zmiana zgody nie usuwa już przekazanych danych, kopii ani eksportów. Po pracy zamknij wszystkie karty.

Wtyczka używa IndexedDB do przechowywania metadanych, w tym notatek, w profilu przeglądarki. Rekordy są szyfrowane AES-GCM. Klucz dla danej ścieżki archiwum oraz ustawienia wtyczki znajdują się w `%LOCALAPPDATA%\Knowledge-Capsule-Plugin`. Kto uzyska dostęp do profilu i klucza, może odczytać dane. Po usunięciu klucza lub danych witryny możesz stracić dostęp do notatek. Zwykła karta trzyma rozmowy w pamięci. Archiwum, indeks, stary plik metadanych oraz eksporty mogą zawierać jawne dane. Kopia rozmów nie zastępuje eksportu notatek.

Samodzielny HTML przetwarza wskazane pliki w przeglądarce. Demo zawiera fikcyjne rozmowy. Nie udostępniaj adresów sesji, ustawień, eksportów, oryginałów JSON ani logów. Mogą zawierać treści rozmów, ścieżki, informacje o modelach i zapisane rozumowanie. Instalacja, strona projektu i odnośniki zewnętrzne mogą korzystać z sieci.

## English

After folder approval, plugin 1.1.0 reads chats and archives and updates a local SQLite index. The tool returns a status to the model. Data reaches the browser over 127.0.0.1. Once delivery is confirmed, a normal tab works independently. Management can access approved folders for up to 10 minutes. Backups require a click. Revoking consent does not erase data already transferred, backups or exports. Close all tabs after use.

Plugin metadata, including notes, is stored in the browser profile using IndexedDB. Records use AES-GCM. The key for each archive location and plugin settings live under `%LOCALAPPDATA%\Knowledge-Capsule-Plugin`. Someone with access to the profile and key can read the data. Losing either the key or site storage may make notes unavailable. A regular tab holds conversations in memory. Archives, the index, old metadata and exports may contain plaintext. Export notes separately from chat backups.

The standalone HTML file processes files you select in your browser. The demo uses fictional chats. Keep session URLs, settings, exports, original JSON and logs private. They can contain messages, paths, model details and saved reasoning. Installation, the project site and external links may use the network.
