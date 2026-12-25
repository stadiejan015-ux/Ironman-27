/* Tests für js/raceplan.js – Aufruf: node tests/raceplan.test.js */
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const R = require("../js/raceplan.js");
const PL = require("../js/plan.js");

const w = {};
for (const f of ["data.js", "strava-data.js"]) new Function("window", fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"))(w);
const T = w.TRAINING;

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log("✓", name); } catch (e) { console.error("✗", name, "\n  ", e.message); process.exitCode = 1; } };

const RACE = { date: "2027-06-27", swimKm: 3.8, bikeKm: 180, runKm: 42.2 };
const GOALS = { swim: "1:25:00", t1: "0:06:00", bike: "5:15:00", t2: "0:04:00", run: "4:50:00" };
const CFG = { start: null, powerMeter: false, marks: { bike: [45, 90, 135], run: [10, 21.1, 30] } };
const FUEL = { fromMin: 75, carbs: [[75, 30, 60], [150, 60, 90]], mixFrom: 60, drinkMl: [400, 800] };

test("Zielzeiten: Zwischenzeiten ab dem Start, von Hand gerechnet", () => {
  // Schwimmen 1:25:00 → T1 6 min → Rad ab 1:31:00 → 90 km nach der halben Radzeit (2:37:30) = 4:08:30 → Rad fertig 6:46:00
  // → Lauf ab 6:50:00 → Halbmarathon nach 2:25:00 = 9:15:00 → Ziel 11:40:00
  const p = R.build({ legs: GOALS, race: RACE, cfg: CFG });
  assert.strictEqual(p.total, 42000);
  assert.deepStrictEqual(p.parts.map((x) => [x.key, x.km, x.sec, x.from, x.to]),
    [["swim", 3.8, 5100, 0, 5100], ["bike", 180, 18900, 5460, 24360], ["run", 42.2, 17400, 24600, 42000]]);
  const bike = p.parts[1], run = p.parts[2];
  assert.deepStrictEqual(bike.points.map((x) => [x.km, Math.round(x.at)]), [[45, 10185], [90, 14910], [135, 19635], [180, 24360]]);
  assert.deepStrictEqual(run.points.map((x) => x.km), [10, 21.1, 30, 42.2]);
  assert.strictEqual(Math.round(run.points[1].at), 33300);
  assert.strictEqual(run.points[3].at, 42000);
  assert.deepStrictEqual(p.changes, { t1: 360, t2: 240 });
});

test("Tempo je Disziplin: s/100 m, km/h, s/km", () => {
  const p = R.build({ legs: GOALS, race: RACE, cfg: CFG });
  assert.strictEqual(Math.round(p.parts[0].pace), 134);             // 5100 s / 38 = 2:14 /100 m
  assert.strictEqual(Math.round(p.parts[1].pace * 10) / 10, 34.3);  // 180 km / 5,25 h
  assert.strictEqual(Math.round(p.parts[2].pace), 412);             // 17400 s / 42,2 km = 6:52 /km
});

test("Sekunden (Prognose) gehen genauso wie h:mm:ss", () => {
  const p = R.build({ legs: { swim: 4881.3, t1: 360, bike: 20534.4, t2: 240, run: 16625.6 }, race: RACE, cfg: CFG });
  assert.strictEqual(Math.round(p.total), 42641);
});

test("Startzeit gesetzt: Uhrzeiten, sonst keine", () => {
  const p = R.build({ legs: GOALS, race: RACE, cfg: { ...CFG, start: "06:30" } });
  assert.strictEqual(p.parts[0].points[0].clock, "07:55");   // 6:30 + 1:25
  assert.strictEqual(p.parts[2].points[3].clock, "18:10");   // 6:30 + 11:40
  assert.strictEqual(R.build({ legs: GOALS, race: RACE, cfg: CFG }).parts[0].points[0].clock, null);
  assert.strictEqual(R.build({ legs: GOALS, race: RACE, cfg: { ...CFG, start: "früh" } }).parts[0].points[0].clock, null);
  assert.strictEqual(R.clock("23:30", 3600), "00:30");
});

test("Verpflegung je Disziplin: Rad 5:15 h und Lauf 4:50 h, Schwimmen ohne", () => {
  const p = R.build({ legs: GOALS, race: RACE, cfg: CFG, fuel: FUEL });
  assert.strictEqual(p.parts[0].fuel, null);
  assert.deepStrictEqual(p.parts[1].fuel, { perH: [60, 90], total: [320, 470], drink: [2.1, 4.2] });   // 5,25 h × 60/90 g, × 0,4/0,8 l
  assert.deepStrictEqual(p.parts[2].fuel, { perH: [60, 90], total: [290, 440], drink: [1.9, 3.9] });   // 4,83 h
});

test("Unbrauchbare Zeiten: kein Plan statt NaN", () => {
  assert.strictEqual(R.build({ legs: { ...GOALS, bike: "" }, race: RACE, cfg: CFG }), null);
  assert.strictEqual(R.build({ legs: null, race: RACE, cfg: CFG }), null);
  // Punkte hinter dem Ziel oder doppelt fallen weg
  const p = R.build({ legs: GOALS, race: RACE, cfg: { marks: { bike: [90, 180, 200, 0], run: [] } } });
  assert.deepStrictEqual(p.parts[1].points.map((x) => x.km), [90, 180]);
  assert.deepStrictEqual(p.parts[2].points.map((x) => x.km), [42.2]);
});

