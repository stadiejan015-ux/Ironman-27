/*
 * Muskel-Anzeige – welche Muskeln deine Einheiten beansprucht haben (reine Funktionen, kein DOM, kein Date.now()).
 * ------------------------------------------------------------
 *   load({ acts, gym, from, to, cfg }) → { muscles: [{ key, label, points, level, items }], unknown, any }
 *       acts: Strava und Garmin [{ start, sport, sec, name, load, src }], ohne Doppelte über Plan.mergeActs; Kraft wird hier
 *       übergangen und kommt nur aus gym (Gym.gymSessions: start, split, parsed). Zeitraum from bis to einschließlich
 *       (JJJJ-MM-TT); ein Tag nutzt cfg.levels.day, mehr Tage cfg.levels.week. level 0–3 = keine, wenig, mittel, viel.
 *       items = Beiträge { start, title, min, points }, neueste zuerst. unknown = Einheiten ohne bekannte Muskeln.
 *   lastUsed({ acts, gym, today, cfg }) → je Muskel { date, days, title } des letzten Tages ab Stufe 1 (60 Tage) oder null
 *   summary(result)   → „Am stärksten: Oberschenkel vorn und Po.“ (leer, wenn nichts beansprucht ist)
 *   figure(levels, selected) → zwei SVG (vorn, hinten); Farben nur über die Klassen .l0–.l3 in css/style.css
 * Punkte: Ausdauer = Minuten × Anteil (× Härte bei Rad und Lauf, aus Garmins Belastung), Kraft = Sätze × Anteil × setPoints.
 * Alles ist eine Schätzung, Einstellungen: muscles in js/data.js.
 * Läuft im Browser (window.Muscles) und in Node (require("./js/muscles.js")).
 */
