/*
 * Satz im Kopf von „Heute“ – feste Regeln, reine Funktion (kein DOM, kein Date.now()).
 * ------------------------------------------------------------
 *   headline({ rd, days, event, line, test }) → { strong, rest, sub }, z. B. „Gut erholt.“ + „Bereitschaft 96.“ + Zeile darunter
 *     rd    = Bereitschaft { R, level 0–3, fresh, when, day } oder null (readiness() in js/app.js)
 *     days  = Garmin-Tage { date, hrv, sleepH }, event = Name eines Wettkampfs heute, line = Countdown-Zeile als Ersatz
 *   „erholt“ steht nur bei Werten von heute. Sind sie von gestern oder fehlen sie, sagt der Satz genau das.
 *   Der HRV-Schnitt zählt die 7 Kalendertage vor dem Tag (mindestens MIN_NIGHTS Nächte), ohne den Tag selbst.
 * Läuft im Browser (window.Headline) und in Node (require("./js/headline.js")).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Headline = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const STATE = ["Gut erholt.", "Ordentlich erholt.", "Noch nicht ganz erholt.", "Heute eher Pause."];
  const MIN_NIGHTS = 3;
  const dayNo = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const hours = (h) => { const min = Math.round(h * 60), H = Math.floor(min / 60), M = min % 60; return [H ? `${H} h` : "", M || !H ? `${M} min` : ""].filter(Boolean).join(" "); };

  function hrvText(days, day) {
    const n = dayNo(day.date), hrv = Math.round(day.hrv);
    const before = days.filter((d) => d.hrv != null && dayNo(d.date) < n && dayNo(d.date) >= n - 7).map((d) => d.hrv);
    if (before.length < MIN_NIGHTS) return `HRV ${hrv} ms`;
    const avg = Math.round(before.reduce((a, b) => a + b, 0) / before.length);
    return `HRV ${hrv} ms, ${hrv === avg ? "genau dein Schnitt" : `${hrv > avg ? "über" : "unter"} deinem Schnitt von ${avg}`}`;
  }

  function headline({ rd = null, days = [], event = null, line = "", test = false } = {}) {
    if (test) return { strong: "Heute", rest: "", sub: line };
    const own = event ? `Heute: ${event}.` : null;
    if (!rd) return { strong: own || "Keine Garmin-Werte.", rest: "", sub: line };
    if (!rd.fresh) {
      const when = /^vom /.test(rd.when || "") ? `am ${rd.when.slice(4)}:` : rd.when || "zuletzt";
      return { strong: own || "Noch kein Wert von heute.", rest: `Bereitschaft ${when} ${rd.R}.`, sub: "Der Plan passt sich an, sobald neue Garmin-Werte da sind." };
    }
    const day = days.find((d) => d.date === rd.day) || {};
    const has = [day.hrv != null ? hrvText(days, day) : "", day.sleepH != null ? `${hours(day.sleepH)} Schlaf` : ""].filter(Boolean);
    const missing = [day.hrv == null ? "HRV" : "", day.sleepH == null ? "Schlaf" : ""].filter(Boolean);
    return {
      strong: own || STATE[rd.level] || STATE[1], rest: `Bereitschaft ${rd.R}.`,
      sub: has.length ? has.concat(missing.length ? `${missing[0]} von heute fehlt noch` : []).join(" · ") : "HRV und Schlaf von heute fehlen noch.",
    };
  }

  return { headline };
});
