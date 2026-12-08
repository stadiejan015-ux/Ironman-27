/* Tests für js/energy.js (Kalorienziel pro Tag) – ausführen mit: node tests/energy.test.js */
"use strict";
const assert = require("node:assert/strict");
const E = require("../js/energy.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };
const near = (a, b, tol, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} ≠ ${b} (±${tol})`);

const TODAY = "2027-03-10";   // Mittwoch
const KG = 74;
const addD = (iso, k) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
const ago = (k, time = "08:00") => `${addD(TODAY, -k)}T${time}`;
// 7 abgeschlossene Tage mit Grundumsatz, ohne Alltag (aktiv = 0)
const baseDays = () => [1, 2, 3, 4, 5, 6, 7].map((k) => ({ date: addD(TODAY, -k), bmrKcal: 1700, activeKcal: 0, totalKcal: 1700 }));
const zwift = (x) => x.sport === "virtual_ride" || /zwift/i.test(x.name || "");   // Zwift-Regel der Reise (Test-Ersatz)
const need = (o) => E.need({ today: TODAY, kg: KG, days: baseDays(), loads: [], acts: [], planned: [], ...o });

test("Formel: kcal = Minuten × MET × 3,5 × kg / 200", () => {
  assert.equal(E.kcal(60, 10, 70), 735);
  assert.equal(E.kcal(30, 4, 80), 168);
});

test("Schwimm-MET aus dem Tempo: linear zwischen 2:45 → 5,8 · 2:11 → 8,0 · 1:27 → 10,5, außerhalb begrenzt", () => {
  near(E.swimMet(165), 5.8, 1e-9, "2:45");
  near(E.swimMet(131), 8.0, 1e-9, "2:11");
  near(E.swimMet(87), 10.5, 1e-9, "1:27");
  near(E.swimMet(148), 5.8 + (17 / 34) * 2.2, 1e-9, "2:28");
  near(E.swimMet(109), 9.25, 1e-9, "1:49");
  near(E.swimMet(200), 5.8, 1e-9, "langsamer als 2:45");
  near(E.swimMet(60), 10.5, 1e-9, "schneller als 1:27");
  // 45 min bei 2:19/100 m und 74 kg ≈ 437 kcal
  near(E.swimKcal({ sec: 2700, km: 2700 / 139 / 10 }, 74), 437, 2, "45 min bei 2:19");
});

test("Schwimmen zählt immer mit der Schätzung aus Zeit und Strecke, nie mit Garmins Zahl", () => {
  const r = need({
    acts: [{ start: `${TODAY}T07:02`, sport: "Swim", sec: 2700, km: 2700 / 139 / 10, name: "Morgenschwimmen" }],
    loads: [{ id: "g1", start: `${TODAY}T07:00`, type: "lap_swimming", sec: 2700, kcal: 900, hr: false }],
  });
  assert.equal(r.training.length, 1, "Strava und Garmin: eine Einheit");
  assert.equal(r.training[0].how, "swim");
  near(r.training[0].kcal, 437, 2, "geschätzt statt 900");
  // nur in Garmin (noch nicht in Strava): ohne Strecke mit Standard-Tempo 2:11 → MET 8,0
  const g = need({ loads: [{ id: "g2", start: `${TODAY}T07:00`, type: "lap_swimming", sec: 2700, kcal: 900, hr: false }] });
  assert.equal(g.training[0].how, "swim");
  near(g.training[0].kcal, E.kcal(45, 8, KG), 0.5, "Garmin-Schwimmen ohne Strecke");
});

test("Andere Einheiten: Garmin-kcal, wenn vorhanden, sonst MET-Ersatzwert; Strava + Garmin zählen einmal", () => {
  const r = need({
    acts: [
      { start: `${TODAY}T06:30`, sport: "Run", sec: 3600, km: 11, name: "Morgenlauf" },
      { start: `${TODAY}T18:00`, sport: "Run", sec: 1800, km: 5.5, name: "Abendlauf" },
    ],
    loads: [
      { id: "r1", start: `${TODAY}T06:31`, type: "running", sec: 3600, kcal: 812, hr: true },          // Zwilling des Morgenlaufs
      { id: "k1", start: `${TODAY}T12:00`, type: "strength_training", sec: 3600, kcal: 350, hr: true },  // nur Garmin
      { id: "b1", start: `${TODAY}T15:00`, type: "cycling", sec: 3600, kcal: null, hr: false },          // ohne kcal
    ],
  });
  const by = Object.fromEntries(r.training.map((t) => [t.start, t]));
  assert.equal(r.training.length, 4);
  assert.equal(by[`${TODAY}T06:30`].kcal, 812); assert.equal(by[`${TODAY}T06:30`].how, "garmin");
  near(by[`${TODAY}T18:00`].kcal, E.kcal(30, 10, KG), 1e-9, "Lauf ohne Garmin: MET 10");
  assert.equal(by[`${TODAY}T18:00`].how, "met");
  assert.equal(by[`${TODAY}T12:00`].kcal, 350);
  near(by[`${TODAY}T15:00`].kcal, E.kcal(60, 8, KG), 1e-9, "Rad ohne kcal: MET 8");
  near(r.trainingKcal, 812 + E.kcal(30, 10, KG) + 350 + E.kcal(60, 8, KG), 1e-9, "Summe");
  // Ersatzwerte je Sportart: Kraft 5 · Wintersport 8 · Sonstiges 4
  const m = need({ acts: [
    { start: `${TODAY}T09:00`, sport: "WeightTraining", sec: 3600, km: 0, name: "Gym" },
    { start: `${TODAY}T11:00`, sport: "BackcountrySki", sec: 3600, km: 8, name: "Skitour" },
    { start: `${TODAY}T16:00`, sport: "Hike", sec: 3600, km: 5, name: "Wandern" },
  ] });
  assert.deepEqual(m.training.map((t) => Math.round(t.kcal)), [E.kcal(60, 5, KG), E.kcal(60, 8, KG), E.kcal(60, 4, KG)].map(Math.round));
});

test("Einheiten, die die Seite ignoriert (Zwift-Regel der Reise), zählen nicht", () => {
  const r = need({
    ignore: zwift,
    acts: [{ start: `${TODAY}T19:00`, sport: "VirtualRide", sec: 3600, km: 30, name: "Zwift - Watopia" }],
    loads: [
      { id: "z1", start: `${TODAY}T19:00`, type: "virtual_ride", sec: 3600, kcal: 700, hr: true },
      { id: "z2", start: `${TODAY}T21:00`, type: "virtual_ride", sec: 1800, kcal: 300, hr: true },   // nur Garmin
    ],
  });
  assert.equal(r.training.length, 0);
  assert.equal(r.trainingKcal, 0);
});

test("Plan: erledigt zählt mit dem echten Wert, offen mit dem eigenen Schnitt (8 Wochen) oder Ersatzwert, ersetzt gar nicht", () => {
  const hist = [   // Rad der letzten 8 Wochen: 1.860 kcal in 180 min → 10,33 kcal/min
    { id: "h1", start: ago(10), type: "cycling", sec: 7200, kcal: 1200, hr: true },
    { id: "h2", start: ago(30), type: "cycling", sec: 3600, kcal: 660, hr: true },
    { id: "h3", start: ago(70), type: "cycling", sec: 3600, kcal: 2000, hr: true },   // älter als 8 Wochen: zählt nicht
  ];
  const r = need({
    loads: hist.concat([{ id: "k1", start: `${TODAY}T07:00`, type: "strength_training", sec: 4200, kcal: 400, hr: true }]),
    acts: [{ start: `${TODAY}T10:00`, sport: "BackcountrySki", sec: 3 * 3600, km: 12, name: "Skitour" }],
    planned: [
      { title: "Rad Zone 2", sport: "bike", min: 90 },
      { title: "Leg Day", sport: "strength", min: 70, status: "done", by: { label: "Kraft", min: 70 } },
      { title: "Lauf-Intervalle", sport: "run", min: 45, status: "replaced", by: { label: "Skitour", min: 180 } },
      { title: "Ruhetag", sport: "other", min: null, type: "rest" },
      { title: "Lauf locker", sport: "run", min: 40 },
    ],
  });
  const planned = r.training.filter((t) => t.planned);
  assert.deepEqual(planned.map((t) => t.title), ["Rad Zone 2", "Lauf locker"]);
  near(planned[0].kcal, 90 * 1860 / 180, 1e-9, "eigener Rad-Schnitt");
  assert.equal(planned[0].how, "plan");
  near(planned[1].kcal, E.kcal(40, 10, KG), 1e-9, "kein Lauf in 8 Wochen: Ersatzwert");
  assert.equal(planned[1].how, "plan-met");
  const done = r.training.filter((t) => !t.planned);
  assert.equal(done.length, 2, "Kraft (Garmin) und Skitour");
  assert.equal(done.find((t) => t.start === `${TODAY}T07:00`).kcal, 400);
  near(done.find((t) => t.start === `${TODAY}T10:00`).kcal, E.kcal(180, 8, KG), 1e-9, "Skitour zählt selbst");
  // geplantes Schwimmen: Schnitt aus den eigenen Schwimm-Schätzungen der 8 Wochen
  const s = need({
    acts: [{ start: ago(5), sport: "Swim", sec: 2700, km: 2700 / 139 / 10, name: "Schwimmen" }],
    planned: [{ title: "Schwimmen Technik", sport: "swim", min: 45 }],
  });
  near(s.training[0].kcal, E.swimKcal({ sec: 2700, km: 2700 / 139 / 10 }, KG), 1e-6, "45 min wie das letzte Schwimmen");
});

test("Reise-Gym ohne feste Dauer: typische eigene Dauer (Median 8 Wochen), sonst 60 min; Termin: nur die noch offenen Minuten", () => {
  const gymHist = [
    { id: "k1", start: ago(3), type: "strength_training", sec: 3600, kcal: 300, hr: true },
    { id: "k2", start: ago(10), type: "strength_training", sec: 4800, kcal: 420, hr: true },
  ];
  const gym = { title: "Gym: Oberkörper", sport: "strength", min: null, typical: true };
  const r = need({ loads: gymHist, planned: [gym] });
  assert.equal(r.training[0].min, 70, "Median aus 60 und 80 min");
  near(r.training[0].kcal, 70 * 720 / 140, 1e-9, "eigener Kraft-Schnitt");
  const none = need({ planned: [gym] });
  assert.equal(none.training[0].min, 60);
  near(none.training[0].kcal, E.kcal(60, 5, KG), 1e-9, "ohne Verlauf: 60 min mit MET 5");
  assert.equal(need({ planned: [{ title: "Ruhetag", sport: "strength", min: null }] }).training.length, 0, "ohne typical und ohne Minuten: nichts");
  // Termin 120 min (MET 9); 60 min sind schon gelaufen und zählen selbst → offen bleiben 60 min
  const race = { title: "Halbmarathon", sport: "event", min: 120 };
  near(need({ planned: [race] }).training[0].kcal, E.kcal(120, 9, KG), 1e-9);
  const ev = need({ planned: [race], acts: [{ start: `${TODAY}T09:00`, sport: "Run", sec: 3600, km: 12, name: "HM" }] });
  const open = ev.training.find((t) => t.planned);
  assert.equal(open.min, 60);
  near(open.kcal, E.kcal(60, 9, KG), 1e-9);
  assert.equal(need({ planned: [race], acts: [{ start: `${TODAY}T09:00`, sport: "Run", sec: 7800, km: 21, name: "HM" }] })
    .training.filter((t) => t.planned).length, 0, "Termin vorbei: keine geplante Zeile mehr");
});

test("Grundumsatz: Median der letzten 7 abgeschlossenen Tage, heute (unvollständig) zählt nicht", () => {
  const days = [1700, 1710, 1690, 1720, 1680, 1705, 1695].map((b, i) => ({ date: addD(TODAY, -(i + 1)), bmrKcal: b, activeKcal: 0 }))
    .concat([{ date: addD(TODAY, -8), bmrKcal: 2500, activeKcal: 0 }, { date: TODAY, bmrKcal: 900, activeKcal: 0 }]);
  const r = E.need({ today: TODAY, kg: KG, days, loads: [], acts: [], planned: [] });
  assert.equal(r.bmr.kcal, 1700);
  assert.equal(r.bmr.n, 7);
  assert.equal(E.need({ today: TODAY, kg: KG, days: [{ date: addD(TODAY, -1), bmrKcal: 1650, activeKcal: 0 }] }).bmr.kcal, 1650);
});

test("Alltag: Median der letzten 28 abgeschlossenen Tage von aktiv − alle Garmin-Einheiten, ohne Schwimmtage, nie unter 0", () => {
  const days = [], loads = [], acts = [];
  for (let k = 1; k <= 28; k++) {
    const date = addD(TODAY, -k);
    if (k <= 10) { days.push({ date, bmrKcal: 1700, activeKcal: 900 }); loads.push({ id: `r${k}`, start: `${date}T07:00`, type: "running", sec: 3000, kcal: 500, hr: true }); }
    else if (k === 11) { days.push({ date, bmrKcal: 1700, activeKcal: 1000 }); loads.push({ id: "z", start: `${date}T19:00`, type: "virtual_ride", sec: 3600, kcal: 600, hr: true }); }
    else if (k === 12) { days.push({ date, bmrKcal: 1700, activeKcal: 200 }); loads.push({ id: "neg", start: `${date}T07:00`, type: "running", sec: 3000, kcal: 500, hr: true }); }
    else {   // 16 Schwimmtage mit unzuverlässigen Garmin-Werten
      days.push({ date, bmrKcal: 1700, activeKcal: 2000 }); loads.push({ id: `s${k}`, start: `${date}T07:00`, type: "lap_swimming", sec: 2700, kcal: 300, hr: false });
      if (k % 2) acts.push({ start: `${date}T07:01`, sport: "Swim", sec: 2700, km: 2, name: "Schwimmen" });
    }
  }
  const r = E.need({ today: TODAY, kg: KG, days, loads, acts, planned: [], ignore: zwift });
  assert.equal(r.everyday.kcal, 400, "mit Schwimmtagen wäre es 1.700");
  assert.equal(r.everyday.n, 12);
  // Zwift (ignoriert) wird trotzdem abgezogen: 1.000 − 600 = 400, nicht 1.000
  const z = E.need({ today: TODAY, kg: KG, days: [{ date: addD(TODAY, -1), bmrKcal: 1700, activeKcal: 1000 }],
    loads: [{ id: "z", start: `${addD(TODAY, -1)}T19:00`, type: "virtual_ride", sec: 3600, kcal: 600, hr: true }], ignore: zwift });
  assert.equal(z.everyday.kcal, 400);
  // nie unter 0
  const neg = E.need({ today: TODAY, kg: KG, days: [{ date: addD(TODAY, -1), bmrKcal: 1700, activeKcal: 200 }],
    loads: [{ id: "x", start: `${addD(TODAY, -1)}T07:00`, type: "running", sec: 3000, kcal: 500, hr: true }] });
  assert.equal(neg.everyday.kcal, 0);
  // heute zählt nicht (unvollständig); ein Tag mit Einheit ohne kcal ist unbekannt und zählt auch nicht
  const t = E.need({ today: TODAY, kg: KG, days: [
    { date: TODAY, bmrKcal: 900, activeKcal: 3000 },
    { date: addD(TODAY, -1), bmrKcal: 1700, activeKcal: 900 },
    { date: addD(TODAY, -2), bmrKcal: 1700, activeKcal: 2500 },
  ], loads: [
    { id: "a", start: `${addD(TODAY, -1)}T07:00`, type: "running", sec: 3000, kcal: 500, hr: true },
    { id: "b", start: `${addD(TODAY, -2)}T07:00`, type: "running", sec: 3000, kcal: null, hr: true },
  ] });
  assert.equal(t.everyday.kcal, 400);
  assert.equal(t.everyday.n, 1);
});

test("Gewichtstrend: nur mit mindestens 6 Wiegungen in 14 Tagen, ab 0,4 kg +200, ab 0,8 kg +300, nie ein Abzug", () => {
  // Wiegungen: 7 Tage davor (−8, −10, −12) und letzte 7 Tage (heute, −2, −4), je Datum eine Zeile wie in garmin-data.js
  const w = (prev, last) => {
    const by = Object.fromEntries(baseDays().map((d) => [d.date, { ...d }]));
    const put = (date, kg) => { by[date] = { ...(by[date] || { date }), weight: kg }; };
    prev.forEach((kg, i) => put(addD(TODAY, -(8 + 2 * i)), kg));
    last.forEach((kg, i) => put(addD(TODAY, -(2 * i)), kg));
    return Object.values(by).sort((a, b) => a.date.localeCompare(b.date));
  };
  const trend = (prev, last) => E.need({ today: TODAY, kg: KG, days: w(prev, last) }).trend;
  assert.equal(trend([75, 75, 75], [74.5, 74.5, 74.5]).add, 200);
  near(trend([75, 75, 75], [74.5, 74.5, 74.5]).drop, 0.5, 1e-9);
  assert.equal(trend([75, 75.2, 74.8], [74.1, 74.2, 74.0]).add, 300);
  assert.equal(trend([75, 75, 75], [74.7, 74.7, 74.7]).add, 0, "0,3 kg reicht nicht");
  assert.equal(trend([75, 75], [74, 74, 74]).add, 0, "nur 5 Wiegungen");
  assert.equal(trend([74, 74, 74], [75, 75, 75]).add, 0, "Gewicht steigt: kein Abzug");
  const r = E.need({ today: TODAY, kg: KG, days: w([75, 75, 75], [74.5, 74.5, 74.5]) });
  assert.equal(r.total, 1700 + 200);   // Grundumsatz + Zuschlag, sonst nichts
});

test("Ergebnis = Grundumsatz + Alltag + Training + Zuschlag, auf 100 kcal gerundet; ohne Grundumsatz keine Zahl", () => {
  const days = baseDays().map((d) => ({ ...d, activeKcal: 400 }));
  const r = E.need({ today: TODAY, kg: KG, days, loads: [], acts: [], planned: [{ title: "Lauf locker", sport: "run", min: 40 }] });
  near(r.raw, 1700 + 400 + E.kcal(40, 10, KG), 1e-9, "Summe");      // 2.618 kcal
  assert.equal(r.total, 2600);
  assert.equal(E.need({ today: TODAY, kg: KG, days: days.map((d) => ({ ...d, activeKcal: 460 })) }).total, 2200);   // 2.160 → 2.200
  const none = E.need({ today: TODAY, kg: KG, days: [{ date: addD(TODAY, -1), activeKcal: 500 }], planned: [{ title: "Lauf", sport: "run", min: 40 }] });
  assert.equal(none.total, null);
  assert.equal(none.bmr.kcal, null);
  assert.equal(E.need({ today: TODAY, kg: KG, days: [] }).total, null);
});

test("Einstellungen für die Texte im Blatt: conf ergänzt fehlende Werte (Paket 8)", () => {
  assert.equal(typeof E.conf, "function");
  const d = E.conf();
  assert.deepEqual([d.everydayDays, d.rateDays, d.round, d.trend.days, d.trend.minWeighings], [28, 56, 100, 14, 6]);
  const c = E.conf({ everydayDays: 21, trend: { minWeighings: 4 } });
  assert.deepEqual([c.everydayDays, c.rateDays, c.trend.days, c.trend.minWeighings], [21, 56, 14, 4]);
  // data.js: 6 Wiegungen in 14 Tagen → der Tipp im Blatt muss das sagen, nicht „2–3× pro Woche“
  const box = { window: {} };
  require("node:vm").runInNewContext(require("node:fs").readFileSync(require("node:path").join(__dirname, "../js/data.js"), "utf8"), box);
  const t = E.conf(box.window.TRAINING.energy).trend;
  assert.deepEqual([t.minWeighings, t.days], [6, 14]);
});

console.log(`\n${n} Tests bestanden.`);
