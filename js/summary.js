/*
 * „Zusammenfassung kopieren“: dein Stand als kurzer Text für eine Frage an Claude (kein DOM, kein Date.now()).
 * ------------------------------------------------------------------------------------------------------------
 *   periodStats(acts, today, days) → { swim: { n, sec, km }, … } der letzten days Tage, heute zählt mit
 *   summary({ today, race, goal, forecast, phase, next, week, events, acts, since, garmin, readiness, values, z2,
 *     lifts, plan, hints }) → Text mit höchstens 30 Zeilen; fehlt eine Angabe, fehlt nur ihre Zeile
 *       acts = [{ date, cat, sec, km }], garmin = Tage aus GARMIN.days, week = { soll, ist } aus js/plan.js in Stunden,
 *       goal/forecast = Sekunden { total, swim, bike, run } (Prognose dazu optimistic, conservative)
 * Der Text verlässt das Gerät erst, wenn du ihn selbst einfügst.
 * Läuft im Browser (window.Summary) und in Node (require("./js/summary.js")).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Summary = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const dayNo = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; };
  const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const wd = (iso) => WD[new Date(dayNo(iso) * 864e5).getUTCDay()];
  const dm = (iso) => `${String(iso).slice(8, 10)}.${String(iso).slice(5, 7)}.`;
  const dmy = (iso) => `${dm(iso)}${String(iso).slice(0, 4)}`;
  const num = (x, d = 1) => String(Math.round(x * 10 ** d) / 10 ** d).replace(".", ",");
  const hm = (s) => { const m = Math.round(s / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
  const mmss = (s) => { const x = Math.round(s); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}`; };
  const has = (x) => x != null && x !== "" && !(typeof x === "number" && isNaN(x));
  const CAT = { swim: "Schwimmen", bike: "Rad", run: "Laufen", strength: "Kraft", winter: "Wintersport", other: "Sonstiges" };

  function periodStats(acts, today, days) {
    const t = dayNo(today), out = {};
    for (const a of acts || []) {
      const n = dayNo(a.date);
      if (!(n <= t && n > t - days)) continue;
      const o = out[a.cat] || (out[a.cat] = { n: 0, sec: 0, km: 0 });
      o.n++; o.sec += a.sec || 0; o.km = Math.round((o.km + (a.km || 0)) * 100) / 100;
    }
    return out;
  }
  const periodLine = (acts, today, days) => {
    const p = periodStats(acts, today, days);
    const list = Object.keys(CAT).filter((k) => p[k]).map((k) => `${CAT[k]} ${p[k].n}×, ${hm(p[k].sec)} h${p[k].km > 0 ? `, ${num(p[k].km)} km` : ""}`);
    return `Letzte ${days} Tage: ${list.join("; ") || "nichts aufgezeichnet"}`;
  };
  const splits = (x) => ["swim", "bike", "run"].filter((k) => has(x[k])).map((k) => `${CAT[k]} ${hm(x[k])}`).join(", ");

  function recovery(o) {
    const list = (o.garmin || []).filter((d) => d && dayNo(d.date) <= dayNo(o.today)).sort((a, b) => (a.date < b.date ? -1 : 1));
    const last = list[list.length - 1];
    if (!last && !o.readiness) return null;
    const base = (key) => { const v = list.slice(0, -1).filter((d) => dayNo(d.date) >= dayNo(last.date) - 28 && has(d[key])).map((d) => d[key]); return v.length ? ` (Schnitt${key === "hrv" ? " 28 Tage" : ""} ${num(v.reduce((a, b) => a + b, 0) / v.length, 0)})` : ""; };
    const d = last || {}, parts = [
      o.readiness && has(o.readiness.value) ? `Bereitschaft ${o.readiness.value}${o.readiness.when ? ` (${o.readiness.when})` : ""}` : "",
      has(d.sleepH) ? `Schlaf ${num(d.sleepH)} h${has(d.sleepScore) ? ` (Wert ${d.sleepScore})` : ""}` : "",
      has(d.hrv) ? `HRV ${d.hrv} ms${base("hrv")}` : "",
      has(d.rhr) ? `Ruhepuls ${d.rhr}${base("rhr")}` : "",
      has(d.loadRatio) ? `Belastungsverhältnis ${num(d.loadRatio, 2)}` : "",
    ].filter(Boolean);
    return parts.length ? `Erholung${last && last.date !== o.today ? ` (Garmin vom ${dm(last.date)})` : ""}: ${parts.join(", ")}` : null;
  }

  function summary(o) {
    const left = dayNo(o.race.date) - dayNo(o.today), v = o.values || {}, w = o.week;
    const g = o.goal, f = o.forecast, p = o.phase, n = o.next;
    const evDate = (e) => (e.date ? `${dm(e.date)}${e.to && e.to !== e.date ? `–${dm(e.to)}` : ""}` : e.when || "Datum offen");
    const wk = w && w.soll ? ["swim", "bike", "run", "strength", "event"].filter((k) => w.soll[k] > 0 || (w.ist && w.ist[k] > 0)).map((k) => `${CAT[k] || "Wettkampf"} ${num((w.ist && w.ist[k]) || 0)}/${num(w.soll[k])}`).join(", ") : "";
    const plan = (o.plan || []).map((d) => `${wd(d.date)} ${dm(d.date)} ${d.title ? `${d.title}${d.min ? ` (${hm(d.min * 60)} h)` : ""}` : "frei"}`).join("; ");
    const lines = [
      `Mein Trainingsstand am ${wd(o.today)}., ${dmy(o.today)}`,
      `${o.race.name} am ${dmy(o.race.date)}${left > 0 ? `, noch ${left} ${left === 1 ? "Tag" : "Tage"}` : left === 0 ? ", heute" : ""}`,
      g ? `Ziel ${hm(g.total)} h (${splits(g)})` : null,
      f ? `Prognose heute ${hm(f.total)} h, Spanne ${hm(f.optimistic)}–${hm(f.conservative)} h (${splits(f)})` : null,
      p ? `Phase: ${p.name}${p.hours ? ` (${p.hours}${/\d/.test(p.hours) ? " pro Woche" : ""})` : ""}${p.until ? ` bis ${dm(p.until)}` : ""}${n ? `, danach ${n.name}${n.hours ? ` (${n.hours})` : ""}` : ""}` : null,
      w && w.soll ? `Diese Woche: ${num((w.ist && w.ist.planned) || 0)} von ${num(w.soll.total)} h${wk ? ` (${wk})` : ""}` : null,
      (o.events || []).length ? `Termine: ${o.events.map((e) => `${String(e.name).split(",")[0].trim()} ${evDate(e)}`).join(", ")}` : null,
      "",
      periodLine(o.acts, o.today, 7), periodLine(o.acts, o.today, 28),
      (o.since || []).length ? `Zuletzt gemacht: ${o.since.map((x) => `${x.label} ${x.text}`).join(", ")}` : null,
      recovery(o),
      `Werte: ${[has(v.ftp) ? `FTP ${v.ftp} W${v.ftpDate ? ` (${dm(v.ftpDate)})` : ""}` : "", has(v.css) ? `CSS ${mmss(v.css)} /100 m${v.cssDate ? ` (${dm(v.cssDate)})` : ""}` : "CSS noch offen", has(v.kg) ? `Gewicht ${num(v.kg)} kg` : ""].filter(Boolean).join(", ")}`,
      (o.z2 || []).length ? `Zone 2: ${o.z2.join("; ")}` : null,
      (o.lifts || []).length ? `Kraft (geschätztes Maximum): ${o.lifts.map((l) => `${l.name} ${num(l.kg)} kg${has(l.goal) ? ` (Ziel ${num(l.goal)})` : ""}`).join(", ")}` : null,
      plan ? `Nächste Tage laut Plan: ${plan}` : null,
      (o.hints || []).length ? `Hinweise der App: ${o.hints.join("; ")}` : null,
      "",
      "Berechnet von meiner Trainingsseite aus Strava und Garmin. Einschätzungen sind keine Messwerte.",
      "",
      "Meine Frage: ",
    ];
    return lines.filter((x) => x != null).join("\n");
  }

  return { periodStats, summary };
});
