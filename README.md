# Ironman 27 – Trainings-Cockpit

Eine statische Website, die einen strukturierten Überblick über mein Ironman-Training gibt.
Prüfbericht zu Sicherheit, Fehlerfällen, Berechnungen und Struktur: [`AUDIT.md`](AUDIT.md).
Geplante Weiterentwicklung in einzelnen Schritten: [`ROADMAP.md`](ROADMAP.md). Regeln für die Arbeit mit Claude:
[`CLAUDE.md`](CLAUDE.md).

- **Countdown & aktuelle Phase** bis zum Renntag
- **Die letzten 4 Wochen** – Umfang je Disziplin im Vergleich zur Vorperiode, FTP, Streak
- **Wo du gerade stehst** – Highlights wie in Apple Health: je Sport ein kurzer Satz und eine Kennzahl
- **Saisonplan** – feste Phasenliste vom Anmeldetag bis zum Renntag (`season.phases` in `js/data.js`)
- **Wochenumfang** – gestapelte Stunden Schwimmen/Rad/Laufen (optional inkl. Kraft, Wintersport & Sonstiges, Tabellenansicht)
- **Vorausschau** – „Morgen“ in „Heute“, der Wochenplan Mo–So zum Blättern und alle Wochen bis zum Rennen
- **Hinweise des Tages** – höchstens drei, nach festen Regeln, je mit Grund und Zahl (z. B. „Heute höchstens 40 min laufen“)
- **Rennprognose** – realistische Zielzeit mit Spanne, dazu „Was dein Ziel braucht“
- **Rennplan** – Zwischenzeiten, Verpflegung und Packliste für den Renntag
- **Plan im Kalender** – jede Einheit im Kalender von iPhone und iPad, als Abo
- **Frage an Claude** – „Zusammenfassung kopieren“ macht aus deinem Stand einen kurzen Text zum Einfügen
- **Ist / Soll** – je Woche Schwimmen, Rad, Laufen, Kraft, Wettkampf und gesamt gegen die Wochenvorlage (ab 11.01.2027)
- **Testansicht** – mit `?heute=JJJJ-MM-TT` im Link zeigt die Seite einen anderen Tag (zum Prüfen, nichts wird gespeichert)
- **Termine** – Countdown im Kopf von „Heute“, Markierungen auf der Zeitleiste und eine Liste im Tab Plan
- **Muskeln** – zwei Figuren zeigen, welche Muskeln heute oder in den letzten 7 Tagen beansprucht wurden (geschätzt)
- **Disziplinen** – Kennzahlen, Pace-Verlauf und Wochenkilometer
- **Rennvorbereitung** – längste Einheit vs. Renndistanz und Zielzeiten
- **Aktivitäten** – die neuesten 5, „Alle anzeigen ›“ öffnet die ganze Liste mit Filter

## Ansehen

Kein Build-Schritt nötig: `index.html` im Browser öffnen. Für GitHub Pages:
*Settings → Pages → Deploy from branch* und den Branch/Root-Ordner auswählen.

## Als App installieren (iPad / iPhone)

1. Die Seite in **Safari** öffnen: https://stadiejan015-ux.github.io/Ironman-27/
2. Auf das **Teilen-Symbol** tippen (Quadrat mit Pfeil nach oben).
3. **„Zum Home-Bildschirm“** wählen und mit **„Hinzufügen“** bestätigen.

Die App „Ironman 27“ startet dann im Vollbild ohne Browser-Leiste. Aktualisieren: Knopf ↻ oben rechts; kommt die
App nach mehr als 15 Minuten wieder in den Vordergrund, lädt sie die Daten selbst neu. Offline zeigt sie den
zuletzt geladenen Stand mit einem Hinweis „Offline · Daten: …“.
Technik: `manifest.webmanifest`, Service Worker `sw.js` (immer zuerst das Netz, offline und bei einem Fehler des
Servers die gespeicherte Kopie), `js/pwa.js`; Icons erzeugt `node scripts/make_icons.js` aus einer SVG (braucht Playwright).

**Verhalten wie eine iOS-App** (`js/native.js` mit reinen Funktionen, Tests: `node tests/native.test.js`):

- **Großer Titel:** Oben liegt eine unsichtbare Leiste. Verschwindet der große Tab-Titel beim Scrollen darunter,
  wird sie im selben Maß durchscheinend und zeigt den kleinen Titel: auf dem iPhone mittig, auf dem iPad links
  neben der Tab-Kapsel.
- **Tabs:** Jeder Tab merkt sich seine Scroll-Position. Tippen auf den aktiven Tab scrollt weich nach ganz oben.
  Das klappt auch, wenn gerade ein Abschnitt wie `#gym` in der Adresse steht.
- **Runterziehen zum Aktualisieren:** Nur im Home-Bildschirm-Modus auf Touch-Geräten; im Browser macht Safari das
  selbst. Beim Ziehen erscheint nach und nach ein kleiner iOS-Spinner. Über die Schwelle gezogen und losgelassen,
  lädt die Seite neu wie mit ↻. Das Scrollen wird dabei nie blockiert.
- **Start ohne Aufblitzen:** Es gibt Startbilder in Hell und Dunkel für die gängigen iPhones und iPads; sie erzeugt
  `node scripts/make_startup.js` ohne Abhängigkeiten. Die gewählte Darstellung (Einstellungen) greift schon vor dem
  ersten Bild. Bis die Inhalte gezeichnet sind, stehen graue Platzhalter in ihrer späteren Größe da, auch für
  Zone 2 und den Prognose-Verlauf, die nachgeladen werden. Damit ein neues Startbild greift, die App einmal vom
  Home-Bildschirm entfernen und neu hinzufügen.
- **Übergänge:** Beim Tab-Wechsel blendet der neue Tab kurz ein (200 ms). Die Zahlen in den Ringen und in den
  großen Kacheln zählen beim ersten Anzeigen hoch, im selben Tempo wie die Ringe. Das passiert einmal pro Kachel und
  Sitzung, Uhrzeiten und Pace zählen nicht.
- **Eigene Ansicht von rechts:** Lange Listen zeigen im Tab nur die ersten Einträge und „Alle anzeigen ›“. Das
  öffnet eine eigene Ansicht, die von rechts hereinschiebt, mit „‹ Training“ bzw. „‹ Plan“ oben links. Zurück geht
  es auch durch Wischen vom linken Rand (folgt dem Finger, Schnippen reicht), mit Esc, mit dem Zurück des Browsers
  oder durch erneutes Tippen auf den Tab. Adressen: `#training-aktivitaeten` (alle Aktivitäten mit Filter) und
  `#plan-phasen` (alle Phasen).
- **Bewegung reduzieren:** Kein Einblenden, kein Hochzählen, kein Pulsieren der Platzhalter, und der Spinner
  dreht sich nicht. Die Ansicht von rechts blendet nur ein.

## Automatische Aktualisierung

Die Strava-Daten liegen in [`js/strava-data.js`](js/strava-data.js) und werden dreimal am Tag
von einer geplanten Claude-Aufgabe aktualisiert (Ablauf: [`scripts/UPDATE.md`](scripts/UPDATE.md),
Zusammenführen: [`scripts/update_strava.py`](scripts/update_strava.py)). Der Stand und die nächsten Uhrzeiten in
deiner Ortszeit stehen im Einstellungen-Blatt unter „Über die Daten“. Die Seite kennt die Startzeiten aus
`freshness.stravaRunsUtc` in `js/data.js`; wird die geplante Aufgabe verschoben, gehört die neue Zeit dorthin.
Die geplante Aufgabe neu anlegen (unabhängig von einem Chat): [`scripts/STRAVA_AUFGABE.md`](scripts/STRAVA_AUFGABE.md).

- **Gelöscht, geändert, nachgereicht:** Jedes Update holt die Einheiten der letzten 14 Tage (alle Seiten) und
  gleicht diesen Zeitraum vollständig ab (`--since`). Was du auf Strava löschst, verschwindet nach dem nächsten
  Update auch hier, samt Zone-2-Werten in `data/z2-metrics.json` (das macht
  [`scripts/process_streams.js`](scripts/process_streams.js) bei jedem Lauf). Eine geänderte Sportart ersetzt
  den alten Eintrag, nachträglich hochgeladene Einheiten kommen dazu. Der Bericht der geplanten Aufgabe nennt jede
  gelöschte Einheit mit Datum, Sportart und Name.
- **Schutz:** Liefert Strava für den Zeitraum gar nichts, wird nichts gelöscht. Mehr als 3 Löschungen auf einmal
  macht das Skript nur mit `--force`; sonst meldet es die Liste und lässt alles stehen.
- **Umbenannte Felder:** Nennt Strava eine Angabe plötzlich anders, bleibt der alte Wert stehen und das Update meldet eine
  WARNUNG. Fehlt den Einheiten die Dauer, schreibt es gar nichts. Einen Lauf mit unbekannten Feldern wertet es nicht aus,
  statt ihn falsch zu speichern.
- **Älter als 14 Tage:** Löschst du etwas Älteres, braucht es einmal ein Update mit früherem Start, z. B. „Strava-Update
  laut scripts/UPDATE.md, aber ab 27.06.“ (Ablauf in `UPDATE.md`, Abschnitt „Gelöschte Einheiten, die älter als
  14 Tage sind“).
- **Stand-Datum:** `snapshotDate` ist das Update-Datum (deutsche Zeit) oder das Datum der neuesten Einheit, wenn
  das später liegt. So zählt ein Lauf am Bali-Morgen sofort in den 4-Wochen-Werten mit.
- Tests: `python3 tests/update_strava_test.py` und `node tests/process_streams.test.js`.

## Tabs

Die Seite ist in vier Tabs aufgeteilt, wie eine iOS-App:

| Tab | Inhalt |
|---|---|
| **Heute** | Satz des Tages, Bereitschaft, Heute dran, Morgen, Essen heute, Hinweise, Countdown, Prognose, Woche, Zuletzt gemacht |
| **Training** | Muskeln, Gym, Kalender, Die letzten 4 Wochen, Umfang, Disziplinen, Aktivitäten |
| **Erholung** | Erholung & Form, Zone 2 |
| **Plan** | Wochenplan, Alle Wochen, Rennplan, Wo du gerade stehst, Saisonplan, Rennvorbereitung |

- **Tab-Leiste:** Auf dem iPhone sitzt sie unten (durchscheinend), auf dem iPad schwebt sie oben als Kapsel.
- **Adressen:** Umschalten geht über `#heute`, `#training`, `#erholung` und `#plan`. Alte Anker wie `#zone2` öffnen
  den passenden Tab und scrollen hin.
- **Überschriften:** Abschnitte lassen sich nicht mehr einklappen. Lange Listen sind stattdessen gekürzt (siehe
  „Eigene Ansicht von rechts“ oben).
- **Verhalten:** Jeder Tab merkt sich seine Scroll-Position. Erneutes Tippen auf den aktiven Tab scrollt nach oben.
- **Knöpfe:** Neben „Heute“ stehen Aktualisieren und das Zahnrad. Das Zahnrad öffnet ein Blatt mit dem
  Erscheinungsbild (Automatisch / Hell / Dunkel), „Frage an Claude“ (Zusammenfassung kopieren), dem Kalender-Abo und
  „Über die Daten“. Dort stehen der Datenstand von Strava und Garmin, „Garmin jetzt holen“, wann die nächsten Updates
  kommen und die Quellen. Eine Fußzeile gibt es nicht mehr.
- **Hilfetexte:** Erklärungen stehen nicht mehr als Untertitel unter den Überschriften, sondern hinter einem kleinen
  ⓘ daneben, das ein kurzes Blatt öffnet. Das gilt z. B. für das Titel-Format im Gym, die Quellen der Split-Verteilung
  und Garmins Belastung.
- **Blätter:** Sie schließen über „Fertig“, durch Wischen nach unten, Tippen daneben oder Esc.

## Design

Das Design orientiert sich an Apple Health und Apple Fitness. Alle Farben, Flächen und Schriftgrößen stehen als
Variablen am Anfang von [`css/style.css`](css/style.css).

- **Hell:** Karten ohne Rahmen und Schatten, getrennt nur durch Flächenkontrast. Apple-Systemfarben, das Akzent-Rot
  entspricht dem App-Icon. Der Inhalt ist höchstens 1100 px breit.
- **Dunkel:** Statt Schwarz ein Hintergrund, der das ganze Fenster füllt und beim Scrollen stehen bleibt: dein
  Bergbild (`img/hintergrund.webp`, `--photo`), bis es geladen ist ein dunkelblauer Verlauf (`--bg-fade`). Darauf halbdurchsichtige dunkelblaue
  Karten mit feinem hellem Rand (`--card`, `--card-edge`), der Akzent ist warmes Creme. Die Farben der Sportarten sind
  gleich geblieben, nur die Schrift für Kraft, Herz und Warnungen ist etwas heller. Auf „Heute“ und „Erholung“ ist das Bild unverändert zu sehen, bei Training, Plan und auf den
  Detailseiten ist es stark abgedunkelt (`--dim`). Detailseiten und Blätter von unten sind deckend. Weichgezeichnet werden nur
  die Leisten, damit das Scrollen flüssig bleibt. Am Laptop ist der Inhalt bis 1640 px breit (`--wrap`).
