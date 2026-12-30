/* Tests für js/phases.js – ausführen mit: node tests/phases.test.js */
"use strict";
const assert = require("node:assert/strict");
const P = require("../js/phases.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const last = (p) => ymd(new Date(p.end.getFullYear(), p.end.getMonth(), p.end.getDate() - 1));   // letzter Tag (end ist exklusiv)
const table = (r) => r.phases.map((p) => `${p.short} ${ymd(p.start)}–${last(p)}`);
const RACE = "2027-06-27", START = "2026-06-27";
const FLEX = { active: true, from: "2026-10-27", until: "2027-01-10", label: "Gym-Block & Reisen" };
const d = (s) => new Date(...s.split("-").map((x, i) => (i === 1 ? +x - 1 : +x)));

// lückenlos, ohne Überschneidung, vom Anmeldetag bis einschließlich Renntag
function contiguous(r) {
  const ps = r.phases;
  assert.equal(ymd(ps[0].start), START);
  for (let i = 1; i < ps.length; i++) assert.equal(ps[i].start.getTime(), ps[i - 1].end.getTime(), `Lücke/Überschneidung vor ${ps[i].short}`);
  assert.equal(last(ps[ps.length - 1]), RACE);
  ps.forEach((p) => assert.ok(p.end > p.start, `${p.short} leer`));
}

test("Ohne Flex: Phasen wie bisher rückwärts vom Renntag, aber im Montags-Raster", () => {
  const r = P.buildPhases({ race: RACE, planStart: START });
  assert.deepEqual(table(r), [
    "Einstieg 2026-06-27–2026-09-06", "Grundlage 1 2026-09-07–2026-12-13", "Grundlage 2 2026-12-14–2027-02-07",
    "Aufbau 1 2027-02-08–2027-04-04", "Aufbau 2 2027-04-05–2027-05-23", "Peak 2027-05-24–2027-06-13", "Taper 2027-06-14–2027-06-27",
  ]);
  contiguous(r);
  r.phases.slice(1).forEach((p) => assert.equal(p.start.getDay(), 1, `${p.short} beginnt nicht am Montag`));
  assert.equal(r.warning, null);
  // flex.active false oder ohne from → genauso
  assert.deepEqual(table(P.buildPhases({ race: RACE, planStart: START, flex: { ...FLEX, active: false } })), table(r));
  assert.deepEqual(table(P.buildPhases({ race: RACE, planStart: START, flex: { ...FLEX, from: null } })), table(r));
});

test("Mit Flex: Grundlage 1 endet vor Flex, danach Wiedereinstieg, Grundlage 2, Aufbau 1, Aufbau 2 (Rest), Peak, Taper", () => {
  const r = P.buildPhases({ race: RACE, planStart: START, flex: FLEX });
  assert.deepEqual(table(r), [
    "Einstieg 2026-06-27–2026-09-06", "Grundlage 1 2026-09-07–2026-10-26", "Flex 2026-10-27–2027-01-10",
    "Wiedereinstieg 2027-01-11–2027-01-24", "Grundlage 2 2027-01-25–2027-03-07", "Aufbau 1 2027-03-08–2027-04-18",
    "Aufbau 2 2027-04-19–2027-05-23", "Peak 2027-05-24–2027-06-13", "Taper 2027-06-14–2027-06-27",
  ]);
  contiguous(r);
  assert.equal(r.phases.find((p) => p.key === "flex").name, "Flex: Gym-Block & Reisen");
  assert.equal(r.phases.filter((p) => p.key === "base2").length, 1);   // alte Grundlage 2 fällt weg
  r.phases.filter((p) => !["einstieg", "flex"].includes(p.key)).forEach((p) => assert.equal(p.start.getDay(), 1, `${p.short} nicht Montag`));
  assert.equal(r.warning, null);
  assert.equal(r.phases.find((p) => p.key === "reentry").hours, "6–9 h");
});

test("Ausgleich über Aufbau 2 und anpassbare Wochenzahlen", () => {
  const a2 = (r) => { const p = r.phases.find((x) => x.key === "build2"); return p ? Math.round((p.end - p.start) / (7 * 86400000)) : 0; };
  assert.equal(a2(P.buildPhases({ race: RACE, planStart: START, flex: FLEX })), 5);
  assert.equal(a2(P.buildPhases({ race: RACE, planStart: START, flex: { ...FLEX, until: "2027-01-24" } })), 3);
  const g8 = P.buildPhases({ race: RACE, planStart: START, flex: FLEX, plan: { base2Weeks: 8 } });
  assert.equal(a2(g8), 3); contiguous(g8);
  // Flex endet an einem Mittwoch: Wiedereinstieg bekommt die Resttage, Grundlage 2 startet trotzdem am Montag
  const wed = P.buildPhases({ race: RACE, planStart: START, flex: { ...FLEX, until: "2027-01-13" } });
  contiguous(wed);
  const re = wed.phases.find((p) => p.key === "reentry"), g2 = wed.phases.find((p) => p.key === "base2");
  assert.equal(ymd(re.start), "2027-01-14"); assert.equal(ymd(g2.start), "2027-02-01"); assert.equal(g2.start.getDay(), 1);
});

test("Warnung, wenn für Aufbau 2 weniger als 3 Wochen bleiben; ohne Überschneidungen", () => {
  const two = P.buildPhases({ race: RACE, planStart: START, flex: { ...FLEX, until: "2027-01-31" } });
  assert.ok(two.warning); assert.equal(two.warning.weeks, 2);
  assert.match(two.warning.text, /nur 2 Wochen für Aufbau 2/);
  contiguous(two);
  assert.equal(P.buildPhases({ race: RACE, planStart: START, flex: { ...FLEX, until: "2027-01-24" } }).warning, null);   // genau 3 Wochen
  // viel zu wenig Zeit: Aufbau 1, dann Grundlage 2 werden gekürzt, nichts überschneidet sich
  const tight = P.buildPhases({ race: RACE, planStart: START, flex: { ...FLEX, until: "2027-03-28" } });
  contiguous(tight);
  assert.equal(tight.warning.weeks, 0);
  assert.ok(!tight.phases.some((p) => p.key === "build2"));
  // Flex bis in den Peak
  const late = P.buildPhases({ race: RACE, planStart: START, flex: { ...FLEX, until: "2027-06-01" } });
  contiguous(late); assert.match(late.warning.text, /reicht bis in den Peak/);
});

test("„Aktuelle Phase“ vor, während und nach Flex", () => {
  const r = P.buildPhases({ race: RACE, planStart: START, flex: FLEX });
  const cur = (s) => (P.currentPhase(r.phases, d(s)) || {}).short;
  assert.equal(cur("2026-10-20"), "Grundlage 1");
  assert.equal(cur("2026-10-26"), "Grundlage 1");
  assert.equal(cur("2026-10-27"), "Flex");
  assert.equal(cur("2027-01-10"), "Flex");
  assert.equal(cur("2027-01-11"), "Wiedereinstieg");
  assert.equal(cur("2027-01-25"), "Grundlage 2");
  assert.equal(cur("2027-06-27"), "Taper");            // Renntag gehört zum Taper
  assert.equal(P.currentPhase(r.phases, d("2027-06-28")), null);
  assert.equal(P.currentPhase(r.phases, d("2026-06-01")), null);
});


/* ---------- Saison als feste Liste (season.phases in js/data.js) ---------- */
const fs = require("node:fs"), path = require("node:path");
const TRAINING = (() => { const w = {}; new Function("window", fs.readFileSync(path.join(__dirname, "../js/data.js"), "utf8"))(w); return w.TRAINING; })();
const SEASON = TRAINING.season;
const fromData = () => P.buildPhases({ race: TRAINING.race.date, planStart: TRAINING.commitDate, flex: TRAINING.flex, plan: TRAINING.plan, season: SEASON });
const nextDay = (s) => ymd(new Date(d(s).getFullYear(), d(s).getMonth(), d(s).getDate() + 1));

test("Saison aus data.js: lückenlos, ohne Überschneidung, vom Anmeldetag bis zum Renntag", () => {
  assert.ok(SEASON && Array.isArray(SEASON.phases) && SEASON.phases.length === 13, "season.phases fehlt");
  const list = SEASON.phases;
  assert.equal(list[0].from, TRAINING.commitDate);
  assert.equal(list[list.length - 1].to, TRAINING.race.date);
  for (let i = 1; i < list.length; i++) assert.equal(list[i].from, nextDay(list[i - 1].to), `Lücke/Überschneidung vor ${list[i].name}`);
  const r = fromData();
  assert.equal(r.warning, null);
  contiguous(r);
  assert.equal(r.phases.length, 13);
});

test("Saison aus der Liste: Daten genau so, ohne Montags-Raster", () => {
  assert.deepEqual(table(fromData()), [
    "Einstieg 2026-06-27–2026-09-06", "Grundlage 1 2026-09-07–2026-10-26", "Reise 2026-10-27–2026-12-27",
    "Frei nach Gefühl 2026-12-28–2027-01-10", "Einstiegswoche 2027-01-11–2027-01-17", "Wiedereinstieg 2027-01-18–2027-01-24", "Grundlage 2027-01-25–2027-02-19", "Trainingslager 2027-02-20–2027-02-28",
    "Aufbau 2027-03-01–2027-04-18", "Wettkampf 2027-04-19–2027-04-30", "Reise (Mai) 2027-05-01–2027-05-31",
    "Rennspezifisch 2027-06-01–2027-06-13", "Taper & Rennen 2027-06-14–2027-06-27",
  ]);
  const re = fromData().phases.find((p) => p.key === "camp");
  assert.equal(re.start.getDay(), 6);   // Samstag 20.02. – kein Montags-Raster
});

test("„Aktuelle Phase“ aus der Liste", () => {
  const ps = fromData().phases;
  const cur = (s) => (P.currentPhase(ps, d(s)) || {}).short;
  assert.equal(cur("2026-12-05"), "Reise");
  assert.equal(cur("2026-12-27"), "Reise");
  assert.equal(cur("2027-01-10"), "Frei nach Gefühl");
  assert.equal(cur("2027-01-11"), "Einstiegswoche");
  assert.equal(cur("2027-01-18"), "Wiedereinstieg");
  assert.equal(cur("2027-02-22"), "Trainingslager");
  assert.equal(cur("2027-03-15"), "Aufbau");
  assert.equal(cur("2027-04-24"), "Wettkampf");
  assert.equal(cur("2027-05-10"), "Reise (Mai)");
  assert.equal(cur("2027-06-27"), "Taper & Rennen");
  assert.equal(P.currentPhase(ps, d("2027-06-28")), null);
  // Uhrzeit spielt keine Rolle: 10.01. kurz vor Mitternacht noch frei, 11.01. kurz nach Mitternacht Einstiegswoche
  assert.equal(P.currentPhase(ps, new Date(2027, 0, 10, 23, 59)).short, "Frei nach Gefühl");
  assert.equal(P.currentPhase(ps, new Date(2027, 0, 11, 0, 1)).short, "Einstiegswoche");
});

test("Reise-Phasen: Flex-Optik; flex.until passt zum Ende der Reise; Regeln je Phase statt scale", () => {
  const ps = fromData().phases;
  assert.deepEqual(ps.filter((p) => p.flex).map((p) => p.short), ["Reise", "Reise (Mai)"]);
  const travel = SEASON.phases.find((p) => p.name === "Reise");
  assert.equal(TRAINING.flex.until, travel.to);
  assert.equal(TRAINING.flex.from, travel.from);
  assert.equal(TRAINING.flex.label, "Reise");
  assert.equal(TRAINING.flex.minimum, null);
  assert.deepEqual(ps.map((p) => p.hours), ["6–10 h", "8–11 h", "frei", "frei", "8–10 h", "10–12 h", "12–15 h", "15–18 h", "17,5–25 h", "~10 h", "6–10 h", "14–16 h", "6–9 h"]);
  // scale gibt es nicht mehr (js/plan.js rechnet mit Wochenziel, ramp und rules)
  SEASON.phases.forEach((p) => assert.ok(!("scale" in p), `${p.name}: scale`));
  ps.forEach((p) => assert.ok(!("scale" in p), `${p.short}: scale`));
  assert.deepEqual(SEASON.phases.map((p) => p.ramp || "flat"), ["flat", "flat", "flat", "flat", "flat", "flat", "up", "flat", "up", "flat", "flat", "flat", "down"]);
  const rules = Object.fromEntries(SEASON.phases.filter((p) => p.rules).map((p) => [p.key, p.rules]));
  assert.deepEqual(rules, { startweek: { noHard: true }, reentry: { noHard: true }, camp: { noGym: true }, travel2: { noBike: true } });
  assert.deepEqual(SEASON.deload, { weeks: ["2027-03-01", "2027-03-29"], factor: 0.7 });
});

test("Fokuspunkte: Einstieg, Grundlage 1, Taper wie bisher; Wiedereinstieg mit 3–4× Schwimmen; der erste passt (Paket 8)", () => {
  const ps = fromData().phases, by = (k) => ps.find((p) => p.key === k);
  const base = Object.fromEntries(P.BASE.map((b) => [b.key, b.focus]));
  // dieselben Punkte wie bisher, Paket 8 hat nur die Reihenfolge geändert (der erste steht im Kopf „Fokus aktuell“)
  const same = (a, b, msg) => assert.deepEqual(a.slice().sort(), b.slice().sort(), msg);
  same(by("einstieg").focus, base.einstieg, "Einstieg");
  same(by("base1").focus, base.base1, "Grundlage 1");
  assert.deepEqual(by("taper").focus, base.taper);
  same(by("reentry").focus, P.REENTRY.focus.filter((f) => !/Rückflug/.test(f)).map((f) => (f === "3× Schwimmtechnik pro Woche" ? "3–4× Schwimmen, Technik" : f)), "Wiedereinstieg");
  assert.equal(by("einstieg").focus[0], "Lange Ausfahrten & Alpenpässe");
  assert.equal(by("base1").focus[0], "Viel lockere Zone 2 auf Rad & Lauf");
  assert.equal(by("reentry").focus[0], "Umfang Woche für Woche steigern");
  // erster Punkt: nichts Erledigtes (✔) und nichts, was nur für die ersten Tage gilt (Rückflug)
  ps.forEach((p) => assert.ok(!/✔|Rückflug/.test(p.focus[0]), `${p.short}: „${p.focus[0]}“ passt nicht in den Kopf`));
  ps.forEach((p) => assert.ok(p.focus.length > 0, `${p.short} ohne Fokus`));
  // keine Ländernamen (Repo ist öffentlich)
  const text = JSON.stringify(SEASON);
  for (const land of ["Thailand", "Bali", "Indonesien", "Malaysia", "Vietnam", "Mallorca", "Spanien"]) assert.ok(!text.includes(land), land);
});

test("Termine in season.events (nur Daten)", () => {
  const ev = SEASON.events;
  assert.ok(Array.isArray(ev) && ev.length === 4);
  assert.deepEqual(ev.map((e) => e.type), ["camp", "training", "race", "main"]);
  assert.deepEqual([ev[0], ev[2], ev[3]].map((e) => e.date), ["2027-02-20", "2027-04-24", "2027-06-27"]);
  assert.ok(ev[1].date === null || /^2027-0[34]-\d\d$/.test(ev[1].date), "Marathon: noch offen oder ein Tag im März oder April");
  assert.ok(!JSON.stringify(ev).includes("Halbmarathon"), "Halbmarathon ist gestrichen");
  assert.equal(ev[0].to, "2027-02-27");
});

test("Kaputte Liste: Warnung statt stillem Fehler", () => {
  const ok = SEASON.phases;
  const build = (phases) => P.buildPhases({ race: RACE, planStart: START, season: { phases } });
  // Lücke: ein Tag fehlt zwischen Grundlage 1 und Reise
  const gap = build(ok.map((p) => (p.name === "Reise" ? { ...p, from: "2026-10-28" } : p)));
  assert.ok(gap.warning, "keine Warnung bei Lücke");
  assert.match(gap.warning.text, /Lücke/);
  assert.match(gap.warning.text, /Grundlage 1/);
  assert.equal(P.currentPhase(gap.phases, d("2026-10-27")), null);
  // Überschneidung
  const over = build(ok.map((p) => (p.name === "Trainingslager" ? { ...p, from: "2027-02-18" } : p)));
  assert.match(over.warning.text, /überschne/i);
  // unsortiert: Warnung, angezeigt wird trotzdem chronologisch
  const shuffled = ok.slice(); [shuffled[3], shuffled[4]] = [shuffled[4], shuffled[3]];
  const uns = build(shuffled);
  assert.match(uns.warning.text, /Reihenfolge/);
  assert.deepEqual(table(uns), table(build(ok)));
  // Beginn/Ende passen nicht zum Anmelde- bzw. Renntag, Datum kaputt
  assert.match(build(ok.slice(1)).warning.text, /Anmeldetag/);
  assert.match(build(ok.slice(0, -1)).warning.text, /Renntag/);
  assert.match(build(ok.map((p, i) => (i === 2 ? { ...p, to: "2026-10-01" } : p))).warning.text, /Datum/);
  // ohne season (oder leere Liste) wie bisher
  assert.deepEqual(table(P.buildPhases({ race: RACE, planStart: START, flex: FLEX, season: null })), table(P.buildPhases({ race: RACE, planStart: START, flex: FLEX })));
  assert.deepEqual(table(P.buildPhases({ race: RACE, planStart: START, season: { phases: [] } })), table(P.buildPhases({ race: RACE, planStart: START })));
});

test("leftText: Rest der Phase in Kalendertagen, die letzte Woche in Tagen", () => {
  const ph = { end: new Date(2027, 5, 28) };      // letzter Tag So 27.06.
  assert.equal(P.leftText(ph, new Date(2027, 5, 14, 9)), "noch 2 Wochen");      // 14 Tage mit heute
  assert.equal(P.leftText(ph, new Date(2027, 5, 20, 9)), "noch 2 Wochen");      // 8 Tage: angebrochene Woche zählt
  assert.equal(P.leftText(ph, new Date(2027, 5, 21, 0, 5)), "noch 7 Tage");
  assert.equal(P.leftText(ph, new Date(2027, 5, 25, 23, 50)), "noch 3 Tage");
  assert.equal(P.leftText(ph, new Date(2027, 5, 26, 9)), "noch 2 Tage");
  assert.equal(P.leftText(ph, new Date(2027, 5, 27, 9)), "letzter Tag");
  // über die Sommerzeit-Umstellung hinweg
  assert.equal(P.leftText({ end: new Date(2027, 3, 1) }, new Date(2027, 2, 26, 9)), "noch 6 Tage");
});

console.log(`\n${n} Tests bestanden.`);
