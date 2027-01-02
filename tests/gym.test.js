/* Tests für js/gym.js – ausführen mit: node tests/gym.test.js */
"use strict";
const assert = require("node:assert/strict");
const G = require("../js/gym.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };
const P = (t, d) => G.parseGymTitle(t, d);

test("Parser: alle Beispielformate", () => {
  assert.deepEqual(P("Push 6x100"), { split: "Push", exercise: "Bankdrücken", sets: 1, reps: 6, weight: 100, place: null, entry: true });
  assert.deepEqual(P("Pull · Latzug 8x90"), { split: "Pull", exercise: "Latzug", sets: 1, reps: 8, weight: 90, place: null, entry: true });
  assert.deepEqual(P("Legs 3x10x180"), { split: "Legs", exercise: "Beinpresse", sets: 3, reps: 10, weight: 180, place: null, entry: true });
  assert.deepEqual(P("Push 6x100 @Bali"), { split: "Push", exercise: "Bankdrücken", sets: 1, reps: 6, weight: 100, place: "Bali", entry: true });
  assert.deepEqual(P("Push"), { split: "Push", exercise: "Bankdrücken", sets: null, reps: null, weight: null, place: null, entry: false });
});

test("Parser: Schreibweisen, kg, Komma-Dezimalen, Aliase", () => {
  assert.equal(P("push 6 x 82,5 kg").weight, 82.5);
  assert.equal(P("LEG DAY 3×10×180kg").split, "Legs");
  assert.equal(P("Beine 12x200").exercise, "Beinpresse");
  assert.deepEqual([P("Bench 5x100").split, P("Bench 5x100").exercise], ["Push", "Bankdrücken"]);
  assert.deepEqual([P("Lat Pulldown 10x70").split, P("Lat Pulldown 10x70").exercise], ["Pull", "Latzug"]);
  assert.equal(P("Leg Press 3x12x160 @Gold's Gym Canggu").place, "Gold's Gym Canggu");
  assert.equal(P("Pull · Lat 8x90.5").weight, 90.5);
});

test("Parser: Beschreibung wird geprüft, Unbekanntes zählt als Einheit ohne Eintrag", () => {
  assert.deepEqual(P("Push", "Bankdrücken 6x100 @Bali"), { split: "Push", exercise: "Bankdrücken", sets: 1, reps: 6, weight: 100, place: "Bali", entry: true });
  assert.equal(P("Gym Bali"), null);
  assert.equal(P("Gewichtstraining am Morgen", "war gut"), null);
  assert.equal(P("Push heute ohne Zahlen").entry, false);
});

test("1RM nach Epley: Gewicht × (1 + Wdh./30)", () => {
  assert.equal(G.epley(100, 6), 120);
  assert.equal(G.epley(90, 8), 114);
  assert.ok(Math.abs(G.epley(82.5, 10) - 110) < 1e-9);
});

test("PR: standardmäßig alle Hauptübungen über alle Orte; mit gym.perPlace Maschinen nur am selben Ort", () => {
  const s = (start, name) => ({ start, name, desc: "", sec: 3600 });
  const sessions = G.gymSessions([
    s("2026-11-01T10:00", "Push 6x100 @Bali"),     // 120
    s("2026-11-03T10:00", "Push 5x105 @Kuta"),     // 122,5 → PR (über alle Orte)
    s("2026-11-02T10:00", "Pull · Latzug 8x90 @Bali"),   // 114
    s("2026-11-05T10:00", "Pull · Latzug 8x100 @Kuta"),  // 126,7 – anderer Ort, erster Eintrag dort → kein PR
    s("2026-11-08T10:00", "Pull · Latzug 10x90 @Bali"),  // 120 → PR am Ort Bali
    s("2026-11-09T10:00", "Pull · Latzug 8x80"),         // ohne Ort → „unbekannt“, erster Eintrag
  ], []);
  const bench = G.exerciseHistory(sessions, "Bankdrücken");
  assert.deepEqual(bench.map((e) => [e.e1rm, e.pr]), [[120, false], [122.5, true]]);
  // Standard (perPlace leer): Latzug über alle Orte – 8×100 in Kuta ist PR, 10×90 in Bali danach nicht mehr
  const lat = G.exerciseHistory(sessions, "Latzug");
  assert.deepEqual(lat.map((e) => [e.place, e.pr, e.compareKey]), [["Bali", false, "alle"], ["Kuta", true, "alle"], ["Bali", false, "alle"], ["unbekannt", false, "alle"]]);
  // mit perPlace: nur am selben Ort
  const latP = G.exerciseHistory(sessions, "Latzug", { perPlace: ["Latzug", "Beinpresse"] });
  assert.deepEqual(latP.map((e) => [e.place, e.pr, e.first]), [["Bali", false, true], ["Kuta", false, true], ["Bali", true, false], ["unbekannt", false, true]]);
});

test("Einheiten: Garmin-Titel vor Strava-Namen (±10 min), Strava-only bleibt erhalten", () => {
  const sessions = G.gymSessions(
    [{ start: "2026-11-03T08:45", name: "Push 6x100 @Bali", desc: "", sec: 4297 }],
    [{ date: new Date("2026-11-03T08:48"), name: "Push", sec: 4300 }, { date: new Date("2026-11-02T10:35"), name: "Leg Day", sec: 5911 }],
  );
  assert.equal(sessions.length, 2);
  assert.deepEqual(sessions.map((x) => [x.source, x.split]), [["Strava", "Legs"], ["Garmin", "Push"]]);
  assert.equal(sessions[1].parsed.weight, 100);
});

test("Split-Zählung pro Zeitraum", () => {
  const sessions = G.gymSessions([
    { start: "2026-11-02T10:00", name: "Legs" }, { start: "2026-11-03T10:00", name: "Push" },
    { start: "2026-11-04T10:00", name: "Pull" }, { start: "2026-11-05T10:00", name: "Gym Bali" },
    { start: "2026-10-28T10:00", name: "Push" },
  ], []);
  assert.deepEqual(G.splitCounts(sessions, "2026-11-02", "2026-11-08"), { Push: 1, Pull: 1, Legs: 1, ohne: 1, total: 4 });
});

test("Garmin-„Krafttraining“, das in Strava Klettern ist, zählt nicht als Gym", () => {
  const sessions = G.gymSessions(
    [{ start: "2026-10-18T11:04", name: "Krafttraining" }, { start: "2026-11-02T10:35", name: "Krafttraining" }],
    [{ date: new Date("2026-11-02T10:35"), name: "Leg Day" }],
    undefined,
    [{ date: new Date("2026-10-18T11:04"), name: "Klettern Kalymnos" }],
  );
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].split, "Legs");   // Garmin-Titel unbrauchbar → Strava-Name „Leg Day“
});

