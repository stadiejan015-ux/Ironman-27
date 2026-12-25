/*
 * Wochenplan Mo–So und „Alle Wochen bis zum Rennen“ als HTML – reine Funktionen (kein DOM, kein Date.now()).
 * ----------------------------------------------------------------------------------------------------------
 *   daySummary(day) → { title, min, n } eines Tages aus Plan.dayPlan („Lauf locker + Leg Day“), null ohne Plan
 *   sessionLine(s, ui) → Unterzeile einer Einheit: erledigt (auch „am Mi“), ersetzt, nicht gemacht, sonst intensiv/locker
 *   weekHtml(w, ui, { today, prev, next, actual }) → Wochenplan aus Plan.weekPlan: Kopf mit ← → (data-wp-go = Montag),
 *     Phase, Soll je Sportart, je Tag eine Karte. actual = gemachte Stunden (laufende und vergangene Wochen).
 *   weeksHtml(weeks, ui, { today, href, actual }) → Übersicht aus Plan.seasonWeeks, nach Phasen gruppiert;
 *     href(montag) = Link zur Woche, actual(montag) = gemachte Stunden einer Woche
 *   ui = Bausteine der Seite: { icon(kategorie), chev, check, tile({ cat, label, value }), detail(einheit) }
 * Läuft im Browser (window.PlanView) und in Node (require("./js/planview.js")).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PlanView = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const utc = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; };
  const LONG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  const wdLong = (iso) => LONG[new Date(utc(iso)).getUTCDay()] || "";
  const wd = (iso) => wdLong(iso).slice(0, 2);
  const dm = (iso) => `${String(iso).slice(8, 10)}.${String(iso).slice(5, 7)}.`;
  const range = (w) => `${dm(w.monday)} – ${dm(w.sunday)}`;
  const dur = (m) => (m >= 90 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}&nbsp;h` : `${m}&nbsp;min`);
  const h1 = (x) => String(Math.round((Number(x) || 0) * 10) / 10).replace(".", ",");
  const short = (e) => e.short || String(e.name).split(",")[0].trim();
  const catOf = (s) => (s.sport === "event" ? "activity" : ["swim", "bike", "run", "strength"].includes(s.sport) ? s.sport : "other");
  const kindWord = (s) => (s.sport === "event" ? "Termin" : s.type === "hard" ? "intensiv" : s.type === "rest" ? "kein Training" : s.type === "strength" ? "im Gym" : "locker");
  const titleOf = (s) => `${esc(s.title)}${s.min != null ? ` · ${dur(s.min)}` : ""}`;

  function daySummary(day) {
    const list = (day && day.sessions) || [];
    if (!list.length) return null;
    const min = list.reduce((a, s) => a + (s.min || 0), 0);
    return { title: list.map((s) => (s.sport === "event" ? short({ name: s.title }) : s.title)).join(" + "), min: min || null, n: list.length };
  }

  function sessionLine(s, ui) {
    if (s.status === "done") return `<span class="due-ok">${ui.check} ${s.by.on ? `am ${wd(s.by.on)} erledigt` : "erledigt"}</span> · ${esc(s.by.label)} ${dur(s.by.min)}`;
    if (s.status === "replaced") return `ersetzt durch ${esc(s.by.label)}`;
    if (s.status === "missed") return "nicht gemacht";
    return [kindWord(s), s.when ? esc(s.when) : "", s.changed ? "angepasst" : ""].filter(Boolean).join(", ");
  }

  // „Diese Woche“, „Nächste Woche“, „in 5 Wochen“, „vor 2 Wochen“
  function relWeek(monday, today) {
    const t = utc(today), mon = t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5, k = Math.round((utc(monday) - mon) / (7 * 864e5));
    return isNaN(k) ? "" : k === 0 ? "Diese Woche" : k === 1 ? "Nächste Woche" : k === -1 ? "Letzte Woche" : k > 1 ? `in ${k} Wochen` : `vor ${-k} Wochen`;
  }

  const SPORTS = [["swim", "Schwimmen"], ["bike", "Rad"], ["run", "Laufen"], ["strength", "Kraft"], ["event", "Wettkampf"]];

  function dayHtml(d, i, ui) {
    const min = d.sessions.reduce((a, s) => a + (s.min || 0), 0);
    const rows = d.sessions.map((s, k) => {
      const id = `wp-${i}-${k}`;
      return `<li><button type="button" class="ios-row due-row" data-wp="${id}" aria-expanded="false" aria-controls="${id}">
          ${ui.icon(catOf(s))}<span class="row-main"><span class="row-title">${titleOf(s)}</span><span class="row-sub">${sessionLine(s, ui)}</span></span>${ui.chev}</button>
        <div class="due-detail" id="${id}" hidden>${ui.detail(s, d)}</div></li>`;
    }).join("");
    return `<section class="wp-day${d.when === "past" ? " past" : ""}">
      <h3 class="mini-title">${wdLong(d.date)} ${dm(d.date)}${d.when === "today" ? ' <span class="badge accent">heute</span>' : ""}${min ? `<span class="wp-min">${dur(min)}</span>` : ""}</h3>
      <div class="card list-card">${rows ? `<ul class="ios-list ic">${rows}</ul>` : `<p class="muted wp-free">${esc(d.phase ? `${d.phase.name}, kein Plan` : "kein Plan")}</p>`}${d.note && d.kind === "plan" ? `<p class="wp-note">${esc(d.note)}</p>` : ""}</div></section>`;
  }

  function weekHtml(w, ui, { today = null, prev = null, next = null, actual = null } = {}) {
    if (!w) return "";
    const arrow = (to, sign, label) => `<button type="button" class="chip" data-wp-go="${to || ""}" aria-label="${label}"${to ? "" : " disabled"}>${sign}</button>`;
    const t = w.targets, rel = relWeek(w.monday, today);
    const badges = [w.deload ? `<span class="badge neutral">Erholungswoche</span>` : "", w.event ? `<span class="badge accent">${esc(short(w.event))}</span>` : ""].filter(Boolean).join(" ");
    const tiles = t ? SPORTS.filter(([k]) => t[k] > 0).map(([k, l]) => ui.tile({ cat: k === "event" ? "activity" : k, label: l, value: `${h1(t[k])}<small>h</small>` })).join("") : "";
    return `<div class="week-head wp-head"><div class="week-nav">${arrow(prev, "←", "Woche davor")}<span class="week-range">${range(w)}</span>${arrow(next, "→", "Woche danach")}</div></div>
      <div class="card wp-top"><h2>${esc(w.phases.map((p) => p.name).join(" → "))}</h2>
        <p class="muted">${[rel, t ? `Soll <b>${h1(t.total)}&nbsp;h</b>` : "", t && actual != null ? `${utc(w.sunday) < utc(today) ? "gemacht" : "bisher"} <b>${h1(actual)}&nbsp;h</b>` : ""].filter(Boolean).join(" · ")}</p>
        ${badges ? `<p class="wp-badges">${badges}</p>` : ""}
        ${tiles ? `<div class="mtiles four">${tiles}</div>` : ""}</div>
      <div class="wp-grid">${w.days.map((d, i) => dayHtml(d, i, ui)).join("")}</div>`;
  }

  function weeksHtml(weeks, ui, { today = null, href = (m) => `#${m}`, actual = null } = {}) {
    const groups = [];
    for (const w of weeks || []) {
      const name = w.phases.length ? w.phases[0].name : "";
      // Woche mit Phasenwechsel: zur Phase, in der ihr Montag liegt; die erste Woche der Saison zur zweiten (davor kein Plan)
      const g = !groups.length && w.phases.length > 1 ? w.phases[1].name : name;
      if (!groups.length || groups[groups.length - 1].name !== g) groups.push({ name: g, hours: (w.phases.find((p) => p.name === g) || {}).hours, list: [] });
      groups[groups.length - 1].list.push(w);
    }
    const row = (w) => {
      const cur = relWeek(w.monday, today) === "Diese Woche", past = utc(w.sunday) < utc(today), ist = actual ? actual(w.monday) : null;
      const long = [w.longRun ? `langer Lauf ${dur(w.longRun)}` : "", w.longRide ? `lange Fahrt ${dur(w.longRide)}` : ""].filter(Boolean).join(", ");
      const badges = [cur ? `<span class="badge accent">diese Woche</span>` : "", w.deload ? `<span class="badge neutral">Erholungswoche</span>` : "", w.event ? `<span class="badge neutral">${esc(short(w.event))}</span>` : ""].filter(Boolean).join(" ");
      return `<li><a class="ios-row" href="${esc(href(w.monday))}"><span class="row-main"><span class="row-title">${range(w)}${badges ? ` <span class="wp-badges">${badges}</span>` : ""}</span>
        <span class="row-sub">${past && ist != null ? `gemacht ${h1(ist)}&nbsp;h` : long || "keine langen Einheiten"}</span></span>
        <span class="row-val"><b>${w.targets ? h1(w.targets.total) : "–"}<small>${w.targets ? "h" : ""}</small></b></span>${ui.chev}</a></li>`;
    };
    return groups.map((g) => `<section class="wp-phase"><h2 class="mini-title">${esc(g.name)}${g.hours ? `<span class="wp-min">${esc(g.hours)}</span>` : ""}</h2>
      <div class="card list-card"><ul class="ios-list">${g.list.map(row).join("")}</ul></div></section>`).join("");
  }

  return { daySummary, kindWord, sessionLine, weekHtml, weeksHtml, relWeek };
});
