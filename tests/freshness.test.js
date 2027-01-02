/* Tests für js/freshness.js – ausführen mit: node tests/freshness.test.js */
"use strict";
const assert = require("node:assert/strict");
const F = require("../js/freshness.js");

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓", name); };
const H = 3600000;
const at = (iso) => new Date(Date.parse(iso));
const NOW = at("2026-11-05T12:00:00Z");
const iso = (d) => d.toISOString().slice(0, 16) + "+00:00";
const ago = (h) => iso(new Date(NOW - h * H));
const withTZ = (tz, fn) => { const old = process.env.TZ; process.env.TZ = tz; try { fn(); } finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; } };

test("Schwellen Strava: gelb ab 20 h, rot ab 48 h", () => {
  const lv = (h) => F.freshness({ now: NOW, strava: { snapshotAt: ago(h), snapshotDate: "2026-11-05" } }).strava.level;
  assert.deepEqual([lv(19), lv(20), lv(47.9), lv(48), lv(100)], ["ok", "warn", "warn", "bad", "bad"]);
  const f = F.freshness({ now: NOW, strava: { snapshotAt: ago(26), snapshotDate: "2026-11-04" } });
  assert.equal(f.messages[0].text, "Strava-Daten sind 26 h alt – der automatische Sync ist evtl. ausgefallen.");
  assert.equal(f.messages[0].tip.text, "In Claude Code „Update jetzt“ schreiben.");
  assert.equal(F.freshness({ now: NOW, strava: { snapshotAt: ago(73) } }).messages[0].text, "Strava-Daten sind 3 Tage alt – der automatische Sync ist evtl. ausgefallen.");
});

test("Schwellen Garmin: gelb ab 10 h (GitHub startet nur 1–4 Läufe am Tag, dazu einer nach jedem Strava-Update), rot ab 24 h", () => {
  const lv = (h) => F.freshness({ now: NOW, garmin: { updated: ago(h) } }).garmin.level;
  assert.deepEqual([lv(9.9), lv(10), lv(23), lv(24)], ["ok", "warn", "warn", "bad"]);
  const m = F.freshness({ now: NOW, garmin: { updated: ago(11) } }).messages[0];
  assert.equal(m.text, "Garmin-Daten sind 11 h alt – der automatische Sync ist evtl. ausgefallen.");
  assert.equal(m.tip.href, "https://github.com/stadiejan015-ux/Ironman-27/actions");
  // Schwellen anpassbar
  assert.equal(F.freshness({ now: NOW, garmin: { updated: ago(11) }, cfg: { garminWarnH: 12 } }).garmin.level, "ok");
  // data.js nutzt dieselben Schwellen (sonst gälte dort noch die alte)
  const w = {};
  new Function("window", require("fs").readFileSync(require("path").join(__dirname, "..", "js", "data.js"), "utf8"))(w);
  assert.equal(w.TRAINING.freshness.garminWarnH, 10);
  assert.equal(w.TRAINING.freshness.garminBadH, 24);
});

test("Alles frisch: keine Meldung; schlimmste Stufe bestimmt das Banner", () => {
  const ok = F.freshness({ now: NOW, strava: { snapshotAt: ago(3) }, garmin: { updated: ago(1), lastDay: "2026-11-05" } });
  assert.deepEqual(ok.messages, []); assert.equal(ok.worst, "ok");
  const mix = F.freshness({ now: NOW, strava: { snapshotAt: ago(21) }, garmin: { updated: ago(30) } });
  assert.deepEqual(mix.messages.map((m) => [m.source, m.level]), [["strava", "warn"], ["garmin", "bad"]]);
  assert.equal(mix.worst, "bad");
});

