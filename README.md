# Planer 2027

Persönlicher Wochenplaner als Web-App für Handy und Laptop. Reines HTML, CSS und JavaScript ohne Build-Schritt.

- `index.html`, `app.css`, `app.js`: Oberfläche
- `core.js`: Kalender- und Slot-Rechnung
- `lesen.js`: liest deutsche Eingaben wie „Bericht bis Freitag 3h“ oder „Friseur löschen“
- `store.js`: Login und Speicherung, erst auf dem Gerät, dann in Supabase
- `supabase/functions/kalender`: Edge Function, die freigegebene iCloud-Kalender liest. Die Links stehen nur in der Datenbank, nie hier im Repo.
- `sw.js`: Start ohne Netz. Vor jedem Commit `./version.sh` ausführen, sonst bleibt auf den Geräten die alte Version.

Der Schlüssel in `store.js` ist der öffentliche Supabase-Schlüssel. Einträge kann nur das eigene Konto lesen und ändern.

Schriften: Sofia Sans (SIL Open Font License, siehe `fonts/LICENSE`).
