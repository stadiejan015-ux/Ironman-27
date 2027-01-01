/* Tests für js/headline.js (Satz im Kopf von „Heute“) – Aufruf: node tests/headline.test.js */
"use strict";
const assert = require("assert");
const H = require("../js/headline.js");

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`✓ ${name}`); };
const LINE = "Noch 50 Tage bis Trainingslager · 177 bis Frankfurt";
// echte Garmin-Werte, 23.–30.12.2026
const DAYS = [["2026-12-23"], ["2026-12-24"], ["2026-12-25", 69, 9.71], ["2026-12-26", 67, 8.35], ["2026-12-27", 57, 8.5], ["2026-12-28", 52, 8.05], ["2026-12-29", 69, 8.7], ["2026-12-30", 60, 8.05]]
  .map(([date, hrv, sleepH]) => ({ date, hrv, sleepH }));
const upTo = (d) => DAYS.filter((x) => x.date <= d);
const rd = (R, level, day, more) => ({ R, level, day, fresh: true, when: "heute", ...more });
const all = (h) => `${h.strong} ${h.rest} ${h.sub}`;

test("Werte von heute: Satz nach Stufe, darunter HRV gegen den Schnitt der 7 Tage davor und der Schlaf", () => {
  // von Hand: (69 + 67 + 57 + 52) / 4 = 61,25
  assert.deepStrictEqual(H.headline({ rd: rd(80, 0, "2026-12-29"), days: upTo("2026-12-29"), line: LINE }),
    { strong: "Gut erholt.", rest: "Bereitschaft 80.", sub: "HRV 69 ms, über deinem Schnitt von 61 · 8 h 42 min Schlaf" });
  // (69 + 67 + 57 + 52 + 69) / 5 = 62,8
  assert.deepStrictEqual(H.headline({ rd: rd(8, 3, "2026-12-30"), days: upTo("2026-12-30"), line: LINE }),
    { strong: "Heute eher Pause.", rest: "Bereitschaft 8.", sub: "HRV 60 ms, unter deinem Schnitt von 63 · 8 h 3 min Schlaf" });
});

test("Nur die beste Stufe heißt „Gut erholt“", () => {
  const s = [0, 1, 2, 3].map((l) => H.headline({ rd: rd(50, l, "2026-12-30"), days: DAYS, line: LINE }).strong);
  assert.deepStrictEqual(s, ["Gut erholt.", "Ordentlich erholt.", "Noch nicht ganz erholt.", "Heute eher Pause."]);
});

test("Wert von gestern oder älter: steht da, nie „erholt“", () => {
  const g = H.headline({ rd: rd(96, 0, "2026-12-29", { fresh: false, when: "gestern" }), days: DAYS, line: LINE });
  assert.strictEqual(g.strong, "Noch kein Wert von heute.");
  assert.strictEqual(g.rest, "Bereitschaft gestern 96.");
  assert.ok(!/erholt/i.test(all(g)));
  assert.strictEqual(H.headline({ rd: rd(96, 0, "2026-12-05", { fresh: false, when: "vom 05.12." }), days: DAYS, line: LINE }).rest, "Bereitschaft am 05.12.: 96.");
});

test("Keine Garmin-Werte: steht da, der Countdown bleibt; Testansicht wie bisher", () => {
  assert.deepStrictEqual(H.headline({ rd: null, days: [], line: LINE }), { strong: "Keine Garmin-Werte.", rest: "", sub: LINE });
  assert.deepStrictEqual(H.headline({ test: true, rd: null, days: DAYS, line: LINE }), { strong: "Heute", rest: "", sub: LINE });
  assert.ok(H.headline().strong);
});

test("HRV oder Schlaf fehlen noch: wird gesagt, nichts aus dem Vortag geborgt", () => {
  const day = (x) => H.headline({ rd: rd(27, 3, "2027-01-01"), days: DAYS.concat({ date: "2027-01-01", ...x }), line: LINE }).sub;
  assert.strictEqual(day({}), "HRV und Schlaf von heute fehlen noch.");
  assert.strictEqual(day({ sleepH: 7.5 }), "7 h 30 min Schlaf · HRV von heute fehlt noch");
  assert.ok(/^HRV 62 ms.* · Schlaf von heute fehlt noch$/.test(day({ hrv: 62 })));
});

test("Zu wenige Nächte: kein Schnitt; gleicher Wert: „genau dein Schnitt“; 7,999 h werden 8 h", () => {
  assert.strictEqual(H.headline({ rd: rd(90, 0, "2026-12-26"), days: upTo("2026-12-26"), line: LINE }).sub, "HRV 67 ms · 8 h 21 min Schlaf");
  const d = ["01", "02", "03", "04"].map((x) => ({ date: `2026-12-${x}`, hrv: 60, sleepH: 7.999 }));
  assert.strictEqual(H.headline({ rd: rd(90, 0, "2026-12-04"), days: d, line: LINE }).sub, "HRV 60 ms, genau dein Schnitt · 8 h Schlaf");
});

test("Wettkampftag: der Termin statt „Heute eher Pause“", () => {
  const h = H.headline({ rd: rd(20, 3, "2026-12-30"), days: DAYS, event: "Ironman Frankfurt", line: LINE });
  assert.strictEqual(h.strong, "Heute: Ironman Frankfurt.");
  assert.strictEqual(h.rest, "Bereitschaft 20.");
});

console.log(`${passed} Tests bestanden.`);
