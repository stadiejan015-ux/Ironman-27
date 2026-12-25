/* Tests für js/hints.js (Hinweise des Tages) – ausführen mit: node tests/hints.test.js */
"use strict";
const assert = require("node:assert/strict");
const H = require("../js/hints.js");
const PL = require("../js/plan.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };
const T = require("./stand.js").stand();
const SEASON = PL.withGoals(T.season, T.goals);
const st = (start, sport, min) => ({ start, sport, sec: min * 60, src: "strava" });
const add = (iso, k) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + k)).toISOString().slice(0, 10);
// Ein Tag wie in der Seite: Einheiten aus dem Tagesplan mit dem, was schon da ist
const at = (date, { acts = [], ...o } = {}) => H.hints({ season: SEASON, date, acts, sessions: PL.todayPlan({ season: SEASON, date, acts }).sessions, cfg: T.hints, fuel: T.fuel, kg: 75, ...o });
const keys = (l) => l.map((h) => h.key);
const get = (l, k) => l.find((h) => h.key === k);
// Garmin-Tage: 28 normale Tage vor dem Datum, dann die Werte für gestern und heute
const garmin = (date, yesterday = {}, today = {}) => Array.from({ length: 28 }, (_, i) => ({ date: add(date, i - 29), hrv: 60, rhr: 48, sleepH: 7.5 }))
  .concat([{ date: add(date, -1), hrv: 60, rhr: 48, sleepH: 7.5, ...yesterday }, { date, hrv: 60, rhr: 48, sleepH: 7.5, ...today }]);
// regelmäßiges Training (Lauf, volle Vorwoche), damit Lauf-Sprung und großer Sprung in den anderen Tests nicht dazwischenfunken
const runs = (date, min = 170) => [st(`${add(date, -3)}T08:00`, "Run", min), st(`${add(date, -7)}T08:00`, "Ride", 900)];

test("Normaler Tag ohne nahen Termin: kein Hinweis", () => {
  assert.deepEqual(at("2027-01-20", { acts: runs("2027-01-20"), garmin: garmin("2027-01-20") }), []);
});

test("Großer Sprung: die geplante Woche liegt weit über den echten letzten 4 Wochen (Mo bis Mi)", () => {
  // Woche ab 08.03.: 14 h Ausdauer geplant (ohne Kraft); je Woche davor eine Fahrt mit so vielen Stunden
  const before = (h) => [1, 2, 3, 4].map((k) => st(`${add("2027-03-08", -7 * k + 2)}T08:00`, "Ride", h * 60));
  const t = PL.weekTargets(SEASON, "2027-03-08");
  assert.equal(Math.round((t.swim + t.bike + t.run) * 10) / 10, 14);
  const h = get(at("2027-03-08", { acts: before(8) }), "jump");
  assert.ok(h, "Hinweis fehlt"); assert.equal(h.level, "info"); assert.equal(h.dismiss, "jump-2027-03-08");
  assert.match(h.text, /Geplant sind 14 h Ausdauer/); assert.match(h.text, /hatte 8 h/);
  assert.ok(get(at("2027-03-10", { acts: before(8) }), "jump"), "Mittwoch noch");
  assert.equal(get(at("2027-03-11", { acts: before(8) }), "jump"), undefined, "ab Donnerstag nicht mehr");
  assert.equal(get(at("2027-03-08", { acts: before(10.5) }), "jump"), undefined, "10,5 h → 14 h sind +33 %");
  assert.equal(get(at("2027-03-08"), "jump"), undefined, "ohne Einheiten (Daten fehlen) kein Hinweis");
  assert.match(get(at("2027-03-08", { acts: [st("2027-01-20T08:00", "Ride", 200)] }), "jump").text, /in den letzten 4 Wochen war es fast keine/);
  // Kraft zählt nicht als Ausdauer
  const gym = [1, 2, 3, 4].map((k) => st(`${add("2027-03-08", -7 * k + 2)}T18:00`, "WeightTraining", 600));
  assert.ok(get(at("2027-03-08", { acts: before(8).concat(gym) }), "jump"));
});

test("Wer nach Plan trainiert, sieht den großen Sprung nur nach den beiden Reisen", () => {
  const acts = [st("2026-11-19T08:00", "Run", 39)], seen = [], TYPE = { swim: "Swim", bike: "Ride", run: "Run", strength: "WeightTraining" };
  for (let d = "2027-01-12"; d <= "2027-06-26"; d = add(d, 1)) {
    if (get(at(d, { acts }), "jump")) seen.push(PL.weekTargets(SEASON, d).monday || add(d, -((new Date(d + "T00:00Z").getUTCDay() + 6) % 7)));
    PL.dayPlan(SEASON, d).sessions.forEach((s, i) => { if (TYPE[s.sport] && s.min) acts.push(st(`${d}T${String(7 + i * 4).padStart(2, "0")}:00`, TYPE[s.sport], s.min)); });
  }
  assert.deepEqual([...new Set(seen)], ["2027-01-18", "2027-05-31"]);
});

