/*
 * Tagesvorschlag aus der Wochenvorlage – reine Funktionen (kein DOM, kein Date.now()).
 * ------------------------------------------------------------------------------------
 * Grundlage ist season in js/data.js: phases (hours, ramp, rules), week (Vorlage Mo–So), deload, events.
 *
 *   dayPlan(season, date) → { date, kind, phase, goal, sessions, note, event }
 *     kind: "plan" (aus der Vorlage), "arrival" (Locker ankommen), "event" (Termin), "pre" (Tag davor),
 *           "recovery" (2 Tage danach), "free" (Phase ohne Stundenziel, z. B. Reise), "none" (außerhalb der Saison)
 *     Jeder Tag wird nach der Phase dieses Tages gerechnet (auch in Wochen mit Phasenwechsel).
 *   weekGoal(season, date) → Stundenziel der Woche für die Phase an diesem Tag (null = keins)
 *     ramp "up": von der unteren zur oberen Zahl über die Wochen der Phase, "down" umgekehrt, sonst die Mitte.
 *     Erholungswochen (deload.weeks) zählen nicht zur Rampe: Ziel = factor × Ziel der Vorwoche.
 *   weekTargets(season, monday) → Soll in Stunden je Disziplin und gesamt { swim, bike, run, strength, other, total }
 *   scaleWeek(week, goalHours, rules) → 7 Tage mit skalierten Einheiten. Kraft bleibt bei ihren Minuten,
 *     die Ausdauer wird gemeinsam auf das Wochenziel skaliert (allocate).
 *   allocate(items, targetMin) → Minuten je Einheit: anteilig zu min, zwischen 20 und max, in 5-min-Schritten,
 *     zusammen targetMin. Was eine Einheit über ihr max hinaus bräuchte, geht an die anderen.
 *   adjust(day, level) → Einheiten nach Bereitschaft: 1 = harte Einheit locker und kürzer, sonst etwas kürzer;
 *     2 = nur die erste Einheit als lockere Regeneration; 3 = Ruhetag. Termine und Erholungstage bleiben.
 *   fill(text, zones) → Platzhalter {ss} {p2} {z2} {hr2} {hr1} ersetzen
 *   loadCheck({ level, ratio, throttle }) → { level, note, hint } – hohes Garmin-Belastungsverhältnis
 *   templateHours(week) → Stunden der Vorlage je Disziplin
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

  function scaleWeek(week, goalHours, rules = {}) {
    const days = (week || []).map((d) => ((d && d.sessions) || [])
      .filter((s) => !(rules.noGym && isStrength(s)) && !(rules.noBike && s.sport === "bike"))
      .map((s) => ({ ...s })));
    const all = days.flat(), endu = all.filter((s) => !isStrength(s));
    const target = goalHours * 60 - sum(all.filter(isStrength).map((s) => s.min || 0));
    allocate(endu, target).forEach((m, i) => { endu[i].min = m; });
    return days;
  }

  const EASY_DETAIL = {
    swim: "Lockeres Schwimmen mit Technikfokus, keine harten Serien.",
    run: "Gleiche Dauer, aber nur Zone 2 nach Puls ({hr2}) statt Intervallen.",
    bike: "Gleiche Dauer, ruhig in Zone 2 ({p2} W, Puls {hr2}) statt Sweet Spot oder Intervallen.",
  };
  const easyVersion = (s) => ({ ...s, title: s.easy || s.title, type: "easy", detail: EASY_DETAIL[s.sport] || s.detail });

  const ARRIVAL = { sport: "other", title: "Locker ankommen", min: 30, type: "easy",
    detail: "Nach dem Rückflug: 30 min ganz locker (Spaziergang, lockeres Rad oder Schwimmen), Mobility, viel trinken und früh schlafen. Kein Training nach Plan." };
  const REST = { sport: "other", title: "Ruhetag", min: null, type: "rest",
    detail: "Kein Training. Spaziergang, 20 min Mobility, früh schlafen, viel trinken.", changed: "Erholung hat Vorrang" };
  const EVENT_DETAIL = {
    race: "Wettkampftag: einlaufen bzw. einfahren nach Gefühl, danach locker ausrollen. Kein weiteres Training.",
    main: "Renntag. Pacing und Verpflegung wie geübt – viel Erfolg!",
    training: "Dein Termin heute: gleichmäßig in Zone 2 ({hr2}), unterwegs trinken und essen.",
  };

  function eventAround(season, n) {
    const evs = ((season && season.events) || []).filter((e) => e && e.date && e.type !== "camp" && !isNaN(dn(e.date)));
    const at = (k) => evs.find((e) => n - dn(e.date) === k);
    let e = at(0);
    if (e) return { kind: "event", event: e, session: { sport: "event", title: e.name, min: null, type: e.type === "main" ? "race" : e.type === "training" ? "event" : "race", detail: EVENT_DETAIL[e.type] || EVENT_DETAIL.race } };
    if ((e = at(-1))) return { kind: "pre", event: e, session: { sport: "run", title: "Kurz locker", min: 30, type: "easy", detail: `30 min ganz locker (Lauf oder Rad) mit 3 kurzen Steigerungen à 15–20 s. Morgen: ${e.name}.` } };
    if ((e = at(1) || at(2))) return { kind: "recovery", event: e, session: { sport: "other", title: "Erholung", min: null, type: "rest", detail: `Erholung nach „${e.name}“: kein Training nach Plan. Spazieren, Mobility; bei Lust 20–30 min ganz locker schwimmen oder radeln.` } };
    return null;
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
    if (out.goal == null || !(season.week || []).length) return { ...out, kind: "free" };
    const rules = out.phase.rules || {};
    if (rules.arrivalDays && n - dn(out.phase.from) < rules.arrivalDays) return { ...out, kind: "arrival", sessions: [{ ...ARRIVAL }] };
    const wd = weekday(n), tpl = season.week[wd] || {};
    const sessions = (scaleWeek(season.week, out.goal, rules)[wd] || []).map((s) => (rules.noHard && s.type === "hard" ? easyVersion(s) : s));
    return { ...out, kind: "plan", sessions, note: tpl.note || null };
  }

  function weekTargets(season, monday) {
    const m = mondayOf(dn(monday)), t = { swim: 0, bike: 0, run: 0, strength: 0, other: 0, total: 0 };
    if (isNaN(m)) return t;
    for (let k = 0; k < 7; k++) {
      for (const s of dayPlan(season, ymd(m + k)).sessions) {
        if (!s.min) continue;
        t[SPORTS.includes(s.sport) ? s.sport : "other"] += s.min / 60;
        t.total += s.min / 60;
      }
    }
    return t;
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
    if (level >= 3) return [{ ...REST }];
    if (kind === "arrival" || kind === "pre") return list;      // schon locker und kurz
    if (level === 2) return [{ ...regen(list[0]), changed: "deutlich entschärft" }];
    return list.map((s) => {
      if (s.type === "hard") return { ...easyVersion(s), min: roundMin(s.min * 0.8), changed: "Intensität raus, etwas kürzer" };
      if (s.min != null && s.type !== "rest") return { ...s, min: roundMin(s.min * 0.85), changed: "etwas kürzer" };
      return s;
    });
  }

  const mmss = (sec) => { sec = Math.round(sec); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; };
  function fill(text, zones) {
    const z = zones || {}, pair = (a) => Array.isArray(a) && a[0] != null && a[1] != null;
    const ftp = Number(z.ftp), p2 = z.power && z.power[1], r2 = z.run && z.run[1], h2 = z.hr && z.hr[1];
    const map = {
      ss: ftp > 0 ? `${Math.round(ftp * 0.88)}–${Math.round(ftp * 0.93)}` : "88–93 % FTP",
      p2: pair(p2) ? `${p2[0]}–${p2[1]}` : "Zone-2-",
      z2: pair(r2) && r2[0] > 0 && r2[1] > 0 ? `${mmss(1000 / r2[1])}–${mmss(1000 / r2[0])} /km` : "Zone-2-Tempo",
      hr2: pair(h2) ? `${h2[0]}–${h2[1]} bpm` : "Zone 2",
      hr1: pair(h2) ? `unter ${h2[0]} bpm` : "sehr locker",
    };
    return String(text || "").replace(/\{(ss|p2|z2|hr2|hr1)\}/g, (_, k) => map[k]);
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

  return { dayPlan, weekGoal, weekTargets, scaleWeek, allocate, adjust, fill, loadCheck, templateHours, parseHours };
});
