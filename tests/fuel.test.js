/* Tests für js/fuel.js (Verpflegung) – ausführen mit: node tests/fuel.test.js */
"use strict";
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const FU = require("../js/fuel.js");
const PL = require("../js/plan.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };
const w = {};
new Function("window", fs.readFileSync(path.join(__dirname, "..", "js", "data.js"), "utf8"))(w);
const T = w.TRAINING, CFG = T.fuel;
const SEASON = PL.withGoals(T.season, T.goals);

test("Verpflegung erst ab der Dauer in data.js, nur bei Rad, Lauf und Terminen", () => {
  assert.equal(FU.fuelFor({ sport: "run", min: CFG.fromMin - 5 }, CFG), null);
  assert.equal(FU.fuelFor({ sport: "swim", min: 200 }, CFG), null);
  assert.equal(FU.fuelFor({ sport: "strength", min: 200 }, CFG), null);
  assert.equal(FU.fuelFor({ sport: "run", min: null }, CFG), null);
  assert.equal(FU.fuelFor(null, CFG), null);
  assert.equal(FU.fuelFor({ sport: "run", min: 200 }, null), null);
});

test("Lange Ausfahrt 215 min: 60–90 g pro Stunde, zusammen 220–320 g; langer Lauf 135 min: 30–60 g pro Stunde", () => {
  const b = FU.fuelFor({ sport: "bike", min: 215 }, CFG);
  assert.deepEqual([b.perH, b.total], [[60, 90], [220, 320]]);      // 215 / 60 × 60 = 215 → 220, × 90 = 322,5 → 320
  assert.match(b.text, /60–90 g Kohlenhydrate pro Stunde/); assert.match(b.text, /220–320 g/);
  assert.match(b.text, /Glukose und Fruktose/, "über 60 g pro Stunde geht nur mit einer Mischung");
  assert.match(b.text, /400–800 ml/);
  assert.equal(b.short, "60–90 g Kohlenhydrate/h");
  const r = FU.fuelFor({ sport: "run", min: 135 }, CFG);
  assert.deepEqual([r.perH, r.total], [[30, 60], [70, 140]]);
  assert.ok(!/Fruktose/.test(r.text), r.text);
});

test("Marathon und Ironman bekommen Verpflegung, der Sprint nicht", () => {
  const main = PL.dayPlan(SEASON, "2027-06-27").sessions[0], sprint = PL.dayPlan(SEASON, "2027-04-24").sessions[0];
  assert.deepEqual(FU.fuelFor(main, CFG).perH, [60, 90]);
  // Sprint 1,25 h: höchstens die untere Stufe, keine Mischung nötig
  const s = FU.fuelFor(sprint, CFG);
  assert.ok(s == null || s.perH[1] <= 60, JSON.stringify(s));
});

test("Im Rennen: Menge pro Stunde ohne Summe (die steht je Abschnitt im Rennplan), kein Rat fürs Training", () => {
  const f = FU.fuelFor(PL.dayPlan(SEASON, "2027-06-27").sessions[0], CFG);
  assert.match(f.text, /^Verpflegung im Rennen \(Richtwert\): 60–90 g Kohlenhydrate pro Stunde/);
  assert.ok(!/zusammen|langsam steigern/.test(f.text), f.text);     // 11,7 h × 90 g zählten Schwimmen und Wechsel mit
  assert.match(f.text, /wie im Training geübt/); assert.match(f.text, /Glukose und Fruktose/); assert.match(f.text, /400–800 ml/);
  assert.equal(f.total, null);
});

test("Carb-Loading: die 2 Tage vor dem Ironman, 10–12 g pro kg, bei 75 kg 750–900 g am Tag", () => {
  const at = (d, kg = 75) => FU.loading({ season: SEASON, date: d, kg, cfg: CFG });
  assert.equal(at("2027-06-24"), null);
  for (const [d, k] of [["2027-06-25", 2], ["2027-06-26", 1]]) {
    const l = at(d);
    assert.deepEqual([l.days, l.g], [k, [750, 900]], d);
    assert.match(l.text, /750–900 g Kohlenhydrate/); assert.match(l.text, /Ironman Frankfurt/);
  }
  assert.equal(at("2027-06-27"), null, "am Renntag selbst nicht");
  assert.equal(at("2027-04-23"), null, "vor dem Sprint (1,25 h) nicht nötig");
  assert.equal(at("2027-04-22"), null);
  assert.deepEqual(at("2027-06-25", 72.4).g, [720, 870], "auf 10 g gerundet");
  // Kalorien nur aus Kohlenhydraten: 4 kcal pro g, auf 100 gerundet (750 g → 3.000, 900 g → 3.600)
  assert.deepEqual(at("2027-06-25").kcal, [3000, 3600]);
  assert.equal(at("2027-06-25", null), null, "ohne Gewicht keine Zahl");
});

console.log(`\n${n} Tests bestanden.`);
