/*
 * Rennplan für den Renntag – reine Funktionen (kein DOM, kein Date.now()).
 * ------------------------------------------------------------------------
 *   build({ legs, race, cfg, fuel }) → { total, start, changes: { t1, t2 }, parts: [swim, bike, run] } oder null
 *     legs = Zeiten je Abschnitt (swim, t1, bike, t2, run) in Sekunden oder „h:mm:ss“ (Zielzeiten oder Prognose).
 *     part = { key, km, sec, from, to, pace, points: [{ km, at, clock, last }], fuel }
 *       from/to/at = Sekunden seit dem Start; pace = s/100 m, km/h oder s/km; gleichmäßiges Tempo innerhalb eines
 *       Abschnitts. clock = Uhrzeit, nur mit cfg.start („06:30“). fuel = Kohlenhydrate (g) und Trinken (l) aus js/data.js.
 *   clock(start, sec) → Uhrzeit „07:55“ oder null
 *   firstView({ needWatt, maxWatt }) → "forecast", wenn die Zielzeit auf dem Rad zu viel Watt braucht, sonst "goal"
 *   countdown(race, today) → { state: "before"|"today"|"after", days, weeks } nach Kalendertagen
 *   afterText(name, days) → „Ironman Frankfurt war vor 8 Tagen“
 *   packState(groups, ticks, date) / packToggle(ticks, date, item) → Packliste mit Häkchen je Renndatum
 *   planHtml(plan, ui), packHtml(state, ui) → HTML; ui = { hm, mmss, icon(kategorie), rules, pace, check }
 * Läuft im Browser (window.RacePlan) und in Node (require("./js/raceplan.js")).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RacePlan = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // „194–209 W“ und „15–20 min“ nie mitten im Wert umbrechen
  const keep = (html) => html.replace(/(\d)–(\d)/g, "$1\u2060–\u2060$2").replace(/(\d) (W|g|l|min|bpm|km)\b/g, "$1&nbsp;$2");
  const dayNo = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; };
  const sec = (t) => (typeof t === "number" ? t : /^\d+(:\d{1,2}){1,2}$/.test(String(t || "").trim()) ? String(t).trim().split(":").reduce((a, x) => a * 60 + Number(x), 0) : NaN);
  const de = (x, d = 1) => (Math.round(x * 10 ** d) / 10 ** d).toString().replace(".", ",");
  const r10 = (x) => Math.round(x / 10) * 10, r1 = (x) => Math.round(x * 10) / 10;

  function clock(start, s) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(start || ""));
    if (!m || +m[1] > 23 || +m[2] > 59 || !(s >= 0)) return null;
    const t = Math.round((+m[1] * 3600 + +m[2] * 60 + s) / 60) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  }

  // Kohlenhydrate und Trinken für einen Abschnitt (gleiche Richtwerte wie js/fuel.js, einzeln für Rad und Lauf)
  function legFuel(s, f) {
    const min = s / 60, h = s / 3600;
    const step = f && min >= f.fromMin ? (f.carbs || []).filter(([from]) => min >= from).sort((a, b) => b[0] - a[0])[0] : null;
    if (!step) return null;
    return { perH: [step[1], step[2]], total: [r10(step[1] * h), r10(step[2] * h)], drink: f.drinkMl ? f.drinkMl.map((x) => r1((x * h) / 1000)) : null };
  }

  function build({ legs, race, cfg, fuel } = {}) {
    const L = {};
    for (const k of ["swim", "t1", "bike", "t2", "run"]) { L[k] = sec(legs && legs[k]); if (!(L[k] >= 0)) return null; }
    const c = cfg || {}, start = clock(c.start, 0) ? c.start : null;
    const KM = { swim: race.swimKm, bike: race.bikeKm, run: race.runKm };
    const PACE = { swim: (s, km) => s / (km * 10), bike: (s, km) => km / (s / 3600), run: (s, km) => s / km };
    let t = 0;
    const part = (key, f) => {
      const km = KM[key], s = L[key], from = t, to = t + s;
      const marks = [...new Set(((c.marks || {})[key] || []).filter((x) => x > 0 && x < km))].sort((a, b) => a - b).concat(km);
      t = to;
      return { key, km, sec: s, from, to, pace: PACE[key](s, km), fuel: f ? legFuel(s, fuel) : null,
        points: marks.map((x, i) => { const at = from + (s * x) / km; return { km: x, at, clock: start ? clock(start, at) : null, last: i === marks.length - 1 }; }) };
    };
    const swim = part("swim", false); t += L.t1;
    const bike = part("bike", true); t += L.t2;
    const run = part("run", true);
    return { total: t, start, changes: { t1: L.t1, t2: L.t2 }, parts: [swim, bike, run] };
  }

  const firstView = ({ needWatt = null, maxWatt = null } = {}) => (needWatt > 0 && maxWatt > 0 && needWatt > maxWatt ? "forecast" : "goal");

  function countdown(race, today) {
    const n = dayNo(race) - dayNo(today);
    if (isNaN(n)) return null;
    const days = Math.abs(n);
    return { state: n > 0 ? "before" : n < 0 ? "after" : "today", days, weeks: Math.floor(days / 7) };
  }
  const afterText = (name, days) => `${name} war ${days === 1 ? "gestern" : `vor ${days} Tagen`}`;

  /* ---------- Packliste ---------- */
  const listOf = (ticks, date) => { const v = ticks && typeof ticks === "object" ? ticks[date] : null; return Array.isArray(v) ? v : []; };
  function packState(groups, ticks, date) {
    const on = new Set(listOf(ticks, date));
    const out = (groups || []).map(([name, items]) => ({ name, items: items.map((text) => ({ text, on: on.has(text) })) }));
    const all = out.flatMap((g) => g.items);
    return { groups: out, done: all.filter((x) => x.on).length, total: all.length };
  }
  function packToggle(ticks, date, item) {
    const base = ticks && typeof ticks === "object" && !Array.isArray(ticks) ? ticks : {}, now = listOf(base, date);
    return { ...base, [date]: now.includes(item) ? now.filter((x) => x !== item) : [...now, item] };
  }

  /* ---------- HTML ---------- */
  const NAMES = { swim: "Schwimmen", bike: "Rad", run: "Laufen" };
  function planHtml(p, ui) {
    if (!p) return "";
    const paceText = { swim: (x) => `${ui.mmss(x)} /100&nbsp;m`, bike: (x) => `${de(x)}&nbsp;km/h`, run: (x) => `${ui.mmss(x)} /km` };
    const at = (x) => `<b>${ui.hm(x.at)}&nbsp;h</b>${x.clock ? `<small>${x.clock}&nbsp;Uhr</small>` : ""}`;
    const label = (part, x) => (!x.last ? `${de(x.km)}&nbsp;km` : part.key === "run" ? "Ziel" : part.key === "swim" ? "Aus dem Wasser" : `Rad fertig, ${de(x.km)}&nbsp;km`);
    const after = { swim: ["t1", "Wechsel 1"], bike: ["t2", "Wechsel 2"] };
    const card = (part) => {
      const f = part.fuel, ch = after[part.key], extra = (ui.pace || {})[part.key];
      return `<section class="card rp-part"><h2>${ui.icon(part.key)}<span>${NAMES[part.key]}</span><span class="rp-time">${ui.hm(part.sec)}&nbsp;h</span></h2>
        <p class="muted">${de(part.km)}&nbsp;km, ${paceText[part.key](part.pace)}${extra ? `, ${esc(extra)}` : ""}</p>
        <ul class="ios-list rp-list">${part.points.map((x) => `<li class="ios-row"><span class="row-main"><span class="row-title">${label(part, x)}</span></span><span class="row-val">${at(x)}</span></li>`).join("")}</ul>
        ${f ? `<p class="rp-fuel"><b>${f.perH[0]}–${f.perH[1]}&nbsp;g Kohlenhydrate pro Stunde</b>, zusammen ${f.total[0]}–${f.total[1]}&nbsp;g.${f.drink ? ` Trinken: ${de(f.drink[0])}–${de(f.drink[1])}&nbsp;l.` : ""}</p>` : ""}
        <p>${esc(ui.rules[part.key])}</p>
        ${ch ? `<p class="rp-change"><b>${ch[1]}, ${Math.round(p.changes[ch[0]] / 60)}&nbsp;min.</b> ${esc(ui.rules[ch[0]])}</p>` : ""}</section>`;
    };
    return `<div class="rp-grid">${keep(p.parts.map(card).join(""))}</div>`;
  }

  function packHtml(s, ui) {
    return `<div class="rp-grid">${s.groups.map((g) => `<section class="wp-day"><h3 class="mini-title">${esc(g.name)}<span class="wp-min">${g.items.filter((x) => x.on).length} von ${g.items.length}</span></h3>
      <div class="card list-card"><ul class="ios-list">${g.items.map((x) => `<li><button type="button" class="ios-row pack-row" role="checkbox" aria-checked="${x.on}" data-pack="${esc(x.text)}"><span class="pack-dot" aria-hidden="true">${ui.check}</span><span class="row-main"><span class="row-title">${esc(x.text)}</span></span></button></li>`).join("")}</ul></div></section>`).join("")}</div>`;
  }

  return { build, clock, firstView, countdown, afterText, packState, packToggle, planHtml, packHtml };
});