test("Strava-Beschreibung wird geprüft (Titel ohne Split, „Push“ in der Beschreibung)", () => {
  const sessions = G.gymSessions(
    [{ start: "2026-10-30T15:00", name: "Krafttraining" }],
    [{ date: new Date("2026-10-30T15:00"), name: "Maxed out Abu Dhabi Gym", desc: "Push" },
     { date: new Date("2026-10-26T10:15"), name: "Gewichtstraining am Morgen", desc: "Push · Bankdrücken 6x95" }],
  );
  assert.deepEqual(sessions.map((x) => x.split), ["Push", "Push"]);
  assert.equal(sessions[0].parsed.weight, 95);
});

/* ---------- Doppelte Progression ---------- */
// Einheiten wie in der App: Garmin-Titel → gymSessions (Split, Übung, Eintrag, Ort)
const sess = (list) => G.gymSessions(list.map(([start, name], i) => ({ id: String(i), start, name, desc: "", sec: 3600 })), [], {});
const day = (i) => `2026-10-${String(1 + i).padStart(2, "0")}T09:00`;
const bench = G.progOf("Bankdrücken"), lat = G.progOf("Latzug"), leg = G.progOf("Beinpresse");

test("Progression: Startwerte je Übung, anpassbar über cfg.progression", () => {
  assert.deepEqual([bench.reps, bench.step, lat.reps, lat.step, leg.reps, leg.step, bench.stagnation], [[6, 8], 2.5, [8, 12], 5, [8, 12], 10, 3]);
  const own = G.progOf("Bankdrücken", { progression: { "Bankdrücken": { reps: [5, 7] }, stagnation: 4 } });
  assert.deepEqual([own.reps, own.step, own.stagnation], [[5, 7], 2.5, 4]);
});

test("Nächstes Ziel: oberes Ende → schwerer, im Bereich → 1 Wdh. mehr, darunter → unteres Ende", () => {
  assert.deepEqual(G.nextTarget({ sets: 1, reps: 8, weight: 100 }, bench), { sets: 1, reps: 6, weight: 102.5, rule: "up" });
  assert.deepEqual(G.nextTarget({ sets: 1, reps: 9, weight: 100 }, bench), { sets: 1, reps: 6, weight: 102.5, rule: "up" });   // darüber
  assert.deepEqual(G.nextTarget({ sets: 1, reps: 6, weight: 100 }, bench), { sets: 1, reps: 7, weight: 100, rule: "rep" });
  assert.deepEqual(G.nextTarget({ sets: 1, reps: 7, weight: 82.5 }, bench), { sets: 1, reps: 8, weight: 82.5, rule: "rep" });
  assert.deepEqual(G.nextTarget({ sets: 1, reps: 4, weight: 105 }, bench), { sets: 1, reps: 6, weight: 105, rule: "low" });
});

test("Nächstes Ziel bei Sätzen: gilt pro Satz, Satzzahl bleibt", () => {
  assert.deepEqual(G.nextTarget({ sets: 3, reps: 10, weight: 180 }, leg), { sets: 3, reps: 11, weight: 180, rule: "rep" });
  assert.deepEqual(G.nextTarget({ sets: 3, reps: 12, weight: 180 }, leg), { sets: 3, reps: 8, weight: 190, rule: "up" });
  const plan = G.liftPlan(sess([[day(0), "Legs 3x10x180 @Bali"]]), "Beinpresse", {});
  assert.deepEqual(plan.target, { sets: 3, reps: 11, weight: 180, rule: "rep" });
});

