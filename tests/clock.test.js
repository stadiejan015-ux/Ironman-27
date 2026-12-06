/* Tests für js/clock.js (Test-Datum per ?heute=JJJJ-MM-TT) – ausführen mit: node tests/clock.test.js */
"use strict";
const assert = require("node:assert/strict");
const CL = require("../js/clock.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };

test("Gültiges Test-Datum: Testansicht, Uhrzeit 09:00 Ortszeit, Streifen mit Wochentag", () => {
  const c = CL.create("?heute=2027-02-22");
  assert.equal(c.test, true); assert.equal(c.valid, true); assert.equal(c.ymd, "2027-02-22");
  const d = c.now();
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()], [2027, 1, 22, 9, 0, 0]);
  assert.equal(c.banner, "Testansicht: Mo., 22.02.2027");
  // jedes Mal ein neues Datum (wer es verändert, ändert nicht die Uhr)
  d.setDate(1);
  assert.equal(c.now().getDate(), 22);
  // Sommerzeit: 27.06. ebenfalls 09:00
  assert.equal(CL.create("?heute=2027-06-27").now().getHours(), 9);
  assert.equal(CL.create("?heute=2027-06-27").banner, "Testansicht: So., 27.06.2027");
  assert.equal(CL.create("?x=1&heute=2027-01-12").banner, "Testansicht: Di., 12.01.2027");
});

test("Ungültiges Test-Datum: Streifen „Test-Datum ungültig“, sonst normale Uhr", () => {
  for (const q of ["?heute=2027-02-30", "?heute=22.02.2027", "?heute=2027-2-22", "?heute=", "?heute=morgen", "?heute=2027-13-01", "?heute=2027-02-22x"]) {
    const c = CL.create(q);
    assert.equal(c.test, false, q); assert.equal(c.valid, false, q);
    assert.equal(c.banner, "Test-Datum ungültig", q);
    assert.ok(Math.abs(c.now() - Date.now()) < 5000, `${q}: echte Uhr`);
  }
});

test("Ohne Parameter: alles normal", () => {
  for (const q of ["", "?", "?v=123", undefined, null]) {
    const c = CL.create(q);
    assert.equal(c.test, false); assert.equal(c.valid, true); assert.equal(c.banner, null);
    assert.ok(Math.abs(c.now() - Date.now()) < 5000);
  }
});

test("„Beenden“: gleiche Seite und gleicher Tab, nur ohne heute=", () => {
  assert.equal(CL.exitUrl({ pathname: "/Ironman-27/", search: "?heute=2027-02-22", hash: "#heute" }), "/Ironman-27/#heute");
  assert.equal(CL.exitUrl({ pathname: "/Ironman-27/", search: "?heute=2027-02-22", hash: "" }), "/Ironman-27/");
  assert.equal(CL.exitUrl({ pathname: "/p/index.html", search: "?a=1&heute=x&b=2", hash: "#plan-phasen" }), "/p/index.html?a=1&b=2#plan-phasen");
});

test("Tag als JJJJ-MM-TT für den Vergleich „bis heute“", () => {
  assert.equal(CL.ymd(new Date(2027, 0, 5, 23, 59)), "2027-01-05");
  assert.equal(CL.ymd(new Date(2027, 11, 31, 0, 0)), "2027-12-31");
});

console.log(`\n${n} Tests bestanden.`);
