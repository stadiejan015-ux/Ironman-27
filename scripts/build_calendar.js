#!/usr/bin/env node
/*
 * Schreibt plan.ics: der Trainingsplan aus js/data.js als Kalender zum Abonnieren (iPhone, iPad, Mac).
 * Je Einheit ein ganztägiger Eintrag, dazu die Hinweise zur Vorbereitung (prep an Terminen, eve an Tests).
 * Nur Werte aus js/data.js, keine aus Strava oder Garmin: Der Kalender zeigt den Plan, nicht die Anpassung des Tages.
 * Nach jeder Änderung an js/data.js, js/plan.js oder js/fuel.js neu ausführen (tests/build_calendar.test.js prüft das).
 * Aufruf: node scripts/build_calendar.js      schreibt nur, wenn sich etwas geändert hat
 */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const PL = require("../js/plan.js");
const PR = require("../js/prediction.js");
const FU = require("../js/fuel.js");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "plan.ics");
const SITE = "https://stadiejan015-ux.github.io/Ironman-27/";
const DAY = 864e5;

function training() {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "js", "data.js"), "utf8"), ctx, { filename: "js/data.js" });
  return JSON.parse(JSON.stringify(ctx.window.TRAINING));
}

const utc = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const addDays = (iso, n) => new Date(utc(iso) + n * DAY).toISOString().slice(0, 10);
const toSec = (t) => String(t).split(":").reduce((a, x) => a * 60 + Number(x), 0);
const dur = (m) => (m >= 90 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} h` : `${m} min`);
const season = (T) => PL.withGoals(T.season, T.goals);

// Zahlen für die Texte wie auf der Seite (js/app.js): FTP und CSS aus dem neuesten Test, Marathon-Tempo aus dem Ziel
function zones(T) {
  const last = "9999-12-31", ftp = PR.currentFtp({ tests: T.prediction.bike.ftpTests, fallback: T.prediction.fallback.ftp, date: last });
  const css = PR.currentCss({ tests: T.prediction.swim.cssTests, date: last });
  return { ...T.zones, ftp: ftp.ftp, ...(css ? { css: css.sec } : {}), im: PR.racePower(ftp.ftp, T.prediction.bike), rp: toSec(T.goals.run) / T.prediction.run.distanceKm };
}

// Alle Einträge, nach Tag sortiert: { date, kind: "session" | "prep", sport, min, summary, description }
function entries(T) {
  const S = season(T), z = zones(T), out = [];
  const first = S.weekFrom, last = S.phases[S.phases.length - 1].to;
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const p = PL.dayPlan(S, d);
    p.sessions.forEach((s, i) => {
      const event = s.sport === "event", fuel = FU.fuelFor(s, T.fuel);
      const hint = !event ? null : p.event && p.event.type === "main" ? "Zwischenzeiten, Mengen und Packliste: Tab Plan, „Rennplan“." : "Packliste: Tab Plan, „Rennplan“.";
      out.push({
        date: d, kind: "session", sport: s.sport, min: s.min || 0,
        summary: event || !(s.min > 0) ? s.title : `${s.title} · ${dur(s.min)}`,
        description: [PL.fill(s.detail || "", z), i === 0 ? p.note : null, fuel && fuel.text, hint].filter(Boolean).join("\n\n"),
      });
    });
  }
  const prep = (date, summary, text) => out.push({ date, kind: "prep", sport: null, min: 0, summary, description: text });
  for (const e of S.events) if (e && e.date) for (const [n, text] of e.prep || []) prep(addDays(e.date, -n), `Vorbereitung: ${e.name.split(",")[0]} in ${n === 1 ? "1 Tag" : `${n} Tagen`}`, text);
  for (const t of S.tests || []) if (t && t.eve) prep(addDays(t.date, -1), `Morgen: ${t.title}`, t.eve);
  return out.map((e, i) => [e, i]).sort(([a, i], [b, j]) => a.date.localeCompare(b.date) || (a.kind === b.kind ? 0 : a.kind === "session" ? -1 : 1) || i - j).map(([e]) => e);
}

const escapeText = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
// Lange Zeilen umbrechen: höchstens 75 Bytes, nie mitten in einem Zeichen, Fortsetzung mit Leerzeichen
function fold(line) {
  const out = [];
  let cur = "", size = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (size + b > 75) { out.push(cur); cur = " "; size = 1; }
    cur += ch; size += b;
  }
  return out.concat(cur).join("\r\n");
}

function toIcs(list, stamp) {
  const n = {}, day = (iso) => iso.replace(/-/g, "");
  const events = list.flatMap((e) => {
    const k = `${day(e.date)}-${e.kind}`; n[k] = (n[k] || 0) + 1;
    return ["BEGIN:VEVENT", `UID:${k}-${n[k]}@ironman-27`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${day(addDays(e.date, 1))}`,
      `SUMMARY:${escapeText(e.summary)}`, `DESCRIPTION:${escapeText(e.description)}`, `URL:${SITE}#heute`, "TRANSP:TRANSPARENT", "END:VEVENT"];
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ironman-27//Trainingsplan//DE", "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:Ironman-Plan", "NAME:Ironman-Plan", "X-APPLE-CALENDAR-COLOR:#FF3B30",
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H", "X-PUBLISHED-TTL:PT12H", ...events, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}

function main() {
  const list = entries(training()), plain = (s) => s.replace(/^DTSTAMP:.*$/gm, "");
  const next = toIcs(list, `${new Date().toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`);
  if (fs.existsSync(OUT) && plain(fs.readFileSync(OUT, "utf8")) === plain(next)) { console.log(`plan.ics ist aktuell (${list.length} Einträge)`); return; }
  fs.writeFileSync(OUT, next);
  console.log(`plan.ics geschrieben: ${list.length} Einträge, ${Math.round(Buffer.byteLength(next) / 1024)} KB`);
}

if (require.main === module) main();
module.exports = { training, season, zones, entries, escapeText, fold, toIcs };
