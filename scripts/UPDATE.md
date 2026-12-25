# Tägliches Strava-Update

Diese Schritte führt die geplante Claude-Aufgabe zweimal täglich aus. Man kann
sie auch jederzeit von Hand in einer Claude-Session anstoßen.

1. Zeitraum festlegen: **Start = heute − 14 Tage** (heute = Datum in Europe/Berlin, dasselbe wie `--date`).
   Dieses Datum gilt in Schritt 2 als `range_start` und in Schritt 4 als `--since`.
2. Über den Strava-Connector holen (immer `use_preferred_units: true`):
   - `list_activities` mit `range_start` = (Start)T00:00:00, `first: 100`, `include_tags: true`.
     **Alle Seiten holen:** Solange `has_next_page` true ist, mit `after` = `end_cursor` weiterholen und die
     `activities` aller Seiten zusammenfügen. Fehlt eine Seite, hält das Skript die Einheiten darauf für
     gelöscht. (`range_start` gilt in der Ortszeit der Einheit, genau wie `--since`.)
   - `get_athlete_profile`, `get_athlete_zones`, `get_active_streak`,
     `get_athlete_best_efforts` (ohne Parameter).
3. Ergebnisse unverändert als JSON in temporäre Dateien schreiben (nicht ins Repo):
   - `acts.json`: das `activities`-Array aller Seiten (Felder `name`, `description`,
     `sport_type`, `start_local`, `summary` reichen). Von Beschreibungen speichert
     das Skript nur gym-relevante Zeilen bei Krafteinheiten (Push/Pull/Legs, „6x100“, „@Ort“).
   - `profile.json`: `{"athlete": …, "zones": …, "streak": …, "bests": …}`.
4. `python3 scripts/update_strava.py --activities acts.json --profile profile.json --date <heute> --since <Start>`
   - Ab `--since` ersetzt die geholte Liste die alte vollständig: Was auf Strava gelöscht wurde,
     verschwindet; eine geänderte Sportart ersetzt den alten Eintrag; nachträglich hochgeladene Einheiten
     kommen dazu. Davor bleibt alles, wie es ist.
   - Schutz: Liefert Strava ab `--since` gar nichts, wird nichts gelöscht (Zeile `WARNUNG`). Mehr als 3
     Löschungen auf einmal macht das Skript nur mit `--force`; sonst löscht es nichts und listet die
     Einheiten als „würde löschen“. **Im regulären Update nie selbst `--force` setzen**, sondern die Liste
     im Bericht nennen. Der Besitzer entscheidet.
   - Die Zeilen `gelöscht (fehlt auf Strava): …`, `Sportart geändert: …` und `WARNUNG: …` (samt
     „würde löschen“) gehören wörtlich in den Bericht.
   - `WARNUNG: Strava-Antwort ohne …`: Strava hat ein Feld umbenannt, dort bleibt der alte Wert stehen. Zeile wörtlich
     in den Bericht, das Skript nicht selbst ändern, normal weitermachen.
   - `FEHLER: Strava-Antwort ohne moving_time …`: Das Skript hat nichts geschrieben. Nichts committen, den Fehler
     melden.
   - `snapshotDate` ist `--date`, oder das Datum der neuesten Einheit, wenn es später liegt (z. B. ein Lauf am
     Bali-Morgen, wenn in Deutschland noch Vortag ist).
   - Das Skript schreibt neben `snapshotDate` automatisch `snapshotAt` (Zeitpunkt des Abrufs, UTC mit
     Zeitzone, z. B. `2026-11-05T13:40+00:00`). Daran erkennt die Website, wie alt die Daten sind, und
     warnt, wenn der Sync ausfällt. Prüfen, dass `snapshotAt` in `js/strava-data.js` steht.
