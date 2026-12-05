/*
 * Uhr der Seite: „jetzt“ an einer Stelle – normal die echte Uhr, mit ?heute=JJJJ-MM-TT ein Test-Datum.
 * --------------------------------------------------------------------------------------------------
 *   create(search) → { test, valid, ymd, banner, now() }
 *     search = location.search, z. B. "?heute=2027-02-22". Der Hash (#heute, #plan …) bleibt für die Tabs.
 *     Gültiges Datum: test = true, now() = dieses Datum um 09:00 Ortszeit (jedes Mal ein neues Date),
 *       banner = "Testansicht: Mo., 22.02.2027".
 *     Ungültig (z. B. 2027-02-30, 22.02.2027, leer): test = false, valid = false, banner = "Test-Datum ungültig",
 *       now() = echte Uhr. Ohne Parameter: test = false, valid = true, banner = null, now() = echte Uhr.
 *     Nichts wird gespeichert: ohne Parameter ist alles wie immer.
 *   exitUrl({ pathname, search, hash }) → dieselbe Seite und derselbe Tab ohne heute= (Link „Beenden“)
 *   ymd(date) → "JJJJ-MM-TT" in Ortszeit
 * Läuft im Browser (window.Clock, dazu window.Clock.current für location.search) und in Node (require("./js/clock.js")).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else {
    root.Clock = api;
    api.current = api.create(root.location ? root.location.search : "");
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PARAM = "heute", HOUR = 9;
  const WD = ["So.", "Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa."];
  const pad = (x) => String(x).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  // "JJJJ-MM-TT" → Date um 09:00 Ortszeit, sonst null (auch für 30.02. oder Monat 13)
  function parseDay(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    if (!m) return null;
    const d = new Date(+m[1], m[2] - 1, +m[3], HOUR, 0, 0, 0);
    return ymd(d) === s ? d : null;
  }

  function create(search) {
    const p = new URLSearchParams(search || "");
    const real = () => new Date();
    if (!p.has(PARAM)) return { test: false, valid: true, ymd: null, banner: null, now: real };
    const d = parseDay(p.get(PARAM));
    if (!d) return { test: false, valid: false, ymd: null, banner: "Test-Datum ungültig", now: real };
    const t = d.getTime();
    return { test: true, valid: true, ymd: ymd(d), banner: `Testansicht: ${WD[d.getDay()]}, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`, now: () => new Date(t) };
  }

  function exitUrl(loc) {
    const p = new URLSearchParams(loc.search || "");
    p.delete(PARAM);
    const q = p.toString();
    return `${loc.pathname}${q ? `?${q}` : ""}${loc.hash || ""}`;
  }

  return { create, exitUrl, ymd };
});