- **Hintergrundbild tauschen:** Das neue Bild muss kleiner als 400 KB sein und darf keine Metadaten enthalten (Standort,
  Kamera, Datum), denn das Repo ist öffentlich. Datei ersetzen, `--bg` auf die oberste Farbe des Bildes setzen (auch in
  `index.html` und `scripts/make_startup.js`) und die Lesbarkeit messen: `node tests/browser/kontrast.mjs` vergleicht jeden
  Text am fertigen Bildschirm mit den Bildpunkten dahinter (braucht Playwright). `node tests/style.test.js` prüft Größe,
  Metadaten, Offline-Kopie, Statusleiste und ob beide dunklen Blöcke gleich sind.
- **Schrift:** die Systemschrift (auf iPad und iPhone SF Pro), große Zahlen in SF Pro Rounded, Größen nach der
  iOS-Skala.
- **Kontrast:** Jeder Text hat mindestens 4,5:1. Wo eine Systemfarbe als Schrift zu hell wäre, gibt es eine dunklere
  Schrift-Variante (`--accent-ink`, `--good-ink`, `--warn-ink`, `--bad-ink`, Sekundärgrau im hellen Modus). Flächen,
  Balken und Punkte nutzen die Systemfarben unverändert.

Wiederkehrende Bausteine:

- **Gruppierte Listen** im Stil der iOS-Einstellungen, z. B. Wochen-Minimum, Zuletzt gemacht, Phasen, Aktivitäten
  und Bereitschaft.
- **Health-Kacheln** mit der Kategorie in Farbe, einer großen Zahl und einer grauen Einheit.
- **Highlights** („Wo du gerade stehst“): Symbol und Titel in der Sportfarbe, ein kurzer Satz und eine Kennzahl.
  Antippen öffnet ein Blatt mit dem ausführlichen Text.
- **Symbole:** Jede Sportart hat ihr Symbol. Schritte haben Fußspuren, Body Battery eine Batterie, Trainingsstatus
  und Belastung einen Trendpfeil (`icon` im Register in `js/metrics.js`).
- **Segmented Controls** für Filter.
- **Kapseln mit Häkchen** für Auswahl.
- **Text-Knöpfe** in Akzentfarbe.

Startbildschirm „Heute“:

- **Aufteilung:** Am Laptop und iPad quer drei gleich hohe Spalten (Bereitschaft, „Heute dran“ mit Hinweisen, Countdown
  und Prognose), darunter die Woche und „Zuletzt gemacht“ als schmale Leiste (ab 1150 px Breite, sonst zwei Karten). Am
  iPhone und iPad hochkant eine Spalte: Satz, Bereitschaft, „Heute dran“, Countdown und Prognose nebeneinander, Woche,
  „Zuletzt gemacht“.
- **Satz des Tages:** oben die Datumszeile, darunter ein Satz aus festen Regeln ([`js/headline.js`](js/headline.js), Test:
  `node tests/headline.test.js`). Mit Garmin-Werten von heute je nach Stufe „Gut erholt.“, „Ordentlich erholt.“, „Noch nicht
  ganz erholt.“ oder „Heute eher Pause.“, dazu „Bereitschaft 96.“ und eine Zeile mit HRV und Schlaf von heute. Der HRV-Schnitt
  zählt die 7 Tage davor (mindestens 3 Nächte). Fehlt etwas, steht das da („HRV und Schlaf von heute fehlen noch.“).
  Ist der Wert nicht von heute, heißt es „Noch kein Wert von heute. Bereitschaft gestern 96.“, ohne Garmin-Daten „Keine
  Garmin-Werte.“, nie „Gut erholt“. Am Wettkampftag steht dort der Termin.
- **Countdown:** Tage bis Frankfurt, darunter der nächste Termin, z. B. „50 Tage bis Trainingslager“. Termine ohne Datum
  (Marathon) zählen nicht. Antippen öffnet den Rennplan. In der Testansicht und ohne Garmin-Werte steht beides auch oben:
  „Noch 50 Tage bis Trainingslager · 177 bis Frankfurt“, am Termin „Heute: Konstanzer Triathlon · 64 Tage bis Frankfurt“.
- **Prognose:** dieselbe Zahl, Spanne und Zielzeit wie im Tab Plan. Antippen springt zur großen Karte dort.
- **Haupt-Karte:** Während der Reise ohne Wochen-Minimum (`flex.minimum: null`, aktuell so) gibt es keine Ringe,
  die Karte beginnt direkt mit „Heute dran“. Ist ein Wochen-Minimum eingetragen, zeigt sie es als Ringe, außen Gym, innen Ausdauer. Ein
  Schwimm-Ring kommt nur dazu, wenn Schwimmen im Minimum verlangt ist. Die Ringe sind 160 px groß auf dem iPhone und
  200 px auf dem iPad. Daneben stehen die Werte in
  Ringfarbe, darunter, was tatsächlich noch fehlt.
- **Heute dran:** Während der Reise zwei kompakte Zeilen für Gym-Split und Ausdauer. Ab der Einstiegswoche
  (11.01.2027) eine Zeile je Einheit aus der Wochenvorlage, an Doppeltagen also zwei, darunter die Phase (siehe
  „Tagesvorschlag“). Schon Erledigtes steht mit grünem Haken „erledigt“ unten, Offenes rückt nach oben; nach
  langem Wintersport steht „ersetzt durch Skitour“ (bzw. Langlauf …). Antippen klappt die Details auf. Unter einer
  offenen Gym-Einheit stehen dort die Ziele: beim Leg Day für Beinpresse und Beinstrecker, beim Oberkörper für
  Bankdrücken (während der Reise für den nächsten Split).
- **Vor Ort:** Die Zeile öffnet ein Blatt mit Schaltern für die Ausstattung.
- **Bereitschaft:** großer Ring mit dem Garmin-Wert und der Stufe, daneben (Laptop: darunter) HRV, Ruhepuls und Schlaf, jeweils
  der neueste Wert. Ist er nicht von heute, steht „gestern“ oder das Datum dabei. Jeder Wert öffnet seinen Verlauf im Tab
  Erholung. Ist die Garmin-Belastung hoch, steht darunter „Belastung hoch (Verhältnis 2,00) – im Plan eingeplant“.
- **Woche und Zuletzt gemacht:** Antippen der Woche öffnet das Wochenblatt. In der schmalen Leiste fehlt der Höhepunkt der
  Woche, er steht im Wochenblatt. Ein Eintrag bei „Zuletzt gemacht“ klappt die letzte Einheit auf.
- **Renninfos:** Distanzen und Fortschritt stehen im Tab Plan unter „Rennvorbereitung“.

**Bewegung und Bedienung** (nach den Design-Skills in `.claude/skills`):

- **Kurven:** Alle Übergänge nutzen kräftige Kurven aus `css/style.css` (`--ease-out`, `--ease-drawer`) statt der
  CSS-Standards. UI-Übergänge bleiben unter 300 ms; Blätter öffnen in 420 ms mit der iOS-Kurve und schließen in
  240 ms.
- **Blätter:** Die Abdunklung ist eine eigene Fläche und wird beim Wischen im selben Maß heller, wie das Blatt nach
  unten geht. Ein schnelles Schnippen nach unten schließt auch über kurze Strecken. Nach oben gibt das Blatt mit
  Widerstand nach, statt hart zu stoppen. Ein zweiter Finger wird ignoriert. Auf dem iPad kommt das mittige Blatt
  vollständig vom unteren Rand herein.
- **Druck-Feedback:** Knöpfe, Kapseln, Kalendertage, Tabs und Kacheln geben beim Aufsetzen des Fingers leicht nach
  (`scale(.96)` bzw. `.98`).
- **Touch:** Hover-Effekte gibt es nur mit Maus oder Trackpad. Es gibt keinen grauen Tipp-Blitz und kein Warten auf
  Doppeltippen. Langes Drücken auf Bedienelemente markiert keinen Text.
- **Bewegung reduzieren:** Blätter blenden nur ein und aus, die Ringe erscheinen ohne Animation.

Das App-Icon erzeugt `node scripts/make_icons.js`.

## Design-Skills für Claude

