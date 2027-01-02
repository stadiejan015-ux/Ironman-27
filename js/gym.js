/*
 * Gym-Tracker – reine Funktionen (kein DOM, kein Date.now()).
 * ------------------------------------------------------------
 *   parseGym(title, desc, cfg)       → { split, place, entries: [{ exercise, sets, reps, weight }], exercise, sets, reps,
 *                                      weight, entry } | null – alle Einträge; exercise … entry = erster Eintrag
 *   parseGymTitle(title, desc, cfg)  → { split, exercise, sets, reps, weight, place, entry } | null (nur der erste Eintrag)
 *   epley(weight, reps)              → geschätztes 1RM = Gewicht × (1 + Wdh./30)
 *   oneRepMax(weight, reps, bodyKg)  → wie epley; mit Körpergewicht (Klimmzüge): (KG + Zusatz) × (1 + Wdh./30) − KG
 *   currentBodyKg(garminDays, manual, fallback) → { kg, date, source }: der neuere von Garmin-Gewicht und eigenem Wert
 *   gymSessions(garminActs, stravaActs, cfg, otherActs) → Krafteinheiten (Garmin vor Strava, ±10 min zusammengeführt;
 *                                    in Strava anders eingetragene Einheiten, z. B. Klettern, fallen raus); parsed = parseGym,
 *                                    ohne @Ort ab cfg.defaultPlace.from der Standard-Ort (nicht in Reise und Trainingslager,
 *                                    aus cfg.phases)
 *   exerciseHistory(sessions, exercise, cfg) → Einträge (alle Einträge jeder Einheit) mit 1RM und PR-Markierung
 *   splitCounts(sessions, from, to)  → Einheiten je Split im Zeitraum; dazu .Oberkörper = Oberkörper + Push + Pull
 *   groupOf(split)                   → "Oberkörper" (Oberkörper, Push, Pull) | "Legs" | null
 *   splitOfExercise(exercise, cfg)   → Split einer Übung (cfg.exerciseSplit, sonst der Split, dessen Hauptübung sie ist)
 *   liftsFor(split, cfg)             → Übungen mit Ziel-Zeile für diesen Split (Hauptübung + passende cfg.lifts)
 *   nextTarget(entry, prog)          → nächstes Ziel nach doppelter Progression { sets, reps, weight, rule }
 *   currentPlace(sessions)           → Ort der letzten Gym-Einheit mit @Ort
 *   liftPlan(sessions, exercise, cfg) → nächstes Ziel, „Ziel erreicht“, Stagnation (Maschinen: nur am Vergleichsort –
 *                                      ab cfg.defaultPlace.from der Standard-Ort, davor der aktuelle Ort; Stichtag cfg.today)
 *   targetChecks(sessions, exercise, cfg) → je Eintrag: Ziel aus dem Eintrag davor und ob es erreicht wurde
 *   goalProgress(sessions, exercise, cfg) → Fortschritt zum 1RM-Ziel (cfg.goals), null ohne Ziel
 * Formate im Titel (oder in der Beschreibung): „Push 6x100“, „Pull · Latzug 8x90“, „Legs 3x10x180“, „Push 6x100 @Bali“,
 * „Oberkörper 4x6x80“, „Legs 4x10x200 + Beinstrecker 3x12x60“, „Push“ (Einheit ohne Eintrag). Mehrere Einträge: Titel und
 * Beschreibung werden an + ; | · und Zeilenumbrüchen geteilt (nicht am Komma, das ist ein Dezimalzeichen), jeder Teil mit
 * Zahlen ist ein Eintrag. „kg“ optional, Komma-Dezimalen erlaubt. @Ort gilt für die ganze Einheit.
 * Läuft im Browser (window.Gym) und in Node (require("./js/gym.js")).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Gym = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const DEFAULTS = {
    // Hauptübung je Split (Eintrag ohne Übungsnamen). Push vor Oberkörper: „Bench 5x100“ allein zählt wie bisher als Push.
    mainExercise: { Push: "Bankdrücken", Pull: "Latzug", Legs: "Beinpresse", Oberkörper: "Bankdrücken" },
    aliases: {
      "Bankdrücken": ["bankdrücken", "bankdruecken", "bench press", "bench"],
      "Latzug": ["latzug", "lat pulldown", "pulldown", "lat"],
      "Beinpresse": ["beinpresse", "leg press"],
      "Beinstrecker": ["beinstrecker", "beinstrecken", "leg extension", "leg extensions", "leg ext."],
    },
    splitKeywords: {
      Push: ["push"],
      Pull: ["pull"],
      Legs: ["leg day", "legday", "legs", "leg", "beine"],
      Oberkörper: ["oberkörper", "oberkoerper", "upper body", "upperbody", "upper"],
    },
    // Split einer Übung, die keine Hauptübung ist: „Beinstrecker 3x12x60“ allein ist ein Leg Day, Ziel-Zeile beim Leg Day
    exerciseSplit: { "Beinstrecker": "Legs" },
    lifts: null,         // Übungen mit Karte im Tab Training; null = die Hauptübungen
    perPlace: [],   // Übungen, die nur am selben Ort verglichen werden (z. B. Maschinen); leer = alle ortsübergreifend
    // { place, from }: Ort einer Einheit ohne @Ort ab from (JJJJ-MM-TT), nicht in Reise-Phasen (travel) und im
    // Trainingslager (key "camp") aus cfg.phases; für Maschinen ab from zugleich der einzige Vergleichsort
    defaultPlace: null,
    bodyweight: [], // Übungen mit Körpergewicht (Titel nennt das Zusatzgewicht); bodyKg setzt die Seite (Garmin-Gewicht)
    unknownPlace: "unbekannt",
    // Doppelte Progression: Wiederholungsbereich [unten, oben] und Gewichtsschritt (kg) je Hauptübung
    progression: {
      "Bankdrücken": { reps: [6, 8], step: 2.5 },
      "Latzug": { reps: [8, 12], step: 5 },
      "Beinpresse": { reps: [8, 12], step: 10 },
      "Beinstrecker": { reps: [10, 15], step: 5 },
      stagnation: 3,   // so viele Einträge ohne neues bestes 1RM → Hinweis
    },
  };
  const conf = (cfg) => ({ ...DEFAULTS, ...(cfg || {}) });
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const word = (w) => new RegExp(`(^|[^a-zäöüß])${esc(w)}(?=[^a-zäöüß]|$)`, "i");
  const num = (s) => parseFloat(String(s).replace(",", "."));

  function findFirst(text, map) {
    let best = null, pos = Infinity;
    for (const [key, words] of Object.entries(map)) {
      for (const w of words) {
        const m = text.match(word(w));
        if (m && m.index < pos) { pos = m.index; best = key; }
      }
    }
    return best;
  }

  const SEP = /[+;|·\r\n]/;   // Trenner zwischen Einträgen (nicht das Komma: Dezimalzeichen)
  // @Ort bis zum nächsten Trenner oder Komma; für die Suche nach Split und Übung wird der Ort ausgeblendet
  const PLACE = /@\s*([^@·,;|+\r\n]+?)\s*(?=$|[·,;|+\r\n])/;
  const noPlace = (t) => t.replace(/@[^·,;|+\r\n]*/g, " ");
  const NUM = "(\\d+(?:[.,]\\d+)?)", X = "\\s*[x×*]\\s*";
  const RE3 = new RegExp(`(\\d+)${X}(\\d+)${X}${NUM}\\s*(?:kg)?`, "i");   // Sätze × Wdh. × kg
  const RE2 = new RegExp(`(\\d+)${X}${NUM}\\s*(?:kg)?`, "i");               // Wdh. × kg (1 Satz)

  // Split einer Übung: eigene Zuordnung (exerciseSplit), sonst der Split, dessen Hauptübung sie ist (der erste)
  function splitOfEx(ex, c) {
    if (!ex) return null;
    if (c.exerciseSplit && c.exerciseSplit[ex]) return c.exerciseSplit[ex];
    return Object.keys(c.mainExercise).find((k) => c.mainExercise[k] === ex) || null;
  }
  const splitOfText = (t, c) => findFirst(t, c.splitKeywords) || splitOfEx(findFirst(t, c.aliases), c);

  // Alle Einträge einer Einheit aus Titel und Beschreibung (Teile an + ; | · und Zeilenumbrüchen). Übung eines Eintrags:
  // im Teil genannt, sonst die Hauptübung eines im Teil genannten Splits, sonst eine Übung aus einem Teil davor ohne
  // Zahlen („Beinstrecker · 3x12x60“), sonst die Hauptübung der Einheit. @Ort gilt für die ganze Einheit (Titel zuerst).
  function parseGym(title, desc, cfg) {
    const c = conf(cfg);
    const texts = [String(title || ""), String(desc || "")];
    const clean = texts.map(noPlace);
    const split = splitOfText(clean[0], c) || splitOfText(clean[1], c);
    if (!split) return null;
    const placeM = texts[0].match(PLACE) || texts[1].match(PLACE);
    const place = placeM ? placeM[1].trim() : null;
    const entries = [];
    let carry = null, fromTitle = 0;
    texts.forEach((t, ti) => {
      for (const part of t.split(SEP)) {
        const body = part.split("@")[0];
        const alias = findFirst(body, c.aliases), kw = findFirst(body, c.splitKeywords);
        const m3 = body.match(RE3), m2 = !m3 && body.match(RE2);
        if (!m3 && !m2) { if (alias) carry = alias; else if (kw) carry = null; continue; }
        // Teil nennt eine andere Übung („Rudern 3x10x50“): Eintrag unter diesem Namen, nie als Hauptübung gezählt
        const other = alias || kw ? "" : body.replace((m3 || m2)[0], " ").replace(/[^a-zäöüß\s'-]/gi, " ").replace(/\s+/g, " ").trim();
        const exercise = alias || (kw ? c.mainExercise[kw] : /[a-zäöüß]{2,}/i.test(other) ? other : carry) || c.mainExercise[split] || null;
        carry = null;
        const e = m3 ? { exercise, sets: +m3[1], reps: +m3[2], weight: num(m3[3]) } : { exercise, sets: 1, reps: +m2[1], weight: num(m2[2]) };
        // Beschreibung wiederholt einen Eintrag aus dem Titel → nicht doppelt zählen
        if (ti === 1 && entries.slice(0, fromTitle).some((x) => x.exercise === e.exercise && x.sets === e.sets && x.reps === e.reps && x.weight === e.weight)) continue;
        entries.push(e);
      }
      if (ti === 0) fromTitle = entries.length;
    });
    const first = entries[0] || null;
    // ohne Eintrag: Übung aus dem Titel; die Beschreibung nur, wenn der Titel keinen Split nennt
    const exercise = first ? first.exercise
      : findFirst(clean[0], c.aliases) || (findFirst(clean[0], c.splitKeywords) ? null : findFirst(clean[1], c.aliases)) || c.mainExercise[split] || null;
    return {
      split, exercise, sets: first ? first.sets : null, reps: first ? first.reps : null, weight: first ? first.weight : null,
      place, entry: !!first, entries,
    };
  }

  // Wie bisher: nur der erste Eintrag (ohne die Liste entries)
  function parseGymTitle(title, desc, cfg) {
    const p = parseGym(title, desc, cfg);
    if (!p) return null;
    const { entries, ...first } = p;   // eslint-disable-line no-unused-vars
    return first;
  }

  // Standard-Ort (cfg.defaultPlace) für eine Einheit ohne @Ort an diesem Tag, sonst null
  function defaultPlaceOn(day, c) {
    const d = c.defaultPlace;
    if (!d || !d.place || !d.from || day < d.from) return null;
    const ph = (c.phases || []).find((p) => p && p.from && p.to && day >= p.from && day <= p.to);
    return ph && (ph.travel || ph.key === "camp") ? null : d.place;
  }

  const epley = (weight, reps) => weight * (1 + reps / 30);
  // Mit Körpergewicht: Epley auf die ganze bewegte Last, danach wieder das Zusatzgewicht (z. B. 5 Klimmzüge mit 20 kg
  // bei 73,9 kg → 35,5 kg statt 23,3 kg, wenn man nur das Zusatzgewicht rechnen würde)
  const oneRepMax = (weight, reps, bodyKg) => (bodyKg > 0 ? Math.max(0, (bodyKg + weight) * (1 + reps / 30) - bodyKg) : epley(weight, reps));

  // Aktuelles Körpergewicht: der neuere Wert von Garmin (Waage) und eigenem Eintrag (gym.bodyWeight { kg, date });
  // bei gleichem Tag gilt der eigene Eintrag; ohne beides der Fallback (z. B. Strava-Profil)
  function currentBodyKg(garminDays, manual, fallback) {
    const g = (garminDays || []).filter((d) => d && d.weight != null).sort((a, b) => a.date.localeCompare(b.date)).pop();
    const m = manual && manual.kg > 0 ? manual : null;
    if (m && (!g || String(m.date || "") >= g.date.slice(0, 10))) return { kg: m.kg, date: m.date || null, source: "eigener Eintrag" };
    if (g) return { kg: g.weight, date: g.date.slice(0, 10), source: "Garmin" };
    return fallback > 0 ? { kg: fallback, date: null, source: "Strava-Profil" } : null;
  }

  /* ---------- Einheiten zusammenführen ---------- */
  // garminActs: [{ id, start: "YYYY-MM-DDTHH:MM", name, desc, sec }]  stravaActs: [{ date: Date|string, name, sec }]
  function gymSessions(garminActs, stravaActs, cfg, otherActs) {
    const c = conf(cfg);
    const toMin = (d) => (d instanceof Date ? d.getTime() : Date.parse(String(d).slice(0, 16))) / 60000;
    const others = (otherActs || []).map((o) => toMin(o.date));
    const out = (garminActs || [])
      .map((g) => ({ start: g.start, t: toMin(g.start), name: g.name, desc: g.desc || "", sec: g.sec || 0, source: "Garmin" }))
      // Garmin speichert z. B. Klettern als Krafttraining – ist es in Strava anders eingetragen, gilt Strava
      .filter((g) => !others.some((t) => Math.abs(t - g.t) <= 10) || (stravaActs || []).some((s) => Math.abs(toMin(s.date) - g.t) <= 10));
    for (const s of stravaActs || []) {
      const t = toMin(s.date);
      const twin = out.find((g) => Math.abs(g.t - t) <= 10);
      if (twin) { if (!parseGym(twin.name, twin.desc, c)) { twin.alt = s.name; twin.altDesc = s.desc || ""; } continue; }
      const d = s.date instanceof Date ? s.date : new Date(s.date);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      out.push({ start: iso, t, name: s.name, desc: s.desc || "", sec: s.sec || 0, source: "Strava" });
    }
    return out.sort((a, b) => a.t - b.t).map((s) => {
      const p = parseGym(s.name, s.desc, c) || (s.alt != null ? parseGym(s.alt, s.altDesc, c) : null);
      const home = p && !p.place ? defaultPlaceOn(String(s.start).slice(0, 10), c) : null;
      const parsed = home ? { ...p, place: home } : p;
      return { ...s, parsed, split: parsed ? parsed.split : null };
    });
  }

  // Anzeigename einer Krafteinheit (z. B. für „Heute schon erledigt“ und die Aktivitäten-Liste), wie im Gym-Tracker:
  // der Garmin-Titel der passenden Einheit (±10 min), wenn er als Gym-Titel erkannt wird („Push 5×70kg @Bali“),
  // sonst der Strava-Name (z. B. wenn Garmin nur „Krafttraining“ heißt oder es keine Garmin-Einheit gibt).
  function displayName(act, sessions, cfg) {
    const c = conf(cfg);
    const toMin = (d) => (d instanceof Date ? d.getTime() : Date.parse(String(d).slice(0, 16))) / 60000;
    const t = toMin(act.date);
    const g = (sessions || []).find((s) => s.source === "Garmin" && Math.abs(s.t - t) <= 10);
    return g && g.name && parseGym(g.name, "", c) ? g.name : act.name;
  }

  /* ---------- Verlauf je Hauptübung mit PRs ---------- */
  function exerciseHistory(sessions, exercise, cfg) {
    const c = conf(cfg);
    const byPlace = c.perPlace.includes(exercise);
    const bodyKg = (c.bodyweight || []).includes(exercise) ? Number(c.bodyKg) || 0 : 0;
    const best = {}, out = [];   // Schlüssel: Ort (Maschinen) bzw. "alle"
    for (const s of sessions) {
      const p = s.parsed;
      if (!p || !p.entry) continue;
      // jede Übung einer Einheit zählt einzeln; Einheiten ohne Liste (alte Form): der eine Eintrag
      for (const e of Array.isArray(p.entries) ? p.entries : [p]) {
        if (e.exercise !== exercise) continue;
        const place = p.place || c.unknownPlace, key = byPlace ? place : "alle";
        const e1rm = Math.round(oneRepMax(e.weight, e.reps, bodyKg) * 10) / 10;
        const prev = best[key];
        const pr = prev != null && e1rm > prev;
        if (prev == null || e1rm > prev) best[key] = e1rm;
        out.push({ date: s.start.slice(0, 10), start: s.start, place, sets: e.sets, reps: e.reps, weight: e.weight, e1rm, pr, first: prev == null, compareKey: key });
      }
    }
    return out;
  }

  // Gruppe Oberkörper: der neue Split und die alten Push und Pull (Zählung, Karten)
  const UPPER = ["Oberkörper", "Push", "Pull"];
  const groupOf = (split) => (!split ? null : UPPER.includes(split) ? "Oberkörper" : split);

  function splitCounts(sessions, fromIso, toIso) {
    const out = { Push: 0, Pull: 0, Legs: 0, ohne: 0, total: 0 };
    let upper = 0;
    for (const s of sessions) {
      const d = s.start.slice(0, 10);
      if (d < fromIso || d > toIso) continue;
      out.total++;
      if (UPPER.includes(s.split)) upper++;
      if (s.split === "Oberkörper") continue;
      if (s.split && out[s.split] != null) out[s.split]++; else out.ohne++;
    }
    // Oberkörper (Oberkörper + Push + Pull) als zusätzliches, nicht aufzählbares Feld: das bisherige Ergebnis
    // { Push, Pull, Legs, ohne, total } bleibt unverändert (Vergleich in tests/gym.test.js)
    Object.defineProperty(out, "Oberkörper", { value: upper, enumerable: false });
    return out;
  }

  // Split einer Übung (für Karten und Ziel-Zeilen)
  const splitOfExercise = (exercise, cfg) => splitOfEx(exercise, conf(cfg));
  // Übungen mit Ziel-Zeile unter „Heute“ für einen Split: die Hauptübung, dazu Übungen aus cfg.lifts mit diesem Split
  // (Leg Day → Beinpresse und Beinstrecker, Oberkörper und Push → Bankdrücken, Pull → Klimmzüge)
  function liftsFor(split, cfg) {
    const c = conf(cfg);
    if (!split) return [];
    const lifts = c.lifts || Object.values(c.mainExercise);
    return [...new Set([c.mainExercise[split], ...lifts.filter((ex) => splitOfEx(ex, c) === split)].filter(Boolean))];
  }

  /* ---------- Doppelte Progression ---------- */
  const PROG_FALLBACK = { reps: [8, 12], step: 2.5 };
  function progOf(exercise, cfg) {
    const all = { ...DEFAULTS.progression, ...((cfg && cfg.progression) || {}) };
    return { ...PROG_FALLBACK, ...(DEFAULTS.progression[exercise] || {}), ...(all[exercise] || {}), stagnation: all.stagnation ?? 3 };
  }
  const round2 = (x) => Math.round(x * 100) / 100;

  // Basis: ein Eintrag { sets, reps, weight }. Ziel gilt pro Satz, die Satzzahl bleibt.
  function nextTarget(e, prog) {
    const [lo, hi] = prog.reps, sets = e.sets || 1;
    if (e.reps >= hi) return { sets, reps: lo, weight: round2(e.weight + prog.step), rule: "up" };   // oberes Ende → schwerer
    if (e.reps >= lo) return { sets, reps: e.reps + 1, weight: e.weight, rule: "rep" };              // im Bereich → 1 Wdh. mehr
    return { sets, reps: lo, weight: e.weight, rule: "low" };                                         // darunter → unteres Ende
  }

  // Ziel erreicht: gleiches Gewicht mit mindestens den Ziel-Wdh., oder schwerer mit Wdh. im Bereich – jeweils mit allen Sätzen
  function reachedTarget(e, t, prog) {
    if (!e || !t || (e.sets || 1) < (t.sets || 1)) return false;
    return (e.weight === t.weight && e.reps >= t.reps) || (e.weight > t.weight && e.reps >= prog.reps[0]);
  }

  function currentPlace(sessions) {
    const withPlace = (sessions || []).filter((s) => s.parsed && s.parsed.place);
    return withPlace.length ? withPlace[withPlace.length - 1].parsed.place : null;
  }

  // Vergleichsort einer Maschine (perPlace): ab defaultPlace.from nur der Standard-Ort (Stichtag cfg.today, sonst der Tag
  // der letzten Einheit), davor wie bisher der aktuelle Ort (letzte Einheit mit @Ort, sonst Ort des letzten Eintrags)
  function refPlace(sessions, hist, c) {
    const d = c.defaultPlace, last = sessions && sessions.length ? sessions[sessions.length - 1] : null;
    const day = c.today || (last ? String(last.start).slice(0, 10) : null);
    if (d && d.place && d.from && day && day >= d.from) return d.place;
    return currentPlace(sessions) || (hist.length ? hist[hist.length - 1].place : null);
  }

  function targetChecks(sessions, exercise, cfg) {
    const c = conf(cfg), prog = progOf(exercise, cfg);
    const byPlace = c.perPlace.includes(exercise), prevAt = {};
    return exerciseHistory(sessions, exercise, cfg).map((e) => {
      const key = byPlace ? e.place : "alle", prev = prevAt[key];
      prevAt[key] = e;
      const target = prev ? nextTarget(prev, prog) : null;
      return { ...e, target, reached: target ? reachedTarget(e, target, prog) : null };
    });
  }

  function liftPlan(sessions, exercise, cfg) {
    const c = conf(cfg), prog = progOf(exercise, cfg);
    const perPlace = c.perPlace.includes(exercise);
    const checks = targetChecks(sessions, exercise, cfg);
    const place = perPlace ? refPlace(sessions, checks, c) : null;
    // Maschinen: nur Einträge vom Vergleichsort, nichts von anderen Orten übertragen
    const scope = perPlace ? checks.filter((e) => e.place === place) : checks;
    const last = scope.length ? scope[scope.length - 1] : null;
    const n = prog.stagnation;
    return {
      exercise, perPlace, place, prog,
      entries: scope,
      last,
      target: last ? nextTarget(last, prog) : null,
      prevTarget: last ? last.target : null,
      reached: !!(last && last.reached),
      noEntryAtPlace: perPlace && !last && checks.length > 0,
      noEntries: checks.length === 0,
      // kein neues bestes 1RM (bei Maschinen am selben Ort) in den letzten n Einträgen; braucht einen Vergleichswert davor
      stagnation: scope.length > n && scope.slice(-n).every((e) => !e.pr),
    };
  }

  /* ---------- 1RM-Ziel ---------- */
  // Aktueller Wert = bestes geschätztes 1RM; bei Übungen in perPlace nur am Vergleichsort (refPlace)
  function goalProgress(sessions, exercise, cfg) {
    const goal = cfg && cfg.goals ? Number(cfg.goals[exercise]) : NaN;
    if (!(goal > 0)) return null;
    const c = conf(cfg), perPlace = c.perPlace.includes(exercise);
    const hist = exerciseHistory(sessions, exercise, cfg);
    const place = perPlace ? refPlace(sessions, hist, c) : null;
    const scope = perPlace ? hist.filter((e) => e.place === place) : hist;
    const best = scope.reduce((m, e) => (!m || e.e1rm > m.e1rm ? e : m), null);
    const current = best ? best.e1rm : null;
    return { goal, current, best, place, perPlace, pct: current == null ? 0 : Math.round((current / goal) * 100), reached: current != null && current >= goal };
  }

  return { DEFAULTS, parseGym, parseGymTitle, epley, oneRepMax, currentBodyKg, gymSessions, displayName, exerciseHistory, splitCounts, groupOf, splitOfExercise, liftsFor, nextTarget, reachedTarget, currentPlace, targetChecks, liftPlan, progOf, goalProgress };
});