test("Zeitzonen: Daten in UTC, Gerät in UTC+8 bzw. Europa – Alter gleich, Anzeige in Gerätezeit", () => {
  const data = { strava: { snapshotAt: "2026-11-05T13:40+00:00", snapshotDate: "2026-11-05" }, garmin: { updated: "2026-11-05T04:17+00:00" } };
  const now = at("2026-11-06T09:40:00+08:00");   // = 01:40 UTC → 12 h später
  withTZ("Asia/Makassar", () => {
    const f = F.freshness({ now, ...data });
    assert.equal(Math.round(f.strava.ageH), 12); assert.equal(f.strava.level, "ok");
    assert.equal(Math.round(f.garmin.ageH), 21); assert.equal(f.garmin.level, "warn");
    assert.equal(f.footer, "Strava 05.11. 21:40, Garmin 05.11. 12:17");
  });
  withTZ("Europe/Berlin", () => {
    const f = F.freshness({ now, ...data });
    assert.equal(Math.round(f.strava.ageH), 12);
    assert.equal(f.footer, "Strava 05.11. 14:40, Garmin 05.11. 05:17");
  });
  // Zeitstempel mit anderem Offset (+01:00) wird korrekt umgerechnet
  const g = F.freshness({ now: at("2026-11-05T12:00:00Z"), garmin: { updated: "2026-11-05T05:00+01:00" } });
  assert.equal(Math.round(g.garmin.ageH), 8);
  // Uhr des Geräts leicht vor: kein negatives Alter
  assert.equal(F.freshness({ now: NOW, strava: { snapshotAt: iso(new Date(+NOW + 5 * 60000)) } }).strava.ageH, 0);
});

test("Fehlender snapshotAt: Rückfall auf snapshotDate, erst ab 2 Tagen eine Warnung", () => {
  withTZ("Asia/Makassar", () => {
    const lv = (now) => F.freshness({ now: at(now), strava: { snapshotDate: "2026-11-04" } }).strava;
    assert.equal(lv("2026-11-05T23:00:00+08:00").level, "ok");      // 1 Tag
    const two = lv("2026-11-06T08:00:00+08:00");
    assert.equal(two.level, "warn"); assert.equal(two.ageDays, 2); assert.equal(two.exact, false);
    assert.equal(lv("2026-11-07T08:00:00+08:00").level, "bad");     // 3 Tage → sicher > 48 h
    const f = F.freshness({ now: at("2026-11-06T08:00:00+08:00"), strava: { snapshotDate: "2026-11-04" } });
    assert.equal(f.messages[0].text, "Strava-Daten sind vom 04.11. (2 Tage alt) – der automatische Sync ist evtl. ausgefallen.");
    assert.equal(f.footer, "Strava 04.11.");
  });
  // ganz ohne Zeitstempel: keine Meldung, kein Absturz
  const none = F.freshness({ now: NOW, strava: {}, garmin: { updated: "kaputt" } });
  assert.equal(none.strava.level, "unknown"); assert.equal(none.garmin.level, "unknown"); assert.deepEqual(none.messages, []);
});

test("Uhr nicht synchronisiert: nur wenn der Sync frisch ist und der letzte Tageswert älter als gestern", () => {
  withTZ("Asia/Makassar", () => {
    const now = at("2026-11-05T20:00:00+08:00");
    const w = (lastDay, updatedH) => F.freshness({ now, garmin: { updated: iso(new Date(now - updatedH * H)), lastDay } });
    const two = w("2026-11-03", 1);
    assert.equal(two.watch.show, true); assert.equal(two.watch.daysSince, 2);
    assert.deepEqual(two.messages, [{ source: "watch", level: "info", text: "Deine Uhr hat seit 2 Tagen nicht mit Garmin Connect synchronisiert." }]);
    assert.equal(two.worst, "info");
    assert.equal(w("2026-11-04", 1).watch.show, false);   // gestern → ok (heutiger Schlaf evtl. noch nicht da)
    assert.equal(w("2026-11-05", 1).watch.show, false);
    // Sync selbst veraltet → stattdessen die Sync-Warnung, kein Uhr-Hinweis
    const stale = w("2026-11-01", 30);
    assert.equal(stale.watch.show, false); assert.deepEqual(stale.messages.map((m) => m.source), ["garmin"]);
  });
});

