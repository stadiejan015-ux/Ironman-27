/* Tests für scripts/build_calendar.js und plan.ics (Plan als Kalender-Abo) – Aufruf: node tests/build_calendar.test.js */
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const B = require("../scripts/build_calendar.js");
const PL = require("../js/plan.js");

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log("✓", name); } catch (e) { console.error("✗", name, "\n  ", e.message); process.exitCode = 1; } };

const T = B.training(), LIST = B.entries(T), on = (d) => LIST.filter((e) => e.date === d);
const ICS = B.toIcs(LIST, "20270101T000000Z");
const unfold = (s) => s.replace(/\r\n[ \t]/g, "");
const noStamp = (s) => s.replace(/^DTSTAMP:.*$/gm, "");

test("Einträge je Tag wie im Plan: Titel und Dauer", () => {
  const sum = (d) => on(d).filter((e) => e.kind === "session").map((e) => e.summary);
  assert.deepStrictEqual(sum("2027-01-12"), ["Schwimmen Technik · 40 min", "Oberkörper · 50 min"]);
  assert.deepStrictEqual(sum("2027-01-15"), ["Ruhetag"]);
  assert.deepStrictEqual(sum("2027-01-20"), ["Lauf locker · 30 min", "Rad Zone 2 · 35 min"]);
  assert.deepStrictEqual(sum("2027-01-27"), ["Lauf locker · 35 min", "FTP-Test · 60 min"]);
  assert.deepStrictEqual(sum("2027-04-24"), ["Konstanzer Triathlon, Sprint"]);
  assert.deepStrictEqual(sum("2027-06-27"), ["Ironman Frankfurt"]);
  assert.deepStrictEqual(sum("2027-01-05"), []);                                          // frei nach Gefühl: kein Plan
  assert.deepStrictEqual(LIST.filter((e) => e.date < "2027-01-11" && e.kind === "session"), []);
  assert.deepStrictEqual(sum("2027-04-25"), ["Erholung"]);
  for (let d = "2027-01-11"; d <= "2027-06-27"; d = new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10)) assert.ok(sum(d).length, `${d}: kein Eintrag`);
  assert.deepStrictEqual(on("2027-06-28"), []);
  // Minuten der Einheiten in einer Woche = Soll der Woche (2. Weg: Plan.weekTargets)
  const S = B.season(T), min = LIST.filter((e) => e.kind === "session" && e.date >= "2027-02-01" && e.date <= "2027-02-07").reduce((a, e) => a + e.min, 0);
  assert.ok(Math.abs(min / 60 - PL.weekTargets(S, "2027-02-01").total) < 0.01, `${min / 60}`);
});

test("Texte: Zahlen eingesetzt, Verpflegung bei langen Einheiten, Vorbereitung als eigener Eintrag", () => {
  for (const e of LIST) {
    assert.ok(!/[{}]|undefined|NaN|null/.test(e.summary + e.description), `${e.date} ${e.summary}: ${e.description}`);
    assert.ok(e.summary.length > 3 && e.description.length > 10, `${e.date} ${e.summary}`);
  }
  const ride = LIST.find((e) => e.sport === "bike" && e.min >= 180);
  assert.match(ride.description, /g Kohlenhydrate pro Stunde/);
  assert.match(on("2027-06-13").find((e) => e.kind === "prep").description, /nichts Neues/);   // 14 Tage vor dem Ironman
  assert.match(on("2027-06-27")[0].description, /Rennplan/);
  assert.ok(!/zusammen etwa/.test(on("2027-06-27")[0].description), "Mengen je Abschnitt stehen im Rennplan");
  assert.match(on("2027-01-26").find((e) => e.kind === "prep").summary, /FTP-Test/);             // Abend vor dem Test
  for (const land of ["Thailand", "Bali", "Indonesien", "Malaysia", "Vietnam", "Mallorca", "Spanien"]) assert.ok(!ICS.includes(land), land);
});

test("Kalenderdatei nach RFC 5545: Zeilenende CRLF, höchstens 75 Bytes, ganztägig, eindeutige UID", () => {
  assert.ok(ICS.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n") && ICS.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(ICS), "nur CRLF");
  for (const l of ICS.split("\r\n")) assert.ok(Buffer.byteLength(l) <= 75, `${Buffer.byteLength(l)} Bytes: ${l}`);
  const text = unfold(ICS), ev = text.split("BEGIN:VEVENT").slice(1);
  assert.strictEqual(ev.length, LIST.length);
  const uid = ev.map((e) => /\r\nUID:(.*)\r\n/.exec(e)[1]);
  assert.strictEqual(new Set(uid).size, uid.length);
  const one = ev.find((e) => e.includes("SUMMARY:FTP-Test · 60 min"));
  assert.match(one, /DTSTART;VALUE=DATE:20270127\r\nDTEND;VALUE=DATE:20270128\r\n/);
  assert.match(one, /TRANSP:TRANSPARENT/);
  // Komma, Strichpunkt und Zeilenumbruch maskiert
  assert.strictEqual(B.escapeText("a, b; c\\d\ne"), "a\\, b\\; c\\\\d\\ne");
  assert.ok(text.includes("SUMMARY:Konstanzer Triathlon\\, Sprint"));
});

test("plan.ics ist aktuell (sonst: node scripts/build_calendar.js)", () => {
  const file = path.join(__dirname, "..", "plan.ics");
  assert.ok(fs.existsSync(file), "plan.ics fehlt");
  assert.ok(noStamp(fs.readFileSync(file, "utf8")) === noStamp(ICS), "plan.ics passt nicht zu js/data.js – node scripts/build_calendar.js ausführen");
});

console.log(`\n${passed} Tests bestanden`);
