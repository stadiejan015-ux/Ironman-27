/* Tests für js/summary.js – Aufruf: node tests/summary.test.js */
"use strict";
const assert = require("assert");
const M = require("../js/summary.js");

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log("✓", name); } catch (e) { console.error("✗", name, "\n  ", e.message); process.exitCode = 1; } };

const ACTS = [
  { date: "2027-02-03", cat: "swim", sec: 2700, km: 2 }, { date: "2027-02-02", cat: "swim", sec: 1800, km: 1.2 },
  { date: "2027-01-28", cat: "bike", sec: 5400, km: 40 },      // 7 Tage vor dem 03.02. sind ab 28.01. (heute zählt mit)
  { date: "2027-01-27", cat: "bike", sec: 3600, km: 30 },      // der 8. Tag: nur in 28 Tagen
  { date: "2027-01-07", cat: "run", sec: 2400, km: 7 },        // 28 Tage: ab 07.01.
  { date: "2027-01-06", cat: "run", sec: 6000, km: 17 },       // davor
  { date: "2027-02-04", cat: "run", sec: 9999, km: 99 },       // Zukunft (Testansicht)
];
const FULL = {
  today: "2027-02-03",
  race: { name: "Ironman Frankfurt", date: "2027-06-27" },
  goal: { total: 42000, swim: 5100, bike: 18900, run: 17400 },
  forecast: { total: 42641, optimistic: 39543, conservative: 44861, swim: 4881, bike: 20534, run: 16626 },
  phase: { name: "Grundlage", hours: "12–15 h", until: "2027-02-19" }, next: { name: "Trainingslager", hours: "15–18 h", from: "2027-02-20" },
  week: { soll: { swim: 3, bike: 5, run: 2.5, strength: 2.5, event: 0, total: 13 }, ist: { swim: 1.25, bike: 0, run: 0, strength: 0, event: 0, planned: 1.25 } },
  events: [{ name: "Trainingslager", date: "2027-02-20", to: "2027-02-27" }, { name: "Marathon in Zone 2, privat", date: null, when: "Mitte/Ende März" }, { name: "Ironman Frankfurt", date: "2027-06-27" }],
  acts: ACTS,
  since: [{ label: "Schwimmen", text: "heute" }, { label: "Legs", text: "vor 2 Tagen" }],
  garmin: [{ date: "2027-02-01", hrv: 60, rhr: 48 }, { date: "2027-02-02", hrv: 64, rhr: 46 }, { date: "2027-02-03", hrv: 52, rhr: 51, sleepH: 6.2, sleepScore: 61, loadRatio: 1.24 }],
  readiness: { value: 58, when: "heute" },
  values: { ftp: 268, ftpDate: "2027-01-27", css: 126, cssDate: "2027-01-29", kg: 74.2 },
  z2: ["Pace bei 144 bpm: 5:40 /km"], lifts: [{ name: "Bankdrücken", kg: 92.5, goal: 100 }],
  plan: [{ date: "2027-02-04", title: "Leg Day + Lauf locker", min: 110 }, { date: "2027-02-05", title: null }],
  hints: ["Ruhepuls erhöht"],
};

test("Summen der letzten 7 und 28 Tage, heute zählt mit, Zukunft nicht", () => {
  const a = M.periodStats(ACTS, "2027-02-03", 7), b = M.periodStats(ACTS, "2027-02-03", 28);
  assert.deepStrictEqual(a.swim, { n: 2, sec: 4500, km: 3.2 });
  assert.deepStrictEqual(a.bike, { n: 1, sec: 5400, km: 40 });
  assert.strictEqual(a.run, undefined);
  assert.deepStrictEqual(b.bike, { n: 2, sec: 9000, km: 70 });
  assert.deepStrictEqual(b.run, { n: 1, sec: 2400, km: 7 });
});

test("Voller Text: alle Angaben mit den richtigen Zahlen", () => {
  const t = M.summary(FULL);
  for (const s of [
    "Mein Trainingsstand am Mi., 03.02.2027", "Ironman Frankfurt am 27.06.2027, noch 144 Tage",
    "Ziel 11:40 h (Schwimmen 1:25, Rad 5:15, Laufen 4:50)",
    "Prognose heute 11:51 h, Spanne 10:59–12:28 h (Schwimmen 1:21, Rad 5:42, Laufen 4:37)",
    "Phase: Grundlage (12–15 h pro Woche) bis 19.02., danach Trainingslager (15–18 h)",
    "Diese Woche: 1,3 von 13 h (Schwimmen 1,3/3, Rad 0/5, Laufen 0/2,5, Kraft 0/2,5)",
    "Termine: Trainingslager 20.02.–27.02., Marathon in Zone 2 Mitte/Ende März, Ironman Frankfurt 27.06.",
    "Letzte 7 Tage: Schwimmen 2×, 1:15 h, 3,2 km; Rad 1×, 1:30 h, 40 km",
    "Letzte 28 Tage: Schwimmen 2×, 1:15 h, 3,2 km; Rad 2×, 2:30 h, 70 km; Laufen 1×, 0:40 h, 7 km",
    "Zuletzt gemacht: Schwimmen heute, Legs vor 2 Tagen",
    "Erholung: Bereitschaft 58 (heute), Schlaf 6,2 h (Wert 61), HRV 52 ms (Schnitt 28 Tage 62), Ruhepuls 51 (Schnitt 47), Belastungsverhältnis 1,24",
    "Werte: FTP 268 W (27.01.), CSS 2:06 /100 m (29.01.), Gewicht 74,2 kg",
    "Zone 2: Pace bei 144 bpm: 5:40 /km", "Kraft (geschätztes Maximum): Bankdrücken 92,5 kg (Ziel 100)",
    "Nächste Tage laut Plan: Do 04.02. Leg Day + Lauf locker (1:50 h); Fr 05.02. frei",
    "Hinweise der App: Ruhepuls erhöht", "Meine Frage:",
  ]) assert.ok(t.includes(s), `fehlt: ${s}\n${t}`);
  assert.ok(t.split("\n").length <= 30, `${t.split("\n").length} Zeilen`);
});

test("Fehlt etwas, fehlt nur diese Zeile (nie undefined, NaN oder null)", () => {
  const t = M.summary({ today: "2026-12-25", race: { name: "Ironman Frankfurt", date: "2027-06-27" }, acts: [], garmin: [{ date: "2026-12-25" }], values: { ftp: 286 } });
  assert.ok(!/undefined|NaN|null/.test(t), t);
  assert.ok(t.includes("FTP 286 W") && !t.includes("CSS 0") && t.includes("CSS noch offen"));
  assert.ok(t.includes("Letzte 7 Tage: nichts aufgezeichnet"));
  for (const k of Object.keys(FULL).filter((x) => !["today", "race"].includes(x))) {
    const x = M.summary({ ...FULL, [k]: undefined });
    assert.ok(!/undefined|NaN|null/.test(x), `${k}\n${x}`);
  }
});

test("Schlaf und HRV nur vom Tag selbst; ohne heutigen Wert steht das Datum dabei", () => {
  const t = M.summary({ ...FULL, today: "2027-02-04", readiness: { value: 58, when: "gestern" } });
  assert.ok(t.includes("Erholung (Garmin vom 03.02.): Bereitschaft 58 (gestern)"), t);
});

console.log(`\n${passed} Tests bestanden`);
