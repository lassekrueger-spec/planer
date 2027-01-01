# Planer 2027

Persönlicher Wochenplaner als Web-App für Handy und Laptop. Reines HTML, CSS und JavaScript ohne Build-Schritt.

- `index.html`, `app.css`, `app.js`: Oberfläche
- `core.js`: Kalender- und Slot-Rechnung
- `lesen.js`: liest deutsche Eingaben wie „Bericht bis Freitag 3h“ oder „Friseur löschen“
- `essen.js`: Kalorien aus Text wie „250 g Skyr, 2 Eier, Döner“, mit Richtwerten für gängige Lebensmittel, und Tagesziel
- `ziele.js`: liest Jahresziele wie „12 Bücher lesen“ und rechnet Stand und Tempo aus
- `ideen.js`: liest „Idee: …“ und „Geschenke: …“, baut den Ideenbaum und rechnet die Mindmap aus
- Challenges (`t: chal`, zum Beispiel Liegestütze im Januar): Zeile in der Habits-Kachel, Logik in `app.js`, Haken liegen wie bei Habits im Tageseintrag
- `gym.js`: liest die eigenen Trainings aus dem Gym-Tracker, schreibt dort nichts
- `store.js`: Login und Speicherung, erst auf dem Gerät, dann in Supabase
- `sw.js`: Start ohne Netz. Vor jedem Commit `./version.sh` ausführen, sonst bleibt auf den Geräten die alte Version.

Die Schlüssel in `store.js` und `gym.js` sind öffentliche Supabase-Schlüssel. Einträge kann nur das eigene Konto lesen und ändern.

Schriften: Sofia Sans (SIL Open Font License, siehe `fonts/LICENSE`).
