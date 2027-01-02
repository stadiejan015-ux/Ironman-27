/* Tests für die Muskel-Anzeige (js/muscles.js) – Aufruf: node tests/muscles.test.js */
"use strict";
const assert = require("node:assert/strict");
const M = require("../js/muscles.js");
const { training } = require("./stand.js");

const T = training(), CFG = T.muscles;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("✓", name); };

const st = (start, sport, min, name = "") => ({ start, sport, sec: min * 60, name, src: "strava" });
const ga = (start, type, min, load) => ({ start, sport: type, sec: min * 60, load, src: "garmin" });
const gym = (start, split, entries = []) => ({ start, sec: 3600, split, name: split || "Krafttraining", parsed: split ? { split, entries } : null });
const day = (d, acts, gymS = []) => M.load({ acts, gym: gymS, from: d, to: d, cfg: CFG });
const week = (from, to, acts, gymS = []) => M.load({ acts, gym: gymS, from, to, cfg: CFG });
const pts = (r, k) => r.muscles.find((m) => m.key === k).points;
const lvl = (r, k) => r.muscles.find((m) => m.key === k).level;

test("Einstellungen: nur bekannte Muskeln, jede Übung der Listen ist beschrieben, Gewichte zwischen 0 und 1", () => {
  const ok = (w, what) => Object.entries(w).forEach(([k, v]) => { assert.ok(M.MUSCLES[k], `${what}: ${k}`); assert.ok(v > 0 && v <= 1, `${what}: ${k} ${v}`); });
  Object.entries(CFG.sports).forEach(([k, w]) => ok(w, k));
  Object.entries(CFG.exercises).forEach(([k, w]) => ok(w, k));
  for (const split of ["Legs", "Oberkörper", "Push", "Pull"]) {
    assert.ok(CFG.routine[split].length, split);
    CFG.routine[split].forEach(([ex, sets]) => { assert.ok(CFG.exercises[ex], `${split}: ${ex}`); assert.ok(sets >= 1 && sets <= 8); });
  }
  // jede Übung, die der Gym-Tracker erkennt, hat ihre Muskeln
  Object.keys(T.gym.aliases).forEach((ex) => assert.ok(CFG.exercises[ex], ex));
});

test("Feste Übungsliste vom Besitzer (01.01.2027): je 3 Sätze, und der Wochenplan nennt dieselben Übungen", () => {
  const G = require("../js/gym.js"), names = (split) => CFG.routine[split].map(([ex]) => ex);
  assert.deepEqual(names("Legs"), ["Beinpresse", "RDL", "Bulgarian Split Squats", "Beinbeuger", "Beinstrecker", "Wadenheben"]);
  assert.deepEqual(names("Oberkörper"), ["Bankdrücken", "Latzug", "Schulterpresse", "T-Bar-Rudern", "Seitheben", "Trizeps über Kopf", "Bizepscurls"]);
  for (const [split, title] of [["Legs", "Leg Day"], ["Oberkörper", "Oberkörper"]]) {
    assert.ok(CFG.routine[split].every(([, n]) => n === 3), split);
    const list = T.season.week.flatMap((d) => d.sessions).filter((s) => s.title === title);
    assert.equal(list.length, split === "Legs" ? 2 : 1);
    for (const s of list) for (const ex of names(split)) assert.ok(s.detail.includes(ex), `${title}: ${ex} fehlt im Plan`);
    // im Titel genannt: dieselbe Übung, auch klein geschrieben und ohne Trenner hinter „Legs“ bzw. „Oberkörper“
    for (const ex of names(split)) assert.deepEqual(G.parseGym(`${split} ${ex.toLowerCase()} 2x8x20`, "", T.gym).entries, [{ exercise: ex, sets: 2, reps: 8, weight: 20 }]);
  }
});

test("Leg Day trifft auch Oberschenkel hinten, Po und Waden; Oberkörper auch Trizeps und Bizeps", () => {
  const l = day("2027-01-14", [], [gym("2027-01-14T18:00", "Legs")]), o = day("2027-01-15", [], [gym("2027-01-15T18:00", "Oberkörper")]);
  for (const k of ["quads", "hams", "glutes", "calves"]) assert.ok(lvl(l, k) >= 2, k);
  for (const k of ["chest", "back", "shoulders", "triceps", "biceps"]) assert.ok(lvl(o, k) >= 2, k);
  for (const k of ["quads", "hams", "calves"]) assert.equal(lvl(o, k), 0, k);
});

test("Rad: Oberschenkel vorn leuchten am stärksten, die Brust bleibt dunkel", () => {
  const r = day("2027-01-13", [st("2027-01-13T18:00", "Ride", 70)]);
  assert.equal(r.muscles[0].key, "quads");
  near(pts(r, "quads"), 70 * CFG.sports.bike.quads);
  assert.equal(lvl(r, "chest"), 0); assert.ok(lvl(r, "quads") >= 2);
});
function near(a, b, m) { assert.ok(Math.abs(a - b) < 1e-9, `${m || ""} ${a} ≠ ${b}`); }

