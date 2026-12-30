/*
 * Tagesvorschlag aus der Wochenvorlage – reine Funktionen (kein DOM, kein Date.now()).
 * ------------------------------------------------------------------------------------
 * Grundlage ist season in js/data.js: phases (hours, ramp, rules), week (Vorlage Mo–So), deload, events.
 *
 *   dayPlan(season, date) → { date, kind, phase, goal, sessions, note, event }
 *     kind: "plan" (aus der Vorlage), "arrival" (Locker ankommen), "event" (Termin), "pre" (Tag davor),
 *           "recovery" (2 Tage danach), "free" (Phase ohne Stundenziel, z. B. Reise), "none" (außerhalb der Saison)
 *     Jeder Tag wird nach der Phase dieses Tages gerechnet (auch in Wochen mit Phasenwechsel).
 *     Leistungstests (season.tests): am Testtag ersetzt der Test die erste Einheit derselben Sportart (feste Dauer,
 *     type "hard", test: "ftp" | "css"); andere harte Einheiten an dem Tag werden locker (Grund in note).
 *     Kein Test an Terminen (auch Tag davor, Erholung, Trainingslager), in Phasen mit noHard oder ohne Plan und an
 *     Tagen ohne diese Sportart – dafür testIssues.
 *     Kraft vor einem Termin (noLegsDays, noGymDays am Termin in season.events): In den letzten noLegsDays Tagen vor dem
 *     Termin fällt der Leg Day aus, in den letzten noGymDays Tagen jede Kraft (Grund in note). Die Zeit bekommt die
 *     Ausdauer, das Wochenziel bleibt.
 *     phase.week: eigene Wochenvorlage nur für diese Phase (Mo–So, ein Tag ohne Einheiten = Ruhetag)
 *     phase.swap: Einheiten der Vorlage in dieser Phase anpassen, nach ihrem Titel: anderer Titel, Text oder
 *     keep: true = volle Dauer aus der Vorlage behalten (die übrigen Einheiten werden kürzer).
 *     short: [[50, "Text"], …] an einer Einheit: Text, wenn sie kürzer als 50 min ist (sonst detail).
 *     season.longRun: Der lange Lauf (long: true) wächst gleichmäßig, höchstens bis runLimit über dem längsten geplanten
 *     Lauf der Wochen davor. Die übrige Zeit bekommt das Schwimmen am selben Tag, dann die lange Ausfahrt (je bis max).
 *   runLimit(longest, rule) → so viele Minuten darf ein Lauf höchstens dauern, wenn der längste der letzten Tage longest
 *     Minuten hatte: + stepPct %, mindestens + stepMin, auf 5 min; nach einer Pause start + stepMin. Auch für js/hints.js.
 *   weekPlan(season, date, { acts, today }) → { monday, sunday, days, phases, deload, event, targets } – die ganze Woche:
 *     je Tag dayPlan mit when (past|today|future) und Status je Einheit (done, replaced, missed = vorbei und nicht gemacht)
 *   seasonWeeks(season, date) → alle Wochen ab dieser Woche (frühestens weekFrom) bis zum Saisonende:
 *     { monday, sunday, phases, deload, event, targets, longRun, longRide } (Minuten der langen Einheiten, long: true)
 *   testIssues(season) → Warnungen (Text) für Testtage, an denen kein Test stehen kann (Tab Plan)
 *   weekCounts(season, date) → Häufigkeiten und Stunden für Texte: Einheiten je Sportart aus der Wochenvorlage der
 *     Phase (heute, sonst die nächste Phase mit Plan), Kraft nach Titel, Phasen ohne Gym, Ausdauer-Soll dieser Woche.
 *     { phase, current, from, swim, bike, run, strength, strengthBy, noGym, week, enduranceH, text } oder null
 *   runAnchor(season, date, acts) → Lauf-Anker einer freien Phase (phases[].anchor): { done, enough, title, line } mit den
 *     Läufen dieser Woche bis heute, ohne Soll. null = Phase ohne Anker
 *   weekGoal(season, date) → Stundenziel der Woche für die Phase an diesem Tag (null = keins)
 *     ramp "up": von der unteren zur oberen Zahl über die Wochen der Phase, "down" umgekehrt, sonst die Mitte.
 *     Erholungswochen (deload.weeks) zählen nicht zur Rampe: Ziel = factor × Ziel der Vorwoche.
 *   weekTargets(season, monday, { until }) → Soll in Stunden { swim, bike, run, strength, event, total }
 *     total = Summe der Zeilen. event = Dauer der Termine (durationH). „Locker ankommen“, Ruhe- und Erholungstage
 *     sind kein Training nach Plan und zählen nicht. null = kein Soll: Woche vor season.weekFrom oder ganz ohne Plan (Reise).
 *     until: nur die Tage bis einschließlich dieses Datums („Soll bis heute“).
 *   weekActual(acts, monday, season) → Ist in Stunden { swim, bike, run, strength, winter, event, other, alpine, endurance, planned, total, n }
 *     Strava und Garmin ohne Doppelte (mergeActs). Wintersport zählt zur Ausdauer, nie zu Schwimmen, Rad oder Lauf.
 *     Mit season: alles am Tag eines Termins (außer Trainingslager) ist event (Wettkampf), außer Ski alpin.
 *     Ski alpin und alles ohne Gruppe (Klettern, Wandern …) ist „other“ (alpine = davon Ski alpin/Snowboard).
 *     planned = was der Plan kennt (Ausdauer + Kraft + Wettkampf, ohne other).
 *   hoursWords(h) → „1 Stunde“, „1,5 Stunden“ (auf 0,1 gerundet; Einzahl nur bei genau 1) – für Vorlesetexte
 *   withGoals(season, goals) → season mit durationH "goals" als Summe der Zielzeiten (swim, t1, bike, t2, run)
 *   legDays(season, from, to) → geplante Leg Days im Zeitraum (["2027-02-01", …])
 *   nextEvent(season, date) → { event, days, today } nächster Termin mit Datum (Trainingslager bis „to“), sonst null
 *   eventList(season, date) → alle Termine nach Datum: { ...event, days, state: past|today|future|open }
 *     Ein Termin ohne Datum (state "open") steht hinter dem Termin, nach dem er in data.js kommt.
 *   scaleWeek(week, goalHours, rules) → 7 Tage mit skalierten Einheiten. Kraft bleibt bei ihren Minuten,
 *     die Ausdauer wird gemeinsam auf das Wochenziel skaliert (allocate). Ohne Rad (noBike) wird ein Koppellauf
 *     (brick: true) zum normalen „Lauf locker“. Einheiten mit keep: true behalten ihre Minuten wie Kraft.
 *   allocate(items, targetMin) → Minuten je Einheit: anteilig zu min, zwischen 20 und max, in 5-min-Schritten,
 *     zusammen targetMin. Was eine Einheit über ihr max hinaus bräuchte, geht an die anderen.
 *   adjust(day, level) → Einheiten nach Bereitschaft: 1 = harte Einheit locker und kürzer, sonst etwas kürzer;
 *     2 = nur die erste Einheit als lockere Regeneration; 3 = Ruhetag. Termine und Erholungstage bleiben.
 *     Steht ein Test im Tag, kommt „Test an einem frischen Tag nachholen“ dazu.
 *   fill(text, zones) → Platzhalter ersetzen: {ss} Sweet Spot (88–93 % FTP), {p2} Zone 2 wie bei Strava (über 55 %
 *     bis 75 % FTP; ohne FTP Stravas Leistungszone), {css} Tempo aus dem CSS-Test (zones.css in s/100 m, ohne
 *     Test „zügig, gleichmäßig“), {z2} {hr2} {hr1}. zones.ftp ist die aktuelle FTP (js/prediction.js, currentFtp).
 *     {im} Watt im Ironman-Tempo (zones.im), {rp} Marathon-Tempo aus der Zielzeit (zones.rp in s/km).
 *   loadCheck({ level, ratio, throttle }) → { level, note, hint } – hohes Garmin-Belastungsverhältnis
 *   templateHours(week) → Stunden der Vorlage je Disziplin
 *   todayPlan({ season, date, level, acts }) → { day, sessions, winter } – der Plan des Tages mit dem, was schon da ist:
 *     acts = Einheiten aus Strava und Garmin [{ start: "YYYY-MM-DDTHH:MM", sport, sec, src: "strava" | "garmin" }].
 *     status "done": heute schon eine Einheit derselben Sportart, mindestens dayRules.doneShare × geplante Dauer.
 *     Ein Termin ist erledigt, wenn alle Einheiten des Tages zusammen so lang sind (ohne Ski alpin).
 *     status "replaced": Wintersport ab winterReplaceMin (Ski alpin ab alpineReplaceMin) ersetzt alle offenen
 *     Einheiten, nachgeholt wird nichts. Gestern ab winterEasyNextDayMin Wintersport → harte Einheit heute locker.
 *     Offene Einheiten stehen vorn (die zweite rückt nach) und werden an die Bereitschaft angepasst.
 *     Getauschte Tage: Was in dieser Woche an einem anderen Tag gemacht wurde und dort nicht im Plan stand, schließt die
 *     offene Einheit derselben Sportart (mindestens dayRules.movedShare der Dauer; by.on = Datum). Nie Tests und Termine.
 *   mergeActs(acts, { twins }) → Strava und Garmin ohne Doppelte: Garmin-Einheit fällt weg, wenn Strava sie auch hat
 *     (Start ±20 min, egal welche Sportart; oder gleiche Gruppe, Dauer ±60 s, Start ±12 h). Stravas Sportart gilt.
 *     twins: true hängt die weggefallene Garmin-Einheit als twin an die Strava-Einheit (Kalorien, js/energy.js).
 *   sportGroup(sport) → { group: swim|bike|run|strength|winter|alpine, label } für Strava-Sportarten und Garmin-Typen
 * Datum: "YYYY-MM-DD" oder Date (Ortszeit). Gerechnet wird in ganzen Kalendertagen, unabhängig von der Zeitzone.
 * Läuft im Browser (window.Plan) und in Node (require("./js/plan.js")).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Plan = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const DAY = 864e5, FLOOR = 20;
  const SPORTS = ["swim", "bike", "run", "strength"];
  // Kalendertag als ganze Zahl (Tage seit 1970-01-01), zeitzonenfest
  const dn = (x) => {
    if (x instanceof Date) return Math.round(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / DAY);
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(x || ""));
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY) : NaN;
  };
  const ymd = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  const weekday = (n) => (((n + 3) % 7) + 7) % 7;      // 0 = Montag (1970-01-01 war ein Donnerstag)
  const mondayOf = (n) => n - weekday(n);
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  const roundMin = (m) => Math.max(FLOOR, Math.round(m / 5) * 5);
  const isStrength = (s) => s.type === "strength" || s.sport === "strength";

  // „12–15 h“ → [12, 15], „~10 h“ → [10, 10], „17,5–25 h“ → [17.5, 25], „frei“ → null
  function parseHours(h) {
    const nums = String(h || "").replace(/(\d),(\d)/g, "$1.$2").match(/\d+(?:\.\d+)?/g);
    if (!nums) return null;
    const v = nums.map(Number);
    return [v[0], v.length > 1 ? v[1] : v[0]];
  }

  function phaseIndex(season, n) {
    return ((season && season.phases) || []).findIndex((p) => p && dn(p.from) <= n && n <= dn(p.to));
  }

  function deloadSet(season) {
    return new Set(((season.deload && season.deload.weeks) || []).map(dn).filter((x) => !isNaN(x)));
  }

  function goalFor(season, i, mon, depth = 0) {
    const P = season.phases[i], range = parseHours(P.hours);
    if (!range) return null;
    const deload = deloadSet(season);
    if (deload.has(mon) && depth < 8) {
      const j = phaseIndex(season, mon - 1);                  // Sonntag der Vorwoche
      const prev = j >= 0 ? goalFor(season, j, mon - 7, depth + 1) : null;
      const f = Number(season.deload.factor);
      return (prev != null ? prev : rampGoal(P, range, mon, deload)) * (f > 0 ? f : 1);
    }
    return rampGoal(P, range, mon, deload);
  }

  function rampGoal(P, [lo, hi], mon, deload) {
    const ramp = P.ramp || "flat";
    if (ramp !== "up" && ramp !== "down") return (lo + hi) / 2;
    const weeks = [];
    for (let m = mondayOf(dn(P.from)); m <= mondayOf(dn(P.to)); m += 7) if (!deload.has(m)) weeks.push(m);
    const k = weeks.filter((m) => m < mon).length, steps = weeks.length - 1;
    if (steps <= 0) return ramp === "down" ? hi : lo;
    const up = ((hi - lo) * Math.min(k, steps)) / steps;
    return ramp === "down" ? hi - up : lo + up;
  }

  function weekGoal(season, date) {
    const n = dn(date), i = phaseIndex(season, n);
    return i < 0 ? null : goalFor(season, i, mondayOf(n));
  }

  // Minuten je Einheit, anteilig zu min, zwischen 20 (bzw. max) und max, Summe = targetMin (auf 5 min)
  function allocate(items, targetMin) {
    const hi = items.map((it) => (it.max != null ? it.max : Infinity));
    const lo = items.map((it, i) => Math.min(FLOOR, hi[i]));
    const val = (f) => items.map((it, i) => Math.min(hi[i], Math.max(lo[i], it.min * f)));
    const total = (f) => sum(val(f));
    let v;
    if (!items.length) return [];
    if (targetMin <= sum(lo)) v = lo.slice();
    else if (targetMin >= sum(hi)) v = hi.slice();
    else {
      let a = 0, b = 1;
      while (total(b) < targetMin) b *= 2;
      for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (total(m) < targetMin) a = m; else b = m; }
      v = val(b);
    }
    // auf 5 min runden, ohne dass sich die Summe verschiebt (größter Rest zuerst)
    const want = Math.round(sum(v) / 5) * 5;
    const out = v.map((x) => Math.floor(x / 5 + 1e-9) * 5);
    let rest = Math.round((want - sum(out)) / 5);
    const order = v.map((x, i) => [x - out[i], i]).sort((p, q) => q[0] - p[0] || p[1] - q[1]);
    for (const [, i] of order) { if (rest <= 0) break; if (out[i] + 5 <= hi[i]) { out[i] += 5; rest--; } }
    return out;
  }

  // Koppellauf ohne Rad davor: ein normaler lockerer Lauf
  const SOLO_RUN = { title: "Lauf locker", type: "easy", brick: false, detail: "Gleichmäßig locker in Zone 2 ({z2}, Puls {hr2}), zum Schluss ein paar kurze schnelle Schritte." };

  function scaleWeek(week, goalHours, rules = {}) {
    const days = (week || []).map((d) => ((d && d.sessions) || [])
      .filter((s) => !(rules.noGym && isStrength(s)) && !(rules.noBike && s.sport === "bike"))
      .map((s) => (rules.noBike && s.brick ? { ...s, ...SOLO_RUN } : { ...s })));
    const fixed = (s) => isStrength(s) || s.keep;
    const all = days.flat(), endu = all.filter((s) => !fixed(s));
    const target = goalHours * 60 - sum(all.filter(fixed).map((s) => s.min || 0));
    allocate(endu, target).forEach((m, i) => { endu[i].min = m; });
    return days;
  }

  const EASY_DETAIL = {
    swim: "Lockeres Schwimmen mit Technikfokus, keine harten Serien.",
    run: "Gleiche Dauer, aber nur Zone 2 nach Puls ({hr2}) statt Intervallen.",
    bike: "Gleiche Dauer, ruhig in Zone 2 ({p2} W, Puls {hr2}) statt Sweet Spot oder Intervallen.",
  };
  // Locker statt intensiv. Ein Test wird dabei zur Einheit, die er ersetzt hat (retest = welcher Test).
  const easyVersion = (s) => {
    const e = { ...s, title: s.easy || s.title, type: "easy", detail: s.easyDetail || EASY_DETAIL[s.sport] || s.detail };
    delete e.short;      // Text der lockeren Variante gilt für jede Dauer
    if (s.test) { delete e.test; e.retest = s.test; }
    return e;
  };
  // Text passend zur Dauer: short = [[unter so vielen Minuten, Text], …], der engste passende Eintrag gilt
  const fitText = (s) => {
    const hit = (Array.isArray(s.short) && s.min != null ? s.short : []).filter(([below]) => s.min < below).sort((a, b) => a[0] - b[0])[0];
    return hit ? { ...s, detail: hit[1] } : s;
  };
  // Einheiten der Vorlage in einer Phase anpassen (phase.swap, nach dem Titel in der Vorlage)
  const swapDay = (d, swap) => (!swap || !d || !d.sessions ? d : { ...d, sessions: d.sessions.map((s) => {
    const x = swap[s.title];
    return x ? { ...s, ...(x.detail ? { short: undefined } : {}), ...x } : s;
  }) });

  // Wochenvorlage einer Phase: ihre eigene (phase.week), sonst season.week
  const weekOf = (season, phase) => (phase && phase.week) || season.week || [];

  const ARRIVAL = { sport: "other", title: "Locker ankommen", min: 30, type: "easy",
    detail: "Nach dem Rückflug: 30 min ganz locker (Spaziergang, lockeres Rad oder Schwimmen), Mobility, viel trinken und früh schlafen. Kein Training nach Plan." };
  const REST = { sport: "other", title: "Ruhetag", min: null, type: "rest",
    detail: "Kein Training. Spaziergang, 20 min Mobility, früh schlafen, viel trinken.", changed: "Erholung hat Vorrang" };
  const EVENT_DETAIL = {
    race: "Wettkampftag: einlaufen bzw. einfahren nach Gefühl, danach locker ausrollen. Kein weiteres Training.",
    main: "Renntag. Pacing und Verpflegung wie geübt – viel Erfolg!",
    training: "Dein Termin heute: gleichmäßig in Zone 2 ({hr2}), unterwegs trinken und essen.",
  };

  // Dauer eines Termins in Minuten (durationH), sonst null
  const eventMin = (e) => { const h = Number(e && e.durationH); return isFinite(h) && h > 0 ? Math.round(h * 60) : null; };
  const datedEvents = (season) => ((season && season.events) || []).filter((e) => e && e.date && !isNaN(dn(e.date)));

  function eventAround(season, n) {
    const evs = datedEvents(season).filter((e) => e.type !== "camp");
    const at = (k) => evs.find((e) => n - dn(e.date) === k);
    let e = at(0);
    if (e) return { kind: "event", event: e, session: { sport: "event", title: e.name, min: eventMin(e), type: e.type === "main" ? "race" : e.type === "training" ? "event" : "race", detail: EVENT_DETAIL[e.type] || EVENT_DETAIL.race } };
    if ((e = at(-1))) return { kind: "pre", event: e, session: { sport: "run", title: "Kurz locker", min: 30, type: "easy", detail: `30 min ganz locker (Lauf oder Rad) mit 3 kurzen Steigerungen à 15–20 s. Morgen: ${e.name}.` } };
    if ((e = at(1) || at(2))) return { kind: "recovery", event: e, session: { sport: "other", title: "Erholung", min: null, type: "rest", detail: `Erholung nach „${e.name}“: kein Training nach Plan. Spazieren, Mobility; bei Lust 20–30 min ganz locker schwimmen oder radeln.` } };
    return null;
  }

  // Kraft vor einem Termin (noLegsDays, noGymDays in season.events): Regel für diesen Tag oder null
  const isLegs = (s) => isStrength(s) && /\blegs?\b|beine/i.test(`${s.split || ""} ${s.title || ""}`);
  function raceRule(season, n) {
    let r = null;
    for (const e of datedEvents(season)) {
      const k = dn(e.date) - n;
      if (k < 1) continue;
      const rule = k <= (Number(e.noGymDays) || 0) ? "gym" : k <= (Number(e.noLegsDays) || 0) ? "legs" : null;
      if (rule && (!r || (rule === "gym" && r.rule !== "gym"))) r = { rule, days: k, event: e };
    }
    return r;
  }
  // Rund um einen langen Termin im Training (calm am Termin in season.events: before/after = Tage davor und danach, factor =
  // Anteil der Dauer): kürzer und nichts Hartes, danach auch kein Leg Day. In einer Erholungswoche bleibt die Dauer.
  function calmAround(season, n) {
    for (const e of datedEvents(season)) {
      const c = e.calm, k = dn(e.date) - n;
      if (c && k && k <= (Number(c.before) || 0) && -k <= (Number(c.after) || 0)) return { event: e, before: k > 0, factor: Number(c.factor) > 0 ? Number(c.factor) : 1 };
    }
    return null;
  }
  function calmDown(sessions, c, factor) {
    return sessions.filter((s) => c.before || !isLegs(s)).map((s) => {
      const e = s.type === "hard" ? easyVersion(s) : s;
      return isStrength(e) || !e.min ? e : { ...e, min: Math.min(e.min, Math.max(FLOOR, Math.round((e.min * factor) / 5) * 5)) };
    });
  }
  const dropped = (r, s) => !!r && isStrength(s) && (r.rule === "gym" || isLegs(s));
  // Vorlage für genau diese Woche: Einheiten der Phase (swap), ohne die Kraft, die vor einem Termin ausfällt. Vor einem Termin
  // mit calm zählt sie für die Dauer noch mit und fällt erst in dayPlan weg: Die freie Zeit soll nicht in die Ausdauer gehen.
  function weekTemplate(season, phase, mon, forMinutes = true) {
    return weekOf(season, phase).map((d, i) => {
      const x = swapDay(d, phase && phase.swap), r = raceRule(season, mon + i);
      return r && !(forMinutes && r.event.calm) && x && x.sessions ? { ...x, sessions: x.sessions.filter((s) => !dropped(r, s)) } : x;
    });
  }

  // ---------- Langer Lauf: gleichmäßig länger (season.longRun) ----------
  const RUN_RULE = { start: 30, stepPct: 10, stepMin: 10, days: 30 };
  function runLimit(longest, rule) {
    const r = { ...RUN_RULE, ...rule }, x = Math.max(Number(longest) || 0, r.start);
    return Math.max(Math.floor((x + r.stepMin) / 5) * 5, Math.ceil((x * (1 + r.stepPct / 100)) / 5 - 1e-9) * 5);
  }
  const isLongRun = (s) => !!s.long && s.sport === "run";
  // Langer Lauf dieser Woche nur nach Vorlage und Wochenziel, 0 = keiner (Reise, Termin, Erholung)
  function rawLongRun(season, mon) {
    const k = season.week.findIndex((d) => d && (d.sessions || []).some(isLongRun)), n = mon + k, i = k < 0 ? -1 : phaseIndex(season, n);
    if (i < 0 || n < dn(season.weekFrom) || eventAround(season, n)) return 0;
    const P = season.phases[i], rules = P.rules || {}, goal = goalFor(season, i, mon);
    if (goal == null || (rules.arrivalDays && n - dn(P.from) < rules.arrivalDays)) return 0;
    const s = (scaleWeek(weekTemplate(season, P, mon), goal, rules)[k] || []).find(isLongRun);
    return s ? s.min : 0;
  }
  // Obergrenze je Woche, von weekFrom an gerechnet (gemerkt: season wird nach dem ersten Rechnen nicht mehr geändert)
  const CAPS = new WeakMap();
  function longRunCap(season, mon) {
    const first = mondayOf(dn(season.weekFrom)), rule = { ...RUN_RULE, ...season.longRun }, back = Math.max(1, Math.floor(rule.days / 7));
    if (isNaN(first)) return Infinity;
    if (!CAPS.has(season)) CAPS.set(season, []);
    const runs = CAPS.get(season), cap = (i) => runLimit(Math.max(0, ...runs.slice(Math.max(0, i - back), i)), rule);
    const w = Math.max(0, Math.round((mon - first) / 7));
    while (runs.length < w) runs.push(Math.min(rawLongRun(season, first + runs.length * 7), cap(runs.length)));
    return cap(w);
  }
  // Woche mit gekürztem langem Lauf: Die Zeit bekommt das Schwimmen am selben Tag, dann die lange Ausfahrt, dann der Rest
  function steadyRun(days, cap) {
    const k = days.findIndex((d) => d.some((s) => isLongRun(s) && s.min > cap));
    if (k < 0) return days;
    const run = days[k].find(isLongRun), of = (list, sport) => list.filter((s) => s.sport === sport), all = days.flat();
    let rest = run.min - cap;
    run.min = cap;
    for (const s of [...of(days[k], "swim"), ...of(all, "bike").sort((a, b) => !!b.long - !!a.long), ...of(all, "swim")]) {
      const add = Math.min(rest, Math.max(0, (s.max == null ? Infinity : s.max) - s.min));
      s.min += add; rest -= add;
    }
    return days;
  }

  function dayPlan(season, date) {
    const n = dn(date);
    const out = { date: isNaN(n) ? null : ymd(n), kind: "none", phase: null, goal: null, sessions: [], note: null, event: null };
    if (!season || isNaN(n)) return out;
    const i = phaseIndex(season, n);
    if (i >= 0) { out.phase = season.phases[i]; out.goal = goalFor(season, i, mondayOf(n)); }
    const ev = eventAround(season, n);
    if (ev) return { ...out, kind: ev.kind, event: ev.event, sessions: [ev.session] };
    if (!out.phase) return out;
    const from = dn(season.weekFrom);      // davor gab es die Wochenvorlage noch nicht
    if (out.goal == null || !(season.week || []).length || n < from) return { ...out, kind: "free" };
    const rules = out.phase.rules || {};
    if (rules.arrivalDays && n - dn(out.phase.from) < rules.arrivalDays) return { ...out, kind: "arrival", sessions: [{ ...ARRIVAL }] };
    const wd = weekday(n), tpl = weekOf(season, out.phase)[wd] || {}, mon = mondayOf(n), week = scaleWeek(weekTemplate(season, out.phase, mon), out.goal, rules);
    let sessions = ((season.longRun ? steadyRun(week, longRunCap(season, mon)) : week)[wd] || []).map((s) => (rules.noHard && s.type === "hard" ? easyVersion(s) : s));
    const rr = raceRule(season, n), noStrength = !rules.noGym && (tpl.sessions || []).some((s) => dropped(rr, s));
    const notes = [noStrength ? `${rr.rule === "gym" ? "Keine Kraft mehr" : "Kein Leg Day"}: noch ${rr.days === 1 ? "1 Tag" : `${rr.days} Tage`} bis „${rr.event.name}“.` : tpl.note];
    if (!rules.noHard && !campAt(season, n)) for (const t of testsOn(season, n)) {
      const p = placeTest(sessions, t);
      if (!p) continue;
      sessions = p.sessions;
      if (p.eased.length) notes.push(`${t.title || "Test"} heute: ${p.eased.join(", ")} dafür locker.`);
    }
    const calm = calmAround(season, n);
    if (calm) {
      const f = deloadSet(season).has(mon) ? 1 : calm.factor;
      sessions = calmDown(sessions.filter((s) => !dropped(rr, s)), calm, f);
      const what = [f < 1 ? "kürzer" : "", "nichts Hartes", calm.before ? "" : "kein Leg Day"].filter(Boolean).join(", ").replace(/, (?=[^,]*$)/, " und ");
      notes.push(calm.before && noStrength ? `Dazu ${what}.` : `${calm.before ? "Vor" : "Nach"} „${calm.event.name}“: ${what}.`);
    }
    if (!sessions.length) sessions = [{ ...REST, changed: null }];      // alles ausgefallen (kein Rad, keine Kraft): Ruhetag
    return { ...out, kind: "plan", sessions: sessions.map(fitText), note: notes.filter(Boolean).join(" ") || null };
  }

  // ---------- Leistungstests (season.tests) ----------
  const RETEST = "Test an einem frischen Tag nachholen";
  const SPORT_WORD = { bike: "Rad", swim: "Schwimmen", run: "Laufen" };
  const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const ddmm = (n) => { const d = ymd(n); return `${d.slice(8, 10)}.${d.slice(5, 7)}.`; };
  const isDay = (x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && ymd(dn(x)) === x;
  const testsOn = (season, n) => ((season && season.tests) || []).filter((t) => t && isDay(t.date) && dn(t.date) === n);
  // Trainingslager (Termin über mehrere Tage) an diesem Tag?
  const campAt = (season, n) => datedEvents(season).find((e) => e.type === "camp" && span(e)[0] <= n && n <= span(e)[1]) || null;
  // Test an die Stelle der ersten Einheit derselben Sportart, andere harte Einheiten locker. null = keine solche Einheit.
  function placeTest(sessions, t) {
    const i = sessions.findIndex((s) => s.sport === t.sport && !s.test);
    if (i < 0) return null;
    const old = sessions[i], eased = [];
    const test = {
      sport: t.sport, title: t.title || "Test", min: t.min != null ? t.min : old.min, type: "hard", test: t.kind || "test",
      when: t.when || old.when, detail: t.detail || "",
      // bei schlechter Bereitschaft: die ersetzte Einheit, locker
      easy: old.type === "hard" ? old.easy || old.title : old.title,
      easyDetail: old.type === "hard" ? EASY_DETAIL[old.sport] || old.detail : old.detail,
    };
    const out = sessions.map((s, k) => {
      if (k === i) return test;
      if (s.type === "hard" && !s.test) { eased.push(s.title); return easyVersion(s); }
      return s;
    });
    return { sessions: out, eased };
  }

  function testIssues(season) {
    const out = [];
    for (const t of (season && season.tests) || []) {
      if (!t) continue;
      const name = t.title || "Test";
      if (!isDay(t.date)) { out.push(`${name}: kein gültiges Datum („${t.date}“)`); continue; }
      const n = dn(t.date), d = dayPlan(season, t.date);
      if (d.sessions.some((s) => s.test && s.test === (t.kind || "test"))) continue;      // steht im Plan
      const camp = campAt(season, n), ph = d.phase ? `der Phase „${d.phase.name}“` : null;
      const why = d.kind === "event" ? `liegt auf dem Termin „${d.event.name}“`
        : d.kind === "pre" ? `liegt am Tag vor dem Termin „${d.event.name}“`
        : d.kind === "recovery" ? `liegt in der Erholung nach dem Termin „${d.event.name}“`
        : camp ? `liegt im Termin „${camp.name}“`
        : d.kind === "free" || d.kind === "none" ? (ph ? `liegt in ${ph} ohne Plan` : "liegt außerhalb der Saison")
        : d.kind === "arrival" || (d.phase && d.phase.rules && d.phase.rules.noHard) ? `liegt in ${ph} ohne harte Einheiten`
        : !d.sessions.some((s) => s.sport === t.sport) ? `an diesem Tag gibt es kein ${SPORT_WORD[t.sport] || t.sport}`
        : "passt nicht in den Plan";
      out.push(`${name} am ${WD[weekday(n)]} ${ddmm(n)}: ${why}`);
    }
    return out;
  }

  function weekTargets(season, monday, opts = {}) {
    const m = mondayOf(dn(monday)), t = { swim: 0, bike: 0, run: 0, strength: 0, event: 0, total: 0 };
    if (isNaN(m)) return null;
    const days = Array.from({ length: 7 }, (_, k) => dayPlan(season, ymd(m + k)));
    if (!days.some((d) => d.kind !== "free" && d.kind !== "none")) return null;      // kein Soll (Reise, alte Wochen)
    if (!days.some((d) => d.sessions.some((s) => s.min && (s.sport === "event" || SPORTS.includes(s.sport))))) return null;   // nur Erholung (nach dem Rennen)
    const until = opts.until != null ? dn(opts.until) : m + 6;
    days.forEach((d, k) => {
      if (m + k > until) return;
      for (const s of d.sessions) {
        // „Locker ankommen“, Ruhetag, Erholung: kein Training nach Plan, also kein Soll (Gesamt = Summe der Zeilen)
        const k = s.sport === "event" ? "event" : SPORTS.includes(s.sport) ? s.sport : null;
        if (!s.min || !k) continue;
        t[k] += s.min / 60;
        t.total += s.min / 60;
      }
    });
    return t;
  }

  // Ist einer Woche aus Strava und Garmin (ohne Doppelte), in Stunden
  function weekActual(acts, monday, season) {
    const m = mondayOf(dn(monday)), t = { swim: 0, bike: 0, run: 0, strength: 0, winter: 0, event: 0, other: 0, alpine: 0, endurance: 0, planned: 0, total: 0, n: 0 };
    if (isNaN(m)) return t;
    // Termin-Tage (ohne Trainingslager): dort ist die Einheit der Wettkampf, egal wie Strava oder Garmin sie nennt
    const evDays = new Set(datedEvents(season).filter((e) => e.type !== "camp").map((e) => dn(e.date)));
    for (const a of mergeActs(acts)) {
      if (a.n < m || a.n > m + 6) continue;
      const g = a.g && a.g.group, h = a.sec / 3600;
      t[g === "alpine" ? "other" : evDays.has(a.n) ? "event" : g || "other"] += h;
      if (g === "alpine") t.alpine += h;
      t.total += h; t.n++;
    }
    t.endurance = t.swim + t.bike + t.run + t.winter + t.event;
    t.planned = t.endurance + t.strength;
    return t;
  }

  // Größte echte Woche (Ausdauer, Kraft und Wettkampf wie „gemacht“ in weekActual) → { monday, hours } oder null
  function biggestWeek(acts, season) {
    const mondays = [...new Set(mergeActs(acts).map((a) => mondayOf(a.n)))].filter((m) => !isNaN(m)).sort((a, b) => a - b);
    let best = null;
    for (const m of mondays) {
      const h = weekActual(acts, ymd(m), season).planned;
      if (h > 0 && (!best || h > best.hours)) best = { monday: ymd(m), hours: h };
    }
    return best;
  }

  // Stunden als Wort für Vorlesetexte: auf 0,1 gerundet, Einzahl nur bei genau 1
  function hoursWords(h) {
    const r = Math.round((Number(h) || 0) * 10) / 10;
    return `${String(r).replace(".", ",")} ${r === 1 ? "Stunde" : "Stunden"}`;
  }

  // Ironman-Dauer aus den Zielzeiten (wie „Ziel vs. Prognose“): durationH "goals" → Summe swim, t1, bike, t2, run
  const hms = (x) => { const p = String(x || "").split(":").map(Number); return p.length === 3 && p.every((v) => isFinite(v)) ? p[0] * 3600 + p[1] * 60 + p[2] : NaN; };
  function withGoals(season, goals) {
    if (!season || !Array.isArray(season.events)) return season;
    const sec = ["swim", "t1", "bike", "t2", "run"].reduce((a, k) => a + hms(goals && goals[k]), 0);
    return { ...season, events: season.events.map((e) => (e && e.durationH === "goals" ? { ...e, durationH: isFinite(sec) && sec > 0 ? sec / 3600 : null } : e)) };
  }

  // Termine mit Datum: Beginn und Ende (Trainingslager bis „to“) als Kalendertag
  const span = (e) => { const a = dn(e.date), b = dn(e.to); return [a, isNaN(b) || b < a ? a : b]; };
  // Reihenfolge nach Datum; ein Termin ohne Datum steht hinter dem Termin, nach dem er in data.js kommt
  function eventList(season, date) {
    const n = dn(date);
    let key = -Infinity;
    return ((season && season.events) || []).filter(Boolean).map((e, i) => {
      if (isNaN(dn(e.date))) return { e: { ...e, days: null, state: "open" }, k: key, i };
      const [a, b] = span(e);
      key = a;
      return { e: { ...e, days: a - n, state: b < n ? "past" : a <= n ? "today" : "future" }, k: a, i };
    }).sort((x, y) => x.k - y.k || x.i - y.i).map((x) => x.e);
  }
  function nextEvent(season, date) {
    const e = eventList(season, date).find((x) => x.state === "today" || x.state === "future");
    if (!e) return null;
    const { days, state, ...event } = e;
    return { event, days: Math.max(0, days), today: state === "today" };
  }

  function regen(s) {
    if (s.sport === "swim") return { sport: "swim", title: "Lockeres Techniktraining", min: 40, type: "easy", detail: "30–40 min ruhig, nur Technik und Wasserlage." };
    if (isStrength(s)) return { sport: "other", title: "Mobility statt Kraft", min: 25, type: "easy", detail: "20–25 min Dehnen, Faszienrolle, ruhige Atmung." };
    return { sport: s.sport === "run" ? "bike" : s.sport, title: "Lockere Regenerationseinheit", min: 40, type: "easy", detail: "40 min ganz locker in Zone 1 ({hr1}), lieber Rad als Laufen." };
  }

  function adjust(day, level) {
    const list = ((day && day.sessions) || []).map((s) => ({ ...s, changed: s.changed || null }));
    const kind = day && day.kind;
    if (!level || !list.length || kind === "event" || kind === "recovery") return list;
    // Testtag: der Test fällt aus oder wird locker – dann an einem frischen Tag nachholen
    const why = (txt) => (list.some((s) => s.test || s.retest) ? `${txt} – ${RETEST}` : txt);
    if (level >= 3) return [{ ...REST, changed: why(REST.changed) }];
    if (kind === "arrival" || kind === "pre") return list;      // schon locker und kurz
    if (level === 2) return [{ ...regen(list[0]), changed: why("deutlich entschärft") }];
    return list.map((s) => {
      if (s.type === "hard") return { ...easyVersion(s), min: roundMin(s.min * 0.8), changed: s.test ? `Intensität raus, etwas kürzer – ${RETEST}` : "Intensität raus, etwas kürzer" };
      if (s.min != null && s.type !== "rest") return fitText({ ...s, min: roundMin(s.min * 0.85), changed: [s.changed, "etwas kürzer"].filter(Boolean).join(", ") });
      return s;
    });
  }

  const mmss = (sec) => { sec = Math.round(sec); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; };
  function fill(text, zones) {
    const z = zones || {}, pair = (a) => Array.isArray(a) && a[0] != null && a[1] != null;
    const ftp = Number(z.ftp), css = Number(z.css), p2 = z.power && z.power[1], r2 = z.run && z.run[1], h2 = z.hr && z.hr[1], h3 = z.hr && z.hr[2];
    const map = {
      ss: ftp > 0 ? `${Math.round(ftp * 0.88)}–${Math.round(ftp * 0.93)}` : "88–93 % FTP",
      // Zone 2 wie bei Strava: über 55 % bis 75 % der FTP (286 W → 158–215 W); ohne FTP Stravas Leistungszone
      p2: ftp > 0 ? `${Math.round(ftp * 0.55) + 1}–${Math.round(ftp * 0.75)}` : pair(p2) ? `${p2[0]}–${p2[1]}` : "Zone-2-",
      css: css > 0 ? `im CSS-Tempo (${mmss(css)} /100 m)` : "zügig, gleichmäßig",
      im: pair(z.im) ? `${z.im[0]}–${z.im[1]}` : "68–73 % FTP",
      rp: Number(z.rp) > 0 ? `${mmss(Number(z.rp))} /km` : "Marathon-Tempo",
      z2: pair(r2) && r2[0] > 0 && r2[1] > 0 ? `${mmss(1000 / r2[1])}–${mmss(1000 / r2[0])} /km` : "Zone-2-Tempo",
      hr2: pair(h2) ? `${h2[0]}–${h2[1]} bpm` : "Zone 2",
      hr3: pair(h3) ? `${h3[0]}–${h3[1]} bpm` : "Zone 3",
      hr1: pair(h2) ? `unter ${h2[0]} bpm` : "sehr locker",
    };
    return String(text || "").replace(/\{(ss|p2|css|im|rp|z2|hr3|hr2|hr1)\}/g, (_, k) => map[k]);
  }

  function loadCheck({ level = 0, ratio = null, throttle = true, limit = 1.5 } = {}) {
    const lv = level || 0;
    if (ratio == null || !(ratio > limit)) return { level: lv, note: null, hint: null };
    const r = Number(ratio).toFixed(2).replace(".", ",");
    if (throttle) return lv < 3 ? { level: lv + 1, note: `Belastung stark gestiegen (Verhältnis ${r})`, hint: null } : { level: lv, note: null, hint: null };
    return { level: lv, note: null, hint: `Belastung hoch (Verhältnis ${r}) – im Plan eingeplant` };
  }

  function templateHours(week) {
    const t = { swim: 0, bike: 0, run: 0, strength: 0, other: 0, total: 0 };
    for (const d of week || []) for (const s of (d && d.sessions) || []) {
      t[SPORTS.includes(s.sport) ? s.sport : "other"] += (s.min || 0) / 60;
      t.total += (s.min || 0) / 60;
    }
    return t;
  }

  // ---------- Was heute schon da ist: erledigt, ersetzt durch Wintersport, Folgetag locker ----------
  const RULES = { doneShare: 0.5, movedShare: 0.8, winterReplaceMin: 90, alpineReplaceMin: 180, winterEasyNextDayMin: 180 };
  const GROUP_LABEL = { swim: "Schwimmen", bike: "Rad", run: "Lauf", strength: "Kraft" };
  const STRAVA = {
    Swim: ["swim"], Run: ["run"], TrailRun: ["run"], VirtualRun: ["run"],
    Ride: ["bike"], VirtualRide: ["bike"], GravelRide: ["bike"], MountainBikeRide: ["bike"], EBikeRide: ["bike"], EMountainBikeRide: ["bike"],
    WeightTraining: ["strength"],
    BackcountrySki: ["winter", "Skitour"], NordicSki: ["winter", "Langlauf"], RollerSki: ["winter", "Rollski"], Snowshoe: ["winter", "Schneeschuh"],
    AlpineSki: ["alpine", "Skifahren"], Snowboard: ["alpine", "Snowboard"],
  };
  // Garmin-Typen (activityType.typeKey), Reihenfolge zählt
  const GARMIN = [
    [/backcountry/, "winter", "Skitour"], [/roller_?ski/, "winter", "Rollski"],
    [/cross_country_ski|skate_ski|nordic_ski/, "winter", "Langlauf"], [/snow_?shoe/, "winter", "Schneeschuh"],
    [/resort_ski|^skiing|downhill/, "alpine", "Skifahren"], [/snowboard/, "alpine", "Snowboard"],
    [/swim/, "swim"], [/run/, "run"], [/cycl|bik|virtual_ride/, "bike"], [/strength/, "strength"],
  ];
  function sportGroup(sport) {
    if (!sport) return null;
    const hit = STRAVA[sport] || (GARMIN.find(([re]) => re.test(String(sport).toLowerCase())) || []).slice(1);
    return hit && hit[0] ? { group: hit[0], label: hit[1] || GROUP_LABEL[hit[0]] } : null;
  }
  const hmin = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} h`;
  // Strava und Garmin zusammenführen: Eine Garmin-Einheit fällt weg, wenn Strava dieselbe Einheit hat.
  //   1. Start höchstens 20 min auseinander, egal welche Sportart (Stravas Sportart gilt: Klettern steht bei Garmin
  //      als Krafttraining, bei Strava als RockClimbing).
  //   2. Sonst: gleiche Gruppe, Dauer ±60 s, Start höchstens 12 h auseinander (Garmin führt Zwift-Fahrten mit um
  //      Stunden verschobener Startzeit).
  // Jede Strava-Einheit hat höchstens einen Zwilling, der zeitlich nächste gewinnt.
  const minOf = (x) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(x || ""));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 6e4 : NaN;
  };
  function runAnchor(season, date, acts) {
    const n = dn(date), i = phaseIndex(season, n), a = i >= 0 ? season.phases[i].anchor : null;
    if (!a) return null;
    const span = ([lo, hi]) => (lo === hi ? `${lo}` : `${lo}–${hi}`);
    const done = mergeActs(acts).filter((x) => x.g && x.g.group === "run" && x.n >= mondayOf(n) && x.n <= n).length, enough = done >= a.runs[0];
    return { done, enough, title: `Lockerer Lauf · ${span(a.min)} min`,
      line: `${span(a.runs)} pro Woche, diese Woche ${done ? `schon ${done}${enough ? ", das reicht" : ""}` : "noch keiner"}` };
  }

  function mergeActs(acts, { twins = false } = {}) {
    const list = (acts || []).filter(Boolean)
      .map((a) => ({ ...a, sec: Number(a.sec) || 0, g: sportGroup(a.sport), n: dn(String(a.start || "").slice(0, 10)), t: minOf(a.start) }))
      .filter((a) => !isNaN(a.n));
    const gi = [], si = [];
    list.forEach((a, i) => (a.src === "garmin" ? gi : si).push(i));
    const drop = new Set(), taken = new Set(), twinOf = new Map(), dt = (a, b) => Math.abs(a.t - b.t);
    const pair = (ok) => {
      const cand = [];
      for (const i of gi) if (!drop.has(i)) for (const j of si) if (!taken.has(j) && ok(list[i], list[j])) cand.push([dt(list[i], list[j]), i, j]);
      cand.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
      for (const [, i, j] of cand) if (!drop.has(i) && !taken.has(j)) { drop.add(i); taken.add(j); twinOf.set(j, i); }
    };
    pair((a, b) => dt(a, b) <= 20);
    pair((a, b) => !!(a.g && b.g) && a.g.group === b.g.group && dt(a, b) <= 720 && Math.abs(a.sec - b.sec) <= 60);
    const kept = list.map((a, i) => (twins && twinOf.has(i) ? { ...a, twin: list[twinOf.get(i)] } : a));
    return kept.filter((_, i) => !drop.has(i));
  }
  const actsOn = (list, n) => list.filter((a) => a.n === n && a.g);
  // Minuten einer Gruppe an einem Tag (nach dem Zusammenführen), Beschriftung der längsten Einheit
  function groupDay(list, group) {
    let sec = 0, best = null;
    for (const a of list) if (a.g.group === group) { sec += a.sec; if (!best || a.sec > best.sec) best = a; }
    return { sec, min: Math.round(sec / 60), label: best ? best.g.label : null };
  }

  // Nach langem Wintersport am Vortag wird die harte Einheit locker
  function easeAfterWinter(day, sessions, prev, R) {
    if (day.kind !== "plan" || !(prev.sec >= R.winterEasyNextDayMin * 60)) return sessions;
    return sessions.map((s) => (s.type === "hard"
      ? { ...easyVersion(s), changed: `locker nach ${hmin(prev.min)} Wintersport gestern (${prev.label})${s.test ? ` – ${RETEST}` : ""}` } : s));
  }
  // Erledigt (längste passende Einheit derselben Sportart; am Termin alle Einheiten zusammen) oder durch Wintersport ersetzt
  function closeSessions(day, sessions, now, R) {
    const closed = new Map(), used = new Set();
    sessions.forEach((s, i) => {
      if (s.min == null) return;
      if (s.sport === "event") {
        const sec = sum(now.filter((a) => a.g.group !== "alpine").map((a) => a.sec));
        now.forEach((_, j) => used.add(j));      // alles am Termin gehört zum Wettkampf
        if (sec > 0 && sec >= s.min * 60 * R.doneShare) closed.set(i, { ...s, status: "done", by: { label: "Wettkampf", min: Math.round(sec / 60) } });
        return;
      }
      if (!GROUP_LABEL[s.sport]) return;
      let k = -1;
      now.forEach((a, j) => { if (!used.has(j) && a.g.group === s.sport && a.sec >= s.min * 60 * R.doneShare && (k < 0 || a.sec > now[k].sec)) k = j; });
      if (k >= 0) { used.add(k); closed.set(i, { ...s, status: "done", by: { label: GROUP_LABEL[s.sport], min: Math.round(now[k].sec / 60) } }); }
    });
    const w = groupDay(now, "winter"), al = groupDay(now, "alpine");
    const rep = w.sec >= R.winterReplaceMin * 60 ? w : al.sec >= R.alpineReplaceMin * 60 ? al : null;
    if (rep && day.kind !== "event") sessions.forEach((s, i) => {
      if (!closed.has(i) && s.min != null) closed.set(i, { ...s, status: "replaced", by: { label: rep.label, min: rep.min } });
    });
    return { closed, winter: w, alpine: al, left: now.filter((_, j) => !used.has(j)) };
  }
  // Getauschte Tage: Eine offene Einheit gilt als erledigt, wenn in derselben Woche an einem anderen Tag noch eine übrige
  // Einheit derselben Sportart da ist (mindestens movedShare der Dauer). Jede Einheit zählt einmal, der nächste Tag zuerst,
  // bei Gleichstand der frühere. Tests und Termine gehören an ihren Tag.
  function moveSessions(days, R) {
    const pairs = [];
    days.forEach((d, k) => d.sessions.forEach((s, i) => {
      if (s.min == null || !GROUP_LABEL[s.sport] || s.test || (s.status && s.status !== "missed")) return;
      days.forEach((x, kx) => { if (kx !== k) x.left.forEach((a, j) => {
        if (a.g.group === s.sport && a.sec >= s.min * 60 * R.movedShare) pairs.push([Math.abs(kx - k), k > kx ? 1 : 0, -s.min, k, i, kx, j]);
      }); });
    }));
    pairs.sort((a, b) => { const q = a.findIndex((v, z) => v !== b[z]); return q < 0 ? 0 : a[q] - b[q]; });
    const shut = new Set(), used = new Set();
    for (const [, , , k, i, kx, j] of pairs) {
      if (shut.has(`${k}-${i}`) || used.has(`${kx}-${j}`)) continue;
      shut.add(`${k}-${i}`); used.add(`${kx}-${j}`);
      const s = days[k].sessions[i], a = days[kx].left[j];
      days[k].sessions[i] = { ...s, status: "done", by: { label: GROUP_LABEL[s.sport], min: Math.round(a.sec / 60), on: ymd(a.n) } };
    }
  }
  // Mo–So mit dem, was schon da ist (all = Einheiten ohne Doppelte, t = heute): Status je Einheit
  function weekDays(season, mon, all, t, R) {
    const days = Array.from({ length: 7 }, (_, k) => {
      const n = mon + k, day = dayPlan(season, ymd(n));
      const when = isNaN(t) || n > t ? "future" : n === t ? "today" : "past", now = when === "future" ? [] : actsOn(all, n);
      const prev = groupDay(actsOn(all, n - 1), "winter");
      const sessions = easeAfterWinter(day, day.sessions.map((s) => ({ ...s })), prev, R);
      const c = closeSessions(day, sessions, now, R);
      // vorbei und nicht gemacht: nur Einheiten nach Plan (kein Ruhetag, kein „Locker ankommen“)
      const counts = (s) => s.min != null && (s.sport === "event" || SPORTS.includes(s.sport));
      return { day, when, left: c.left, winter: { today: c.winter, alpine: c.alpine, yesterday: prev },
        sessions: sessions.map((s, i) => c.closed.get(i) || (when === "past" && counts(s) ? { ...s, status: "missed" } : s)) };
    });
    moveSessions(days, R);
    return days;
  }

  function todayPlan({ season, date, level = 0, acts = [] } = {}) {
    const R = { ...RULES, ...((season && season.dayRules) || {}) };
    const n = dn(date), day = dayPlan(season, date);
    if (isNaN(n)) return { day, sessions: [], winter: { today: groupDay([], "winter"), alpine: groupDay([], "alpine"), yesterday: groupDay([], "winter") } };
    const d = weekDays(season, mondayOf(n), mergeActs(acts), n, R)[weekday(n)];
    const open = adjust({ ...day, sessions: d.sessions.filter((s) => !s.status) }, level);
    return { day, sessions: open.concat(d.sessions.filter((s) => s.status)), winter: d.winter };
  }

  // ---------- Ganze Wochen: Wochenplan mit Haken und alle Wochen bis zum Rennen ----------
  const uniq = (list) => list.filter((x, i) => x && list.indexOf(x) === i);
  function weekPlan(season, date, { acts = [], today = null } = {}) {
    const R = { ...RULES, ...((season && season.dayRules) || {}) };
    const mon = mondayOf(dn(date)), t = dn(today);
    if (!season || isNaN(mon)) return null;
    const days = weekDays(season, mon, mergeActs(acts), t, R).map(({ day, when, sessions }) => ({ ...day, when, sessions }));
    return { monday: ymd(mon), sunday: ymd(mon + 6), days, ...weekInfo(season, mon, days) };
  }
  function weekInfo(season, mon, days) {
    const ev = datedEvents(season).find((e) => e.type !== "camp" && dn(e.date) >= mon && dn(e.date) <= mon + 6) || null;
    return { phases: uniq(days.map((d) => d.phase)), deload: deloadSet(season).has(mon), event: ev, targets: weekTargets(season, ymd(mon)) };
  }
  function seasonWeeks(season, date) {
    const P = (season && season.phases) || [], n = dn(date), from = dn(season && season.weekFrom);
    if (!P.length || isNaN(n)) return [];
    const first = mondayOf(Math.max(n, isNaN(from) ? n : from)), last = mondayOf(dn(P[P.length - 1].to)), out = [];
    for (let mon = first; mon <= last; mon += 7) {
      const days = Array.from({ length: 7 }, (_, k) => dayPlan(season, ymd(mon + k)));
      const long = (sport) => { const m = days.flatMap((d) => d.sessions).filter((s) => s.long && s.sport === sport).map((s) => s.min || 0); return m.length ? Math.max(...m) : null; };
      out.push({ monday: ymd(mon), sunday: ymd(mon + 6), ...weekInfo(season, mon, days), longRun: long("run"), longRide: long("bike") });
    }
    return out;
  }

  // ---------- Häufigkeiten und Stunden für Texte (alles aus season in js/data.js) ----------
  const h1 = (h) => String(Math.round(h * 10) / 10).replace(".", ",");
  function weekCounts(season, date) {
    const n = dn(date), from = dn(season && season.weekFrom);
    if (!season || isNaN(n) || !(season.week || []).length) return null;
    // Phase mit Plan: heute, sonst die nächste (Stundenziel und ab weekFrom, ohne Phasen mit eigener Vorlage: die gilt nur kurz)
    const p = (season.phases || []).find((x) => x && dn(x.to) >= n && parseHours(x.hours) && !(dn(x.to) < from) && !(x.week && dn(x.from) > n));
    if (!p) return null;
    const start = Math.max(n, dn(p.from), isNaN(from) ? -Infinity : from);
    const rules = p.rules || {};
    const all = scaleWeek(weekTemplate(season, p, mondayOf(start), false), parseHours(p.hours)[0], rules).flat();      // ohne Kraft, die vor einem Termin ausfällt
    const count = (sport) => all.filter((s) => s.sport === sport && !isStrength(s)).length;
    const strengthBy = [];
    for (const s of all.filter(isStrength)) { const e = strengthBy.find((x) => x[0] === s.title); if (e) e[1]++; else strengthBy.push([s.title, 1]); }
    const strength = sum(strengthBy.map((x) => x[1]));
    const noGym = (season.phases || []).filter((x) => x && x !== p && x.rules && x.rules.noGym && dn(x.to) >= start).map((x) => x.name);
    const week = weekTargets(season, ymd(mondayOf(n)));
    const enduranceH = week ? week.swim + week.bike + week.run + week.event : null;
    const c = { phase: p, current: start === n, from: ymd(start), swim: count("swim"), bike: count("bike"), run: count("run"), strength, strengthBy, noGym, week, enduranceH };
    const say = (k) => (c[k] ? `${c[k]}× ${SPORT_WORD[k]}` : `kein ${SPORT_WORD[k]}`);
    const kraft = `${strength}× Kraft (${strengthBy.map(([t, k]) => `${k}× ${t}`).join(", ")})`;
    c.text = {
      swim: say("swim"), bike: say("bike"), run: say("run"),
      strength: strength ? `${kraft}${noGym.length ? `, im ${noGym.join(" und im ")} keins` : ""}` : `im ${p.name} keine Kraft`,
      endurance: week ? `diese Woche ${h1(enduranceH)} h Ausdauer` : null,
    };
    // diese Phase in einem Satz, ohne Sportarten mit 0: „4× Schwimmen, 3× Rad, 4× Laufen und 3× Kraft (…)“
    const parts = ["swim", "bike", "run"].filter((k) => c[k]).map(say).concat(strength ? [kraft] : []);
    c.text.all = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} und ${parts[parts.length - 1]}` : parts[0] || "";
    return c;
  }

  // Geplante Leg Days von from bis to (einschließlich), für Hinweise wie „Legs kommen zu kurz“
  function legDays(season, from, to) {
    const out = [], a = dn(from), b = dn(to);
    if (!season || isNaN(a) || isNaN(b)) return out;
    for (let n = a; n <= b; n++) if (dayPlan(season, ymd(n)).sessions.some((s) => s.sport === "strength" && /leg/i.test(s.title))) out.push(ymd(n));
    return out;
  }

  return { dayPlan, legDays, runLimit, weekGoal, weekTargets, weekActual, biggestWeek, hoursWords, withGoals, nextEvent, eventList, scaleWeek, allocate, adjust, fill, loadCheck, templateHours, parseHours, todayPlan, weekPlan, seasonWeeks, sportGroup, mergeActs, testIssues, weekCounts, runAnchor };
});
