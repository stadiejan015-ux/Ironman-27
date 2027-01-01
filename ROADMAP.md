# Roadmap: vom Dashboard zum Trainings-Cockpit

Stand: 25.12.2026 (Pakete 1–9 fertig). Ziel: Ironman Frankfurt am 27.06.2027. Grundlage ist der Prüfbericht in [`AUDIT.md`](AUDIT.md).

Die App soll drei Dinge können: alle Daten aus Strava und Garmin im Überblick zeigen, deinen Trainingsstand
ehrlich einordnen und eine realistische Zielzeit nennen. Ohne KI-Coach und ohne laufende Kosten.

## Reihenfolge bis 11.01.2027 (Planstart)

Diese neun Pakete kamen vor allen anderen Schritten, je Paket ein Pull Request. Alle neun sind fertig.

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
- [x] **9 · Ganze App durchgesehen, Weg bis zum Renntag lückenlos:**
  - Plan: keine Kraft kurz vor Rennen, langer Lauf wächst gleichmäßig, Einheiten im Renntempo vor Frankfurt, Texte passend
    zur Dauer, getauschte Tage zählen.
  - Neu: „Morgen“, Wochenplan und Alle Wochen, Hinweise des Tages (C4), Verpflegung, Rennplan mit Packliste (G2/G3),
    Zusammenfassung kopieren (C5), Plan als Kalender-Abo.
  - Prognose: Schwimmen aus mindestens 5 Einheiten, „Was dein Ziel braucht“ (F1), Gegenprobe mit deiner besten langen
    Fahrt (F3, Teil).
  - Absicherungen (A5, D4, S2, S9–S14, S17–S20, W7–W9) und automatische Tests bei jedem Pull Request.

## Neuer dunkler Look

- [x] **Stufe 1 · Look auf allen Seiten:** Bergbild statt Schwarz, halbdurchsichtige Karten, Creme statt
  Rot, mehr Breite am Laptop. Dazu zwei Fehler im Tab Training behoben (Schwimm-Karte ragte in die Rad-Karte, „Reise“ im
  Kalender abgeschnitten).
- [x] **Stufe 2a · „Heute“ neu aufgebaut** (Idee B): Satz des Tages, drei gleich hohe Spalten, schmale Leiste darunter.
- [ ] **Stufe 2b · „Erholung“ im selben Stil**, erst nach dem OK zu „Heute“.

## Muskel-Anzeige

- [x] **Muskeln im Tab Training:** zwei Figuren, Heute oder 7 Tage, geschätzt aus Sportart, Dauer, Belastung und Gym-Sätzen.
- [ ] **Deine Übungsliste eintragen:** Leg Day und Oberkörper mit Arbeitssätzen (`muscles.routine` in `js/data.js`), bis dahin gelten
  die Übungen aus der Wochenvorlage.

## Deine Saison

So steht sie in `js/data.js` (`season.phases`, `season.events`, `season.deload`). Ein Soll gibt es ab 11.01.2027.

| Zeitraum | Phase | Stunden pro Woche | Besonderheiten |
|---|---|---|---|
| 27.10.–27.12. | Reise | frei | kein Soll, kein Wochen-Minimum |
| 28.12.–10.01. | Frei nach Gefühl | frei | nur Lauf-Anker: 2–3 lockere Läufe pro Woche |
| 11.–17.01. | Einstiegswoche | 8–10 h | alles locker, nur ein Leg Day, Freitag frei |
| 18.–24.01. | Wiedereinstieg | 10–12 h | keine harten Einheiten |
| 25.01.–19.02. | Grundlage | 12–15 h, steigend | FTP-Test Mi 27.01., CSS-Test Fr 29.01. |
| 20.–28.02. | Trainingslager | 15–18 h | kein Gym; Termin „Trainingslager“ 20.–27.02. |
| 01.03.–18.04. | Aufbau | 17,5–25 h, steigend | Erholungswochen ab 01.03. und 29.03. (70 % der Vorwoche); Marathon in Zone 2 Mitte/Ende März (Datum offen, 4 h) |
| 19.–30.04. | Wettkampf | ~10 h | Konstanzer Triathlon Sa 24.04. (Sprint, 1,25 h) |
| 01.–31.05. | Reise (Mai) | 6–10 h | Plan mit Soll, aber kein Rad |
| 01.–13.06. | Rennspezifisch | 14–16 h | Lange Fahrt und Koppellauf im Renntempo, Freiwasser mit Neo |
| 14.–27.06. | Taper & Rennen | 6–9 h, fallend | Kein Leg Day ab 17.06., keine Kraft ab 22.06.; Ironman Frankfurt So 27.06. (Dauer = Summe der Zielzeiten, 11:40 h) |