test("Standard: nächstes Ziel aus dem letzten Eintrag, egal an welchem Ort", () => {
  const s = sess([[day(0), "Pull · Latzug 7x80 @Abu Dhabi"], [day(2), "Push @Bali"]]);
  const p = G.liftPlan(s, "Latzug", {});
  assert.equal(p.perPlace, false); assert.equal(p.place, null); assert.equal(p.noEntryAtPlace, false);
  assert.deepEqual(p.target, { sets: 1, reps: 8, weight: 80, rule: "low" });   // Standardbereich Latzug 8–12 → 7 Wdh. liegen darunter
  const s2 = sess([[day(0), "Legs 10x240 @Abu Dhabi"], [day(2), "Legs 8x200 @Bali"]]);
  const p2 = G.liftPlan(s2, "Beinpresse", {});
  assert.equal(p2.entries.length, 2); assert.equal(p2.last.place, "Bali");
});

const PP = { perPlace: ["Latzug", "Beinpresse"] };
test("Mit gym.perPlace: nur Einträge vom aktuellen Ort, kein Übertrag von anderen Orten", () => {
  // Latzug in Abu Dhabi, danach Gym-Einheit in Bali ohne Latzug-Eintrag → aktueller Ort Bali
  const s1 = sess([[day(0), "Pull · Latzug 10x80 @Abu Dhabi"], [day(2), "Push @Bali"]]);
  assert.equal(G.currentPlace(s1), "Bali");
  const p1 = G.liftPlan(s1, "Latzug", PP);
  assert.equal(p1.place, "Bali"); assert.equal(p1.noEntryAtPlace, true); assert.equal(p1.target, null); assert.equal(p1.last, null);
  // erster Eintrag in Bali: Ziel nur daraus, nicht aus Abu Dhabi
  const s2 = sess([[day(0), "Pull · Latzug 12x80 @Abu Dhabi"], [day(2), "Pull · Latzug 8x60 @Bali"]]);
  const p2 = G.liftPlan(s2, "Latzug", PP);
  assert.deepEqual(p2.target, { sets: 1, reps: 9, weight: 60, rule: "rep" });
  assert.equal(p2.entries.length, 1); assert.equal(p2.reached, false); assert.equal(p2.prevTarget, null);
  // Bankdrücken ist keine Maschine: zählt über alle Orte
  const s3 = sess([[day(0), "Push 7x100 @Abu Dhabi"], [day(2), "Legs @Bali"]]);
  assert.deepEqual(G.liftPlan(s3, "Bankdrücken", PP).target, { sets: 1, reps: 8, weight: 100, rule: "rep" });
  // gar kein Eintrag
  const p4 = G.liftPlan(sess([[day(0), "Pull @Bali"]]), "Latzug", PP);
  assert.equal(p4.noEntries, true); assert.equal(p4.noEntryAtPlace, false);
});

test("„Ziel erreicht“: neuester Eintrag erreicht oder übertrifft das Ziel aus dem Eintrag davor", () => {
  const plan = (titles) => G.liftPlan(sess(titles.map((t, i) => [day(i), t])), "Bankdrücken", {});
  assert.equal(plan(["Push 6x100", "Push 7x100"]).reached, true);        // Ziel 7×100 genau
  assert.equal(plan(["Push 6x100", "Push 8x100"]).reached, true);        // übertroffen
  assert.equal(plan(["Push 8x100", "Push 6x102,5"]).reached, true);      // nach Erhöhung
  assert.equal(plan(["Push 6x100", "Push 6x105"]).reached, true);        // schwerer, Wdh. im Bereich
  assert.equal(plan(["Push 6x100", "Push 6x100"]).reached, false);
  assert.equal(plan(["Push 6x100", "Push 4x110"]).reached, false);       // schwerer, aber unter dem Bereich
  assert.equal(plan(["Push 6x100"]).reached, false);                     // kein vorheriges Ziel
  const sets = G.liftPlan(sess([[day(0), "Legs 3x10x180"], [day(1), "Legs 2x11x180"]]), "Beinpresse", {});
  assert.equal(sets.reached, false);                                     // ein Satz zu wenig
  const checks = G.targetChecks(sess([[day(0), "Push 6x100"], [day(1), "Push 7x100"], [day(2), "Push 7x100"]]), "Bankdrücken", {});
  assert.deepEqual(checks.map((x) => x.reached), [null, true, false]);
});