test("Lauf zu lang: Hinweis nach derselben Regel wie im Plan (season.longRun), mit den echten Läufen", () => {
  // Sa 20.02.: im Plan stehen 90 min, der längste echte Lauf war 60 min → höchstens 70 min (60 + 10)
  assert.equal(PL.dayPlan(SEASON, "2027-02-20").sessions.find((s) => s.sport === "run").min, 90);
  const h = get(at("2027-02-20", { acts: [st("2027-02-13T08:00", "Run", 60), st("2027-01-10T08:00", "Run", 160)] }), "run-jump");
  assert.ok(h, "Hinweis fehlt"); assert.equal(h.level, "strong");
  assert.match(h.title, /höchstens 70 min/); assert.match(h.text, /1:30 h/); assert.match(h.text, /längster Lauf in 30 Tagen war 60 min/);
  // bis 5 min darüber: kein Hinweis (längster Lauf 77 min → 85 min)
  assert.equal(get(at("2027-02-20", { acts: [st("2027-02-13T08:00", "Run", 77)] }), "run-jump"), undefined);
});

test("Wer nach Plan läuft, sieht nie einen Lauf-Hinweis – auch nicht nach einer langen Pause", () => {
  const acts = [st("2026-11-19T08:00", "Run", 39)];
  for (let d = "2027-01-12"; d <= "2027-06-26"; d = add(d, 1)) {
    const l = at(d, { acts });
    assert.equal(get(l, "run-jump"), undefined, `${d}: ${JSON.stringify(get(l, "run-jump"))}`);
    for (const s of PL.dayPlan(SEASON, d).sessions) if (s.sport === "run") acts.push(st(`${d}T08:00`, "Run", s.min));
  }
});

test("Nach einer Pause: höchstens 40 min. Schon gelaufen, Termin oder kurzer Lauf: kein Hinweis", () => {
  const S = (min, sport = "run") => ({ season: SEASON, date: "2027-01-20", cfg: T.hints, sessions: [{ sport, title: "Lauf", min, type: "easy" }] });
  const h = get(H.hints({ ...S(75), acts: [st("2026-11-19T08:00", "Run", 45)] }), "run-jump");
  assert.match(h.title, /höchstens 40 min/); assert.match(h.text, /in 30 Tagen kein Lauf/i);
  assert.equal(get(H.hints({ ...S(35), acts: [st("2027-01-18T08:00", "Run", 15)] }), "run-jump"), undefined);
  assert.deepEqual(H.hints(S(240, "event")), []);
  assert.equal(get(at("2027-02-20", { acts: [st("2027-02-20T08:00", "Run", 80)] }), "run-jump"), undefined);
});

test("Erholung: ein Hinweis mit allen Gründen, nur mit Werten von heute", () => {
  const d = "2027-01-20", acts = runs(d);
  const all = at(d, { acts, garmin: garmin(d, { hrv: 50 }, { hrv: 49, rhr: 54, sleepH: 5.2 }) }), h = get(all, "recovery");
  assert.equal(all.length, 1); assert.equal(h.level, "strong");
  assert.match(h.text, /HRV zwei Nächte niedrig \(50 und 49 statt 60 ms\)/); assert.match(h.text, /Ruhepuls 54 statt 48/); assert.match(h.text, /nur 5,2 h Schlaf/);
  // nur eine Nacht niedrige HRV, Ruhepuls +4, 6 h Schlaf: kein Hinweis
  assert.deepEqual(at(d, { acts, garmin: garmin(d, {}, { hrv: 49, rhr: 52, sleepH: 6 }) }), []);
  // neuester Tag ist gestern: nichts über heute behaupten
  assert.deepEqual(at(d, { acts, garmin: garmin(d, { sleepH: 4 }).slice(0, -1) }), []);
  // zu wenige Vergleichstage: keine Aussage über HRV und Ruhepuls
  assert.deepEqual(at(d, { acts, garmin: garmin(d, { hrv: 50 }, { hrv: 49, rhr: 60 }).slice(-5) }), []);
});

test("Leg Day gestern oder heute, dazu heute eine harte Einheit auf den Beinen; Montag → Mittwoch ist der Plan", () => {
  const d = "2027-03-10", acts = [...runs(d)];      // Mi: Lauf-Intervalle
  const h = get(at(d, { acts, lastLegs: "2027-03-09" }), "legs");
  assert.ok(h); assert.match(h.title, /Leg Day war gestern/); assert.match(h.text, /Lauf-Intervalle/);
  assert.match(get(at(d, { acts, lastLegs: d }), "legs").title, /Leg Day war heute/);
  assert.equal(get(at(d, { acts, lastLegs: "2027-03-08" }), "legs"), undefined, "Montag: so ist es geplant");
  assert.equal(get(at("2027-03-12", { acts: runs("2027-03-12"), lastLegs: "2027-03-11" }), "legs"), undefined, "Freitag ohne harte Einheit");
});

