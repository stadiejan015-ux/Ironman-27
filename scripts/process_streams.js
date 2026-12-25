#!/usr/bin/env node
/*
 * Berechnet Zone-2-Kennzahlen aus Strava-Streams und speichert NUR die Kennzahlen
 * in data/z2-metrics.json (rohe Streams kommen nie ins Repo – das Repo ist öffentlich).
 *
 * Aufruf: node scripts/process_streams.js [<jobs.json>] [--force]
 *   jobs.json = [{ "id": "123", "file": "/pfad/zur/stream-antwort.txt",
 *                  "meta": { "date": "2026-11-03T18:55", "sport": "Run", "name": "…",
 *                            "km": 5.1, "sec": 1500, "elev": 0, "trainer": false } }, …]
 *   Statt "file" geht auch "skip": "Grund" (z. B. wenn kein Stream verfügbar ist).
 * Bereits verarbeitete IDs werden übersprungen (Cache), außer mit --force.
 * Bei jedem Lauf (auch ohne jobs.json) fliegen Einträge raus, zu denen es in
 * js/strava-data.js keine Einheit mehr gibt (Startzeit + Sportart), z. B. weil
 * sie auf Strava gelöscht wurde. Ist js/strava-data.js leer oder unlesbar, bleibt alles stehen.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "data", "z2-metrics.json");
const STRAVA = path.join(ROOT, "js", "strava-data.js");

/** Aktivitäten-Zeilen aus dem Text von js/strava-data.js, oder null, wenn er nicht lesbar ist. */
function stravaRows(text) {
  try {
    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(text, ctx);
    const rows = ctx.window.STRAVA && ctx.window.STRAVA.activities;
    return Array.isArray(rows) ? JSON.parse(JSON.stringify(rows)) : null;   // als gewöhnliche Arrays
  } catch (e) {
    return null;
  }
}

/** Teilt Zone-2-Einträge in kept/removed: passend ist eine Einheit mit gleicher Startminute und Sportart. */
function pruneOrphans(entries, rows) {
  if (!Array.isArray(rows) || !rows.length) {
    return { kept: entries.slice(), removed: [], warning: "keine Strava-Einheiten gefunden – nichts entfernt" };
  }
  const key = (date, sport) => String(date).slice(0, 16) + "|" + sport;
  const have = new Set(rows.map((r) => key(r[0], r[1])));
  const kept = [], removed = [];
  for (const a of entries) (have.has(key(a.date, a.sport)) ? kept : removed).push(a);
  return { kept, removed, warning: null };
}

// Puls-Zonen, mit denen die Zeiten je Zone in der Datei gerechnet sind. Ändern sie sich in js/data.js, behält die Datei die
// alten Zonen und warnt bei jedem Lauf, bis alle Einheiten in einem Lauf neu gerechnet sind (jobs.json mit allen, --force).
function zoneState(db, zones, fresh) {
  const same = JSON.stringify(db.zones) === JSON.stringify(zones);
  const old = (db.activities || []).filter((a) => a.zoneSec && !fresh.has(String(a.id)));
  if (!db.zones || same || !old.length) return { zones, warning: null };
  const z2 = (z) => (z && z[1] ? z[1].join("–") : "?");
  return { zones: db.zones, warning: `Puls-Zonen in js/data.js geändert (Zone 2 früher ${z2(db.zones)}, jetzt ${z2(zones)}). Die Zone-2-Auswertung älterer Einheiten rechnet noch mit den alten. Bitte Claude Code sagen: „Zone-2-Daten mit den neuen Zonen neu berechnen“.` };
}

