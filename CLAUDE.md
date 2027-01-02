# Ironman 27 – Trainings-Cockpit

Statische Website (GitHub Pages) für die Vorbereitung auf den Ironman Frankfurt am 27.06.2027. Sie zeigt Daten
aus Strava und Garmin, den Trainingsstand und eine Zielzeit-Prognose. Kein Server, kein Build-Schritt, keine
Abhängigkeiten im Repo.

Der Besitzer ist Anfänger. Er nutzt die App am iPad, am iPhone und inzwischen viel am Windows-Laptop. Er liest und schreibt Deutsch.

## Feste Regeln

1. **Keine Schlüssel im Code.** Passwörter, Tokens und API-Schlüssel stehen nie in einer Datei, einem Commit
   oder einem Protokoll. Das Repo ist öffentlich. Zugangsdaten liegen nur als GitHub-Secrets vor.
2. **Keine Rohdaten ins Repo.** Strava-Streams und GPS-Strecken werden nie committet, nur berechnete Kennzahlen.
3. **Erklären für Anfänger.** Antworte auf Deutsch, in ganzen Sätzen, ohne Fachbegriffe oder mit kurzer
   Erklärung. Sag nach jeder Änderung, wie er sie am iPad oder Laptop prüft: welcher Tab, was antippen oder anklicken, was zu sehen ist.
   Braucht es einen Handgriff von ihm, gib eine nummerierte Anleitung mit den genauen Tipp-Schritten.
4. **Erst der Plan, dann die Arbeit.** Nenne vor größeren Änderungen kurz das Ziel und woran man erkennt, dass es
   stimmt. Bei gründlichen Aufgaben gilt der Skill `arbeite-wie-fable`.
5. **Design und Funktionen nur auf Wunsch ändern.** Fehler beheben heißt nicht umgestalten.
6. **Keine neuen Abhängigkeiten, kein Build-Schritt.**
7. **Ehrlich berichten.** Was geprüft ist, was nur angenommen ist, was offen bleibt.

## Arbeitsablauf

- Entwickelt wird auf dem vorgegebenen Zweig, ein Pull Request je Schritt. Der Besitzer merged selbst oder sagt
  ausdrücklich, dass Claude mergen soll.
- Nach einem Merge: Zweig neu von `main` aufsetzen, nie auf schon gemergter Historie weiterbauen.
- Nächste Schritte stehen in [`ROADMAP.md`](ROADMAP.md), Funde in [`AUDIT.md`](AUDIT.md), Bedienung und
  Funktionen in [`README.md`](README.md). Ist ein Roadmap-Schritt gemergt, dort abhaken.
- Jede neue Funktion wird in `README.md` beschrieben.

## Aufbau

- `index.html` lädt die Skripte in fester Reihenfolge. **Jede neue JS-Datei muss in die Liste in `index.html`
  und in `CORE` in `sw.js`.** Bei jeder Änderung an Seite, CSS oder JS `CACHE` in `sw.js` hochzählen.
- `js/data.js`: persönliche Einstellungen (Rennen, Saison, Reise, Zonen, Ziele, Schwellen). Von Hand gepflegt.
  Die Saison steht als feste Liste in `season.phases` (Daten einschließlich, lückenlos). `flex` ist die Reise
  (sichtbar „Reise“, im Code „Flex“); `flex.from`/`until` müssen zur Phase „Reise“ passen, `minimum: null` heißt
  kein Wochen-Minimum. Die Wochenvorlage steht in `season.week` (Mo–So, `min` = Minuten in einer vollen Woche),
  Erholungswochen in `season.deload`, Regeln je Phase in `ramp`/`rules`; den Tagesvorschlag rechnet `js/plan.js`.
  Termine stehen in `season.events` (`durationH` zählt ins Soll, `"goals"` = Summe der Zielzeiten; `prep` = Hinweise davor,
  `noLegsDays`/`noGymDays` = keine Kraft kurz davor, `calm` = Tage rund um den Marathon kürzer und locker, `sport: "run"` =
  vor zu großem Sprung warnen, `askFrom`/`askUntil` = an ein offenes Datum erinnern), ein Soll gibt es
  erst ab `season.weekFrom`. `phase.swap` ändert Einheiten der Vorlage in einer Phase, `phase.week` ersetzt die Vorlage dort ganz, `phase.anchor` = Lauf-Erinnerung ohne Soll (`Plan.runAnchor`), `season.longRun` lässt den langen Lauf
  gleichmäßig wachsen (`Plan.runLimit`, dieselbe Regel in `js/hints.js` mit den echten Läufen). Testtage stehen in `season.tests` (FTP Mi 27.01., CSS Fr 29.01.), die Ergebnisse mit Datum
  in `prediction.bike.ftpTests` und `prediction.swim.cssTests`. Es gilt das neueste bis heute (`Prediction.currentFtp`,
  `currentCss`); `js/app.js` setzt `D.zones.ftp` beim Start, `scripts/save_prediction.js` rechnet mit derselben Zahl. Soll/Ist je Woche: `weekTargets` und `weekActual` in `js/plan.js`; Gesamt-Soll = Summe
  der Zeilen (Schwimmen, Rad, Laufen, Kraft, Wettkampf), „Locker ankommen“ und Ruhetage zählen nicht.