test("Test morgen und Vorbereitung auf Termine kommen aus data.js", () => {
  assert.match(get(at("2027-01-26", { acts: runs("2027-01-26") }), "test").title, /Morgen FTP-Test/);
  assert.match(get(at("2027-01-28", { acts: runs("2027-01-28") }), "test").title, /Morgen CSS-Test/);
  assert.equal(get(at("2027-01-27", { acts: runs("2027-01-27") }), "test"), undefined);
  // je Termin und Zeitpunkt der passende Eintrag aus prep, am Tag selbst keiner mehr
  for (const ev of SEASON.events) assert.ok((ev.prep || []).length && ev.prep.every((x, i) => !i || x[0] < ev.prep[i - 1][0]), `${ev.name}: prep absteigend nach Tagen`);
  for (const ev of SEASON.events.filter((e) => e.date)) {
    const on = (k) => get(at(add(ev.date, -k), { acts: runs(add(ev.date, -k)) }), "event"), first = ev.prep[0][0];
    for (const [k, text] of ev.prep) assert.equal(on(k).text, text, `${ev.name}: ${k} Tage davor`);
    assert.equal(on(first + 1), undefined, `${ev.name}: ${first + 1} Tage davor`);
    assert.ok(!on(0) || !on(0).title.includes(ev.name.split(",")[0]), `${ev.name}: am Tag selbst nicht`);
    assert.ok(on(first).dismiss, "lässt sich ausblenden"); assert.equal(on(1).level, "strong", "am Tag davor wichtig");
  }
});

test("Carb-Loading in den 2 Tagen vor dem Ironman steht ganz vorn", () => {
  const l = at("2027-06-25", { acts: runs("2027-06-25") });
  assert.equal(l[0].key, "loading"); assert.match(l[0].text, /750–900 g/);
  assert.ok(l.length <= T.hints.max);
});

test("Termin ohne Datum: ab askFrom nachfragen", () => {
  assert.equal(get(at("2027-02-01", { acts: runs("2027-02-01") }), "open-event"), undefined);
  const h = get(at("2027-02-22", { acts: runs("2027-02-22") }), "open-event");
  assert.match(h.title, /Marathon/); assert.match(h.text, /Claude Code/);
  assert.equal(get(at("2027-04-10", { acts: runs("2027-04-10") }), "open-event"), undefined, "nach askUntil nicht mehr");
  // ausgeblendet gilt bis zum Monatsende
  const key = (d) => get(at(d, { acts: runs(d) }), "open-event").dismiss;
  assert.equal(key("2027-03-01"), key("2027-03-30")); assert.notEqual(key("2027-02-22"), key("2027-03-01"));
});

test("Termin ohne Datum: Vorschlag ist der Samstag vor einer Erholungswoche, nicht im Trainingslager", () => {
  const text = (d) => get(at(d, { acts: runs(d) }), "open-event").text;
  assert.match(text("2027-02-22"), /Am besten passt Sa 27\.03\.: Danach kommt die Erholungswoche\./);
  assert.match(text("2027-02-15"), /Sa 27\.03\./, "der 27.02. liegt im Trainingslager");
  assert.match(text("2027-03-20"), /Sa 27\.03\./, "eine Woche davor noch");
  assert.ok(!/Am besten/.test(text("2027-03-21")), "danach zu kurzfristig");
});

test("Marathon im Training: großer Sprung gegenüber den echten Läufen, ab 14 Tagen davor", () => {
  const S = { ...SEASON, events: SEASON.events.map((e) => (e.type === "training" ? { ...e, date: "2027-03-27" } : e)) };
  const on = (date, min) => get(H.hints({ season: S, date, acts: min ? [st(`${add(date, -5)}T08:00`, "Run", min)] : [], cfg: T.hints, fuel: T.fuel, kg: 75 }), "event-run");
  const h = on("2027-03-13", 110);
  assert.ok(h, "Hinweis fehlt"); assert.equal(h.level, "info"); assert.equal(h.dismiss, "event-run-2027-03-27");
  assert.equal(h.title, "Marathon in Zone 2: großer Sprung");
  assert.match(h.text, /Geplant sind 4:00 h, dein längster Lauf in 30 Tagen war 1:50 h\./);
  assert.match(h.text, /höchstens 2:05 h/);      // dieselbe Regel wie beim langen Lauf: 110 min + 10 %, auf 5 min
  assert.match(on("2027-03-20").text, /in 30 Tagen kein Lauf/);
  assert.equal(on("2027-03-12", 110), undefined, "15 Tage davor noch nicht");
  assert.equal(on("2027-03-27", 110), undefined, "am Tag selbst nicht mehr");
  assert.equal(on("2027-03-20", 225), undefined, "nach einem Lauf von 3:45 h ist es kein großer Sprung");
  // nur für Läufe im Training: Rennen und Trainingslager bekommen ihn nicht
  for (const d of ["2027-02-13", "2027-04-17", "2027-06-20"]) assert.equal(get(at(d, { acts: runs(d, 60) }), "event-run"), undefined, d);
});

