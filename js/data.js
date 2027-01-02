/*
 * Persönliche Einstellungen – frei anpassbar.
 * ------------------------------------------
 * Die Strava-Daten (Aktivitäten, Zonen, Bestleistungen) stehen in
 * js/strava-data.js und werden täglich automatisch aktualisiert.
 */
window.TRAINING = {
  commitDate: "2026-06-27",      // Anmeldung / Start der Vorbereitung

  // >>> Hier dein Rennen eintragen <<<
  race: {
    name: "Ironman Frankfurt 2027",
    date: "2027-06-27",           // laut Presse (EM Frankfurt), offizielle Bestätigung prüfen
    location: "Frankfurt am Main, Europameisterschaft",
    swimKm: 3.8, bikeKm: 180, runKm: 42.2,
  },

  // Saisonplan als feste Liste: from und to jeweils einschließlich, lückenlos vom Anmeldetag bis zum Renntag.
  // hours = Stundenziel pro Woche („frei“ = kein Ziel). ramp: "up" steigt über die Wochen der Phase von der
  // unteren zur oberen Zahl, "down" fällt, ohne Angabe (flat) gilt die Mitte. rules: noHard (keine intensiven
  // Einheiten), arrivalDays (so viele Tage nur „Locker ankommen“), noGym, noBike. travel: true = Reise (Optik
  // wie Flex auf der Zeitleiste). Namen ohne Länder – das Repo ist öffentlich. Stimmt etwas nicht, zeigt der
  // Tab Plan eine Warnung. Den Tagesvorschlag rechnet js/plan.js aus week (unten) und diesen Angaben.
  // focus: Der erste Punkt steht im Kopf („Fokus aktuell“), alle im Tab Plan – den passendsten Punkt nach vorn.
  // swap: Einheiten der Wochenvorlage in dieser Phase anpassen, nach dem Titel in der Vorlage. title und detail ersetzen
  // Titel und Text; keep: true = die Einheit behält ihre volle Dauer aus der Vorlage (oder die min hier), der Rest der
  // Woche wird kürzer (das Stundenziel bleibt). Zeile löschen = wieder die normale Vorlage.
  season: {
    phases: [
      { from: "2026-06-27", to: "2026-09-06", key: "einstieg", name: "Einstieg & Sommer", short: "Einstieg", hours: "6–10 h",
        focus: ["Lange Ausfahrten & Alpenpässe", "Anmeldung Ironman Frankfurt ✔", "Krafttraining etablieren", "Laufbasis aufbauen"] },
      { from: "2026-09-07", to: "2026-10-26", key: "base1", name: "Grundlage 1", hours: "8–11 h",
        focus: ["Viel lockere Zone 2 auf Rad & Lauf", "Schwimmtechnik (3×/Woche, Drills, Wasserlage)", "2–3× Krafttraining (Beine, Rumpf)", "FTP- und Laufbasis stabilisieren"] },
      { from: "2026-10-27", to: "2026-12-27", key: "travel", name: "Reise", hours: "frei", travel: true,
        focus: ["Gym nach Lust", "Ausdauer, wenn es passt", "Kein Soll"] },
      // Reise früher beendet: wieder zu Hause, bis zum Plan frei. anchor = einziger Anker: lockere Läufe pro Woche und
      // Minuten, in „Heute“ als Erinnerung ohne Soll (js/plan.js, runAnchor).
      { from: "2026-12-28", to: "2027-01-10", key: "free", name: "Frei nach Gefühl", hours: "frei", anchor: { runs: [2, 3], min: [20, 30] },
        focus: ["Trainieren, worauf du Lust hast", "2–3 lockere Läufe pro Woche, je 20–30 min", "Kein Soll, kein Plan"] },
      // Erste Planwoche mit eigener Vorlage (week in der Phase ersetzt die Vorlage unten): wenige Einheiten statt vieler kurzer
      { from: "2027-01-11", to: "2027-01-17", key: "startweek", name: "Einstiegswoche", short: "Einstiegswoche", hours: "8–10 h", rules: { noHard: true },
        focus: ["Leicht in den Plan starten", "Alles locker, nach Puls", "Kraft mit wenig Gewicht", "Freitag ist frei"],
        week: [
          { day: "Mo", sessions: [{ sport: "run", title: "Lauf locker", min: 35, type: "easy", detail: "Gleichmäßig in Zone 2 ({z2}, Puls {hr2}). Gehpausen sind erlaubt." }] },
          { day: "Di", sessions: [
            { sport: "swim", title: "Schwimmen Technik", min: 45, type: "easy", detail: "Drills (Abschlag, Catch-up, Seitlage) und lockere 50er mit viel Pause – kein Tempo." },
            { sport: "strength", title: "Oberkörper", min: 60, type: "strength", detail: "Deine sieben Übungen mit weniger Gewicht als früher und je 2 statt 3 Sätzen, dazu 10 min Core. Titel in Garmin z. B. „Oberkörper 2x8x60“." },
          ] },
          { day: "Mi", sessions: [
            { sport: "run", title: "Lauf locker", min: 30, type: "easy", when: "morgens", detail: "Kurz und ganz ruhig in Zone 2 ({z2}, Puls {hr2}). Zwicken Schienbein oder Knie, lass ihn weg." },
            { sport: "bike", title: "Rad Zone 2", min: 75, type: "easy", when: "abends", detail: "Ruhig in Zone 2 ({p2} W, Puls {hr2}), Trittfrequenz 85–95." },
          ] },
          { day: "Do", sessions: [
            { sport: "strength", title: "Leg Day", min: 60, type: "strength", detail: "Deine sechs Übungen mit deutlich weniger Gewicht als früher, je 2 Sätze, nicht ans Limit. Nach der langen Pause gibt es sonst starken Muskelkater. Titel in Garmin z. B. „Legs 2x8x120“." },
            { sport: "swim", title: "Schwimmen locker", min: 40, type: "easy", detail: "Ruhig ausschwimmen, das lockert die Beine nach dem Gym. Kein Tempo." },
          ] },
          { day: "Fr", sessions: [] },
          { day: "Sa", sessions: [
            { sport: "run", title: "Langer Lauf", min: 40, keep: true, type: "easy", long: true, detail: "Gleichmäßig in Zone 2 ({z2}, Puls {hr2}). Lang wird er erst in den nächsten Wochen." },
            { sport: "swim", title: "Schwimmen locker", min: 45, type: "easy", detail: "Gleichmäßig locker, z. B. 3 × 300 m, Fokus Wasserlage." },
          ] },
          { day: "So", sessions: [{ sport: "bike", title: "Lange Ausfahrt locker", min: 120, type: "easy", long: true, detail: "Ruhig in Zone 2 ({p2} W, draußen Puls {hr2}), kein Sweet Spot." }] },
        ] },
      { from: "2027-01-18", to: "2027-01-24", key: "reentry", name: "Wiedereinstieg", hours: "10–12 h", rules: { noHard: true },
        focus: ["Umfang Woche für Woche steigern", "Rad und Lauf nur Zone 2 nach Puls", "3–4× Schwimmen, Technik", "Gym auf 2–3× pro Woche reduzieren"] },
      { from: "2027-01-25", to: "2027-02-19", key: "base", name: "Grundlage", hours: "12–15 h", ramp: "up",
        focus: ["Viel Zone 2 auf Rad (Zwift) und Lauf", "4× Schwimmen", "2–3× Kraft, davon 2 Leg Days", "FTP-Test in der ersten Woche", "Langlauf ersetzt gern eine lockere Einheit"] },
      { from: "2027-02-20", to: "2027-02-28", key: "camp", name: "Trainingslager", hours: "15–18 h", rules: { noGym: true },
        focus: ["Lange Fahrten mit echten Watt", "Abschnitte im Ironman-Tempo", "Eine Koppeleinheit"] },
      { from: "2027-03-01", to: "2027-04-18", key: "build", name: "Aufbau", hours: "17,5–25 h", ramp: "up",
        focus: ["Umfangreichste Wochen, weil der Mai wegfällt", "Lange Fahrten 4–5 h", "Z2-Marathon im März", "Koppeleinheit alle 1–2 Wochen", "Jede 4. Woche leichter"] },
      { from: "2027-04-19", to: "2027-04-30", key: "races", name: "Wettkampf", hours: "~10 h",
        focus: ["Konstanzer Triathlon (Sa 24.04., Sprint)", "Danach locker bis zur Abreise"] },
      { from: "2027-05-01", to: "2027-05-31", key: "travel2", name: "Reise (Mai)", hours: "6–10 h", travel: true, rules: { noBike: true },
        // Ohne Rad ist der lange Lauf die wichtigste Einheit: bleibt lang, sonst wäre der Sprung im Juni zu groß
        swap: { "Langer Lauf": { keep: true, min: 110 } },
        focus: ["Erhaltung mit Laufen, Schwimmen, Gym", "Kein Rad eingeplant"] },
      { from: "2027-06-01", to: "2027-06-13", key: "racespec", name: "Rennspezifisch", hours: "14–16 h",
        // Die zwei letzten großen Wochenenden vor dem Taper: lange Einheiten zuerst, im Renntempo. Der lange Lauf nur
        // rund 10 % länger als im Mai (größere Sprünge erhöhen das Verletzungsrisiko).
        swap: {
          "Langer Lauf": { keep: true, min: 120 },
          "Lange Ausfahrt": { keep: true, title: "Lange Fahrt im Renntempo", detail: "Zone 2 ({p2} W, draußen Puls {hr2}), darin 3 × 40 min im Ironman-Tempo ({im} W, draußen Puls oben in Zone 2) mit 10 min locker dazwischen, am ersten Wochenende nur 3 × 20 min. Rad, Kleidung und Verpflegung wie am Renntag." },
          "Koppellauf": { keep: true, detail: "Direkt nach dem Rad: 20 min im geplanten Marathon-Tempo ({rp}), dann locker auslaufen. Bewusst bremsen, die Beine laufen am Anfang zu schnell." },
          "Schwimmen locker": { title: "Freiwasser mit Neo", detail: "Gleichmäßig locker im Neo, alle 8–10 Züge nach vorn schauen. Nie allein und mit Boje. Ohne Freiwasser im Becken, Fokus Wasserlage." },
        },
        focus: ["Radgefühl zurückholen", "Lange Fahrt im Renntempo", "Koppeleinheit", "Freiwasser mit Neo"] },
      { from: "2027-06-14", to: "2027-06-27", key: "taper", name: "Taper & Rennen", hours: "6–9 h", ramp: "down",
        swap: {
          "Lange Ausfahrt": { title: "Ausfahrt im Renntempo", detail: "Locker in Zone 2 ({p2} W, draußen Puls {hr2}), darin 3 × 10 min im Ironman-Tempo ({im} W, draußen Puls oben in Zone 2) mit 5 min locker dazwischen. Danach Reifen, Schaltung und Bremsen prüfen." },
          "Koppellauf": { detail: "Direkt nach dem Rad im geplanten Marathon-Tempo ({rp}), kurze schnelle Schritte." },
          "Schwimmen locker": { title: "Freiwasser mit Neo", detail: "Locker im Neo mit 4 × 1 min im Renntempo, alle 8–10 Züge nach vorn schauen. Nie allein und mit Boje. Ohne Freiwasser im Becken." },
        },
        focus: ["Umfang −40–60 %, Intensität kurz halten", "Schlaf, Carb-Loading, Check-in"] },
    ],
    // Ab diesem Tag gibt es die Wochenvorlage (Soll/Ist, Tagesvorschlag). Davor kein Soll, auch nicht rückwirkend.
    weekFrom: "2027-01-11",
    // Erholungswochen (Montag): Wochenziel = factor × Wochenziel der Vorwoche. Sie zählen nicht zur Rampe.
    deload: { weeks: ["2027-03-01", "2027-03-29"], factor: 0.7 },
    // Langer Lauf: höchstens stepPct % länger als der längste Lauf der letzten days Tage, bei kurzen Läufen stepMin Minuten
    // mehr (auf 5 min). Größere Sprünge erhöhen das Verletzungsrisiko (Quelle: README „Langer Lauf“). Im Plan zählen die
    // geplanten Läufe ab start (angenommener längster Lauf vor dem Plan), die übrige Zeit bekommt das Schwimmen am selben
    // Tag, dann die lange Ausfahrt. In „Heute“ zählen die echten Läufe: Hinweis, wenn der geplante Lauf zu lang wäre.
    longRun: { start: 30, stepPct: 10, stepMin: 10, days: 30 },
    // Heute (js/plan.js, todayPlan): Eine geplante Einheit ist erledigt, wenn heute schon eine Einheit derselben
    // Sportart da ist (Strava oder Garmin), mindestens doneShare × geplante Dauer. Wintersport (Skitour, Langlauf,
    // Rollski, Schneeschuh) ab winterReplaceMin Minuten am Tag bzw. Ski alpin/Snowboard ab alpineReplaceMin: alle noch
    // offenen Einheiten gelten als ersetzt, nachgeholt wird nichts. Ab winterEasyNextDayMin Minuten Wintersport ist
    // die harte Einheit am Folgetag locker. Tage getauscht: Eine Einheit an einem anderen Tag derselben Woche schließt die
    // geplante, wenn sie mindestens movedShare × geplante Dauer hat und dort nicht im Plan stand (nie Tests und Termine).
    dayRules: { doneShare: 0.5, movedShare: 0.8, winterReplaceMin: 90, alpineReplaceMin: 180, winterEasyNextDayMin: 180 },
    // Wochenvorlage Mo–So für den Tagesvorschlag (js/plan.js). min = Minuten in einer vollen Woche (zusammen 19 h),
    // max = Obergrenze, wenn die Woche hochskaliert wird. type: easy = locker, hard = intensiv, strength = Kraft
    // (bleibt immer bei min). Die Ausdauer-Einheiten werden gemeinsam auf das Wochenziel der Phase skaliert,
    // mindestens 20 min. easy = Titel, wenn die Einheit locker statt intensiv sein soll; when = Tageszeit.
    // Platzhalter: {ss} Sweet-Spot-Watt und {p2} Watt Zone 2 (beide aus der aktuellen FTP, siehe prediction.bike.ftpTests),
    // {css} Schwimmtempo aus dem letzten CSS-Test (ohne Test „zügig, gleichmäßig“), {z2} Lauf-Pace Zone 2, {hr2} und {hr3} Puls Zone 2 und 3,
    // {im} Watt im Ironman-Tempo (prediction.bike.intensityRange × FTP), {rp} Marathon-Tempo aus der Zielzeit (goals.run).
    // short: kürzerer Text für kürzere Einheiten, [unter so vielen Minuten, Text]. long: true = zählt als lange Einheit
    // in der Übersicht „Alle Wochen“.
    week: [
      { day: "Mo", note: "Puffertag – bei schlechter HRV Lauf 30 min, Leg Day nur Hauptübungen.", sessions: [
        { sport: "run", title: "Lauf locker", min: 60, max: 75, type: "easy", detail: "Gleichmäßig in Zone 2 ({z2}, Puls {hr2})." },
        { sport: "strength", title: "Leg Day", min: 70, type: "strength", detail: "Beinpresse 3 × 5–8, RDL mit Kurzhanteln 3 × 6–10, Bulgarian Split Squats 3 × 6–10 pro Bein, Beinbeuger sitzend 3 × 8–12, Beinstrecker 3 × 10–15 (Lehne weit hinten), Wadenheben stehend 3 × 8–12. Bei wenig Zeit je 2 Sätze. Danach 10 min Mobility. Titel in Garmin z. B. „Legs 3x8x200 + Beinstrecker 3x12x60“." },
      ] },
      { day: "Di", sessions: [
        { sport: "swim", title: "Schwimmen Serie", min: 60, max: 75, type: "hard", easy: "Schwimmen locker", detail: "Einschwimmen 300 m, z. B. 6 × 200 m {css} (20 s Pause), 200 m locker.",
          short: [[45, "Einschwimmen 200 m, z. B. 4 × 200 m {css} (20 s Pause), 200 m locker."], [30, "Einschwimmen 200 m, z. B. 4 × 100 m {css} (20 s Pause), 100 m locker."]] },
        { sport: "bike", title: "Rad Zone 2", min: 105, max: 180, type: "easy", detail: "Ruhig in Zone 2 ({p2} W, Puls {hr2}), Trittfrequenz 85–95." },
      ] },
      { day: "Mi", sessions: [
        { sport: "run", title: "Lauf-Intervalle", min: 60, max: 75, type: "hard", when: "morgens", easy: "Lauf locker", detail: "15 min einlaufen, 4 × 4 min zügig (3 min Trabpause), auslaufen.",
          short: [[45, "10 min einlaufen, 3 × 4 min zügig (3 min Trabpause), 5 min auslaufen."], [35, "8 min einlaufen, 4 × 1 min zügig (1 min Trabpause), 5 min auslaufen."]] },
        { sport: "bike", title: "Rad Zone 2", min: 75, max: 120, type: "easy", when: "abends", detail: "Ruhig in Zone 2 ({p2} W, Puls {hr2})." },
      ] },
      { day: "Do", sessions: [
        { sport: "strength", title: "Leg Day", min: 70, type: "strength", detail: "Beinpresse 3 × 5–8, RDL mit Kurzhanteln 3 × 6–10, Bulgarian Split Squats 3 × 6–10 pro Bein, Beinbeuger sitzend 3 × 8–12, Beinstrecker 3 × 10–15 (Lehne weit hinten), Wadenheben stehend 3 × 8–12. Bei wenig Zeit je 2 Sätze. Danach 10 min Mobility. Titel in Garmin z. B. „Legs 3x8x200 + Beinstrecker 3x12x60“." },
        { sport: "swim", title: "Schwimmen Technik", min: 60, max: 75, type: "easy", detail: "Drills (Abschlag, Catch-up, Seitlage), 8 × 50 m sauber, ruhige Atmung – kein Tempo." },
      ] },
      { day: "Fr", sessions: [
        { sport: "swim", title: "Schwimmen locker", min: 60, max: 75, type: "easy", detail: "Gleichmäßig locker, z. B. 3 × 400 m mit Pull-Buoy, Fokus Wasserlage.",
          short: [[30, "Gleichmäßig locker, z. B. 2 × 300 m mit Pull-Buoy, Fokus Wasserlage."]] },
        { sport: "strength", title: "Oberkörper", min: 70, type: "strength", detail: "Bankdrücken 3 × 6–8, Latzug 3 × 6–10, Schulterpresse (Maschine) 3 × 6–10, T-Bar-Rudern mit Brustauflage 3 × 6–10, Seitheben (Maschine) 3 × 10–15, Trizeps über Kopf (Kabel) 3 × 8–12, Bizepscurls (Kurzhanteln) 3 × 8–12. Bei wenig Zeit je 2 Sätze. Dazu 15 min Core. Titel in Garmin z. B. „Oberkörper 3x6x80“." },
      ] },
      { day: "Sa", sessions: [
        { sport: "run", title: "Langer Lauf", min: 135, max: 165, type: "easy", long: true, detail: "Gleichmäßig in Zone 2 ({z2}, Puls {hr2}), letzte 10 min etwas zügiger." },
        { sport: "swim", title: "Technik-Schwimmen", min: 45, max: 60, type: "easy", detail: "Drills und lockere 50er, Fokus Atmung und Wasserlage." },
      ] },
      { day: "So", sessions: [
        { sport: "bike", title: "Lange Ausfahrt", min: 240, max: 330, type: "hard", long: true, easy: "Lange Ausfahrt locker", detail: "Zone 2 ({p2} W, draußen Puls {hr2}), darin 3 × 15 min Sweet Spot ({ss} W, draußen Puls oben in Zone 3, {hr3}) mit 5 min locker dazwischen. Verpflegung üben." },
        { sport: "run", title: "Koppellauf", min: 30, max: 75, type: "easy", brick: true, detail: "Direkt nach dem Rad locker in Zone 2 ({z2}), kurze schnelle Schritte." },
      ] },
    ],
    // Termine (außer camp): am Tag selbst ist der Termin der Vorschlag, am Tag davor 30 min locker mit
    // 3 kurzen Steigerungen, die 2 Tage danach Erholung. date null = Datum noch offen (zählt nirgends, steht in der
    // Liste als „Datum offen“). durationH = Dauer in Stunden, zählt ins Soll des Tages; "goals" = Summe der
    // Zielzeiten unten (wie „Ziel vs. Prognose“). Der Heute-Kopf zählt die Tage bis zum nächsten Termin.
    // noLegsDays: in so vielen Tagen davor kein Leg Day; noGymDays: in so vielen Tagen davor gar keine Kraft. Die freie
    // Zeit bekommt die Ausdauer, das Wochenziel bleibt.
    // prep: Vorbereitung als Hinweis in „Heute“, [ab so vielen Tagen davor, Text], absteigend. Ohne Datum: von askFrom bis
    // askUntil fragt „Heute“ nach dem Tag. sport "run" bei einem Termin im Training: „Heute“ warnt vor einem zu großen Sprung.
    events: [
      { date: "2027-02-20", to: "2027-02-27", name: "Trainingslager", type: "camp",
        prep: [[21, "Sag Claude Code, welche Sportarten es dort gibt und ob ein Schwimmbad da ist. Dann passt der Plan fürs Lager."],
          [2, "Einpacken: Lauf-, Rad- und Schwimmsachen, Pulsgurt, Ladegerät der Uhr, Verpflegung für die langen Fahrten."]] },
      { date: null, when: "Mitte/Ende März", askFrom: "2027-02-15", askUntil: "2027-03-31", name: "Marathon in Zone 2, privat", type: "training", sport: "run", durationH: 4, calm: { before: 5, after: 7, factor: 0.6 }, noLegsDays: 4, noGymDays: 2,
        prep: [[7, "Strecke und Verpflegung festlegen. Kein Rennen: von Anfang an in Zone 2 bleiben."], [1, "Schuhe, Gels und Getränke bereitlegen, nichts Neues ausprobieren."]] },
      { date: "2027-04-24", name: "Konstanzer Triathlon, Sprint", type: "race", durationH: 1.25, noLegsDays: 4, noGymDays: 2,
        prep: [[7, "Rad prüfen und beide Wechsel einmal durchspielen: Helm, Startnummernband, Schuhe. Startzeit beim Veranstalter nachsehen."],
          [1, "Tasche packen (Packliste: Tab Plan, Rennplan), Reifen aufpumpen, früh schlafen. Frühstück 2–3 h vor dem Start, so wie du es kennst."]] },
      { date: "2027-06-27", name: "Ironman Frankfurt", type: "main", durationH: "goals", noLegsDays: 10, noGymDays: 5,
        prep: [[28, "Rad zur Durchsicht geben: Reifen, Kette, Bremsen. Lange Einheiten ab jetzt nur mit der Verpflegung vom Renntag."],
          [14, "Ab jetzt nichts Neues mehr: Schuhe, Kleidung, Riegel und Gels wie in den langen Einheiten. Rennplan im Tab Plan durchgehen."],
          [7, "Umfang runter, kurze schnelle Abschnitte bleiben. Viel schlafen. Athleten-Info lesen: Startzeit, Check-in, Beutel. Packliste im Rennplan durchgehen."],
          [1, "Rad und Beutel abgeben, die Zeiten stehen in der Athleten-Info. Früh und bekannt essen, alles für morgen hinlegen."]] },
    ],
    // Leistungstests: Am Testtag ersetzt der Test die erste Einheit derselben Sportart (sport), mit fester Dauer
    // (min, zählt ins Soll). Eine andere harte Einheit an dem Tag wird locker; Termine gehen vor. Bei schlechter
    // Bereitschaft wird der Test locker („Test an einem frischen Tag nachholen“). Liegt ein Testtag auf einem
    // Termin, in einer Phase ohne harte Einheiten (noHard) oder an einem Tag ohne diese Sportart, zeigt der Tab Plan
    // eine Warnung. Die Ergebnisse stehen unten bei prediction (bike.ftpTests, swim.cssTests); Claude trägt sie ein.
    // Mittwoch statt Dienstag: Montag ist Leg Day (48 h Pause wie flex.legDayHours). eve: Hinweis am Abend davor.
    tests: [
      { kind: "ftp", date: "2027-01-27", sport: "bike", title: "FTP-Test", min: 60,
        eve: "Heute nichts Hartes mehr und früh schlafen. Rolle, Ventilator und Getränk bereitstellen, letzte große Mahlzeit 2–3 h vor dem Test.",
        detail: "Ramp-Test auf Zwift wie am 24.10. (gleiche Rolle, gleiche Powerquelle): 20 min einfahren, Test bis zum Abbruch, ausrollen. Danach Claude Code den Wert sagen, z. B. „FTP-Test 27.01.: 268 W“." },
      { kind: "css", date: "2027-01-29", sport: "swim", title: "CSS-Test", min: 45,
        eve: "Heute locker. Für morgen: Uhr mitnehmen, eine freie Bahn suchen und beide Zeiten merken (400 m und 200 m).",
        detail: "10 min einschwimmen, 400 m Kraul so schnell wie gleichmäßig möglich, 5 min locker, 200 m Kraul voll, ausschwimmen – beide Zeiten merken. Danach Claude Code die Zeiten sagen, z. B. „CSS-Test 29.01.: 400 m 7:05, 200 m 3:20“. Gehen 400 m Kraul am Stück noch nicht: Test 2–3 Wochen später." },
    ],
  },

  // Bereitschaft (Tagesvorschlag): loadRatioThrottle false = ein hohes Garmin-Belastungsverhältnis (über 1,5)
  // senkt die Stufe nicht mehr, es steht nur als Hinweis da („im Plan eingeplant“). true = alte Regel.
  readiness: { loadRatioThrottle: false },

  // Reise (früher Flex-Modus): flexibles Training unterwegs. Muss zur Phase „Reise“ oben passen (from/until).
  // Ist active false oder das Datum nach until, verhält sich die Seite wie bisher.
  flex: {
    active: true,
    from: "2026-10-27",
    until: "2026-12-27",        // Reise früher beendet; ab 28.12. zählen Zwift-Fahrten wieder
    label: "Reise",
    ignoreVirtualRides: true,   // Zwift-Fahrten in der Reisezeit nicht werten (fährt jemand anderes über den Account); nur mit „Zwift“ im Namen
    // Wochen-Minimum pro Woche (Mo–So), z. B. { gym: 4, endurance: 2, enduranceMinMinutes: 20, swim: 0 }.
    // null = kein Minimum: keine Ringe, keine Häkchen, kein Soll.
    minimum: null,
    rotation: ["Push", "Pull", "Legs"],
    legDayHours: 48,            // so lange nach Leg Day kein harter Lauf
    reentryDays: 14,            // Hinweis zum Wiedereinstieg vor dem Ende
    defaultEquipment: ["gym", "treadmill", "runOutside"],
    // Erkennung des Splits im Titel/der Beschreibung (Groß-/Kleinschreibung egal)
    splitKeywords: {
      Push: ["push", "brust", "chest", "bankdrücken", "bench"],
      Pull: ["pull", "rücken", "back", "pullups", "klimmzüge", "klimmzug", "latzug", "lat pulldown", "lat"],
      Legs: ["legs", "leg day", "legday", "leg", "beine", "beinpresse", "leg press"],
    },
  },

  // „Zuletzt gemacht“ (Abschnitt Heute): Tage seit der letzten Einheit – grün bis / gelb bis, danach rot.
  // Rad inkl. Zwift, Laufen inkl. Laufband, Legs = Gym-Split. minMinutes = Mindestdauer für „lang“.
  sinceLast: {
    swim:     { green: 7,  yellow: 14 },
    bike:     { green: 10, yellow: 21 },
    run:      { green: 4,  yellow: 10 },
    longRun:  { green: 14, yellow: 28, minMinutes: 75 },
    longRide: { green: 21, yellow: 42, minMinutes: 150 },
    legs:     { green: 5,  yellow: 9 },
  },

  // Wochenzusammenfassung (Abschnitt Heute) – feste Regeln, keine KI. Schwellen für die Hinweise:
  weekly: {
    hrvDropPct: 10,   // HRV-Wochenschnitt so viel % unter dem 4-Wochen-Schnitt …
    sleepMinH: 7,     // … und Schlaf unter so vielen Stunden → „Erholung im Blick behalten“
    loadFactor: 1.5,  // Wochenbelastung über dem 1,5-Fachen des 4-Wochen-Schnitts (Teil 2)
    maxHints: 3,      // höchstens so viele Hinweise
    weeksBack: 8,     // so viele Wochen lassen sich mit ← → durchblättern
  },

  // Hinweise des Tages (js/hints.js, Abschnitt Heute): feste Regeln, höchstens max auf einmal. Sie ändern den Plan nie.
  hints: {
    max: 3,
    runTolMin: 5,                  // Lauf zu lang: erst ab so vielen Minuten über der Grenze (Regel: season.longRun)
    hrvDropPct: 10,                // HRV zwei Nächte so viel % unter dem Schnitt der letzten 28 Tage
    rhrRise: 5,                    // Ruhepuls so viele Schläge über dem Schnitt der letzten 28 Tage
    baseDays: 28, baseMinDays: 10, // Vergleichszeitraum und wie viele Werte er mindestens braucht
    sleepMinH: 6,                  // letzte Nacht kürzer als so viele Stunden
    legDays: 2,                    // harte Lauf- oder Radeinheit frühestens so viele Tage nach Leg Day (Mo → Mi wie im Plan)
    behindH: 2.5, behindShare: 0.35, behindFromDay: 3,   // Woche im Rückstand: ab Donnerstag (0 = Mo), so viele Stunden und Anteil
    jumpPct: 40, jumpMinH: 6, jumpUntilDay: 2,           // Großer Sprung: geplante Ausdauer so viel % über der stärksten der letzten 4 Wochen, ab 6 h, Mo bis Mi
    eventRunDays: 14,                                    // Lauf-Termin im Training (sport: "run" am Termin, z. B. Marathon): so viele Tage davor vor einem zu großen Sprung warnen
    restartDays: 14, restartWithin: 45,                  // Reise: letzter Lauf länger her als 14 Tage, Plan beginnt in höchstens 45 Tagen
    streakMin: 8, streakFromDay: 4,                      // Strava-Serie ab so vielen Wochen, Hinweis ab Freitag
  },

  // Warnung bei veralteten Daten (Banner oben): Alter in Stunden, ab dem gelb bzw. rot gewarnt wird
  freshness: {
    stravaWarnH: 20, stravaBadH: 48,   // Strava-Update läuft dreimal am Tag: gelb erst, wenn zwei hintereinander ausfallen
    garminWarnH: 10, garminBadH: 24,   // Garmin: GitHub startet nur 1–4 der stündlichen Läufe, dazu einer nach jedem Strava-Update
    fallbackWarnDays: 2,               // alte Strava-Daten ohne Uhrzeit: erst ab 2 Tagen warnen
    stravaRunsUtc: ["04:40", "13:40", "20:40"], // Startzeiten des Strava-Updates in Weltzeit (Einstellungen zeigen sie in deiner Ortszeit); mit der geplanten Aufgabe ändern
    watchDays: 2,                      // letzter Garmin-Tageswert älter als gestern → „Uhr nicht synchronisiert“; Schlaf → „Letzte Schlafdaten“
    actionsUrl: "https://github.com/stadiejan015-ux/Ironman-27/actions",
  },

  // Nur ohne season (oben) gebraucht: dann rechnet die Seite die Phasen um den Flex-Zeitraum herum.
  // Wochen je Phase zwischen Flex-Ende und Peak (Aufbau 2 = Rest bis zum Peak).
  // Bleiben für Aufbau 2 weniger als minBuild2Weeks, zeigt der Saisonplan eine Warnung.
  plan: {
    reentryWeeks: 2,    // Wiedereinstieg (6–9 h/Woche)
    base2Weeks: 6,      // Grundlage 2 (10–13 h)
    build1Weeks: 6,     // Aufbau 1 (12–15 h)
    minBuild2Weeks: 3,  // Aufbau 2 (14–18 h) mindestens
  },


  // Gym-Tracker: Titel der Krafteinheit in Garmin Connect, z. B. „Push 6x100“, „Pull 5x20“ (Klimmzüge, 20 kg Zusatz),
  // „Legs 3x10x180“, „Push 6x100 @Bali“. Nur „Push“ = Einheit ohne Eintrag.
  gym: {
    // Hauptübung je Split (Eintrag ohne Übungsnamen). Ab 11.01.: 1× Oberkörper (Bankdrücken), 2× Legs (Beinpresse und
    // Beinstrecker). Push und Pull bleiben für alte Einträge erkannt und zählen zum Oberkörper.
    // Titel in Garmin z. B. „Legs 3x8x200 + Beinstrecker 3x12x60“ oder „Oberkörper 3x6x80“ (Teile trennen mit + ; | ·)
    mainExercise: { Push: "Bankdrücken", Pull: "Weighted Pull-ups", Legs: "Beinpresse", Oberkörper: "Bankdrücken" },
    aliases: {
      "Bankdrücken": ["bankdrücken", "bankdruecken", "bench press", "bench"],
      "Weighted Pull-ups": ["weighted pull-ups", "weighted pull ups", "weighted pullups", "pull-ups", "pull ups", "pullups", "pull-up", "pull up", "klimmzüge", "klimmzuege", "klimmzug"],
      "Latzug": ["latzug", "lat pulldown", "pulldown", "lat"],   // keine Hauptübung mehr, aber erkannt: Latzug-Sätze zählen so nicht als Klimmzüge
      "Beinpresse": ["beinpresse", "leg press"],
      "Beinstrecker": ["beinstrecker", "beinstrecken", "leg extension", "leg extensions", "leg ext."],   // zählt zum Leg Day
      // übrige feste Übungen (muscles.routine): erkannt, damit ihre Gewichte nie bei Beinpresse oder Bankdrücken landen
      "RDL": ["rdl", "rdls", "rumänisches kreuzheben", "romanian deadlift"],
      "Bulgarian Split Squats": ["bulgarian split squats", "bulgarian split squat", "split squats", "split squat", "bulgarians"],
      "Beinbeuger": ["beinbeuger", "beinbeugen", "leg curl", "leg curls"],
      "Wadenheben": ["wadenheben", "waden", "calf raise", "calf raises"],
      "Schulterpresse": ["schulterpresse", "schulterdrücken", "shoulder press"],
      "T-Bar-Rudern": ["t-bar-rudern", "t-bar rudern", "t-bar row", "t-bar"],
      "Seitheben": ["seitheben", "lateral raise", "lateral raises"],
      "Trizeps über Kopf": ["trizeps über kopf", "trizeps"],
      "Bizepscurls": ["bizepscurls", "bizeps curls", "bizeps", "curls"],
    },
    splitKeywords: {
      Push: ["push"], Pull: ["pull"], Legs: ["leg day", "legday", "legs", "leg", "beine"],
      Oberkörper: ["oberkörper", "oberkoerper", "upper body", "upperbody", "upper"],
    },
    // Karten im Tab Training; Klimmzüge bleiben erkannt und in der Detailansicht, aber ohne Karte
    lifts: ["Bankdrücken", "Beinpresse", "Beinstrecker"],
    // Übungen mit Körpergewicht: Im Titel steht das Zusatzgewicht („Pull 5x20“ = 5 Klimmzüge mit 20 kg),
    // das 1RM rechnet das aktuelle Körpergewicht (Garmin) mit und zeigt wieder das Zusatzgewicht
    bodyweight: ["Weighted Pull-ups"],
    bodyWeight: { kg: 75, date: "2026-11-11" },   // eigenes Körpergewicht dafür; ein neuerer Garmin-Wert (Waage) ersetzt es
    perPlace: ["Beinpresse", "Beinstrecker"],   // Maschinen: nur am selben Gym-Ort vergleichen; leer = alle ortsübergreifend
    // Ort einer Einheit ohne @Ort ab from – nicht in der Reise und im Trainingslager (aus season.phases). Ab from werden
    // die Maschinen nur noch hier verglichen (Bestwert, nächstes Ziel, Stagnation).
    defaultPlace: { place: "Konstanz", from: "2026-12-28" },
    // Nächstes Ziel nach doppelter Progression: Wiederholungsbereich [unten, oben] und Gewichtsschritt in kg
    progression: {
      "Bankdrücken": { reps: [6, 8], step: 2.5 },
      "Weighted Pull-ups": { reps: [5, 8], step: 2.5 },
      "Beinpresse":  { reps: [5, 8], step: 10 },
      "Beinstrecker": { reps: [10, 15], step: 5 },
      stagnation: 3,   // so viele Einträge ohne neues bestes 1RM → Hinweis „kein Fortschritt“
    },
    // Zielwert je Übung als geschätztes 1RM in kg (Übung weglassen = kein Ziel anzeigen, z. B. Beinstrecker)
    goals: { "Bankdrücken": 100, "Weighted Pull-ups": 50, "Beinpresse": 300 },   // Klimmzüge: 1RM-Zusatzgewicht
  },

  // Muskel-Anzeige im Tab Training (js/muscles.js). Alles geschätzt: Garmin und Strava messen keine Muskeln.
  // Muskeln: chest Brust, shoulders Schultern, biceps, triceps, forearms Unterarme, core Rumpf, back Rücken, lower unterer
  // Rücken, glutes Po, quads Oberschenkel vorn, hams Oberschenkel hinten, calves Waden.
  muscles: {
    // Deine festen Übungen je Gym-Tag mit Arbeitssätzen: [Übung, Sätze]. Gilt für jede Einheit mit diesem Split. Stehen im Titel
    // selbst 2 oder mehr Sätze einer Übung, zählen diese; Übungen nur im Titel kommen dazu. Jede Übung braucht eine Zeile in exercises.
    // Deine Liste vom 01.01.2027 (Wiederholungen stehen im Wochenplan, season.week). 3 Sätze sind die Regel, bei wenig Zeit 2.
    routine: {
      Legs: [["Beinpresse", 3], ["RDL", 3], ["Bulgarian Split Squats", 3], ["Beinbeuger", 3], ["Beinstrecker", 3], ["Wadenheben", 3]],
      Oberkörper: [["Bankdrücken", 3], ["Latzug", 3], ["Schulterpresse", 3], ["T-Bar-Rudern", 3], ["Seitheben", 3], ["Trizeps über Kopf", 3], ["Bizepscurls", 3]],
      Push: [["Bankdrücken", 4]],                       // alte Einträge aus der Reise
      Pull: [["Weighted Pull-ups", 4], ["Rudern", 3]],
    },
    // Anteil je Muskel: 1 = Hauptmuskel der Übung
    exercises: {
      "Beinpresse": { quads: 1, glutes: .6, hams: .3 },
      "RDL": { hams: 1, glutes: .8, lower: .5, forearms: .3 },
      "Bulgarian Split Squats": { quads: .9, glutes: .9, hams: .3, core: .2 },
      "Beinbeuger": { hams: 1, calves: .2 },
      "Beinstrecker": { quads: 1 },
      "Wadenheben": { calves: 1 },
      "Bankdrücken": { chest: 1, triceps: .6, shoulders: .5 },
      "Weighted Pull-ups": { back: 1, biceps: .6, forearms: .4, core: .2 },
      "Latzug": { back: 1, biceps: .5, forearms: .3 },
      "Rudern": { back: .9, biceps: .5, shoulders: .3, forearms: .3, lower: .3 },
      "T-Bar-Rudern": { back: 1, biceps: .5, shoulders: .3, forearms: .3 },   // mit Brustauflage: unterer Rücken entlastet
      "Schulterpresse": { shoulders: 1, triceps: .6 },
      "Seitheben": { shoulders: 1 },
      "Trizeps über Kopf": { triceps: 1 },
      "Bizepscurls": { biceps: 1, forearms: .4 },
      "Rumpf": { core: 1, lower: .4 },
    },
    // Anteil je Muskel und Minute. Klettern ist niedrig angesetzt, weil die Aufzeichnung viele Pausen enthält.
    sports: {
      run: { calves: 1, quads: .8, hams: .7, glutes: .7, core: .3 },
      bike: { quads: 1, glutes: .8, hams: .5, calves: .5, lower: .3, core: .2 },
      swim: { back: 1, shoulders: .9, triceps: .6, core: .5, chest: .4, biceps: .3, forearms: .3, quads: .2, glutes: .2 },
      winter: { quads: .8, glutes: .8, calves: .6, hams: .5, core: .3, shoulders: .3, triceps: .2, back: .2 },
      alpine: { quads: .6, glutes: .4, core: .2, calves: .2 },
      climb: { forearms: .5, back: .4, biceps: .35, shoulders: .25, core: .25 },
      hike: { calves: .4, quads: .4, glutes: .4, hams: .2 },
    },
    setPoints: 10,                          // ein Arbeitssatz zählt für den Hauptmuskel wie 10 lockere Minuten
    loadPerHour: { run: 130, bike: 70 },    // deine übliche Garmin-Belastung pro Stunde (Mitte deiner Einheiten seit August 2026)
    hardness: [.75, 1.4],                   // härter oder lockerer als üblich: höchstens so viel weniger oder mehr
    levels: { day: [5, 25, 60], week: [20, 100, 250] },   // Punkte ab „wenig“, „mittel“, „viel“
  },

  // Kalorienziel pro Tag (js/energy.js, Abschnitt Heute: „Essen heute: mindestens ca. … kcal“). Grobe Untergrenze:
  // Grundumsatz (Garmin, Median 7 Tage) + Alltag (Garmin aktiv minus Einheiten, Median 28 Tage) + Training heute
  // + Zuschlag, wenn das Gewicht sinkt. kcal einer Einheit ohne Garmin-Wert = Minuten × MET × 3,5 × kg / 200.
  energy: {
    met: { run: 10, bike: 8, strength: 5, winter: 8, other: 4, event: 9 },   // Ersatzwerte (event = Termin, z. B. Rennen)
    swim: [[165, 5.8], [131, 8.0], [87, 10.5]],   // Schwimmen immer geschätzt: [Sekunden pro 100 m, MET], dazwischen linear
    swimPace: 131,         // Tempo für Schwimmen ohne Strecke und ohne eigene Werte (2:11/100 m)
    bmrDays: 7,            // Grundumsatz: Median dieser Anzahl Tage vor heute
    everydayDays: 28,      // Alltag: Median dieser Anzahl Tage vor heute (ohne Schwimmtage)
    rateDays: 56,          // eigener kcal/min-Schnitt je Sportart für geplante Einheiten: letzte 8 Wochen
    rateMinMin: 10,        // … erst ab so vielen Minuten mit Messwert, sonst Ersatzwert (MET)
    typicalMin: 60,        // Reise-Gym ohne feste Dauer und ohne eigene Werte: so viele Minuten
    // Gewicht sinkt: mindestens minWeighings Wiegungen in days Tagen; Schnitt der letzten 7 Tage um mindestens
    // [kg] unter den 7 davor → [kcal] Zuschlag. Nie ein Abzug.
    trend: { days: 14, minWeighings: 6, steps: [[0.8, 300], [0.4, 200]] },
    round: 100,            // Ergebnis auf so viele kcal gerundet
  },

  // Verpflegung (js/fuel.js): Richtwerte für lange Rad- und Laufeinheiten und Termine, kein persönlicher Ernährungsplan.
  // carbs: [ab so vielen Minuten, g pro Stunde von, bis]. Über mixFrom g pro Stunde nimmt der Darm nur mit Glukose + Fruktose
  // auf. Quellen: Jeukendrup 2014 (Kohlenhydrate nach Dauer), ACSM 2007 (Trinken 0,4–0,8 l pro Stunde), Burke 2011
  // (Carb-Loading 10–12 g pro kg und Tag in den letzten 36–48 h vor Rennen über 90 min). Links stehen in README „Verpflegung“.
  fuel: {
    fromMin: 75,
    carbs: [[75, 30, 60], [150, 60, 90]],
    mixFrom: 60,
    drinkMl: [400, 800],
    loading: { days: 2, gPerKg: [10, 12], fromH: 1.5 },
  },

  // Rennplan (Tab Plan, js/raceplan.js): Zwischenzeiten ab dem Start aus Prognose oder Zielzeiten, je Abschnitt
  // gleichmäßig gerechnet. start = deine Startzeit („06:30“), sobald sie feststeht: dann stehen auch Uhrzeiten da.
  // marks = Punkte auf Rad und Lauf in km. powerMeter: false = das Rad misst draußen keine Watt, dann steht der Puls vorn.
  // rules = eine Regel je Abschnitt (Platzhalter wie in season.week). packing = Packliste, Häkchen bleiben auf dem Gerät.
  racePlan: {
    start: null,
    powerMeter: false,
    marks: { bike: [45, 90, 135], run: [10, 21.1, 30] },
    rules: {
      swim: "Die ersten 200 m bewusst ruhig, dann gleichmäßig. Hinter ähnlich Schnellen zu schwimmen spart Kraft.",
      t1: "Erst den Helm aufsetzen und schließen, dann das Rad nehmen.",
      bike: "Gleichmäßig in Zone 2 bleiben: Puls {hr2}, das entspricht etwa {im} W. In der ersten Stunde eher am unteren Rand, an Anstiegen kaum mehr drücken, bergab rollen lassen. Alle 15–20 min essen, alle 10 min trinken.",
      t2: "Die letzten 10 min locker treten. Schuhe, Kappe, Gels, dann ruhig loslaufen.",
      run: "Die ersten 5 km bewusst bremsen, sie fühlen sich zu leicht an. An den Verpflegungsstellen darfst du gehen, trinken und weiterlaufen. Ab Kilometer 30 zählt nur noch, gleichmäßig weiterzukommen.",
    },
    packing: [
      ["Schwimmen", ["Neoprenanzug", "Triathlon-Anzug", "Schwimmbrille", "Ersatzbrille", "Creme gegen Scheuern"]],
      ["Rad", ["Rad, geprüft und geputzt", "Helm", "Radschuhe", "Sonnenbrille", "Startnummernband", "Trinkflaschen, gefüllt", "Riegel und Gels fürs Rad", "Ersatzschlauch, Reifenheber, Pumpe", "Radcomputer, geladen"]],
      ["Laufen", ["Laufschuhe", "Socken", "Kappe", "Gels fürs Laufen"]],
      ["Allgemein", ["Ausweis und Anmeldung", "Startnummer und Zeitmess-Chip", "Uhr, geladen", "Pulsgurt", "Sonnencreme", "Frühstück wie im Training", "Warme Sachen für danach"]],
    ],
  },

  // Eigene Herzfrequenz-Zonen (ersetzen die Strava-Standardzonen auf der ganzen Seite).
  // [min, max] in bpm, max null = offen. Z1 < 130 · Z2 130–152 · Z3 153–175 · Z4 176–200 · Z5 ≥ 201
  zones: {
    hr: [[0, 129], [130, 152], [153, 175], [176, 200], [201, null]],
    maxHr: 209,
  },

  // Zone-2-Entwicklung (js/z2.js, scripts/process_streams.js)
  z2: {
    warmupSec: 600,            // erste 10 min verwerfen
    smoothSec: 60,             // gleitendes Mittel für HF, Tempo, Watt
    maxGapSec: 10,             // längere Lücken zählen nur bis 10 s
    run: {
      hrBand: [140, 148],      // Pace @ HF
      gradeRange: [-2, 2],     // % Steigung
      minBandSec: 480,         // mind. 8 min im Band
      maxElevPerKm: 10,        // hügeliger → nicht gewertet
      maxHighShare: 0.10,      // > 10 % der Zeit ≥ Z4 → Intervall-Lauf
      minSpeed: 1.5,           // m/s, Gehen/Stehen ignorieren
      // Hügelige Läufe (10–25 Hm/km) mit steigungsbereinigter Pace (GAP, Minetti-Modell) werten
      gap: { enabled: true, maxElevPerKm: 25, gradeRange: [-6, 6] },
    },
    ride: {
      hrBand: [135, 145],      // Watt @ HF (nur echte Watt)
      gradeRange: [-2, 2],
      minBandSec: 480,
      maxHighShare: 0.10,
    },
    decoupling: {
      runMinSec: 3600, rideMinSec: 5400,  // ab 60 bzw. 90 min
      minZ12Share: 0.80,                  // ≥ 80 % in Z1–Z2 nach dem Aufwärmen
      maxVi: 1.10,                        // Rad: Variabilitätsindex
      thresholds: [5, 10],                // < 5 % grün, 5–10 % gelb, > 10 % rot
    },
    // Pulsmesser: Brustgurt-Erkennung über Garmin (data/hr-sources.json) oder #gurt / #uhr
    // im Strava-Titel bzw. in der Beschreibung. mode "mark" = Uhr-Werte markieren,
    // "strapOnly" = für Pace/Watt @ HF und Entkopplung nur Brustgurt-Einheiten werten.
    hrSource: { mode: "mark" },
    zonesIncludeWarmup: true,  // Zonenverteilung inkl. Aufwärmen (echte Trainingszeit)
    windowDays: 28,            // Kacheln: letzte 4 Wochen vs. 4 Wochen davor
    minPoints: 3,              // darunter „noch zu wenig Daten“
    longRunWindowDays: 56,     // Ø Entkopplung der langen Läufe: letzte 8 Wochen
  },

  // Zielzeiten (frei anpassbar, h:mm:ss)
  goals: {
    swim: "1:25:00", t1: "0:06:00", bike: "5:15:00", t2: "0:04:00", run: "4:50:00",
  },

  // Rennprognose „Wenn heute Renntag wäre“ (js/prediction.js).
  // Spannen: [optimistisch, konservativ].
  // Testergebnisse mit Datum (Testtage: season.tests): Es gilt das neueste Ergebnis bis heute. Die ganze Seite
  // (Watt im Plan, FTP-Kachel, Prognose) und scripts/save_prediction.js rechnen damit. Ohne FTP-Test gilt die FTP
  // aus Strava, ohne CSS-Test „zügig, gleichmäßig“ und in der Prognose die Trainings-Pace.
  // Ist ein Wert älter als testMaxWeeks Wochen (oder vor einer Reise gemessen), steht ein Hinweis dabei.
  prediction: {
    testMaxWeeks: 8,
    // Erklärung unter dem Prognose-Verlauf, sichtbar bis zu diesem Tag (ältere Punkte werden nie nachträglich geändert)
    historyNote: { until: "2027-03-31", text: "Ab dem 13.12. sah die Prognose für kurze Zeit zu gut aus: Das Schwimmen hing an einer einzigen Einheit. Jetzt zählen mindestens fünf." },
    swim: {
      distanceKm: 3.8,
      // CSS-Tests (Claude trägt sie ein, wenn du die Zeiten nennst), z. B. { date: "2027-01-29", t400: "7:05", t200: "3:20" }
      cssTests: [],
      cssOffset: 8, cssOffsetRange: [5, 12],    // s/100 m auf die CSS
      wetsuitBonus: -4,                         // s/100 m mit Neo
      openWaterFactor: 1.03,                    // Freiwasser & Navigation: +3 % Strecke
      fallbackWeeks: 6, fallbackMinMeters: 1000, // ohne CSS-Test: Median der Einheiten ab 1.000 m aus so vielen Wochen
      fallbackMinSwims: 5,                       // sind es weniger, zählen die neuesten 5 (sonst hinge alles an einer Einheit)
    },
    bike: {
      distanceKm: 180, elevationM: 1600, climbGrade: 0.025,
      intensity: 0.70, intensityRange: [0.73, 0.68],  // IF = Anteil der FTP
      cda: 0.30, cdaRange: [0.28, 0.33],
      crr: 0.0045, rho: 1.18, eta: 0.97, bikeMassKg: 11,
      climbPowerFactor: 1.08, descentPowerFactor: 0.85, maxDescentKmh: 60,
      overheadFactor: 1.02,                     // Kurven & Verpflegung: +2 % Zeit
      compare: { minKm: 150, days: 365 },       // Gegenprobe: beste echte Fahrt ab so vielen km aus so vielen Tagen
      // FTP-Tests (Claude trägt sie ein, wenn du den Wert nennst), z. B. { date: "2027-01-27", ftp: 268, note: "Ramp-Test Zwift" }
      ftpTests: [
        { date: "2026-10-24", ftp: 286, note: "Ramp-Test Zwift" },
      ],
      note: "FTP stammt aus einem Ramp-Test auf Zwift; die Watt auf dem Orbea (ohne Powermeter) sind geschätzt.",
    },
    run: {
      distanceKm: 42.195,
      reference: "10k", optimisticReference: "5k",  // "5k" oder "10k"
      riegelExponent: 1.06,
      ironmanFactor: 1.18, ironmanFactorRange: [1.12, 1.25],
      longRunWeeks: 8,
      longRunPenalties: [[25, 0.04], [30, 0.02]],   // längster Lauf < 25 km: +4 %, < 30 km: +2 %
      ignoreNote: "HM-Bestzeit ignoriert – passt nicht zu 5 und 10 km (vermutlich Trail).",
    },
    transitions: { t1Min: 6, t2Min: 4 },
    subTarget: "12:00:00",
    // Nur falls Daten fehlen:
    fallback: { ftp: 286, weightKg: 74, swimPace100: 140, run5k: 1288, run10k: 2945 },
  },

};
