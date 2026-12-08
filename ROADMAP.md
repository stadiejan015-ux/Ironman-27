# Roadmap: vom Dashboard zum Trainings-Cockpit

Stand: 08.12.2026 (Pakete 1–8 fertig). Ziel: Ironman Frankfurt am 27.06.2027. Grundlage ist der Prüfbericht in [`AUDIT.md`](AUDIT.md).

Die App soll drei Dinge können: alle Daten aus Strava und Garmin im Überblick zeigen, deinen Trainingsstand
ehrlich einordnen und eine realistische Zielzeit nennen. Ohne KI-Coach und ohne laufende Kosten.

## Reihenfolge bis 12.01.2027 (Landung)

Diese acht Pakete kamen vor allen anderen Schritten, je Paket ein Pull Request. Alle acht sind fertig.

- [x] **1 · Saison als feste Liste:** Phasen stehen in `js/data.js` (`season.phases`), „Reise“ bis 11.01. ohne
  Wochen-Minimum, ab 12.01. zeigen Heute und Plan die richtige Phase mit Stundenziel.
- [x] **2 · Auf Strava gelöschte Einheiten verschwinden** auch von der Website (bisher blieben sie stehen).
  Das Update holt die letzten 14 Tage und gleicht sie vollständig ab (`--since`). Dazu: Halbmarathon gestrichen,
  die Phase 19.–30.04. heißt „Wettkampf“ (Konstanzer Triathlon). Enthält B2.
- [x] **3 · Eigene Wochenvorlage, Tagesvorschlag je Phase, rote Garmin-Belastung nur als Hinweis statt
  Drosselung.** `season.week` in `js/data.js`, gerechnet in `js/plan.js`: bis zu zwei Einheiten pro Tag, Dauer
  passend zum Wochenziel, Regeln je Phase, Erholungswochen, Tage um Termine. Ersetzt den Faktor `scale`. Das Soll je
  Woche wird schon gerechnet (`weekTargets`), angezeigt wird es in Paket 4. Nachtrag: Erledigtes bekommt einen
  Haken, langer Wintersport ersetzt offene Einheiten, nach 3 h Wintersport ist der Folgetag locker.
- [x] **4 · Termine und Soll/Ist anzeigen** (`season.events`: Trainingslager, Marathon, Konstanzer Triathlon,
  Ironman; Soll je Woche aus `weekTargets` neben dem Ist). Heute-Kopf „Noch X Tage bis … · Y bis Frankfurt“,
  Termine auf der Zeitleiste und als Liste im Tab Plan. Wochenkarte „Ist / Soll“, im Wochenblatt je Disziplin ein
  Balken mit Strich „Soll bis heute“. Termine haben eine Dauer (`durationH`, Ironman = Summe der Zielzeiten), ein
  Soll gibt es erst ab 12.01.2027 (`season.weekFrom`), ohne Rad wird der Koppellauf zu „Lauf locker“. Wintersport
  ist eine eigene Kategorie (Lila) in Kalender, Wochenumfang, Aktivitäten und Belastung; im Soll/Ist zählt er zur
  Ausdauer gesamt, nie zu Schwimmen, Rad oder Lauf, und nie zu den Triathlon-Stunden. Ski alpin und Snowboard
  stehen dort mit, sind aber keine Ausdauer.
- [x] **5 · Test-Datum per Link und Abnahme:** `?heute=JJJJ-MM-TT` im Link zeigt die Seite an einem anderen Tag
  (`js/clock.js`): Streifen „Testansicht“ mit „Beenden“, 09:00 Uhr, ohne Garmin-Bereitschaft (kein „angepasst“),
  ohne Hinweise zum Datenstand, Ist nur bis zu diesem Tag, auch offline aus dem Service Worker. Im Wochenblatt ist
  Gesamt-Soll = Summe der Zeilen: „Locker ankommen“ zählt nicht, Termine haben eine eigene Zeile „Wettkampf“.
  Abnahme-Liste mit Links in `README.md`, dieselbe Prüfung automatisch in `tests/browser/abnahme.mjs`.
- [x] **6 · Gym: Oberkörper + 2× Legs:** Ab 12.01. Mo und Do Leg Day (beide hart, je 70 min), Fr Oberkörper. Der
  Gym-Tracker erkennt „Oberkörper“ und mehrere Einträge pro Einheit (z. B. „Legs 4x10x200 + Beinstrecker 3x12x60“),
  Karten nur noch für Bankdrücken, Beinpresse und Beinstrecker. Ohne @Ort gilt ab 12.01. „Konstanz“ (nicht in Reise
  und Trainingslager), Maschinen werden nur dort verglichen. Unter „Heute dran“ stehen die Ziele der Gym-Einheit,
  Split-Verteilung Oberkörper/Legs mit Hinweis „Legs kommen zu kurz“. Neues Soll: Vorlage 19 h statt 18,8 h.
