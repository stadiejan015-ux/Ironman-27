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

test("Puls-Zonen geändert: Warnung, bis alle alten Einheiten neu gerechnet sind", () => {
  const OLD = [[0, 129], [130, 152], [153, 175], [176, 200], [201, null]], NEW = [[0, 134], [135, 155], [156, 175], [176, 200], [201, null]];
  const acts = [{ id: "1", zoneSec: [1, 2, 3, 4, 5] }, { id: "2", zoneSec: [1, 2, 3, 4, 5] }, { id: "3", status: { all: "kein Stream" } }];
  // gleich geblieben oder noch keine Daten: Zonen wie eingestellt, keine Warnung
  assert.deepEqual(PS.zoneState({ zones: OLD, activities: acts }, OLD, new Set()), { zones: OLD, warning: null });
  assert.deepEqual(PS.zoneState({ activities: acts }, NEW, new Set()), { zones: NEW, warning: null });
  assert.deepEqual(PS.zoneState({ zones: OLD, activities: [] }, NEW, new Set()), { zones: NEW, warning: null });
  // geändert: die Datei behält die alten Zonen, damit die Warnung bei jedem Lauf wiederkommt
  const r = PS.zoneState({ zones: OLD, activities: acts }, NEW, new Set(["2"]));
  assert.deepEqual(r.zones, OLD);
  assert.match(r.warning, /Puls-Zonen/);
  assert.match(r.warning, /130–152/);
  assert.match(r.warning, /135–155/);
  // alle Einheiten mit Zonen-Zeiten in diesem Lauf neu gerechnet: erledigt
  assert.deepEqual(PS.zoneState({ zones: OLD, activities: acts }, NEW, new Set(["1", "2"])), { zones: NEW, warning: null });
});

test("Umbenanntes Feld in der Strava-Antwort: nicht auswerten, sondern melden", () => {
  const ok = { time: [0, 1], heart_rate: [95, 96], velocity_smooth: [0, 3], moving: [false, true], cadence: [0, 80], cadence_unit: "steps/min" };
  const { heart_rate, ...ohnePuls } = ok;
  assert.equal(PS.renamed(ok), null);
  assert.equal(PS.renamed(ohnePuls), null, "ohne Pulsgurt gelaufen");
  assert.equal(PS.renamed({ ...ok, neues_feld: [1] }), null, "neues Feld, aber nichts fehlt");
  assert.match(PS.renamed({ ...ohnePuls, heartrate: heart_rate }), /ohne heart_rate, dafür mit heartrate/);
});

console.log(`\n${n} Tests bestanden.`);
