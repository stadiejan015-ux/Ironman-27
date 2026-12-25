/*
 * Verpflegung bei langen Einheiten und vor langen Rennen – reine Funktionen (kein DOM, kein Date.now()).
 * ------------------------------------------------------------------------------------------------------
 *   fuelFor(session, cfg) → { perH: [von, bis], total: [von, bis], drink: [von, bis], short, text } oder null
 *     Kohlenhydrate in g pro Stunde nach Dauer (cfg.carbs), nur für Rad, Lauf und Termine ab cfg.fromMin Minuten.
 *     total = zusammen für die ganze Einheit, auf 10 g gerundet; bei Terminen null, die Mengen je Abschnitt rechnet
 *     js/raceplan.js (Schwimmen und Wechsel zählen dort nicht mit).
 *   loading({ season, date, kg, cfg }) → { days, g: [von, bis], kcal: [von, bis], event, text } oder null
 *     Carb-Loading in den letzten cfg.loading.days Tagen vor einem Termin, der länger als cfg.loading.fromH Stunden
 *     dauert (g pro kg Körpergewicht und Tag). kcal = nur aus diesen Kohlenhydraten (4 kcal pro g).
 * Die Zahlen sind Richtwerte aus js/data.js (fuel), Quellen stehen dort und in README „Verpflegung“.
 * Läuft im Browser (window.Fuel) und in Node (require("./js/fuel.js")).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Fuel = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SPORTS = ["bike", "run", "event"];
  const r10 = (x) => Math.round(x / 10) * 10;
  const day = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; };

  function fuelFor(s, cfg) {
    if (!s || !cfg || !SPORTS.includes(s.sport) || !(s.min >= cfg.fromMin)) return null;
    const step = (cfg.carbs || []).filter(([from]) => s.min >= from).sort((a, b) => b[0] - a[0])[0];
    if (!step) return null;
    const [, lo, hi] = step, h = s.min / 60, race = s.sport === "event";
    const total = race ? null : [r10(lo * h), r10(hi * h)], drink = cfg.drinkMl || null;
    const short = `${lo}–${hi} g Kohlenhydrate/h`;
    const text = `Verpflegung ${race ? "im Rennen " : ""}(Richtwert): ${lo}–${hi} g Kohlenhydrate pro Stunde, ${race ? "so wie im Training geübt" : `zusammen etwa ${total[0]}–${total[1]} g`}.`
      + (hi > cfg.mixFrom ? ` Über ${cfg.mixFrom} g pro Stunde nur mit einer Mischung aus Glukose und Fruktose${race ? "" : ", im Training langsam steigern"}.` : "")
      + (drink ? ` Trinken: ${drink[0]}–${drink[1]} ml pro Stunde, bei Hitze eher mehr.` : "");
    return { perH: [lo, hi], total, drink, short, text };
  }

  function loading({ season, date, kg, cfg } = {}) {
    const L = cfg && cfg.loading, n = day(date), w = Number(kg);
    if (!L || isNaN(n) || !(w > 0)) return null;
    for (const e of (season && season.events) || []) {
      const k = e && e.date ? day(e.date) - n : NaN;
      if (e && e.type !== "camp" && Number(e.durationH) > L.fromH && k >= 1 && k <= L.days) {
        const g = L.gPerKg.map((x) => r10(x * w)), when = k === 1 ? "Morgen" : `In ${k} Tagen`;
        return { days: k, g, kcal: g.map((x) => Math.round((x * 4) / 100) * 100), event: e, text: `${when}: ${e.name}. Heute ${g[0]}–${g[1]} g Kohlenhydrate (${L.gPerKg[0]}–${L.gPerKg[1]} g pro kg): viel Reis, Nudeln, Brot, Saft, wenig Fett und Ballaststoffe.` };
      }
    }
    return null;
  }

  return { fuelFor, loading };
});