test("Laufen: Waden vorn; Schwimmen: Rücken und Schultern vor den Beinen", () => {
  assert.equal(day("2027-01-11", [st("2027-01-11T08:00", "Run", 35)]).muscles[0].key, "calves");
  const s = day("2027-01-12", [st("2027-01-12T08:00", "Swim", 45)]);
  assert.deepEqual(s.muscles.slice(0, 2).map((m) => m.key), ["back", "shoulders"]);
  assert.ok(pts(s, "back") > 3 * pts(s, "quads"));
});

test("Oberkörper und Leg Day: Übungen aus der festen Liste, auch wenn im Titel nur der Split steht", () => {
  const o = day("2027-01-12", [], [gym("2027-01-12T18:00", "Oberkörper")]);
  assert.ok(lvl(o, "chest") >= 2); assert.equal(lvl(o, "quads"), 0); assert.equal(lvl(o, "calves"), 0);
  const l = day("2027-01-14", [], [gym("2027-01-14T18:00", "Legs")]);
  assert.equal(l.muscles[0].key, "quads"); assert.equal(lvl(l, "quads"), 3); assert.equal(lvl(l, "chest"), 0);
  // von Hand: Summe Sätze × Anteil × Punkte je Satz
  near(pts(l, "quads"), CFG.routine.Legs.reduce((a, [ex, n]) => a + n * (CFG.exercises[ex].quads || 0), 0) * CFG.setPoints);
});

test("Sätze aus dem Titel gelten ab 2 Sätzen; ein einzelner Top-Satz („Legs 8x235“) heißt nicht, dass es nur einer war", () => {
  const sets = (r) => r.muscles.find((m) => m.key === "quads").points / CFG.setPoints;
  const list = Object.fromEntries(CFG.routine.Legs), q = (ex) => CFG.exercises[ex].quads;
  const rest = CFG.routine.Legs.filter(([ex]) => ex !== "Beinpresse").reduce((a, [ex, n]) => a + n * (CFG.exercises[ex].quads || 0), 0);
  const press = (n) => day("2027-01-14", [], [gym("2027-01-14T18:00", "Legs", [{ exercise: "Beinpresse", sets: n, reps: 8, weight: 235 }])]);
  near(sets(press(1)), list.Beinpresse * q("Beinpresse") + rest, "1 Satz");
  near(sets(press(2)), 2 * q("Beinpresse") + rest, "2 Sätze");
  near(sets(press(6)), 6 * q("Beinpresse") + rest, "6 Sätze");
  // eine Übung, die nicht auf der Liste steht, kommt dazu
  const extra = day("2027-01-14", [], [gym("2027-01-14T18:00", "Legs", [{ exercise: "Bankdrücken", sets: 3, reps: 8, weight: 60 }])]);
  near(pts(extra, "chest"), 3 * CFG.exercises["Bankdrücken"].chest * CFG.setPoints);
});

test("Härte zählt bei Rad und Lauf über Garmins Belastung, begrenzt; bei Schwimmen und Kraft nicht", () => {
  const run = (load) => pts(day("2027-01-11", [st("2027-01-11T08:00", "Run", 60), ga("2027-01-11T08:01", "running", 60, load)]), "calves");
  near(run(CFG.loadPerHour.run), 60, "üblich");                                  // übliche Belastung = reine Minuten
  assert.ok(run(CFG.loadPerHour.run * 1.5) > 60 && run(CFG.loadPerHour.run * 0.7) < 60);
  near(run(5000), 60 * CFG.hardness[1], "oben begrenzt"); near(run(1), 60 * CFG.hardness[0], "unten begrenzt");
  near(run(null), 60, "ohne Garmin-Wert");
  const swim = (load) => pts(day("2027-01-12", [st("2027-01-12T08:00", "Swim", 45), ga("2027-01-12T08:00", "lap_swimming", 45, load)]), "back");
  near(swim(0.4), swim(200));
});

test("Strava und Garmin zählen dieselbe Einheit nur einmal; Kraft kommt nur aus den Gym-Einheiten", () => {
  const one = day("2027-01-13", [st("2027-01-13T18:00", "Ride", 60)]);
  const both = day("2027-01-13", [st("2027-01-13T18:00", "Ride", 60), ga("2027-01-13T18:02", "road_biking", 59, CFG.loadPerHour.bike * 59 / 60)]);
  near(pts(both, "quads"), pts(one, "quads"));
  const g = day("2027-01-14", [st("2027-01-14T18:00", "WeightTraining", 60), ga("2027-01-14T18:00", "strength_training", 60, 5)], [gym("2027-01-14T18:00", "Legs")]);
  near(pts(g, "quads"), pts(day("2027-01-14", [], [gym("2027-01-14T18:00", "Legs")]), "quads"));
  assert.deepEqual(g.unknown, []);
});

test("Skitour, Klettern und Wandern zählen mit (Garmin-Namen auch)", () => {
  assert.equal(day("2026-12-29", [st("2026-12-29T09:31", "BackcountrySki", 158)]).muscles[0].level, 3);
  const c = day("2026-12-17", [st("2026-12-17T08:24", "RockClimbing", 190)]);
  assert.equal(c.muscles[0].key, "forearms"); assert.ok(c.muscles[0].level >= 2); assert.ok(pts(c, "back") > pts(c, "quads"));
  assert.ok(pts(day("2026-10-03", [ga("2026-10-03T10:38", "hiking", 190, 26)]), "calves") > 0);
});

