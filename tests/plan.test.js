/* Tests für js/plan.js (Tagesvorschlag aus der Wochenvorlage) – ausführen mit: node tests/plan.test.js */
"use strict";
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const PL = require("../js/plan.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };
const w = {};
new Function("window", fs.readFileSync(path.join(__dirname, "..", "js", "strava-data.js"), "utf8"))(w);
const T = require("./stand.js").stand();
const SEASON = PL.withGoals(T.season, T.goals);   // Ironman-Dauer = Summe der Zielzeiten
const ZONES = Object.assign({}, w.STRAVA.zones, T.zones);
const near = (a, b, tol = 0.3, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} statt ${b} (±${tol})`);
const day = (s) => PL.dayPlan(SEASON, s);
const days = (from, to) => {   // alle Tage von from bis to (einschließlich), als YYYY-MM-DD
  const out = [];
  for (let t = Date.UTC(...from.split("-").map((x, i) => (i === 1 ? x - 1 : +x))); ; t += 864e5) {
    const s = new Date(t).toISOString().slice(0, 10);
    out.push(s);
    if (s === to) return out;
  }
};

test("Vorlage aus data.js: 19 h (Lauf 4,75 · Rad 7 · Schwimmen 3,75 · Kraft 3,5)", () => {
  const h = PL.templateHours(SEASON.week);
  near(h.run, 4.75, 0.001, "Lauf"); near(h.bike, 7, 0.001, "Rad"); near(h.swim, 3.75, 0.001, "Schwimmen");
  near(h.strength, 3.5, 0.001, "Kraft"); near(h.total, 19, 0.01, "gesamt");   // 3 × 70 min Kraft (Mo, Do, Fr)
  assert.equal(SEASON.week.length, 7);
  assert.deepEqual(SEASON.week.map((d) => d.sessions.length), [2, 2, 2, 2, 2, 2, 2]);
});

test("Wochenziel = Summe der geplanten Einheiten: 01.02. 13 h · 08.03. 17,5 h · 12.04. 25 h (25.01. mit Testtagen 12,6 h)", () => {
  for (const [mon, h] of [["2027-02-01", 13], ["2027-03-08", 17.5], ["2027-04-12", 25]]) {
    assert.equal(PL.weekGoal(SEASON, mon), h, `Ziel ${mon}`);
    near(PL.weekTargets(SEASON, mon).total, h, 0.3, `Summe ${mon}`);
  }
  // Paket 8: FTP-Test (+20 min) und CSS-Test (+15 min) zählen ins Soll wie jede Einheit
  assert.equal(PL.weekGoal(SEASON, "2027-01-25"), 12);
  near(PL.weekTargets(SEASON, "2027-01-25").total, 12 + 35 / 60, 1e-9, "Woche ab 25.01.");
  const t = PL.weekTargets(SEASON, "2027-01-25");
  near(t.strength, 3.5, 0.001, "Kraft bleibt");
  near(t.swim + t.bike + t.run + t.strength + t.event, t.total, 1e-9, "Summe der Disziplinen");
});

test("Wochenvorlage Gym: Do Leg Day wie Mo (70 min, hart), Fr Oberkörper, Titelbeispiele für Garmin", () => {
  const gym = (i) => SEASON.week[i].sessions.find((x) => x.sport === "strength");
  const mo = gym(0), dO = gym(3), fr = gym(4);
  assert.deepEqual([mo.title, dO.title, fr.title], ["Leg Day", "Leg Day", "Oberkörper"]);
  assert.deepEqual([mo.min, dO.min], [70, 70]);
  assert.ok(!/leichter|Versagen/i.test(`${dO.title} ${dO.detail}`), dO.detail);
  for (const x of [mo, dO]) assert.ok(x.detail.includes("„Legs 4x10x200 + Beinstrecker 3x12x60“"), x.detail);
  assert.ok(fr.detail.includes("„Oberkörper 4x6x80“") && /Bankdrücken/.test(fr.detail) && /Core/.test(fr.detail), fr.detail);
  assert.equal(day("2027-01-21").sessions.find((x) => x.sport === "strength").title, "Leg Day");   // Do im Wiedereinstieg
});

test("Erholungswoche 29.03. ≈ 70 % der Vorwoche, 01.03. = 70 % des Trainingslagers", () => {
  near(PL.weekGoal(SEASON, "2027-03-29"), 0.7 * PL.weekGoal(SEASON, "2027-03-22"), 1e-9);
  near(PL.weekTargets(SEASON, "2027-03-29").total, 0.7 * PL.weekTargets(SEASON, "2027-03-22").total, 0.3);
  near(PL.weekGoal(SEASON, "2027-03-01"), 0.7 * 16.5, 1e-9);
});

test("Rampe je Phase: up steigt, down fällt, flat in der Mitte (ohne Erholungswochen)", () => {
  const g = (s) => PL.weekGoal(SEASON, s);
  assert.equal(g("2027-01-10"), null);                                    // Sonntag: noch frei nach Gefühl
  assert.deepEqual([g("2027-01-11"), g("2027-01-18")], [9, 11]);          // Einstiegswoche, Wiedereinstieg (flat)
  assert.deepEqual(["2027-01-25", "2027-02-01", "2027-02-08", "2027-02-15"].map(g), [12, 13, 14, 15]);   // Grundlage up
  assert.equal(g("2027-02-22"), 16.5);                                     // Trainingslager flat
  assert.deepEqual(["2027-03-08", "2027-03-15", "2027-03-22", "2027-04-05", "2027-04-12"].map(g), [17.5, 19.375, 21.25, 23.125, 25]);
  assert.deepEqual([g("2027-04-19"), g("2027-05-10"), g("2027-06-07")], [10, 8, 15]);   // flat
  assert.deepEqual([g("2027-06-14"), g("2027-06-21")], [9, 6]);            // Taper down
  assert.equal(g("2026-12-05"), null);                                     // Reise: frei
});

// Ankunftstage (rules.arrivalDays) nutzt die Saison gerade nicht, die Regel bleibt für spätere Reisen
const ARRIVE = { ...SEASON, phases: SEASON.phases.map((p) => (p.key === "startweek" ? { ...p, rules: { noHard: true, arrivalDays: 3 } } : p)) };
test("Ankunftstage nur „Locker ankommen“; 11.–24.01. keine harte Einheit", () => {
  for (const s of ["2027-01-11", "2027-01-12", "2027-01-13"]) {
    const p = PL.dayPlan(ARRIVE, s);
    assert.equal(p.kind, "arrival", s);
    assert.deepEqual(p.sessions.map((x) => x.title), ["Locker ankommen"], s);
  }
  assert.equal(PL.dayPlan(ARRIVE, "2027-01-14").kind, "plan");
  for (const s of days("2027-01-11", "2027-01-24")) day(s).sessions.forEach((x) => assert.notEqual(x.type, "hard", `${s} ${x.title}`));
  // Mittwoch im Wiedereinstieg: Intervalle werden locker
  assert.deepEqual(day("2027-01-20").sessions.map((x) => [x.title, x.type]), [["Lauf locker", "easy"], ["Rad Zone 2", "easy"]]);
  assert.equal(day("2027-03-10").sessions[0].type, "hard");                 // im Aufbau wieder intensiv
});

test("Im Mai kein Rad, im Trainingslager kein Gym", () => {
  for (const s of days("2027-05-01", "2027-05-31")) day(s).sessions.forEach((x) => assert.notEqual(x.sport, "bike", s));
  for (const s of days("2027-02-20", "2027-02-28")) day(s).sessions.forEach((x) => assert.notEqual(x.sport, "strength", s));
  assert.ok(day("2027-05-10").sessions.some((x) => x.sport === "strength"), "im Mai bleibt Gym");
  assert.ok(day("2027-02-21").sessions.some((x) => x.sport === "bike"), "im Trainingslager bleibt Rad");
});

test("Keine Einheit über ihr max und unter 20 min; Fehlendes verteilt sich", () => {
  for (const s of days("2027-01-11", "2027-06-25")) {
    for (const x of day(s).sessions) {
      if (x.max != null) assert.ok(x.min <= x.max, `${s} ${x.title}: ${x.min} > ${x.max}`);
      if (x.min != null) assert.ok(x.min >= 20, `${s} ${x.title}: ${x.min} < 20`);
    }
  }
  // Rechenkern: A ist bei 75 gedeckelt, der Rest geht anteilig an B und C
  assert.deepEqual(PL.allocate([{ min: 60, max: 75 }, { min: 60, max: 300 }, { min: 30 }], 300), [75, 150, 75]);
  assert.deepEqual(PL.allocate([{ min: 60, max: 75 }, { min: 60, max: 90 }], 400), [75, 90]);       // mehr geht nicht
  assert.deepEqual(PL.allocate([{ min: 60 }, { min: 30 }], 30), [20, 20]);                           // Untergrenze 20 min
  // Ende Aufbau: alles nah am max, aber keines darüber
  const sun = day("2027-04-18").sessions;
  assert.deepEqual(sun.map((x) => x.title), ["Lange Ausfahrt", "Koppellauf"]);
  assert.ok(sun[0].min <= 330 && sun[0].min >= 300, `Lange Ausfahrt ${sun[0].min}`);
});

test("Termine: 23.04. kurz locker, 24.04. Konstanzer Triathlon, 25./26.04. Erholung", () => {
  const pre = day("2027-04-23");
  assert.equal(pre.kind, "pre");
  assert.equal(pre.sessions.length, 1);
  assert.equal(pre.sessions[0].min, 30);
  assert.equal(pre.sessions[0].type, "easy");
  assert.match(pre.sessions[0].detail, /3 kurzen Steigerungen/);
  const ev = day("2027-04-24");
  assert.equal(ev.kind, "event");
  assert.equal(ev.sessions.length, 1);
  assert.match(ev.sessions[0].title, /Konstanzer Triathlon/);
  for (const s of ["2027-04-25", "2027-04-26"]) assert.equal(day(s).kind, "recovery", s);
  assert.equal(day("2027-04-27").kind, "plan");
  // Renntag und die Tage danach (nach dem Saisonende)
  assert.match(day("2027-06-27").sessions[0].title, /Ironman Frankfurt/);
  assert.equal(day("2027-06-26").kind, "pre");
  assert.equal(day("2027-06-28").kind, "recovery");
  assert.equal(day("2027-06-30").kind, "none");
  assert.equal(day("2027-02-20").kind, "plan");                            // Trainingslager ist kein Wettkampf-Termin
});

test("Woche ab 15.02.: Mo–Fr nach Grundlage, Sa–So nach Trainingslager", () => {
  const fri = day("2027-02-19"), sat = day("2027-02-20");
  assert.equal(fri.phase.key, "base"); assert.equal(fri.goal, 15);
  assert.equal(sat.phase.key, "camp"); assert.equal(sat.goal, 16.5);
  assert.ok(fri.sessions.some((x) => x.sport === "strength"));
  assert.ok(!sat.sessions.some((x) => x.sport === "strength"));
  // Samstag 20.02. wie Samstag 27.02. (beide Trainingslager, 16,5 h), ohne die Regel für den langen Lauf (eigener Test)
  const free = { ...SEASON, longRun: null }, mins = (d) => PL.dayPlan(free, d).sessions.map((x) => x.min);
  assert.deepEqual(mins("2027-02-20"), mins("2027-02-27"));
  // Freitag wie eine ganze Grundlage-Woche mit 15 h
  assert.deepEqual(fri.sessions.map((x) => x.min), PL.scaleWeek(SEASON.week, 15, {})[4].map((x) => x.min));
});

test("Bereitschaft je Einheit: Stufe 1 harte Einheit locker, Stufe 2 nur die erste, Stufe 3 Ruhetag", () => {
  const p = day("2027-03-10");   // Mittwoch im Aufbau: Lauf-Intervalle + Rad Zone 2
  assert.deepEqual(p.sessions.map((x) => [x.title, x.type, x.when]), [["Lauf-Intervalle", "hard", "morgens"], ["Rad Zone 2", "easy", "abends"]]);
  assert.deepEqual(PL.adjust(p, 0).map((x) => x.min), p.sessions.map((x) => x.min));
  const l1 = PL.adjust(p, 1);
  assert.equal(l1[0].title, "Lauf locker"); assert.equal(l1[0].type, "easy");
  assert.equal(l1[0].min, Math.max(20, Math.round(p.sessions[0].min * 0.8 / 5) * 5));
  assert.match(l1[0].changed, /Intensität raus/);
  assert.equal(l1[1].min, Math.max(20, Math.round(p.sessions[1].min * 0.85 / 5) * 5));
  const l2 = PL.adjust(p, 2);
  assert.equal(l2.length, 1); assert.equal(l2[0].type, "easy"); assert.match(l2[0].changed, /entschärft/);
  const l3 = PL.adjust(p, 3);
  assert.deepEqual(l3.map((x) => [x.title, x.type]), [["Ruhetag", "rest"]]);
  // Wettkampftag bleibt
  assert.match(PL.adjust(day("2027-04-24"), 3)[0].title, /Konstanzer Triathlon/);
});

test("Platzhalter: alle ersetzt, auch mehrfach", () => {
  for (const s of days("2027-03-08", "2027-03-14")) {
    for (const x of day(s).sessions) assert.ok(!/\{\w+\}/.test(PL.fill(x.detail, ZONES)), `${s} ${x.title}: ${PL.fill(x.detail, ZONES)}`);
  }
  assert.equal(PL.fill("{ss} / {ss}", { ftp: 286 }), "252–266 / 252–266");
  assert.equal(PL.fill("{hr2}", { hr: [[0, 129], [130, 152]] }), "130–152 bpm");
  assert.ok(!/\{|undefined|NaN/.test(PL.fill("{ss} {p2} {z2} {hr2}", {})), "ohne Zonen kein Platzhalter");
});

test("Frei nach Gefühl (28.12.–10.01.): kein Plan, kein Soll, nur der Lauf-Anker; Plan ab Montag 11.01.", () => {
  const run = (date, sport = "Run") => ({ start: `${date}T09:00`, sport, sec: 1500 });
  assert.equal(day("2026-12-31").kind, "free"); assert.equal(day("2026-12-31").phase.name, "Frei nach Gefühl");
  assert.equal(PL.weekTargets(SEASON, "2027-01-04"), null, "kein Soll");
  const none = PL.runAnchor(SEASON, "2026-12-31", [run("2026-12-27"), run("2026-12-30", "Ride")]);
  assert.deepEqual([none.done, none.enough, none.title, none.line], [0, false, "Lockerer Lauf · 20–30 min", "2–3 pro Woche, diese Woche noch keiner"]);
  const one = PL.runAnchor(SEASON, "2027-01-03", [run("2026-12-28"), run("2027-01-04")]);      // Montag zählt, Lauf aus der Zukunft nicht
  assert.deepEqual([one.done, one.enough, one.line], [1, false, "2–3 pro Woche, diese Woche schon 1"]);
  const two = PL.runAnchor(SEASON, "2027-01-08", [run("2027-01-04"), run("2027-01-06", "TrailRun")]);
  assert.deepEqual([two.done, two.enough, two.line], [2, true, "2–3 pro Woche, diese Woche schon 2, das reicht"]);
  for (const s of ["2026-12-27", "2027-01-11", "2027-05-10"]) assert.equal(PL.runAnchor(SEASON, s, []), null, s);
  assert.equal(day("2027-01-11").kind, "plan", "Plan ab Montag, ohne Ankunftstage");
});

test("Reise bis 27.12. ohne Plan (dort gilt der Reise-Vorschlag)", () => {
  const p = day("2026-12-05");
  assert.equal(p.kind, "free"); assert.deepEqual(p.sessions, []);
  assert.equal(day("2026-12-27").kind, "free");
});

test("Garmin-Belastung: Verhältnis 2,0 ändert die Stufe nicht, steht aber als Hinweis da", () => {
  assert.deepEqual(PL.loadCheck({ level: 0, ratio: 2.0, throttle: false }), { level: 0, note: null, hint: "Belastung hoch (Verhältnis 2,00) – im Plan eingeplant" });
  assert.deepEqual(PL.loadCheck({ level: 1, ratio: 1.2, throttle: false }), { level: 1, note: null, hint: null });
  // alte Regel (throttle an): Stufe steigt, Grund steht dabei
  assert.deepEqual(PL.loadCheck({ level: 0, ratio: 2.0, throttle: true }), { level: 1, note: "Belastung stark gestiegen (Verhältnis 2,00)", hint: null });
  assert.equal(PL.loadCheck({ level: 3, ratio: 2.0, throttle: true }).level, 3);
  assert.equal(T.readiness.loadRatioThrottle, false);
});

// ---------- Nachtrag: erledigt, ersetzt durch Wintersport, Folgetag locker ----------
// Einheiten wie in der Seite: Strava (Sportart) und Garmin (Typ), Startzeit in Ortszeit, Dauer in Sekunden
const st = (start, sport, min) => ({ start, sport, sec: Math.round(min * 60), src: "strava" });
const ga = (start, sport, min) => ({ start, sport, sec: Math.round(min * 60), src: "garmin" });
const today = (date, acts, level = 0) => PL.todayPlan({ season: SEASON, date, level, acts });
const brief = (r) => r.sessions.map((s) => [s.title, s.status || null]);

test("Sportarten: Strava und Garmin auf Gruppen abgebildet (Wintersport eigene Gruppe)", () => {
  const g = (s) => { const x = PL.sportGroup(s); return x ? `${x.group}:${x.label}` : null; };
  assert.equal(g("BackcountrySki"), "winter:Skitour");
  assert.equal(g("backcountry_skiing"), "winter:Skitour");
  assert.equal(g("backcountry_skiing_snowboarding_ws"), "winter:Skitour");
  assert.equal(g("NordicSki"), "winter:Langlauf");
  assert.equal(g("cross_country_skiing_ws"), "winter:Langlauf");
  assert.equal(g("skate_skiing_ws"), "winter:Langlauf");
  assert.equal(g("RollerSki"), "winter:Rollski");
  assert.equal(g("Snowshoe"), "winter:Schneeschuh");
  assert.equal(g("snow_shoe_ws"), "winter:Schneeschuh");
  assert.equal(g("AlpineSki"), "alpine:Skifahren");
  assert.equal(g("Snowboard"), "alpine:Snowboard");
  assert.equal(g("resort_skiing_snowboarding_ws"), "alpine:Skifahren");
  for (const s of ["Run", "TrailRun", "running", "treadmill_running"]) assert.equal(PL.sportGroup(s).group, "run", s);
  for (const s of ["Ride", "VirtualRide", "virtual_ride", "indoor_cycling", "road_biking"]) assert.equal(PL.sportGroup(s).group, "bike", s);
  for (const s of ["Swim", "lap_swimming", "open_water_swimming"]) assert.equal(PL.sportGroup(s).group, "swim", s);
  for (const s of ["WeightTraining", "strength_training"]) assert.equal(PL.sportGroup(s).group, "strength", s);
  for (const s of ["Hike", "hiking", "Yoga", "RockClimbing", "", null]) assert.equal(PL.sportGroup(s), null, String(s));
});

test("Samstag mit 4 h Skitour: Langer Lauf und Technik-Schwimmen „ersetzt“", () => {
  // 06.02.2027 (Grundlage); dieselbe Tour in Strava und Garmin zählt nur einmal
  const r = today("2027-02-06", [st("2027-02-06T09:00", "BackcountrySki", 240), ga("2027-02-06T09:00", "backcountry_skiing", 240)]);
  assert.deepEqual(brief(r), [["Langer Lauf", "replaced"], ["Technik-Schwimmen", "replaced"]]);
  for (const s of r.sessions) { assert.equal(s.by.label, "Skitour"); assert.equal(s.by.min, 240); }
  // nachgeholt wird nichts: der Sonntag hat dieselben Minuten wie ohne Skitour
  const sun = today("2027-02-07", [st("2027-02-06T09:00", "BackcountrySki", 240)]);
  assert.deepEqual(sun.sessions.map((s) => s.min), day("2027-02-07").sessions.map((s) => s.min));
});

test("Mittwoch mit 70 min Lauf am Morgen: Intervalle erledigt, Rad am Abend bleibt offen und rückt nach", () => {
  const plan = day("2027-03-10");
  const r = today("2027-03-10", [st("2027-03-10T07:10", "Run", 70), ga("2027-03-10T07:10", "running", 70)]);
  assert.deepEqual(brief(r), [["Rad Zone 2", null], ["Lauf-Intervalle", "done"]]);
  assert.equal(r.sessions[0].min, plan.sessions[1].min, "Rad unverändert");
  assert.equal(r.sessions[0].when, "abends");
  assert.deepEqual(r.sessions[1].by, { label: "Lauf", min: 70 });
  // mindestens halb so lang wie geplant (Intervalle 55 min → ab 27,5 min)
  assert.equal(plan.sessions[0].min, 55);
  assert.equal(today("2027-03-10", [st("2027-03-10T07:10", "Run", 27.5)]).sessions.find((s) => s.title === "Lauf-Intervalle").status, "done");
  assert.equal(today("2027-03-10", [st("2027-03-10T07:10", "Run", 27.4)]).sessions.find((s) => s.title === "Lauf-Intervalle").status || null, null);
  // andere Sportart zählt nicht; Garmin allein reicht; Wandern zählt nicht
  assert.deepEqual(brief(today("2027-03-10", [ga("2027-03-10T18:00", "virtual_ride", 40)])), [["Lauf-Intervalle", null], ["Rad Zone 2", "done"]]);
  assert.deepEqual(brief(today("2027-03-10", [st("2027-03-10T10:00", "Hike", 180)])), [["Lauf-Intervalle", null], ["Rad Zone 2", null]]);
  // Einheit von gestern zählt nicht für heute
  assert.deepEqual(brief(today("2027-03-10", [st("2027-03-09T19:00", "Run", 70)])), [["Lauf-Intervalle", null], ["Rad Zone 2", null]]);
  // Zwift-Fahrt vom Vorabend, bei Garmin mit späterer Startzeit (nach Mitternacht): zählt nicht für heute
  const zwift = [st("2027-03-09T19:30", "VirtualRide", 70), { ...ga("2027-03-10T01:30", "virtual_ride", 70), sec: 70 * 60 - 3 }];
  assert.deepEqual(brief(today("2027-03-10", zwift)), [["Lauf-Intervalle", null], ["Rad Zone 2", null]]);
  assert.equal(today("2027-03-09", zwift).sessions.find((s) => s.title === "Rad Zone 2").status, "done");
});

test("Strava und Garmin zusammenführen: gleiche Startzeit = dieselbe Einheit, Stravas Sportart gilt", () => {
  // Klettern: Garmin „Krafttraining“, Strava „RockClimbing“ zur selben Minute → kein erledigter Leg Day
  const climb = [st("2027-03-08T09:58", "RockClimbing", 310), ga("2027-03-08T09:58", "strength_training", 310)];
  assert.deepEqual(PL.mergeActs(climb).map((a) => a.sport), ["RockClimbing"]);
  assert.equal(today("2027-03-08", climb).sessions.find((s) => s.title === "Leg Day").status || null, null);
  // Krafttraining nur bei Garmin zählt
  assert.equal(today("2027-03-08", [ga("2027-03-08T17:00", "strength_training", 60)]).sessions.find((s) => s.title === "Leg Day").status, "done");
  // bis 20 min Versatz ist es dieselbe Einheit (Laufband 18:37 bei Garmin, 18:55 bei Strava)
  assert.equal(PL.mergeActs([st("2027-03-09T18:55", "Run", 26), ga("2027-03-09T18:37", "treadmill_running", 31)]).length, 1);
  // gleiche Dauer, aber 24 h auseinander: zwei Einheiten (kein Zwilling über die Tagesgrenze)
  const two = [st("2027-03-09T07:00", "Run", 30), ga("2027-03-10T07:00", "treadmill_running", 30)];
  assert.equal(PL.mergeActs(two).length, 2);
  assert.equal(today("2027-03-10", two).sessions.find((s) => s.title === "Lauf-Intervalle").status, "done");
  // jede Strava-Einheit hat höchstens einen Garmin-Zwilling, der nächstgelegene gewinnt
  const brick = [st("2027-03-07T08:00", "Ride", 240), st("2027-03-07T12:05", "Run", 30),
    ga("2027-03-07T12:05", "running", 30), ga("2027-03-07T08:00", "road_biking", 239)];
  assert.deepEqual(PL.mergeActs(brick).map((a) => a.src), ["strava", "strava"]);
  // { twins: true }: die weggefallene Garmin-Einheit hängt als twin an der Strava-Einheit (für die Garmin-Kalorien)
  const tw = PL.mergeActs(brick, { twins: true });
  assert.deepEqual(tw.map((a) => a.twin && a.twin.sport), ["road_biking", "running"]);
  assert.equal(PL.mergeActs(brick)[0].twin, undefined, "ohne Option kein twin");
  assert.equal(PL.mergeActs([ga("2027-03-07T08:00", "road_biking", 60)], { twins: true })[0].twin, undefined, "Garmin allein: kein twin");
});

test("Sonntag nach 4 h Skitour am Samstag: lange Ausfahrt locker, ohne Sweet Spot, gleiche Dauer", () => {
  const plan = day("2027-02-07");
  assert.equal(plan.sessions[0].type, "hard");
  const r = today("2027-02-07", [st("2027-02-06T09:00", "BackcountrySki", 240)]);
  const ride = r.sessions[0];
  assert.equal(ride.title, "Lange Ausfahrt locker");
  assert.equal(ride.type, "easy");
  assert.equal(ride.min, plan.sessions[0].min);
  assert.doesNotMatch(ride.detail, /\{ss\}|3 × 15/);
  assert.match(ride.changed, /Wintersport/);
  assert.equal(r.sessions[1].title, "Koppellauf");
  // Grenze 3 h: 2:59 h ändert nichts, 3 h Langlauf schon; Ski alpin zählt nicht als Ausdauer
  assert.equal(today("2027-02-07", [st("2027-02-06T09:00", "BackcountrySki", 179)]).sessions[0].type, "hard");
  assert.equal(today("2027-02-07", [ga("2027-02-06T09:00", "cross_country_skiing_ws", 180)]).sessions[0].type, "easy");
  assert.equal(today("2027-02-07", [st("2027-02-06T09:00", "AlpineSki", 300)]).sessions[0].type, "hard");
});

test("Wintersport-Grenzen: ab 90 min ersetzt, Ski alpin ab 3 h, nichts doppelt gezählt", () => {
  const D = "2027-02-06";
  assert.deepEqual(brief(today(D, [st(`${D}T09:00`, "NordicSki", 89)])), [["Langer Lauf", null], ["Technik-Schwimmen", null]]);
  assert.deepEqual(brief(today(D, [st(`${D}T09:00`, "NordicSki", 90)])), [["Langer Lauf", "replaced"], ["Technik-Schwimmen", "replaced"]]);
  assert.equal(today(D, [st(`${D}T09:00`, "NordicSki", 90)]).sessions[0].by.label, "Langlauf");
  // zwei Einheiten an einem Tag zählen zusammen
  assert.equal(today(D, [st(`${D}T09:00`, "NordicSki", 45), st(`${D}T15:00`, "Snowshoe", 45)]).sessions[0].status, "replaced");
  // dieselbe Einheit in Strava und Garmin (auch mit anderer Startzeit) zählt nur einmal
  assert.equal(today(D, [st(`${D}T09:00`, "NordicSki", 60), ga(`${D}T15:00`, "cross_country_skiing_ws", 60)]).sessions[0].status || null, null);
  // Ski alpin: ersetzt erst ab 3 h, Beschriftung „Skifahren“
  assert.equal(today(D, [st(`${D}T09:00`, "AlpineSki", 179)]).sessions[0].status || null, null);
  const alp = today(D, [st(`${D}T09:00`, "AlpineSki", 180)]);
  assert.deepEqual(brief(alp), [["Langer Lauf", "replaced"], ["Technik-Schwimmen", "replaced"]]);
  assert.equal(alp.sessions[0].by.label, "Skifahren");
  // schon Erledigtes bleibt erledigt, nur Offenes wird ersetzt
  const mix = today("2027-03-10", [st("2027-03-10T07:10", "Run", 60), st("2027-03-10T13:00", "BackcountrySki", 120)]);
  assert.deepEqual(brief(mix), [["Lauf-Intervalle", "done"], ["Rad Zone 2", "replaced"]]);
});

test("Bereitschaft gilt nur für offene Einheiten; Termine bleiben", () => {
  const acts = [st("2027-03-10T07:10", "Run", 70)];
  const l2 = today("2027-03-10", acts, 2);
  assert.deepEqual(brief(l2), [["Lockere Regenerationseinheit", null], ["Lauf-Intervalle", "done"]]);
  const l3 = today("2027-03-10", acts, 3);
  assert.deepEqual(brief(l3), [["Ruhetag", null], ["Lauf-Intervalle", "done"]]);
  // alles erledigt: kein zusätzlicher Ruhetag
  const all = today("2027-03-10", [...acts, st("2027-03-10T18:00", "VirtualRide", 70)], 3);
  assert.deepEqual(brief(all), [["Lauf-Intervalle", "done"], ["Rad Zone 2", "done"]]);
  // ohne Einheiten genau wie bisher
  assert.deepEqual(today("2027-03-10", [], 1).sessions, PL.adjust(day("2027-03-10"), 1));
  // Wettkampftag: Termin bleibt
  assert.deepEqual(brief(today("2027-04-24", [st("2027-04-24T10:00", "Run", 30)])), [["Konstanzer Triathlon, Sprint", null]]);
});

// ---------- Paket 4: Soll/Ist, Termin-Dauer, Termine, Korrekturen ----------
const IRONMAN_H = (85 + 6 + 315 + 4 + 290) / 60;   // 1:25 + 0:06 + 5:15 + 0:04 + 4:50 = 11:40 h

test("Termine mit Dauer: Triathlon 1,25 h, Ironman = Summe der Zielzeiten, Marathon 4 h", () => {
  const ev = (name) => SEASON.events.find((e) => e.name.startsWith(name));
  assert.equal(ev("Konstanzer").durationH, 1.25);
  near(ev("Ironman").durationH, IRONMAN_H, 1e-9, "Ironman");
  assert.equal(ev("Marathon").durationH, 4);
  assert.equal(T.season.events.find((e) => e.type === "main").durationH, "goals");   // in data.js: aus den Zielzeiten
  assert.equal(day("2027-04-24").sessions[0].min, 75);
  assert.equal(day("2027-06-27").sessions[0].min, 700);
  // Woche ab 19.04. enthält 1,25 h für den Triathlon, Woche ab 21.06. die Ironman-Dauer
  const w19 = PL.weekTargets(SEASON, "2027-04-19"), w21 = PL.weekTargets(SEASON, "2027-06-21");
  near(w19.event, 1.25, 1e-9, "Triathlon"); near(w21.event, IRONMAN_H, 1e-9, "Ironman");
  near(w19.swim + w19.bike + w19.run + w19.strength + w19.event, w19.total, 1e-9, "Summe 19.04.");
  near(w21.total - w21.event, PL.weekTargets(T.season, "2027-06-21").total, 1e-9, "Rest der Woche unverändert");
});

test("16.05. (Reise Mai, kein Rad): Koppellauf wird „Lauf locker“ mit passendem Text", () => {
  const p = day("2027-05-16");
  assert.deepEqual(p.sessions.map((x) => [x.sport, x.title]), [["run", "Lauf locker"]]);
  assert.doesNotMatch(p.sessions[0].detail, /Rad|Koppel/);
  assert.match(p.sessions[0].detail, /\{z2\}|\{hr2\}/);
  // mit Rad bleibt es der Koppellauf
  assert.equal(day("2027-03-14").sessions[1].title, "Koppellauf");
});

test("Soll erst ab der Einstiegswoche (11.01.2027), davor null", () => {
  for (const m of ["2026-09-07", "2026-12-28", "2027-01-04"]) assert.equal(PL.weekTargets(SEASON, m), null, m);
  assert.equal(day("2026-09-08").kind, "free"); assert.deepEqual(day("2026-09-08").sessions, []);
  const w11 = PL.weekTargets(SEASON, "2027-01-11");
  near(w11.total, 9, 1e-9, "Einstiegswoche"); assert.deepEqual(day("2027-01-15").sessions.map((x) => x.title), ["Ruhetag"]);
  // Mo–Fr 565 min (Do Leg Day 70 min) + Sa/So Trainingslager 475 min = 1040 min (vorher 1035, Do 60 min)
  near(PL.weekTargets(SEASON, "2027-02-15").total, 1040 / 60, 1e-9, "Woche ab 15.02. (17,3 h)");
});

test("Soll bis heute: nur die Tage bis einschließlich heute", () => {
  const full = PL.weekTargets(SEASON, "2027-03-08"), upTo = PL.weekTargets(SEASON, "2027-03-08", { until: "2027-03-10" });
  const mins = (d) => day(d).sessions.reduce((s, x) => s + (x.min || 0), 0) / 60;
  near(upTo.total, mins("2027-03-08") + mins("2027-03-09") + mins("2027-03-10"), 1e-9, "Mo–Mi");
  assert.ok(upTo.total < full.total);
  near(PL.weekTargets(SEASON, "2027-03-08", { until: "2027-03-14" }).total, full.total, 1e-9, "bis Sonntag = ganze Woche");
  assert.equal(PL.weekTargets(SEASON, "2027-03-08", { until: "2027-03-07" }).total, 0);
});

test("Ist je Woche: Strava und Garmin ohne Doppelte, je Gruppe und gesamt", () => {
  const acts = [
    st("2027-03-08T07:00", "Run", 60), ga("2027-03-08T07:00", "running", 60),            // derselbe Lauf
    st("2027-03-08T17:00", "WeightTraining", 70), ga("2027-03-08T17:00", "strength_training", 70),
    st("2027-03-09T12:00", "Swim", 45),
    ga("2027-03-09T19:00", "virtual_ride", 90),                                           // nur Garmin
    st("2027-03-13T09:00", "BackcountrySki", 240),                                        // Wintersport
    st("2027-03-14T10:00", "AlpineSki", 180),                                             // Ski alpin: keine Ausdauer
    st("2027-03-14T16:00", "Hike", 30), ga("2027-03-10T10:00", "rock_climbing", 120),     // Sonstiges
    st("2027-03-15T07:00", "Run", 50), st("2027-03-07T07:00", "Run", 50),                 // andere Wochen
  ];
  const a = PL.weekActual(acts, "2027-03-08");
  near(a.run, 1, 1e-9, "Lauf"); near(a.strength, 70 / 60, 1e-9, "Kraft"); near(a.swim, 0.75, 1e-9, "Schwimmen");
  near(a.bike, 1.5, 1e-9, "Rad"); near(a.winter, 4, 1e-9, "Wintersport");
  near(a.other, (180 + 30 + 120) / 60, 1e-9, "Sonstiges inkl. Ski alpin");
  near(a.alpine, 3, 1e-9, "davon Ski alpin (keine Ausdauer, nicht im Soll)");
  near(a.endurance, 1 + 0.75 + 1.5 + 4, 1e-9, "Ausdauer = Schwimmen + Rad + Lauf + Wintersport");
  near(a.planned, a.endurance + a.strength, 1e-9, "im Plan: Ausdauer + Kraft");
  near(a.total, a.planned + a.other, 1e-9, "gesamt");
  // Wintersport zählt nie zu Schwimmen, Rad oder Lauf; Wochentag egal, Woche ab beliebigem Tag
  near(PL.weekActual(acts, "2027-03-10").total, a.total, 1e-9, "Montag wird gesucht");
  assert.equal(PL.weekActual([], "2027-03-08").total, 0);
});

test("Nächster Termin: Datum, Tage, heute; ohne Datum übersprungen", () => {
  const nx = (d) => { const r = PL.nextEvent(SEASON, d); return r ? [r.event.name, r.days, r.today] : null; };
  assert.deepEqual(nx("2026-12-05"), ["Trainingslager", 77, false]);
  assert.deepEqual(nx("2027-02-20"), ["Trainingslager", 0, true]);
  assert.deepEqual(nx("2027-02-27"), ["Trainingslager", 0, true]);      // letzter Tag des Lagers
  assert.deepEqual(nx("2027-02-28"), ["Konstanzer Triathlon, Sprint", 55, false]);   // Marathon ohne Datum übersprungen
  assert.deepEqual(nx("2027-04-24"), ["Konstanzer Triathlon, Sprint", 0, true]);
  assert.deepEqual(nx("2027-04-25"), ["Ironman Frankfurt", 63, false]);
  assert.deepEqual(nx("2027-06-27"), ["Ironman Frankfurt", 0, true]);
  assert.equal(nx("2027-06-28"), null);
  // Liste aller Termine für den Plan-Tab: nach Datum, ein Termin ohne Datum bleibt hinter seinem Vorgänger aus data.js
  assert.deepEqual(PL.eventList(SEASON, "2027-03-01").map((e) => [e.name, e.days, e.state]), [
    ["Trainingslager", -9, "past"], ["Marathon in Zone 2, privat", null, "open"],
    ["Konstanzer Triathlon, Sprint", 54, "future"], ["Ironman Frankfurt", 118, "future"]]);
  const mixed = { events: [{ date: "2027-05-01", name: "B" }, { date: null, name: "offen nach B" }, { date: "2027-04-01", name: "A" }] };
  assert.deepEqual(PL.eventList(mixed, "2027-01-01").map((e) => e.name), ["A", "B", "offen nach B"]);
  assert.deepEqual(PL.eventList({ events: [{ date: null, name: "nur offen" }] }, "2027-01-01").map((e) => e.state), ["open"]);
});

// ---------- Paket 5: Gesamt = Summe der Zeilen, Wettkampf-Zeile, Stunden ----------
const mondays = (from, to) => days(from, to).filter((_, i) => i % 7 === 0);

test("Gesamt-Soll = Summe der Zeilen (Schwimmen, Rad, Laufen, Kraft, Wettkampf) in jeder Woche 11.01.–21.06.", () => {
  const ms = mondays("2027-01-11", "2027-06-21");
  assert.equal(ms.length, 24);
  for (const m of ms) {
    const t = PL.weekTargets(SEASON, m);
    assert.ok(t, `Soll ${m}`);
    near(t.swim + t.bike + t.run + t.strength + t.event, t.total, 1e-9, `Woche ${m}`);
    // auch das Soll bis heute (Mittwoch) geht auf
    const u = PL.weekTargets(SEASON, m, { until: days(m, "2027-06-30")[2] });
    near(u.swim + u.bike + u.run + u.strength + u.event, u.total, 1e-9, `bis Mittwoch ${m}`);
  }
});

test("„Locker ankommen“ zählt nicht ins Soll, die Einheit steht trotzdem im Tagesplan", () => {
  const t = PL.weekTargets(ARRIVE, "2027-01-11");
  const planMin = ["2027-01-14", "2027-01-15", "2027-01-16", "2027-01-17"].reduce((a, d) => a + PL.dayPlan(ARRIVE, d).sessions.reduce((b, x) => b + (x.min || 0), 0), 0);
  near(t.total, planMin / 60, 1e-9, "nur Do–So nach Plan");
  near(t.total, (100 + 85 + 115) / 60, 1e-9, "Do 100 + Sa 85 + So 115 min");
  assert.equal(t.other, undefined, "keine Zeile „Sonstiges“ im Soll");
  assert.deepEqual(PL.dayPlan(ARRIVE, "2027-01-12").sessions.map((x) => [x.title, x.min]), [["Locker ankommen", 30]]);
  // Vorabend-Lauf („Kurz locker“) gehört zum Lauf-Soll
  near(PL.weekTargets(SEASON, "2027-04-19", { until: "2027-04-23" }).run, PL.weekTargets(SEASON, "2027-04-19", { until: "2027-04-22" }).run + 0.5, 1e-9, "Kurz locker");
});

test("Ist am Termin-Tag zählt als Wettkampf, nicht als Lauf oder Rad", () => {
  const acts = [
    st("2027-04-24T09:00", "Swim", 15), ga("2027-04-24T09:00", "open_water_swimming", 15),
    st("2027-04-24T09:20", "Ride", 38), st("2027-04-24T10:00", "Run", 22),
    ga("2027-04-24T08:59", "multi_sport", 80),                              // Garmin-Mehrkampf ohne Strava-Zwilling
    st("2027-04-23T17:00", "Run", 30),                                     // Vorabend: Lauf
    st("2027-04-24T16:00", "AlpineSki", 120),                              // Ski alpin bleibt Sonstiges
  ];
  const a = PL.weekActual(acts, "2027-04-19", SEASON);
  near(a.event, (15 + 38 + 22 + 80) / 60, 1e-9, "Wettkampf");
  near(a.run, 0.5, 1e-9, "Lauf nur der Vorabend"); assert.equal(a.swim, 0); assert.equal(a.bike, 0);
  near(a.other, 2, 1e-9, "Ski alpin"); near(a.alpine, 2, 1e-9);
  near(a.planned, a.swim + a.bike + a.run + a.strength + a.winter + a.event, 1e-9, "Gesamt-Ist enthält den Wettkampf");
  // ohne Saison wie bisher (kein Termin bekannt)
  const b = PL.weekActual(acts, "2027-04-19");
  assert.equal(b.event, 0); near(b.run, (22 + 30) / 60, 1e-9);
  // Trainingslager ist kein Wettkampf-Termin
  assert.equal(PL.weekActual([st("2027-02-22T09:00", "Run", 60)], "2027-02-22", SEASON).event, 0);
  // Ironman-Tag
  near(PL.weekActual([st("2027-06-27T07:00", "Swim", 85)], "2027-06-21", SEASON).event, 85 / 60, 1e-9, "Ironman");
});

test("Stunden in Worten: Einzahl nur bei genau 1", () => {
  assert.equal(PL.hoursWords(1), "1 Stunde");
  assert.equal(PL.hoursWords(0.96), "1 Stunde");          // gerundet 1,0
  assert.equal(PL.hoursWords(1.5), "1,5 Stunden");
  assert.equal(PL.hoursWords(1.25), "1,3 Stunden");
  assert.equal(PL.hoursWords(2), "2 Stunden");
  assert.equal(PL.hoursWords(0), "0 Stunden");
  assert.equal(PL.hoursWords(0.04), "0 Stunden");
  assert.equal(PL.hoursWords(11.6667), "11,7 Stunden");
});

// ---------- Paket 8: Leistungstests im Plan, Watt und Tempo aus FTP und CSS, Häufigkeiten für Texte ----------
const rows = (d) => day(d).sessions.map((x) => `${x.title} · ${x.min} min`);

test("Testtage aus data.js: Mi 27.01. FTP-Test, Fr 29.01. CSS-Test (season.tests)", () => {
  const ts = T.season.tests;
  assert.deepEqual(ts.map((t) => [t.kind, t.date, t.sport, t.min]), [["ftp", "2027-01-27", "bike", 60], ["css", "2027-01-29", "swim", 45]]);
});

test("27.01.: Lauf locker 35 min + FTP-Test 60 min; 29.01.: CSS-Test 45 min + Oberkörper 70 min", () => {
  assert.deepEqual(rows("2027-01-27"), ["Lauf locker · 35 min", "FTP-Test · 60 min"]);
  const ftp = day("2027-01-27").sessions[1];
  assert.deepEqual([ftp.sport, ftp.type, ftp.test, ftp.when], ["bike", "hard", "ftp", "abends"]);
  assert.match(ftp.detail, /Ramp-Test auf Zwift/); assert.match(ftp.detail, /Claude Code/);
  const run = day("2027-01-27").sessions[0];
  assert.deepEqual([run.type, run.sport], ["easy", "run"]);              // Lauf-Intervalle am Testtag locker
  assert.match(day("2027-01-27").note, /FTP-Test/);                     // Grund steht beim Tag, nicht als „angepasst“
  assert.ok(!day("2027-01-27").sessions.some((x) => x.changed), "kein „angepasst“ im Plan");
  assert.deepEqual(rows("2027-01-29"), ["CSS-Test · 45 min", "Oberkörper · 70 min"]);
  const css = day("2027-01-29").sessions[0];
  assert.deepEqual([css.sport, css.type, css.test], ["swim", "hard", "css"]);
  assert.match(css.detail, /400 m/); assert.match(css.detail, /200 m/); assert.match(css.detail, /2–3 Wochen später/);
  // Rest der Woche wie bisher
  assert.deepEqual(rows("2027-01-26"), ["Schwimmen Serie · 35 min", "Rad Zone 2 · 55 min"]);
  assert.deepEqual(rows("2027-01-28"), ["Leg Day · 70 min", "Schwimmen Technik · 30 min"]);
  // 02.02.: Schwimmen Serie 35 min + Rad Zone 2 65 min, Soll 13 h (kein Testtag)
  assert.deepEqual(rows("2027-02-02"), ["Schwimmen Serie · 35 min", "Rad Zone 2 · 65 min"]);
  near(PL.weekTargets(SEASON, "2027-02-01").total, 13, 1e-9, "Woche ab 01.02.");
});

test("Soll der Woche ab 25.01.: 12 h + 20 min (FTP) + 15 min (CSS) = 12,6 h, Summe der Zeilen", () => {
  const t = PL.weekTargets(SEASON, "2027-01-25");
  near(t.total, 755 / 60, 1e-9, "gesamt");
  assert.equal(Math.round(t.total * 10) / 10, 12.6);
  near(t.bike, (55 + 60 + 130) / 60, 1e-9, "Rad mit FTP-Test");
  near(t.swim, (35 + 30 + 45 + 40) / 60, 1e-9, "Schwimmen mit CSS-Test");      // Sa 40 statt 25: 15 min vom langen Lauf (season.longRun)
  near(t.swim + t.bike + t.run + t.strength + t.event, t.total, 1e-9, "Summe");
  // Soll bis heute (Mittwoch) enthält den FTP-Test
  near(PL.weekTargets(SEASON, "2027-01-25", { until: "2027-01-27" }).bike, (55 + 60) / 60, 1e-9, "bis Mi");
});

test("Bereitschaft am Testtag: Test wird locker wie jede harte Einheit, mit „Test an einem frischen Tag nachholen“", () => {
  const p = day("2027-01-27");
  const l1 = PL.adjust(p, 1);
  assert.deepEqual(l1.map((x) => [x.title, x.type, x.min]), [["Lauf locker", "easy", 30], ["Rad Zone 2", "easy", 50]]);
  assert.match(l1[1].changed, /Intensität raus, etwas kürzer/);
  assert.match(l1[1].changed, /Test an einem frischen Tag nachholen/);
  assert.match(l1[1].detail, /Zone 2/); assert.doesNotMatch(l1[1].detail, /Ramp/);
  assert.doesNotMatch(l1[0].changed, /frischen Tag/);
  assert.match(PL.adjust(p, 2)[0].changed, /Test an einem frischen Tag nachholen/);
  assert.match(PL.adjust(p, 3)[0].changed, /Test an einem frischen Tag nachholen/);
  assert.equal(PL.adjust(p, 3)[0].title, "Ruhetag");
  // ohne Testtag kein solcher Satz
  assert.doesNotMatch(PL.adjust(day("2027-02-03"), 3)[0].changed, /frischen Tag/);
  // CSS-Test bei Stufe 1: lockeres Schwimmen statt Test
  const c1 = PL.adjust(day("2027-01-29"), 1);
  assert.deepEqual([c1[0].title, c1[0].type], ["Schwimmen locker", "easy"]);
  assert.match(c1[0].changed, /frischen Tag/);
  // Heute mit Einheiten: Rad am Testtag schon gefahren → Test erledigt; nach 4 h Skitour gestern locker mit Satz
  assert.equal(today("2027-01-27", [st("2027-01-27T18:00", "VirtualRide", 45)]).sessions.find((s) => s.title === "FTP-Test").status, "done");
  const ski = today("2027-01-27", [st("2027-01-26T09:00", "BackcountrySki", 240)]);
  assert.match(ski.sessions.find((s) => s.sport === "bike").changed, /frischen Tag/);
});

test("Testtag geht nicht: Termin, Phase ohne harte Einheiten, Tag ohne diese Sportart → kein Test, Warnung", () => {
  assert.deepEqual(PL.testIssues(SEASON), [], "data.js passt");
  const ftpAt = (date) => ({ ...SEASON, tests: [{ ...T.season.tests[0], date }] });
  const cases = [
    ["2027-01-25", /kein Rad/],                          // Montag: Lauf + Leg Day
    ["2027-01-20", /ohne harte Einheiten/],              // Wiedereinstieg (noHard)
    ["2027-04-24", /Termin „Konstanzer Triathlon, Sprint“/],
    ["2027-04-23", /Konstanzer Triathlon/],              // Tag davor
    ["2027-02-23", /Trainingslager/],                    // im Trainingslager (Termin)
    ["2027-05-11", /kein Rad/],                          // Reise (Mai) ohne Rad
    ["2026-12-15", /ohne Plan/],                         // Reise ohne Stundenziel
  ];
  for (const [d, re] of cases) {
    const s = ftpAt(d), issues = PL.testIssues(s);
    assert.equal(issues.length, 1, `${d}: ${JSON.stringify(issues)}`);
    assert.match(issues[0], re, d);
    assert.match(issues[0], /FTP-Test/, d);
    assert.ok(!PL.dayPlan(s, d).sessions.some((x) => x.test), `${d}: kein Test im Plan`);
  }
  // Termine gehen vor: am Wettkampftag bleibt der Wettkampf
  assert.match(PL.dayPlan(ftpAt("2027-04-24"), "2027-04-24").sessions[0].title, /Konstanzer Triathlon/);
  // ein passender Tag: kein Hinweis, Test steht im Plan (So: ersetzt die Lange Ausfahrt, Koppellauf bleibt)
  const sun = ftpAt("2027-02-07");
  assert.deepEqual(PL.testIssues(sun), []);
  assert.deepEqual(PL.dayPlan(sun, "2027-02-07").sessions.map((x) => x.title), ["FTP-Test", "Koppellauf"]);
  assert.deepEqual(PL.adjust(PL.dayPlan(sun, "2027-02-07"), 1)[0].title, "Lange Ausfahrt locker");
  // kaputtes Datum
  assert.match(PL.testIssues({ ...SEASON, tests: [{ ...T.season.tests[0], date: "2027-02-30x" }] })[0], /Datum/);
});

test("Platzhalter: {p2} aus der FTP wie bei Strava, {ss} aus der FTP, {css} aus dem CSS-Test", () => {
  assert.equal(PL.fill("{p2}", { ftp: 286 }), "158–215");                 // wie Stravas Zone 2 bei 286 W
  assert.equal(PL.fill("{p2}", { ftp: 286, power: ZONES.power }), "158–215");
  assert.equal(PL.fill("{p2} / {ss}", { ftp: 268 }), "148–201 / 236–249");
  assert.equal(PL.fill("{p2}", { power: [[0, 157], [158, 215]] }), "158–215");   // ohne FTP: Stravas Zone
  assert.equal(PL.fill("6 × 200 m {css} (20 s Pause)", {}), "6 × 200 m zügig, gleichmäßig (20 s Pause)");
  assert.equal(PL.fill("6 × 200 m {css} (20 s Pause)", { css: 112.5 }), "6 × 200 m im CSS-Tempo (1:53 /100 m) (20 s Pause)");
  assert.match(SEASON.week[1].sessions[0].detail, /\{css\}/, "Schwimmen Serie nutzt {css}");
  assert.doesNotMatch(SEASON.week[1].sessions[0].detail, /zügig/);
});

test("Häufigkeiten und Stunden für Texte: aus Wochenvorlage und Soll (weekCounts)", () => {
  const g = PL.weekCounts(SEASON, "2027-01-27");
  assert.equal(g.phase.name, "Grundlage"); assert.equal(g.current, true);
  assert.deepEqual([g.swim, g.bike, g.run, g.strength], [4, 3, 4, 3]);
  assert.deepEqual(g.strengthBy, [["Leg Day", 2], ["Oberkörper", 1]]);
  assert.deepEqual(g.noGym, ["Trainingslager"]);
  assert.equal(g.text.swim, "4× Schwimmen");
  assert.equal(g.text.strength, "3× Kraft (2× Leg Day, 1× Oberkörper), im Trainingslager keins");
  near(g.enduranceH, 545 / 60, 1e-9, "Ausdauer 25.01.–31.01.");
  assert.equal(g.text.endurance, "diese Woche 9,1 h Ausdauer");
  // Reise: noch kein Plan → nächste Phase mit normaler Vorlage (nicht die Einstiegswoche), ohne Stunden dieser Woche
  const r = PL.weekCounts(SEASON, "2026-12-08");
  assert.equal(r.phase.name, "Wiedereinstieg"); assert.equal(r.current, false); assert.equal(r.from, "2027-01-18");
  assert.equal(PL.weekCounts(SEASON, "2027-01-12").text.all, "3× Schwimmen, 2× Rad, 3× Laufen und 2× Kraft (1× Oberkörper, 1× Leg Day)");
  assert.deepEqual([r.swim, r.strength], [4, 3]);
  assert.equal(r.week, null); assert.equal(r.text.endurance, null);
  // Trainingslager: keine Kraft; Mai: kein Rad; nach dem Trainingslager kein „keins“ mehr
  const c = PL.weekCounts(SEASON, "2027-02-22");
  assert.equal(c.strength, 0); assert.equal(c.text.strength, "im Trainingslager keine Kraft");
  assert.equal(PL.weekCounts(SEASON, "2027-05-10").bike, 0);
  assert.equal(PL.weekCounts(SEASON, "2027-03-10").text.strength, "3× Kraft (2× Leg Day, 1× Oberkörper)");
  // 0 Einheiten: „kein Rad“; alle Sportarten in einem Satz (text.all), Sportarten mit 0 fehlen dort
  const mai = PL.weekCounts(SEASON, "2027-05-10");
  assert.equal(mai.text.bike, "kein Rad");
  assert.equal(mai.text.all, "4× Schwimmen, 4× Laufen und 3× Kraft (2× Leg Day, 1× Oberkörper)");
  assert.equal(r.text.all, "4× Schwimmen, 3× Rad, 4× Laufen und 3× Kraft (2× Leg Day, 1× Oberkörper)");   // ohne „im Trainingslager keins“
  assert.equal(c.text.all, "4× Schwimmen, 3× Rad und 4× Laufen");
  // Ausdauer = Schwimmen + Rad + Laufen + Wettkampf der Woche
  const w19 = PL.weekTargets(SEASON, "2027-04-19");
  near(PL.weekCounts(SEASON, "2027-04-21").enduranceH, w19.swim + w19.bike + w19.run + w19.event, 1e-9, "Woche mit Triathlon");
  assert.equal(PL.weekCounts(SEASON, "2027-07-15"), null);      // nach der Saison
});

// ---------- Paket 9: Kraft vor Rennen, Phasen-Einheiten (swap), Text passend zur Dauer, Wochenplan ----------
const titles = (s) => day(s).sessions.map((x) => x.title);
const legs = (s) => day(s).sessions.some((x) => x.sport === "strength" && /Leg/.test(x.title));
const gym = (s) => day(s).sessions.some((x) => x.sport === "strength");

test("Vor dem Ironman: letzter Leg Day Mo 14.06., in den letzten 5 Tagen keine Kraft (Regel am Termin in data.js)", () => {
  const main = SEASON.events.find((e) => e.type === "main");
  assert.deepEqual([main.noLegsDays, main.noGymDays], [10, 5]);
  assert.equal(legs("2027-06-14"), true, "13 Tage davor noch Leg Day");
  for (const s of days("2027-06-17", "2027-06-26")) assert.equal(legs(s), false, `Leg Day am ${s}`);
  assert.deepEqual(titles("2027-06-18"), ["Freiwasser mit Neo", "Oberkörper"]);          // 9 Tage davor: Oberkörper bleibt
  for (const s of days("2027-06-22", "2027-06-26")) assert.equal(gym(s), false, `Kraft am ${s}`);
  assert.deepEqual(titles("2027-06-24"), ["Schwimmen Technik"]);
  assert.match(day("2027-06-21").note, /^Kein Leg Day: noch 6 Tage bis „Ironman Frankfurt“/);
  assert.match(day("2027-06-24").note, /^Keine Kraft mehr: noch 3 Tage bis „Ironman Frankfurt“/);
  assert.match(day("2027-06-25").note, /^Keine Kraft mehr: noch 2 Tage bis „Ironman Frankfurt“/);
  // Montag ohne Leg Day: der Satz zum Puffertag (nennt den Leg Day) fällt weg
  assert.doesNotMatch(day("2027-06-21").note, /Puffertag|nur Hauptübungen/);
  assert.match(day("2027-06-14").note, /Puffertag/);
});

test("Rund um den Marathon im Training: 5 Tage davor und 7 Tage danach leichter (calm am Termin in data.js)", () => {
  const marathon = (date) => ({ ...SEASON, events: SEASON.events.map((e) => (e.type === "training" ? { ...e, date } : e)) });
  const rowsOf = (S, d) => PL.dayPlan(S, d).sessions.map((x) => `${x.title} ${x.min} ${x.type}`);
  const S = marathon("2027-03-20");
  assert.deepEqual(SEASON.events.find((e) => e.type === "training").calm, { before: 5, after: 7, factor: 0.6 });
  // von Hand: 60 % der Dauer ohne Marathon, auf 5 min (65 → 40, 60 → 35, 110 → 65, 80 → 50), harte Einheiten locker; die
  // wegfallende Kraft am Donnerstag und Freitag verlängert nichts
  assert.deepEqual(rowsOf(S, "2027-03-15"), ["Lauf locker 40 easy", "Leg Day 70 strength"]);
  assert.deepEqual(rowsOf(S, "2027-03-16"), ["Schwimmen locker 35 easy", "Rad Zone 2 65 easy"]);
  assert.deepEqual(rowsOf(S, "2027-03-17"), ["Lauf locker 35 easy", "Rad Zone 2 50 easy"]);
  assert.deepEqual(rowsOf(S, "2027-03-18"), ["Schwimmen Technik 35 easy"]);
  assert.deepEqual(rowsOf(S, "2027-03-19"), ["Kurz locker 30 easy"]);
  near(PL.weekTargets(S, "2027-03-15").total, 360 / 60 + 4, 0.01, "Woche mit Marathon");      // 6 h + 4 h, vorher 13,9 h
  assert.match(PL.dayPlan(S, "2027-03-16").note, /Vor „Marathon in Zone 2, privat“: kürzer und nichts Hartes\./);
  assert.match(PL.dayPlan(S, "2027-03-25").note, /Nach „Marathon in Zone 2, privat“: kürzer, nichts Hartes und kein Leg Day\./);
  assert.equal(PL.dayPlan(S, "2027-03-18").note, "Keine Kraft mehr: noch 2 Tage bis „Marathon in Zone 2, privat“. Dazu kürzer und nichts Hartes.");
  assert.ok(!rowsOf(S, "2027-03-25").some((x) => /Leg/.test(x)), "Do 25.03., 5 Tage danach: kein Leg Day");
  assert.ok(rowsOf(S, "2027-03-26").includes("Oberkörper 70 strength"), "Oberkörper bleibt");
  assert.equal(PL.weekCounts(S, "2027-03-17").text.strength, "1× Kraft (1× Leg Day)", "Texte zählen nur, was in der Woche stattfindet");
  // In der Erholungswoche ist die Dauer schon kürzer: Sie bleibt, nur nichts Hartes und kein Leg Day
  const E = marathon("2027-03-27");
  assert.deepEqual(rowsOf(E, "2027-03-31"), ["Lauf locker 45 easy", "Rad Zone 2 55 easy"]);
  // Jeder mögliche Tag: im Fenster nichts Hartes, kein Tag länger als ohne Marathon, außerhalb davon alles wie sonst
  const add = (s, k) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) + k)).toISOString().slice(0, 10);
  for (const date of days("2027-03-13", "2027-04-11").filter((d) => [0, 6].includes(new Date(`${d}T00:00Z`).getUTCDay()))) {
    const M = marathon(date), min = (T2, d) => PL.dayPlan(T2, d).sessions.reduce((a, x) => a + (x.min || 0), 0);
    for (let k = -5; k <= 7; k++) {
      if (!k) continue;
      const d = add(date, k);
      assert.ok(PL.dayPlan(M, d).sessions.every((x) => x.type !== "hard"), `${date}: hart am ${d}`);
      assert.ok(min(M, d) <= min(SEASON, d), `${date}: ${d} mit ${min(M, d)} statt höchstens ${min(SEASON, d)} min`);
    }
    assert.equal(PL.dayPlan(M, add(date, 8)).note, day(add(date, 8)).note, `${date}: 8 Tage danach wieder normal`);
  }
  // andere Termine haben kein calm: Konstanz und Frankfurt bleiben wie sie sind
  assert.deepEqual(SEASON.events.filter((e) => e.calm).map((e) => e.type), ["training"]);
});

test("Vor dem Sprint am 24.04.: Do 22.04. kein Leg Day, Mo 19.04. schon; ohne Datum (Marathon) ändert sich nichts", () => {
  assert.equal(legs("2027-04-19"), true);
  assert.equal(legs("2027-04-22"), false);
  assert.match(day("2027-04-22").note, /^Keine Kraft mehr: noch 2 Tage bis „Konstanzer Triathlon, Sprint“/);
  assert.equal(legs("2027-04-29"), true, "danach wieder normal");
  // Marathon mit Datum: 4 Tage davor kein Leg Day
  const mar = { ...SEASON, events: SEASON.events.map((e) => (e.type === "training" ? { ...e, date: "2027-03-20" } : e)) };
  const hasLegs = (S, s) => PL.dayPlan(S, s).sessions.some((x) => /Leg/.test(x.title));
  assert.equal(hasLegs(mar, "2027-03-18"), false);
  assert.equal(hasLegs(mar, "2027-03-15"), true);
  assert.equal(hasLegs(SEASON, "2027-03-18"), true, "ohne Datum wie bisher");
});

test("Ausgefallene Kraft: die Zeit geht an die Ausdauer, das Wochenziel bleibt (14.06. rund 9 h)", () => {
  const t = PL.weekTargets(SEASON, "2027-06-14");
  near(t.strength, 140 / 60, 1e-9, "1× Leg Day + 1× Oberkörper");
  near(t.total, 9, 0.2, "Wochenziel");
  const w = PL.weekTargets(SEASON, "2027-06-21");
  assert.equal(w.strength, 0, "Rennwoche ohne Kraft");
  near(w.total - w.event, 3.75, 0.3, "Rennwoche ohne Rennen");      // von Hand: 25 + 65 + 55 + 25 + 25 + 30 min = 3,75 h
});

test("Rennspezifisch: lange Fahrt und Koppellauf behalten ihre volle Dauer aus der Vorlage, Wochenziel bleibt 15 h", () => {
  const tpl = (title) => SEASON.week.flatMap((d) => d.sessions).find((x) => x.title === title).min;
  for (const [sa, so] of [["2027-06-05", "2027-06-06"], ["2027-06-12", "2027-06-13"]]) {
    assert.equal(day(sa).sessions[0].min, 120, sa);
    assert.deepEqual(day(so).sessions.map((x) => x.min), [tpl("Lange Ausfahrt"), tpl("Koppellauf")], so);
    assert.equal(day(so).sessions[0].title, "Lange Fahrt im Renntempo");
    assert.match(day(so).sessions[0].detail, /\{im\}/);
  }
  near(PL.weekTargets(SEASON, "2027-06-07").total, 15, 0.15, "Woche ab 07.06.");
  // Rechenkern: feste Einheiten (keep) bleiben, der Rest teilt sich, was übrig ist
  const wk = PL.scaleWeek([{ sessions: [{ sport: "bike", title: "A", min: 240, keep: true }, { sport: "run", title: "B", min: 60 }, { sport: "swim", title: "C", min: 60 }] }], 5, {});
  assert.deepEqual(wk[0].map((x) => x.min), [240, 30, 30]);
  // andere Phasen bleiben, wie sie waren
  assert.deepEqual(titles("2027-03-14"), ["Lange Ausfahrt", "Koppellauf"]);
  assert.equal(day("2027-03-13").sessions[0].title, "Langer Lauf");
});

test("Langer Lauf ab Mai: die Reise hält ihn lang, kein Sprung über 10 % (längster Lauf der letzten 30 Tage)", () => {
  const long = (s) => (day(s).sessions.find((x) => x.sport === "run" && x.long) || {}).min || 0;
  assert.equal(long("2027-05-15"), 110);
  near(PL.weekTargets(SEASON, "2027-05-10").total, 8, 0.1, "Mai bleibt bei 8 h");
  const back = (s, k) => new Date(Date.parse(`${s}T00:00:00Z`) - k * 864e5).toISOString().slice(0, 10);
  for (const s of days("2027-05-08", "2027-06-26").filter((x) => long(x))) {
    const before = Math.max(...days(back(s, 30), back(s, 1)).map(long));
    assert.ok(long(s) <= before * 1.1, `${s}: ${long(s)} min nach höchstens ${before} min`);
  }
});

test("runLimit: höchstens 10 % länger als der längste Lauf, mindestens 10 min mehr, auf 5 min gerundet; nach einer Pause 40 min", () => {
  const R = { start: 30, stepPct: 10, stepMin: 10, days: 30 };
  // von Hand: 0 → 30 + 10 = 40 · 38 → 48, ab 45 · 95 → 105 (104,5) · 110 → 121, auf 125 · 150 → 165
  assert.deepEqual([0, 25, 38, 40, 52, 95, 105, 110, 150].map((x) => PL.runLimit(x, R)), [40, 40, 45, 50, 60, 105, 120, 125, 165]);
  assert.equal(PL.runLimit(60), 70, "ohne Regel gelten die Standardwerte");
});

test("Langer Lauf wächst gleichmäßig von 40 auf 165 min, in der ganzen Saison kein Sprung über der Grenze", () => {
  const L = PL.seasonWeeks(SEASON, SEASON.weekFrom).map((w) => w.longRun || 0);
  // von Hand mit der Regel oben: Trainingslager 90 und 100 statt 145, Erholungswochen (01.03., 29.03.) wie bisher
  assert.deepEqual(L.slice(0, 14), [40, 50, 60, 70, 80, 90, 100, 70, 110, 125, 140, 100, 155, 165]);
  L.forEach((m, i) => { if (m) assert.ok(m <= PL.runLimit(Math.max(0, ...L.slice(Math.max(0, i - 4), i)), SEASON.longRun), `Woche ${i + 1}: ${m} min`); });
});

test("Die Zeit vom langen Lauf geht ans Schwimmen am selben Tag, dann an die lange Ausfahrt: Tag und Woche bleiben gleich lang", () => {
  const free = { ...SEASON, longRun: null }, min = (S, d) => PL.dayPlan(S, d).sessions.reduce((a, x) => a + (x.min || 0), 0);
  const FREE23 = PL.dayPlan(free, "2027-01-23").sessions.map((x) => x.min), D23 = day("2027-01-23").sessions.map((x) => x.min);
  assert.ok(FREE23[0] > 50, `ohne Regel länger: ${FREE23}`); assert.equal(D23[0], 50);
  assert.equal(min(SEASON, "2027-01-23"), min(free, "2027-01-23"));
  // Trainingslager: Schwimmen bis max (60 min), der Rest auf die lange Ausfahrt am Sonntag
  assert.deepEqual(PL.dayPlan(free, "2027-02-20").sessions.map((x) => x.min), [145, 45]);
  assert.deepEqual(day("2027-02-20").sessions.map((x) => x.min), [90, 60]);
  assert.equal(day("2027-02-21").sessions[0].min, PL.dayPlan(free, "2027-02-21").sessions[0].min + 40);
  for (const w of PL.seasonWeeks(SEASON, SEASON.weekFrom)) {
    near(w.targets.total, PL.weekTargets(free, w.monday).total, 1e-9, `Woche ab ${w.monday}`);
    // unter der Woche ändert sich nichts
    for (const d of days(w.monday, w.sunday).slice(0, 5)) assert.deepEqual(day(d).sessions.map((x) => x.min), PL.dayPlan(free, d).sessions.map((x) => x.min), d);
  }
});

test("Text passt zur Dauer: kürzere Einheiten haben kürzere Serien (short in data.js)", () => {
  const det = (s, title) => day(s).sessions.find((x) => x.title === title).detail;
  assert.match(det("2027-04-07", "Lauf-Intervalle"), /^15 min einlaufen, 4 × 4 min/);        // 75 min
  assert.match(det("2027-02-03", "Lauf-Intervalle"), /^10 min einlaufen, 3 × 4 min/);        // 40 min
  assert.match(det("2027-06-23", "Lauf-Intervalle"), /4 × 1 min/);                           // 25 min
  assert.match(det("2027-04-06", "Schwimmen Serie"), /6 × 200 m/);
  assert.match(det("2027-02-02", "Schwimmen Serie"), /4 × 200 m \{css\}/);
  assert.match(det("2027-06-22", "Schwimmen Serie"), /4 × 100 m \{css\}/);
  // jede harte Einheit der Saison: der Text braucht nicht mehr Zeit, als geplant ist (Schwimmen mit 2:15 /100 m)
  for (const s of days("2027-01-11", "2027-06-25")) for (const x of day(s).sessions) {
    const need = needMin(x);
    if (need != null) assert.ok(need <= x.min, `${s} ${x.title} ${x.min} min: Text braucht rund ${Math.round(need)} min („${x.detail}“)`);
  }
});
// Zeitbedarf der Serien aus dem Text, von Hand nachgebildet: „15 min einlaufen, 4 × 4 min zügig (3 min Trabpause) …“
function needMin(x) {
  const d = String(x.detail);
  if (x.title === "Lauf-Intervalle") {
    const warm = +/^(\d+) min einlaufen/.exec(d)[1], [, k, on] = /(\d+) × (\d+) min/.exec(d), off = +/\((\d+) min Trabpause/.exec(d)[1], cool = /(\d+) min auslaufen/.exec(d);
    return warm + k * on + (k - 1) * off + (cool ? +cool[1] : 5);
  }
  if (x.title === "Schwimmen Serie") {
    const m = [...d.matchAll(/(?:(\d+) × )?(\d+) m\b/g)].reduce((a, r) => a + (r[1] ? +r[1] : 1) * +r[2], 0), k = +/(\d+) × /.exec(d)[1];
    return (m / 100) * 2.25 + (k * 20) / 60;
  }
  if (x.sport === "bike" && x.type === "hard" && !x.test) {
    const [, k, on] = /(\d+) × (\d+) min/.exec(d), off = /mit (\d+) min locker/.exec(d);
    return 20 + k * on + (k - 1) * (off ? +off[1] : 5);
  }
  return null;
}

test("Kürzer durch Bereitschaft: der Text passt sich mit an, die lockere Variante behält ihren Text", () => {
  const short = { kind: "plan", sessions: [{ sport: "swim", title: "Schwimmen locker", min: 30, type: "easy", detail: "lang", short: [[30, "kurz"]] }, { sport: "run", title: "Lauf-Intervalle", easy: "Lauf locker", min: 35, type: "hard", detail: "x", short: [[50, "y"]] }] };
  const a = PL.adjust(short, 1);
  assert.deepEqual([a[0].min, a[0].detail], [25, "kurz"]);
  assert.equal(a[1].title, "Lauf locker"); assert.match(a[1].detail, /Zone 2 nach Puls/);
});

test("Platzhalter {im} und {rp}: Ironman-Watt aus der FTP, Marathon-Tempo aus der Zielzeit", () => {
  assert.equal(PL.fill("{im} W, {rp}", { im: [194, 209], rp: 412 }), "194–209 W, 6:52 /km");
  assert.equal(PL.fill("{im} W · {rp}", {}), "68–73 % FTP W · Marathon-Tempo");
});

test("Wochenplan: 7 Tage mit Haken für Erledigtes, offene Tage der Vergangenheit bleiben „offen“", () => {
  const acts = [st("2027-03-08T07:00", "Run", 60), st("2027-03-09T18:00", "Ride", 100)];
  const w = PL.weekPlan(SEASON, "2027-03-10", { acts, today: "2027-03-10" });
  assert.equal(w.monday, "2027-03-08"); assert.equal(w.sunday, "2027-03-14");
  assert.deepEqual(w.days.map((d) => d.when), ["past", "past", "today", "future", "future", "future", "future"]);
  assert.deepEqual(w.days[0].sessions.map((x) => [x.title, x.status]), [["Lauf locker", "done"], ["Leg Day", "missed"]]);
  assert.deepEqual(w.days[1].sessions.map((x) => [x.title, x.status]), [["Schwimmen Serie", "missed"], ["Rad Zone 2", "done"]]);
  assert.deepEqual(w.days[2].sessions.map((x) => x.status || null), [null, null]);
  assert.deepEqual(w.days.map((d) => d.sessions.map((x) => x.title)), days("2027-03-08", "2027-03-14").map(titles), "dieselben Einheiten wie im Tagesplan");
  near(w.targets.total, 17.5, 0.3, "Soll"); assert.equal(w.deload, false);
  // Woche mit Phasenwechsel nennt beide Phasen, Erholungswoche ist markiert
  assert.deepEqual(PL.weekPlan(SEASON, "2027-02-15", {}).phases.map((p) => p.name), ["Grundlage", "Trainingslager"]);
  assert.equal(PL.weekPlan(SEASON, "2027-03-29", {}).deload, true);
  // Reise: kein Plan
  assert.equal(PL.weekPlan(SEASON, "2026-12-21", {}).targets, null);
});

test("Getauschte Tage: Was an einem anderen Tag der Woche gemacht ist, gilt als erledigt (jede Einheit nur einmal)", () => {
  const strength = (iso, min) => ({ start: iso, sport: "WeightTraining", sec: min * 60, src: "strava" });
  // Woche ab 08.03.: Leg Day vom Montag am Dienstag nachgeholt, der vom Donnerstag schon am Mittwoch gemacht
  const acts = [st("2027-03-08T07:00", "Run", 60), strength("2027-03-09T18:00", 70), st("2027-03-10T07:00", "Run", 55), strength("2027-03-10T18:00", 65)];
  const w = PL.weekPlan(SEASON, "2027-03-11", { acts, today: "2027-03-11" });
  const legs = (k) => w.days[k].sessions.find((x) => x.title === "Leg Day");
  assert.deepEqual([legs(0).status, legs(0).by.on, legs(0).by.min], ["done", "2027-03-09", 70]);
  assert.deepEqual([legs(3).status, legs(3).by.on, legs(3).by.min], ["done", "2027-03-10", 65]);
  assert.equal(w.days[1].sessions.find((x) => x.sport === "swim").status, "missed");
  // „Heute“ sagt dasselbe: kein zweiter Leg Day am Donnerstag, Schwimmen bleibt offen und steht vorn
  const t = PL.todayPlan({ season: SEASON, date: "2027-03-11", acts });
  assert.deepEqual(t.sessions.map((x) => [x.title, x.status || null]), [["Schwimmen Technik", null], ["Leg Day", "done"]]);
  assert.equal(t.sessions[1].by.on, "2027-03-10");
  // am selben Tag gemacht: kein „on“
  assert.equal(w.days[0].sessions.find((x) => x.title === "Lauf locker").by.on, undefined);
});

test("Getauschte Tage: zu kurz, andere Woche, Test und Termin zählen nicht als getauscht", () => {
  // Extra-Lauf 30 min am Montagabend ersetzt nicht die Intervalle am Mittwoch (55 min)
  const extra = [st("2027-03-08T07:00", "Run", 60), st("2027-03-08T19:00", "Run", 30)];
  assert.equal(PL.todayPlan({ season: SEASON, date: "2027-03-10", acts: extra }).sessions[0].status, undefined);
  // Leg Day am Sonntag davor zählt nicht für die neue Woche
  const before = [{ start: "2027-03-07T18:00", sport: "WeightTraining", sec: 4200, src: "strava" }];
  assert.ok(PL.weekPlan(SEASON, "2027-03-08", { acts: before, today: "2027-03-08" }).days.every((d) => d.sessions.every((x) => !x.status)));
  // FTP-Test am 27.01.: eine Extra-Fahrt am Dienstag ersetzt ihn nicht
  const rides = [st("2027-01-26T07:00", "Ride", 60), st("2027-01-26T18:00", "Ride", 70)];
  const ftp = PL.todayPlan({ season: SEASON, date: "2027-01-27", acts: rides }).sessions.find((x) => x.test === "ftp");
  assert.equal(ftp && ftp.status, undefined); assert.ok(ftp);
  // Termin: nur am Tag selbst
  const evs = PL.weekPlan(SEASON, "2027-04-24", { acts: [st("2027-04-23T09:00", "Run", 80)], today: "2027-04-25" }).days[5].sessions[0];
  assert.deepEqual([evs.sport, evs.status], ["event", "missed"]);
});

test("Alle Wochen bis zum Rennen: Soll, langer Lauf und lange Fahrt je Woche", () => {
  const all = PL.seasonWeeks(SEASON, "2027-01-12");
  assert.equal(all.length, 24); assert.equal(all[0].monday, "2027-01-11"); assert.equal(all[23].monday, "2027-06-21");
  const w = all.find((x) => x.monday === "2027-04-12");
  assert.deepEqual([w.longRun, w.longRide], [165, 330]);
  assert.equal(all.find((x) => x.monday === "2027-05-10").longRide, null, "Mai ohne Rad");
  assert.deepEqual(all.filter((x) => x.deload).map((x) => x.monday), ["2027-03-01", "2027-03-29"]);
  assert.equal(all[23].event.name, "Ironman Frankfurt");
  assert.equal(PL.seasonWeeks(SEASON, "2026-12-25").length, 24, "vor der Saison: ab der ersten Woche mit Soll");
  assert.equal(PL.seasonWeeks(SEASON, "2027-06-25").length, 1);
  assert.equal(PL.seasonWeeks(SEASON, "2027-07-15").length, 0);
});

test("Nach dem Rennen gibt es kein Soll mehr (nur Erholung): null statt 0 h", () => {
  assert.strictEqual(PL.weekTargets(T.season, "2027-06-28"), null);
  assert.strictEqual(PL.weekTargets(T.season, "2027-07-05"), null);
  assert.ok(PL.weekTargets(T.season, "2027-01-11").total > 0);
  // Teilwoche bis zu einem Tag, an dem noch nichts zählt („Locker ankommen“): Soll bis heute 0, aber die Woche hat eins
  assert.strictEqual(PL.weekTargets(ARRIVE, "2027-01-11", { until: "2027-01-12" }).total, 0);
});

test("Puls-Platzhalter: Zone 2 und Zone 3 aus den eigenen Zonen; lange Fahrt nennt für draußen den Puls", () => {
  const hr = T.zones.hr;
  assert.strictEqual(PL.fill("{hr2} {hr3}", { hr }), "130–152 bpm 153–175 bpm");
  assert.strictEqual(PL.fill("{hr3}", {}), "Zone 3");
  const long = T.season.week.flatMap((d) => d.sessions).find((x) => x.title === "Lange Ausfahrt");
  assert.ok(/draußen Puls 130–152 bpm.*draußen Puls oben in Zone 3, 153–175 bpm/.test(PL.fill(long.detail, { ftp: 286, hr })));
  // Rennspezifisch und Taper: auch die Abschnitte im Ironman-Tempo mit Puls für draußen
  for (const p of T.season.phases) for (const x of Object.values(p.swap || {})) if (/\{im\}/.test(x.detail || "")) assert.ok(/draußen Puls/.test(x.detail), `${p.name}: ${x.detail}`);
});

test("legDays: geplante Leg Days im Zeitraum (Trainingslager, Taper und vor dem Plan: keine)", () => {
  assert.deepStrictEqual(PL.legDays(T.season, "2027-02-01", "2027-02-07"), ["2027-02-01", "2027-02-04"]);   // Mo und Do
  assert.deepStrictEqual(PL.legDays(T.season, "2027-02-22", "2027-02-28"), []);   // Trainingslager ohne Gym
  assert.deepStrictEqual(PL.legDays(T.season, "2027-06-21", "2027-06-27"), []);   // Rennwoche
  assert.deepStrictEqual(PL.legDays(T.season, "2026-12-21", "2026-12-27"), []);   // Reise: kein Plan
  assert.deepStrictEqual(PL.legDays(null, "2027-02-01", "2027-02-07"), []);
});

test("biggestWeek: größte echte Woche (Ausdauer, Kraft, Wettkampf), Strava und Garmin nicht doppelt", () => {
  const a = (start, sport, min, src = "strava") => ({ start, sport, sec: min * 60, src });
  const acts = [a("2026-07-07T08:00", "Ride", 300), a("2026-07-07T08:00", "road_biking", 300, "garmin"), a("2026-07-09T08:00", "WeightTraining", 60),
    a("2026-07-14T08:00", "Run", 120), a("2026-07-15T08:00", "Hike", 900), a("2026-07-20T08:00", "Ride", 200)];
  assert.deepStrictEqual(PL.biggestWeek(acts, T.season), { monday: "2026-07-06", hours: 6 });   // 5 h Rad + 1 h Kraft; die Wanderung zählt nicht
  assert.strictEqual(PL.biggestWeek([], T.season), null);
  assert.strictEqual(PL.biggestWeek([a("2026-07-15T08:00", "Hike", 900)], T.season), null);
});

console.log(`\n${n} Tests bestanden.`);