test("Ausblenden-Schlüssel ändert sich mit jedem Update", () => {
  const a = F.freshness({ now: NOW, strava: { snapshotAt: ago(30), snapshotDate: "2026-11-04" }, garmin: { updated: ago(2), lastDay: "2026-11-05" } });
  const b = F.freshness({ now: NOW, strava: { snapshotAt: ago(1), snapshotDate: "2026-11-05" }, garmin: { updated: ago(2), lastDay: "2026-11-05" } });
  const c = F.freshness({ now: NOW, strava: { snapshotAt: ago(30), snapshotDate: "2026-11-04" }, garmin: { updated: ago(0.5), lastDay: "2026-11-05" } });
  assert.notEqual(a.stamp, b.stamp); assert.notEqual(a.stamp, c.stamp);
  assert.equal(a.stamp, F.freshness({ now: new Date(+NOW + 5 * H), strava: { snapshotAt: ago(30), snapshotDate: "2026-11-04" }, garmin: { updated: ago(2), lastDay: "2026-11-05" } }).stamp);
});

test("Garmin-Tag ist nicht von heute: schon ab Mitternacht, nicht erst ab mittags", () => {
  withTZ("Asia/Makassar", () => {
    // Bali, 14.11. um 07:00 Uhr: letzter Garmin-Tag ist der 13.11. → nicht von heute (früher erst ab 12:00 Uhr erkannt)
    assert.equal(F.isBeforeToday("2026-11-13", at("2026-11-13T23:00:00Z")), true);
    assert.equal(F.isBeforeToday("2026-11-14", at("2026-11-13T23:00:00Z")), false);   // Tag von heute
    assert.equal(F.isBeforeToday("2026-11-14", at("2026-11-14T15:59:00Z")), false);   // 23:59 Uhr, immer noch heute
    assert.equal(F.isBeforeToday("2026-11-14", at("2026-11-14T16:00:00Z")), true);    // 00:00 Uhr am 15.11.
    assert.equal(F.isBeforeToday("2026-11-15", at("2026-11-13T23:00:00Z")), false);   // Tag in der Zukunft gilt nicht als alt
  });
  withTZ("Europe/Berlin", () => {
    assert.equal(F.isBeforeToday("2026-11-13", at("2026-11-13T22:59:00Z")), false);   // 23:59 Uhr in Berlin
    assert.equal(F.isBeforeToday("2026-11-13", at("2026-11-13T23:00:00Z")), true);    // 00:00 Uhr am 14.11.
  });
  assert.equal(F.isBeforeToday(null, NOW), false);      // ohne Datum keine Aussage
  assert.equal(F.isBeforeToday("kaputt", NOW), false);
});