// Hat Strava ein Feld umbenannt, fehlt ein wichtiges und ein unbekanntes ist da. Dann nicht auswerten: Gespeicherte Einheiten
// werden nicht noch einmal gerechnet, ein falsches Ergebnis (z. B. „ohne Puls“) bliebe für immer stehen.
const CORE = ["time", "heart_rate", "velocity_smooth", "moving"];
const KNOWN = [...CORE, "watts", "cadence", "cadence_unit", "distance", "altitude", "grade_smooth", "temp", "location"];
function renamed(streams) {
  const keys = Object.keys(streams || {}), gone = CORE.filter((k) => !keys.includes(k)), extra = keys.filter((k) => !KNOWN.includes(k));
  return gone.length && extra.length ? `Strava-Antwort ohne ${gone.join(", ")}, dafür mit ${extra.join(", ")}. Vermutlich heißt ein Feld jetzt anders: scripts/process_streams.js anpassen.` : null;
}

function main() {
  const Z2 = require("../js/z2.js");
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const jobsFile = args.find((a) => !a.startsWith("--"));

  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js/data.js"), "utf8"), ctx);
  const T = ctx.window.TRAINING;

  let db = { updated: null, activities: [] };
  if (fs.existsSync(OUT)) db = JSON.parse(fs.readFileSync(OUT, "utf8"));
  const byId = new Map(db.activities.map((a) => [String(a.id), a]));

  const jobs = jobsFile ? JSON.parse(fs.readFileSync(jobsFile, "utf8")) : [];
  let done = 0, skipped = 0, cached = 0;
  const fresh = new Set();   // in diesem Lauf mit den aktuellen Puls-Zonen gerechnet
  for (const job of jobs) {
    const id = String(job.id);
    if (byId.has(id) && !force) { cached++; continue; }
    const meta = { id, ...job.meta };
    if (job.skip || !job.file) {
      byId.set(id, { id, date: String(meta.date).slice(0, 16), sport: meta.sport, name: meta.name, km: meta.km, sec: meta.sec, elev: meta.elev, status: { all: job.skip || "kein Stream" } });
      skipped++; continue;
    }
    let streams;
    try {
      const raw = JSON.parse(fs.readFileSync(job.file, "utf8"));
      streams = raw.streams || raw; // Strava-MCP liefert ein flaches Objekt { time: [...], heart_rate: [...], … }
      for (const k of Object.keys(streams)) if (streams[k] && streams[k].data) streams[k] = streams[k].data;
    } catch (e) {
      console.error(`! ${id}: Stream-Datei unlesbar (${e.message}) – übersprungen, wird beim nächsten Lauf erneut versucht`);
      continue;
    }
    const odd = renamed(streams);
    if (odd) { console.log(`WARNUNG: ${id} nicht ausgewertet. ${odd}`); continue; }
    byId.set(id, Z2.analyzeActivity(meta, streams, T.z2, T.zones.hr));
    fresh.add(id);
    done++;
  }

  // Einträge ohne passende Einheit in js/strava-data.js entfernen (auf Strava gelöscht oder Sportart geändert)
  const rows = fs.existsSync(STRAVA) ? stravaRows(fs.readFileSync(STRAVA, "utf8")) : null;
  const pr = pruneOrphans([...byId.values()], rows);
  if (pr.warning) console.log(`WARNUNG: ${pr.warning}`);
  for (const a of pr.removed) console.log(`entfernt (keine Einheit in strava-data.js): ${String(a.date).slice(0, 16).replace("T", " ")} · ${a.sport} · ${a.name}`);

  db.activities = pr.kept.sort((a, b) => a.date.localeCompare(b.date));
  db.updated = new Date().toISOString().slice(0, 16) + "Z";
  const zs = zoneState(db, T.zones.hr, fresh);
  if (zs.warning) console.log(`WARNUNG: ${zs.warning}`);
  db.zones = zs.zones;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, '{\n  "updated": ' + JSON.stringify(db.updated) + ',\n  "zones": ' + JSON.stringify(db.zones)
    + ',\n  "activities": [\n' + db.activities.map((a) => "    " + JSON.stringify(a)).join(",\n") + "\n  ]\n}\n");
  console.log(`z2-metrics.json: ${done} neu berechnet, ${skipped} übersprungen, ${cached} schon im Cache, ${pr.removed.length} entfernt – ${db.activities.length} Aktivitäten gesamt`);
}

if (require.main === module) main();
module.exports = { pruneOrphans, stravaRows, zoneState, renamed };