**Mai (erledigt):** Der Mai ist kein Flex-Block mehr, sondern die Phase „Reise (Mai)“ mit eigenem Soll ohne Rad.
Der frühere Hinweis dazu und die Schritte C3 und G1 sind damit erledigt bzw. entfallen. Den fehlenden Rad-Umfang
im Mai fängt der Aufbau mit den umfangreichsten Wochen der Saison ab.

## So liest du die Roadmap

- **Jeder Schritt ist ein eigener Auftrag und ein eigener Pull Request.** Du schreibst zum Beispiel:
  „Setz ‚Tagesplan Trainingslager‘ aus ROADMAP.md um. Sag mir vorher kurz deinen Plan.“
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

Kein fester Termin. Je Punkt ein eigener Auftrag und Pull Request, z. B. „Setz ‚Garmin-Update absichern‘ aus
ROADMAP.md um. Sag mir vorher kurz deinen Plan.“

### [ ] Tagesplan Trainingslager (bis Mitte Februar)

- **Ziel:** Für 20.–27.02. ein eigener Plan je Tag statt der normalen Wochenvorlage: lange Fahrten mit echten
  Watt, Abschnitte im Ironman-Tempo, eine Koppeleinheit, danach drei lockere Tage.
- **Braucht von dir:** Welche Sportarten gibt es dort, gibt es ein Schwimmbad (siehe unten, Frage 2)?
- **Größe:** mittel. **Modell:** normal.

### [ ] Prognose an langen Fahrten nachstellen (alter Schritt F3)

- **Ziel:** Die Gegenprobe zeigt seit Paket 9, wie lange deine beste echte lange Fahrt auf der Rennstrecke dauern würde.
  Offen ist, die Prognose selbst danach zu richten, wenn sie mehr als 5 % daneben liegt. Das lohnt sich erst mit frischen
  Fahrten über 90 km im Frühjahr und dem neuen FTP-Wert vom 27.01.
- **Größe:** mittel. **Modell:** stark.

### [ ] Umbau `js/app.js` (alte Schritte A1–A4)

- **Ziel:** `js/app.js` (fast 2.800 Zeilen) in einen Kern und eine Datei je Tab teilen, Rechnungen (Bereitschaft,
  4-Wochen-Werte) in getestete Module (`js/readiness.js`, `js/stats.js`) verschieben und doppelte Hilfsfunktionen
  zusammenfassen (`js/format.js`; S15, S16). Vorher eine allgemeine Browser-Prüfung aller Tabs mit Ausfall-Szenarien.
  Der Test, dass die Dateilisten in `index.html` und `sw.js` gleich sind, steht seit Paket 9 (`tests/sw.test.js`).
- **Prüfen am iPad:** Alle Tabs sehen aus wie vorher, dieselben Zahlen.
- **Größe:** groß, in mehreren Pull Requests. **Modell:** stark.

### [ ] Garmin-Update absichern (B3, der nächste sinnvolle Schritt)

- **Ziel:** Das Garmin-Update bekommt dein Garmin-Passwort. Deshalb soll es immer genau dieselbe, geprüfte Version der
  Bibliothek `garminconnect` nehmen (mit Prüfsummen), aktuelle Bausteine von GitHub nutzen (S3, S4) und nur auf `main`
  laufen, nie auf einem Arbeitszweig.
- **Warum ein eigener Schritt:** Ob es klappt, zeigt erst der erste echte Lauf nach dem Mergen. Geht etwas schief, soll nur
  dieser eine Schritt zurückgenommen werden.
- **Prüfen am iPad:** Nach dem Mergen unter Actions → Garmin-Update → Run workflow. Grüner Haken = es läuft.
- **Größe:** klein. **Modell:** normal.

### [ ] Weniger öffentlich preisgeben (B4, S1)

- **B4:** In `data/z2-metrics.json` Startzeit plus Sportart statt der Strava-Nummer als Schlüssel (S5). Klein.
- **S1 · E-Mail-Adresse in der Historie:** dein Schritt aus `AUDIT.md`.

### Weitere Ideen aus den alten Etappen

- **E1/E2 · Marathon-Karte:** Der Aufbau der langen Läufe und die leichteren Tage rund um den Marathon stehen seit Paket 9
  im Plan. Offen ist eine Karte mit Pulsband und Richt-Pace. Lohnt sich, sobald das Datum feststeht.
- **F4 · Ergebnis beim Termin:** Konstanzer Triathlon mit Zeit je Disziplin; dazu ein Punkt an Termin-Tagen im Kalender.
- **G3 · Nach dem Rennen:** Ergebnis gegen Prognose. („Saison abgeschlossen“ steht seit Paket 9 da.)
- **Kleinigkeiten aus den Paketen:** Die Wochenkarte zeigt montags und dienstags die Vorwoche (Absicht, als Rückblick).
  Auf Strava gelöschte Fahrten zählen im Ist über Garmin weiter; seit Paket 7 hilft es, sie auch in Garmin zu löschen.

