/* Tests für die Einträge in js/data.js, die nach und nach dazukommen (Testwerte, Termine, Startzeit, Zielzeiten):
 * Sind sie lesbar und plausibel? Ein Tippfehler fällt so auf, bevor Watt, Tempo oder Plan falsch sind.
 * Ausführen mit: node tests/data.test.js */
"use strict";
const assert = require("node:assert/strict");
const { training } = require("./stand.js");
const P = require("../js/prediction.js");
const R = require("../js/raceplan.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };

const isDay = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x)) && new Date(`${x}T00:00:00Z`).toISOString().slice(0, 10) === x;
const day = (x) => { try { return isDay(x); } catch (e) { return false; } };      // „2027-13-01“ wirft einen Fehler
const sec = (t) => (/^\d+(:\d{2}){1,2}$/.test(String(t)) ? String(t).split(":").reduce((a, x) => a * 60 + +x, 0) : NaN);
const twice = (list) => list.filter((x, i) => list.indexOf(x) !== i);

function issues(T) {
  const out = [], bad = (what, x) => out.push(`${what}: ${JSON.stringify(x)}`);
  const ftp = T.prediction.bike.ftpTests, css = T.prediction.swim.cssTests, ev = T.season.events;
  const first = T.season.phases[0].from, last = T.season.phases[T.season.phases.length - 1].to;
  for (const x of ftp) if (!day(x.date) || !(x.ftp >= 120 && x.ftp <= 450)) bad("FTP-Test", x);
  for (const x of css) {
    const c = day(x.date) ? P.currentCss({ tests: [x], date: x.date }) : null;
    if (!c || !(c.sec >= 70 && c.sec <= 180) || sec(x.t200) > sec(x.t400) / 1.9) bad("CSS-Test", x);      // 200 m nie langsamer als die Hälfte von 400 m
  }
  for (const d of twice(ftp.map((x) => x.date)).concat(twice(css.map((x) => x.date)))) bad("Test doppelt am selben Tag", d);
  for (const e of ev) {
    if (e.date !== null && !(day(e.date) && e.date >= first && e.date <= last)) bad("Termin", [e.name, e.date]);
    if (e.to && !(day(e.to) && e.to >= e.date)) bad("Termin-Ende", [e.name, e.to]);
  }
  for (const d of twice(ev.map((e) => e.date).filter(Boolean))) bad("Zwei Termine am selben Tag", d);
  if (T.racePlan.start !== null && !R.clock(T.racePlan.start, 0)) bad("Startzeit", T.racePlan.start);
  const H = { swim: [0.75, 2.34], t1: [0.01, 0.4], bike: [4, 8.5], t2: [0.01, 0.4], run: [2.7, 7] };
  for (const k of Object.keys(H)) { const h = sec(T.goals[k]) / 3600; if (!(h >= H[k][0] && h <= H[k][1])) bad(`Zielzeit ${k}`, T.goals[k]); }
  return out;
}

test("Testwerte, Termine, Startzeit und Zielzeiten in js/data.js sind lesbar und plausibel", () => {
  assert.deepEqual(issues(training()), []);
  assert.equal(training().prediction.bike.ftpTests[0].date, "2026-10-24", "der Ramp-Test vom 24.10. bleibt der erste Eintrag");
});

test("Richtige neue Einträge sind in Ordnung", () => {
  const T = training();
  T.prediction.bike.ftpTests.push({ date: "2027-02-10", ftp: 268, note: "Ramp-Test Zwift" });
  T.prediction.swim.cssTests.push({ date: "2027-02-12", t400: "7:05", t200: "3:20" });
  T.season.events[1].date = "2027-03-20"; T.racePlan.start = "06:20"; T.goals.bike = "5:40:00";
  assert.deepEqual(issues(T), []);
});

test("Tippfehler fallen auf", () => {
  const one = (change) => { const T = training(); change(T); return issues(T); };
  const ftp = (x) => (T) => T.prediction.bike.ftpTests.push(x), css = (x) => (T) => T.prediction.swim.cssTests.push(x);
  for (const [name, change, word] of [
    ["2680 statt 268 W", ftp({ date: "2027-01-27", ftp: 2680 }), /FTP-Test/],
    ["Tag gibt es nicht", ftp({ date: "2027-02-30", ftp: 268 }), /FTP-Test/],
    ["Datum deutsch geschrieben", ftp({ date: "27.01.2027", ftp: 268 }), /FTP-Test/],
    ["400 m und 200 m vertauscht", css({ date: "2027-01-29", t400: "3:20", t200: "7:05" }), /CSS-Test/],
    ["200 m langsamer als die halben 400 m", css({ date: "2027-01-29", t400: "7:05", t200: "4:20" }), /CSS-Test/],
    ["Monat 13", css({ date: "2027-13-01", t400: "7:05", t200: "3:20" }), /CSS-Test/],
    ["Marathon im falschen Jahr", (T) => { T.season.events[1].date = "2026-03-20"; }, /Termin/],
    ["Marathon am Tag von Konstanz", (T) => { T.season.events[1].date = "2027-04-24"; }, /selben Tag/],
    ["Startzeit mit Punkt", (T) => { T.racePlan.start = "6.20"; }, /Startzeit/],
    ["Rad 5:15 min statt h", (T) => { T.goals.bike = "0:05:15"; }, /Zielzeit bike/],
  ]) assert.match(one(change).join(" | "), word, name);
});

console.log(`\n${n} Tests bestanden.`);
