/* Tests für js/plan.js (Tagesvorschlag aus der Wochenvorlage) – ausführen mit: node tests/plan.test.js */
"use strict";
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const PL = require("../js/plan.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };
const w = {};
for (const f of ["data.js", "strava-data.js"]) new Function("window", fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"))(w);
const T = w.TRAINING, SEASON = T.season;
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

test("Vorlage aus data.js: 18,8 h (Lauf 4,75 · Rad 7 · Schwimmen 3,75 · Kraft 3,33)", () => {
  const h = PL.templateHours(SEASON.week);
  near(h.run, 4.75, 0.001, "Lauf"); near(h.bike, 7, 0.001, "Rad"); near(h.swim, 3.75, 0.001, "Schwimmen");
  near(h.strength, 10 / 3, 0.001, "Kraft"); near(h.total, 18.83, 0.01, "gesamt");
  assert.equal(SEASON.week.length, 7);
  assert.deepEqual(SEASON.week.map((d) => d.sessions.length), [2, 2, 2, 2, 2, 2, 2]);
});

test("Wochenziel = Summe der geplanten Einheiten: 25.01. 12 h · 08.03. 17,5 h · 12.04. 25 h", () => {
  for (const [mon, h] of [["2027-01-25", 12], ["2027-03-08", 17.5], ["2027-04-12", 25]]) {
    assert.equal(PL.weekGoal(SEASON, mon), h, `Ziel ${mon}`);
    near(PL.weekTargets(SEASON, mon).total, h, 0.3, `Summe ${mon}`);
  }
  const t = PL.weekTargets(SEASON, "2027-01-25");
  near(t.strength, 10 / 3, 0.001, "Kraft bleibt");
  near(t.swim + t.bike + t.run + t.strength + t.other, t.total, 1e-9, "Summe der Disziplinen");
});

test("Erholungswoche 29.03. ≈ 70 % der Vorwoche, 01.03. = 70 % des Trainingslagers", () => {
  near(PL.weekGoal(SEASON, "2027-03-29"), 0.7 * PL.weekGoal(SEASON, "2027-03-22"), 1e-9);
  near(PL.weekTargets(SEASON, "2027-03-29").total, 0.7 * PL.weekTargets(SEASON, "2027-03-22").total, 0.3);
  near(PL.weekGoal(SEASON, "2027-03-01"), 0.7 * 16.5, 1e-9);
});

test("Rampe je Phase: up steigt, down fällt, flat in der Mitte (ohne Erholungswochen)", () => {
  const g = (s) => PL.weekGoal(SEASON, s);
  assert.equal(g("2027-01-11"), null);                                    // Montag gehört noch zur Reise (frei)
  assert.deepEqual([g("2027-01-12"), g("2027-01-18")], [10, 12]);           // Wiedereinstieg up
  assert.deepEqual(["2027-01-25", "2027-02-01", "2027-02-08", "2027-02-15"].map(g), [12, 13, 14, 15]);   // Grundlage up
  assert.equal(g("2027-02-22"), 16.5);                                     // Trainingslager flat
  assert.deepEqual(["2027-03-08", "2027-03-15", "2027-03-22", "2027-04-05", "2027-04-12"].map(g), [17.5, 19.375, 21.25, 23.125, 25]);
  assert.deepEqual([g("2027-04-19"), g("2027-05-10"), g("2027-06-07")], [10, 8, 15]);   // flat
  assert.deepEqual([g("2027-06-14"), g("2027-06-21")], [9, 6]);            // Taper down
  assert.equal(g("2026-12-05"), null);                                     // Reise: frei
});

test("12.–14.01. nur „Locker ankommen“, bis 24.01. keine harte Einheit", () => {
  for (const s of ["2027-01-12", "2027-01-13", "2027-01-14"]) {
    const p = day(s);
    assert.equal(p.kind, "arrival", s);
    assert.deepEqual(p.sessions.map((x) => x.title), ["Locker ankommen"], s);
  }
  assert.equal(day("2027-01-15").kind, "plan");
  for (const s of days("2027-01-12", "2027-01-24")) day(s).sessions.forEach((x) => assert.notEqual(x.type, "hard", `${s} ${x.title}`));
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
  for (const s of days("2027-01-15", "2027-06-25")) {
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
  // Samstag 20.02. wie Samstag 27.02. (beide Trainingslager, 16,5 h)
  assert.deepEqual(sat.sessions.map((x) => x.min), day("2027-02-27").sessions.map((x) => x.min));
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

test("Reise bis 11.01. ohne Plan (dort gilt der Reise-Vorschlag)", () => {
  const p = day("2026-12-05");
  assert.equal(p.kind, "free"); assert.deepEqual(p.sessions, []);
  assert.equal(day("2027-01-11").kind, "free");
});

test("Garmin-Belastung: Verhältnis 2,0 ändert die Stufe nicht, steht aber als Hinweis da", () => {
  assert.deepEqual(PL.loadCheck({ level: 0, ratio: 2.0, throttle: false }), { level: 0, note: null, hint: "Belastung hoch (Verhältnis 2,00) – im Plan eingeplant" });
  assert.deepEqual(PL.loadCheck({ level: 1, ratio: 1.2, throttle: false }), { level: 1, note: null, hint: null });
  // alte Regel (throttle an): Stufe steigt, Grund steht dabei
  assert.deepEqual(PL.loadCheck({ level: 0, ratio: 2.0, throttle: true }), { level: 1, note: "Belastung stark gestiegen (Verhältnis 2,00)", hint: null });
  assert.equal(PL.loadCheck({ level: 3, ratio: 2.0, throttle: true }).level, 3);
  assert.equal(T.readiness.loadRatioThrottle, false);
});

console.log(`\n${n} Tests bestanden.`);