(function (root, factory) {
  const api = factory(typeof module === "object" && module.exports ? require("./plan.js") : root.Plan);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Muscles = api;
})(typeof self !== "undefined" ? self : this, function (Plan) {
  "use strict";

  const MUSCLES = {
    chest: "Brust", shoulders: "Schultern", biceps: "Bizeps", triceps: "Trizeps", forearms: "Unterarme", core: "Rumpf",
    back: "Rücken", lower: "Unterer Rücken", glutes: "Po", quads: "Oberschenkel vorn", hams: "Oberschenkel hinten", calves: "Waden",
  };
  const KEYS = Object.keys(MUSCLES);
  const LEVELS = ["nicht beansprucht", "wenig", "mittel", "viel"];
  const LAST_DAYS = 60;
  const NO_TITLE = "Krafteinheit ohne „Legs“, „Upper“ oder „Oberkörper“ im Titel";

  const dayNo = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const conf = (cfg) => ({ routine: {}, exercises: {}, sports: {}, setPoints: 10, loadPerHour: {}, hardness: [1, 1], levels: { day: [5, 25, 60], week: [20, 100, 250] }, ...(cfg || {}) });

  // Sportart → { key in cfg.sports, title }; Kraft und Unbekanntes: null
  const SPORT_TITLE = { swim: "Schwimmen", bike: "Rad", run: "Lauf" };
  function sportOf(sport) {
    const s = String(sport || "").toLowerCase(), g = Plan.sportGroup(sport);
    if (g && g.group !== "strength") return { key: g.group, title: SPORT_TITLE[g.group] || g.label };
    if (/climb|boulder/.test(s)) return { key: "climb", title: "Klettern" };
    if (/hik|walk/.test(s)) return { key: "hike", title: "Wandern" };
    return null;
  }

  // Wie hart war die Einheit gegenüber sonst? Garmins Belastung steigt viel schneller als die Arbeit der Muskeln, darum die Wurzel.
  function hardness(c, key, a) {
    const usual = c.loadPerHour[key], src = a.src === "garmin" ? a : a.twin;
    if (!usual || !src || !(src.load > 0) || !(src.sec > 0)) return 1;
    return Math.min(c.hardness[1], Math.max(c.hardness[0], Math.sqrt(src.load / (src.sec / 3600) / usual)));
  }

  // Sätze je Übung einer Krafteinheit: feste Liste des Splits; Titel mit mindestens 2 Sätzen geht vor, fremde Übungen kommen dazu
  function setsOf(c, sess) {
    const sets = new Map((c.routine[sess.split] || []).map(([ex, n]) => [ex, n])), logged = new Map();
    for (const e of (sess.parsed && sess.parsed.entries) || []) logged.set(e.exercise, (logged.get(e.exercise) || 0) + (Number(e.sets) || 1));
    logged.forEach((n, ex) => { if (n >= 2 || !sets.has(ex)) sets.set(ex, n); });
    return sets;
  }

  // Alle Einheiten mit ihren Punkten je Muskel: [{ start, n, title, min, points: { quads: … } | null, unknown }]
  function sessions(acts, gym, c) {
    const out = [];
    for (const a of Plan.mergeActs((acts || []).filter((x) => x && x.start), { twins: true })) {
      if (a.g && a.g.group === "strength") continue;
      const sp = sportOf(a.sport), w = sp && c.sports[sp.key], min = a.sec / 60;
      if (!(min > 0)) continue;
      const f = w ? min * hardness(c, sp.key, a) : 0;
      out.push({ start: a.start, n: a.n, min: Math.round(min), title: sp ? sp.title : a.name || String(a.sport), points: w ? Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v * f])) : null, unknown: w ? null : /yoga/i.test(a.sport) ? "Yoga" : a.name || String(a.sport) });
    }
    for (const g of gym || []) {
      const p = {};
      setsOf(c, g).forEach((n, ex) => Object.entries(c.exercises[ex] || {}).forEach(([k, v]) => { p[k] = (p[k] || 0) + n * v * c.setPoints; }));
      const known = Object.keys(p).length > 0;
      out.push({ start: g.start, n: dayNo(g.start), min: Math.round((g.sec || 0) / 60), title: g.split === "Legs" ? "Leg Day" : g.split || "Kraft", points: known ? p : null, unknown: known ? null : NO_TITLE });
    }
    return out.sort((x, y) => String(y.start).localeCompare(String(x.start)));   // neueste zuerst
  }

  const levelOf = (points, steps) => steps.filter((s) => points >= s).length;

  function load({ acts, gym, from, to, cfg } = {}) {
    const c = conf(cfg), a = dayNo(from), b = dayNo(to), steps = a === b ? c.levels.day : c.levels.week;
    const list = sessions(acts, gym, c).filter((s) => s.n >= a && s.n <= b);
    const muscles = KEYS.map((key) => {
      const items = list.filter((s) => s.points && s.points[key] > 0).map((s) => ({ start: s.start, title: s.title, min: s.min, points: s.points[key] }));
      const points = items.reduce((x, i) => x + i.points, 0);
      return { key, label: MUSCLES[key], points, level: levelOf(points, steps), items };
    }).sort((x, y) => y.points - x.points || KEYS.indexOf(x.key) - KEYS.indexOf(y.key));
    return { muscles, unknown: [...new Set(list.map((s) => s.unknown).filter(Boolean))].reverse(), any: list.length > 0 };
  }

  function lastUsed({ acts, gym, today, cfg } = {}) {
    const c = conf(cfg), t = dayNo(today), out = Object.fromEntries(KEYS.map((k) => [k, null]));
    const days = new Map();
    for (const s of sessions(acts, gym, c)) if (s.points && s.n <= t && s.n > t - LAST_DAYS) days.set(s.n, (days.get(s.n) || []).concat(s));
    for (const [n, list] of days) for (const k of KEYS) {   // jüngster Tag zuerst
      if (out[k] || list.reduce((x, s) => x + (s.points[k] || 0), 0) < c.levels.day[0]) continue;
      const main = list.slice().sort((x, y) => (y.points[k] || 0) - (x.points[k] || 0))[0];
      out[k] = { date: main.start.slice(0, 10), days: t - n, title: main.title };
    }
    return out;
  }

  const join = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} und ${xs[xs.length - 1]}`);
  function summary(r) {
    const top = r && r.muscles.length ? r.muscles[0].level : 0;
    return top ? `Am stärksten: ${join(r.muscles.filter((m) => m.level === top).slice(0, 3).map((m) => m.label))}.` : "";
  }

  /* ---------- Figur: rechte Körperhälfte von Hand gezeichnet, die linke ist gespiegelt (Mitte x = 0) ---------- */
  const BODY = "M0 8C10 8 17 17 17 31C17 42 13 50 10 54L10 64C14 71 29 74 40 78C52 82 58 92 59 105C61 122 66 138 69 152C74 168 79 190 83 212C87 222 89 234 85 244C81 251 76 248 75 240C74 231 71 224 70 216C66 198 58 181 54 164C50 151 47 137 45 124C43 136 39 149 37 163C35 176 37 188 40 201C45 224 45 252 41 279C39 292 35 303 34 314C34 324 39 337 37 353C35 372 27 389 25 403C24 412 29 419 31 426C31 431 15 431 12 427C10 420 12 410 12 402C10 384 6 366 7 348C7 336 10 326 9 314C7 290 4 260 1 230L0 228Z";
  const FRONT = {
    shoulders: ["M39 80C51 82 57 92 57 106C55 112 50 115 46 116C45 106 40 96 32 90C33 85 35 81 39 80Z"],
    chest: ["M2 89C11 84 23 84 31 91C39 98 43 108 43 116C38 128 23 132 12 128C6 126 2 122 2 118Z"],
    biceps: ["M47 119C52 117 56 114 58 110C61 122 65 136 66 147C64 153 59 153 56 149C52 140 49 130 47 119Z"],
    forearms: ["M57 154C60 158 65 157 68 152C73 166 77 186 80 206C78 212 74 212 72 210C68 192 61 174 57 154Z"],
    core: ["M2 133C7 134 13 134 17 133L17 149L2 149Z", "M2 152L17 152L17 168L2 168Z", "M2 171L17 171L17 188L2 188Z", "M2 191L17 191C16 203 10 214 2 221Z",
      "M20 134C28 134 36 131 41 126C39 140 35 152 34 166C33 178 35 188 36 196C30 199 24 205 20 211C21 190 21 160 20 134Z"],
    quads: ["M38 206C43 226 43 252 40 274C38 288 35 298 32 303C29 296 29 284 31 270C34 248 36 226 38 206Z",
      "M35 208C34 230 31 254 28 275C27 287 25 293 22 297C18 287 15 268 15 250C16 232 24 217 35 208Z",
      "M12 256C14 272 17 286 20 299C18 306 12 307 11 300C9 286 9 270 12 256Z"],
    calves: ["M31 322C36 334 36 350 34 363C32 376 28 387 26 393C25 378 26 350 31 322Z", "M12 322C9 334 8 350 10 363C11 374 13 384 15 390C17 372 16 344 12 322Z"],
  };
  const BACK = {
    shoulders: ["M39 80C51 82 57 92 57 106C55 112 50 112 46 111C42 102 35 94 27 90C31 86 35 82 39 80Z"],
    back: ["M2 60L9 62C13 70 25 76 35 79C29 87 20 93 14 99C8 110 5 124 2 138Z", "M25 92C34 97 41 104 44 114C39 120 29 118 22 112C18 107 16 103 17 100C19 97 22 94 25 92Z",
      "M14 106C20 115 31 121 44 119C43 132 39 146 37 159C33 165 26 170 18 178C10 160 6 145 4 137C8 126 10 115 14 106Z"],
    lower: ["M2 144C6 156 10 168 16 181C13 190 7 196 2 198Z"],
    core: ["M36 166C35 178 36 186 38 194C32 189 26 187 19 188C20 182 28 173 36 166Z"],
    triceps: ["M47 114C52 114 56 112 58 109C61 122 66 138 68 149C64 155 58 153 55 149C51 138 48 126 47 114Z"],
    forearms: ["M57 154C60 158 65 157 68 153C73 166 77 186 80 206C78 212 74 212 72 210C68 192 61 174 57 154Z"],
    glutes: ["M2 201C8 195 18 191 26 192C36 194 42 206 43 221C40 233 28 239 16 237C8 236 3 232 2 226Z"],
    hams: ["M42 229C44 248 42 268 38 286C35 297 32 303 30 307C26 298 24 276 24 242C32 242 38 237 42 229Z", "M21 242C22 268 22 290 18 307C12 305 9 296 8 284C6 264 4 248 4 236C8 240 14 243 21 242Z"],
    calves: ["M22 319C28 314 34 321 36 334C38 348 35 361 31 369C26 367 22 352 22 319Z", "M19 319C13 314 9 322 8 336C6 350 9 363 13 371C18 365 20 350 19 319Z", "M14 375C18 371 26 371 30 373C28 385 25 396 23 403L15 403C14 394 13 384 14 375Z"],
  };
  const both = (inner) => `<g>${inner}</g><g transform="scale(-1 1)">${inner}</g>`;
  function figure(levels = {}, selected = null) {
    const one = (parts, label) => `<svg class="mu-body" viewBox="-94 2 188 432" aria-hidden="true" data-side="${label}">${both(`<path class="mu-base" d="${BODY}"/>`)}${Object.keys(parts)
      .map((k) => `<g class="mu l${levels[k] || 0}${selected === k ? " sel" : ""}" data-m="${k}">${both(parts[k].map((d) => `<path d="${d}"/>`).join(""))}</g>`).join("")}</svg>`;
    return one(FRONT, "Vorn") + one(BACK, "Hinten");
  }

  return { MUSCLES, LEVELS, load, lastUsed, summary, figure };
});
