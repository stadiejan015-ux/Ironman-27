/* Tests für js/prediction.js – ausführen mit: node tests/prediction.test.js */
"use strict";
const assert = require("node:assert/strict");
const { predictRace, solveSpeed, riegel, quantile } = require("../js/prediction.js");

// Feste Konfiguration (entspricht den Standardwerten in js/data.js)
const config = {
  swim: { distanceKm: 3.8, cssTests: [], cssOffset: 8, cssOffsetRange: [5, 12], wetsuitBonus: -4, openWaterFactor: 1.03, fallbackWeeks: 6, fallbackMinMeters: 1000 },
  bike: { distanceKm: 180, elevationM: 1600, climbGrade: 0.025, intensity: 0.70, intensityRange: [0.73, 0.68], cda: 0.30, cdaRange: [0.28, 0.33],
    crr: 0.0045, rho: 1.18, eta: 0.97, bikeMassKg: 11, climbPowerFactor: 1.08, descentPowerFactor: 0.85, maxDescentKmh: 60, overheadFactor: 1.02, note: "" },
  run: { distanceKm: 42.195, reference: "10k", optimisticReference: "5k", riegelExponent: 1.06, ironmanFactor: 1.18, ironmanFactorRange: [1.12, 1.25],
    longRunWeeks: 8, longRunPenalties: [[25, 0.04], [30, 0.02]] },
  transitions: { t1Min: 6, t2Min: 4 },
  subTarget: "12:00:00",
  fallback: { ftp: 250, weightKg: 80, swimPace100: 150, run5k: 1500, run10k: 3100 },
};