## Wo die „Später“-Punkte aus dem Audit gelandet sind

| Punkt | Thema | Schritt |
|---|---|---|
| S1 | E-Mail-Adresse in der Historie | dein Schritt in `AUDIT.md` |
| S2 | `robots.txt` wirkt nicht | erledigt (Paket 9) |
| S3 | Garmin-Bibliothek nicht eingefroren | Später: Garmin-Update absichern (B3) |
| S4 | veraltete Bausteine im Garmin-Update | Später: Garmin-Update absichern (B3) |
| S5 | Strava-Nummern öffentlich | Später: Weniger öffentlich preisgeben (B4) |
| S6 | GitHub lässt geplante Läufe aus | erledigt (B1, Paket 8: Garmin läuft nach jedem Strava-Update) |
| S7 | gelöschte Einheiten bleiben stehen | erledigt (B2, Paket 2) |
| S8 | Datum des Strava-Stands in deutscher Zeit | erledigt (B2, Paket 2) |
| S9 | leere Disziplin zeigt „NaN“ | erledigt (Paket 9) |
| S10 | geänderte Puls-Zonen ohne Warnung | erledigt (Paket 9) |
| S11 | Offline-Kopie bei Server-Fehlern | erledigt (Paket 9) |
| S12 | defekter Prognose-Verlauf | erledigt (Paket 9) |
| S13 | Kalender-Kästchen auf dem iPhone | erledigt (Paket 9), auf dem iPhone SE (320 px) weiter schmaler |
| S14 | Pfeil-Kontrast im Wochenblatt | erledigt (Paket 9) |
| S15 | `js/app.js` zu groß | Später: Umbau |
| S16 | doppelte Hilfsfunktionen | Später: Umbau |
| S17 | toter Code | erledigt (Paket 9) |
| S18 | Datei-Liste doppelt gepflegt | erledigt (Paket 9: ein Test vergleicht beide Listen) |
| S19 | 1RM bei einer Wiederholung | erledigt (Paket 9: im Hilfetext erklärt) |
| S20 | „Bereitschaft“ bricht um | erledigt (Paket 9) |

## Was ich von dir noch brauche

Die Antworten ändern keinen Code, nur Einträge in `js/data.js`. Du kannst sie jederzeit nachreichen. „Heute“ erinnert
dich an den Marathon und das Trainingslager, wenn es Zeit wird.

1. **Marathon:** Welches Datum? Am besten passt Sa 27.03., danach kommt die Erholungswoche.
2. **Trainingsreise im Februar:** Welche Sportarten, und gibt es dort ein Schwimmbad?
3. ~~**Mai:** Was kannst du unterwegs trainieren?~~ Beantwortet: Laufen, Schwimmen, Gym, kein Rad.
4. ~~**Winter bis 19.02.:** Soll-Stunden oder nur Richtwerte?~~ Beantwortet: Soll ab 11.01.2027.
5. **Konstanzer Triathlon:** Voll auf Zeit oder als Trainingsrennen?
6. **Bezeichnungen:** Die Zeiträume stehen öffentlich im Repo. Sollen sie neutral heißen („Flex-Block“) statt
   „Reise“?
7. **Aufbau (01.03.–18.04.):** 17,5–25 h pro Woche liegen weit über deiner größten Woche bisher (13,9 h). Soll ich den
   Aufbau begrenzen, z. B. auf 18 h? Die langen Einheiten sollen dabei bleiben, nur die kurzen werden kürzer. Dafür braucht es
   eine kleine neue Regel: Nur die Stunden zu senken würde auch die lange Fahrt von 5:30 auf 3:45 h kürzen.
8. **Rad-Ziel 5:15 h:** Dafür bräuchtest du nach dem Modell 342 W FTP, heute sind es 286 W. Neu festlegen nach dem Test am
   27.01.?
9. **Startzeit in Frankfurt:** Sobald sie in der Athleten-Info steht, zeigt der Rennplan echte Uhrzeiten.

## Bewusst nicht geplant

- **Kein KI-Coach in der App.** Hinweise kommen aus festen Regeln. Für Fragen gibt es den Kopier-Knopf.
- **Keine Anmeldung, kein Server, keine Datenbank.** Die Seite bleibt statisch und kostenlos.
- **Kein erfundener Trainingsplan.** Der Tagesvorschlag kommt aus deiner eigenen Wochenvorlage (`season.week`),
  passend zu Phase, Terminen und Bereitschaft; die App erfindet keine neuen Einheiten.
- **Keine neuen Abhängigkeiten.**
