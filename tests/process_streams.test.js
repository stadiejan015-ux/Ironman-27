/* Tests für scripts/process_streams.js (Aufräumen von Zone-2-Einträgen) – ausführen mit: node tests/process_streams.test.js */
"use strict";
const assert = require("node:assert/strict");
const PS = require("../scripts/process_streams.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };

const z = (id, date, sport, name = "x") => ({ id, date, sport, name, km: 10, sec: 1800 });
const ENTRIES = [
  z("1", "2026-11-25T07:00", "Run", "Morgenlauf"),
  z("2", "2026-12-02T18:21", "VirtualRide", "Zwift - Watopia"),
  z("3", "2026-12-04T17:11", "VirtualRide", "Zwift - Big Ring"),
  { ...z("4", "2026-12-03T06:30", "Run", "Laufband"), status: { all: "keine Streams (manuell erfasst)" } },
];
const ROWS = [
  ["2026-12-05T09:04", "WeightTraining", "Push", 0, 3733, 0],
  ["2026-12-04T17:11", "VirtualRide", "Zwift - Big Ring", 49.38, 5583, 270, "31,8 km/h"],
  ["2026-11-25T07:00", "Run", "Morgenlauf", 10, 3000, 20],
];

test("Zone-2-Einträge ohne passende Einheit fliegen raus", () => {
  const r = PS.pruneOrphans(ENTRIES, ROWS);
  assert.deepEqual(r.kept.map((a) => a.id), ["1", "3"]);
  assert.deepEqual(r.removed.map((a) => a.id), ["2", "4"]);     // gelöschte Fahrt und Eintrag ohne Stream
  assert.equal(r.warning, null);
});

test("Passend heißt: gleiche Startminute und gleiche Sportart", () => {
  // Sportart auf Strava geändert (Ride → VirtualRide): alter Eintrag passt nicht mehr
  const r = PS.pruneOrphans([z("5", "2026-12-04T17:11", "Ride")], ROWS);
  assert.deepEqual(r.removed.map((a) => a.id), ["5"]);
  // Sekunden in der Startzeit stören nicht
  const s = PS.pruneOrphans([z("6", "2026-11-25T07:00:41", "Run")], ROWS);
  assert.deepEqual(s.kept.map((a) => a.id), ["6"]);
});

test("Ohne Strava-Liste wird nichts gelöscht", () => {
  for (const rows of [[], null, undefined]) {
    const r = PS.pruneOrphans(ENTRIES, rows);
    assert.equal(r.kept.length, ENTRIES.length);
    assert.deepEqual(r.removed, []);
    assert.match(r.warning, /nichts entfernt/);
  }
});

test("Strava-Liste aus js/strava-data.js lesen", () => {
  const rows = PS.stravaRows('/* x */\nwindow.STRAVA = {"snapshotDate":"2026-12-05","activities":[["2026-12-05T09:04","Run","a",1,2,3]]};\n');
  assert.deepEqual(rows, [["2026-12-05T09:04", "Run", "a", 1, 2, 3]]);
  assert.equal(PS.stravaRows("kaputt"), null);
});

console.log(`\n${n} Tests bestanden.`);