test("Woche im Rückstand: ab Donnerstag, mit den wichtigsten Einheiten der restlichen Woche", () => {
  // Woche ab 08.03. (17,5 h): bis Mittwoch nur ein Lauf
  const acts = [...runs("2027-03-11"), st("2027-03-08T07:00", "Run", 55)];
  const h = get(at("2027-03-11", { acts }), "behind");
  assert.ok(h, "Hinweis fehlt"); assert.match(h.text, /Langer Lauf \(Sa\)/); assert.match(h.text, /Lange Ausfahrt \(So\)/); assert.match(h.title, /\d,?\d? h/);
  assert.equal(get(at("2027-03-09", { acts }), "behind"), undefined, "Dienstag: zu früh");
  // im Plan: kein Hinweis
  const ok = [["2027-03-08", "Run", 55], ["2027-03-08", "WeightTraining", 70], ["2027-03-09", "Swim", 55], ["2027-03-09", "Ride", 95], ["2027-03-10", "Run", 55]].map(([d, s, m], i) => st(`${d}T${10 + i}:00`, s, m));
  assert.equal(get(at("2027-03-11", { acts: [...runs("2027-03-11"), ...ok] }), "behind"), undefined);
});

test("Reise: höchstens ein ruhiger Hinweis zum Lauf-Einstieg, nur wenn der letzte Lauf lange her ist", () => {
  const flex = { active: true }, last = (d) => [st(`${d}T08:00`, "Run", 45)];
  const l = at("2026-12-25", { acts: last("2026-11-19"), flex });
  assert.deepEqual(keys(l), ["restart"]); assert.equal(l[0].level, "info"); assert.ok(l[0].dismiss, "lässt sich ausblenden");
  assert.match(l[0].text, /36 Tage/); assert.match(l[0].text, /12\.01\./); assert.match(l[0].text, /18 Tage/);
  assert.deepEqual(at("2026-12-25", { acts: last("2026-12-20"), flex }), []);
  assert.deepEqual(at("2026-11-10", { acts: last("2026-10-20"), flex }), [], "noch weit weg");
  // ausgeblendet gilt für diese Woche, nächste Woche wieder
  assert.notEqual(l[0].dismiss, at("2027-01-02", { acts: last("2026-11-19"), flex })[0].dismiss);
  assert.equal(l[0].dismiss, at("2026-12-26", { acts: last("2026-11-19"), flex })[0].dismiss);
});

test("Serie: ab Freitag ohne Einheit in dieser Woche, nur bei einer langen Serie", () => {
  const flex = { active: true }, acts = [st("2026-12-20T08:00", "Run", 45)];
  const h = get(at("2026-12-25", { acts, flex, streakWeeks: 71 }), "streak");
  assert.ok(h); assert.match(h.text, /71 Wochen/); assert.match(h.text, /Sonntag/);
  assert.equal(get(at("2026-12-24", { acts, flex, streakWeeks: 71 }), "streak"), undefined, "Donnerstag");
  assert.equal(get(at("2026-12-25", { acts: [...acts, st("2026-12-21T08:00", "RockClimbing", 60)], flex, streakWeeks: 71 }), "streak"), undefined, "jede Aktivität zählt");
  assert.equal(get(at("2026-12-25", { acts, flex, streakWeeks: 3 }), "streak"), undefined);
  // Strava zählt die laufende Woche schon mit, wenn der Stand älter ist: ohne Zahl kein Hinweis
  assert.equal(get(at("2026-12-25", { acts, flex }), "streak"), undefined);
});

test("Höchstens so viele Hinweise wie in data.js, wichtige zuerst", () => {
  const d = "2027-02-20";
  const l = at(d, { acts: [st("2027-02-13T08:00", "Run", 95)], garmin: garmin(d, { hrv: 50 }, { hrv: 49, rhr: 56, sleepH: 5 }), streakWeeks: 71 });
  assert.ok(l.length <= T.hints.max); assert.equal(l[0].level, "strong");
  assert.deepEqual(H.hints({}), []); assert.deepEqual(H.hints({ season: SEASON, date: "Unsinn", cfg: T.hints }), []);
});

console.log(`\n${n} Tests bestanden.`);
