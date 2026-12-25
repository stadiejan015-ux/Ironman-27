/*
 * Rennprognose „Wenn heute Renntag wäre“.
 * -----------------------------------------
 * predictRace(data, config) ist eine reine Funktion (kein DOM, kein Date.now()):
 *   data   = { strava: window.STRAVA, garmin: window.GARMIN, asOf: "YYYY-MM-DD" }
 *   config = window.TRAINING.prediction (siehe js/data.js)
 *   → { …, inputs: { ftp, ftpSource, ftpDate, … }, sub: subState(…) }
 * Testwerte mit Datum (dieselben Funktionen nutzt die Seite für Watt, FTP-Kachel und Hinweise):
 *   currentFtp({ tests, strava, fallback, date }) → { ftp, date, source: "Test"|"Strava"|"Fallback", note }
 *     neuestes Ergebnis aus prediction.bike.ftpTests bis date (einschließlich), sonst Strava, sonst Fallback
 *   currentCss({ tests, date }) → { sec, date, t400, t200 } (Sekunden, CSS pro 100 m) oder null
 *   testState({ kind: "ftp"|"css", current, season, date, maxWeeks }) → { state, text, short }
 *     state: "missing" (Testtag vorbei, nichts eingetragen), "travel" (Reise-Phase zwischen Test und heute),
 *     "old" (älter als maxWeeks Wochen), "planned" (kein Wert mit Datum, Test geplant), "ok"
 *     text = Hinweis (null bei „ok“), short = Kurzform für die FTP-Kachel
 *   testNote(…) → nur der Hinweis (testState(…).text)
 *   subState({ realistic, conservative, target }) → { state: "sure"|"maybe"|"no", text, cls }
 *     sicher nur, wenn die ganze Spanne unter dem Ziel liegt
 *   racePower(ftp, config.bike) → [W, W] Watt im Ironman-Tempo (intensityRange × FTP)
 *   goalNeeds(data, config, goals) → { swim, bike, run }: je { goal (s), need, now, ok } – der Wert, mit dem das Modell genau
 *     die Zielzeit ergibt: CSS in s/100 m, FTP in W, Bestzeit über km (5 oder 10) in s. now = heute (null = nicht gemessen),
 *     date = Tag der Bestzeit; bike.kmh = Tempo der Zielzeit, bike.ride = beste echte Fahrt (wie bike.check)
 *   predictRace(…).bike.check → Gegenprobe mit der besten echten Fahrt ab bike.compare.minKm: { date, km, sec, elev, kmh,
 *     powerW (Leistung, die das Modell dafür bräuchte), raceSec (Zeit damit auf der Rennstrecke) } oder null
 *   levers(data, config) → [{ key, text, sec }] – so viele Sekunden bringt ein Schritt im Modell, größter zuerst
 * date: "YYYY-MM-DD" oder Date (Ortszeit).
 * Läuft im Browser (window.predictRace, window.Prediction) und in Node (require("./js/prediction.js")).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { Object.assign(root, api); root.Prediction = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const G = 9.81;
  const DAY = 86400000;
  const RUN_LABELS = { "5k": "5 km", "10k": "10 km" };
  const RUN_KM = { "5k": 5, "10k": 10 };
  const RUN_NAME = { "5k": "5-km", "10k": "10-km" };

  /* ---------- Helfer ---------- */
  const toSec = (v) => (typeof v === "number" ? v : String(v).split(":").reduce((a, x) => a * 60 + Number(x), 0));
  const nf = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
  const mmss = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const hms = (s) => { s = Math.round(s); return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
  const utc = (iso) => Date.parse(String(iso).slice(0, 10) + "T00:00:00Z");
  const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / DAY);
  const isoMinusDays = (iso, n) => new Date(utc(iso) - n * DAY).toISOString().slice(0, 10);
  const deDate = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-"); return `${d}.${m}.${y}`; };
  const hm = (s) => { const m = Math.round(s / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
  function quantile(sorted, q) {
    if (!sorted.length) return null;
    const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }

  /* ---------- Testwerte mit Datum: FTP und CSS ---------- */
  const pad2 = (x) => String(x).padStart(2, "0");
  const isoDay = (d) => (d instanceof Date ? `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` : String(d || "").slice(0, 10));
  const validIso = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || "")) && !Number.isNaN(utc(x));
  const ddmm = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
  const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const wdDdmm = (iso) => `${WD[new Date(utc(iso)).getUTCDay()]} ${ddmm(iso)}`;

  function currentFtp({ tests, strava, fallback, date } = {}) {
    const day = isoDay(date);
    const t = (tests || []).filter((x) => x && validIso(x.date) && Number(x.ftp) > 0 && (!validIso(day) || x.date <= day))
      .sort((a, b) => a.date.localeCompare(b.date)).pop();
    if (t) return { ftp: Number(t.ftp), date: t.date, source: "Test", note: t.note || null };
    if (Number(strava) > 0) return { ftp: Number(strava), date: null, source: "Strava", note: null };
    return { ftp: fallback, date: null, source: "Fallback", note: null };
  }

  function currentCss({ tests, date } = {}) {
    const day = isoDay(date);
    const ok = (tests || []).map((x) => {
      if (!x || !x.t400 || !x.t200) return null;
      const t400 = toSec(x.t400), t200 = toSec(x.t200), sec = (t400 - t200) / 2;
      const d = validIso(x.date) ? String(x.date).slice(0, 10) : null;
      if (!(sec > 0) || (d && validIso(day) && d > day)) return null;
      return { sec, date: d, t400, t200 };
    }).filter(Boolean).sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));   // ohne Datum = ältester
    return ok.length ? ok[ok.length - 1] : null;
  }

  function testState({ kind, current, season, date, maxWeeks = 8 } = {}) {
    const day = isoDay(date), css = kind === "css", name = css ? "CSS" : "FTP";
    const weeks = Number(maxWeeks) > 0 ? Number(maxWeeks) : 8;
    const planned = ((season && season.tests) || []).filter((t) => t && t.kind === kind && validIso(t.date)).map((t) => t.date).sort();
    const valDate = current && validIso(current.date) ? current.date : null;
    const ok = (short) => ({ state: "ok", text: null, short });
    if (!validIso(day)) return ok(null);
    // Testtag vorbei, aber kein Ergebnis von diesem Tag oder später
    const missed = planned.filter((d) => d < day && !(valDate && valDate >= d)).pop();
    if (missed) return { state: "missing", text: `${name}-Test vom ${ddmm(missed)} noch nicht eingetragen – ${css ? "Zeiten" : "Wert"} Claude Code sagen`, short: `Test vom ${ddmm(missed)} fehlt` };
    const next = planned.find((d) => d >= day);
    const nextText = next ? (next === day ? " Neuer Test heute." : ` Neuer Test ${wdDdmm(next)}`) : "";
    if (valDate) {
      const value = css ? `CSS ${mmss(current.sec)} /100 m` : `FTP ${current.ftp} W`;
      // Reise-Phase, die nach dem Test begonnen hat (bis heute)
      const trip = ((season && season.phases) || []).filter((p) => p && p.travel && validIso(p.from) && p.from > valDate && p.from <= day).pop();
      if (trip) return { state: "travel", short: `vom ${ddmm(valDate)}, vor der ${trip.name}`,
        text: `${value} vom ${ddmm(valDate)}, vor der ${trip.name} gemessen – ${css ? "Tempo eher zu schnell, im Zweifel nach Gefühl" : "Watt eher zu hoch, im Zweifel nach Puls"}.${nextText}` };
      if (daysBetween(valDate, day) > weeks * 7) return { state: "old", short: `vom ${ddmm(valDate)}, über ${weeks} Wochen alt`,
        text: `${name} vom ${ddmm(valDate)}, über ${weeks} Wochen alt – neuer Test sinnvoll` };
      return ok(`Test vom ${ddmm(valDate)}`);
    }
    if (next) return { state: "planned", text: `${name}-Test geplant am ${wdDdmm(next)}`, short: `Test geplant ${wdDdmm(next)}` };
    return ok(current && current.source ? `aus ${current.source}` : null);
  }
  const testNote = (o) => testState(o).text;

  function subState({ realistic, conservative, target }) {
    const h = Math.floor(target / 3600), m = Math.round((target % 3600) / 60);
    const label = `Sub-${h}${m ? `:${pad2(m)}` : ""}`, gap = realistic - target;
    if (conservative <= target) return { state: "sure", cls: "good", text: `✓ ${label}${gap < -60 ? `, ${Math.floor(-gap / 60)} min Puffer` : ""}` };
    if (realistic <= target) return { state: "maybe", cls: "neutral", text: `${label} möglich, nicht sicher (bis ${hm(conservative)})` };
    return { state: "no", cls: "warn", text: `noch ${Math.ceil(gap / 60)} min bis ${label}` };
  }

  /* ---------- Eingaben aus den Rohdaten ---------- */
  function extractInputs(data, cfg) {
    const strava = data.strava || {}, garmin = data.garmin || {}, fb = cfg.fallback || {};
    const asOf = String(data.asOf || strava.snapshotDate || "").slice(0, 10);
    const warnings = [];
    const acts = (strava.activities || []).map(([date, sport, name, km, sec, elev]) => ({ date, sport, name, km, sec, elev }));

    // FTP wie auf der Seite: neuester Test bis asOf, sonst Strava, sonst Fallback
    const fv = currentFtp({ tests: (cfg.bike || {}).ftpTests, strava: strava.zones && strava.zones.ftp, fallback: fb.ftp, date: asOf });
    const ftp = fv.ftp, ftpSource = fv.source, ftpDate = fv.date, ftpNote = fv.note;
    if (ftpSource === "Fallback") warnings.push("FTP fehlt in den Strava-Daten – Fallback aus der Konfiguration.");
    const maxAgeDays = (Number(cfg.testMaxWeeks) > 0 ? Number(cfg.testMaxWeeks) : 8) * 7;

    let weightKg = null, weightSource = null;
    const gw = (garmin.days || []).filter((d) => d.weight != null).sort((a, b) => a.date.localeCompare(b.date)).pop();
    if (gw) { weightKg = gw.weight; weightSource = `Garmin, ${deDate(gw.date)}`; }
    else if (strava.athlete && strava.athlete.weightKg) { weightKg = strava.athlete.weightKg; weightSource = "Strava-Profil"; }
    else { weightKg = fb.weightKg; weightSource = "Fallback"; warnings.push("Körpergewicht fehlt – Fallback aus der Konfiguration."); }

    const runBests = {};
    for (const key of Object.keys(RUN_LABELS)) {
      const hit = ((strava.bests && strava.bests.run) || []).find((r) => r[0] === RUN_LABELS[key]);
      if (hit) runBests[key] = { sec: hit[1], date: hit[2], source: "Strava" };
      else if (fb["run" + key]) { runBests[key] = { sec: fb["run" + key], date: null, source: "Fallback" }; warnings.push(`${RUN_LABELS[key]}-Bestzeit fehlt – Fallback.`); }
    }

    return {
      asOf, ftp, ftpSource, ftpDate, ftpNote, maxAgeDays, weightKg, weightSource, runBests, warnings,
      fallbackSwimPace: fb.swimPace100 || 140,
      swims: acts.filter((a) => a.sport === "Swim" && a.km > 0 && a.sec > 0),
      runs: acts.filter((a) => a.sport === "Run" || a.sport === "TrailRun"),
      rides: acts.filter((a) => a.sport === "Ride" && a.km > 0 && a.sec > 0),   // draußen, ohne Rolle
    };
  }

  /* ---------- Schwimmen ---------- */
  function predictSwim(inp, c) {
    const meters = c.distanceKm * 1000;
    const distFactor = c.openWaterFactor;
    const raceTime = (pace100) => (pace100 + c.wetsuitBonus) * (meters / 100) * distFactor;
    const cur = currentCss({ tests: c.cssTests, date: inp.asOf });
    const common = [`Neo ${c.wetsuitBonus < 0 ? "−" + Math.abs(c.wetsuitBonus) : "+" + c.wetsuitBonus} s/100 m`, `Freiwasser & Navigation +${nf((distFactor - 1) * 100)} % Strecke (${nf(meters * distFactor)} m)`];

    if (cur) {
      const t = cur, t400 = cur.t400, t200 = cur.t200, css = cur.sec;
      const age = t.date ? daysBetween(t.date, inp.asOf) : null;
      const [offOpt, offCons] = c.cssOffsetRange;
      return {
        method: "css",
        realistic: raceTime(css + c.cssOffset), optimistic: raceTime(css + offOpt), conservative: raceTime(css + offCons),
        pace100: css + c.cssOffset + c.wetsuitBonus,
        confidence: age != null && age <= 42 ? "hoch" : "mittel",
        test: cur,
        inputs: [
          `CSS-Test${t.date ? ` vom ${deDate(t.date)}` : ""}: 400 m ${mmss(t400)}, 200 m ${mmss(t200)} → CSS (${mmss(t400)} − ${mmss(t200)}) / 2 = ${mmss(css)} /100 m`,
          `Renn-Pace = CSS + ${c.cssOffset} s (Spanne +${offOpt} bis +${offCons} s)`,
          ...common,
        ],
      };
    }

    // Ohne CSS-Test: Einheiten der letzten Wochen. Sind es weniger als fallbackMinSwims, die neuesten so vielen – sonst
    // hinge die ganze Schwimmzeit an einer einzigen Einheit.
    const minKm = c.fallbackMinMeters / 1000, minN = Number(c.fallbackMinSwims) || 0;
    const since = isoMinusDays(inp.asOf, c.fallbackWeeks * 7);
    const all = inp.swims.filter((s) => s.km >= minKm).sort((a, b) => b.date.localeCompare(a.date));
    const recent = all.filter((s) => s.date.slice(0, 10) >= since);
    const few = recent.length < Math.max(1, minN);
    const pool = !few ? recent : minN ? all.slice(0, minN) : all;
    const minM = nf(c.fallbackMinMeters);
    const from = !few ? `${pool.length} Einheiten ab ${minM} m (letzte ${c.fallbackWeeks} Wochen)`
      : minN && pool.length ? `den neuesten ${pool.length} Einheiten ab ${minM} m (${ddmm(pool[pool.length - 1].date)}–${deDate(pool[0].date)}; in den letzten ${c.fallbackWeeks} Wochen ${recent.length ? `nur ${recent.length}` : "keine"})`
      : `${pool.length} Einheiten ab ${minM} m (alle, keine in den letzten Wochen)`;
    const paces = pool.map((s) => s.sec / (s.km * 10)).sort((a, b) => a - b);
    const med = paces.length ? quantile(paces, 0.5) : inp.fallbackSwimPace;
    const fast = paces.length > 1 ? quantile(paces, 0.25) : med;
    const slow = paces.length > 1 ? quantile(paces, 0.75) : med;
    return {
      method: "median",
      realistic: raceTime(med), optimistic: raceTime(fast), conservative: raceTime(slow),
      pace100: med + c.wetsuitBonus,
      confidence: "niedrig",
      inputs: [
        paces.length
          ? `Kein CSS-Test – Median-Pace aus ${from}: ${mmss(med)} /100 m`
          : `Keine Schwimmeinheiten ab ${minM} m – Fallback ${mmss(med)} /100 m`,
        paces.length > 1 ? `Spanne aus 25.–75. Perzentil: ${mmss(fast)} bis ${mmss(slow)} /100 m` : "Keine Spanne (zu wenige Einheiten)",
        ...common,
        "Genauer mit einem CSS-Test (400 m + 200 m): die beiden Zeiten danach Claude Code sagen",
      ],
    };
  }

  /* ---------- Rad: Physikmodell ---------- */
  // Löst P·η = (Crr·m·g·cosθ + m·g·sinθ)·v + 0,5·ρ·CdA·v³ per Bisektion nach v (m/s).
  function solveSpeed(power, grade, p) {
    const theta = Math.atan(grade);
    const lin = p.crr * p.mass * G * Math.cos(theta) + p.mass * G * Math.sin(theta);
    const cub = 0.5 * p.rho * p.cda;
    const target = power * p.eta;
    const f = (v) => lin * v + cub * v * v * v - target;
    let lo = 0.01, hi = 40;
    if (f(hi) < 0) return hi;
    for (let i = 0; i < 100; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) > 0) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2;
  }

  function bikeTime(ftp, intensity, cda, mass, c) {
    const p = { crr: c.crr, rho: c.rho, eta: c.eta, cda, mass };
    const P = ftp * intensity;
    const climbKm = Math.min(c.elevationM / c.climbGrade / 1000, c.distanceKm / 2);
    const flatKm = c.distanceKm - 2 * climbKm;
    const vMax = c.maxDescentKmh / 3.6;
    const segs = [
      { name: "bergauf", km: climbKm, grade: c.climbGrade, power: P * c.climbPowerFactor },
      { name: "bergab", km: climbKm, grade: -c.climbGrade, power: P * c.descentPowerFactor },
      { name: "flach", km: flatKm, grade: 0, power: P },
    ].map((s) => {
      let v = solveSpeed(s.power, s.grade, p);
      if (s.grade < 0 && v > vMax) v = vMax;
      return { ...s, kmh: v * 3.6, sec: (s.km * 1000) / v };
    });
    const sec = segs.reduce((a, s) => a + s.sec, 0) * c.overheadFactor;
    return { sec, power: P, segs, kmh: c.distanceKm / (sec / 3600) };
  }

  // FTP, bei der bikeTime die gewünschte Zeit ergibt (Bisektion, mehr Watt = kürzer)
  function ftpFor(sec, intensity, mass, c) {
    let lo = 50, hi = 1000;
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (bikeTime(mid, intensity, c.cda, mass, c).sec > sec) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  // Gegenprobe zum Modell: beste echte Fahrt ab compare.minKm. Welche Leistung bräuchte das Modell für sie, und wie lange
  // dauert damit die Rennstrecke? Ändert die Prognose nicht.
  function longRideCheck(inp, mass, c) {
    const cmp = c.compare;
    if (!cmp || !(cmp.minKm > 0)) return null;
    const from = isoMinusDays(inp.asOf, cmp.days || 365);
    return (inp.rides || []).filter((a) => a.km >= cmp.minKm && isoDay(a.date) >= from && isoDay(a.date) <= inp.asOf).map((a) => {
      const powerW = ftpFor(a.sec, 1, mass, { ...c, distanceKm: a.km, elevationM: a.elev || 0, overheadFactor: 1 });   // Fahrzeit ohne Pausen
      return { date: isoDay(a.date), km: a.km, sec: a.sec, elev: a.elev || 0, kmh: a.km / (a.sec / 3600), powerW, raceSec: bikeTime(powerW, 1, c.cda, mass, c).sec };
    }).sort((a, b) => a.raceSec - b.raceSec)[0] || null;
  }

  function predictBike(inp, c) {
    const mass = inp.weightKg + c.bikeMassKg, check = longRideCheck(inp, mass, c);
    const real = bikeTime(inp.ftp, c.intensity, c.cda, mass, c);
    const opt = bikeTime(inp.ftp, c.intensityRange[0], c.cdaRange[0], mass, c);
    const cons = bikeTime(inp.ftp, c.intensityRange[1], c.cdaRange[1], mass, c);
    const seg = (n) => real.segs.find((s) => s.name === n);
    return {
      realistic: real.sec, optimistic: opt.sec, conservative: cons.sec,
      kmh: real.kmh, powerW: real.power, segments: real.segs, check,
      // niedrig: FTP nur aus dem Fallback oder älter als testMaxWeeks Wochen
      confidence: inp.ftpSource === "Fallback" || (inp.ftpDate && daysBetween(inp.ftpDate, inp.asOf) > inp.maxAgeDays) ? "niedrig" : "mittel",
      note: c.note,
      inputs: [
        `FTP ${inp.ftp} W (${inp.ftpSource === "Test" ? `${inp.ftpNote || "Test"} vom ${deDate(inp.ftpDate)}` : inp.ftpSource}) × ${nf(c.intensity, 2)} = ${nf(real.power)} W (Spanne IF ${nf(c.intensityRange[1], 2)}–${nf(c.intensityRange[0], 2)})`,
        `CdA ${nf(c.cda, 2)} (Spanne ${nf(c.cdaRange[0], 2)}–${nf(c.cdaRange[1], 2)}), Crr ${nf(c.crr, 4)}, ρ ${nf(c.rho, 2)}, η ${nf(c.eta, 2)}`,
        `Systemmasse ${nf(inp.weightKg, 1)} kg (${inp.weightSource}) + ${c.bikeMassKg} kg = ${nf(mass, 1)} kg`,
        `${nf(c.elevationM)} Hm: ${nf(seg("bergauf").km, 0)} km bergauf (${nf(c.climbGrade * 100, 1)} %, ${nf(seg("bergauf").power)} W → ${nf(seg("bergauf").kmh, 1)} km/h)`,
        `${nf(seg("bergab").km, 0)} km bergab (${nf(seg("bergab").power)} W → ${nf(seg("bergab").kmh, 1)} km/h, max. ${c.maxDescentKmh} km/h), ${nf(seg("flach").km, 0)} km flach (${nf(seg("flach").power)} W → ${nf(seg("flach").kmh, 1)} km/h)`,
        `+${nf((c.overheadFactor - 1) * 100)} % Zeit für Kurven & Verpflegung`,
        ...(check ? [`Gegenprobe mit deiner besten Fahrt ab ${c.compare.minKm} km (${nf(check.km, 1)} km am ${ddmm(check.date)}, ${nf(check.kmh, 1)} km/h): Gleich stark gefahren dauert die Rennstrecke ${hm(check.raceSec)} h. Die Prognose rechnet mit ${nf(real.power)} statt rund ${nf(check.powerW)} W.`] : []),
      ],
    };
  }

  /* ---------- Laufen ---------- */
  const riegel = (t1, d1, d2, exp) => t1 * Math.pow(d2 / d1, exp);

  function predictRun(inp, c) {
    const since = isoMinusDays(inp.asOf, c.longRunWeeks * 7);
    const recent = inp.runs.filter((r) => r.date.slice(0, 10) >= since);
    const longest = recent.reduce((m, r) => (r.km > (m ? m.km : 0) ? r : m), null);
    const longestKm = longest ? longest.km : 0;
    const penalties = (c.longRunPenalties || []).slice().sort((a, b) => a[0] - b[0]);
    const hit = penalties.find(([km]) => longestKm < km);
    const penalty = hit ? hit[1] : 0;

    const ref = inp.runBests[c.reference] || inp.runBests["10k"] || inp.runBests["5k"];
    const refKey = inp.runBests[c.reference] ? c.reference : inp.runBests["10k"] ? "10k" : "5k";
    const optKey = inp.runBests[c.optimisticReference] ? c.optimisticReference : refKey;
    const optRef = inp.runBests[optKey];
    const base = riegel(ref.sec, RUN_KM[refKey], c.distanceKm, c.riegelExponent);
    const baseOpt = riegel(optRef.sec, RUN_KM[optKey], c.distanceKm, c.riegelExponent);
    const [fOpt, fCons] = c.ironmanFactorRange;
    const k = 1 + penalty;
    const realistic = base * c.ironmanFactor * k;
    const refAge = ref.date ? daysBetween(ref.date, inp.asOf) : 999;
    let confidence = "mittel";
    if (refAge > 180 || longestKm < 15 || ref.source === "Fallback") confidence = "niedrig";
    else if (refAge <= 90 && longestKm >= 30) confidence = "hoch";

    return {
      realistic, optimistic: baseOpt * fOpt * k, conservative: base * fCons * k,
      paceKm: realistic / c.distanceKm,
      confidence, longestKm, penalty,
      inputs: [
        `Riegel: ${RUN_NAME[refKey]}-Bestzeit ${mmss(ref.sec)}${ref.date ? ` (${deDate(ref.date)})` : ""} × (42,195 / ${RUN_KM[refKey]})^${nf(c.riegelExponent, 2)} = ${hms(base)} Marathon`,
        `Optimistisch aus ${RUN_NAME[optKey]}-Bestzeit ${mmss(optRef.sec)} → ${hms(baseOpt)}`,
        `Ironman-Faktor × ${nf(c.ironmanFactor, 2)} (Spanne ${nf(fOpt, 2)}–${nf(fCons, 2)}) für den Marathon nach dem Rad`,
        longest
          ? `Längster Lauf der letzten ${c.longRunWeeks} Wochen: ${nf(longestKm, 1)} km (${deDate(longest.date)}) → ${penalty ? `+${nf(penalty * 100)} %` : "kein Aufschlag"}`
          : `Kein Lauf in den letzten ${c.longRunWeeks} Wochen → +${nf(penalty * 100)} %`,
        c.ignoreNote,
      ].filter(Boolean),
    };
  }

  /* ---------- Was das Ziel braucht, was Zeit bringt ---------- */
  function racePower(ftp, c) {
    const r = ((c && c.intensityRange) || []).map(Number).sort((a, b) => a - b);
    return Number(ftp) > 0 && r.length === 2 && r.every((x) => x > 0) ? r.map((x) => Math.round(Number(ftp) * x)) : null;
  }

  function goalNeeds(data, config, goals) {
    const cfg = config || {}, inp = extractInputs(data || {}, cfg), g = goals || {};
    const sc = cfg.swim, bc = cfg.bike, rc = cfg.run;
    const out = {};
    // Schwimmen: raceTime nach der CSS aufgelöst
    const swimGoal = toSec(g.swim), css = currentCss({ tests: sc.cssTests, date: inp.asOf });
    const needCss = swimGoal / (sc.distanceKm * 10 * sc.openWaterFactor) - sc.wetsuitBonus - sc.cssOffset;
    out.swim = { goal: swimGoal, need: needCss, now: css ? css.sec : null, ok: css ? css.sec <= needCss : null };
    // Rad: FTP, bei der bikeTime die Zielzeit ergibt; dazu die beste echte lange Fahrt zum Vergleich
    const bikeGoal = toSec(g.bike), mass = inp.weightKg + bc.bikeMassKg, needFtp = ftpFor(bikeGoal, bc.intensity, mass, bc);
    out.bike = { goal: bikeGoal, need: needFtp, now: inp.ftp, ok: inp.ftp >= needFtp, kmh: bc.distanceKm / (bikeGoal / 3600), ride: longRideCheck(inp, mass, bc) };
    // Laufen: Riegel rückwärts, mit demselben Aufschlag für kurze lange Läufe wie in der Prognose
    const runGoal = toSec(g.run), run = predictRun(inp, rc);
    const key = inp.runBests[rc.reference] ? rc.reference : inp.runBests["10k"] ? "10k" : "5k", km = RUN_KM[key];
    const needRef = runGoal / (rc.ironmanFactor * (1 + run.penalty)) / Math.pow(rc.distanceKm / km, rc.riegelExponent);
    out.run = { goal: runGoal, need: needRef, now: inp.runBests[key].sec, ok: inp.runBests[key].sec <= needRef, km, date: inp.runBests[key].date || null };
    return out;
  }

  const LEVER = { cssSec: 5, ftpW: 10, runSec: 60 };      // ein Schritt je Hebel
  function levers(data, config) {
    const cfg = config || {}, inp = extractInputs(data || {}, cfg);
    const run = predictRun(inp, cfg.run), bike = predictBike(inp, cfg.bike).realistic;
    const key = inp.runBests[cfg.run.reference] ? cfg.run.reference : inp.runBests["10k"] ? "10k" : "5k";
    const faster = { ...inp, runBests: { ...inp.runBests, [key]: { ...inp.runBests[key], sec: inp.runBests[key].sec - LEVER.runSec } } };
    return [
      { key: "swim", text: `${LEVER.cssSec} s /100 m schneller schwimmen`, sec: LEVER.cssSec * cfg.swim.distanceKm * 10 * cfg.swim.openWaterFactor },
      { key: "ftp", text: `${LEVER.ftpW} W mehr FTP`, sec: bike - predictBike({ ...inp, ftp: inp.ftp + LEVER.ftpW }, cfg.bike).realistic },
      { key: "run", text: `${RUN_LABELS[key]} 1 min schneller laufen`, sec: run.realistic - predictRun(faster, cfg.run).realistic },
    ].sort((a, b) => b.sec - a.sec);
  }

  /* ---------- Gesamt ---------- */
  function predictRace(data, config) {
    const cfg = config || {};
    const inp = extractInputs(data || {}, cfg);
    const swim = predictSwim(inp, cfg.swim);
    const bike = predictBike(inp, cfg.bike);
    const run = predictRun(inp, cfg.run);
    const t = cfg.transitions || { t1Min: 6, t2Min: 4 };
    const fixed = (min) => ({ realistic: min * 60, optimistic: min * 60, conservative: min * 60, confidence: "hoch", inputs: [`${min} min aus der Konfiguration`] });
    const t1 = fixed(t.t1Min), t2 = fixed(t.t2Min);
    const legs = [swim, t1, bike, t2, run];
    const total = {};
    for (const k of ["realistic", "optimistic", "conservative"]) total[k] = legs.reduce((a, l) => a + l[k], 0);
    const sub = toSec(cfg.subTarget || "12:00:00");
    return {
      asOf: inp.asOf,
      inputs: { ftp: inp.ftp, ftpSource: inp.ftpSource, ftpDate: inp.ftpDate, weightKg: inp.weightKg, weightSource: inp.weightSource, runBests: inp.runBests },
      swim, t1, bike, t2, run, total,
      subTarget: sub, subGap: total.realistic - sub, sub: subState({ ...total, target: sub }),
      warnings: inp.warnings,
    };
  }

  // Verlauf (data/prediction-history.json) mit der Prognose von jetzt als letztem Punkt: Gespeichert wird er nur mit den
  // Daten-Updates, „Aktuell“ soll aber immer dieselbe Zahl zeigen wie die Prognose darüber.
  function withToday(hist, p, date) {
    const list = (Array.isArray(hist) ? hist : []).filter((e) => e && e.total), r = (x) => Math.round(x.realistic);
    return p ? list.filter((e) => e.date < date).concat({ date, total: r(p.total), swim: r(p.swim), bike: r(p.bike), run: r(p.run) }) : list;
  }

  return { predictRace, withToday, solveSpeed, riegel, bikeTime, quantile, currentFtp, currentCss, testState, testNote, subState, racePower, goalNeeds, levers };
});