// Feste Eingaben: FTP 286 W, 74 kg, 5 km 21:28, 10 km 49:05, Schwimmen & Läufe
const strava = {
  snapshotDate: "2026-11-03",
  athlete: { weightKg: 74 },
  zones: { ftp: 286 },
  bests: { run: [["5 km", 1288, "2026-03-27"], ["10 km", 2945, "2026-07-19"], ["Halbmarathon", 9805, "2026-03-07"]] },
  activities: [
    ["2026-10-30T10:00", "Run", "kurz", 5, 1500, 0],
    ["2026-10-11T09:00", "Swim", "A", 2.0, 2600, 0],   // 2:10 /100 m
    ["2026-10-07T09:00", "Swim", "B", 2.0, 2800, 0],   // 2:20 /100 m
    ["2026-10-04T09:00", "Swim", "C", 1.5, 2250, 0],   // 2:30 /100 m
    ["2026-10-02T09:00", "Swim", "kurz", 0.5, 500, 0], // < 1.000 m → ignoriert
    ["2026-08-01T09:00", "Swim", "alt", 2.0, 2000, 0], // älter als 6 Wochen → ignoriert
    ["2026-09-28T17:00", "Run", "lang", 17.1, 5739, 0],
    ["2026-08-15T17:00", "Run", "alt-lang", 32, 11000, 0], // älter als 8 Wochen → ignoriert
  ],
};
const data = { strava, garmin: { days: [] }, asOf: "2026-11-03" };
const approx = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} ≠ ${b} (±${tol})`);
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };

test("Quantil/Median", () => {
  assert.equal(quantile([1, 2, 3], 0.5), 2);
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
});

test("Schwimmen ohne CSS-Test: Median der Einheiten ≥ 1.000 m der letzten 6 Wochen", () => {
  const p = predictRace(data, config);
  assert.equal(p.swim.method, "median");
  assert.equal(p.swim.confidence, "niedrig");
  // Median 140 s/100 m − 4 s Neo = 136 s × 38 × 1,03
  approx(p.swim.realistic, 136 * 38 * 1.03, 0.01, "Schwimmzeit");
  assert.ok(p.swim.optimistic < p.swim.realistic && p.swim.realistic < p.swim.conservative);
});

test("Schwimmen mit CSS-Test: CSS = (t400 − t200) / 2, Renn-Pace = CSS + 8 s", () => {
  const cfg = { ...config, swim: { ...config.swim, cssTests: [{ date: "2026-10-20", t400: "6:00", t200: "2:50" }] } };
  const p = predictRace(data, cfg);
  assert.equal(p.swim.method, "css");
  assert.equal(p.swim.confidence, "hoch"); // Test ≤ 6 Wochen alt
  // CSS = (360 − 170) / 2 = 95 s → Renn-Pace 95 + 8 − 4 = 99 s/100 m
  approx(p.swim.pace100, 99, 1e-9, "Renn-Pace");
  approx(p.swim.realistic, 99 * 38 * 1.03, 0.01, "Schwimmzeit");
  approx(p.swim.optimistic, (95 + 5 - 4) * 38 * 1.03, 0.01, "optimistisch");
  approx(p.swim.conservative, (95 + 12 - 4) * 38 * 1.03, 0.01, "konservativ");
});

test("Rad: Geschwindigkeit erfüllt die Leistungsgleichung", () => {
  const p = { crr: 0.0045, rho: 1.18, eta: 0.97, cda: 0.30, mass: 85 };
  for (const grade of [0, 0.025, -0.025]) {
    const v = solveSpeed(200, grade, p), th = Math.atan(grade);
    const lhs = 200 * 0.97;
    const rhs = (0.0045 * 85 * 9.81 * Math.cos(th) + 85 * 9.81 * Math.sin(th)) * v + 0.5 * 1.18 * 0.30 * v ** 3;
    approx(lhs, rhs, 1e-6, `Gleichung bei ${grade * 100} %`);
  }
});

test("Rad: Abfahrt wird bei 60 km/h begrenzt", () => {
  const cfg = { ...config, bike: { ...config.bike, climbGrade: 0.08, descentPowerFactor: 3 } };
  const p = predictRace(data, cfg);
  const down = p.bike.segments.find((s) => s.name === "bergab");
  approx(down.kmh, 60, 1e-9, "Abfahrtstempo");
});

test("Rad: Plausibilität FTP 286 W, 74 kg, CdA 0,30 → 5:20–5:50 h", () => {
  const p = predictRace(data, config);
  approx(p.bike.powerW, 200.2, 1e-9, "Zielleistung");
  assert.ok(p.bike.realistic >= 5 * 3600 + 20 * 60 && p.bike.realistic <= 5 * 3600 + 50 * 60, `Radzeit ${p.bike.realistic / 3600} h`);
  assert.ok(p.bike.optimistic < p.bike.realistic && p.bike.realistic < p.bike.conservative);
  const km = p.bike.segments.reduce((a, s) => a + s.km, 0);
  approx(km, 180, 1e-9, "Streckenlänge");
});

test("Laufen: Riegel aus 10 km, Ironman-Faktor und +4 % bei längstem Lauf < 25 km", () => {
  const p = predictRace(data, config);
  const base = 2945 * Math.pow(42.195 / 10, 1.06);
  approx(riegel(2945, 10, 42.195, 1.06), base, 1e-9, "Riegel");
  assert.equal(p.run.longestKm, 17.1);
  assert.equal(p.run.penalty, 0.04);
  approx(p.run.realistic, base * 1.18 * 1.04, 0.01, "realistisch");
  approx(p.run.optimistic, 1288 * Math.pow(42.195 / 5, 1.06) * 1.12 * 1.04, 0.01, "optimistisch aus 5 km");
  approx(p.run.conservative, base * 1.25 * 1.04, 0.01, "konservativ");
});

test("Laufen: Aufschlag +2 % bzw. 0 % je nach längstem Lauf; Referenz wählbar", () => {
  const withRun = (km) => ({ ...data, strava: { ...strava, activities: [...strava.activities, ["2026-10-25T08:00", "Run", "x", km, km * 360, 0]] } });
  assert.equal(predictRace(withRun(27), config).run.penalty, 0.02);
  assert.equal(predictRace(withRun(31), config).run.penalty, 0);
  const p5 = predictRace(data, { ...config, run: { ...config.run, reference: "5k" } });
  approx(p5.run.realistic, 1288 * Math.pow(42.195 / 5, 1.06) * 1.18 * 1.04, 0.01, "Referenz 5 km");
});

test("Gesamtzeit = Summe inkl. Wechsel, Sub-12-Abstand", () => {
  const p = predictRace(data, config);
  const sum = p.swim.realistic + 360 + p.bike.realistic + 240 + p.run.realistic;
  approx(p.total.realistic, sum, 1e-6, "Summe");
  approx(p.subGap, sum - 12 * 3600, 1e-6, "Sub-12-Abstand");
  assert.ok(p.total.optimistic < p.total.realistic && p.total.realistic < p.total.conservative);
});

test("Fallbacks, wenn Daten fehlen", () => {
  const p = predictRace({ strava: { snapshotDate: "2026-11-03", activities: [] }, garmin: {}, asOf: "2026-11-03" }, config);
  assert.equal(p.inputs.ftp, 250);
  assert.equal(p.inputs.weightKg, 80);
  approx(p.swim.pace100, 150 - 4, 1e-9, "Schwimm-Fallback");
  assert.ok(p.warnings.length >= 3);
});

test("Garmin-Gewicht hat Vorrang vor dem Strava-Profil", () => {
  const p = predictRace({ ...data, garmin: { days: [{ date: "2026-10-01", weight: 76 }, { date: "2026-10-10", weight: 73.9 }] } }, config);
  assert.equal(p.inputs.weightKg, 73.9);
});

// ---------- Paket 8: FTP und CSS mit Datum, Hinweis zum Stand, Sub-12 ehrlich ----------
const fs = require("fs");
const path = require("path");
const P = require("../js/prediction.js");
const PL = require("../js/plan.js");
const W = {};
for (const f of ["data.js", "strava-data.js"]) new Function("window", fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"))(W);
const TR = W.TRAINING, SEASON = TR.season;
const FTP_TESTS = TR.prediction.bike.ftpTests || [];
const EXAMPLE = FTP_TESTS.concat({ date: "2027-01-27", ftp: 268, note: "Beispiel nur im Test" });   // nicht in data.js
const ftpAt = (tests, date) => P.currentFtp({ tests, strava: 286, fallback: 250, date });
const noteAt = (kind, current, date) => P.testNote({ kind, current, season: SEASON, date });

test("Aktuelle FTP: neuestes Ergebnis bis heute, sonst Strava, sonst Fallback", () => {
  assert.deepEqual(ftpAt(FTP_TESTS, "2027-01-20"), { ftp: 286, date: "2026-10-24", source: "Test", note: "Ramp-Test Zwift" });
  assert.equal(ftpAt(EXAMPLE, "2027-01-26").ftp, 286);
  assert.deepEqual(ftpAt(EXAMPLE, "2027-01-27"), { ftp: 268, date: "2027-01-27", source: "Test", note: "Beispiel nur im Test" });
  assert.equal(ftpAt(EXAMPLE, "2027-02-02").ftp, 268);
  assert.equal(ftpAt(EXAMPLE, new Date(2027, 0, 27, 9, 0)).ftp, 268, "Date in Ortszeit");
  assert.deepEqual(ftpAt([], "2027-01-20"), { ftp: 286, date: null, source: "Strava", note: null });
  assert.deepEqual(P.currentFtp({ tests: [], strava: null, fallback: 250, date: "2027-01-20" }), { ftp: 250, date: null, source: "Fallback", note: null });
  assert.equal(ftpAt([{ date: "2026-08-01", ftp: 0 }, { ftp: 300 }], "2026-12-01").source, "Strava", "ohne Datum oder 0 W zählt nicht");
});

test("Beispiel 268 W am 27.01.: ab 27.01. Watt aus 268 W, am 20.01. weiter 286 W mit Hinweis „vor der Reise“", () => {
  const z = (date) => ({ ftp: ftpAt(EXAMPLE, date).ftp });
  assert.equal(PL.fill("{ss} W, Zone 2 {p2} W", z("2027-01-27")), "236–249 W, Zone 2 148–201 W");
  assert.equal(PL.fill("{ss} W, Zone 2 {p2} W", z("2027-01-20")), "252–266 W, Zone 2 158–215 W");
  assert.equal(noteAt("ftp", ftpAt(EXAMPLE, "2027-01-20"), "2027-01-20"),
    "FTP 286 W vom 24.10., vor der Reise gemessen – Watt eher zu hoch, im Zweifel nach Puls. Neuer Test Mi 27.01.");
  assert.equal(noteAt("ftp", ftpAt(EXAMPLE, "2027-01-27"), "2027-01-27"), null);
  assert.equal(noteAt("ftp", ftpAt(EXAMPLE, "2027-02-02"), "2027-02-02"), null);
  // ohne Ergebnis: am Testtag noch „vor der Reise … Neuer Test heute“, danach „noch nicht eingetragen“
  assert.match(noteAt("ftp", ftpAt(FTP_TESTS, "2027-01-27"), "2027-01-27"), /vor der Reise gemessen.*Neuer Test heute\.$/);
  assert.equal(noteAt("ftp", ftpAt(FTP_TESTS, "2027-02-02"), "2027-02-02"), "FTP-Test vom 27.01. noch nicht eingetragen – Wert Claude Code sagen");
  // auf der Reise selbst (heute, 08.12.) schon „vor der Reise“
  assert.match(noteAt("ftp", ftpAt(FTP_TESTS, "2026-12-08"), "2026-12-08"), /^FTP 286 W vom 24\.10\., vor der Reise gemessen/);
  // vor der Reise: frisch, kein Hinweis
  assert.equal(noteAt("ftp", ftpAt(FTP_TESTS, "2026-10-26"), "2026-10-26"), null);
});

test("Hinweis: über 8 Wochen alt, CSS geplant / nicht eingetragen / mit Tempo", () => {
  const old = ftpAt([{ date: "2027-03-01", ftp: 270 }], "2027-04-27");
  assert.equal(noteAt("ftp", old, "2027-04-26"), null);                    // genau 8 Wochen: noch gut
  assert.equal(noteAt("ftp", old, "2027-04-27"), "FTP vom 01.03., über 8 Wochen alt – neuer Test sinnvoll");
  // Reise (Mai) nach dem Test
  assert.match(noteAt("ftp", ftpAt([{ date: "2027-03-01", ftp: 270 }], "2027-05-10"), "2027-05-10"), /^FTP 270 W vom 01\.03\., vor der Reise \(Mai\) gemessen – Watt eher zu hoch, im Zweifel nach Puls\.$/);
  // FTP nur aus Strava (ohne Datum): nur der geplante Test
  assert.equal(noteAt("ftp", ftpAt([], "2027-01-20"), "2027-01-20"), "FTP-Test geplant am Mi 27.01.");
  // CSS ohne jeden Test
  assert.equal(P.currentCss({ tests: [], date: "2027-01-20" }), null);
  assert.equal(noteAt("css", null, "2027-01-20"), "CSS-Test geplant am Fr 29.01.");
  assert.equal(noteAt("css", null, "2027-02-02"), "CSS-Test vom 29.01. noch nicht eingetragen – Zeiten Claude Code sagen");
  // CSS-Test 29.01.: 400 m 7:05, 200 m 3:20 → CSS 1:52,5 /100 m
  const tests = [{ date: "2027-01-29", t400: "7:05", t200: "3:20" }];
  const css = P.currentCss({ tests, date: "2027-02-02" });
  assert.deepEqual(css, { sec: 112.5, date: "2027-01-29", t400: 425, t200: 200 });
  assert.equal(P.currentCss({ tests, date: "2027-01-28" }), null);
  assert.equal(noteAt("css", css, "2027-02-02"), null);
  assert.equal(PL.fill("{css}", { css: css.sec }), "im CSS-Tempo (1:53 /100 m)");
  const preTrip = P.currentCss({ tests: [{ date: "2026-10-20", t400: "7:20", t200: "3:30" }], date: "2027-01-20" });
  assert.equal(noteAt("css", preTrip, "2027-01-20"), "CSS 1:55 /100 m vom 20.10., vor der Reise gemessen – Tempo eher zu schnell, im Zweifel nach Gefühl. Neuer Test Fr 29.01.");
});

test("Kurzform für die FTP-Kachel und Zustand: missing, travel, old, planned, ok", () => {
  const st = (current, date, kind = "ftp") => P.testState({ kind, current, season: SEASON, date });
  const pick = (x) => [x.state, x.short];
  assert.deepEqual(pick(st(ftpAt(FTP_TESTS, "2027-01-20"), "2027-01-20")), ["travel", "vom 24.10., vor der Reise"]);
  assert.deepEqual(pick(st(ftpAt(FTP_TESTS, "2027-02-02"), "2027-02-02")), ["missing", "Test vom 27.01. fehlt"]);
  assert.deepEqual(pick(st(ftpAt(EXAMPLE, "2027-02-02"), "2027-02-02")), ["ok", "Test vom 27.01."]);
  assert.deepEqual(pick(st(ftpAt([{ date: "2027-03-01", ftp: 270 }], "2027-04-27"), "2027-04-27")), ["old", "vom 01.03., über 8 Wochen alt"]);
  assert.deepEqual(pick(st(ftpAt([], "2027-01-20"), "2027-01-20")), ["planned", "Test geplant Mi 27.01."]);
  assert.deepEqual(pick(st(ftpAt([], "2027-07-01"), "2027-07-01")), ["missing", "Test vom 27.01. fehlt"]);
  assert.deepEqual(pick(P.testState({ kind: "ftp", current: ftpAt([], "2027-07-01"), season: { phases: [], tests: [] }, date: "2027-07-01" })), ["ok", "aus Strava"]);
  assert.equal(st(ftpAt(EXAMPLE, "2027-02-02"), "2027-02-02").text, null);
  assert.deepEqual(pick(st(null, "2027-01-20", "css")), ["planned", "Test geplant Fr 29.01."]);
  // Wochen aus der Einstellung (prediction.testMaxWeeks)
  assert.equal(P.testNote({ kind: "ftp", current: ftpAt([{ date: "2027-03-01", ftp: 270 }], "2027-04-20"), season: SEASON, date: "2027-04-20", maxWeeks: 6 }),
    "FTP vom 01.03., über 6 Wochen alt – neuer Test sinnvoll");
  assert.equal(TR.prediction.testMaxWeeks, 8);
});

test("Prognose rechnet mit derselben FTP wie die Seite; Testdatum unter „Wie berechnet?“, Vertrauen Rad", () => {
  const cfg = (tests) => ({ ...config, bike: { ...config.bike, ftpTests: tests } });
  const at = (asOf, tests) => predictRace({ ...data, asOf }, cfg(tests));
  const p = at("2026-11-03", [{ date: "2026-10-01", ftp: 300, note: "Ramp-Test Zwift" }]);
  assert.equal(p.inputs.ftp, 300); assert.equal(p.inputs.ftpSource, "Test"); assert.equal(p.inputs.ftpDate, "2026-10-01");
  assert.match(p.bike.inputs[0], /^FTP 300 W \(Ramp-Test Zwift vom 01\.10\.2026\) × 0,70/);
  assert.equal(p.bike.confidence, "mittel");                                  // 33 Tage alt
  assert.equal(at("2026-11-26", [{ date: "2026-10-01", ftp: 300 }]).bike.confidence, "mittel");   // genau 8 Wochen
  assert.equal(at("2026-11-27", [{ date: "2026-10-01", ftp: 300 }]).bike.confidence, "niedrig");  // älter als 8 Wochen
  assert.equal(at("2026-09-30", [{ date: "2026-10-01", ftp: 300 }]).inputs.ftp, 286, "Test liegt nach asOf → Strava");
  assert.match(at("2026-09-30", []).bike.inputs[0], /^FTP 286 W \(Strava\) × /);
  // data.js + strava-data.js wie im Browser und in scripts/save_prediction.js (asOf = snapshotDate)
  const asOf = W.STRAVA.snapshotDate;
  const real = predictRace({ strava: W.STRAVA, garmin: { days: [] }, asOf }, TR.prediction);
  assert.equal(real.inputs.ftp, P.currentFtp({ tests: FTP_TESTS, strava: W.STRAVA.zones.ftp, fallback: TR.prediction.fallback.ftp, date: asOf }).ftp);
  assert.equal(real.inputs.ftp, 286);
  // Tipp ohne CSS-Test: nichts mehr selbst in js/data.js eintragen
  const tip = predictRace(data, config).swim.inputs.join(" ");
  assert.doesNotMatch(tip, /js\/data\.js/); assert.match(tip, /Claude Code/);
});

test("Sub-12 ehrlich: Haken nur, wenn die ganze Spanne unter 12 h liegt", () => {
  const h = (s) => P.subState({ ...s, target: 12 * 3600 });
  const t = (hh, mm) => hh * 3600 + mm * 60;
  const maybe = h({ realistic: t(11, 58), optimistic: t(11, 1), conservative: t(12, 35) });
  assert.equal(maybe.state, "maybe"); assert.doesNotMatch(maybe.text, /✓/);
  assert.equal(maybe.text, "Sub-12 möglich, nicht sicher (bis 12:35)");
  const sure = h({ realistic: t(11, 40), optimistic: t(11, 10), conservative: t(11, 55) });
  assert.equal(sure.state, "sure"); assert.equal(sure.text, "✓ Sub-12, 20 min Puffer");
  assert.equal(h({ realistic: t(11, 59) + 30, optimistic: t(11, 30), conservative: t(11, 59) + 50 }).text, "✓ Sub-12");
  const no = h({ realistic: t(12, 10), optimistic: t(11, 30), conservative: t(12, 50) });
  assert.equal(no.state, "no"); assert.equal(no.text, "noch 10 min bis Sub-12");
  assert.deepEqual([maybe.cls, sure.cls, no.cls], ["neutral", "good", "warn"]);
  // predictRace liefert den Zustand mit
  const p = predictRace(data, config);
  assert.deepEqual(p.sub, P.subState({ ...p.total, target: p.subTarget }));
});

// ---------- Paket 9: genug Schwimmeinheiten, was das Ziel braucht, was Zeit bringt ----------
test("Schwimmen ohne CSS-Test: zu wenige Einheiten in 6 Wochen → die neuesten 5 ab 1.000 m, der Text sagt es", () => {
  const cfg = { ...config, swim: { ...config.swim, fallbackMinSwims: 5 } };
  const swim = (date, km, pace) => [`${date}T09:00`, "Swim", "x", km, km * 10 * pace, 0];
  const list = [swim("2026-12-13", 1.5, 98), swim("2026-10-11", 2, 126), swim("2026-10-07", 2, 129), swim("2026-10-05", 0.6, 90),
    swim("2026-10-04", 1.5, 145), swim("2026-09-30", 1.2, 139), swim("2026-09-26", 1.2, 200)];
  const p = predictRace({ strava: { ...strava, activities: list }, garmin: { days: [] }, asOf: "2026-12-25" }, cfg);
  // Median von 98, 126, 129, 145, 139 = 129 s/100 m (nicht 98 aus der einen neuen Einheit)
  approx(p.swim.pace100, 129 - 4, 1e-9, "Renn-Pace");
  assert.equal(p.swim.confidence, "niedrig");
  assert.match(p.swim.inputs[0], /Median-Pace aus den neuesten 5 Einheiten ab 1\.000 m \(30\.09\.–13\.12\.2026; in den letzten 6 Wochen nur 1\): 2:09 \/100 m/);
  assert.ok(p.swim.optimistic < p.swim.realistic && p.swim.realistic < p.swim.conservative, "mit Spanne");
  // genug neue Einheiten: wie bisher nur die letzten 6 Wochen
  const many = Array.from({ length: 5 }, (_, i) => swim(`2026-12-${10 + i}`, 1.5, 120)).concat(list.slice(1));
  approx(predictRace({ strava: { ...strava, activities: many }, garmin: { days: [] }, asOf: "2026-12-25" }, cfg).swim.pace100, 116, 1e-9, "letzte 6 Wochen");
  // ohne die Einstellung wie bisher (eine Einheit genügt)
  approx(predictRace({ strava: { ...strava, activities: list }, garmin: { days: [] }, asOf: "2026-12-25" }, config).swim.pace100, 94, 1e-9, "alt");
  assert.equal(TR.prediction.swim.fallbackMinSwims, 5);
});

test("Was das Ziel braucht: mit genau diesen Werten kommt die Zielzeit heraus", () => {
  const goals = { swim: "1:25:00", bike: "5:15:00", run: "4:50:00" };
  const g = P.goalNeeds(data, config, goals);
  assert.deepEqual([g.swim.goal, g.bike.goal, g.run.goal], [5100, 18900, 17400]);
  // Gegenprobe: die nötigen Werte einsetzen → Zielzeit
  const withFtp = predictRace(data, { ...config, bike: { ...config.bike, ftpTests: [{ date: "2026-11-01", ftp: g.bike.need }] } });
  approx(withFtp.bike.realistic, 18900, 1, "Rad");
  assert.ok(g.bike.need > 330 && g.bike.need < 350, `FTP ${g.bike.need}`);
  assert.deepEqual([g.bike.now, g.bike.ok], [286, false]);
  const css = { ...config, swim: { ...config.swim, cssTests: [{ date: "2026-11-01", t400: g.swim.need * 4 + 0, t200: g.swim.need * 2 }] } };
  approx(predictRace(data, css).swim.realistic, 5100, 0.5, "Schwimmen");
  assert.deepEqual([g.swim.now, g.swim.ok], [null, null], "ohne CSS-Test kein Vergleich");
  assert.equal(P.goalNeeds(data, css, goals).swim.ok, true);
  const fast = { ...data, strava: { ...strava, bests: { run: [["5 km", 1288, "2026-03-27"], ["10 km", g.run.need, "2026-07-19"]] } } };
  approx(predictRace(fast, config).run.realistic, 17400, 0.5, "Laufen");
  assert.deepEqual([g.run.now, g.run.ok, g.run.km, g.run.date], [2945, true, 10, "2026-07-19"]);
});

test("Was Zeit bringt: Wirkung je Hebel, größter zuerst", () => {
  const list = P.levers(data, config);
  const by = Object.fromEntries(list.map((x) => [x.key, x]));
  // von Hand: 5 s /100 m × 38 × 1,03 = 195,7 s
  approx(by.swim.sec, 195.7, 0.05, "Schwimmen");
  // 10 km 1 min schneller: 60 × 4,2195^1,06 × 1,18 × 1,04
  approx(by.run.sec, 60 * Math.pow(4.2195, 1.06) * 1.18 * 1.04, 0.05, "Laufen");
  assert.ok(by.ftp.sec > 280 && by.ftp.sec < 400, `10 W: ${by.ftp.sec}`);
  assert.deepEqual(list.map((x) => x.sec), list.map((x) => x.sec).slice().sort((a, b) => b - a), "sortiert");
  assert.deepEqual([by.ftp.text, by.run.text, by.swim.text], ["10 W mehr FTP", "10 km 1 min schneller laufen", "5 s /100 m schneller schwimmen"]);
  assert.deepEqual(P.racePower(286, config.bike), [194, 209], "Ironman-Watt 0,68–0,73 × FTP");
  assert.equal(P.racePower(null, config.bike), null);
});

test("Gegenprobe Rad: beste echte Fahrt ab 150 km, umgerechnet auf die Rennstrecke", () => {
  const acts = [
    ["2026-09-23T07:00", "Ride", "lang, zäh", 190.8, 23148, 771],
    ["2026-07-03T06:00", "Ride", "180 km", 176.5, 20916, 1239],
    ["2026-08-01T06:00", "VirtualRide", "Rolle zählt nicht", 180, 16200, 200],
    ["2026-07-25T06:00", "Ride", "zu kurz", 103.7, 11268, 369],
    ["2025-06-01T06:00", "Ride", "älter als ein Jahr", 180, 17000, 1000],
  ];
  const cfg = { ...config, bike: { ...config.bike, compare: { minKm: 150, days: 365 } } };
  const at = (activities, c = cfg) => predictRace({ strava: { ...strava, activities }, garmin: { days: [{ date: "2026-12-20", weight: 74 }] }, asOf: "2026-12-25" }, c).bike;
  const b = at(acts), k = b.check;
  assert.deepEqual([k.date, k.km], ["2026-07-03", 176.5]);
  approx(k.kmh, 30.38, 0.01, "Tempo");          // 176,5 km in 5:48:36
  approx(k.powerW, 172, 1.5, "Watt laut Modell");
  // von Hand mit 172 W: 64 km bergauf 21,1 km/h, 64 km bergab 45,5 km/h, 52 km flach 32,7 km/h, +2 % → 6:09 h
  approx(k.raceSec, 22140, 90, "Zeit auf der Rennstrecke");
  assert.ok(b.inputs.some((x) => /Gegenprobe/.test(x) && /176,5 km/.test(x) && /03\.07\./.test(x) && /6:0[89] h/.test(x)), b.inputs.join(" | "));
  // Gegenprobe ändert die Prognose nicht, ohne passende Fahrt fehlt sie
  assert.equal(b.realistic, at([]).realistic);
  assert.equal(at([]).check, null);
  assert.equal(at(acts, config).check, null, "ohne Einstellung keine Gegenprobe");
  assert.deepEqual(TR.prediction.bike.compare, { minKm: 150, days: 365 });
});

test("Prognose-Verlauf: der letzte Punkt ist die Prognose von jetzt, ältere Punkte bleiben wie gespeichert", () => {
  const hist = [{ date: "2026-12-23", total: 41424, swim: 3664 }, { date: "2026-12-24", total: 41424 }, { date: "2026-12-25", total: 41424 }, { date: "2026-12-22" }];
  const p = predictRace({ strava, garmin: { days: [{ date: "2026-12-20", weight: 74 }] }, asOf: "2026-12-25" }, config);
  const l = P.withToday(hist, p, "2026-12-25");
  assert.deepEqual(l.map((e) => e.date), ["2026-12-23", "2026-12-24", "2026-12-25"], "ohne Zeit kein Punkt");
  assert.equal(l[1].total, 41424);
  assert.deepEqual([l[2].total, l[2].swim, l[2].bike, l[2].run], [p.total, p.swim, p.bike, p.run].map((x) => Math.round(x.realistic)));
  assert.equal(P.withToday(hist, p, "2026-12-26").length, 4, "neuer Tag: neuer Punkt");
  assert.equal(P.withToday(hist, null, "2026-12-25").length, 3, "ohne Prognose bleibt der Verlauf");
  assert.deepEqual(P.withToday(null, null, "2026-12-25"), []);
});

console.log(`\n${n} Tests bestanden.`);