- [x] **7 · Kalorienziel pro Tag, Garmin-Löschungen übernehmen:** Unter „Heute dran“ steht „Essen heute: mindestens
  ca. … kcal“ (`js/energy.js`, Einstellungen `energy`): Grundumsatz + Alltag aus Garmin + Training heute (Schwimmen
  aus Zeit und Tempo, sonst Garmins kcal oder MET-Richtwert, offene Einheiten mit dem eigenen Schnitt der letzten
  8 Wochen) + Zuschlag, wenn das Gewicht sinkt. Antippen zeigt die Aufschlüsselung. Das Garmin-Update speichert
  dafür kcal je Tag und je Einheit. In Garmin gelöschte Einheiten verschwinden im neu abgefragten Zeitraum (mehr als
  5 auf einmal: nur Warnung).
- [x] **8 · Leistungstests im Plan, Garmin morgens frisch, Texte aus der Saison:** FTP-Test Mi 27.01. und CSS-Test
  Fr 29.01. stehen als echte Einheiten im Plan (`season.tests`), die Ergebnisse mit Datum in `prediction.bike.ftpTests`
  und `prediction.swim.cssTests`. Watt (`{ss}`, `{p2}`) und CSS-Tempo (`{css}`) kommen aus dem neuesten Ergebnis,
  dazu ein Hinweis, wenn der Wert vor der Reise gemessen, über 8 Wochen alt oder noch nicht eingetragen ist.
  Garmin-Werte von gestern passen den Plan nie an (Markierung „gestern“, Link „Garmin jetzt holen“), Garmin läuft
  zusätzlich nach jedem Strava-Update. Häufigkeiten, Stunden und Monate in Texten kommen aus `js/data.js`, der Kopf
  zeigt den Fokus der Phase. Prognose: „✓ Sub-12“ nur, wenn die ganze Spanne darunter liegt.


## Deine Saison

So steht sie in `js/data.js` (`season.phases`, `season.events`, `season.deload`). Ein Soll gibt es ab 12.01.2027.

| Zeitraum | Phase | Stunden pro Woche | Besonderheiten |
|---|---|---|---|
| 27.10.–11.01. | Reise | frei | kein Soll, kein Wochen-Minimum |
| 12.–24.01. | Wiedereinstieg | 10–12 h, steigend | 12.–14.01. nur „Locker ankommen“ (zählt nicht ins Soll), keine harten Einheiten |
| 25.01.–19.02. | Grundlage | 12–15 h, steigend | FTP-Test Mi 27.01., CSS-Test Fr 29.01. |
| 20.–28.02. | Trainingslager | 15–18 h | kein Gym; Termin „Trainingslager“ 20.–27.02. |
| 01.03.–18.04. | Aufbau | 17,5–25 h, steigend | Erholungswochen ab 01.03. und 29.03. (70 % der Vorwoche); Marathon in Zone 2 Mitte/Ende März (Datum offen, 4 h) |
| 19.–30.04. | Wettkampf | ~10 h | Konstanzer Triathlon Sa 24.04. (Sprint, 1,25 h) |
| 01.–31.05. | Reise (Mai) | 6–10 h | Plan mit Soll, aber kein Rad |
| 01.–13.06. | Rennspezifisch | 14–16 h | |
| 14.–27.06. | Taper & Rennen | 6–9 h, fallend | Ironman Frankfurt So 27.06. (Dauer = Summe der Zielzeiten, 11:40 h) |

**Mai (erledigt):** Der Mai ist kein Flex-Block mehr, sondern die Phase „Reise (Mai)“ mit eigenem Soll ohne Rad.
Der frühere Hinweis dazu und die Schritte C3 und G1 sind damit erledigt bzw. entfallen. Den fehlenden Rad-Umfang
im Mai fängt der Aufbau mit den umfangreichsten Wochen der Saison ab.

## So liest du die Roadmap

- **Jeder Schritt ist ein eigener Auftrag und ein eigener Pull Request.** Du schreibst zum Beispiel:
  „Setz ‚Hinweise des Tages‘ aus ROADMAP.md um. Sag mir vorher kurz deinen Plan.“