test("Stagnation: kein neues bestes 1RM in den letzten 3 Einträgen (Standard über alle Orte, mit perPlace am selben Ort)", () => {
  const plan = (titles, ex = "Bankdrücken", cfg = {}) => G.liftPlan(sess(titles.map((t, i) => [day(i), t])), ex, cfg);
  assert.equal(plan(["Push 7x100", "Push 6x100", "Push 7x100", "Push 6x100"]).stagnation, true);
  assert.equal(plan(["Push 7x100", "Push 6x100", "Push 8x100", "Push 6x100"]).stagnation, false);   // 8×100 = neues 1RM
  assert.equal(plan(["Push 7x100", "Push 6x100", "Push 7x100"]).stagnation, false);                 // erst 2 Einträge nach dem Bestwert
  const lat4 = ["Pull · Latzug 10x80 @Bali", "Pull · Latzug 9x80 @Bali", "Pull · Latzug 12x90 @Abu Dhabi", "Pull · Latzug 10x80 @Bali", "Pull · Latzug 10x80 @Bali"];
  // Standard: 12×90 in Abu Dhabi ist ein neues bestes 1RM (über alle Orte) → danach erst 2 Einträge, keine Stagnation
  const all = plan(lat4, "Latzug");
  assert.equal(all.entries.length, 5); assert.equal(all.stagnation, false);
  // mit perPlace: Fortschritt an einem anderen Ort zählt nicht
  const p = plan(lat4, "Latzug", PP);
  assert.equal(p.place, "Bali"); assert.equal(p.entries.length, 4); assert.equal(p.stagnation, true);
  // Schwelle anpassbar
  assert.equal(G.liftPlan(sess(["Push 7x100", "Push 6x100", "Push 7x100", "Push 6x100"].map((t, i) => [day(i), t])), "Bankdrücken", { progression: { stagnation: 4 } }).stagnation, false);
});

test("1RM-Ziel: bestes geschätztes 1RM, Prozent, erreicht; ohne Ziel nichts", () => {
  const goals = { goals: { "Bankdrücken": 100, "Latzug": 140, "Beinpresse": 300 } };
  const s = sess([[day(0), "Push 6x80"], [day(1), "Push 5x85 @Bali"], [day(2), "Push 8x75"]]);
  const gp = G.goalProgress(s, "Bankdrücken", goals);
  assert.equal(gp.goal, 100);
  assert.equal(gp.current, 99.2);                 // 85 × (1 + 5/30) = 99,17 – bester Eintrag, ortsübergreifend
  assert.equal(gp.best.weight, 85); assert.equal(gp.pct, 99); assert.equal(gp.reached, false); assert.equal(gp.place, null);
  const done = G.goalProgress(sess([[day(0), "Push 6x84"]]), "Bankdrücken", goals);   // 84 × 1,2 = 100,8
  assert.equal(done.reached, true); assert.equal(done.pct, 101);
  // kein Ziel konfiguriert → null
  assert.equal(G.goalProgress(s, "Bankdrücken", {}), null);
  assert.equal(G.goalProgress(s, "Bankdrücken", { goals: { "Latzug": 140 } }), null);
});

test("1RM-Ziel: Standard bestes 1RM über alle Orte; mit perPlace nur der aktuelle Ort", () => {
  const s = sess([[day(0), "Legs 10x240 @Abu Dhabi"], [day(2), "Legs 8x200 @Bali"]]);
  const all = G.goalProgress(s, "Beinpresse", { goals: { "Beinpresse": 300 } });
  assert.equal(all.perPlace, false); assert.equal(all.place, null);
  assert.equal(all.current, 320); assert.equal(all.pct, 107); assert.equal(all.reached, true);   // 240 × (1 + 10/30) aus Abu Dhabi
  const goals = { goals: { "Beinpresse": 300 }, ...PP };
  const gp = G.goalProgress(s, "Beinpresse", goals);
  assert.equal(gp.place, "Bali"); assert.equal(gp.perPlace, true);
  assert.equal(gp.current, 253.3); assert.equal(gp.pct, 84);   // 200 × (1 + 8/30), nicht die 320 aus Abu Dhabi
  // aktueller Ort ohne Eintrag → kein aktueller Wert
  const none = G.goalProgress(sess([[day(0), "Legs 10x240 @Abu Dhabi"], [day(2), "Push @Bali"]]), "Beinpresse", goals);
  assert.equal(none.place, "Bali"); assert.equal(none.current, null); assert.equal(none.pct, 0); assert.equal(none.reached, false);
});

test("Anzeigename: Garmin-Titel bei Krafteinheiten, sonst Strava-Name", () => {
  const garmin = [
    { start: "2026-11-04T16:53", name: "Krafttraining", sec: 4436 },        // nur generisch → Strava-Name
    { start: "2026-11-06T09:51", name: "Push 5×70kg @Bali", sec: 5727 },    // erkannter Gym-Titel → Garmin
    { start: "2026-11-07T18:00", name: "Pull @Bali", sec: 3600 },
  ];
  const strava = [
    { date: new Date("2026-11-04T16:53"), name: "Pull", sec: 4436 },
    { date: new Date("2026-11-06T09:55"), name: "Pull", sec: 5727 },        // 4 min daneben → gleiche Einheit
    { date: new Date("2026-11-08T08:00"), name: "Gewichtstraining am Morgen", sec: 3000 },   // ohne Garmin-Einheit
    { date: new Date("2026-11-07T18:20"), name: "Abendtraining", sec: 3600 },               // 20 min daneben → nicht dieselbe
  ];
  const sessions = G.gymSessions(garmin, strava, {});
  assert.equal(G.displayName(strava[0], sessions), "Pull");
  assert.equal(G.displayName(strava[1], sessions), "Push 5×70kg @Bali");
  assert.equal(G.displayName(strava[2], sessions), "Gewichtstraining am Morgen");
  assert.equal(G.displayName(strava[3], sessions), "Abendtraining");
  assert.equal(G.displayName({ date: new Date("2026-11-06T09:51"), name: "Pull" }, []), "Pull");   // ohne Garmin-Daten
});