// ---------- Paket 8: Garmin-Werte nur für heute ----------
test("Garmin von gestern ändert den Plan nicht: nur ein Tag von heute mit Schlaf oder Bereitschaft zählt", () => {
  const MORNING = at("2026-12-08T06:30:00Z");   // 07:30 Uhr in Berlin
  withTZ("Europe/Berlin", () => {
    const yesterday = { date: "2026-12-07", sleepScore: 40, sleepH: 5.5, readiness: 20 };
    // neuester Tag ist gestern → nicht genutzt, aber als „gestern“ zu sehen
    let g = F.garminToday([{ date: "2026-12-06", sleepScore: 80 }, yesterday], MORNING);
    assert.equal(g.usable, false); assert.equal(g.day, null);
    assert.equal(g.shown, yesterday); assert.equal(g.when, "gestern");
    // heute schon da, aber ohne Schlaf und Bereitschaft (nur Schritte, Body Battery) → nicht genutzt, gezeigt wird gestern
    const partial = { date: "2026-12-08", steps: 1200, bbNow: 55, stressAvg: 30 };
    g = F.garminToday([yesterday, partial], MORNING);
    assert.equal(g.usable, false); assert.equal(g.day, null); assert.equal(g.shown, yesterday); assert.equal(g.when, "gestern");
    // heute mit Schlaf → genutzt
    const sleep = { date: "2026-12-08", sleepScore: 82, sleepH: 7.6 };
    g = F.garminToday([yesterday, sleep], MORNING);
    assert.equal(g.usable, true); assert.equal(g.day, sleep); assert.equal(g.shown, sleep); assert.equal(g.when, "heute");
    // nur Schlafdauer oder nur Garmin-Bereitschaft reicht auch
    assert.equal(F.garminToday([{ date: "2026-12-08", sleepH: 6.9 }], MORNING).usable, true);
    assert.equal(F.garminToday([{ date: "2026-12-08", readiness: 71 }], MORNING).usable, true);
    // älter als gestern: Datum statt „gestern“
    assert.equal(F.garminToday([{ date: "2026-12-05", sleepScore: 70 }], MORNING).when, "vom 05.12.");
    // nichts da
    assert.deepEqual(F.garminToday([], MORNING), { usable: false, day: null, shown: null, when: null });
    assert.deepEqual(F.garminToday(null, MORNING), { usable: false, day: null, shown: null, when: null });
    // unsortiert: der neueste Tag zählt
    assert.equal(F.garminToday([sleep, yesterday], MORNING).usable, true);
  });
  // Bali (UTC+8): 08.12. um 07:30 Uhr Ortszeit ist in UTC noch der 07.12. – zählt der Kalendertag des Geräts
  withTZ("Asia/Makassar", () => {
    const now = at("2026-12-07T23:30:00Z");
    assert.equal(F.garminToday([{ date: "2026-12-08", sleepScore: 75 }], now).usable, true);
    assert.equal(F.garminToday([{ date: "2026-12-07", sleepScore: 75 }], now).when, "gestern");
  });
});

// ---------- Paket 9: Uhr synchronisiert, aber ohne Schlaf ----------
test("watchDays: neuester Tag mit Messwerten der Uhr und neuester Tag mit Schlaf (echte Tage 19.–25.12.2026)", () => {
  const days = [
    { date: "2026-12-19", rhr: 49, stressAvg: 49, bbNow: 8, steps: 11459, sleepScore: 41, sleepH: 4.25 },
    { date: "2026-12-22", activeKcal: 470, totalKcal: 470 },                       // nur Kalorien: keine Uhr
    { date: "2026-12-23", trainingStatus: "NO_STATUS_2", acuteLoad: 73 },          // vom Garmin-Server gerechnet
    { date: "2026-12-25", rhr: 50, stressAvg: 16, bbNow: 56 },
  ];
  assert.deepEqual(F.watchDays(days), { lastDay: "2026-12-25", lastSleep: "2026-12-19" });
  assert.deepEqual(F.watchDays(days.slice(0, 3)), { lastDay: "2026-12-19", lastSleep: "2026-12-19" });
  assert.deepEqual(F.watchDays([]), { lastDay: null, lastSleep: null });
  assert.deepEqual(F.watchDays(null), { lastDay: null, lastSleep: null });
});

test("Uhr hat synchronisiert, nur Schlaf fehlt: kein „nicht synchronisiert“, sondern „Letzte Schlafdaten“", () => {
  withTZ("Asia/Makassar", () => {
    const now = at("2026-12-25T16:00:00+08:00");
    const g = (x) => F.freshness({ now, garmin: { updated: iso(new Date(now - H)), ...x } });
    const f = g({ lastDay: "2026-12-25", lastSleep: "2026-12-19" });
    assert.equal(f.watch.show, false);
    assert.deepEqual(f.messages.map((m) => [m.source, m.level]), [["sleep", "info"]]);
    assert.match(f.messages[0].text, /^Letzte Schlafdaten vom 19\.12\./);
    assert.doesNotMatch(f.messages[0].text, /synchronisiert/);
    // Schlaf von heute oder gestern: nichts
    assert.deepEqual(g({ lastDay: "2026-12-25", lastSleep: "2026-12-24" }).messages, []);
    // Uhr wirklich nicht synchronisiert: nur diese eine Meldung
    assert.deepEqual(g({ lastDay: "2026-12-19", lastSleep: "2026-12-19" }).messages.map((m) => m.source), ["watch"]);
    // noch nie Schlafdaten: keine Meldung
    assert.deepEqual(g({ lastDay: "2026-12-25", lastSleep: null }).messages, []);
  });
});