5. Zone 2 (Streams): Für jede Lauf- oder Radeinheit aus Schritt 2 (Run, TrailRun,
   VirtualRun, Ride, VirtualRide, GravelRide, MountainBikeRide), deren `id` noch
   nicht in `data/z2-metrics.json` steht:
   - `get_activity_streams` OHNE `resolution`, mit `streams` = time, heart_rate,
     velocity_smooth, watts, grade_smooth, altitude, moving, distance, cadence,
     temp, location. Die Antwort ist groß und wird automatisch als Datei
     gespeichert – den Pfad aus der Meldung übernehmen (nicht einlesen).
   - Antwort `{}` → `"skip": "keine Streams (manuell erfasst)"`; erscheint die
     Antwort ausnahmsweise direkt (sehr kurze Einheit) → `"skip": "Stream zu kurz"`.
   - `jobs.json` im Scratchpad anlegen:
     `[{ "id": "…", "file": "<Pfad>" | "skip": "<Grund>", "meta": { "date": start_local,
     "sport": sport_type, "name": …, "km": distance, "sec": moving_time,
     "elev": elevation_gain, "trainer": is_trainer, "description": description } }]`
     (Beschreibung wird für die Markierung `#gurt` / `#uhr` gebraucht)
   - `node scripts/process_streams.js <jobs.json>` – speichert nur Kennzahlen.
     Rohe Streams kommen NIE ins Repo (es ist öffentlich).
   - **Immer ausführen**, auch ohne neue Lauf- oder Radeinheit (dann ohne `<jobs.json>`): Das Skript
     entfernt Zone-2-Einträge, zu denen es in `js/strava-data.js` keine Einheit mehr gibt (Startzeit +
     Sportart), und nennt sie als `entfernt (…)`. Diese Zeilen gehören ebenfalls in den Bericht.
     `--force` heißt hier etwas anderes (Streams neu berechnen) und gehört nicht ins reguläre Update.
   - Meldet es `WARNUNG: Puls-Zonen in js/data.js geändert …`, nichts selbst neu berechnen, sondern die Zeile
     wörtlich in den Bericht. Der Besitzer entscheidet.
   - Meldet es `WARNUNG: <id> nicht ausgewertet …` (Strava hat ein Feld umbenannt), die Zeile wörtlich in den Bericht.
     Die Einheit ist nicht gespeichert und kommt beim nächsten Update wieder an die Reihe.
6. Rennprognose speichern: `node scripts/save_prediction.js`. Meldet es `WARNUNG: Prognose-Verlauf … ist unlesbar …`,
   hat es nichts geändert: Strava-Daten und Zone 2 trotzdem committen, den Verlauf nicht von Hand anfassen, die Zeile
   wörtlich in den Bericht.
7. Nur `js/strava-data.js`, `data/z2-metrics.json` und `data/prediction-history.json` committen
   (`Strava-Update <Datum>`) und auf `main` pushen – **auch wenn es keine neuen Einheiten gibt**,
   damit `snapshotAt` zeigt, dass der Sync gelaufen ist. GitHub Pages veröffentlicht
   die Seite danach automatisch.
   Wird der Push abgelehnt: `git pull --rebase origin main`. Bei einem Konflikt
   in `data/prediction-history.json` die Version von `main` nehmen
   (`git checkout --theirs …` bzw. Rebase abbrechen, neu aufsetzen) und
   `node scripts/save_prediction.js` erneut ausführen.

Das Skript erkennt bereits vorhandene Einheiten (Startzeit + Sportart) und
ersetzt sie, sodass sich überlappende Zeiträume nicht doppeln.

## Gelöschte Einheiten, die älter als 14 Tage sind

Das reguläre Update sieht nur die letzten 14 Tage. Wurde etwas Älteres auf Strava gelöscht, geändert oder
nachträglich hochgeladen, braucht es **einmalig** ein Update mit früherem Start, z. B. ab Anmeldetag:

1. `list_activities` mit `range_start` = `2026-06-27T00:00:00`, alle Seiten (bei rund 170 Einheiten zwei Seiten).
2. `python3 scripts/update_strava.py … --since 2026-06-27`. Meldet es mehr als 3 Löschungen, die Liste
   „würde löschen“ prüfen und nur mit Zustimmung des Besitzers mit `--force` wiederholen.
3. Weiter wie oben ab Schritt 5 (Zone 2 aufräumen, Prognose, Commit).

## Wenn Strava nicht antwortet

Antwortet der Strava-Connector nicht (Verbindungsfehler wie 502, Zeitüberschreitung, oder die Strava-Werkzeuge
fehlen in der Sitzung):

1. Nichts committen und nichts pushen. Die Seite zeigt weiter den letzten Stand.
2. **Genau einen** neuen Versuch in etwa 60 Minuten einplanen (Erinnerung an dieselbe Sitzung, sonst eine
   einmalige geplante Aufgabe mit demselben Auftrag). Im Bericht nennen, dass und wann der zweite Versuch läuft.
3. Schlägt auch der zweite Versuch fehl, keinen weiteren einplanen und den Fehler klar melden. Das nächste
   reguläre Update holt die letzten 14 Tage ohnehin mit ab.

Das gilt nur für Verbindungsfehler. Bei einem Fehler im Skript oder beim Push hilft kein Warten: Ursache nennen.
