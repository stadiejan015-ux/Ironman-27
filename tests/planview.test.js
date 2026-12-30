/* Tests für js/planview.js (Wochenplan und „Alle Wochen“ als HTML) – ausführen mit: node tests/planview.test.js */
"use strict";
const assert = require("node:assert/strict");
const PV = require("../js/planview.js");
const PL = require("../js/plan.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };
const T = require("./stand.js").stand();
const SEASON = PL.withGoals(T.season, T.goals);
const st = (start, sport, min) => ({ start, sport, sec: min * 60, src: "strava" });
// Bausteine der Seite, für den Test so einfach wie möglich
const ui = { icon: (c) => `[${c}]`, chev: "›", check: "✓", tile: (o) => `<t>${o.label} ${o.value}</t>`, detail: (s) => `<p>${s.detail || ""}</p>` };
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const week = (date, opts = {}) => PL.weekPlan(SEASON, date, opts);

test("Tag in einer Zeile: Titel und Gesamtdauer (für „Morgen“)", () => {
  const d = PV.daySummary(PL.dayPlan(SEASON, "2027-01-19"));
  assert.deepEqual([d.title, d.min], ["Schwimmen locker + Rad Zone 2", PL.dayPlan(SEASON, "2027-01-19").sessions.reduce((a, s) => a + s.min, 0)]);
  assert.equal(PV.daySummary(PL.dayPlan(SEASON, "2027-06-27")).title, "Ironman Frankfurt");
  assert.deepEqual(PV.daySummary(PL.dayPlan(SEASON, "2027-04-25")), { title: "Erholung", min: null, n: 1 });
  assert.equal(PV.daySummary(PL.dayPlan(SEASON, "2026-12-26")), null, "Reise: kein Plan");
  assert.equal(PV.daySummary(PL.dayPlan(SEASON, "2027-07-01")), null, "nach der Saison");
});

test("Erholung und Ruhetag: „kein Training“ statt dreimal dasselbe Wort", () => {
  assert.equal(PV.kindWord({ title: "Erholung", type: "rest" }), "kein Training");
  assert.equal(PV.sessionLine({ title: "Ruhetag", type: "rest", changed: "Erholung hat Vorrang" }, ui), "kein Training, angepasst");
  assert.match(text(PV.weekHtml(week("2027-04-25"), ui, { today: "2027-04-20" })), /Sonntag 25\.04\.[^A-Z]*\[other\] Erholung kein Training/);
});

test("Wochenplan: Kopf mit Phase, Soll und bisher; 7 Tage; heute markiert; Status in Worten", () => {
  const acts = [st("2027-03-08T07:00", "Run", 60), st("2027-03-09T18:00", "Ride", 100), st("2027-03-10T18:00", "WeightTraining", 70)];
  const html = PV.weekHtml(week("2027-03-10", { acts, today: "2027-03-10" }), ui, { today: "2027-03-10", prev: "2027-03-01", next: "2027-03-15", actual: 3.8 });
  const t = text(html);
  assert.match(t, /08\.03\. – 14\.03\./); assert.match(t, /Aufbau/); assert.match(t, /Soll 17,5 h/); assert.match(t, /bisher 3,8 h/); assert.match(t, /Diese Woche/);
  for (const d of ["Montag 08.03.", "Mittwoch 10.03.", "Sonntag 14.03."]) assert.ok(t.includes(d), `${d} fehlt: ${t}`);
  assert.equal((html.match(/class="wp-day/g) || []).length, 7);
  assert.equal((t.match(/heute/g) || []).length, 1);
  assert.match(t, /Lauf locker · \d+ min ✓ erledigt · Lauf 60 min/);
  assert.match(t, /Schwimmen Serie · \d+ min nicht gemacht/);
  assert.match(t, /Leg Day · 70 min ✓ am Mi erledigt · Kraft 70 min/, "Tage getauscht");
  assert.match(html, /data-wp-go="2027-03-01"/); assert.match(html, /data-wp-go="2027-03-15"/);
});

test("Wochenplan: erste und letzte Woche ohne Pfeil weiter, Erholungswoche, Termin, Hinweis zum Tag", () => {
  const first = PV.weekHtml(week("2027-01-12"), ui, { today: "2026-12-25", prev: null, next: "2027-01-18" });
  assert.match(first, /aria-label="Woche davor" disabled/); assert.ok(!/aria-label="Woche danach" disabled/.test(first));
  assert.match(text(first), /in 3 Wochen/); assert.match(text(first), /Freitag 15\.01\.[^·]*Ruhetag/); assert.match(text(first), /Montag 11\.01\. 30 min \[run\] Lauf locker/);
  assert.match(text(PV.weekHtml(week("2027-03-29"), ui, { today: "2027-03-29" })), /Erholungswoche/);
  // vergangene Woche: „gemacht“ wie in „Alle Wochen“; am Sonntag der Woche noch „bisher“
  const done = (today) => text(PV.weekHtml(week("2027-03-08"), ui, { today, actual: 9.2 }));
  assert.match(done("2027-03-15"), /Soll 17,5 h · gemacht 9,2 h/); assert.ok(!/bisher/.test(done("2027-03-15")));
  assert.match(done("2027-03-14"), /bisher 9,2 h/);
  const race = text(PV.weekHtml(week("2027-04-19"), ui, { today: "2027-04-12" }));
  assert.match(race, /Nächste Woche/); assert.match(race, /Konstanzer Triathlon/); assert.match(race, /Kein Leg Day: noch 4 Tage|Keine Kraft mehr: noch 2 Tage/);
  // ohne Soll (Reise): kein erfundenes Wochenziel
  assert.ok(!/Soll/.test(text(PV.weekHtml(week("2026-12-21"), ui, { today: "2026-12-25" }))));
});

test("Alle Wochen: je Phase eine Gruppe, Soll und lange Einheiten, Link zur Woche, Ist für vergangene Wochen", () => {
  const all = PL.seasonWeeks(SEASON, SEASON.weekFrom);
  const html = PV.weeksHtml(all, ui, { today: "2027-02-03", href: (m) => `#x-${m}`, actual: (m) => (m === "2027-01-25" ? 11.2 : 0) });
  const t = text(html);
  assert.equal((html.match(/href="#x-/g) || []).length, 24);
  for (const p of ["Wiedereinstieg", "Grundlage", "Aufbau", "Wettkampf", "Reise (Mai)", "Rennspezifisch", "Taper & Rennen"]) assert.ok(t.replace(/&amp;/g, "&").includes(p), `${p} fehlt`);
  assert.match(t, /12\.04\. – 18\.04\. langer Lauf 2:45 h, lange Fahrt 5:30 h 25 h/);
  assert.match(t, /01\.02\. – 07\.02\. diese Woche/); assert.match(t, /25\.01\. – 31\.01\. gemacht 11,2 h/);
  assert.match(t, /Erholungswoche/); assert.match(t, /Ironman Frankfurt/);
});

test("Fremder Text wird maskiert", () => {
  const w1 = { monday: "2027-01-18", sunday: "2027-01-24", phases: [{ name: "<b>x</b>" }], deload: false, event: null, targets: null, days: [{ date: "2027-01-18", when: "future", kind: "plan", phase: null, note: "a < b", sessions: [{ sport: "run", title: "<i>Lauf</i>", min: 30, type: "easy", detail: "" }] }] };
  const html = PV.weekHtml(w1, ui, { today: "2027-01-18" });
  assert.ok(!html.includes("<b>x</b>") && !html.includes("<i>Lauf</i>") && html.includes("a &lt; b"), html);
});

console.log(`\n${n} Tests bestanden.`);