test("Weighted Pull-ups: Hauptübung für Pull, 1RM mit Körpergewicht, Ziel 50 kg Zusatz", () => {
  // Konfiguration wie in js/data.js
  global.window = {}; delete require.cache[require.resolve("../js/data.js")]; require("../js/data.js");
  const cfg = { ...global.window.TRAINING.gym, bodyKg: 73.9 };
  const p = (t) => G.parseGymTitle(t, "", cfg);
  assert.deepEqual(p("Pull 5x20 @Ubud"), { split: "Pull", exercise: "Weighted Pull-ups", sets: 1, reps: 5, weight: 20, place: "Ubud", entry: true });
  assert.equal(p("Weighted Pull-ups 3x5x15").exercise, "Weighted Pull-ups");
  assert.equal(p("Pull ups 8x10").exercise, "Weighted Pull-ups");
  assert.equal(p("Klimmzüge 6x12,5").weight, 12.5);
  assert.equal(p("Pull · Latzug 8x90").exercise, "Latzug");   // Latzug bleibt Latzug, zählt nicht als Klimmzug
  // 1RM: (73,9 + 20) × (1 + 5/30) − 73,9 = 35,65 statt 23,3 (nur Zusatzgewicht)
  assert.ok(Math.abs(G.oneRepMax(20, 5, 73.9) - 35.65) < 0.01);
  assert.ok(Math.abs(G.oneRepMax(20, 5, 0) - G.epley(20, 5)) < 1e-9);   // ohne Körpergewicht wie Epley
  assert.ok(Math.abs(G.oneRepMax(50, 1, 73.9) - 54.13) < 0.01);         // 1 Wdh. mit 50 kg ≈ Ziel erreicht
  const s = G.gymSessions([
    { id: "1", start: "2026-11-12T10:00", name: "Pull 5x20 @Ubud", desc: "", sec: 3600 },
    { id: "2", start: "2026-11-15T10:00", name: "Pull 6x20 @Ubud", desc: "", sec: 3600 },
    { id: "3", start: "2026-11-16T10:00", name: "Push 6x100", desc: "", sec: 3600 },
  ], [], cfg);
  const h = G.exerciseHistory(s, "Weighted Pull-ups", cfg);
  assert.deepEqual(h.map((e) => e.e1rm), [35.7, 38.8]);
  assert.equal(h[1].pr, true);
  assert.equal(G.exerciseHistory(s, "Bankdrücken", cfg)[0].e1rm, 120);   // andere Übungen unverändert (Epley)
  const gp = G.goalProgress(s, "Weighted Pull-ups", cfg);
  assert.equal(gp.goal, 50); assert.equal(Math.round(gp.current), 39); assert.equal(gp.reached, false);
  const plan = G.liftPlan(s, "Weighted Pull-ups", cfg);
  assert.deepEqual([plan.target.reps, plan.target.weight], [7, 20]);   // 5–8 Wdh., dann +2,5 kg
});

test("Körpergewicht: der neuere Wert aus Garmin-Waage und eigenem Eintrag", () => {
  const days = [{ date: "2026-10-02", weight: 74.7 }, { date: "2026-10-10", weight: 73.9 }, { date: "2026-11-01" }];
  const own = { kg: 75, date: "2026-11-11" };
  assert.deepEqual(G.currentBodyKg(days, own, 73), { kg: 75, date: "2026-11-11", source: "eigener Eintrag" });
  assert.deepEqual(G.currentBodyKg(days.concat({ date: "2026-11-20", weight: 74.2 }), own, 73), { kg: 74.2, date: "2026-11-20", source: "Garmin" });   // neuere Waage gewinnt
  assert.equal(G.currentBodyKg([{ date: "2026-11-11", weight: 76 }], own).source, "eigener Eintrag");   // gleicher Tag: eigener Eintrag
  assert.deepEqual(G.currentBodyKg(days, null, 73), { kg: 73.9, date: "2026-10-10", source: "Garmin" });
  assert.deepEqual(G.currentBodyKg([], null, 73), { kg: 73, date: null, source: "Strava-Profil" });
  assert.equal(G.currentBodyKg([], null, null), null);
  assert.ok(Math.abs(G.oneRepMax(20, 5, 75) - 35.83) < 0.01);   // 5 × 20 kg bei 75 kg
});

/* ---------- Oberkörper + 2× Legs (ab 12.01.2027) ---------- */
// Konfiguration wie in der App: js/data.js (gym) mit den Saisonphasen für den Standard-Ort
const dataCfg = (extra = {}) => {
  global.window = {}; delete require.cache[require.resolve("../js/data.js")]; require("../js/data.js");
  const T = global.window.TRAINING;
  return { ...T.gym, phases: T.season.phases, bodyKg: 73.9, ...extra };
};
const LEGS2 = [{ exercise: "Beinpresse", sets: 4, reps: 10, weight: 200 }, { exercise: "Beinstrecker", sets: 3, reps: 12, weight: 60 }];