test("Ohne Titel wird nicht geraten: Krafteinheit ohne Split und Yoga stehen als „nicht eingefärbt“ da", () => {
  const r = day("2026-10-13", [st("2026-10-13T08:00", "Yoga", 30, "Yoga am Morgen")], [gym("2026-10-13T18:50", null)]);
  assert.ok(r.muscles.every((m) => m.level === 0 && m.points === 0));
  assert.deepEqual(r.unknown, ["Yoga", "Krafteinheit ohne „Legs“, „Upper“ oder „Oberkörper“ im Titel"]);
  assert.equal(r.any, true);   // trainiert wurde, nur unbekannt was
});

test("Ruhetag bleibt dunkel; kurze Einheit leuchtet nicht voll (feste Stufen statt „stärkster Muskel = 100 %“)", () => {
  const r = day("2027-01-15", [st("2027-01-14T08:00", "Run", 60), st("2027-01-16T08:00", "Run", 60)]);
  assert.equal(r.any, false); assert.ok(r.muscles.every((m) => m.level === 0)); assert.equal(r.muscles.length, 12);
  assert.ok(day("2027-01-11", [st("2027-01-11T08:00", "Run", 10)]).muscles[0].level === 1);
  assert.equal(M.summary(r, CFG), "");
});

test("7 Tage: Zeitraum einschließlich, eigene Stufen, Beiträge je Muskel nach Datum neu → alt", () => {
  const acts = [st("2027-01-10T08:00", "Ride", 300), st("2027-01-11T08:00", "Run", 35), st("2027-01-17T08:00", "Ride", 115)];
  const w = week("2027-01-11", "2027-01-17", acts, [gym("2027-01-14T18:00", "Legs")]);
  const q = w.muscles.find((m) => m.key === "quads");
  assert.deepEqual(q.items.map((i) => [i.start.slice(0, 10), i.title]), [["2027-01-17", "Rad"], ["2027-01-14", "Leg Day"], ["2027-01-11", "Lauf"]]);
  near(q.points, q.items.reduce((a, i) => a + i.points, 0));
  // dieselben Punkte sind an einem Tag mehr als in einer Woche
  const d1 = day("2027-01-17", [st("2027-01-17T08:00", "Ride", 60)]), w1 = week("2027-01-11", "2027-01-17", [st("2027-01-17T08:00", "Ride", 60)]);
  assert.ok(lvl(d1, "quads") > lvl(w1, "quads"));
});

test("Zuletzt beansprucht: der jüngste Tag mit mehr als einer Kleinigkeit, höchstens 60 Tage zurück", () => {
  const acts = [st("2027-01-12T08:00", "Swim", 45), st("2027-01-13T08:00", "Ride", 70), st("2026-10-01T08:00", "RockClimbing", 300)];
  const last = M.lastUsed({ acts, gym: [], today: "2027-01-15", cfg: CFG });
  assert.deepEqual(last.quads, { date: "2027-01-13", days: 2, title: "Rad" });
  assert.deepEqual(last.back, { date: "2027-01-12", days: 3, title: "Schwimmen" });
  assert.equal(M.lastUsed({ acts: [acts[2]], gym: [], today: "2027-01-15", cfg: CFG }).forearms, null);
});

test("Satz: die stärksten Muskeln der höchsten Stufe, höchstens drei", () => {
  assert.equal(M.summary(day("2027-01-13", [st("2027-01-13T18:00", "Ride", 90)]), CFG), "Am stärksten: Oberschenkel vorn und Po.");
  const o = M.summary(day("2027-01-12", [], [gym("2027-01-12T18:00", "Oberkörper")]), CFG);
  assert.match(o, /^Am stärksten: .+\.$/); assert.ok(o.split(/, | und /).length <= 3, o);
});

test("Figur: vorn und hinten, jeder Muskel kommt vor und trägt seine Stufe; Auswahl ist markiert", () => {
  const svg = M.figure({ quads: 3, back: 1 }, "quads");
  for (const k of Object.keys(M.MUSCLES)) assert.ok(svg.includes(`data-m="${k}"`), k);
  assert.match(svg, /class="mu l3 sel" data-m="quads"/); assert.match(svg, /class="mu l1" data-m="back"/); assert.match(svg, /class="mu l0" data-m="chest"/);
  assert.equal((svg.match(/<svg/g) || []).length, 2);
  assert.ok(!/NaN|undefined|#[0-9a-f]{3}/i.test(svg), "keine festen Farben, keine kaputten Zahlen");
});

test("Ohne Einstellungen oder Daten kein Absturz", () => {
  assert.equal(M.load({ acts: null, gym: null, from: "2027-01-01", to: "2027-01-01", cfg: null }).any, false);
  assert.equal(day("2027-01-11", [st("2027-01-11T08:00", "Run", 0), { start: null }]).muscles[0].points, 0);
});

console.log(`${passed} Tests bestanden.`);
