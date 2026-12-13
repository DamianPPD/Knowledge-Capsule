# Prywatność / Privacy

## Polski

Kapsuła przechowuje rozmowy i kopie lokalnie. Po zatwierdzeniu dostępu wtyczka czyta wskazany folder rozmów i datowane kopie. Lokalny indeks SQLite oraz notatki znajdują się w katalogu danych Kapsuły. Preferencje ścieżek i zgody są lokalne. Wtyczka udostępnia czytnik na interfejsie pętli zwrotnej i sprawdza bieżącą zgodę. Kopię tworzy wyłącznie polecenie użytkownika.

Samodzielny czytnik korzysta z plików wybranych w przeglądarce. Notatki i preferencje mogą być zachowane w lokalnym magazynie przeglądarki. Oba czytniki pozwalają pobrać oryginalne bajty wskazanej wersji w ramach zatwierdzonego źródła. Pobrany plik może zawierać rzeczywistą treść rozmowy, modele, metadane i zapisane rozumowanie. Narzędzie otwarcia w LM Studio zwraca status i nie wysyła treści rozmowy do modelu.

Rozmowy, kopie, eksporty, ustawienia, manifesty archiwum i logi pozostają prywatne. Diagnostyka przygotowuje osobny raport z zamaskowanymi identyfikatorami. Lokalny manifest SHA-256 służy do prywatnego porównywania plików. Demo zawiera wyłącznie fikcyjne rozmowy i notatki. Odnośniki klikane przez użytkownika mogą otworzyć strony zewnętrzne. Instalacja zależności lub pobieranie wydania może wymagać sieci.

## English

Conversations and backups stay on the device. The plugin opens configured folders after you grant access. It stores its SQLite index, annotations, settings and backups locally. Its browser service binds to loopback and checks consent. Backups require an explicit user action.

The standalone reader uses only files you pick in the browser. Browser storage can retain annotations and display settings. Downloading original JSON can include the complete conversation, model fields, metadata and saved reasoning. The LM Studio opening tool returns a status and does not send chat content to the model.

Keep conversations, snapshots, exports, settings, archive manifests and logs private. The diagnostic report masks identifiers. Its local SHA-256 manifest is kept separately. The demo contains only fictional chats and notes. Following a hyperlink can reach an external site. Installing dependencies and downloading the release may require a network connection.