test("Oberkörper: eigener Split mit Hauptübung Bankdrücken (oberkörper, oberkoerper, upper body, upper)", () => {
  const exp = { split: "Oberkörper", exercise: "Bankdrücken", sets: 4, reps: 6, weight: 80, place: null, entry: true };
  assert.deepEqual(P("Oberkörper 4x6x80"), exp);
  assert.deepEqual(G.parseGymTitle("Oberkörper 4x6x80", "", dataCfg()), exp);
  for (const t of ["oberkoerper 4x6x80", "Upper body 4x6x80", "UPPER 4x6x80"]) assert.equal(P(t).split, "Oberkörper", t);
  // „Upper“ statt „Oberkörper“, Groß- und Kleinschreibung egal, auch zusammengeschrieben und mit den echten Einstellungen
  for (const w of ["Upper", "upper", "UPPER", "uPPer", "Upper Body", "upperbody", "Upperbody", "UPPERBODY", "Upper-Body", "Upper Day"]) {
    for (const cfg of [undefined, dataCfg()]) {
      assert.equal(G.parseGym(w, "", cfg).split, "Oberkörper", w);
      assert.deepEqual(G.parseGym(`${w} 3x6x80`, "", cfg).entries, [{ exercise: "Bankdrücken", sets: 3, reps: 6, weight: 80 }], w);
    }
  }
  assert.deepEqual(P("Oberkörper"), { split: "Oberkörper", exercise: "Bankdrücken", sets: null, reps: null, weight: null, place: null, entry: false });
  assert.equal(G.parseGymTitle("Oberkörper", "", dataCfg()).split, "Oberkörper");
});

test("Mehrere Einträge pro Einheit: Teile an + ; | · und Zeilenumbruch (nicht am Komma), Titel und Beschreibung", () => {
  for (const cfg of [undefined, dataCfg()]) {
    const E = (t, d) => G.parseGym(t, d, cfg);
    assert.deepEqual(E("Legs 4x10x200 + Beinstrecker 3x12x60").entries, LEGS2);
    assert.deepEqual(E("Legs 4x10x200", "Beinstrecker 3x12x60").entries, LEGS2);
    for (const sep of [";", "|", "·", "\n"]) assert.deepEqual(E(`Legs 4x10x200 ${sep} Beinstrecker 3x12x60`).entries, LEGS2, JSON.stringify(sep));
    assert.equal(E("Legs 4x10x200 + Beinstrecker 3x12x60").split, "Legs");
    // Komma ist ein Dezimalzeichen, kein Trenner
    assert.deepEqual(E("Legs 4x10x202,5").entries, [{ exercise: "Beinpresse", sets: 4, reps: 10, weight: 202.5 }]);
    // bisherige Felder = erster Eintrag (parseGymTitle liefert wie bisher nur diesen)
    assert.deepEqual(G.parseGymTitle("Legs 4x10x200 + Beinstrecker 3x12x60", "", cfg), { split: "Legs", exercise: "Beinpresse", sets: 4, reps: 10, weight: 200, place: null, entry: true });
    // in den Einheiten: parsed.entries, die bisherigen Felder bleiben der erste Eintrag
    const s = G.gymSessions([{ start: "2026-12-07T09:00", name: "Legs 4x10x200", desc: "Beinstrecker 3x12x60" }], [], cfg);
    assert.deepEqual(s[0].parsed.entries, LEGS2);
    assert.deepEqual([s[0].split, s[0].parsed.exercise, s[0].parsed.sets, s[0].parsed.reps, s[0].parsed.weight, s[0].parsed.entry], ["Legs", "Beinpresse", 4, 10, 200, true]);
  }
});

test("Beinstrecker: eigene Übung (beinstrecker, beinstrecken, leg extension(s), leg ext.), nicht Beinpresse", () => {
  for (const cfg of [undefined, dataCfg()]) {
    const p = (t) => G.parseGymTitle(t, "", cfg);
    assert.deepEqual(p("Leg extension 3x12x60"), { split: "Legs", exercise: "Beinstrecker", sets: 3, reps: 12, weight: 60, place: null, entry: true });
    for (const t of ["Beinstrecker 3x12x60", "beinstrecken 3x12x60", "Leg extensions 3x12x60", "Leg ext. 3x12x60"]) assert.equal(p(t).exercise, "Beinstrecker", t);
    assert.equal(p("Beinstrecker 3x12x60").split, "Legs");          // nur die Übung im Titel → Leg Day
    assert.equal(p("Leg Press 3x12x160").exercise, "Beinpresse");   // Beinpresse bleibt Beinpresse
  }
});