- Zahlen in Texten (Häufigkeiten, Stunden, Monate) kommen aus `js/data.js`, nie fest in `js/app.js`: `Plan.weekCounts`
  (z. B. „4× Schwimmen“, „diese Woche 8,5 h Ausdauer“) und der erste `focus`-Punkt der Phase („Fokus aktuell“).
- „Jetzt“ kommt nur aus `js/clock.js` (in `js/app.js` `nowDate()`), nie `new Date()` ohne Argument. Mit
  `?heute=JJJJ-MM-TT` zeigt die Seite einen anderen Tag (Testansicht, 09:00 Uhr, ohne Garmin-Bereitschaft, Ist nur bis
  zu diesem Tag). Nur das Alter der Daten (Datenstand) rechnet mit der echten Zeit (`realNow()`).
- Kategorien: `swim`, `bike`, `run`, `strength`, `winter` (Wintersport, erkannt über `Plan.sportGroup`), `other`.
  Wintersport zählt in „Gesamt“, nie in den Triathlon-Stunden; Ski alpin und Snowboard sind keine Ausdauer.
- Kalorien (`js/energy.js`, Einstellungen `energy` in `js/data.js`): „Essen heute“ = Grundumsatz + Alltag + Training
  + Gewichtstrend-Zuschlag aus Garmin `bmrKcal`/`activeKcal` und `loads[].kcal`. Schwimmen immer selbst geschätzt
  (Tempo → MET), nie Garmins Zahl. Formel und Grenzen: README „Kalorien“.
- Gym (`js/gym.js`, Einstellungen `gym` in `js/data.js`): Splits Oberkörper (ältere Push/Pull zählen dazu) und Legs.
  `parseGym` liest je Einheit mehrere Einträge (`entries`; Teile an `+ ; | ·` und Zeilenumbruch, nie am Komma).
  `gym.lifts` = Karten im Tab Training, `gym.perPlace` = Maschinen, nur am selben Ort verglichen, `gym.defaultPlace` =
  Ort ohne @Ort ab Datum (nicht in Reise und Trainingslager). Titelbeispiele: README „Gym-Tracker“.
- Muskeln (`js/muscles.js`, Einstellungen `muscles` in `js/data.js`): zwei Figuren im Tab Training, Heute oder 7 Tage, alles
  geschätzt. `routine` = feste Übungen je Split mit Sätzen (nennt der Besitzer neue, hier eintragen, dazu eine Zeile in `exercises`).
- Rechenmodule ohne DOM, je mit Test: `prediction`, `z2`, `flex`, `gym`, `calendar`, `weekly`, `freshness`,
  `phases`, `plan`, `planview`, `energy`, `muscles`, `headline` (Satz oben auf „Heute“), `fuel`, `hints`, `raceplan`, `summary`, `charts`, `metrics`, `native`, `clock`.
  Neue Rechenlogik gehört in ein solches Modul, nicht in `js/app.js`.
- Hinweise des Tages (`js/hints.js`, Schwellen `hints`) ändern den Plan nie, höchstens `hints.max` auf einmal. Verpflegung
  (`js/fuel.js`, `fuel`) und Rennplan (`js/raceplan.js`, `racePlan`; `start` erst eintragen, wenn die Startzeit in der
  Athleten-Info steht) haben ihre Zahlen und Quellen in `js/data.js` und README.
- Eigene Ansichten: `#plan-woche[-JJJJ-MM-TT]`, `#plan-wochen`, `#plan-rennen`, `#plan-phasen`, `#heute-plan`.
- `js/app.js`: zeichnet die Seite (sehr groß; Aufteilung ist in der Roadmap geplant). Lies nur den Abschnitt,
  den du brauchst.
- **Automatisch erzeugt, nie von Hand ändern:** `js/strava-data.js`, `js/garmin-data.js`, `data/*.json`, `plan.ics`.
- **Kalender-Abo (`plan.ics`):** nach jeder Änderung an `js/data.js`, `js/plan.js` oder `js/fuel.js` einmal
  `node scripts/build_calendar.js` ausführen und die Datei mit committen; `tests/build_calendar.test.js` prüft das. Die Datei
  ist öffentlich: keine Orte, keine Gesundheitswerte.
