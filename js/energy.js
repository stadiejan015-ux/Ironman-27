/*
 * Kalorienziel pro Tag („Essen heute: mindestens ca. 3.800 kcal“) – reine Funktionen (kein DOM, kein Date.now()).
 * ------------------------------------------------------------------------------------------------------------
 * Eine grobe Untergrenze, damit an Trainingstagen kein Defizit entsteht. Kein Ernährungsplan, kein Essen zählen.
 *
 *   kcal(min, met, kg)       → Minuten × MET × 3,5 × kg / 200 (Brutto, wie Garmins Kalorien einer Einheit)
 *   swimMet(secPer100)       → MET aus dem Schwimmtempo, linear zwischen den Stützpunkten (energy.swim), außerhalb begrenzt
 *   swimKcal({ sec, km }, kg, cfg) → Schätzung aus Bewegungszeit und Strecke (ohne Strecke: Standard-Tempo)
 *   need({ today, kg, days, loads, acts, planned, ignore, cfg }) → {
 *     total   auf 100 kcal gerundet, null ohne Grundumsatz oder Gewicht
 *     raw     ungerundete Summe
 *     bmr      { kcal, n }  Median des Garmin-Grundumsatzes der letzten 7 Tage vor heute (heute ist unvollständig)
 *     everyday { kcal, n }  Alltag: Median der letzten 28 Tage vor heute von aktiv − kcal aller Garmin-Einheiten des Tages
 *                           (auch ignorierter). Ohne Schwimmtage (Garmin-Schwimmkalorien ohne Puls sind unzuverlässig)
 *                           und ohne Tage mit einer Einheit ohne kcal; nie unter 0
 *     training [{ start, title, cat, min, kcal, how, planned }]  heute; how: swim | garmin | met | plan | plan-met
 *     trainingKcal, trend { drop, n, add }
 *   }
 *     days:    Garmin-Tage [{ date, bmrKcal, activeKcal, weight }]
 *     loads:   Garmin-Einheiten [{ id, start, type, sec, kcal, hr }] (roh, auch ignorierte – fürs Abziehen im Alltag)
 *     acts:    Strava-Einheiten [{ start: "JJJJ-MM-TTTHH:MM", sport, sec (Bewegungszeit), km, name }]
 *     planned: Tagesvorschlag (Plan.todayPlan().sessions): status done/replaced und Ruhetage zählen nicht, die echte
 *              Einheit zählt ja schon. typical: true = Dauer offen (Reise-Gym) → eigene typische Dauer.
 *     ignore:  (x: { start, sport, name }) → true = Einheit zählt nicht (Zwift-Regel der Reise)
 *   Training heute: Schwimmen immer geschätzt (nie Garmins Zahl), sonst Garmin-kcal der Einheit oder ihres Garmin-Zwillings,
 *   sonst MET-Ersatzwert. Offene geplante Einheiten: eigener kcal/min-Schnitt der letzten 8 Wochen je Sportart
 *   (nur Einheiten mit Garmin-kcal, Schwimmen aus den Schätzungen), sonst MET-Ersatzwert. Termine (sport "event"):
 *   nur die Minuten, die heute noch nicht trainiert sind.
 *   Gewichtstrend: mindestens 6 Wiegungen in den letzten 14 Tagen (heute eingeschlossen); Schnitt der letzten 7 Tage
 *   mindestens 0,4 kg unter den 7 davor → +200 kcal, mindestens 0,8 kg → +300. Nie ein Abzug.
 * Läuft im Browser (window.Energy, braucht window.Plan) und in Node (require("./js/energy.js")).
 */
