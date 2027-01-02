/*
 * Datenstand – reine Funktionen (kein DOM, kein Date.now()).
 * ---------------------------------------------------------
 *   freshness({ now, strava: { snapshotAt, snapshotDate }, garmin: { updated, lastDay, lastSleep }, cfg }) →
 *     { strava, garmin, watch, messages, worst, stamp, footer }
 * strava.snapshotAt / garmin.updated: ISO-Zeit mit Zeitzone (z. B. "2026-11-05T13:40+00:00").
 * Fehlt snapshotAt (ältere Daten), zählt snapshotDate (nur Datum) – dann erst ab 2 Tagen eine Warnung.
 * garmin.lastDay: neuester Garmin-Tag mit Messwerten der Uhr ("YYYY-MM-DD") – für „Uhr nicht synchronisiert“.
 * garmin.lastSleep: neuester Garmin-Tag mit Schlaf – für „Letzte Schlafdaten vom …“ (Uhr synchronisiert, nachts nicht getragen).
 *   watchDays(days) → { lastDay, lastSleep } aus GARMIN.days (Kalorien und Belastung allein zählen nicht als Uhr)
 * stamp: gilt „Ausblenden“ bis zu neuen Daten; bei bloßen Infos, bis sich der letzte Tag bzw. Schlaf ändert.
 *   isBeforeToday(dayIso, now) → true, wenn der Tag ("YYYY-MM-DD") vor dem heutigen Kalendertag des Geräts liegt
 *     (für „Garmin-Daten vom …, nicht von heute“ – gilt ab Mitternacht, nicht erst ab mittags)
 *   garminToday(days, now) → { usable, day, shown, when } – Garmin-Werte gelten nur für heute, wenn der neueste Tag
 *     das heutige Datum hat (Kalendertag des Geräts) und Schlaf (sleepScore, sleepH) oder Garmin-Bereitschaft
 *     (readiness) da sind. Nur dann passen sie Plan und Reise-Vorschlag an (day). shown = neuester Tag mit Schlaf oder
 *     Bereitschaft zum Anzeigen, when = „heute“, „gestern“ oder „vom 05.12.“ – ein Wert von gestern ändert nie den Plan.
 *   localTimes(utc, offsetMin) → Uhrzeiten der Strava-Updates (freshness.stravaRunsUtc) in der Zeit des Geräts
 *   runsText(times) → „dreimal am Tag, etwa um 05:40, 14:40 und 21:40 Uhr (deine Ortszeit)“
 * Alle Zeiten werden in der lokalen Zeit des Geräts angezeigt.
 * Läuft im Browser (window.Freshness) und in Node (require("./js/freshness.js")).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Freshness = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const HOUR = 3600000, DAY = 86400000;
  const DEFAULTS = {
    stravaWarnH: 20, stravaBadH: 48,   // Strava-Update läuft dreimal am Tag: gelb erst, wenn zwei hintereinander ausfallen
    // Garmin: stündlich geplant, GitHub startet davon aber nur 1–4 Läufe am Tag; dazu läuft Garmin nach jedem
    // Strava-Update mit (push auf js/strava-data.js). Deshalb gelb erst ab 10 h.
    garminWarnH: 10, garminBadH: 24,
    fallbackWarnDays: 2,               // ohne snapshotAt: erst ab so vielen Tagen warnen
    watchDays: 2,                      // letzter Tageswert (oder Schlaf) älter als gestern → Hinweis zur Uhr
    actionsUrl: "https://github.com/stadiejan015-ux/Ironman-27/actions",
  };
  const pad = (n) => String(n).padStart(2, "0");
  const parseIso = (s) => { if (!s) return null; const t = Date.parse(s); return Number.isNaN(t) ? null : new Date(t); };
  const parseDay = (s) => { const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return y && m && d ? new Date(y, m - 1, d) : null; };
  const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const daysBetween = (a, b) => Math.round((dayStart(b) - dayStart(a)) / DAY);
  // Anzeige in Gerätezeit: "05.11." bzw. "05.11. 21:42"
  const dm = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
  const stamp = (d) => `${dm(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const ageText = (h) => (h < 48 ? `${Math.floor(h)} h` : `${Math.floor(h / 24)} Tage`);
  const level = (h, warn, bad) => (h >= bad ? "bad" : h >= warn ? "warn" : "ok");
  const RANK = { ok: 0, info: 1, warn: 2, bad: 3 };

  function freshness({ now, strava = null, garmin = null, cfg = {} }) {
    const c = { ...DEFAULTS, ...(cfg || {}) };
    const messages = [];

    // Strava: genauer Zeitpunkt, sonst nur das Datum
    let s = { level: "unknown" };
    if (strava) {
      const at = parseIso(strava.snapshotAt);
      if (at) {
        const ageH = Math.max(0, (now - at) / HOUR);
        s = { exact: true, at, ageH, level: level(ageH, c.stravaWarnH, c.stravaBadH) };
        if (s.level !== "ok") messages.push({ source: "strava", level: s.level, text: `Strava-Daten sind ${ageText(ageH)} alt – der automatische Sync ist evtl. ausgefallen.`, tip: { text: "In Claude Code „Update jetzt“ schreiben." } });
      } else if (parseDay(strava.snapshotDate)) {
        const date = parseDay(strava.snapshotDate), ageDays = Math.max(0, daysBetween(date, now));
        // ab fallbackWarnDays gelb; rot erst einen Tag später – erst dann sind sicher mehr als 48 h vergangen
        const lv = ageDays >= c.fallbackWarnDays + 1 ? "bad" : ageDays >= c.fallbackWarnDays ? "warn" : "ok";
        s = { exact: false, date, ageDays, level: lv };
        if (lv !== "ok") messages.push({ source: "strava", level: lv, text: `Strava-Daten sind vom ${dm(date)} (${ageDays} Tage alt) – der automatische Sync ist evtl. ausgefallen.`, tip: { text: "In Claude Code „Update jetzt“ schreiben." } });
      }
    }

    // Garmin
    let g = { level: "unknown" };
    if (garmin) {
      const at = parseIso(garmin.updated);
      if (at) {
        const ageH = Math.max(0, (now - at) / HOUR);
        g = { at, ageH, level: level(ageH, c.garminWarnH, c.garminBadH) };
        if (g.level !== "ok") messages.push({ source: "garmin", level: g.level, text: `Garmin-Daten sind ${ageText(ageH)} alt – der automatische Sync ist evtl. ausgefallen.`, tip: { text: "Läufe unter GitHub Actions ansehen", href: c.actionsUrl } });
      }
    }

    // Uhr nicht synchronisiert: Sync frisch, aber der neueste Tageswert älter als gestern
    let watch = { show: false, daysSince: null };
    if (garmin && garmin.lastDay && parseDay(garmin.lastDay)) {
      const daysSince = Math.max(0, daysBetween(parseDay(garmin.lastDay), now));
      watch = { daysSince, show: g.level === "ok" && daysSince >= c.watchDays };
      if (watch.show) messages.push({ source: "watch", level: "info", text: `Deine Uhr hat seit ${daysSince} Tagen nicht mit Garmin Connect synchronisiert.` });
    }
    // Uhr synchronisiert, aber nachts nicht getragen (Schlaf von heute kann morgens noch fehlen, deshalb erst ab watchDays)
    const sleepDay = garmin && garmin.lastSleep ? parseDay(garmin.lastSleep) : null;
    if (sleepDay && g.level === "ok" && !watch.show && daysBetween(sleepDay, now) >= c.watchDays) {
      messages.push({ source: "sleep", level: "info", text: `Letzte Schlafdaten vom ${dm(sleepDay)} Ohne die Uhr in der Nacht fehlen Schlaf, HRV und Bereitschaft.` });
    }

    const worst = messages.reduce((w, m) => (RANK[m.level] > RANK[w] ? m.level : w), "ok");
    const footer = [
      strava ? `Strava ${s.exact ? stamp(s.at) : s.date ? dm(s.date) : "–"}` : null,
      garmin && g.at ? `Garmin ${stamp(g.at)}` : null,
    ].filter(Boolean).join(", ");
    // ändert sich mit jedem Update → „Ausblenden“ gilt nur bis zu neuen Daten. Nur Infos: bis sich der Tag dahinter ändert
    const key = worst === "info" ? messages.map((m) => `${m.source}:${m.source === "sleep" ? garmin.lastSleep : garmin.lastDay}`).join("|")
      : [strava && (strava.snapshotAt || strava.snapshotDate), garmin && garmin.updated, garmin && garmin.lastDay].map((x) => x || "").join("|");
    return { strava: s, garmin: g, watch, messages, worst, stamp: key, footer };
  }

  // Liegt der Tag vor heute (Kalendertag des Geräts)? Ohne gültiges Datum keine Aussage (false).
  function isBeforeToday(dayIso, now) {
    const d = dayIso ? parseDay(dayIso) : null;
    return !!(d && now && d < dayStart(now));
  }

  // Neuester Tag mit Messwerten der Uhr und neuester mit Schlaf
  const WATCH_KEYS = ["sleepScore", "sleepH", "rhr", "stressAvg", "bbNow", "bbHigh", "hrv"];
  function watchDays(days) {
    const newest = (ok) => (Array.isArray(days) ? days : []).filter((d) => d && parseDay(d.date) && ok(d)).map((d) => String(d.date).slice(0, 10)).sort().pop() || null;
    return { lastDay: newest((d) => WATCH_KEYS.some((k) => d[k] != null) || Number(d.steps) > 0), lastSleep: newest((d) => d.sleepScore != null || d.sleepH != null) };
  }

  // Garmin-Tag für heute: nur mit heutigem Datum und Schlaf oder Garmin-Bereitschaft
  const hasNight = (d) => !!d && (d.sleepScore != null || d.sleepH != null || d.readiness != null);
  function garminToday(days, now) {
    const list = (Array.isArray(days) ? days : []).filter((d) => d && parseDay(d.date)).slice()
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const newest = list[list.length - 1] || null;
    const usable = !!(newest && now && daysBetween(parseDay(newest.date), now) <= 0 && hasNight(newest));   // ≤ 0: Uhr in anderer Zeitzone
    const shown = list.filter(hasNight).pop() || null;
    const ago = shown && now ? daysBetween(parseDay(shown.date), now) : null;
    const when = shown == null ? null : ago <= 0 ? "heute" : ago === 1 ? "gestern" : `vom ${dm(parseDay(shown.date))}`;
    return { usable, day: usable ? newest : null, shown, when };
  }

  // Uhrzeiten in Weltzeit → Zeit des Geräts: localTimes(["04:40", "13:40"], 60) → ["05:40", "14:40"]
  function localTimes(utc, offsetMin) {
    return (Array.isArray(utc) ? utc : []).map((t) => /^(\d{1,2}):(\d{2})$/.exec(String(t))).filter(Boolean)
      .map((m) => (((+m[1] * 60 + +m[2] + (offsetMin || 0)) % 1440) + 1440) % 1440).sort((a, b) => a - b)
      .map((x) => `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`);
  }

  const TIMES = ["", "einmal", "zweimal", "dreimal", "viermal", "fünfmal", "sechsmal"];
  function runsText(times) {
    const t = Array.isArray(times) ? times : [];
    if (!t.length) return "mehrmals am Tag";
    return `${TIMES[t.length] || `${t.length}-mal`} am Tag, etwa um ${t.length > 1 ? `${t.slice(0, -1).join(", ")} und ` : ""}${t[t.length - 1]} Uhr (deine Ortszeit)`;
  }

  return { DEFAULTS, freshness, stamp, daysBetween, isBeforeToday, garminToday, watchDays, localTimes, runsText };
});