test("Bisherige Formate: gleiches Ergebnis, je genau ein Eintrag", () => {
  assert.deepEqual(P("Pull · Latzug 8x90"), { split: "Pull", exercise: "Latzug", sets: 1, reps: 8, weight: 90, place: null, entry: true });
  assert.deepEqual(P("Push 6x100 @Bali"), { split: "Push", exercise: "Bankdrücken", sets: 1, reps: 6, weight: 100, place: "Bali", entry: true });
  assert.deepEqual(G.parseGym("Pull · Latzug 8x90").entries, [{ exercise: "Latzug", sets: 1, reps: 8, weight: 90 }]);
  const push = G.parseGym("Push 6x100 @Bali");
  assert.deepEqual([push.place, push.entries], ["Bali", [{ exercise: "Bankdrücken", sets: 1, reps: 6, weight: 100 }]]);
  assert.deepEqual(G.parseGym("Push").entries, []);
  assert.equal(G.parseGym("Gym Bali"), null);
  // Beschreibung wiederholt den Titel: kein doppelter Eintrag
  assert.deepEqual(G.parseGym("Legs 4x10x200 @Bali", "Legs 4x10x200").entries, [LEGS2[0]]);
});

test("Ort: ohne @Ort ab 28.12.2026 (wieder zu Hause) Konstanz, nicht in Reise-Phasen und im Trainingslager; alte Bali-Werte bleiben", () => {
  const c = dataCfg();
  const s = G.gymSessions([
    { start: "2026-11-05T09:32", name: "Legs 8×200kg @Bali" },
    { start: "2026-12-27T10:00", name: "Legs 4x10x150" },                          // letzter Reisetag
    { start: "2027-01-15T09:00", name: "Legs 4x10x200 + Beinstrecker 3x12x60" },
    { start: "2027-01-22T09:00", name: "Oberkörper 4x6x80 @Fitnesspark" },          // eigener Ort bleibt
    { start: "2027-02-22T09:00", name: "Legs 4x10x180" },                          // Trainingslager
    { start: "2027-05-10T09:00", name: "Legs 4x10x150" },                          // Reise (Mai)
    { start: "2027-06-03T09:00", name: "Legs 4x10x210" },                          // wieder zu Hause
  ], [], c);
  assert.deepEqual(s.map((x) => x.parsed.place), ["Bali", null, "Konstanz", "Fitnesspark", null, null, "Konstanz"]);
  assert.deepEqual(G.exerciseHistory(s, "Beinpresse", c).map((e) => e.place), ["Bali", "unbekannt", "Konstanz", "unbekannt", "unbekannt", "Konstanz"]);
  // ohne defaultPlace (Standard): wie bisher kein Ort
  assert.equal(G.gymSessions([{ start: "2027-01-15T09:00", name: "Legs 4x10x200" }], [])[0].parsed.place, null);
});

test("Maschinen: ab 12.01. Bestwert, nächstes Ziel und Stagnation nur aus Einträgen in Konstanz", () => {
  const list = [
    { start: "2026-11-10T10:49", name: "Legs 8×235kg @Bali" },                        // 1RM 297,7 – anderer Ort
    { start: "2027-01-15T09:00", name: "Legs 4x6x200 + Beinstrecker 3x12x60" },
    { start: "2027-01-18T09:00", name: "Legs 4x7x200 + Beinstrecker 3x13x60" },       // Bestwerte in Konstanz
    { start: "2027-01-21T09:00", name: "Legs 4x6x200 + Beinstrecker 3x12x60" },
    { start: "2027-01-25T09:00", name: "Legs 4x7x200 + Beinstrecker 3x13x60" },
    { start: "2027-01-28T09:00", name: "Legs 4x6x200 + Beinstrecker 3x12x60" },
    { start: "2027-05-10T09:00", name: "Legs 4x8x250 + Beinstrecker 3x15x80 @Hotel Gym" },   // Reise (Mai), schwerer
  ];
  const c = dataCfg({ today: "2027-05-20" }), s = G.gymSessions(list, [], c);
  const bp = G.liftPlan(s, "Beinpresse", c);
  assert.equal(bp.place, "Konstanz");
  assert.deepEqual(bp.entries.map((e) => e.date), ["2027-01-15", "2027-01-18", "2027-01-21", "2027-01-25", "2027-01-28"]);
  assert.deepEqual(bp.target, { sets: 4, reps: 7, weight: 200, rule: "rep" });   // aus 4×6×200 in Konstanz, nicht aus dem Mai
  assert.equal(bp.stagnation, true);                                             // seit 4×7×200 kein neues bestes 1RM in Konstanz
  const gp = G.goalProgress(s, "Beinpresse", c);
  assert.deepEqual([gp.place, gp.current, gp.pct], ["Konstanz", 246.7, 82]);     // 200 × (1 + 7/30), nicht 316,7 aus dem Mai
  const bs = G.liftPlan(s, "Beinstrecker", c);
  assert.deepEqual([bs.place, bs.entries.length, bs.stagnation], ["Konstanz", 5, true]);
  assert.deepEqual(bs.target, { sets: 3, reps: 13, weight: 60, rule: "rep" });
  assert.equal(G.goalProgress(s, "Beinstrecker", c), null);                      // kein Ziel
  // Bankdrücken ist keine Maschine: wie bisher über alle Orte
  assert.equal(G.liftPlan(G.gymSessions([{ start: "2026-11-14T10:06", name: "Push 7×70kg @Bali" }, { start: "2027-01-22T09:00", name: "Oberkörper 4x6x80" }], [], c), "Bankdrücken", c).entries.length, 2);
  // ab 12.01. noch kein Eintrag in Konstanz: kein Ziel aus Bali
  const early = G.liftPlan(G.gymSessions(list.slice(0, 1), [], c), "Beinpresse", dataCfg({ today: "2027-01-18" }));
  assert.deepEqual([early.place, early.noEntryAtPlace, early.target, early.last], ["Konstanz", true, null, null]);
  // vor dem 12.01. (Reise): wie bisher der aktuelle Ort
  const now = G.liftPlan(G.gymSessions(list.slice(0, 1), [], c), "Beinpresse", dataCfg({ today: "2026-12-06" }));
  assert.deepEqual([now.place, now.entries.length], ["Bali", 1]);
});