- `scripts/`: Strava-Update (`UPDATE.md`, `update_strava.py`, `process_streams.js`), Garmin-Update
  (`update_garmin.py`, `garmin_tokens.sh`), Prognose-Verlauf (`save_prediction.js`).
- `.github/workflows/garmin.yml`: holt Garmin-Daten und pusht direkt auf `main`. Auslöser: Zeitplan (stündlich, GitHub
  startet nur 1–4 am Tag), Push auf `main`, der `js/strava-data.js` ändert (also nach jedem Strava-Update), von Hand.

## Daten-Updates

- **Strava:** geplante Claude-Aufgabe, dreimal täglich (04:40, 13:40, 20:40 Weltzeit), genau nach `scripts/UPDATE.md`. Sie committet nur
  `js/strava-data.js`, `data/z2-metrics.json` und `data/prediction-history.json` direkt auf `main`.
- **Garmin:** GitHub Action, läuft auch nach jedem Strava-Update. Die Anmeldung liegt nur verschlüsselt im
  Zwischenspeicher. In Garmin gelöschte Einheiten verschwinden im neu abgefragten Zeitraum (mehr als 5 auf einmal: nur
  WARNUNG, nichts gelöscht).
- **Garmin-Werte von gestern passen den Plan nie an.** Nur ein Garmin-Tag mit heutigem Datum und Schlaf oder
  Bereitschaft zählt (`Freshness.garminToday`, in `js/app.js` `planLevel`). Sonst bleibt der Wert sichtbar, als
  „gestern“ markiert, mit dem Link „Garmin jetzt holen“.
- **Prognose-Verlauf:** Alte Punkte in `data/prediction-history.json` nie nachträglich ändern. Ändert sich das Modell und
  springt die Linie, erklärt ein Satz in `prediction.historyNote` (mit Ablaufdatum) den Sprung.
- Verschiebt der Besitzer die Zeiten der Strava-Aufgabe, `freshness.stravaRunsUtc` in `js/data.js` anpassen.
- Nennt der Besitzer neue Testwerte (z. B. Schwimmtest, FTP, Körpergewicht) oder Termine, trägt Claude sie in
  `js/data.js` ein. FTP- und CSS-Tests immer mit Datum in `prediction.bike.ftpTests` bzw. `prediction.swim.cssTests`
  (Format: README „Leistungstests“), nie aus Aktivitätstiteln lesen.

## Prüfen

- Alle Tests: `for f in tests/*.test.js; do node "$f" || break; done`, `python3 tests/update_garmin_test.py` und
  `python3 tests/update_strava_test.py`.
- Dieselben Tests laufen bei jedem Pull Request auf GitHub (`.github/workflows/tests.yml`, Name „Alle Tests“). Vor dem
  Bericht an den Besitzer nachsehen, ob der Haken grün ist.
- Abnahme im Browser (nicht im normalen Testlauf, braucht Playwright): `node tests/browser/abnahme.mjs` öffnet jeden
  Stichtag aus README „Abnahme vor dem 11.01.“ nur über den Link `?heute=…`, dazu Wochenplan, Alle Wochen, Rennplan und
  Kalender-Abo. Schneller mit aufgeteilten Tagen nebeneinander (`ABNAHME_NUR=2027-01-12,2027-06-27`). Bei Abweichung die
  Ursache suchen, nicht die Erwartung ändern.
- Tests mit festen Zahlen laden `js/data.js` über `tests/stand.js` (ohne spätere Testwerte, Marathon-Datum, Startzeit,
  Zielzeiten). Solche Einträge brauchen deshalb keine neuen Erwartungen; ob sie plausibel sind, prüft `tests/data.test.js`.
- Neue Logik bekommt einen Test, der vor der Änderung scheitert.
- Sichtbare Änderungen im Browser ansehen (Playwright ist vorinstalliert): Laptop (1366, 1536 und 1920 px breit, mit Maus und Tastatur), iPhone und iPad, hoch und quer, hell
  und dunkel, auch im Home-Bildschirm-Modus.
- Darstellung: Farben nur über CSS-Variablen, Kontrast mindestens 4,5:1, Tippflächen mindestens 44 px. Der dunkle Modus steht
  in zwei gleichen Blöcken in `css/style.css`; `--card` ist die halbdurchsichtige Karte, `--surface` die deckende Farbe zum
  Mischen. Bilder nur ohne Metadaten und unter 400 KB. Alles davon prüft `tests/style.test.js`. Nach Änderungen an
  Hintergrundbild (`img/hintergrund.webp`), Karten oder Schriftfarben zusätzlich `node tests/browser/kontrast.mjs` (misst am Bildschirm).