- **Größe:** klein = unter einer Stunde Arbeit für Claude, mittel = ein bis zwei Stunden, groß = mehrere Stunden
  und besser in einer frischen Sitzung.
- **Modell:** „normal“ heißt, das normale Modell reicht (z. B. Sonnet). „stark“ heißt, nimm das stärkste Modell
  (z. B. Opus oder Fable), weil viele Stellen gleichzeitig stimmen müssen.
- **Prüfen am iPad:** Nach dem Mergen ein bis zwei Minuten warten, dann die Seite neu laden (↻ oder runterziehen).
- **Reihenfolge:** Unter „Später“ frei wählbar; nur der Tagesplan fürs Trainingslager hat einen Termin (Mitte Februar).
- **Dateinamen:** Solange `js/app.js` nicht umgebaut ist (siehe „Später“), liegt der Code der Seite dort.
- **Abhaken:** Ist ein Schritt gemergt, wird aus `[ ]` ein `[x]`.

## Läuft schon

- [x] Audit mit sechs behobenen Funden (PR #58).
- [x] Zeitzonen-Korrektur im echten Garmin-Lauf bestätigt: Am 15.11. um 07:11 Uhr Bali-Zeit (in Weltzeit noch
  der 14.11.) kam der neue Tag samt Schlafwerten an. Vor der Korrektur fehlte er bis 08:00 Uhr.
- [ ] Deine drei Schritte aus `AUDIT.md`: alte Garmin-Kopien löschen, E-Mail-Adresse verbergen (S1), fremde
  Pull Requests nie freigeben.

---

## Erledigt aus den Etappen (durch die Pakete 1–5)

Die ausführlichen Beschreibungen der alten Etappen A–G stehen in der Git-Historie (Stand nach PR #64).

- [x] **A1 (Teil) · Browser-Prüfung im Repo:** `tests/browser/abnahme.mjs` prüft die Stichtage auf iPhone und iPad,
  hell und dunkel (Paket 5). Offen bleibt die allgemeine Prüfung mit Ausfall-Szenarien (siehe „Umbau“).
- [x] **A2 Punkt 2 · Tagesvorschlag als reine Funktion:** steht in `js/plan.js` mit Test (Paket 3).
- [x] **B2 · Gelöschte Einheiten verschwinden, Datum in Ortszeit** (Paket 2).
- [x] **C1 · Saisonkalender als Daten:** anders gelöst als geplant: `season.phases` und `season.events` in
  `js/data.js`, gerechnet in `js/plan.js` und `js/phases.js`, kein eigenes `js/season.js` (Pakete 1 und 4).
- [x] **C2 · Saison anzeigen:** Kopfzeile „Noch X Tage bis …“, Termine auf der Zeitleiste und als Liste im Tab Plan
  (Paket 4). Ergebnis beim Termin und Punkt im Kalender stehen unter „Später“.
- [x] **C3 · Saisonplan mit mehreren Blöcken:** entfallen. Die Saison ist eine feste Liste, der Mai kein Flex-Block.
- [x] **D1 · Wintersport zählt richtig:** eigene Kategorie, zählt zur Ausdauer gesamt, nie zu den Triathlon-Stunden
  (Paket 4). Die Frage zum Wochen-Minimum der Reise ist entfallen, weil es keins mehr gibt.
- [x] **D2 · Soll und Ist je Woche:** Wochenkarte und Wochenblatt, je Disziplin ein Balken, Gesamt = Summe der Zeilen
  (Pakete 3–5).
- [x] **D3 (Teil) · Trainingslager:** eigene Phase ohne Gym, Kopf „Heute: Trainingslager“, hohe Garmin-Belastung nur
  als Hinweis (Pakete 1, 3, 4). Der Tagesplan fürs Lager steht unter „Später“.
- [x] **G1 · Flex-Block im Mai:** entfallen. Der Mai ist die Phase „Reise (Mai)“ mit Plan ohne Rad.

---

## Später, optional

Kein fester Termin. Je Punkt ein eigener Auftrag und Pull Request, z. B. „Setz ‚Hinweise des Tages‘ aus ROADMAP.md
um. Sag mir vorher kurz deinen Plan.“

### [ ] Tagesplan Trainingslager (bis Mitte Februar)

- **Ziel:** Für 20.–27.02. ein eigener Plan je Tag statt der normalen Wochenvorlage: lange Fahrten mit echten
  Watt, Abschnitte im Ironman-Tempo, eine Koppeleinheit, danach drei lockere Tage.
- **Braucht von dir:** Welche Sportarten gibt es dort, gibt es ein Schwimmbad (siehe unten, Frage 2)?
- **Größe:** mittel. **Modell:** normal.

### [ ] Prognose nach dem FTP-Test

- **Ziel:** Den Testwert mit Datum einzutragen und „FTP zu alt“ zu melden, ist seit Paket 8 erledigt. Offen: Die
  Prognose zeigt als Liste, was ihr noch fehlt: „So wird die Prognose genauer“ (kein Schwimmtest, kein langer Lauf,
  FTP-Test zu alt …; alter Schritt F1). Später prüft sie die Rad-Zeit an echten langen Fahrten (über 90 km) und nennt
  eine angepasste Zeit, wenn das Modell mehr als 5 % daneben liegt (alter Schritt F3).
- **Größe:** klein (F1) und mittel (F3). **Modell:** normal (F1), stark (F3).

### [ ] Hinweise des Tages (alter Schritt C4)

- **Ziel:** Ein bis drei klare Hinweise unter „Heute“ nach festen Regeln, ohne KI, je mit Grund und Zahl: z. B.
  Bereitschaft unter 50 oder Schlaf unter 6 h, HRV zwei Tage unter dem Normalbereich, Ruhepuls 5 Schläge über dem
  Schnitt, drei harte Tage in Folge, langer Lauf mehr als 10 % über dem längsten der letzten 4 Wochen, 48 h nach
  Leg Day, eine Woche vor einem Termin.
- **Dateien:** neu `js/hints.js` mit Test, Schwellen in `js/data.js` unter `hints`.
- **Größe:** mittel. **Modell:** normal.

### [ ] Knopf „Zusammenfassung kopieren“ (alter Schritt C5)

- **Ziel:** Ein Tipp kopiert rund 30 Zeilen mit deinem Stand (Phase, Termine, 7 und 28 Tage je Disziplin,
  Belastung, Erholung, Zone 2, 1RM, Prognose, Hinweise). Den fügst du in Claude ein und stellst deine Frage.
  Nichts verlässt das Gerät, bevor du es selbst einfügst.
- **Dateien:** neu `js/summary.js` mit Test; Knopf im Wochenblatt und im Einstellungen-Blatt.
- **Größe:** mittel. **Modell:** normal.

### [ ] Umbau `js/app.js` (alte Schritte A1–A4)

- **Ziel:** `js/app.js` (über 2.300 Zeilen) in einen Kern und eine Datei je Tab teilen, Rechnungen (Bereitschaft,
  4-Wochen-Werte) in getestete Module (`js/readiness.js`, `js/stats.js`) verschieben, doppelte Hilfsfunktionen
  zusammenfassen (`js/format.js`) und toten Code entfernen (S9, S15–S17). Vorher eine allgemeine Browser-Prüfung
  aller Tabs mit Ausfall-Szenarien und ein Test, dass die Dateilisten in `index.html` und `sw.js` gleich sind (S18).
- **Prüfen am iPad:** Alle Tabs sehen aus wie vorher, dieselben Zahlen.
- **Größe:** groß, in mehreren Pull Requests. **Modell:** stark.

### [ ] Sicherheit (B3, B4, S1)

- **B3 · Garmin-Update einfrieren:** genaue Version von `garminconnect` mit Prüfsummen festschreiben, Actions auf
  aktuelle Versionen heben (S3, S4). Klein.
- **B4 · Weniger öffentlich preisgeben:** In `data/z2-metrics.json` Startzeit plus Sportart statt der Strava-Nummer
  als Schlüssel (S5). Klein.
- **S1 · E-Mail-Adresse in der Historie:** dein Schritt aus `AUDIT.md`.

### Weitere Ideen aus den alten Etappen

- **A5 · Kleine Absicherungen:** Warnung bei geänderten Puls-Zonen (S10), Prognose-Verlauf nicht still neu anfangen
  (S12), Offline-Kopie auch bei Server-Fehlern (S11), `robots.txt` entfernen (S2), ⓘ-Text zum 1RM (S19).
- **B1 · Garmin-Lauf zu festen Zeiten anstoßen** (S6), z. B. nach jedem Strava-Update.
- **D4 · Darstellung auf dem kleinen iPhone:** „Bereitschaft“ bricht um (S20), Kalender-Kästchen (S13), Pfeil-Kontrast
  im Wochenblatt (S14).
- **E1/E2 · Lange Läufe und Marathon-Karte:** Aufbau der langen Läufe bis zum Marathon, Karte mit Pulsband und
  Richt-Pace, Erholung danach.
- **F4 · Ergebnis beim Termin:** Konstanzer Triathlon mit Zeit je Disziplin; dazu ein Punkt an Termin-Tagen im
  Kalender. Am Termin-Tag selbst bekommt der Wettkampf in „Heute dran“ noch keinen Haken „erledigt“.
- **G2/G3 · Rennwochen, Renntag-Karte, nach dem Rennen:** Taper-Regeln, Ziel-Zeiten je Abschnitt offline, danach
  Ergebnis gegen Prognose und „Saison abgeschlossen“.
- **Kleinigkeiten aus den Paketen:** Die Wochenkarte zeigt montags und dienstags die Vorwoche (Absicht, als
  Rückblick); das Wort „Erholungswoche“ steht nirgends, nur das kleinere Soll zeigt sie; im Taper bleiben die
  Kraft-Minuten voll; auf Strava gelöschte Fahrten zählen im Ist über Garmin weiter (seit Paket 7 hilft es, sie auch in Garmin zu löschen); Filterknöpfe unter „Alle
  Aktivitäten“ sind 32 px hoch; seit Paket 6 steht auch in Rennwochen donnerstags ein harter Leg Day (22.04. zwei
  Tage vor dem Sprint, 24.06. drei Tage vor dem Ironman), gehört zu den Taper-Regeln (G2).

## Wo die „Später“-Punkte aus dem Audit gelandet sind

| Punkt | Thema | Schritt |
|---|---|---|
| S1 | E-Mail-Adresse in der Historie | dein Schritt in `AUDIT.md` |
| S2 | `robots.txt` wirkt nicht | Später: A5 |
| S3 | Garmin-Bibliothek nicht eingefroren | Später: Sicherheit (B3) |
| S4 | veraltete Bausteine im Garmin-Update | Später: Sicherheit (B3) |
| S5 | Strava-Nummern öffentlich | Später: Sicherheit (B4) |
| S6 | GitHub lässt geplante Läufe aus | Später: B1 |
| S7 | gelöschte Einheiten bleiben stehen | erledigt (B2, Paket 2) |
| S8 | Datum des Strava-Stands in deutscher Zeit | erledigt (B2, Paket 2) |
| S9 | leere Disziplin zeigt „NaN“ | Später: Umbau |
| S10 | geänderte Puls-Zonen ohne Warnung | Später: A5 |
| S11 | Offline-Kopie bei Server-Fehlern | Später: A5 |
| S12 | defekter Prognose-Verlauf | Später: A5 |
| S13 | Kalender-Kästchen auf dem iPhone | Später: D4 |
| S14 | Pfeil-Kontrast im Wochenblatt | Später: D4 |
| S15 | `js/app.js` zu groß | Später: Umbau |
| S16 | doppelte Hilfsfunktionen | Später: Umbau |
| S17 | toter Code | Später: Umbau |
| S18 | Datei-Liste doppelt gepflegt | Später: Umbau |
| S19 | 1RM bei einer Wiederholung | Später: A5 |
| S20 | „Bereitschaft“ bricht um | Später: D4 |

## Was ich von dir noch brauche

Die Antworten ändern keinen Code, nur Einträge in `js/data.js`. Du kannst sie jederzeit nachreichen.

1. **Marathon:** Welches Datum, sobald es feststeht?
2. **Trainingsreise im Februar:** Welche Sportarten, und gibt es dort ein Schwimmbad?
3. ~~**Mai:** Was kannst du unterwegs trainieren?~~ Beantwortet: Laufen, Schwimmen, Gym, kein Rad.
4. ~~**Winter bis 19.02.:** Soll-Stunden oder nur Richtwerte?~~ Beantwortet: Soll ab 12.01.2027.
5. **Konstanzer Triathlon:** Voll auf Zeit oder als Trainingsrennen?
6. **Bezeichnungen:** Die Zeiträume stehen öffentlich im Repo. Sollen sie neutral heißen („Flex-Block“) statt
   „Reise“?

## Bewusst nicht geplant

- **Kein KI-Coach in der App.** Hinweise kommen aus festen Regeln. Für Fragen gibt es den Kopier-Knopf.
- **Keine Anmeldung, kein Server, keine Datenbank.** Die Seite bleibt statisch und kostenlos.
- **Kein erfundener Trainingsplan.** Der Tagesvorschlag kommt aus deiner eigenen Wochenvorlage (`season.week`),
  passend zu Phase, Terminen und Bereitschaft; die App erfindet keine neuen Einheiten.
- **Keine neuen Abhängigkeiten.**