(function (root, factory) {
  const plan = typeof module === "object" && module.exports ? require("./plan.js") : root.Plan;
  const api = factory(plan);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Energy = api;
})(typeof self !== "undefined" ? self : this, function (Plan) {
  "use strict";

  const DEFAULTS = {
    met: { run: 10, bike: 8, strength: 5, winter: 8, other: 4, event: 9 },
    swim: [[165, 5.8], [131, 8.0], [87, 10.5]],   // [Sekunden pro 100 m, MET]: 2:45 · 2:11 · 1:27
    swimPace: 131,                                  // Standard-Tempo ohne Strecke (2:11/100 m)
    bmrDays: 7, everydayDays: 28, rateDays: 56, rateMinMin: 10, typicalMin: 60,
    trend: { days: 14, minWeighings: 6, steps: [[0.8, 300], [0.4, 200]] },
    round: 100,
  };
  const conf = (cfg) => {
    const c = { ...DEFAULTS, ...(cfg || {}) };
    return { ...c, met: { ...DEFAULTS.met, ...((cfg && cfg.met) || {}) }, trend: { ...DEFAULTS.trend, ...((cfg && cfg.trend) || {}) } };
  };

  // Kalendertag als ganze Zahl (Tage seit 1970-01-01), zeitzonenfest
  const dn = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ""));
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : NaN;
  };
  const median = (xs) => {
    const v = xs.slice().sort((a, b) => a - b), k = v.length;
    return k ? (k % 2 ? v[(k - 1) / 2] : (v[k / 2 - 1] + v[k / 2]) / 2) : null;
  };
  const num = (x) => (typeof x === "number" && isFinite(x) ? x : null);

  const kcal = (min, met, kg) => (min * met * 3.5 * kg) / 200;

  function swimMet(secPer100, cfg) {
    const pts = conf(cfg).swim.slice().sort((a, b) => b[0] - a[0]);   // langsam → schnell
    const p = Number(secPer100);
    if (!(p > 0)) return null;
    if (p >= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [p0, m0] = pts[i - 1], [p1, m1] = pts[i];
      if (p >= p1) return m0 + ((p0 - p) / (p0 - p1)) * (m1 - m0);
    }
    return pts[pts.length - 1][1];
  }
  const paceOf = (x) => (x.km > 0 && x.sec > 0 ? x.sec / (x.km * 10) : null);
  function swimKcal(x, kg, cfg, pace) {
    const p = paceOf(x) || pace || conf(cfg).swimPace;
    return kcal((Number(x.sec) || 0) / 60, swimMet(p, cfg), kg);
  }

  // Kategorie für MET und Schnitt: swim | bike | run | strength | winter | other (Ski alpin zählt als Wintersport)
  const catOf = (sport) => {
    const g = Plan && Plan.sportGroup(sport);
    return !g ? "other" : g.group === "alpine" ? "winter" : g.group;
  };
  const LABEL = { swim: "Schwimmen", bike: "Rad", run: "Lauf", strength: "Kraft", winter: "Wintersport", other: "Sonstiges", event: "Termin" };

  function need({ today, kg, days = [], loads = [], acts = [], planned = [], ignore = null, cfg = null } = {}) {
    const c = conf(cfg), t = dn(today), skip = typeof ignore === "function" ? ignore : () => false;
    const KG = num(kg) && kg > 0 ? kg : null;

    // Strava + Garmin ohne Doppelte, ohne ignorierte Einheiten
    const items = Plan.mergeActs([]
      .concat((acts || []).filter((a) => a && !skip({ start: a.start, sport: a.sport, name: a.name || "" }))
        .map((a) => ({ start: a.start, sport: a.sport, sec: a.sec, km: a.km, name: a.name || "", src: "strava" })))
      .concat((loads || []).filter((l) => l && !skip({ start: l.start, sport: l.type, name: l.name || "" }))
        .map((l) => ({ start: l.start, sport: l.type, sec: l.sec, kcal: l.kcal, hr: l.hr, src: "garmin" }))), { twins: true })
      .map((a) => ({ ...a, cat: catOf(a.sport), gk: num(a.src === "garmin" ? a.kcal : a.twin ? a.twin.kcal : null) }));

    // eigenes Schwimmtempo (Median der letzten 8 Wochen) für Schwimmen ohne Strecke
    const inRate = (a) => a.n < t && a.n >= t - c.rateDays;
    const paces = items.filter((a) => a.cat === "swim" && inRate(a)).map(paceOf).filter(Boolean);
    const pace = median(paces) || c.swimPace;
    const valueOf = (a) => {
      if (a.cat === "swim") return { kcal: KG ? swimKcal(a, KG, c, pace) : null, how: "swim" };
      if (a.gk != null) return { kcal: a.gk, how: "garmin" };
      return { kcal: KG ? kcal(a.sec / 60, c.met[a.cat], KG) : null, how: "met" };
    };

    // erledigtes Training heute
    const doneToday = items.filter((a) => a.n === t).map((a) => ({
      start: a.start, title: a.name || (a.g && a.g.label) || LABEL[a.cat], cat: a.cat, min: Math.round(a.sec / 60),
      ...valueOf(a), planned: false,
    })).sort((x, y) => String(x.start).localeCompare(String(y.start)));
    const doneMin = doneToday.reduce((s, x) => s + x.min, 0);

    // eigener Schnitt je Kategorie (kcal/min, 8 Wochen): nur gemessene Garmin-kcal, Schwimmen aus den Schätzungen
    const hist = items.filter(inRate);
    const rateOf = (cat) => {
      let k = 0, m = 0;
      for (const a of hist) if (a.cat === cat && a.sec > 0) {
        const v = cat === "swim" ? (paceOf(a) && KG ? swimKcal(a, KG, c) : null) : a.gk;
        if (v != null) { k += v; m += a.sec / 60; }
      }
      return m >= c.rateMinMin ? k / m : null;
    };
    const typicalMin = (cat) => {
      const d = median(hist.filter((a) => a.cat === cat && a.sec > 0).map((a) => a.sec / 60));
      return d ? Math.round(d) : c.typicalMin;
    };

    // offene Einheiten aus dem Tagesvorschlag
    const open = [];
    for (const s of planned || []) {
      if (!s || s.status === "done" || s.status === "replaced" || s.type === "rest") continue;
      const cat = s.sport === "event" ? "event" : ["swim", "bike", "run", "strength", "winter"].includes(s.sport) ? s.sport : "other";
      let min = num(s.min);
      if (min == null && s.typical) min = typicalMin(cat);
      if (cat === "event" && min != null) min = Math.max(0, min - doneMin);
      if (!(min > 0)) continue;
      const rate = cat === "event" ? null : rateOf(cat);
      const v = rate != null ? { kcal: rate * min, how: "plan" }
        : { kcal: !KG ? null : cat === "swim" ? kcal(min, swimMet(pace, c), KG) : kcal(min, c.met[cat], KG), how: "plan-met" };
      open.push({ start: null, title: s.title || LABEL[cat], cat, min, ...v, planned: true });
    }
    const training = doneToday.concat(open);
    const trainingKcal = training.reduce((s, x) => s + (x.kcal || 0), 0);

    // Garmin-Tage vor heute, neueste zuerst
    const before = (days || []).filter((d) => d && dn(d.date) < t).sort((a, b) => dn(b.date) - dn(a.date));
    const bmrList = before.filter((d) => num(d.bmrKcal) > 0).slice(0, c.bmrDays).map((d) => d.bmrKcal);
    const bmr = { kcal: median(bmrList), n: bmrList.length };

    // Alltag: aktive kcal minus alle Garmin-Einheiten des Tages (roh, auch ignorierte)
    const loadsBy = new Map(), swimDay = new Set();
    for (const l of loads || []) {
      if (!l) continue;
      const n = dn(l.start);
      if (!loadsBy.has(n)) loadsBy.set(n, []);
      loadsBy.get(n).push(l);
      if (catOf(l.type) === "swim") swimDay.add(n);
    }
    for (const a of acts || []) if (a && catOf(a.sport) === "swim") swimDay.add(dn(a.start));
    const window28 = before.filter((d) => num(d.activeKcal) != null).slice(0, c.everydayDays);
    const ev = [];
    for (const d of window28) {
      const n = dn(d.date), ls = loadsBy.get(n) || [];
      if (swimDay.has(n) || ls.some((l) => num(l.kcal) == null)) continue;
      ev.push(Math.max(0, d.activeKcal - ls.reduce((s, l) => s + l.kcal, 0)));
    }
    const everyday = { kcal: ev.length ? median(ev) : 0, n: ev.length };

    // Gewichtstrend (heute eingeschlossen): 7 Tage gegen die 7 davor
    const half = Math.floor(c.trend.days / 2);
    const w = (days || []).filter((d) => d && num(d.weight) > 0 && dn(d.date) <= t && dn(d.date) > t - c.trend.days);
    const last = w.filter((d) => dn(d.date) > t - half).map((d) => d.weight), prev = w.filter((d) => dn(d.date) <= t - half).map((d) => d.weight);
    const avg = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
    const drop = last.length && prev.length ? Math.round((avg(prev) - avg(last)) * 100) / 100 : null;
    let add = 0;
    if (w.length >= c.trend.minWeighings && drop != null) {
      for (const [kgDrop, extra] of c.trend.steps.slice().sort((a, b) => b[0] - a[0])) if (drop >= kgDrop) { add = extra; break; }
    }
    const trend = { drop, n: w.length, add };

    const ok = bmr.kcal != null && KG != null;
    const raw = ok ? bmr.kcal + everyday.kcal + trainingKcal + add : null;
    const total = raw == null ? null : Math.round(raw / c.round) * c.round;
    return { total, raw, bmr, everyday, training, trainingKcal, trend, kg: KG };
  }

  return { kcal, swimMet, swimKcal, need, conf, DEFAULTS };
});