test("Split-Zählung: zusätzlich Oberkörper (Oberkörper + Push + Pull), Push/Pull/Legs bleiben", () => {
  const sessions = G.gymSessions([
    { start: "2027-01-18T09:00", name: "Legs 4x10x200 + Beinstrecker 3x12x60" }, { start: "2027-01-19T09:00", name: "Push" },
    { start: "2027-01-20T09:00", name: "Pull" }, { start: "2027-01-21T09:00", name: "Leg Day" },
    { start: "2027-01-22T09:00", name: "Oberkörper 4x6x80" }, { start: "2027-01-23T09:00", name: "Gym" },
  ], []);
  const c = G.splitCounts(sessions, "2027-01-18", "2027-01-24");
  assert.equal(c.Oberkörper, 3);
  assert.deepEqual([c.Push, c.Pull, c.Legs, c.ohne, c.total], [1, 1, 2, 1, 6]);
});

test("Ziel-Übungen je Split (Heute) und Gruppe für die Karten", () => {
  const c = dataCfg();
  assert.deepEqual(G.liftsFor("Legs", c), ["Beinpresse", "Beinstrecker"]);
  assert.deepEqual(G.liftsFor("Oberkörper", c), ["Bankdrücken"]);
  assert.deepEqual(G.liftsFor("Push", c), ["Bankdrücken"]);
  assert.deepEqual(G.liftsFor("Pull", c), ["Weighted Pull-ups"]);
  assert.deepEqual(G.liftsFor(null, c), []);
  assert.deepEqual(["Oberkörper", "Push", "Pull", "Legs", null].map(G.groupOf), ["Oberkörper", "Oberkörper", "Oberkörper", "Legs", null]);
  assert.deepEqual(c.lifts.map((ex) => G.groupOf(G.splitOfExercise(ex, c))), ["Oberkörper", "Legs", "Legs"]);
});

test("Einstellungen in data.js: Karten, Maschinen, Standard-Ort, Progression Beinstrecker 10–15 Wdh. +5 kg", () => {
  const c = dataCfg();
  assert.deepEqual(c.lifts, ["Bankdrücken", "Beinpresse", "Beinstrecker"]);
  assert.deepEqual(c.perPlace, ["Beinpresse", "Beinstrecker"]);
  assert.deepEqual(c.defaultPlace, { place: "Konstanz", from: "2026-12-28" });
  assert.deepEqual(c.goals, { "Bankdrücken": 100, "Weighted Pull-ups": 50, "Beinpresse": 300 });   // unverändert, Beinstrecker ohne Ziel
  const p = G.progOf("Beinstrecker", c);
  assert.deepEqual([p.reps, p.step], [[10, 15], 5]);
  assert.deepEqual(G.nextTarget({ sets: 3, reps: 15, weight: 60 }, p), { sets: 3, reps: 10, weight: 65, rule: "up" });
  assert.deepEqual(G.nextTarget({ sets: 3, reps: 12, weight: 60 }, p), { sets: 3, reps: 13, weight: 60, rule: "rep" });
  assert.deepEqual([G.progOf("Bankdrücken", c).reps, G.progOf("Beinpresse", c).reps, G.progOf("Weighted Pull-ups", c).reps], [[6, 8], [5, 8], [5, 8]]);   // die anderen bleiben
  assert.equal(G.parseGymTitle("Pull 5x20 @Ubud", "", c).exercise, "Weighted Pull-ups");   // Klimmzüge weiter erkannt
});

test("Verlauf: eine Einheit mit zwei Übungen zählt in beiden Verläufen", () => {
  const s = G.gymSessions([{ start: "2027-01-15T09:00", name: "Legs 4x10x200 + Beinstrecker 3x12x60" }, { start: "2027-01-18T09:00", name: "Legs 4x11x200 + Beinstrecker 3x13x60" }], [], {});
  assert.deepEqual(G.exerciseHistory(s, "Beinpresse").map((e) => [e.date, e.sets, e.reps, e.weight]), [["2027-01-15", 4, 10, 200], ["2027-01-18", 4, 11, 200]]);
  assert.deepEqual(G.exerciseHistory(s, "Beinstrecker").map((e) => [e.date, e.sets, e.reps, e.weight, e.pr]), [["2027-01-15", 3, 12, 60, false], ["2027-01-18", 3, 13, 60, true]]);
});

console.log(`\n${n} Tests bestanden.`);