test("Zuerst die Prognose, wenn das Rad-Ziel zu viel Watt braucht", () => {
  assert.strictEqual(R.firstView({ needWatt: 239, maxWatt: 209 }), "forecast");
  assert.strictEqual(R.firstView({ needWatt: 205, maxWatt: 209 }), "goal");
  assert.strictEqual(R.firstView({}), "goal");
});

test("Tage bis zum Rennen nach Kalendertagen, danach „vorbei“", () => {
  assert.deepStrictEqual(R.countdown("2027-06-27", "2026-12-25"), { state: "before", days: 184, weeks: 26 });
  assert.deepStrictEqual(R.countdown("2027-06-27", "2027-06-26"), { state: "before", days: 1, weeks: 0 });
  assert.deepStrictEqual(R.countdown("2027-06-27", "2027-06-27"), { state: "today", days: 0, weeks: 0 });
  assert.deepStrictEqual(R.countdown("2027-06-27", "2027-07-05"), { state: "after", days: 8, weeks: 1 });
  assert.strictEqual(R.countdown("2027-06-27", ""), null);
});

test("Kopfzeile nach dem Rennen", () => {
  assert.strictEqual(R.afterText("Ironman Frankfurt", 1), "Ironman Frankfurt war gestern");
  assert.strictEqual(R.afterText("Ironman Frankfurt", 8), "Ironman Frankfurt war vor 8 Tagen");
});

test("Packliste: Häkchen je Renndatum, unbekannte Einträge fallen weg", () => {
  const groups = [["Schwimmen", ["Neo", "Brille"]], ["Rad", ["Helm"]]];
  const s = R.packState(groups, { "2027-06-27": ["Neo", "Altes"] }, "2027-06-27");
  assert.deepStrictEqual([s.done, s.total], [1, 3]);
  assert.deepStrictEqual(s.groups[0], { name: "Schwimmen", items: [{ text: "Neo", on: true }, { text: "Brille", on: false }] });
  const all = R.packToggle({ "2027-04-24": ["Helm"] }, "2027-06-27", "Helm");
  assert.deepStrictEqual(all, { "2027-04-24": ["Helm"], "2027-06-27": ["Helm"] });
  assert.deepStrictEqual(R.packToggle(all, "2027-06-27", "Helm")["2027-06-27"], []);
  assert.deepStrictEqual(R.packState(groups, "kaputt", "2027-06-27").done, 0);
});

test("Einstellungen in js/data.js: Texte für jede Disziplin, Platzhalter werden gefüllt, Packliste ohne Doppelte", () => {
  const C = T.racePlan;
  for (const k of ["swim", "t1", "bike", "t2", "run"]) assert.ok(C.rules[k] && C.rules[k].length > 20, k);
  const text = PL.fill(C.rules.bike, { ftp: 286, im: [194, 209], hr: T.zones.hr });
  assert.ok(/194–209 W/.test(text) && /130–152 bpm/.test(text), text);
  for (const k of Object.keys(C.rules)) assert.ok(!/[{}]/.test(PL.fill(C.rules[k], {})), k);
  const items = C.packing.flatMap(([, list]) => list);
  assert.strictEqual(new Set(items).size, items.length);
  assert.ok(items.length >= 20 && items.length <= 40, String(items.length));
  const p = R.build({ legs: T.goals, race: T.race, cfg: C, fuel: T.fuel });
  assert.strictEqual(p.total, 42000);
});

const ui = { hm: (s) => `${Math.floor(s / 3600)}:${String(Math.round((s % 3600) / 60)).padStart(2, "0")}`, mmss: (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`,
  icon: (k) => `<i class="${k}"></i>`, rules: { swim: "Ruhig <los>.", t1: "Helm", bike: "Zone 2", t2: "Schuhe", run: "Bremsen" }, pace: { bike: "194–209 W" } };
test("Ansicht: Karten je Disziplin mit Zeit seit dem Start, Texte maskiert, keine leeren Werte", () => {
  const html = R.planHtml(R.build({ legs: GOALS, race: RACE, cfg: CFG, fuel: FUEL }), ui);
  assert.ok(html.includes("194\u2060–\u2060209&nbsp;W"), "kein Umbruch mitten im Wert");
  const plain = html.replace(/\u2060/g, "").replace(/&nbsp;/g, " ");
  for (const s of ["1:25", "4:09", "6:46", "9:15", "11:40", "2:14 /100", "34,3", "6:52 /km", "320–470", "194–209 W", "21,1", "Ziel"]) assert.ok(plain.includes(s), s);
  assert.ok(html.includes("Ruhig &lt;los&gt;."));
  assert.ok(!/undefined|NaN|null/.test(html));
  const withClock = R.planHtml(R.build({ legs: GOALS, race: RACE, cfg: { ...CFG, start: "06:30" }, fuel: FUEL }), ui);
  assert.ok(withClock.includes("18:10&nbsp;Uhr"));
});

console.log(`\n${passed} Tests bestanden`);
