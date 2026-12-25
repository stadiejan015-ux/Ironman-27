/*
 * Hinweise des Tages – reine Funktionen aus festen Regeln (kein DOM, kein Date.now(), keine KI).
 * -----------------------------------------------------------------------------------------------
 *   hints({ season, date, now, sessions, acts, garmin, lastLegs, flex, streakWeeks, kg, cfg, fuel })
 *     → [{ key, level: "strong" | "info", title, text, dismiss? }], wichtige zuerst, höchstens cfg.max
 *     sessions = Einheiten von heute (Plan.todayPlan), acts = Strava und Garmin wie bei Plan.todayPlan,
 *     garmin = Tage aus js/garmin-data.js, lastLegs = Tag des letzten Leg Days ("YYYY-MM-DD").
 *     dismiss = Schlüssel zum Ausblenden (gilt je nach Hinweis für diese Woche, diesen Monat oder diesen Termin-Schritt).
 *     Hinweise ändern den Plan nie, sie nennen Grund und Zahl.
 *   runCap({ season, acts, date }) → { cap, longest, days } – so lang darf ein Lauf heute höchstens sein (Minuten): dieselbe
 *     Regel wie im Plan (Plan.runLimit, season.longRun), aber mit den echten Läufen. days = Tage seit dem letzten Lauf
 * Regeln: loading (Carb-Loading), recovery (HRV, Ruhepuls, Schlaf), run-jump (Lauf-Sprung), legs (Leg Day zu nah),
 *   test (morgen Test), event (prep am Termin), event-run (langer Lauf-Termin im Training, z. B. Marathon in Zone 2, weit
 *   über den echten Läufen), open-event (Termin ohne Datum), behind (Woche im Rückstand),
 *   jump (geplante Woche weit über den echten letzten 4 Wochen, Mo bis Mi),
 *   restart (Lauf-Einstieg auf der Reise), streak (Strava-Serie). Schwellen: hints in js/data.js.
 * Läuft im Browser (window.Hints) und in Node (require("./js/hints.js")).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./plan.js"), require("./fuel.js"));
  else root.Hints = factory(root.Plan, root.Fuel);
})(typeof self !== "undefined" ? self : this, function (Plan, Fuel) {
  "use strict";

  const DEFAULTS = { max: 3, runTolMin: 5, hrvDropPct: 10, rhrRise: 5, baseDays: 28, baseMinDays: 10, sleepMinH: 6,
    legDays: 2, behindH: 2.5, behindShare: 0.35, behindFromDay: 3,
    jumpPct: 40, jumpMinH: 6, jumpUntilDay: 2, eventRunDays: 14, restartDays: 14, restartWithin: 45, streakMin: 8, streakFromDay: 4 };
  const dn = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; };
  const ymd = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  const weekday = (n) => (((n + 3) % 7) + 7) % 7;      // 0 = Montag
  const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const dm = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
  const dur = (m) => (m >= 90 ? `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, "0")} h` : `${Math.round(m)} min`);
  const h1 = (x) => String(Math.round(x * 10) / 10).replace(".", ",");
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const short = (e) => e.short || String(e.name).split(",")[0].trim();
  const tage = (k) => (k === 1 ? "1 Tag" : `${k} Tage`);

  function runCap({ season = null, acts = [], date }) {
    const rule = { days: 30, ...(season && season.longRun) }, n = dn(date);
    const list = Plan.mergeActs(acts).filter((a) => a.g && a.g.group === "run" && a.n < n);
    const longest = Math.round(Math.max(0, ...list.filter((a) => a.n >= n - rule.days).map((a) => a.sec / 60)));
    return { cap: Plan.runLimit(longest, rule), longest, window: rule.days, days: list.length ? n - Math.max(...list.map((a) => a.n)) : null };
  }

  // Erholung: HRV zwei Nächte niedrig, Ruhepuls erhöht, kurzer Schlaf – nur mit Werten von heute
  function recovery(garmin, n, c, hard) {
    const day = (k) => (garmin || []).find((d) => dn(d.date) === n - k), t = day(0), y = day(1);
    if (!t) return null;
    const base = (key, from) => { const v = (garmin || []).filter((d) => d[key] != null && dn(d.date) < n - from && dn(d.date) >= n - from - c.baseDays).map((d) => d[key]); return v.length >= c.baseMinDays ? avg(v) : null; };
    const why = [], hrv = base("hrv", 1), rhr = base("rhr", 0), low = (d) => d && d.hrv != null && d.hrv <= hrv * (1 - c.hrvDropPct / 100);
    if (hrv != null && low(t) && low(y)) why.push(`HRV zwei Nächte niedrig (${Math.round(y.hrv)} und ${Math.round(t.hrv)} statt ${Math.round(hrv)} ms)`);
    const pulse = rhr != null && t.rhr != null && t.rhr >= Math.round(rhr) + c.rhrRise;
    if (pulse) why.push(`Ruhepuls ${Math.round(t.rhr)} statt ${Math.round(rhr)}`);
    if (t.sleepH != null && t.sleepH < c.sleepMinH) why.push(`nur ${h1(t.sleepH)} h Schlaf`);
    if (!why.length) return null;
    const s = why.join(", ");
    return { key: "recovery", level: "strong", title: "Noch nicht erholt",
      text: `${s[0].toUpperCase()}${s.slice(1)}. ${hard ? `„${hard.title}“ heute locker machen oder verschieben.` : "Heute locker bleiben und früh schlafen."}${pulse ? " Bei Halsweh oder Fieber: Pause." : ""}` };
  }

  function behind(season, n, acts, c) {
    if (weekday(n) < c.behindFromDay) return null;
    const mon = n - weekday(n), soll = Plan.weekTargets(season, ymd(mon), { until: ymd(n - 1) });
    if (!soll || !(soll.total > 0)) return null;
    const miss = soll.total - Plan.weekActual(acts, ymd(mon), season).planned;
    if (miss < c.behindH || miss < soll.total * c.behindShare) return null;
    const w = Plan.weekPlan(season, ymd(n), { acts, today: ymd(n) });
    const open = w.days.flatMap((d) => (d.when === "past" ? [] : d.sessions.filter((s) => !s.status && s.min && (s.long || s.type === "hard")).map((s) => ({ s, on: WD[weekday(dn(d.date))] }))));
    const key = open.filter((x) => x.s.long).concat(open.filter((x) => !x.s.long)).slice(0, 2).map((x) => `${x.s.title} (${x.on})`);
    if (!key.length) return null;
    return { key: "behind", level: "info", dismiss: `behind-${ymd(mon)}`, title: `Diese Woche fehlen ${h1(miss)} h`, text: `Nichts nachholen. Am wichtigsten ${key.length > 1 ? "sind" : "ist"} jetzt: ${key.join(" und ")}.` };
  }

  // Großer Sprung: geplante Ausdauer der Woche (ohne Kraft und Wettkampf) gegen die stärkste echte der letzten 4 Wochen
  function jump(season, n, acts, c) {
    if (weekday(n) > c.jumpUntilDay || !(acts || []).length) return null;
    const mon = n - weekday(n), t = Plan.weekTargets(season, ymd(mon)), soll = t ? t.swim + t.bike + t.run : 0;
    if (!(soll >= c.jumpMinH)) return null;
    const best = Math.max(...[1, 2, 3, 4].map((k) => Plan.weekActual(acts, ymd(mon - 7 * k), season).endurance));
    if (soll <= best * (1 + c.jumpPct / 100)) return null;
    return { key: "jump", level: "info", dismiss: `jump-${ymd(mon)}`, title: "Großer Sprung diese Woche",
      text: `Geplant sind ${h1(soll)} h Ausdauer, ${best >= 0.5 ? `deine stärkste der letzten 4 Wochen hatte ${h1(best)} h` : "in den letzten 4 Wochen war es fast keine"}. Kürze zuerst die lockeren Einheiten unter der Woche. Am meisten zählen der lange Lauf und die lange Fahrt.` };
  }

  // Termin ohne Datum: Vorschlag ist der letzte Samstag vor einer Erholungswoche, frühestens in einer Woche, nicht im Lager
  function bestDay(season, e, n) {
    const camp = (d) => season.events.some((x) => x && x.type === "camp" && d >= dn(x.date) && d <= dn(x.to || x.date));
    return ((season.deload && season.deload.weeks) || []).map((w) => dn(w) - 2)
      .filter((d) => d >= n + 7 && !(d > dn(e.askUntil)) && !camp(d)).sort((a, b) => b - a)[0];
  }

  function hints({ season = null, date, sessions = [], acts = [], garmin = [], lastLegs = null, flex = null, streakWeeks = null, kg = null, cfg = {}, fuel = null } = {}) {
    const c = { ...DEFAULTS, ...cfg }, n = dn(date);
    if (isNaN(n)) return [];
    const out = [], iso = ymd(n), monday = ymd(n - weekday(n));
    const open = (sessions || []).filter((s) => s && !s.status), hard = open.find((s) => s.type === "hard" && s.sport !== "event");
    const events = ((season && season.events) || []).filter(Boolean);

    const load = Fuel && fuel ? Fuel.loading({ season, date: iso, kg, cfg: fuel }) : null;
    if (load) out.push({ key: "loading", level: "strong", title: "Heute Carb-Loading", text: load.text });
    const rec = recovery(garmin, n, c, hard);
    if (rec) out.push(rec);

    const run = open.filter((s) => s.sport === "run" && s.min).sort((a, b) => b.min - a.min)[0];
    if (run) {
      const r = runCap({ season, acts, date: iso });
      if (run.min > r.cap + c.runTolMin) out.push({ key: "run-jump", level: "strong", title: `Heute höchstens ${dur(r.cap)} laufen`,
        text: `Geplant sind ${dur(run.min)}, aber ${r.longest ? `dein längster Lauf in ${r.window} Tagen war ${dur(r.longest)}. Ein großer Sprung erhöht das Verletzungsrisiko` : `in ${r.window} Tagen kein Lauf. Sehnen brauchen länger als die Ausdauer`}. Lieber öfter kurz als einmal lang.` });
    }
    const legs = n - dn(lastLegs);
    if (hard && (hard.sport === "run" || hard.sport === "bike") && legs >= 0 && legs < c.legDays) {
      out.push({ key: "legs", level: "strong", title: `Leg Day war ${legs ? "gestern" : "heute"}`, text: `„${hard.title}“ heute locker oder an einem anderen Tag: Nach Leg Day brauchen die Beine etwa zwei Tage bis zur nächsten harten Einheit.` });
    }
    const t = ((season && season.tests) || []).find((x) => x && dn(x.date) === n + 1);
    if (t && Plan.dayPlan(season, t.date).sessions.some((s) => s.test)) out.push({ key: "test", level: "strong", title: `Morgen ${t.title}`, text: t.eve || "Heute locker und früh schlafen." });

    // Termine: der passende Eintrag aus prep ([Tage davor, Text], absteigend); ohne Datum ab askFrom nachfragen
    const next = events.filter((e) => e.date && dn(e.date) > n && Array.isArray(e.prep)).map((e) => ({ e, k: dn(e.date) - n }))
      .map((x) => ({ ...x, hit: x.e.prep.filter(([d]) => x.k <= d).sort((a, b) => a[0] - b[0])[0] })).filter((x) => x.hit).sort((a, b) => a.k - b.k)[0];
    if (next) out.push({ key: "event", level: next.k <= 1 ? "strong" : "info", title: `Noch ${tage(next.k)} bis ${short(next.e)}`, text: next.hit[1], dismiss: next.k <= 1 ? undefined : `event-${next.e.date}-${next.hit[0]}` });
    const far = events.find((e) => e.type === "training" && e.sport === "run" && dn(e.date) > n && dn(e.date) - n <= c.eventRunDays);
    if (far) {
      const r = runCap({ season, acts, date: iso }), min = Number(far.durationH) * 60;
      if (min > r.cap + c.runTolMin) out.push({ key: "event-run", level: "info", dismiss: `event-run-${far.date}`, title: `${short(far)}: großer Sprung`,
        text: `Geplant sind ${dur(min)}, ${r.longest ? `dein längster Lauf in ${r.window} Tagen war ${dur(r.longest)}` : `aber in ${r.window} Tagen kein Lauf`}. So ein Sprung erhöht das Verletzungsrisiko. Nach der Regel für lange Läufe wären höchstens ${dur(r.cap)} dran: Leg vorher fest, wann du aufhörst, oder verschieb ihn.` });
    }
    const ask = events.find((e) => !e.date && e.askFrom && dn(e.askFrom) <= n && !(dn(e.askUntil) < n));
    const best = ask ? bestDay(season, ask, n) : null;
    if (ask) out.push({ key: "open-event", level: "info", dismiss: `open-${iso.slice(0, 7)}`, title: `${short(ask)}: Datum noch offen`, text: `${ask.when ? `Geplant ${ask.when}. ` : ""}${best ? `Am besten passt ${WD[weekday(best)]} ${dm(ymd(best))}: Danach kommt die Erholungswoche. ` : ""}Sag Claude Code den Tag, dann werden die Tage davor und danach leichter geplant.` });

    const late = flex && flex.active ? null : behind(season, n, acts, c);
    if (late) out.push(late);
    const big = flex && flex.active ? null : jump(season, n, acts, c);
    if (big) out.push(big);

    const start = dn(season && season.weekFrom), left = start - n;
    if (flex && flex.active && left > 0 && left <= c.restartWithin) {
      const { days } = runCap({ season, acts, date: iso });
      if (days != null && days > c.restartDays) out.push({ key: "restart", level: "info", dismiss: `restart-${monday}`, title: "Schon jetzt kurz laufen",
        text: `Der Plan beginnt am ${dm(ymd(start))} (in ${left === 1 ? "1 Tag" : `${left} Tagen`}), dein letzter Lauf ist ${tage(days)} her. 2–3 lockere Läufe von 20–30 min pro Woche machen den Einstieg sicherer.` });
    }
    if (streakWeeks >= c.streakMin && weekday(n) >= c.streakFromDay && !Plan.mergeActs(acts).some((a) => a.n >= n - weekday(n) && a.n <= n)) {
      out.push({ key: "streak", level: "info", dismiss: `streak-${monday}`, title: "Serie halten", text: `${streakWeeks} Wochen in Folge mit Training auf Strava. Bis Sonntag fehlt noch eine Einheit, egal wie kurz.` });
    }
    return out.filter((h) => h.level === "strong").concat(out.filter((h) => h.level !== "strong")).slice(0, c.max);
  }

  return { hints, runCap, DEFAULTS };
});