In [`.claude/skills/`](.claude/skills/) liegen 14 Skills von Emil Kowalski
([emilkowalski/skills](https://github.com/emilkowalski/skills), MIT-Lizenz). Sie enthalten Regeln für Design und
Animation, die Claude in jeder Session für dieses Projekt nutzen kann. Dazu gehören zum Beispiel `emil-design-eng`
(Hauptskill), `apple-design`, `mobile-native`, `animate`, `gestures` und `review-animations`. Quelle, Stand und
Lizenz stehen in [`.claude/skills/QUELLE.md`](.claude/skills/QUELLE.md).

Dazu kommt `refactoring-ui` von Wondel.ai ([wondelai/skills](https://github.com/wondelai/skills), MIT-Lizenz) für Aufbau,
Abstände, Farben und Diagramme. Der Skill ändert die App nicht von selbst, er hilft Claude erst bei einem Design-Auftrag.

## Diagramme

Alle Diagramme nutzen einen gemeinsamen Baukasten, [`js/charts.js`](js/charts.js). Darin stecken Achsen,
Gitterlinien, Linie, Balken (auch gestapelt), Punkte, Ziel- und Schwellenlinien, Legende und Leerzustand. Gezeichnet
wird in der echten Pixelbreite des Containers. Dadurch bleibt die Schrift immer 11 px groß. Bei Größenänderung,
beim Drehen und beim Öffnen einer Ansicht wird neu gezeichnet. Die Höhen sind einheitlich: 160 px (klein) und
220 px (groß).

Die Achsen haben runde Schritte (1, 2 oder 5 × 10ⁿ) und 3–5 Ticks. Sleep Score und Body Battery sind auf 0–100
begrenzt. HRV, Ruhepuls, Gewicht und 1RM beginnen nicht bei 0. Pace wird in m:ss mit Schritten von 10, 15 oder 30 s
angezeigt, schneller ist oben. Die X-Achse hat höchstens 6 Datumslabels.

Im Stil von Apple Health:

- **Kopf:** Über jedem Diagramm steht der Kernwert groß (z. B. „Ø 75 ms“), darunter der Zeitraum.
- **Antippen oder Hovern:** Eine dünne senkrechte Linie markiert den Punkt oder Balken, und sein Wert erscheint oben
  im Kopf. Antippen daneben stellt zurück. Im Belastungsdiagramm wählt Antippen die Woche.
- **Darstellung:** Balken mit runden Enden, fein gestrichelte Gitterlinien, Y-Achse rechts. Der neueste Wert bekommt
  einen Punkt in der Akzentfarbe, die laufende Woche ist hinterlegt.
- **Layout:** Die Erholungs-Diagramme stehen auf dem iPad quer zweispaltig.
- **Barrierefreiheit:** Jedes Diagramm hat `role="img"` und eine Kurzbeschreibung.

Tests: `node tests/charts.test.js`.

## Datenstand-Warnung

Ein Banner unter dem Header warnt, wenn ein automatischer Sync ausgefallen ist: Strava gelb ab 20 h, rot ab
48 h; Garmin gelb ab 10 h, rot ab 24 h (GitHub startet von den stündlich geplanten Garmin-Läufen nur 1–4 am Tag,
dazu kommt einer nach jedem Strava-Update) – mit Tipp, was zu tun ist, und „Ausblenden“ bis zum nächsten Update.
Dazu gibt es zwei graue Hinweise, wenn der Garmin-Sync selbst frisch ist (beide ab `watchDays: 2`, also ab vorgestern):

- „Deine Uhr hat seit 3 Tagen nicht mit Garmin Connect synchronisiert.“ – es fehlen alle Messwerte der Uhr (Schritte,
  Ruhepuls, Schlaf …).
- „Letzte Schlafdaten vom 20.12.“ – die Uhr synchronisiert, war aber nachts nicht am Arm. Dann fehlen Schlaf, HRV und
  Bereitschaft.

„Ausblenden“ gilt bei diesen beiden, bis sich der letzte Tag mit Werten ändert. Das Einstellungen-Blatt („Über die
Daten“) zeigt beide Zeitstempel in Gerätezeit. Grundlage: `snapshotAt` in `js/strava-data.js` (schreibt
`update_strava.py` bei jedem Lauf) und `updated` in `js/garmin-data.js`. Berechnung:
[`js/freshness.js`](js/freshness.js), Schwellen: `freshness` in `js/data.js`. Tests: `node tests/freshness.test.js`.

**Garmin-Werte nicht von heute:** Garmin-Werte passen den Plan nur an, wenn der neueste Garmin-Tag das heutige
Datum hat und Schlaf oder Garmin-Bereitschaft enthält (`Freshness.garminToday`). Sonst bleiben Tagesvorschlag und
Reise-Vorschlag ohne Anpassung, also auch keine „Gym-Pause“ wegen der Bereitschaft von gestern. Die Karte
„Bereitschaft“ in „Heute“ zeigt den letzten Wert mit der grauen Markierung „gestern“ (oder „vom 05.12.“) statt der
Stufe, einen grauen Ring und den Satz „Wert von gestern – passt den Plan heute nicht an“. Darunter steht die Zeile „Garmin jetzt holen“ (Schritte unter „Garmin“).

**Start fehlgeschlagen:** Kommt eine Datei nicht an (z. B. `js/strava-data.js`) oder bricht der Start ab, steht an
derselben Stelle eine rote Meldung mit dem nächsten Schritt statt dauerhaft grauer Platzhalter. Das prüft
`index.html` nach dem Laden des letzten Skripts: `js/app.js` setzt am Ende `window.__appReady`.

## Testansicht (Test-Datum)

Mit `?heute=JJJJ-MM-TT` im Link öffnet sich die Seite so, als wäre ein anderer Tag, z. B.
[`…/Ironman-27/?heute=2027-02-22#heute`](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-02-22#heute).
Der Teil nach `#` wählt wie immer den Tab. Damit lässt sich vor dem 11.01. prüfen, was an einem Tag im Plan steht.

- Oben steht ein Streifen „Testansicht: Mo., 22.02.2027“ mit „Beenden“. „Beenden“ öffnet dieselbe Seite und
  denselben Tab ohne Test-Datum. Ohne `?heute=` ist alles wie immer; gespeichert wird nichts. Häkchen in der
  Packliste und ausgeblendete Hinweise gelten in der Testansicht nur bis zum Neuladen.
- Uhrzeit ist 09:00 Ortszeit am Test-Datum. Alles, was „heute“ braucht, fragt eine Stelle:
  [`js/clock.js`](js/clock.js) (`Clock.current.now()`, in `js/app.js` als `nowDate()`).
- In der Testansicht wird die Garmin-Bereitschaft nicht genutzt (alte Werte, also kein „angepasst“), und die
  Hinweise zum Datenstand sind aus. Statt der Bereitschaft steht in „Heute“ der Satz „Testansicht: ohne
  Garmin-Bereitschaft, Ist-Werte nur bis heute“. Strava- und Garmin-Einheiten zählen nur bis einschließlich
  Test-Datum. Das Alter der Daten im Einstellungen-Blatt rechnet weiter mit der echten Zeit.
- Ein ungültiges Datum (z. B. `2027-02-30` oder `22.02.2027`) zeigt den Streifen „Test-Datum ungültig“, die Seite
  läuft normal.
- Funktioniert auch offline: Der Service Worker speichert je Pfad ohne `?…`, die Seite mit Parameter kommt also
  aus dem Cache.

Tests: `node tests/clock.test.js`.

## Abnahme vor dem 11.01.

Diese Liste reicht bis zum Rennen und lässt sich jederzeit durchgehen. Jeden Link am iPad in Safari öffnen (antippen genügt). Werte ohne Bereitschafts-Anpassung und ohne Angaben, die du erst noch nennst (Testwerte, Marathon-Datum, neue Zielzeit). „Soll“ ist das
Gesamt-Soll der Woche im Wochenblatt: in „Heute“ die Karte „Woche“ antippen. Montags und dienstags zeigt die Karte
noch die Vorwoche; dann im Wochenblatt oben einmal auf → tippen.

| Tag | Erwartung |
|-----|-----------|
| [12.01.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-01-12#heute) | Einstiegswoche: Schwimmen Technik 45 min + Oberkörper 60 min · Soll 9 h |
| [20.01.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-01-20#heute) | Lauf locker 30 min + Rad Zone 2 35 min (keine Intervalle) · Soll 11 h · unter Rad Zone 2 (antippen): „FTP 286 W vom 24.10., vor der Reise gemessen – …“ · Tab Plan: „Fokus aktuell: Umfang Woche für Woche steigern“ |
| [27.01.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-01-27#heute) | Lauf locker 35 min + FTP-Test 60 min, Satz „FTP-Test heute: Lauf-Intervalle dafür locker.“ · Soll 12,6 h |
| [29.01.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-01-29#heute) | CSS-Test 45 min + Oberkörper 70 min · Soll 12,6 h |
| [02.02.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-02-02#heute) | Schwimmen Serie 35 min + Rad Zone 2 65 min · Soll 13 h · beide Hinweise „… noch nicht eingetragen“ (ohne Testergebnis) |
| [18.02.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-02-18#heute) | Leg Day 70 min + Schwimmen Technik 45 min · Soll 17,3 h · Kopf „Noch 2 Tage bis Trainingslager“ |
| [20.02.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-02-20#heute) | Erster Tag im Trainingslager: Langer Lauf 1:30 h + Technik-Schwimmen 60 min · Soll 17,3 h |
| [22.02.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-02-22#heute) | Trainingslager, Lauf locker 65 min, kein Gym · Soll 16,5 h |
| [10.03.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-03-10#heute) | Lauf-Intervalle 55 min + Rad Zone 2 70 min · Soll 17,5 h |
| [30.03.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-03-30#heute) | Erholungswoche: Schwimmen Serie 45 min + Rad Zone 2 75 min · Soll 14,9 h |
| [24.04.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-04-24#heute) | „Heute: Konstanzer Triathlon“ · Soll 6,9 h, davon Zeile Wettkampf 1,3 h |
| [08.05.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-05-08#heute) | Reise (Mai): Langer Lauf 1:50 h + Technik-Schwimmen 20 min, kein Rad · Soll 8 h |
| [16.05.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-05-16#heute) | Lauf locker 20 min, kein Rad · Soll 8 h |
| [06.06.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-06-06#heute) | Lange Fahrt im Renntempo 4:00 h + Koppellauf 30 min · Soll 14,8 h |
| [17.06.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-06-17#heute) | Donnerstag im Taper: nur Schwimmen Technik 25 min, Satz „Kein Leg Day: noch 10 Tage bis „Ironman Frankfurt““ · Soll 9 h |
| [24.06.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-06-24#heute) | „Noch 3 Tage bis Frankfurt“, Schwimmen Technik 20 min, keine Kraft · Soll 15,2 h, davon Zeile Wettkampf 11,7 h |
| [27.06.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-06-27#heute) | „Heute: Ironman Frankfurt“ · Soll 15,2 h, davon Zeile Wettkampf 11,7 h |
| [05.07.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-07-05#heute) | „Ironman Frankfurt war vor 8 Tagen“, „Saison abgeschlossen“ |
| [30.02.](https://stadiejan015-ux.github.io/Ironman-27/?heute=2027-02-30#heute) | Streifen „Test-Datum ungültig“, sonst der echte heutige Tag |

Das Soll der Rennwoche war früher 18 h: Damals standen dort noch ein Leg Day und Oberkörper-Training wenige Tage vor
dem Rennen. Jetzt fällt die Kraft vor dem Rennen weg (siehe „Tagesvorschlag“, Kraft vor einem Rennen).

Dasselbe prüft Claude automatisch im Browser (iPhone und iPad, hell und dunkel, nur über die Links, dazu Wochenplan,
Alle Wochen, Rennplan, Kalender-Abo, ungültiges Datum, „Beenden“, nichts gespeichert, Seite aus dem Service Worker):
`node tests/browser/abnahme.mjs` (optional mit einem Ordner für Bildschirmfotos, nur einzelne Tage mit
`ABNAHME_NUR=2027-01-12,2027-06-27`). Braucht Playwright mit
Chromium und läuft deshalb nicht im normalen Testlauf. Weicht etwas ab: Ursache suchen, nicht die Erwartung ändern.
Neue Testwerte, Termine oder Zielzeiten in `js/data.js` ändern diese Prüfung nicht, sie rechnet mit dem Stand vom 25.12.2026
([`tests/stand.js`](tests/stand.js)).

## Detailansichten (wie Apple Health)

Tippen auf eine Kennzahl öffnet eine eigene Ansicht. Sie enthält:

- den Zeitraum-Umschalter 7 T / 30 T / 60 T / Alle, wobei nur Zeiträume mit Daten erscheinen
- den großen Wert, z. B. „Durchschnitt 73 ms“, und den Zeitraum
- das Diagramm: Antippen oder Ziehen zeigt den Tageswert, Loslassen setzt zurück
- eine Liste mit Durchschnitt, Minimum, Maximum, Veränderung zum Vorzeitraum und letztem Wert
- ganz unten „Über diese Werte“

Darstellung und Bedienung:

- **Blatt:** Auf dem iPhone geht es über die ganze Höhe, auf dem iPad ist es ein 700 px breites, mittiges Blatt.
- **Adresse:** Jede Ansicht hat einen eigenen Hash, z. B. `#erholung-hrv`. „Zurück“ im Browser schließt sie, ein
  Link führt direkt hin.
- **Erholung-Tab:** Die 4 großen Kacheln zeigen eine Mini-Linie der letzten 7 Tage. Alle Kacheln und Listenzeilen
  öffnen ihre Detailansicht. „Ø 7 Tage“ zählt nur die letzten 7 Kalendertage. Meldet Garmin keinen HRV-Status (nach
  Nächten ohne Uhr), steht dort der Schnitt, und der Wert der Nacht zählt gegen deinen Normalbereich.
- **Zone 2:** Die Kacheln Pace bei 144 bpm, Watt bei 140 bpm, Entkopplung und Anteil Z1–2 öffnen
  `#erholung-z2pace`, `-z2watts`, `-z2dec` und `-z2zones`. Die Diagramme stehen jetzt dort. Pace und Watt zeigen
  den Median der Einheiten, die Pace mit „schneller = oben“. Beim Z1–2-Anteil kannst du zwischen Alle, Laufen und
  Rad wechseln; der Anteil ist nach Zeit gewichtet. Die Texte aus „Wie wird gemessen?“ stehen unter
  „Über diese Werte“.
- **Gym:** Jede Übungskarte öffnet `#training-1rm-<übung>`, z. B. `#training-1rm-beinpresse`. Dort siehst du den
  ganzen 1RM-Verlauf mit Ziellinie und PR-Ringen sowie die Liste aller Einträge (Datum, Satz, Ort, geschätztes 1RM,
  PR).
- **Woche:** Die Zeile „Trainingsbelastung“ in der Wochenkarte öffnet `#heute-belastung`. Dort stehen die
  Wochensummen; Durchschnitt, Minimum und Maximum zählen nur abgeschlossene Wochen. Darunter folgt akut/chronisch
  aus Garmin.
- **Zeitraum:** Die x-Achse zeigt immer den ganzen gewählten Zeitraum, auch wenn es nur wenige Punkte gibt.
  Wochenwerte bieten kein „7 T“. Eine Woche zählt zum Zeitraum, wenn ihr Montag darin liegt.

Register und Berechnungen stehen in [`js/metrics.js`](js/metrics.js): Zeitraumfilter,
Durchschnitt/Median/Min/Max/Summe/letzter Wert/Bestwert, eigene Rechnung je Kennzahl (zeitgewichteter Z1–2-Anteil),
Vorzeitraum, fehlende Tage, erlaubte Zeiträume, Standard-Zeitraum und Achsengrenzen. Die 1RM-Kennzahlen trägt die
Seite für jede Übung aus `gym.lifts` und jede Hauptübung zur Laufzeit ein, auch ohne Karte (z. B. Klimmzüge unter
`#training-1rm-weighted-pull-ups`; `Metrics.liftMetric`, `Metrics.register`). Tests: `node tests/metrics.test.js`.

**Wie weit die Daten zurückreichen** (Stand 06.11.2026):

| Daten | Zeitraum |
|---|---|
| Garmin-Tageswerte | seit 06.08.2026, 93 Tage |
| VO2max Rad | seit 29.09. |
| Gewicht | 5 Einträge |
| Strava | seit der Anmeldung (27.06.) |
| Zone 2 | seit 01.07. |

Die Garmin-Daten wachsen auf bis zu 400 Tage (`KEEP_DAYS`). Älteres lässt sich einmalig über die Action
„Garmin-Update“ mit `days` nachladen.

## Garmin (Erholung & Form, Tagesvorschlag)

Die GitHub Action [`.github/workflows/garmin.yml`](.github/workflows/garmin.yml) holt laut Zeitplan stündlich
(GitHub startet davon nur 1–4 Läufe am Tag) und nach jedem Strava-Update (Push auf `main`, der `js/strava-data.js`
ändert) Schlaf, Sleep Score, HRV, Ruhepuls, Stress, Body Battery, Trainingsbereitschaft, Trainingsstatus/-belastung,
VO2max und Gewicht aus Garmin Connect ([`scripts/update_garmin.py`](scripts/update_garmin.py)) und schreibt
sie nach `js/garmin-data.js`. Daraus berechnet die Seite die Form des Tages und passt den Trainingsvorschlag an.

Einrichtung (einmalig): Im Repo unter *Settings → Secrets and variables → Actions → New repository secret*
`GARMIN_EMAIL` und `GARMIN_PASSWORD` anlegen, dann unter *Actions → Garmin-Update → Run workflow* einmal starten.
Hinweis: Der Zugang nutzt die inoffizielle Bibliothek `garminconnect`; Zwei-Faktor-Anmeldung wird dabei nicht unterstützt.

**Garmin jetzt holen (am iPad oder iPhone):**

1. In „Heute“ bei der Karte „Bereitschaft“ auf „Garmin jetzt holen“ tippen (die Zeile erscheint, wenn die Werte
   nicht von heute sind). Die Seite „Garmin-Update“ auf GitHub öffnet sich; falls nötig bei GitHub anmelden.
2. Rechts auf „Run workflow“ tippen. Im kleinen Fenster nichts ändern und den grünen Knopf „Run workflow“ antippen.
3. Etwa 2–3 Minuten warten, bis der neue Lauf oben in der Liste einen grünen Haken hat.
4. Zurück zur Seite und sie neu laden (in Safari auf ↻ tippen, als App nach unten ziehen). Die Markierung „gestern“
   und die Zeile „Garmin jetzt holen“ sind weg, die Bereitschaft zeigt wieder ihre Stufe (z. B. „Bereit“ oder
   „Erholung“), und der Plan passt sich an.

- **Zeitzone:** Garmin führt die Tageswerte nach dem Kalendertag an deinem Ort. Das Skript liest die Zeitverschiebung
  aus der neuesten Garmin-Aktivität (Ortszeit minus Weltzeit) und holt damit auch auf Reisen den richtigen „heutigen“
  Tag, z. B. in Bali schon ab Mitternacht statt erst ab 08:00 Uhr. Tests: `python3 tests/update_garmin_test.py`.
- **Anmeldung im Zwischenspeicher:** Damit nicht jeder Lauf neu einloggt, bewahrt GitHub die Anmelde-Tokens zwischen
  den Läufen auf. Weil das Repo öffentlich ist, liegt dort nur eine verschlüsselte Datei
  ([`scripts/garmin_tokens.sh`](scripts/garmin_tokens.sh), AES-256). Der Schlüssel ist das Secret `GARMIN_CACHE_KEY`,
  sonst das Garmin-Passwort. Ein eigener, langer Zufallswert als `GARMIN_CACHE_KEY` ist sicherer, aber nicht nötig.
- **Kalorien:** Je Tag speichert das Skript Grundumsatz, aktive und gesamte kcal (`bmrKcal`, `activeKcal`,
  `totalKcal` aus Garmins Tageszusammenfassung), je Einheit `kcal` und `hr` (ob ein Puls aufgezeichnet wurde).
  Beim ersten Lauf nach diesem Update holt es einmal die Kalorien der letzten 35 Tage und die Einheiten der letzten
  10 Wochen nach (danach steht `kcalSince` in der Datei). Daraus rechnet die Seite „Essen heute“ (siehe „Kalorien“).
- **In Garmin gelöscht:** Im neu abgefragten Zeitraum (die letzten 14 Tage) ersetzt Garmins Liste die alte, für die
  Belastung (`loads`) und die Krafteinheiten (`activities`). Was du in Garmin löschst, z. B. fremde Zwift-Fahrten,
  verschwindet so beim nächsten Lauf auch hier. Der erste Tag des Zeitraums wird zur Sicherheit nicht geprüft, ältere
  Einheiten bleiben stehen. Schutz: Schlägt die Abfrage fehl oder liefert Garmin nichts, bleibt alles. Mehr als
  5 Löschungen auf einmal: nichts wird gelöscht, das Protokoll der Action zeigt eine WARNUNG mit der Liste.
  Jede Löschung steht dort als „gelöscht (fehlt in Garmin): Datum Sportart Name“.

## Rennprognose

[`js/prediction.js`](js/prediction.js) berechnet „Wenn heute Renntag wäre“ (reine Funktion `predictRace(data, config)`):
Schwimmen über CSS-Test bzw. das mittlere Tempo deiner Einheiten, Rad über ein Physikmodell
(FTP × IF, CdA, Rollwiderstand, 1.600 Hm), Laufen über Riegel aus der 10-km-Bestzeit mit
Ironman-Faktor und Aufschlag für fehlende lange Läufe. Alle Parameter stehen in `js/data.js`
unter `prediction`. Tests: `node tests/prediction.test.js`.

- **FTP und CSS mit Datum:** Es gilt das neueste Testergebnis bis zum Datenstand (siehe „Leistungstests“), sonst die
  FTP aus Strava. Unter „Wie berechnet?“ stehen Testwert und Datum, z. B. „FTP 286 W (Ramp-Test Zwift vom
  24.10.2026)“, dazu der Hinweis zum Stand. Ist die FTP älter als 8 Wochen (`prediction.testMaxWeeks`), ist das
  Vertrauen beim Rad „niedrig“.
- **Sub-12 ehrlich:** Liegt die ganze Spanne unter 12 h, steht „✓ Sub-12“. Liegt nur die realistische Zeit darunter,
  steht „Sub-12 möglich, nicht sicher (bis 12:35)“ ohne Haken. Sonst „noch X min bis Sub-12“ (`subState`).
- **Schwimmen ohne Test:** Es zählt das mittlere Tempo der Einheiten ab 1.000 m aus den letzten 6 Wochen. Sind das weniger
  als 5 (`swim.fallbackMinSwims`), zählen die neuesten 5, auch wenn sie älter sind. Vorher hing die ganze Schwimmzeit im
  Dezember an einer einzigen Einheit und war 20 min zu schnell.
- **Was dein Ziel braucht** (Tab Plan, unter der Prognose): dasselbe Modell rückwärts gerechnet (`goalNeeds`). Je
  Disziplin steht der Wert, mit dem genau deine Zielzeit herauskäme, und dein Wert von heute, z. B. Rad 5:15 h: 342 W FTP
  nötig, 286 W vorhanden. Darunter steht, wie viele Minuten ein kleiner Schritt bringt (`levers`), der größte zuerst.
- **Gegenprobe Rad:** Deine beste echte Fahrt ab 150 km aus den letzten 12 Monaten (`bike.compare`) wird mit demselben
  Modell auf die Rennstrecke umgerechnet. So siehst du, ob die Prognose zu deinen echten Fahrten passt: Die 176 km
  vom 03.07.2026 entsprächen 6:09 h, die Prognose nimmt 5:42 h an.
- **Verlauf:** Bei jedem Sync speichert [`scripts/save_prediction.js`](scripts/save_prediction.js) die Prognose in
  `data/prediction-history.json` (Verlaufslinie auf der Seite). Der letzte Punkt ist immer die Prognose von jetzt
  (`withToday`), damit Linie und große Zahl zusammenpassen. Alte Punkte werden nie geändert; ein Satz unter der Linie
  erklärt einen Sprung (`prediction.historyNote`, verschwindet nach dem Datum `until`). Ist die Datei unlesbar, bleibt
  sie, wie sie ist, und das Update meldet eine WARNUNG.

## Zone-2-Entwicklung

[`js/z2.js`](js/z2.js) wertet die Strava-Streams jeder Lauf- und Radeinheit aus (reine Funktionen):
Pace bei 140–148 bpm, Watt bei 135–145 bpm (nur echte Watt), Entkopplung (Pa:HR / Pw:HR) langer
ruhiger Einheiten und Zeit pro HF-Zone. Das Strava-Update lädt die Streams neuer Einheiten,
[`scripts/process_streams.js`](scripts/process_streams.js) speichert daraus **nur die Kennzahlen** in
`data/z2-metrics.json` – rohe Streams kommen nie ins Repo. Hügelige Läufe (10–25 Hm/km) werden mit
steigungsbereinigter Pace (GAP, Minetti-Modell) gewertet. Ob Brustgurt oder Uhr gemessen hat, erkennt
[`scripts/update_hr_sources.py`](scripts/update_hr_sources.py) in der Garmin-Action aus den Sensordaten
(`data/hr-sources.json`); `#gurt` / `#uhr` im Strava-Titel oder in der Beschreibung hat Vorrang. Eigene HF-Zonen und alle Grenzen stehen in
`js/data.js` unter `zones` und `z2`. Die Kacheln öffnen die Detailansichten mit den Diagrammen (siehe
[Detailansichten](#detailansichten-wie-apple-health)). Tests: `node tests/z2.test.js`.

**Zonen geändert?** Die Kennzahlen werden einmal je Einheit mit den Zonen von damals gerechnet. Passen die Zonen in
`js/data.js` nicht mehr dazu, steht über den Zone-2-Karten ein Hinweis, und das Update meldet eine WARNUNG. Dann Claude
Code sagen: „Zone-2-Daten mit den neuen Zonen neu berechnen“.

**Sportarten:** Welche Strava-Sportart als Lauf bzw. Rad zählt, steht an genau einer Stelle (`Z2.kindOf` in
`js/z2.js`): Rad = Ride, VirtualRide, GravelRide, MountainBikeRide, EBikeRide; Lauf = Run, TrailRun, VirtualRun.
Die Kategorien der ganzen Seite (Kacheln, Wochenumfang, Wochen-Minimum, Kalender) richten sich danach.

**Wintersport** ist eine eigene Kategorie mit eigener Farbe (Lila, `--winter`) und Schneeflocken-Symbol: Skitour,
Langlauf, Rollski, Schneeschuh (`BackcountrySki`, `NordicSki`, `RollerSki`, `Snowshoe`), dazu Ski alpin und
Snowboard (`AlpineSki`, `Snowboard`). Erkannt wird das an einer Stelle (`Plan.sportGroup` in `js/plan.js`; für die
Garmin-Belastung `garminSport` in `js/weekly.js`). Wintersport steht im Kalender, im Wochenumfang (mit dem Schalter
„inkl. Kraft, Wintersport & Sonstiges“, Tabellenspalte nur, wenn es Wintersport gibt), in der Aktivitäten-Liste
(Filter „Wintersport“) und in der Garmin-Belastung. In „Gesamt“ zählt er mit, in den Triathlon-Stunden nie.
Im Ist/Soll zählen Skitour, Langlauf, Rollski und Schneeschuh zur Ausdauer gesamt, nie zu Schwimmen, Rad oder Lauf;
Ski alpin und Snowboard zählen dort nicht (siehe „Wochenzusammenfassung“).

## Reise (Flex-Modus)

Bis zum Datum `flex.until` in `js/data.js` (27.12.2026, die Reise endete früher als geplant) lief die Seite im Reise-Modus
([`js/flex.js`](js/flex.js), im Code weiter „Flex“). Sichtbar heißt er überall „Reise“ (`flex.label`).
„Heute“ zeigt den nächsten Gym-Split (Rotation Push → Pull → Legs) und eine optionale lockere Ausdauereinheit
passend zur gewählten Ausstattung vor Ort.
**Ohne Wochen-Minimum:** `flex.minimum: null` heißt „kein Soll“. Dann gibt es keine Ringe in „Heute“, keine
Häkchenliste im Tab Plan, kein „Minimum“ im Wochenblatt und im Wochenumfang, kein Highlight „Wochen-Minimum
erfüllt“ und keine Minimum-Sätze im Tagesvorschlag und in „Wo du gerade stehst“. Die Ausdauer ist immer „optional“.
Trägt man wieder ein Minimum ein, z. B. `{ gym: 4, endurance: 2, enduranceMinMinutes: 20, swim: 0 }`, kommt
alles zurück. Fehlt der Schlüssel `minimum` ganz, gilt wie früher das Standard-Minimum.
**Zwift in der Reisezeit:** Zwift-Fahrten in dieser Zeit fährt jemand anderes über den Account. Deshalb zählen sie
nirgends: nicht in der Aktivitätenliste, Woche, Minimum, Kalender, Umfängen, Zone 2 und der Garmin-Belastung je Woche.
Erkannt werden Radfahrten mit „Zwift“ im Namen (auch Strava „VirtualRide“) und Garmin-Belastungen vom Typ
„virtual_ride“ (dort gibt es keinen Namen). Eigene Indoor-Fahrten ohne „Zwift“ im Namen zählen; Läufe zählen immer.
Zwift-Fahrten vor dem Reise-Beginn und nach dem Ende zählen normal. Die Liste nennt, wie viele ausgeblendet sind.
Schalter: `flex.ignoreVirtualRides`. Garmins eigene Tageswerte (akute Belastung, Trainingsstatus) rechnet Garmin
selbst und enthalten solche Fahrten, wenn sie in Garmin Connect landen.
`flex.active: false` schaltet alles zurück. Tests: `node tests/flex.test.js`.

## Saisonplan

Die Saison steht als **feste Liste** in `js/data.js` unter `season.phases` ([`js/phases.js`](js/phases.js) liest sie).
Jede Phase hat `from` und `to` (jeweils einschließlich), `name` (optional `short` als Kurzname), `hours`
(Stundenziel pro Woche, „frei“ = kein Ziel), `ramp` (Verlauf des Stundenziels, siehe „Tagesvorschlag“),
`rules` (Sonderregeln der Phase) und `focus` (Fokuspunkte; der erste steht als „Fokus aktuell“ in der
Rennvorbereitung im Tab Plan, alle in der Phasen-Karte). `travel: true` markiert eine Reise: Sie bekommt auf der
Zeitleiste die gestreifte Optik. Die Daten gelten genau so, ohne Montags-Raster.

| Phase | Zeitraum | Stunden/Woche |
|-------|----------|---------------|
| Einstieg & Sommer | 27.06.–06.09.2026 | 6–10 h |
| Grundlage 1 | 07.09.–26.10.2026 | 8–11 h |
| Reise | 27.10.–27.12.2026 | frei |
| Frei nach Gefühl | 28.12.2026–10.01.2027 | frei |
| Einstiegswoche | 11.01.–17.01.2027 | 8–10 h |
| Wiedereinstieg | 18.01.–24.01.2027 | 10–12 h |
| Grundlage | 25.01.–19.02.2027 | 12–15 h |
| Trainingslager | 20.02.–28.02.2027 | 15–18 h |
| Aufbau | 01.03.–18.04.2027 | 17,5–25 h |
| Wettkampf (Konstanzer Triathlon, Sa 24.04.) | 19.04.–30.04.2027 | ~10 h |
| Reise (Mai) | 01.05.–31.05.2027 | 6–10 h |
| Rennspezifisch | 01.06.–13.06.2027 | 14–16 h |
| Taper & Rennen | 14.06.–27.06.2027 | 6–9 h |

Ist die Liste unsortiert, hat sie eine Lücke, überschneiden sich Phasen, fehlt ein gültiges Datum oder passt
Anfang/Ende nicht zum Anmelde- bzw. Renntag, zeigt der Tab Plan oben im Saisonplan eine Warnung mit der Stelle.
`flex.from`/`flex.until` müssen zur Phase „Reise“ passen (ein Test prüft das).
`season.events` enthält die Termine (Trainingslager, Marathon in Zone 2, Konstanzer Triathlon, Ironman). Sie stehen
im Kopf von „Heute“ (Countdown zum nächsten), auf der Zeitleiste als kleine Markierung (Raute für einen Tag, Strich
für das Trainingslager, Name darunter) und als Liste „Termine“ unter den Phasen: Datum, Name und „in 77 Tagen“,
„heute“ oder „vorbei“. Ein Termin ohne Datum (Marathon) steht dort mit „Datum offen“ an der Stelle, an der er in
`data.js` steht. `durationH` ist die Dauer in Stunden und zählt ins Soll des Tages: Konstanzer Triathlon 1,25,
Marathon 4, Ironman `"goals"` = Summe der Zielzeiten aus `goals` (1:25 + 0:06 + 5:15 + 0:04 + 4:50 = 11:40 h, wie in
„Ziel vs. Prognose“). Der Halbmarathon am 25.04. ist gestrichen.
Weitere Angaben an einem Termin: `prep` = Hinweise vor dem Termin (`[[Tage davor, Text], …]`, siehe „Hinweise des
Tages“), `noLegsDays` und `noGymDays` = so viele Tage davor kein Leg Day bzw. gar keine Kraft, `askFrom`/`askUntil` =
in diesem Zeitraum erinnert „Heute“ an ein offenes Datum, `when` = ungefährer Zeitraum („Mitte/Ende März“), `sport: "run"` =
langer Lauf im Training („Heute“ warnt, wenn er zu lang für deine letzten 30 Tage ist).
Ohne `season` rechnet die Seite wie früher: Phasen im Montags-Raster rückwärts vom Renntag, um den Flex-Zeitraum
herum (Wochenzahlen: `plan`). Tests: `node tests/phases.test.js`.

## Tagesvorschlag

Ab der Einstiegswoche (11.01.2027) kommt „Heute dran“ aus deiner echten Trainingswoche. Das Rechenmodul ist
[`js/plan.js`](js/plan.js), die Einstellungen stehen in `js/data.js` unter `season`. Während der Reise bis
10.01. gilt „Frei nach Gefühl“ (unten).

- **Wochenvorlage (`season.week`):** Mo–So mit je bis zu zwei Einheiten. Jede Einheit hat Sportart, Titel, Dauer
  (`min`, Minuten in einer vollen Woche), optional eine Obergrenze (`max`), die Art (`hard` intensiv, `easy` locker,
  `strength` Kraft), bei harten Einheiten eine lockere Variante (`easy`), optional die Tageszeit (`when`) und eine
  Beschreibung. In der Beschreibung werden `{z2}`, `{p2}`, `{ss}`, `{css}`, `{hr2}` und `{hr3}` durch deine Zonen ersetzt
  (`{ss}` und `{p2}` aus der aktuellen FTP, `{css}` aus dem letzten CSS-Test, siehe „Leistungstests“), `{im}` durch
  die Watt im Ironman-Tempo und `{rp}` durch das Marathon-Tempo aus deiner Zielzeit. Für kurze Einheiten gibt es einen
  eigenen Text (`short: [[50, "Text"]]` = unter 50 min), damit nie „4×8 min“ bei 35 min steht. Die
  Vorlage hat 19 h (Lauf 4,75, Rad 7, Schwimmen 3,75, Kraft 3,5: Mo und Do Leg Day, Fr Oberkörper, je 70 min).
  Jede Gym-Einheit nennt ein Titelbeispiel für Garmin (siehe „Gym-Tracker“).
- **Wochenziel:** Aus dem Stundenziel der Phase (`hours`). `ramp: "up"` steigt Woche für Woche von der unteren zur
  oberen Zahl (Grundlage, Aufbau), `"down"` fällt (Taper), sonst gilt die Mitte. Beispiele: Woche
  ab 25.01. 12 h (Soll 12,6 h, weil die Testtage feste Dauern haben), ab 01.02. 13 h, ab 08.03. 17,5 h, ab 12.04. 25 h.
- **Erholungswochen (`season.deload`):** In den Wochen ab 01.03. und 29.03. gilt 70 % der Vorwoche. Sie zählen
  nicht zur Steigerung.
- **Dauer:** Kraft behält ihre Minuten. Die Ausdauer-Einheiten werden gemeinsam auf das Wochenziel gebracht, jede
  bleibt zwischen 20 min und ihrem `max`, in 5-min-Schritten. Was eine Einheit über ihr `max` bräuchte, bekommen
  die anderen.
- **Regeln je Phase (`rules`):** Wiedereinstieg `noHard` (harte Einheiten werden zu lockerer Zone 2) und
  `arrivalDays: 3` (so viele Tage nur „Locker ankommen“, zurzeit nicht genutzt), Trainingslager `noGym` (kein Gym),
  Reise (Mai) `noBike` (kein Rad). Ohne Rad wird der Koppellauf (`brick: true`) zum normalen „Lauf locker“, z. B. am 16.05.
- **Frei nach Gefühl (`anchor`, 28.12.–10.01.):** Kein Plan und kein Soll. „Heute“ zeigt „Nach Gefühl“ und als einzige
  Erinnerung den Lauf-Anker: 2–3 lockere Läufe pro Woche, je 20–30 min, mit der Zahl der Läufe dieser Woche. Bei sehr
  niedriger Bereitschaft von heute steht dort „Heute eher Pause“. „Zuletzt gemacht“ bleibt ohne rote Punkte.
- **Eigene Vorlage je Phase (`week` in der Phase):** ersetzt die normale Wochenvorlage, solange die Phase läuft. Die
  Einstiegswoche hat so nur lockere Einheiten (Soll 9 h), einen Leg Day statt zwei und am Freitag einen Ruhetag.
- **Einheiten je Phase anpassen (`swap`):** Eine Phase kann einzelne Einheiten der Vorlage ändern, nach ihrem Titel:
  anderer Titel und Text (`title`, `detail`) oder eigene Dauer (`min`, mit `keep: true` bleibt sie voll, der Rest der
  Woche wird kürzer). So stehen vor Frankfurt die lange Fahrt im Renntempo, der Koppellauf und Freiwasser mit Neo im
  Plan, und im Mai bleibt der lange Lauf lang. Zeile löschen = wieder die normale Vorlage.
- **Langer Lauf (`longRun`):** wächst gleichmäßig, siehe „Langer Lauf“.
- **Kraft vor einem Rennen:** In den letzten Tagen vor einem Termin fällt zuerst der Leg Day weg, dann jede Kraft
  (`noLegsDays`, `noGymDays`): vor Frankfurt 10 und 5 Tage, vor dem Konstanzer Triathlon und dem Marathon 4 und 2 Tage.
  Der Grund steht als Satz unter dem Tag. Die Zeit bekommt die Ausdauer, das Wochenziel bleibt.
- **Termine (`season.events`, außer Trainingslager):** Am Tag selbst ist der Termin der Vorschlag. Am Tag davor
  30 min locker mit 3 kurzen Steigerungen, an den 2 Tagen danach Erholung. Beispiel: 23.04. kurz locker, 24.04.
  Konstanzer Triathlon (75 min), 25./26.04. Erholung. Die Dauer (`durationH`) steht in der Zeile und zählt ins Soll
  (eigene Zeile „Wettkampf“ im Wochenblatt).
- **Rund um den Marathon im Training (`calm`):** Sobald ein Datum eingetragen ist, werden die 5 Tage davor und die 7 Tage
  danach leichter: 60 % der Dauer, nichts Hartes, danach auch kein Leg Day. Wegfallende Kraft verlängert dort keine andere
  Einheit. In einer Erholungswoche bleibt die Dauer, sie ist schon kürzer. Die Zahlen sind eine eigene Annahme. Vorbild ist
  das Tapern vor Rennen, dort hilft etwa die Hälfte weniger Umfang ([Bosquet 2007](https://pubmed.ncbi.nlm.nih.gov/17762369/)).
- **Wochen mit Phasenwechsel:** Jeder Tag richtet sich nach seiner eigenen Phase (z. B. Woche ab 15.02.: Mo–Fr
  Grundlage, Sa–So Trainingslager).
- **Bereitschaft (Garmin):** Stufe 1 macht harte Einheiten locker und etwas kürzer, die anderen etwas kürzer.
  Stufe 2 lässt nur die erste Einheit als lockere Regeneration. Stufe 3 heißt Ruhetag. Termine und Erholungstage
  bleiben, wie sie sind. Ein Test wird wie jede harte Einheit locker, dazu „Test an einem frischen Tag nachholen“.
  Es zählen nur Garmin-Werte von heute (siehe „Datenstand-Warnung“).
- **Garmin-Belastung:** Mit `readiness.loadRatioThrottle: false` (aktuell) senkt ein hohes Belastungsverhältnis
  (über 1,5) die Stufe nicht mehr. Es steht nur als Hinweis in der Zeile „Bereitschaft“. `true` stellt die alte
  Regel wieder her.
- **Erledigt:** Ist heute schon eine Einheit derselben Sportart da (Strava oder Garmin), mindestens halb so lang
  wie geplant, steht bei der geplanten Einheit ein grüner Haken „erledigt“ statt des Vorschlags. Bei zwei
  Einheiten rückt die zweite nach oben. Neu erscheint das nach dem nächsten Daten-Update (Garmin 1–4× am Tag und
  nach jedem Strava-Update, Strava dreimal am Tag).
- **Tage getauscht:** Machst du die Einheit von Donnerstag schon am Mittwoch, gilt sie am Donnerstag als erledigt
  („am Mi“), wenn sie mindestens 80 % der geplanten Dauer hatte (`dayRules.movedShare`) und am Mittwoch nicht ohnehin im
  Plan stand. Das gilt nur in derselben Woche, nie für Tests und Termine.
- **Wintersport:** Skitour, Langlauf, Rollski und Schneeschuh (Strava `BackcountrySki`, `NordicSki`, `RollerSki`,
  `Snowshoe` und die passenden Garmin-Typen) zählen als Ausdauer „Wintersport“. Ab 90 min an einem Tag gelten
  alle noch offenen Einheiten als „ersetzt durch Skitour“ (bzw. Langlauf …), nachgeholt wird nichts. Ski alpin
  und Snowboard (`AlpineSki`, `Snowboard`) ersetzen den Tag erst ab 3 h und zählen nicht als Ausdauer. Nach
  mindestens 3 h Wintersport ist die harte Einheit am Folgetag locker, bei gleicher Dauer (z. B. „Lange Ausfahrt
  locker“ ohne Sweet Spot).
- **Strava und Garmin ohne Doppelte:** Eine Garmin-Einheit zählt nicht extra, wenn Strava dieselbe Einheit hat:
  Start höchstens 20 min auseinander (dann gilt Stravas Sportart, z. B. Klettern statt Garmins „Krafttraining“)
  oder gleiche Sportart und Dauer (±60 s) mit bis zu 12 h verschobenem Start (so führt Garmin Zwift-Fahrten).
  Wintersport-Minuten eines Tages werden danach zusammengezählt.
- **Schwellen (`season.dayRules`):** `doneShare` 0,5, `movedShare` 0,8, `winterReplaceMin` 90, `alpineReplaceMin` 180,
  `winterEasyNextDayMin` 180.
- **Soll je Woche:** `weekTargets(season, montag)` rechnet das Soll in Stunden je Disziplin (Schwimmen, Rad, Laufen,
  Kraft), Termine (`event`, Zeile „Wettkampf“) und gesamt, Tag für Tag aus dem Vorschlag oben. Gesamt ist immer die
  Summe dieser Zeilen. „Locker ankommen“, Ruhetage und Erholungstage sind kein Training nach Plan und zählen nicht
  (Woche ab 11.01.: 4,8 h, nur Fr–So). Ein Soll gibt es erst ab `season.weekFrom` (11.01.2027, Einstiegswoche);
  davor und in Wochen ganz ohne Plan (Reise) ist es `null`. Beispiele: Woche ab 15.02. 17,33 h (angezeigt 17,3),
  ab 19.04. 6,9 h inkl. 1,25 h Triathlon, ab 21.06. 15,2 h inkl. 11:40 h Ironman. Mit `{ until: heute }` rechnet es
  das Soll bis einschließlich heute.
- **Ist je Woche:** `weekActual(acts, montag, season)` zählt Strava und Garmin ohne Doppelte (wie oben) je Gruppe:
  Schwimmen, Rad, Laufen, Kraft, Wintersport, Wettkampf, Sonstiges. Wettkampf ist alles am Tag eines Termins (außer
  Trainingslager und Ski alpin), egal ob Strava es als Schwimmen, Rad, Lauf oder Mehrkampf führt. „Im Plan“ ist
  alles außer Sonstiges; Ski alpin, Klettern, Wandern usw. stehen unter Sonstiges.
- **Vorlesen:** Im Wochenblatt liest VoiceOver „1,5 Stunden von 6,8 Stunden“; die Einzahl „Stunde“ nur bei genau 1
  (`hoursWords`).

Tests: `node tests/plan.test.js`.

## Morgen, Wochenplan, Alle Wochen

- **Morgen:** Unter „Heute dran“ steht, was morgen kommt, mit der Dauer. Antippen öffnet den Wochenplan. Vor dem 11.01.
  steht dort „Dein Plan ab 11.01.“.
- **Wochenplan** (Tab Plan, erste Karte; Adresse `#plan-woche`, mit Datum `#plan-woche-2027-02-20`): Montag bis Sonntag mit
  allen Einheiten, oben das Soll je Sportart, mit ← → durch alle Wochen. Eine Einheit antippen zeigt, was zu tun ist,
  dazu Watt, Puls, Verpflegung und Gym-Ziele. In laufenden und vergangenen Wochen steht bei jeder Einheit, ob sie
  erledigt ist.
- **Alle Wochen** (Adresse `#plan-wochen`): ein Balken je Woche bis zum Rennen, darunter die Liste nach Phasen mit der
  längsten Lauf- und Radeinheit. Die gestrichelte Linie ist deine größte echte Woche bisher (`Plan.biggestWeek`, alles
  aus Strava und Garmin, was der Plan kennt). Liegt der Plan darüber, zählen zuerst die langen Einheiten; lockere kurze
  darfst du weglassen. Zum Einordnen: In einer Studie mit 184 Hobby-Triathleten waren es vor dem Ironman im Schnitt
  13,9 Stunden pro Woche (± 5) und etwa 11:31 h im Ziel. Mehr Stunden allein machten dort nicht schneller:
  [Studie 2011](https://doaj.org/article/13d2bf7f447b4135927a2a0b8c12c455).

Code: `weekPlan`, `seasonWeeks`, `biggestWeek` in [`js/plan.js`](js/plan.js), Darstellung in
[`js/planview.js`](js/planview.js). Tests: `node tests/planview.test.js`.

## Langer Lauf

Der lange Lauf am Samstag wächst jede Woche höchstens um 10 % gegenüber dem längsten geplanten Lauf der letzten 30 Tage,
bei kurzen Läufen um höchstens 10 Minuten (`season.longRun`). So wird er 40, 50, 60 … bis 165 Minuten lang, ohne Sprung.
Vorher stiegen einzelne Wochen um bis zu 50 Minuten. Die übrige Zeit bekommt das Schwimmen am selben Tag, dann die
lange Ausfahrt; die Wochenstunden bleiben gleich.

- **Warum:** In einer Studie mit 5.205 Läufern gab es rund 1,6-mal so viele Verletzungen, wenn ein Lauf 10–30 % länger
  war als der längste der letzten 30 Tage, bei mehr als dem Doppelten 2,3-mal so viele:
  [BJSM 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110). Die „bis zu 10 Minuten“ für kurze Läufe sind eine
  eigene Annahme, sonst käme man von 30 Minuten kaum weg.
- **In „Heute“ zählen deine echten Läufe:** Ist der geplante Lauf länger, als die Regel nach deinen letzten 30 Tagen
  erlaubt, steht oben „Heute höchstens 40 min laufen“ mit dem Grund. Auch der Lauf-Vorschlag auf der Reise richtet sich
  danach.
- **Abschalten:** Zeile `longRun` in `js/data.js` löschen, dann gilt wieder nur das `max` der Vorlage.

## Hinweise des Tages

Höchstens drei kurze Hinweise nach festen Regeln, ohne KI ([`js/hints.js`](js/hints.js), Schwellen: `hints` in
`js/data.js`). Wichtige stehen über „Heute dran“, die anderen darunter. Sie nennen Grund und Zahl und **ändern den Plan
nie**. Hinweise mit „Ausblenden“ kommen erst in der nächsten Woche bzw. beim nächsten Schritt wieder.

| Hinweis | Wann |
|---|---|
| Heute Carb-Loading | in den letzten 2 Tagen vor einem Rennen über 1,5 h (siehe „Verpflegung“) |
| Noch nicht erholt | HRV zwei Nächte 10 % unter deinem 28-Tage-Schnitt, Ruhepuls 5 Schläge darüber oder unter 6 h Schlaf – nur mit Garmin-Werten von heute |
| Heute höchstens … laufen | der geplante Lauf ist mindestens 5 min länger, als die Regel „Langer Lauf“ erlaubt |
| Leg Day war gestern | heute steht eine harte Lauf- oder Radeinheit an, der Leg Day ist keine 2 Tage her |
| Morgen FTP-Test / CSS-Test | am Tag vor dem Test: was du vorbereitest (`eve` am Test) |
| Noch X Tage bis … | Vorbereitung auf einen Termin (`prep`), z. B. Rad zur Durchsicht, Tasche packen |
| Marathon: Datum noch offen | im Zeitraum `askFrom`–`askUntil`, solange kein Datum eingetragen ist. Vorschlag ist der Samstag vor einer Erholungswoche (27.03.), weil danach ohnehin weniger ansteht |
| Marathon: großer Sprung | ab 14 Tagen vor dem Marathon im Training, wenn er viel länger ist, als die Regel „Langer Lauf“ nach deinen letzten 30 Tagen erlaubt |
| Diese Woche fehlen … h | ab Donnerstag, wenn mindestens 2,5 h und 35 % fehlen: „Nichts nachholen“, dazu die zwei wichtigsten Einheiten |
| Großer Sprung diese Woche | Montag bis Mittwoch, wenn die geplante Ausdauer 40 % über deiner stärksten der letzten 4 Wochen liegt (ab 6 h) |
| Schon jetzt kurz laufen | auf der Reise, höchstens 45 Tage vor dem Planbeginn und mehr als 14 Tage ohne Lauf |
| Serie halten | ab Freitag, wenn in dieser Woche noch keine Einheit auf Strava steht (Serie ab 8 Wochen) |

Die Grenze beim „großen Sprung“ (40 %) ist eine eigene Annahme, keine Zahl aus einer Studie. Tests: `node tests/hints.test.js`.

## Verpflegung

Bei Rad- und Laufeinheiten und Rennen ab 75 Minuten stehen im Detail Richtwerte für Essen und Trinken
([`js/fuel.js`](js/fuel.js), Einstellungen `fuel` in `js/data.js`). Das ist kein persönlicher Ernährungsplan. Teste im
Training, was dein Magen verträgt.

| Dauer | Kohlenhydrate pro Stunde |
|---|---|
| 75 min bis 2,5 h (auch Konstanzer Triathlon) | 30–60 g |
| ab 2,5 h (auch Frankfurt) | 60–90 g, über 60 g nur mit einer Mischung aus Glukose und Fruktose |

- **Trinken:** 400–800 ml pro Stunde, bei Hitze eher mehr.
- **Carb-Loading:** In den letzten 2 Tagen vor einem Rennen über 1,5 h 10–12 g Kohlenhydrate pro kg Körpergewicht und Tag,
  bei 74 kg also rund 740–890 g. An diesen Tagen und am Renntag ersetzt die Zeile „Essen heute“ die Kalorien-Schätzung
  durch diese Angabe.
- **Quellen:** [Kohlenhydrate nach Dauer, Jeukendrup 2014](https://pubmed.ncbi.nlm.nih.gov/24791914/) ·
  [Trinken, ACSM 2007](https://pubmed.ncbi.nlm.nih.gov/17277604/) ·
  [Carb-Loading, Burke 2011](https://pubmed.ncbi.nlm.nih.gov/21660838/)

Tests: `node tests/fuel.test.js`.

## Rennplan

Tab Plan → **Rennplan** (Adresse `#plan-rennen`), auch offline. Umschalten zwischen „Prognose“ und „Ziel“:

- **Zwischenzeiten:** wann du aus dem Wasser kommst, wann du bei Kilometer 45, 90 und 135 auf dem Rad und bei 10, 21,1 und
  30 km im Marathon bist. Gerechnet wird mit gleichmäßigem Tempo in jeder Disziplin.
- **Tempo:** auf dem Rad als Pulsbereich. Dein Rennrad hat keinen Wattmesser. Mit einem Wattmesser stellt
  `racePlan.powerMeter: true` auf Watt um.
- **Verpflegung:** Kohlenhydrate und Trinken für Rad und Lauf, aus denselben Richtwerten wie oben.
- **Regeln und Packliste:** je Abschnitt ein kurzer Satz, darunter die Packliste für dein nächstes Rennen (vor dem 24.04. der
  Konstanzer Triathlon, danach Frankfurt). Die Häkchen bleiben auf dem Gerät gespeichert, je Rennen getrennt.
- **Startzeit:** ist noch nicht veröffentlicht, deshalb stehen dort Zeiten ab dem Start. Sag Claude Code die Uhrzeit aus
  der Athleten-Info, dann stehen dort echte Uhrzeiten (`racePlan.start`).
- **Welche Ansicht zuerst:** die Prognose, solange die Zielzeit auf dem Rad mehr Kraft braucht, als für den Marathon danach
  gut ist. Sonst das Ziel.

Die Regeln zum Tempo sind übliche Trainerpraxis, keine Zahlen aus einer Studie. Nach dem Rennen steht in „Heute“
„Ironman Frankfurt war vor 8 Tagen“ und „Saison abgeschlossen“.

Code: [`js/raceplan.js`](js/raceplan.js), Einstellungen: `racePlan` in `js/data.js`. Tests: `node tests/raceplan.test.js`.

## Plan im Kalender

Der ganze Plan steht als Kalender-Datei bereit: [`plan.ics`](plan.ics), ein ganztägiger Eintrag je Einheit vom 11.01. bis
zum Rennen, dazu die Vorbereitung auf Termine. Als **Abo** hält sich der Kalender selbst aktuell, wenn sich der Plan
ändert.

1. In der App das Zahnrad antippen, dann **„Plan im Kalender abonnieren“** (steht auch ganz unten im Wochenplan).
2. iPad oder iPhone fragt, ob du den Kalender abonnieren willst: bestätigen.
3. Öffnet sich nichts: App **Kalender** → **Kalender** → **Kalender hinzufügen** → **Kalenderabo hinzufügen** und diese
   Adresse einfügen: `https://stadiejan015-ux.github.io/Ironman-27/plan.ics`

Die Namen der Knöpfe können je nach iPadOS-Version leicht anders heißen. Wieder entfernen: in der Kalender-App unter
„Kalender“ auf das ⓘ neben „Ironman-Plan“, dann das Abo löschen.

- **Was nicht mitkommt:** Der Kalender zeigt den Plan ohne deine Bereitschaft und ohne Haken. Für den Tag selbst gilt „Heute“.
- **Neu erzeugen:** Nach jeder Änderung an `js/data.js`, `js/plan.js` oder `js/fuel.js` einmal
  `node scripts/build_calendar.js`. Vergisst man es, schlägt `node tests/build_calendar.test.js` fehl.
- **Privatsphäre:** In der Datei steht nur, was ohnehin öffentlich in `js/data.js` steht, keine Orte der Reisen.

## Zusammenfassung kopieren

Zahnrad → **„Zusammenfassung kopieren“** (auch im Wochenblatt). Ein Tipp kopiert höchstens 30 Zeilen: Rennen, Ziel und
Prognose, Phase, Termine, Stunden der letzten 7 und 28 Tage je Sportart, Erholung, FTP und CSS, Zone 2, Kraftwerte, den Plan
der nächsten 7 Tage und die Hinweise. Diesen Text fügst du in Claude ein und stellst deine Frage. Er verlässt dein Gerät
erst, wenn du ihn selbst einfügst.

Code: [`js/summary.js`](js/summary.js). Tests: `node tests/summary.test.js`.

## Leistungstests

Zwei Tests machen die Watt- und Tempo-Ziele im Plan genau. Die Testtage stehen in `js/data.js` unter
`season.tests`, die Ergebnisse unter `prediction` (FTP in `bike.ftpTests`, CSS in `swim.cssTests`).

| Test | Tag | Dauer | Ablauf |
|------|-----|-------|--------|
| FTP-Test (Rad) | Mi 27.01.2027 | 60 min | Ramp-Test auf Zwift wie am 24.10. (gleiche Rolle, gleiche Powerquelle): 20 min einfahren, Test bis zum Abbruch, ausrollen |
| CSS-Test (Schwimmen) | Fr 29.01.2027 | 45 min | 10 min einschwimmen, 400 m Kraul so schnell wie gleichmäßig möglich, 5 min locker, 200 m Kraul voll, ausschwimmen, beide Zeiten merken |

- **Wann:** In der ersten Woche der Grundlage, nach dem Wiedereinstieg. Mittwoch statt Dienstag, weil Montag Leg Day
  ist (48 h Abstand wie `flex.legDayHours`). Gehen 400 m Kraul am Stück noch nicht: CSS-Test 2–3 Wochen später.
- **Im Plan:** Am Testtag ersetzt der Test die erste Einheit derselben Sportart, mit fester Dauer. Eine andere harte
  Einheit an dem Tag wird locker. Am 27.01. steht „Lauf locker · 35 min“ + „FTP-Test · 60 min“, am 29.01.
  „CSS-Test · 45 min“ + „Oberkörper · 70 min“. Am Tag davor sagt ein Hinweis, was du vorbereitest (`eve`). Der Test zählt ins Soll wie jede Einheit (Woche ab 25.01.: 12 h +
  20 + 15 min = 12,6 h). Termine gehen vor. Bei schlechter Bereitschaft wird der Test wie jede harte Einheit locker,
  mit dem Satz „Test an einem frischen Tag nachholen“.
- **Warnung:** Liegt ein Testtag auf einem Termin (oder direkt davor bzw. in der Erholung danach), im Trainingslager,
  in der Reise, in einer Phase ohne harte Einheiten oder an einem Tag ohne diese Sportart, erscheint kein Test.
  Stattdessen steht oben im Saisonplan (Tab Plan) eine Warnung, wie bei Fehlern in den Phasen.
- **Ergebnis eintragen:** Nach dem Test Claude Code den Wert sagen, z. B. „FTP-Test 27.01.: 268 W“ oder
  „CSS-Test 29.01.: 400 m 7:05, 200 m 3:20“. Claude trägt ihn mit Datum ein, z. B.
  `{ date: "2027-01-27", ftp: 268, note: "Ramp-Test Zwift" }` bzw. `{ date: "2027-01-29", t400: "7:05", t200: "3:20" }`.
  CSS = (400-m-Zeit − 200-m-Zeit) / 2 pro 100 m, im Beispiel 1:53 /100 m.
- **Welcher Wert gilt:** das neueste Ergebnis bis heute (in der Testansicht bis zum Test-Datum), sonst die FTP aus
  Strava, sonst `prediction.fallback.ftp`. Die Seite setzt den Wert beim Start ein, alle Stellen folgen: Watt im Plan,
  FTP-Kachel, Rad-Highlight, Ironman-Tempo und Prognose. `scripts/save_prediction.js` rechnet mit derselben Zahl.
  `{ss}` = 88–93 % und `{p2}` = 55–75 % der FTP: bei 286 W 252–266 W und 158–215 W, bei 268 W 236–249 W und
  148–201 W. `{css}` wird zu „im CSS-Tempo (1:53 /100 m)“, ohne Test steht „zügig, gleichmäßig“.
- **Hinweis zum Stand:** in „Heute“ unter Einheiten mit Watt bzw. CSS-Tempo (antippen), an der FTP-Kachel im Tab
  Training (kurz, z. B. „vom 24.10., vor der Reise“) und in der Prognose:
  - Reise zwischen Test und heute: „FTP 286 W vom 24.10., vor der Reise gemessen – Watt eher zu hoch, im Zweifel
    nach Puls. Neuer Test Mi 27.01.“
  - sonst älter als 8 Wochen (`prediction.testMaxWeeks`): „FTP vom …, über 8 Wochen alt – neuer Test sinnvoll“
  - Testtag vorbei ohne neueres Ergebnis: „FTP-Test vom 27.01. noch nicht eingetragen – Wert Claude Code sagen“
  - CSS genauso; ohne jeden CSS-Test: „CSS-Test geplant am Fr 29.01.“

Tests: `node tests/plan.test.js` (Testtage, Soll, Warnungen) und `node tests/prediction.test.js` (aktueller Wert,
Hinweis, Beispiel 268 W).

## Gym-Tracker

**Ab 18.01.2027** (davor in der Einstiegswoche je 1×, leichter)**:** 1× Oberkörper und 2× Legs pro Woche, beide Leg Days hart (Wochenvorlage: Mo und Do Leg Day,
Fr Oberkörper). Gemessen wird der Fortschritt bei Bankdrücken (Oberkörper), Beinpresse und Beinstrecker (Leg Days).

**Titel der Krafteinheit in Garmin Connect** (Beispiele):

| Einheit | Titel | bedeutet |
|---|---|---|
| Leg Day | `Legs 3x8x200 + Beinstrecker 3x12x60` | Beinpresse 3 Sätze × 8 Wdh. × 200 kg, Beinstrecker 3 × 12 × 60 kg |
| Oberkörper | `Oberkörper 3x6x80` | Bankdrücken 3 Sätze × 6 Wdh. × 80 kg |
| unterwegs | `Legs 3x8x200 @Hotel Gym` | mit Gym-Ort (unterwegs nötig; ohne @Ort gilt ab 28.12. Konstanz) |
| ohne Zahlen | `Legs`, `Oberkörper` oder `Upper` | Einheit ohne Eintrag (zählt nur im Split) |

So liest der Tracker den Titel ([`js/gym.js`](js/gym.js), `Gym.parseGym`): Titel und Beschreibung werden an `+`,
`;`, `|`, `·` und Zeilenumbrüchen geteilt, nicht am Komma (das ist ein Dezimalzeichen, z. B. `82,5`). Jeder Teil mit
Zahlen ist ein Eintrag. Die Übung steht im Teil, sonst gilt die Hauptübung des Splits (Legs → Beinpresse,
Oberkörper → Bankdrücken). Ein Teil mit einer anderen Übung (z. B. `Rudern 3x10x50`) wird unter diesem Namen
gespeichert und zählt nie als Bankdrücken. `@Ort` gilt für die ganze Einheit, „kg“ ist optional, `x` und `×` gehen
beide. Groß- und Kleinschreibung ist egal. Erkannt werden „Oberkörper“, „Oberkoerper“, „Upper“, „Upper Body“ und „Upperbody“, für den Beinstrecker „Beinstrecker“,
„Beinstrecken“, „Leg extension(s)“ und „Leg ext.“. Ältere Titel gelten weiter: `Push 6x100`, `Pull 5x20`
(Klimmzüge mit 20 kg Zusatz), `Pull · Latzug 8x90`, `Push 6x100 @Bali`; Push und Pull zählen zum Oberkörper.
`scripts/update_garmin.py` speichert Titel und Beschreibung der Krafteinheiten, aus Strava-Beschreibungen übernimmt
`scripts/update_strava.py` nur Gym-Zeilen (Split, Übung, Zahlen, @Ort – jetzt auch „Oberkörper“ und „Beinstrecker“).
Aus jedem Eintrag rechnet der Tracker das 1RM nach Epley.

**Ort:** Ohne @Ort gilt ab 28.12.2026 „Konstanz“ (`gym.defaultPlace`), aber nicht in der Reise (Mai) und im
Trainingslager (aus `season.phases`); dort heißt es ohne @Ort „unbekannt“. Ältere Einträge behalten ihren Ort (Bali).
**Maschinen** (`gym.perPlace`: Beinpresse, Beinstrecker) werden nur an einem Ort verglichen: ab 28.12. nur in
Konstanz (bester Wert, nächstes Ziel, Stagnation, Fortschritt zum Ziel, in der Detailansicht „Bestes 1RM in
Konstanz“; das Diagramm dort zeigt weiter alle Orte, Punkte nach Ort gefärbt), vorher am aktuellen Ort (letzte
Einheit mit @Ort). Bankdrücken und Klimmzüge werden ortsübergreifend verglichen (PRs, bestes
1RM, Ziele; im Diagramm der Detailansicht eine Linie, Punkte nach Ort gefärbt).
**Karten im Tab Training** (`gym.lifts`): Bankdrücken (Oberkörper), Beinpresse und Beinstrecker (Legs).
**Hauptübungen** (`gym.mainExercise`, Eintrag ohne Übungsnamen): Legs = Beinpresse, Oberkörper und Push =
Bankdrücken, Pull = Weighted Pull-ups (Klimmzüge mit Zusatzgewicht; erkannt und mit Detailansicht, aber ohne Karte).
**Gym diese Woche und Split-Verteilung (4 Wochen):** Oberkörper (mit älteren Push- und Pull-Einheiten), Legs und
ohne Split. Hinweis „Legs kommen zu kurz“, wenn es in den 4 Wochen weniger Legs als Oberkörper waren (Plan 2:1).
Für die Klimmzüge steht im Titel das Zusatzgewicht. Das 1RM rechnet das Körpergewicht mit, und zwar den neueren Wert
aus Garmin-Waage und eigenem Eintrag (`gym.bodyWeight`, zurzeit 75 kg vom 11.11.):
(Körpergewicht + Zusatz) × (1 + Wdh. ÷ 30) − Körpergewicht. Angezeigt wird wieder das Zusatzgewicht. Beispiel:
5 Wdh. mit 20 kg bei 75 kg ergeben rund 36 kg statt 23 kg. Erkannt werden auch „Pull ups“, „Pull-ups“ und
„Klimmzüge“. Ein „Latzug“ im Titel zählt weiter als eigene Übung und nicht als Klimmzug (`gym.bodyweight`, `gym.aliases`).
**Nächstes Ziel** nach doppelter Progression (`gym.progression`: Bankdrücken 6–8 Wdh./+2,5 kg, Weighted Pull-ups
5–8 Wdh./+2,5 kg, Beinpresse 5–8 Wdh./+10 kg, Beinstrecker 10–15 Wdh./+5 kg): oberes Ende erreicht → schwerer und zurück aufs untere Ende, im Bereich →
1 Wdh. mehr, darunter → unteres Ende; bei Sätzen pro Satz. Badge „Wdh.-Ziel ✓“, wenn das letzte Wiederholungsziel
geschafft ist (nicht zu verwechseln mit dem 1RM-Ziel), und Hinweis bei Stagnation (3 Einträge ohne neues bestes 1RM).
**1RM-Ziel** je Übung (`gym.goals`: Bankdrücken 100 kg, Weighted Pull-ups 50 kg Zusatzgewicht, Beinpresse 300 kg;
Beinstrecker ohne Ziel):
kleiner Fortschrittsring neben dem 1RM (bestes geschätztes 1RM) und gestrichelte Ziellinie im Diagramm.
**Übungskarte:** oben einmal der große 1RM-Wert, daneben der Ring mit Prozent und Ziel. Darunter eine Mini-Linie des
1RM-Verlaufs und eine Liste mit letztem Eintrag, bestem Satz und nächstem Ziel, ohne Kästen (bei Maschinen am
Vergleichsort, z. B. „1RM geschätzt (Konstanz)“). Leere Karten zeigen das passende Titelbeispiel. Die Karte öffnet die
Detailansicht mit dem kompletten 1RM-Verlauf und allen Einträgen.
**Namen in Listen:** In der Aktivitäten-Liste steht bei Krafteinheiten der Garmin-Titel,
wenn er als Gym-Titel erkannt wird (z. B. „Push 5×70kg @Bali“). Sonst steht dort der Strava-Name, etwa wenn Garmin
nur „Krafttraining“ heißt (`Gym.displayName`).
Tests: `node tests/gym.test.js`.

## Muskeln

Im Tab Training zeigen zwei Figuren (vorn und hinten), welche Muskeln deine Einheiten beansprucht haben, umschaltbar
zwischen „Heute“ und „7 Tage“ (heute und die 6 Tage davor). Gibt es heute noch nichts einzufärben, startet die Karte mit
„7 Tage“. Ein Tipp auf einen Muskel oder eine Zeile zeigt, welche Einheiten ihn beansprucht haben und wann zuletzt.

**Alles ist geschätzt.** Garmin und Strava messen keine Muskeln. Die Anteile je Sportart und Übung sind grobe Annahmen, die
Karte sagt nichts über die Erholung eines Muskels. Rechenmodul: [`js/muscles.js`](js/muscles.js), Einstellungen `muscles` in
[`js/data.js`](js/data.js):

- **Ausdauer:** Minuten × Anteil des Muskels (`sports`). Bei Rad und Lauf kommt die Härte dazu: Garmins Belastung pro Stunde
  gegen deine übliche (`loadPerHour`), begrenzt durch `hardness`. Skitour, Langlauf, Ski alpin, Klettern und Wandern zählen mit.
- **Gym:** Sätze × Anteil (`exercises`) × `setPoints`. Welche Übungen du machst, steht einmal fest in `routine`, je
  Split mit der Zahl der Arbeitssätze. So reicht „Legs“ oder „Oberkörper“ als Titel. Nennt der Titel selbst 2 oder mehr Sätze
  einer Übung, zählen diese. Ein einzelner Satz („Legs 8x235“) gilt als Top-Satz, dann zählt die Liste.
- **Stufen:** wenig, mittel, viel ab festen Punkten (`levels`, eigene für Tag und Woche). So leuchtet ein kurzer Lauf nicht
  so stark wie ein Leg Day.
- **Nicht eingefärbt:** Krafteinheiten ohne „Legs“ oder „Oberkörper“ im Titel, Yoga und andere Sportarten werden genannt, nicht geraten.

**Übungen ändern:** in `routine` eintragen, z. B. `["Beinbeuger", 3]`, dazu im Text der Wochenvorlage (`season.week`; ein Test vergleicht beides). Jede Übung braucht eine Zeile in `exercises` (1 = Hauptmuskel).
Tests: `node tests/muscles.test.js`.

## Kalorien

In „Heute“ steht unter „Heute dran“ dezent **„Essen heute: mindestens ca. 3.800 kcal“**. Das ist eine grobe
Untergrenze, damit du nicht im Defizit trainierst. Es ist kein Ernährungsplan: kein Essen eintragen, kein „noch X kcal
übrig“, kein Defizit. Antippen öffnet ein Blatt mit der Aufschlüsselung (Grundumsatz, Alltag, jede Einheit, Zuschlag,
Summe).

**Formel** ([`js/energy.js`](js/energy.js), Einstellungen `energy` in [`js/data.js`](js/data.js)):
Tagesbedarf = Grundumsatz + Alltag + Training heute + Zuschlag, auf 100 kcal gerundet. An den zwei Tagen vor einem langen
Rennen und am Renntag steht hier statt der Schätzung die Verpflegung (siehe „Verpflegung“): Die Kalorien-Formel passt an
diesen Tagen nicht.

| Teil | So wird gerechnet |
|---|---|
| Grundumsatz | Ruhe-Verbrauch laut Garmin (`bmrKcal`), typischer Wert (Median) der letzten 7 Tage vor heute. Heute ist noch unvollständig und zählt nicht. |
| Alltag (Ø 28 Tage) | Garmins aktive kcal minus die kcal aller Garmin-Einheiten des Tages (auch ignorierter Zwift-Fahrten), Median der letzten 28 Tage vor heute. Tage mit Schwimmen und Tage mit einer Einheit ohne kcal zählen nicht, nie unter 0. |
| Training erledigt | Schwimmen immer geschätzt aus Bewegungszeit und Tempo, nie mit Garmins Zahl. Sonst Garmins kcal der Einheit, ohne Garmin-Wert Minuten × MET × 3,5 × kg / 200 (MET: Lauf 10, Rad 8, Kraft 5, Wintersport 8, Sonstiges 4). Eine Einheit in Strava und Garmin zählt einmal, ignorierte (Zwift-Regel der Reise) gar nicht. |
| Training geplant | Offene Einheiten aus „Heute dran“ mit deinem kcal/min-Schnitt der letzten 8 Wochen je Sportart (nur Einheiten mit Garmin-Wert, Schwimmen aus den Schätzungen), sonst mit dem MET-Richtwert. Erledigte zählen mit dem echten Wert, ersetzte (z. B. durch eine Skitour) gar nicht, die echte Einheit zählt ja schon. Ein Termin (MET 9) zählt nur mit den Minuten, die heute noch nicht trainiert sind. Auf der Reise zählt das offene Gym mit deiner typischen Dauer (sonst 60 min), die freiwillige Ausdauer erst, wenn du sie gemacht hast. |
| Zuschlag | Nur mit mindestens 6 Wiegungen in 14 Tagen: Schnitt der letzten 7 Tage mindestens 0,4 kg unter den 7 davor → +200 kcal, mindestens 0,8 kg → +300. Nie ein Abzug. |

- **Schwimmen:** Beim Schwimmen zeichnet die Uhr keinen Puls auf, Garmins kcal sind dort unzuverlässig. Die Seite
  nimmt deshalb das Tempo pro 100 m: linear zwischen 2:45 → MET 5,8 · 2:11 → 8,0 · 1:27 → 10,5, außerhalb begrenzt.
  Beispiel: 45 min bei 2:19/100 m und 74 kg ≈ 437 kcal. Ohne Strecke (nur in Garmin) gilt dein typisches Tempo der
  letzten 8 Wochen, sonst 2:11.
- **Gewicht:** der neuere Wert aus der Garmin-Waage und `gym.bodyWeight` (wie beim Gym-Tracker).
- **Ohne Garmin-Grundumsatz** steht „Essen heute: noch keine Schätzung“, und das Blatt sagt, was fehlt. Das ist so,
  bis die Garmin-Action nach diesem Update einmal gelaufen ist.
- **Grenzen:** Alles sind Schätzungen, Garmins Kalorien bei Kraft eher grob. Garmin rechnet bei einer Einheit den
  Grundumsatz während der Einheit mit (brutto); die MET-Formel ist ebenfalls brutto, und der Alltag zieht dieselben
  Brutto-Werte ab, so zählt nichts doppelt. Geplante Einheiten und Termine sind Richtwerte. Hast du eine Einheit
  heute kürzer als die Hälfte der geplanten Zeit gemacht, gilt sie nicht als erledigt: Sie zählt dann einmal echt und
  die geplante Einheit noch voll, die Zahl ist eher zu hoch als zu niedrig. Regelmäßiges Wiegen morgens
  (mindestens 6× in 14 Tagen, `energy.trend`) macht den Zuschlag erst möglich. Die Zeiträume im Blatt („Ø 28 Tage“,
  „letzte 8 Wochen“, „seit 2 Wochen“) kommen ebenfalls aus `energy`.
- **Testansicht:** Mit `?heute=2027-03-10` stehen die Einheiten des Tages als „geplant“; Grundumsatz und Alltag
  kommen aus den letzten Garmin-Tagen vor diesem Datum.
- Tests: `node tests/energy.test.js`, `python3 tests/update_garmin_test.py`.

## Zuletzt gemacht

In „Heute“ unter „Heute dran“: wie lange Schwimmen, Rad, Laufen, Langer Lauf (≥ 75 min),
Lange Fahrt (≥ 2,5 h) und Legs her sind, mit Ampel nach den Schwellen in `sinceLast` (`js/data.js`).
Während der Reise wird eine Sportart ohne passende Ausstattung grau („nicht verfügbar“) statt rot, lange
Einheiten sind dort nur Info. Berechnung: `sinceLast()` in [`js/flex.js`](js/flex.js), dieselbe
`lastWhere()`-Logik nutzt auch der Leg-Day-Check im Tagesvorschlag. Tests: `node tests/flex.test.js`.

## Wochenzusammenfassung

Karte „Woche“ in „Heute“ unter „Zuletzt gemacht“, nur aus festen Regeln (keine KI, keine API), direkt im
Browser berechnet ([`js/weekly.js`](js/weekly.js)). Mo/Di zeigt sie die abgeschlossene Vorwoche, sonst die
laufende. In „Heute“ ist sie kompakt: eine Highlight-Zeile in Kurzform (z. B. „Neuer PR: Bankdrücken“) und drei
große Werte (Ist / Soll, Einheiten, Belastung). „Ist / Soll“ (z. B. „9,5 / 14 h“) vergleicht die Stunden im Plan mit
dem Soll genau dieser Woche; ohne Soll (Reise, Wochen vor dem 11.01.2027) steht dort wie früher „Stunden“. Antippen öffnet das Blatt „Woche“ (`#heute-woche`) mit dem kompletten
Rückblick; dort lassen sich mit ← → 8 Wochen durchblättern. Ein „Wochen-Minimum erfüllt“ als Highlight entfällt in
der kompakten Karte, wenn sie dieselbe Woche zeigt wie die Ringe. Inhalt des Blatts: Highlight (neuer PR > Wochen-Minimum erfüllt >
längste Einheit), Gesamtstunden gegenüber dem Schnitt der 4 Wochen davor, **Ist / Soll** (je Zeile Schwimmen, Rad,
Laufen, Kraft und in Wochen mit Termin Wettkampf ein Balken Ist gegen Soll, darunter Wintersport nur mit Ist, falls
vorhanden, und Gesamt = Summe der Zeilen darüber; in der
laufenden Woche zeigt ein feiner Strich im Balken das Soll bis heute, damit Mittwoch nicht nach Rückstand aussieht;
darunter, welcher Termin im Soll steckt und was nicht im Soll zählt), Gym mit Splits und Einträgen, Ausdauer je
Sportart, Wochen-Minimum (nur wenn `flex.minimum` gesetzt ist), Garmin-Erholung mit Pfeil zur Vorwoche und höchstens 3 Hinweise.
„Legs kommen zu kurz“ erscheint nur, wenn der Plan in dieser Zeit Leg Days vorsah (nicht im Trainingslager und vor Rennen).
Wiederverwendet werden Kalender-Raster, Gym-Splits/PRs, Wochen-Minimum und „Zuletzt gemacht“.
Dazu die **Trainingsbelastung von Garmin**: Summe der Einheiten Mo–So mit Vergleich zur Vorwoche, Balken der
letzten 8 Wochen (Kraft / Ausdauer / Wintersport / Sonstiges), akut/chronisch mit Garmins Status. Einheiten ohne
Garmin-Belastungswert werden gezählt, nicht geschätzt. `scripts/update_garmin.py` speichert dafür für jede
Einheit aller Sportarten `activityTrainingLoad` (beim ersten Lauf 10 Wochen rückwirkend).
Schwellen: `weekly` in `js/data.js`. Tests: `node tests/weekly.test.js`.

## Kalender

Die letzten 10 Wochen als Raster Mo–So (neueste oben, [`js/calendar.js`](js/calendar.js)): Farbe nach
Sportart, mehrere Sportarten als Streifen (max. 3, Rest „+“), kräftiger bei längerer Tagesdauer
(< 45 / 45–90 / > 90 min), Gym-Split als Kürzel (O = Oberkörper, L = Legs, ältere Einträge Pu/Pl). Antippen eines Tages zeigt alle Einträge
einer Krafteinheit (z. B. „Beinpresse 4×10×200 kg, Beinstrecker 3×12×60 kg @Konstanz“). Wintersport hat eine eigene Farbe (Lila). Kraft kommt nur aus den zusammengeführten
Gym-Einheiten, damit nichts doppelt zählt. Antippen eines Tages zeigt die Einheiten darunter.
Tests: `node tests/calendar.test.js`.

## Anpassen

Alles Persönliche steht in [`js/data.js`](js/data.js):

| Feld | Bedeutung |
|------|-----------|
| `race` | Name, Datum und Ort deines Rennens (aktuell 27.06.2027 laut Presseberichten – offizielle Bestätigung prüfen) |
| `commitDate` | Start der Vorbereitung (Anmeldung, ein Jahr vor dem Rennen) |
| `goals` | Zielzeiten für Schwimmen, T1, Rad, T2, Laufen |
| `gym` | Hauptübung je Split, Aliase, Karten (`lifts`), Progression, 1RM-Ziele, Maschinen nur am selben Ort (`perPlace`), Ort ohne @Ort ab Datum (`defaultPlace`) |
| `season` | Saisonplan als feste Liste (`phases`: Daten, Stundenziel, `ramp`, `rules`, `swap`, Fokus), Wochenvorlage (`week`), Erholungswochen (`deload`), langer Lauf (`longRun`), Schwellen für erledigt/getauscht/Wintersport (`dayRules`), Termine (`events` mit Vorbereitung `prep`) und Testtage (`tests`) |
| `hints` | Hinweise des Tages: höchstens so viele (`max`) und die Schwellen je Regel |
| `fuel` | Verpflegung: Kohlenhydrate nach Dauer, Trinken, Carb-Loading |
| `racePlan` | Rennplan: Startzeit (`start`), Wattmesser ja/nein, Zwischenzeiten (`marks`), Regeln und Packliste |
| `energy` | Kalorien („Essen heute“): MET-Richtwerte, Schwimm-Stützpunkte, Tage für Grundumsatz, Alltag und eigenen Schnitt, Gewichtstrend-Zuschlag, Rundung |
| `readiness` | `loadRatioThrottle`: ob eine hohe Garmin-Belastung die Bereitschaftsstufe senkt (`false` = nur Hinweis) |
| `flex` | Reise-Zeitraum (`from`, `until`, `label`), Wochen-Minimum (`null` = keins), Zwift-Regel, Split-Rotation und -Erkennung |
| `sinceLast` | Ampel-Schwellen (Tage) und Mindestdauern für „Zuletzt gemacht“ |
| `weekly` | Schwellen der Wochen-Hinweise (HRV-Abfall, Schlaf, Belastungsfaktor), Anzahl Hinweise und Wochen |
| `freshness` | Ab wie vielen Stunden die Datenstand-Warnung gelb/rot wird, ab wann der Uhr-Hinweis kommt (`watchDays`), Startzeiten des Strava-Updates in Weltzeit (`stravaRunsUtc`), Link zu GitHub Actions |
| `layout` | Welche Abschnitte im Flex- und im Normalzeitraum standardmäßig eingeklappt sind |
| `plan` | Nur ohne `season`: Wochen je Phase nach einem Flex-Zeitraum (Wiedereinstieg, Grundlage 2, Aufbau 1; Aufbau 2 = Rest) |
| `zones`, `z2` | Eigene HF-Zonen und Parameter der Zone-2-Auswertung |
| `prediction` | Testergebnisse mit Datum (`bike.ftpTests`, `swim.cssTests`, Höchstalter `testMaxWeeks`) und Parameter der Rennprognose (IF, CdA, Ironman-Faktor, Mindestzahl Schwimmeinheiten `swim.fallbackMinSwims`, Gegenprobe `bike.compare`, Satz unter dem Verlauf `historyNote` …) |

Die Saisonphasen und ihre Wochenstunden stehen in `js/data.js` unter `season.phases` (siehe „Saisonplan“). Nach jeder
Änderung an der Saison einmal `node scripts/build_calendar.js` ausführen, damit der Kalender passt.

## Automatische Tests

Bei jedem Pull Request laufen auf GitHub alle Tests von selbst ([`.github/workflows/tests.yml`](.github/workflows/tests.yml)):
die JavaScript-Tests in deutscher Zeit und in Bangkok-Zeit, dazu die beiden Python-Tests.

- **Wo du das siehst:** im Pull Request ganz unten, vor dem Mergen. Grüner Haken bei „Alle Tests“ = alles in Ordnung. Rotes
  Kreuz = noch nicht mergen und Claude Code sagen: „Der Test im Pull Request ist rot, bitte beheben.“
- **Deine Angaben:** Trägt Claude einen Testwert, ein Datum, die Startzeit oder eine neue Zielzeit ein, prüft
  [`tests/data.test.js`](tests/data.test.js), ob sie lesbar und plausibel sind (z. B. 2680 statt 268 W fällt auf).
- **Sicher:** Der Ablauf darf nur lesen, bekommt keine Zugangsdaten und ändert nichts an der Seite.
- **Nicht dabei:** die Prüfung im Browser (`node tests/browser/abnahme.mjs`), die macht Claude vor jedem Pull Request.

Alles von Hand: `for f in tests/*.test.js; do node "$f" || break; done`, `python3 tests/update_garmin_test.py` und
`python3 tests/update_strava_test.py`.
