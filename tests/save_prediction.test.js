/* Tests für scripts/save_prediction.js (Prognose-Verlauf) – Aufruf: node tests/save_prediction.test.js */
"use strict";
const assert = require("assert");
const SP = require("../scripts/save_prediction.js");

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log("✓", name); } catch (e) { console.error("✗", name, "\n  ", e.message); process.exitCode = 1; } };
const A = { date: "2026-12-23", total: 1 }, B = { date: "2026-12-24", total: 2 }, NEW = { date: "2026-12-24", total: 3 };

test("Neuer Tag kommt dazu, derselbe Tag wird ersetzt, sortiert nach Datum", () => {
  assert.deepStrictEqual(SP.mergeHistory(JSON.stringify([B, A]), NEW).list, [A, NEW]);
  assert.deepStrictEqual(SP.mergeHistory(JSON.stringify([A]), NEW).list, [A, NEW]);
});
test("Noch kein Verlauf: beginnt mit diesem Eintrag", () => {
  assert.deepStrictEqual(SP.mergeHistory(null, NEW), { list: [NEW], error: null });
});
test("Unlesbarer Verlauf (z. B. Konflikt-Zeichen von Git): nichts überschreiben, Fehler melden", () => {
  for (const bad of ["<<<<<<< HEAD\n[]", "", "{}", "[1, 2"]) {
    const r = SP.mergeHistory(bad, NEW);
    assert.strictEqual(r.list, null, JSON.stringify(bad));
    assert.ok(r.error && r.error.length > 3 && !/\n/.test(r.error), JSON.stringify(bad));   // eine Zeile: das Strava-Update zitiert „WARNUNG“
  }
});
console.log(`\n${passed} Tests bestanden`);