test("Ausgeblendete Info bleibt weg, bis sich etwas ändert – ein neuer Sync allein holt sie nicht zurück", () => {
  const f = (h, x) => F.freshness({ now: NOW, strava: { snapshotAt: ago(h) }, garmin: { updated: ago(h), lastDay: "2026-11-05", lastSleep: "2026-11-01", ...x } });
  assert.equal(f(1).stamp, f(5).stamp, "gleicher Stand, neuer Sync");
  assert.equal(f(1).stamp, f(1, { lastDay: "2026-11-04" }).stamp, "Schlaf-Hinweis hängt nur am Schlaf");
  assert.notEqual(f(1).stamp, f(1, { lastSleep: "2026-11-02" }).stamp, "neuer Schlaf");
  assert.notEqual(f(1).stamp, f(21).stamp, "echte Warnung kommt trotzdem");
});

test("localTimes: Uhrzeiten des Strava-Updates in der Zeit des Geräts", () => {
  assert.deepStrictEqual(F.localTimes(["04:40", "13:40"], 60), ["05:40", "14:40"]);     // Deutschland, Winter
  assert.deepStrictEqual(F.localTimes(["04:40", "13:40"], 120), ["06:40", "15:40"]);    // Deutschland, Sommer
  assert.deepStrictEqual(F.localTimes(["04:40", "13:40"], 480), ["12:40", "21:40"]);    // UTC+8
  assert.deepStrictEqual(F.localTimes(["13:40", "04:40"], 660), ["00:40", "15:40"]);    // über Mitternacht, nach Uhrzeit sortiert
  assert.deepStrictEqual(F.localTimes(null, 60), []);
  assert.deepStrictEqual(F.localTimes(["abends"], 60), []);
});

test("runsText: Anzahl und Uhrzeiten der Strava-Updates als Satzteil", () => {
  assert.equal(F.runsText(["05:40", "14:40", "21:40"]), "dreimal am Tag, etwa um 05:40, 14:40 und 21:40 Uhr (deine Ortszeit)");
  assert.equal(F.runsText(["05:40", "14:40"]), "zweimal am Tag, etwa um 05:40 und 14:40 Uhr (deine Ortszeit)");
  assert.equal(F.runsText(["05:40"]), "einmal am Tag, etwa um 05:40 Uhr (deine Ortszeit)");
  assert.equal(F.runsText([]), "mehrmals am Tag");
  assert.equal(F.runsText(), "mehrmals am Tag");
});

test("Strava kommt mindestens dreimal am Tag; fällt ein Lauf aus, warnt die Seite noch nicht, bei zwei schon", () => {
  const c = require("./stand.js").training().freshness, h = c.stravaRunsUtc.map((t) => +t.slice(0, 2) + +t.slice(3) / 60).sort((a, b) => a - b);
  assert.ok(h.length >= 3, c.stravaRunsUtc.join());
  const gap = (k) => h.map((x, i) => (((h[(i + k) % h.length] - x) % 24) + 24) % 24 || 24);
  assert.ok(Math.max(...gap(2)) < c.stravaWarnH, `ein Ausfall: ${gap(2)}`);
  assert.ok(Math.min(...gap(3)) > c.stravaWarnH, `zwei Ausfälle: ${gap(3)}`);
  assert.ok(Math.max(...gap(1)) < c.garminWarnH, `Garmin läuft danach mit, Abstand ${gap(1)}`);
});

console.log(`\n${n} Tests bestanden.`);
