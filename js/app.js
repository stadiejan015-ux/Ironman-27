(function () {
  "use strict";
  // Uhr der Seite (js/clock.js): normal die echte Zeit, mit ?heute=JJJJ-MM-TT ein Test-Datum um 09:00 (Testansicht).
  // Alles, was „heute“ braucht, fragt nowDate(). Nichts davon wird gespeichert.
  const CLK = (window.Clock && window.Clock.current) || { test: false, valid: true, ymd: null, banner: null, now: () => new Date() };
  const nowDate = () => CLK.now();
  const realNow = () => new Date();   // nur fürs Alter der Daten (Datenstand): das ist immer echte Zeit
  // Testansicht: Ist-Werte nur bis einschließlich Test-Datum (Strava- und Garmin-Einheiten, Garmin-Tage)
  const TEST_DAY = CLK.test ? CLK.ymd : null;
  const upToTest = (iso) => !TEST_DAY || String(iso || "").slice(0, 10) <= TEST_DAY;
  const cutTest = (arr, key) => (TEST_DAY && Array.isArray(arr) ? arr.filter((x) => upToTest(key == null ? x[0] : x[key])) : arr);
  // Auf diesem Gerät gespeichert: Häkchen der Packliste, ausgeblendete Hinweise, Ausstattung vor Ort. In der Testansicht gilt
  // eine Änderung nur bis zum Neuladen, gespeichert wird nichts. Ebenso, wenn der Browser nicht speichern darf (privater Modus).
  const memo = new Map();
  const store = {
    get(key) { if (memo.has(key)) return memo.get(key); try { return localStorage.getItem(key); } catch (e) { return null; } },
    set(key, val) { if (!TEST_DAY) { try { localStorage.setItem(key, val); memo.delete(key); return; } catch (e) { /* dann nur im Speicher */ } } memo.set(key, val); },
  };
  const S = TEST_DAY && window.STRAVA ? { ...window.STRAVA, activities: cutTest(window.STRAVA.activities) } : window.STRAVA || {};
  const GARMIN = TEST_DAY && window.GARMIN ? { ...window.GARMIN, days: cutTest(window.GARMIN.days, "date"),
    activities: cutTest(window.GARMIN.activities, "start"), loads: cutTest(window.GARMIN.loads, "start") } : window.GARMIN;
  const D = Object.assign({}, S, window.TRAINING, {
    athlete: Object.assign({}, window.TRAINING.athlete, S.athlete),
    zones: Object.assign({}, S.zones, window.TRAINING.zones), // eigene HF-Zonen haben Vorrang
  });
  const $ = (s) => document.querySelector(s);
  const DAY = 86400000;

  /* ---------- Helpers ---------- */
  const nf = (n, d = 0) => n.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
  const parse = (s) => new Date(s.length === 10 ? s + "T00:00" : s);
  const fmtDate = (d, opts = { day: "2-digit", month: "2-digit", year: "numeric" }) => d.toLocaleDateString("de-DE", opts);
  const hm = (sec) => { const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return m === 60 ? `${h + 1}:00` : `${h}:${String(m).padStart(2, "0")}`; };
  const mmss = (sec) => { sec = Math.round(sec); const m = Math.floor(sec / 60), s = sec % 60; return `${m}:${String(s).padStart(2, "0")}`; };
  const hms = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60); return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`; };
  const toSec = (str) => str.split(":").reduce((a, v) => a * 60 + Number(v), 0);
  const monday = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const CATS = {
    swim: { label: "Schwimmen", color: "var(--swim)" },
    bike: { label: "Rad", color: "var(--bike)" },
    run: { label: "Laufen", color: "var(--run)" },
    strength: { label: "Kraft", color: "var(--strength)" },
    winter: { label: "Wintersport", color: "var(--winter)" },
    other: { label: "Sonstiges", color: "var(--other)" },
  };
  const SPORT_LABEL = { Swim: "Schwimmen", Ride: "Rad", VirtualRide: "Rad (Zwift)", Run: "Laufen", GravelRide: "Gravel", MountainBikeRide: "Mountainbike", EBikeRide: "E-Bike", VirtualRun: "Laufen (virtuell)", WeightTraining: "Kraft", RockClimbing: "Klettern", Hike: "Wandern", Yoga: "Yoga/Mobility", TrailRun: "Trailrun", Tennis: "Tennis", Workout: "Workout",
    BackcountrySki: "Skitour", NordicSki: "Langlauf", RollerSki: "Rollski", Snowshoe: "Schneeschuh", AlpineSki: "Ski alpin", Snowboard: "Snowboard" };
  // Lauf und Rad: dieselbe Liste wie in der Zone-2-Auswertung (js/z2.js, kindOf) – so zählen auch Gravel, MTB, E-Bike und virtuelle Läufe
  const kindOf = (sport) => (window.Z2 && window.Z2.kindOf ? window.Z2.kindOf(sport) : (sport === "Ride" || sport === "VirtualRide") ? "ride" : (sport === "Run" || sport === "TrailRun") ? "run" : null);
  // Wintersport (js/plan.js, sportGroup): Skitour, Langlauf, Rollski, Schneeschuh – dazu Ski alpin und Snowboard (eigene Farbe,
  // zählen aber nicht als Ausdauer). In Triathlon-Stunden nie, in „Gesamt“ immer.
  const isWinter = (sport) => { const g = window.Plan && window.Plan.sportGroup(sport); return !!g && (g.group === "winter" || g.group === "alpine"); };
  const cat = (sport) => { const k = kindOf(sport); return sport === "Swim" ? "swim" : k === "ride" ? "bike" : k === "run" ? "run" : sport === "WeightTraining" ? "strength" : isWinter(sport) ? "winter" : "other"; };

  // Flex-Modus (js/flex.js): bei active=false oder nach "until" verhält sich alles wie bisher
  const FX = window.Flex, FCFG = window.TRAINING.flex || {};
  const PL = window.Plan;   // Tagesvorschlag aus der Wochenvorlage (js/plan.js)
  // Saison mit der Ironman-Dauer aus den Zielzeiten (durationH "goals"), für Tagesvorschlag, Soll und Termine
  const SEASON = PL && PL.withGoals ? PL.withGoals(window.TRAINING.season || null, D.goals || {}) : window.TRAINING.season || null;
  const evShort = (e) => e.short || String(e.name).split(",")[0].trim();   // „Konstanzer Triathlon, Sprint“ → „Konstanzer Triathlon“
  // Aktuelle FTP und CSS (js/prediction.js): neuestes Testergebnis bis heute (Testansicht: bis zum Test-Datum), sonst
  // Strava, sonst Fallback. Wird hier einmal gesetzt; Watt im Plan, FTP-Kachel und Highlights folgen D.zones.
  const PR = window.Prediction, PCFG = window.TRAINING.prediction || {}, RPC = window.RacePlan ? window.TRAINING.racePlan || null : null;
  const FTPNOW = PR ? PR.currentFtp({ tests: (PCFG.bike || {}).ftpTests, strava: S.zones && S.zones.ftp, fallback: (PCFG.fallback || {}).ftp, date: nowDate() })
    : { ftp: D.zones.ftp, date: null, source: "Strava", note: null };
  const CSSNOW = PR ? PR.currentCss({ tests: (PCFG.swim || {}).cssTests, date: nowDate() }) : null;
  D.zones.ftp = FTPNOW.ftp;
  if (CSSNOW) D.zones.css = CSSNOW.sec;
  // Renntempo für Plan-Texte und Renntag: Watt aus der FTP ({im}), Marathon-Tempo aus der Zielzeit ({rp})
  D.zones.im = PR && PR.racePower ? PR.racePower(FTPNOW.ftp, PCFG.bike) : null;
  D.zones.rp = D.goals && D.goals.run && PCFG.run ? toSec(D.goals.run) / PCFG.run.distanceKm : null;
  // Stand der Testwerte (Reise dazwischen, zu alt, Test nicht eingetragen): { state, text, short }
  const testState = (kind, current = kind === "css" ? CSSNOW : FTPNOW, date = nowDate()) => (PR
    ? PR.testState({ kind, current, season: window.TRAINING.season || null, date, maxWeeks: PCFG.testMaxWeeks })
    : { state: "ok", text: null, short: null });
  // Zwift-Fahrten im Flex-Zeitraum zählen nirgends (flex.ignoreVirtualRides): Liste, Woche, Minimum, Kalender, Zone 2, Belastung
  const ignored = (a) => !!(FX && FX.isIgnored && FX.isIgnored(a, FCFG));
  const actsAll = D.activities.map(([date, sport, name, km, sec, elev, info, desc]) => ({
    date: parse(date), sport, name, km, sec, elev, info: info || "", desc: desc || "", cat: cat(sport),
  })).sort((a, b) => b.date - a.date);
  const acts = actsAll.filter((a) => !ignored(a));
  const ignoredCount = actsAll.length - acts.length;

  const snap = parse(D.snapshotDate);
  const snapEnd = addDays(snap, 1);
  const commit = parse(D.commitDate);
  const race = parse(D.race.date);
  const inRange = (from, to) => acts.filter((a) => a.date >= from && a.date < to);
  const FLEX = FX ? FX.flexState(FCFG, nowDate()) : { active: false };
  const inFlex = (d) => !!(FX && FX.flexState(FCFG, d).active);
  const FLEX_NAME = FCFG.label || "Reise";   // sichtbarer Name des Flex-Zeitraums
  // Krafteinheiten: Garmin-Titel (Gym-Tracker) vor Strava-Namen, ±10 min zusammengeführt
  // Körpergewicht für Übungen mit Körpergewicht (Klimmzüge): neuerer Wert aus Garmin-Waage und gym.bodyWeight, sonst Strava-Profil
  const GYM = window.Gym, GCFG0 = window.TRAINING.gym || {};
  const BODY = GYM ? GYM.currentBodyKg((GARMIN && GARMIN.days) || [], GCFG0.bodyWeight, S.athlete && S.athlete.weightKg) : null;
  const BODY_KG = BODY ? BODY.kg : null;
  const ymdLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // phases: kein Standard-Ort (gym.defaultPlace) in Reise und Trainingslager; today: Stichtag für den Vergleichsort der Maschinen
  const GCFG = { ...GCFG0, bodyKg: BODY_KG, phases: (window.TRAINING.season && window.TRAINING.season.phases) || [], today: ymdLocal(nowDate()) };
  const isBodyweight = (ex) => (GCFG.bodyweight || []).includes(ex);
  const GYM_SESS = GYM ? GYM.gymSessions((GARMIN && GARMIN.activities) || [], acts.filter((a) => a.cat === "strength"), GCFG, acts.filter((a) => a.cat !== "strength")) : [];
  // Für den Flex-Modus: Ausdauer aus Strava, Kraft aus den zusammengeführten Einheiten
  const flexActs = GYM && FX ? FX.mergeActs(acts, GYM_SESS) : acts;
  // Für Anzeigen: Strava-Name, wenn der Garmin-Titel nur „Krafttraining“ ist (Kalender, Wochenkarte)
  const GYM_VIEW = GYM_SESS.map((x) => ({ ...x, name: x.alt || x.name }));
  // Name in Listen: bei Krafteinheiten der Garmin-Titel (wie im Gym-Tracker), sonst der Strava-Name
  const actName = (a) => (a.cat === "strength" && GYM ? GYM.displayName(a, GYM_SESS, GCFG) : a.name);
  const sum = (arr, f) => arr.reduce((s, a) => s + f(a), 0);
  const ofCat = (arr, c) => arr.filter((a) => a.cat === c);

  /* ---------- Erscheinungsbild (Einstellungen-Blatt): Automatisch / Hell / Dunkel ---------- */
  (function theme() {
    const root = document.documentElement;
    let saved = null;
    try { saved = localStorage.getItem("theme"); } catch (e) { /* ignore */ }
    const apply = (t) => {
      if (t === "light" || t === "dark") root.dataset.theme = t; else delete root.dataset.theme;
      document.querySelectorAll("[data-theme-choice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeChoice === (t === "light" || t === "dark" ? t : "auto"))));
    };
    apply(saved);
    document.querySelectorAll("[data-theme-choice]").forEach((b) => b.addEventListener("click", () => {
      const t = b.dataset.themeChoice;
      apply(t);
      try { if (t === "auto") localStorage.removeItem("theme"); else localStorage.setItem("theme", t); } catch (e) { /* ignore */ }
    }));
  })();

  /* ---------- Blätter (Sheets) von unten: „Fertig“, Tippen daneben, Esc oder nach unten wischen schließt ---------- */
  const reduceMotionNow = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function openSheet(id, opener) {
    const bd = document.getElementById(id);
    if (!bd || !bd.hidden) return;
    bd._opener = opener || document.activeElement;   // je Blatt (Blätter können übereinander liegen)
    bd.hidden = false;
    document.documentElement.classList.add("sheet-open");
    void bd.offsetHeight;   // Startzustand rendern, dann animieren
    bd.classList.add("open");
    const first = bd.querySelector(".sheet-done");
    if (first) first.focus({ preventScroll: true });
  }
  function closeSheet(bd) {
    if (!bd || bd.hidden) return;
    const sheet = bd.querySelector(".sheet"), scrim = bd.querySelector(".sheet-scrim");
    bd.classList.remove("open", "dragging");
    sheet.style.transform = "";   // gleitet von der aktuellen Position (auch mitten im Wischen) nach unten
    if (scrim) scrim.style.opacity = "";
    if (!document.querySelector(".sheet-backdrop.open")) document.documentElement.classList.remove("sheet-open");
    const done = () => { if (!bd.classList.contains("open")) bd.hidden = true; };
    setTimeout(done, reduceMotionNow() ? 220 : 260);   // Schließen: 240 ms (bzw. 200 ms Ausblenden)
    const op = bd._opener, back = op && (op.isConnected ? op : op.id && document.getElementById(op.id));
    if (back && back.focus) back.focus({ preventScroll: true });
  }
  // Schließen durch den Nutzer; ein Blatt kann das abfangen (Detailansicht: über den Browser-Verlauf)
  const requestClose = (bd) => (bd._onUserClose ? bd._onUserClose() : closeSheet(bd));
  function setupSheet(bd) {
    if (!bd || bd._sheet) return;
    bd._sheet = true;
    const sheet = bd.querySelector(".sheet");
    const scrim = document.createElement("div");   // Abdunklung als eigene Fläche (nur opacity)
    scrim.className = "sheet-scrim"; scrim.setAttribute("aria-hidden", "true");
    bd.prepend(scrim);
    bd.addEventListener("click", (e) => { if (e.target === bd || e.target === scrim) requestClose(bd); });
    bd.querySelectorAll(".sheet-done").forEach((b) => b.addEventListener("click", () => requestClose(bd)));
    bd.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); requestClose(bd); return; }
      if (e.key !== "Tab") return;   // Fokus im Blatt halten
      const f = [...sheet.querySelectorAll("button, a[href], input, [tabindex]:not([tabindex='-1'])")].filter((x) => !x.disabled && x.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    // Nach unten wischen am Griff oder an der Kopfzeile: das Blatt folgt 1:1 dem Finger, die Abdunklung im selben Maß.
    // Loslassen: weit genug gezogen ODER schnell nach unten geschnippt → schließen, sonst zurück.
    let y0 = null, pid = null, dy = 0, h = 1, track = [];
    sheet.querySelectorAll(".sheet-grabber, .sheet-head").forEach((el) => el.addEventListener("pointerdown", (e) => {
      if (y0 != null || e.target.closest("button")) return;   // zweiter Finger: ignorieren, sonst springt das Blatt
      y0 = e.clientY; pid = e.pointerId; dy = 0; h = Math.max(1, sheet.offsetHeight);
      track = [{ y: 0, t: performance.now() }];
      sheet.classList.add("dragging"); bd.classList.add("dragging");
      try { sheet.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }));
    sheet.addEventListener("pointermove", (e) => {
      if (y0 == null || e.pointerId !== pid) return;
      const raw = e.clientY - y0;
      dy = raw >= 0 ? raw : -Math.min(16, Math.sqrt(-raw) * 1.5);   // nach oben: zunehmender Widerstand statt harter Stopp
      sheet.style.transform = `translateY(${dy}px)`;
      scrim.style.opacity = String(Math.max(0, 1 - Math.max(0, dy) / h));
      const now = performance.now();
      track.push({ y: dy, t: now });
      while (track.length > 2 && now - track[0].t > 100) track.shift();   // Tempo der letzten ~100 ms
    });
    const end = (e) => {
      if (y0 == null || (e && e.pointerId !== pid)) return;
      const a = track[0], b = track[track.length - 1];
      const v = b && a && b.t > a.t ? (b.y - a.y) / (b.t - a.t) : 0;   // px/ms beim Loslassen
      y0 = null; pid = null;
      sheet.classList.remove("dragging"); bd.classList.remove("dragging");
      if (dy > Math.min(140, h * 0.4) || (dy > 8 && v > 0.3)) { requestClose(bd); return; }
      sheet.style.transform = ""; scrim.style.opacity = "";   // zurückfedern
    };
    sheet.addEventListener("pointerup", end);
    sheet.addEventListener("pointercancel", end);
  }

  /* ---------- Tooltip ---------- */
  const tip = $("#tooltip");
  function showTip(html, ev) {
    tip.innerHTML = html; tip.style.opacity = 1;
    const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
    let x = ev.pageX + pad, y = ev.pageY - h - pad;
    if (x + w > window.scrollX + document.documentElement.clientWidth - 8) x = ev.pageX - w - pad;
    if (y < window.scrollY + 60) y = ev.pageY + pad;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  const hideTip = () => { tip.style.opacity = 0; document.querySelectorAll(".chart .hit.on").forEach((h) => h.classList.remove("on")); };
  const tRow = (color, label, val) => `<div class="t-row"><span><i class="swatch" style="background:${color}"></i> ${label}</span><span>${val}</span></div>`;
  const tipDay = (d) => fmtDate(d, { weekday: "short", day: "2-digit", month: "2-digit", year: "2-digit" });
  const dmS = (d) => fmtDate(d, { day: "2-digit", month: "2-digit" });   // „06.09.“

  /* ---------- Bausteine im Apple-Stil: Symbole, Health-Kacheln, gruppierte Listen ---------- */
  // Kleine Symbole (16 × 16, currentColor) – Kategorien: heart, sleep, activity, body, swim, bike, run, strength, winter, other
  const ICON = {
    heart: '<path d="M8 13.6S2 10 2 5.9a3.1 3.1 0 0 1 6-1.4 3.1 3.1 0 0 1 6 1.4c0 4.1-6 7.7-6 7.7z" fill="currentColor"/>',
    sleep: '<path d="M10.6 2.1a6 6 0 1 0 3.3 8 4.9 4.9 0 0 1-3.3-8z" fill="currentColor"/>',
    activity: '<path d="M9.2 1.5 3.6 9h4.1l-1 5.5L12.4 7H8.3z" fill="currentColor"/>',
    body: '<circle cx="8" cy="8.5" r="5.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 8.5 10.3 5.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    swim: '<path d="M1.5 6.2c1.6 0 1.6-1.3 3.2-1.3S6.3 6.2 8 6.2s1.6-1.3 3.2-1.3 1.6 1.3 3.3 1.3M1.5 10.8c1.6 0 1.6-1.3 3.2-1.3s1.6 1.3 3.3 1.3 1.6-1.3 3.2-1.3 1.6 1.3 3.3 1.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    bike: '<circle cx="3.9" cy="10.6" r="2.6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12.1" cy="10.6" r="2.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.9 10.6 6.5 5.4h3.6l2 5.2M6.5 5.4l1.6 5.2h-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>',
    run: '<path d="M1.8 11.8h10.8a1.9 1.9 0 0 0 1.9-1.9c0-.8-.6-1.4-1.4-1.6l-3.1-.8-1.4-2.9H6.4l.6 1.9-2.4.6-1.1-2.4H1.8z" fill="currentColor"/>',
    strength: '<path d="M1.3 6.6h1.9v2.8H1.3zM12.8 6.6h1.9v2.8h-1.9zM3.6 4.4h2v7.2h-2zM10.4 4.4h2v7.2h-2zM5.6 7.2h4.8v1.6H5.6z" fill="currentColor"/>',
    winter: '<path d="M8 1.5v13M2.4 4.75l11.2 6.5M2.4 11.25l11.2-6.5M6.1 2.5 8 4.3l1.9-1.8M6.1 13.5 8 11.7l1.9 1.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
    other: '<circle cx="4" cy="8" r="1.6" fill="currentColor"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/><circle cx="12" cy="8" r="1.6" fill="currentColor"/>',
    // eigene Symbole statt überall dem Blitz: Schritte (Fußspuren), Body Battery (Batterie), Trainingsstatus/Belastung (Trendpfeil)
    steps: '<path d="M5.1 1.3c1.4 0 2.2 1.7 2.2 3.6 0 1.8-.7 3.2-2 3.2S3.3 6.8 3.3 5c0-2 .5-3.7 1.8-3.7zM3.6 9.1h3.1c.1 1.5-.4 2.8-1.6 2.8S3.4 10.7 3.6 9.1zM10.9 4.3c1.3 0 1.8 1.7 1.8 3.7 0 1.8-.7 3-2 3s-2-1.4-2-3.2c0-1.9.8-3.5 2.2-3.5zM9.3 12.1h3.1c.2 1.6-.3 2.8-1.5 2.8s-1.7-1.2-1.6-2.8z" fill="currentColor"/>',
    battery: '<rect x="1.4" y="4.4" width="11.6" height="7.2" rx="2.1" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="3.2" y="6.2" width="5.6" height="3.6" rx=".8" fill="currentColor"/><path d="M14.4 6.7v2.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    calendar: '<rect x="2" y="3" width="12" height="11" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M2.4 6.6h11.2M5.2 1.6v2.6M10.8 1.6v2.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    copy: '<rect x="5.4" y="5.4" width="8.4" height="8.8" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.6 3.2v-.1a1.4 1.4 0 0 0-1.4-1.4H3.6a1.4 1.4 0 0 0-1.4 1.4v6.2a1.4 1.4 0 0 0 1.4 1.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    race: '<path d="M3.6 14.6V1.8M3.6 2.6h8.9l-2.1 3 2.1 3H3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    trend: '<path d="M1.8 12.2 6.1 7.9l2.7 2.7 4.7-4.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.9 5.3h4v4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  const icon = (k, size = 16) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true">${ICON[k] || ICON.other}</svg>`;
  const CHECK = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 6.4 4.8 9 9.8 3.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CROSS = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const CHEV_R = '<svg class="row-chev" width="8" height="13" viewBox="0 0 8 13" aria-hidden="true"><path d="M1.5 1.5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // Health-Kachel: oben Kategorie in Kategoriefarbe (rechts grau Zeit/Datum), darunter große Zahl mit kleiner grauer Einheit
  // href: die ganze Kachel ist ein Link (z. B. zur Detailansicht), mit Chevron rechts oben
  const htile = ({ cat = "other", label, time = "", value, sub = "", mini = false, href = "" }) => {
    const tag = href ? "a" : "div";
    return `<${tag} class="${mini ? "mtile" : "card"} kpi c-${cat}${href ? " tile-link" : ""}"${href ? ` href="${href}"` : ""}><div class="label">${icon(cat, 15)}<span class="ht-name">${label}</span>${time ? `<span class="ht-time">${time}</span>` : ""}${href ? CHEV_R : ""}</div><div class="value">${value}</div>${sub ? `<div class="delta">${sub}</div>` : ""}${href ? `<span class="sr-only">, Verlauf und Details öffnen</span>` : ""}</${tag}>`;
  };
  // Zeile einer gruppierten Liste (iOS „inset grouped“): Symbol, Titel + Unterzeile, Wert rechts
  const irow = ({ lead = "", title, sub = "", val = "", cls = "" }) =>
    `<li class="ios-row ${cls}">${lead}<span class="row-main"><span class="row-title">${title}</span>${sub ? `<span class="row-sub">${sub}</span>` : ""}</span>${val !== "" ? `<span class="row-val">${val}</span>` : ""}</li>`;
  const rowIcon = (cat, key) => `<span class="row-ic c-${cat}">${icon(key || cat, 16)}</span>`;   // key: eigenes Symbol (Schritte …)
  // „Heute“, „Gestern“ oder Datum – für die Zeitangabe rechts in Kacheln
  const dayLabel = (iso) => {
    const d = parse(iso), t = nowDate();
    const diff = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / DAY);
    return diff === 0 ? "Heute" : diff === 1 ? "Gestern" : dmS(d);
  };

  /* ---------- Diagramme (js/charts.js): echte Pixelbreite, neu zeichnen bei Größenänderung/Aufklappen ---------- */
  const C = window.Charts;
  // draw(width) schreibt das Diagramm in box; versteckte Diagramme (Breite 0) werden beim Aufklappen nachgeholt
  function mount(box, draw) {
    if (!box) return;
    box._draw = draw; box._w = null;
    paint(box);
    if (RO) RO.observe(box);
  }
  function paint(box, onlyChanged = false) {
    const w = Math.floor(box.clientWidth);
    if (!w || !box._draw) return;
    if (onlyChanged && w === box._w) return;
    box._w = w;
    box._draw(w);
  }
  function redrawCharts(root = document) {
    root.querySelectorAll(".chart").forEach((b) => { if (b._draw) paint(b, true); });
  }
  const RO = typeof ResizeObserver === "function"
    ? new ResizeObserver((entries) => requestAnimationFrame(() => entries.forEach((e) => { if (e.target.isConnected) paint(e.target, true); })))
    : null;
  function noChart(box, text) { if (!box) return; box._draw = null; if (box._head) { box._head.remove(); box._head = null; } box.innerHTML = C.empty(text); }
  /* Health-Kopf über jedem Diagramm: Kernwert groß (SF Pro Rounded), darunter klein der Zeitraum.
     Antippen (iPad) oder Hovern (Maus) auf einen Punkt/Balken: dünne senkrechte Linie, der Wert erscheint oben im Kopf;
     antippen daneben stellt zurück. pick(i): Klick wählt etwas aus (z. B. die Woche im Belastungsdiagramm). */
  const hv = (num, unit) => `${num}${unit ? `<small>${unit}</small>` : ""}`;          // Kernwert mit kleiner Einheit
  const range = (a, b) => `${dmS(a)} – ${dmS(b)}`;
  const mean = (arr) => arr.reduce((x, y) => x + y, 0) / (arr.length || 1);
  const selRows = (rows) => `<div class="ch-rows">${rows.map(([c, label, val]) => `<span><i class="lg lg-dot" style="--c:${c}" aria-hidden="true"></i>${label ? `<span class="sr-only">${label} </span>` : ""}${val}</span>`).join("")}</div>`;
  const headHtml = (d) => `<div class="ch-main"><div class="ch-label">${d.label || "&nbsp;"}</div><div class="ch-value">${d.value}</div><div class="ch-period">${d.period || "&nbsp;"}</div></div>${d.detail ? `<div class="ch-detail">${d.detail}</div>` : ""}`;
  function setHead(box, d, sel) {
    let h = box._head;
    if (!h || !h.isConnected) { h = document.createElement("div"); h.className = "ch-head"; h.setAttribute("aria-live", "polite"); box.before(h); box._head = h; }
    h.classList.toggle("is-sel", !!sel);
    h.innerHTML = headHtml(d);
  }
  const SVGNS = "http://www.w3.org/2000/svg";
  function cursorAt(box, hit) {
    const svg = box.querySelector("svg.cv");
    if (!svg) return;
    svg.querySelectorAll(".cursor, .sel-dot").forEach((e) => e.remove());
    svg.querySelectorAll(".hit.on").forEach((e) => e.classList.remove("on"));
    if (!hit) return;
    hit.classList.add("on");
    const circ = hit.tagName.toLowerCase() === "circle";
    const x = circ ? +hit.getAttribute("cx") : +hit.getAttribute("x") + +hit.getAttribute("width") / 2, xx = String(Math.round(x) + 0.5);
    const first = svg.querySelector(".hit");
    const ln = document.createElementNS(SVGNS, "line");
    [["class", "cursor"], ["x1", xx], ["x2", xx], ["y1", String(+svg.dataset.pt - 8)], ["y2", svg.dataset.pb]].forEach(([k, v]) => ln.setAttribute(k, v));
    svg.insertBefore(ln, first);
    if (circ) {
      const c = document.createElementNS(SVGNS, "circle");
      [["class", "sel-dot"], ["cx", hit.getAttribute("cx")], ["cy", hit.getAttribute("cy")], ["r", "5"]].forEach(([k, v]) => c.setAttribute(k, v));
      svg.insertBefore(c, first);
    }
  }
  let selBox = null;
  function resetSel(box) {
    if (!box) return;
    cursorAt(box, null);
    if (box._summary && box._selI != null) setHead(box, box._summary, false);
    box._selI = null;
    if (selBox === box) selBox = null;
  }
  function bindSel(box, { summary, select, pick }) {
    box._summary = summary; box._select = select; box._pick = pick || null; box._selI = null;
    setHead(box, summary, false);
    if (box._selBound) return;
    box._selBound = true;
    let ptr = "mouse";
    const hitOf = (ev) => (ev.target && ev.target.closest ? ev.target.closest(".hit") : null);
    const choose = (h) => {
      if (selBox && selBox !== box) resetSel(selBox);
      box._selI = +h.dataset.i; selBox = box;
      cursorAt(box, h);
      setHead(box, box._select(box._selI), true);
    };
    box.addEventListener("pointerdown", (ev) => { ptr = ev.pointerType || "mouse"; });
    box.addEventListener("pointermove", (ev) => {
      if (ev.pointerType && ev.pointerType !== "mouse") return;
      const h = hitOf(ev);
      if (h) { if (+h.dataset.i !== box._selI) choose(h); } else if (box._selI != null) resetSel(box);
    });
    box.addEventListener("pointerleave", (ev) => { if (!ev.pointerType || ev.pointerType === "mouse") resetSel(box); });
    box.addEventListener("click", (ev) => {
      const h = hitOf(ev);
      if (!h) return;
      if (box._pick) { box._pick(+h.dataset.i, ev, ptr); return; }
      if (ptr !== "mouse" && +h.dataset.i === box._selI) resetSel(box); else choose(h);
    });
  }
  // Antippen außerhalb eines Diagrammpunkts stellt den Kopf zurück (und schließt das Tooltip der Prognose-Balken)
  document.addEventListener("pointerdown", (ev) => {
    if (ev.target && ev.target.closest && ev.target.closest(".chart .hit")) return;
    hideTip();
    if (selBox) resetSel(selBox);
  }, { passive: true });
  const tickFmt = (ax, unit = "") => (v) => nf(v, C.decimals(ax.step)) + unit;

  // Diagramm in der Detailansicht: Antippen oder Ziehen zeigt den Tageswert oben, Loslassen setzt zurück (wie Health)
  function bindScrub(box, { summary, select }) {
    box._summary = summary; box._select = select; box._selI = null;
    setHead(box, summary, false);
    if (box._scrub) return;
    box._scrub = true;
    let down = false;
    const nearest = (x) => {
      let best = null, bd = Infinity;
      box.querySelectorAll(".hit").forEach((h) => { const r = h.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - x); if (d < bd) { bd = d; best = h; } });
      return best;
    };
    const show = (ev) => {
      const h = nearest(ev.clientX);
      if (!h || +h.dataset.i === box._selI) return;
      box._selI = +h.dataset.i;
      cursorAt(box, h);
      setHead(box, box._select(box._selI), true);
    };
    const reset = () => { if (box._selI == null) return; box._selI = null; cursorAt(box, null); setHead(box, box._summary, false); };
    box.addEventListener("pointerdown", (ev) => { down = true; show(ev); });
    box.addEventListener("pointermove", (ev) => { if (down || ev.pointerType === "mouse") show(ev); });
    box.addEventListener("pointerup", (ev) => { down = false; if (ev.pointerType !== "mouse") reset(); });
    box.addEventListener("pointercancel", () => { down = false; reset(); });
    box.addEventListener("pointerleave", (ev) => { if (ev.pointerType === "mouse") reset(); });
  }

  /* ---------- Hero / Countdown ---------- */
  // Kopf von „Heute“ (Datumszeile, großer Titel, schlanke Infozeile) und Renn-Karte in „Rennvorbereitung“
  const tage = (n) => `${n} ${n === 1 ? "Tag" : "Tage"}`;
  // Tage bis zum Rennen und nächster Termin (season.events mit Datum, js/plan.js): Kopfzeile, Countdown-Karte und Renn-Karte
  function raceCount(now) {
    const left = window.RacePlan.countdown(D.race.date, ymdLocal(now)), over = left.state === "after", days = over ? 0 : left.days;
    const nx = PL && PL.nextEvent ? PL.nextEvent(SEASON, now) : null, cp = currentPhase(now);
    const name = D.race.name.replace(/\s*\d{4}$/, ""), city = name.replace(/^Ironman\s+/i, "");
    const phase = FLEX.active ? `${FLEX.label} bis ${fmtDate(FLEX.until, { day: "numeric", month: "long" })}` : cp ? `Phase ${cp.short}` : "";
    const other = nx && nx.event.type !== "main";
    return {
      left, over, days, nx, name,
      // „Noch X Tage bis … · Y bis Frankfurt“, am Termin „Heute: …“
      line: (nx && nx.today ? [`Heute: ${evShort(nx.event)}`, other ? `${tage(days)} bis ${city}` : ""]
        : over ? [window.RacePlan.afterText(name, left.days)]
        : other ? [`Noch ${tage(nx.days)} bis ${evShort(nx.event)}`, `${days} bis ${city}`]
        : [`Noch ${tage(days)} bis ${city}`, phase]).filter(Boolean).join(" · "),
      sub: over ? window.RacePlan.afterText(name, left.days) : nx && nx.today ? (other ? `Heute: ${evShort(nx.event)}` : "") : other ? `${tage(nx.days)} bis ${evShort(nx.event)}` : phase,
    };
  }
  function hero() {
    const now = nowDate(), rc = raceCount(now);
    const { left, over, days } = rc, weeks = over ? 0 : left.weeks;
    const cp = currentPhase(now);
    const totalDays = Math.round((race - commit) / DAY);
    const dayNo = Math.min(totalDays, Math.max(0, Math.floor((now - commit) / DAY) + 1));
    const pct = Math.round((dayNo / totalDays) * 100);
    $("#todayDate").textContent = fmtDate(now, { weekday: "long", day: "numeric", month: "short" });
    // Satz des Tages aus festen Regeln (js/headline.js), am Wettkampftag der Termin
    const head = window.Headline.headline({ test: CLK.test, rd: readiness(), days: gDays, line: rc.line,
      event: rc.nx && rc.nx.today && rc.nx.event.type !== "camp" ? evShort(rc.nx.event) : null });
    $("#todayTitle").innerHTML = `${esc(head.strong)}${head.rest ? ` <span class="h1-light">${esc(head.rest)}</span>` : ""}`;
    $("#todayLine").textContent = head.sub;
    const note = $("#todayNote");
    note.hidden = !(FLEX.active && FLEX.reentry);
    if (!note.hidden) note.textContent = reentryText(now);
    const loc = D.race.location && D.race.location !== "tbd" ? D.race.location : "";
    $("#raceCard").innerHTML = `
      <h3 class="race-title">${esc(D.race.name)}</h3>
      <p class="race-meta">${fmtDate(race, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${loc ? `<br>${esc(loc)}` : ""}</p>
      <div class="mtiles race-tiles">
        ${htile({ mini: true, cat: "activity", label: "Countdown", value: over ? "vorbei" : `${days}<small>${days === 1 ? "Tag" : "Tage"}</small>`, sub: over ? `seit ${tage(left.days)}` : `${weeks} ${weeks === 1 ? "Woche" : "Wochen"}` })}
        ${htile({ mini: true, cat: "swim", label: "Schwimmen", value: `${nf(D.race.swimKm, 1)}<small>km</small>` })}
        ${htile({ mini: true, cat: "bike", label: "Rad", value: `${nf(D.race.bikeKm)}<small>km</small>` })}
        ${htile({ mini: true, cat: "run", label: "Laufen", value: `${nf(D.race.runKm, 1)}<small>km</small>` })}
      </div>
      <div class="journey">
        <div class="journey-head"><span>Anmeldung ${fmtDate(commit, { day: "2-digit", month: "2-digit", year: "2-digit" })}</span><span><b>Tag ${dayNo}</b> von ${totalDays} (${pct}&nbsp;%)</span><span>Rennen</span></div>
        <div class="ready-track" role="img" aria-label="${pct} % der Vorbereitung vergangen"><div class="ready-fill" style="width:${pct}%;background:var(--accent)"></div></div>
      </div>
      ${cp && cp.focus && cp.focus[0] ? `<p class="race-focus">Fokus aktuell: ${esc(cp.focus[0])}</p>` : ""}`;
  }
  // Wiedereinstieg vorbereiten: Häufigkeiten aus der Wochenvorlage, Stunden und Regeln der nächsten Phase (js/plan.js, weekCounts)
  function reentryText(now) {
    const tg = (n) => `${n} ${n === 1 ? "Tag" : "Tage"}`, head = `Noch ${tg(FLEX.daysLeft)} ${FLEX.label}`;
    const wc = PL && PL.weekCounts && SEASON ? PL.weekCounts(SEASON, ymdLocal(now)) : null;
    if (!wc || wc.current) return `${head}.`;
    const p = wc.phase, arrive = (p.rules || {}).arrivalDays;
    return `${head}: ${p.name} vorbereiten. Ab ${dmS(parse(wc.from))} plant die Seite ${p.hours} pro Woche: ${wc.text.all}.`
      + `${arrive ? ` Die ersten ${tg(arrive)} nur locker ankommen.` : ""}`;
  }
  // Hilfetext Split-Verteilung: Krafteinheiten der Wochenvorlage ab season.weekFrom (js/plan.js, weekCounts)
  function gymPlanText() {
    const wc = PL && PL.weekCounts && SEASON && SEASON.weekFrom ? PL.weekCounts(SEASON, ymdLocal(addDays(parse(SEASON.weekFrom), -1))) : null;
    if (!wc || !wc.strengthBy.length) return "";
    const parts = wc.strengthBy.map(([t, k]) => `${k}× ${t}`);
    return ` Der Plan ab ${dmS(parse(wc.from))} sieht pro Woche ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} und ${parts[parts.length - 1]}` : parts[0]} vor.`;
  }

  // Freie Phase mit Lauf-Anker (phases[].anchor): kein Soll, darum keine roten Punkte und keine Minus-Pfeile
  const freePhase = () => { const cp = currentPhase(nowDate()); return cp && PL && SEASON && PL.runAnchor(SEASON, ymdLocal(nowDate()), []) ? cp : null; };

  /* ---------- KPIs ---------- */
  function kpis() {
    const from = addDays(snapEnd, -28), prevFrom = addDays(snapEnd, -56);
    const cur = inRange(from, snapEnd), prev = inRange(prevFrom, from);
    $("#kpiSub").textContent = `${fmtDate(from)} – ${fmtDate(snap)}, verglichen mit den 4 Wochen davor.`;
    const delta = (a, b, unit, d = 0) => {
      const diff = a - b; if (Math.abs(diff) < 0.05) return "± 0 zur Vorperiode";
      if ((FLEX.active || freePhase()) && diff < 0) return `<span class="neutral-delta">−${nf(Math.abs(diff), d)} ${unit}, ${esc(FLEX.active ? FLEX.label : freePhase().short)} ohne Soll</span>`;
      return `${diff > 0 ? "▲ +" : "▼ −"}${nf(Math.abs(diff), d)} ${unit} zur Vorperiode`;
    };
    const triCats = ["swim", "bike", "run"];
    const triH = (arr) => sum(arr.filter((a) => triCats.includes(a.cat)), (a) => a.sec) / 3600;
    const allH = (arr) => sum(arr, (a) => a.sec) / 3600;
    const km = (arr, c) => sum(ofCat(arr, c), (a) => a.km);
    const n = (arr, c) => ofCat(arr, c).length;
    const ftpTile = testState("ftp");
    const tiles = [
      ["activity", "Triathlon", `${nf(triH(cur) / 4, 1)}<small>h</small>`, `pro Woche<br>${delta(triH(cur) / 4, triH(prev) / 4, "h", 1)}`],
      ["other", "Gesamt", `${nf(allH(cur) / 4, 1)}<small>h</small>`, `pro Woche inkl. Kraft, Wintersport & Klettern<br>${delta(allH(cur) / 4, allH(prev) / 4, "h", 1)}`],
      ["swim", "Schwimmen", `${nf(km(cur, "swim"), 1)}<small>km</small>`, `${n(cur, "swim")} Einheiten<br>${delta(km(cur, "swim"), km(prev, "swim"), "km", 1)}`],
      ["bike", "Rad", `${nf(km(cur, "bike"))}<small>km</small>`, `${n(cur, "bike")} Einheiten<br>${delta(km(cur, "bike"), km(prev, "bike"), "km")}`],
      ["run", "Laufen", `${nf(km(cur, "run"))}<small>km</small>`, `${n(cur, "run")} Einheiten<br>${delta(km(cur, "run"), km(prev, "run"), "km")}`],
      ["strength", "Krafteinheiten", `${n(cur, "strength")}<small>×</small>`, `in 4 Wochen<br>${delta(n(cur, "strength"), n(prev, "strength"), "Einheiten")}`],
      ["bike", "FTP", `${D.zones.ftp}<small>W</small>`, `${nf(D.zones.ftp / D.athlete.weightKg, 2)} W/kg bei ${nf(D.athlete.weightKg, 1)} kg${latestWeight ? " (Garmin)" : ""}${ftpTile.short ? `<br><span class="${ftpTile.state === "ok" ? "" : "tile-warn"}"${ftpTile.text ? ` title="${esc(ftpTile.text)}"` : ""}>${esc(ftpTile.short)}</span>` : ""}`],
      ["activity", "Streak", `${D.athlete.streakWeeks}<small>Wochen</small>`, `seit Anmeldung ${Math.floor((snap - commit) / DAY / 7)} Wochen dabei`],
    ];
    $("#kpis").innerHTML = tiles.map(([cat, label, value, sub]) => htile({ cat, label, value, sub })).join("");
  }

  // Häkchenliste fürs Wochen-Minimum
  const minList = (wk) => `<ul class="ios-list chk">${wk.items.map((x) => irow({
    lead: `<span class="row-check${x.ok ? " ok" : ""}" aria-hidden="true">${x.ok ? CHECK : ""}</span>`,
    title: `${esc(x.label)}<span class="sr-only">${x.ok ? " – erfüllt" : " – offen"}</span>`, val: `<b>${x.have}/${x.need}</b>`, cls: x.ok ? "ok" : "",
  })).join("")}</ul>`;

  /* ---------- Phasen (js/phases.js) ---------- */
  // Feste Liste aus TRAINING.season.phases (Daten genau so). Ohne Liste wie bisher: Montags-Raster, mit Flex-Zeitraum
  // Flex als eigene Phase, danach Wiedereinstieg, Grundlage 2, Aufbau 1, Aufbau 2 bis zum Peak (Wochen: TRAINING.plan)
  const planStart = commit;
  const PH = window.Phases.buildPhases({ race: D.race.date, planStart: D.commitDate, flex: FCFG, plan: window.TRAINING.plan || {}, season: window.TRAINING.season || null });
  const PHASES = PH.phases;
  function currentPhase(d) { return window.Phases.currentPhase(PHASES, d); }
  // Stundenziel als Satz; „frei“ (Reise) = kein Ziel
  const hoursText = (p) => (!p.hours || /^frei$/i.test(p.hours) ? "Ohne Stundenziel" : `Ziel ${p.hours} pro Woche`);
  const HAS_MIN = !!(FX && FX.hasMinimum ? FX.hasMinimum(FCFG) : FCFG.minimum !== null);

  // Zeitstrahl-Layout: Breite proportional zur Dauer, aber jede Phase mindestens TL_MIN px breit
  // (Peak/Taper bleiben lesbar). Ist der Platz zu knapp (Handy), wird der Zeitstrahl breiter und
  // scrollt horizontal; der Heute-Marker wird an den Phasen ausgerichtet.
  const TL_MIN = 66, TL_GAP = 3, TL_MIN_WIDTH = 720;
  // Textbreite in der echten Schrift messen (Canvas), Schätzung als Rückfall
  let measureCtx = null;
  function textWidth(el, text) {
    try {
      measureCtx = measureCtx || document.createElement("canvas").getContext("2d");
      const cs = el && getComputedStyle(el);
      if (measureCtx && cs) { measureCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; return measureCtx.measureText(text).width; }
    } catch (e) { /* ignore */ }
    return text.length * 7.8;
  }
  function layoutTimeline(scrollToToday) {
    const tl = $("#timeline"), wrap = tl && tl.parentElement;
    if (!tl || !wrap || !wrap.clientWidth) return;
    const els = tl.querySelectorAll(".phase");
    // Mindestbreite je Phase nach Länge des Namens (z. B. „Wiedereinstieg“ braucht mehr als „Peak“)
    const mins = PHASES.map((p, i) => Math.max(TL_MIN, Math.ceil(textWidth(els[i] && els[i].querySelector("b"), p.short) + 19)));
    const W = Math.max(wrap.clientWidth - 4, TL_MIN_WIDTH, mins.reduce((a, b) => a + b, 0) + (PHASES.length - 1) * TL_GAP);
    const free = W - (PHASES.length - 1) * TL_GAP, fixed = new Set();
    let widths = [];
    for (let k = 0; k <= PHASES.length; k++) {
      const dur = PHASES.reduce((s, p, i) => s + (fixed.has(i) ? 0 : p.end - p.start), 0);
      const rest = free - [...fixed].reduce((a, i) => a + mins[i], 0);
      widths = PHASES.map((p, i) => (fixed.has(i) ? mins[i] : (rest * (p.end - p.start)) / dur));
      const small = widths.map((w, i) => (w < mins[i] && !fixed.has(i) ? i : -1)).filter((i) => i >= 0);
      if (!small.length) break;
      small.forEach((i) => fixed.add(i));
    }
    const lefts = [];
    widths.reduce((x, w, i) => { lefts[i] = x; els[i].style.flex = `0 0 ${w}px`; return x + w + TL_GAP; }, 0);
    tl.style.width = W + "px";
    const xOf = (d) => {
      const i = Math.max(0, PHASES.findIndex((p) => d < p.end));
      const p = PHASES[i];
      return lefts[i] + Math.min(1, Math.max(0, (d - p.start) / (p.end - p.start))) * widths[i];
    };
    const m = tl.querySelector(".today-marker");
    if (m) m.style.left = xOf(nowDate()) + "px";
    // Termine: Raute (ein Tag) bzw. Strich (mehrere Tage), Beschriftung zentriert, am Rand eingerückt
    tl.querySelectorAll(".ev-marker").forEach((el) => {
      const a = xOf(parse(el.dataset.from)), b = xOf(new Date(addDays(parse(el.dataset.to), 1) - 1));
      el.style.left = a + "px"; el.style.width = Math.max(0, b - a) + "px";
      const lab = el.querySelector("span"), lw = lab.offsetWidth;
      lab.style.left = Math.min(Math.max(0, (a + b) / 2 - lw / 2), W - lw) - a + "px";
    });
    if (scrollToToday && m && W > wrap.clientWidth) wrap.scrollLeft = Math.max(0, xOf(nowDate()) - wrap.clientWidth * 0.35);
  }

  function season() {
    const now = nowDate();
    const total = race - planStart;
    const tl = $("#timeline");
    tl.innerHTML = PHASES.map((p) => {
      const state = now >= p.end ? "done" : now >= p.start ? "current" : "";
      return `<div class="phase ${state}${p.flex ? " flex" : ""}" title="${esc(p.name)}: ${fmtDate(p.start)} – ${fmtDate(addDays(p.end, -1))}"><b>${esc(p.short)}</b><span>${p.hours}</span></div>`;
    }).join("");
    if (now > planStart && now < race) {
      const m = document.createElement("div");
      m.className = "today-marker";
      tl.appendChild(m);
    }
    // Termine mit Datum als kleine Markierung unter den Phasen (die Liste darunter nennt sie mit Countdown)
    const evs = PL && PL.eventList ? PL.eventList(SEASON, now) : [];
    tl.insertAdjacentHTML("beforeend", evs.filter((e) => e.state !== "open").map((e) =>
      `<div class="ev-marker${e.to && e.to !== e.date ? " range" : ""}${e.state === "past" ? " past" : ""}" data-from="${esc(e.date)}" data-to="${esc(e.to || e.date)}" aria-hidden="true"><i></i><span>${esc(e.short || evShort(e))}</span></div>`).join(""));
    layoutTimeline(true);
    const cp = currentPhase(now);
    // Saison-Fehler und Testtage, an denen kein Test stehen kann (js/plan.js, testIssues)
    const tIss = PL && PL.testIssues ? PL.testIssues(SEASON) : [];
    const warnText = [PH.warning && PH.warning.text, tIss.length ? `Testtage in js/data.js (season.tests) prüfen: ${tIss.join("; ")}.` : ""].filter(Boolean).join(" ");
    $("#phaseWarn").hidden = !warnText;
    if (warnText) $("#phaseWarn").textContent = warnText;
    const wk = FLEX.active && FX ? FX.weekMinimum(flexActs, now, FCFG) : null;
    if (wk) {
      const after = currentPhase(addDays(FLEX.until, 1));
      $("#currentPhase").innerHTML = `<div class="card" style="box-shadow:none;background:var(--surface-2);border:0">
        <h3 style="margin-bottom:2px">${esc(FLEX.label)}</h3>
        <div class="muted" style="font-size:15px;line-height:20px;margin-bottom:12px">${FLEX.from ? fmtDate(FLEX.from) + " – " : "bis "}${fmtDate(FLEX.until)}<br>noch ${FLEX.daysLeft} Tage${after ? `, danach ${esc(after.name)}` : ""}</div>
        <div class="mini-title" style="margin-top:0">Wochen-Minimum (diese Woche)</div>
        ${minList(wk)}</div>`;
    } else if (cp) {
      const next = PHASES[PHASES.indexOf(cp) + 1];
      $("#currentPhase").innerHTML = `<div class="card" style="box-shadow:none;background:var(--surface-2);border:0">
        <h3 style="margin-bottom:2px">${esc(cp.name)}</h3>
        <div class="muted" style="font-size:15px;line-height:20px;margin-bottom:12px">${fmtDate(cp.start)} – ${fmtDate(addDays(cp.end, -1))}, ${window.Phases.leftText(cp, now)}${cp.flex && next ? `, danach ${esc(next.name)}` : ""}<br>${hoursText(cp)}${cp.key === "reentry" ? ", Umfang langsam steigern" : ""}</div>
        <ul style="margin:0;padding-left:18px">${cp.focus.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>`;
    } else {
      $("#currentPhase").innerHTML = `<p class="muted">${seasonOver(now) ? "Saison abgeschlossen." : "Außerhalb des Plans."}</p>`;
    }
    // chronologisch; im Tab die aktuelle und die nächsten zwei, alle in der eigenen Ansicht (#plan-phasen)
    const from = Math.max(0, Math.min(PHASES.length - 3, PHASES.findIndex((p) => p.end > now)));
    $("#phaseList").innerHTML = phaseRows(PHASES.slice(from, from + 3), cp, now) + (PHASES.length > 3 ? moreRow("plan-phasen", PHASES.length) : "");
    const evBox = $("#eventList");
    if (evBox) { evBox.innerHTML = eventRows(evs); evBox.hidden = !evs.length; evBox.previousElementSibling.hidden = !evs.length; }
  }
  // Termine: Datum, Name, Countdown; ohne Datum „Datum offen“
  function eventRows(list) {
    const dShort = { day: "2-digit", month: "short" }, dLong = { weekday: "short", day: "2-digit", month: "short", year: "2-digit" };
    return list.map((e) => {
      const st = e.state === "today" ? "cur" : e.state === "past" ? "done" : "future";
      const when = e.state === "open" ? esc(e.when || "noch offen")
        : e.to && e.to !== e.date ? `${fmtDate(parse(e.date), dShort)} – ${fmtDate(parse(e.to), { ...dShort, year: "2-digit" })}` : fmtDate(parse(e.date), dLong);
      const val = e.state === "open" ? "Datum offen" : e.state === "past" ? "vorbei" : e.state === "today" ? "heute" : `in ${e.days} ${e.days === 1 ? "Tag" : "Tagen"}`;
      return irow({ lead: `<span class="row-dot ${st}" aria-hidden="true"></span>`, title: esc(e.name), sub: when, val, cls: st });
    }).join("");
  }
  function phaseRows(list, cp, now) {
    return list.map((p) => {
      const st = p === cp ? "cur" : p.end <= now ? "done" : "future";
      return irow({
        lead: `<span class="row-dot ${st}" aria-hidden="true"></span>`,
        title: `${esc(p.short)}${st === "cur" ? ` <span class="badge accent">aktuell</span>` : ""}`,
        sub: `${fmtDate(p.start, { day: "2-digit", month: "short" })} – ${fmtDate(addDays(p.end, -1), { day: "2-digit", month: "short", year: "2-digit" })}`,
        val: p.hours, cls: st,
      });
    }).join("");
  }
  const renderAllPhases = (body) => { const now = nowDate(); body.innerHTML = `<div class="card list-card"><ul class="ios-list dots phase-rows">${phaseRows(PHASES, currentPhase(now), now)}</ul></div>`; };

  /* ---------- Wochenumfang (gestapelte Balken) ---------- */
  const firstWeek = monday(acts[acts.length - 1].date);
  const weeks = [];
  for (let w = firstWeek; w <= snap; w = addDays(w, 7)) {
    const list = inRange(w, addDays(w, 7));
    const h = (c) => sum(ofCat(list, c), (a) => a.sec) / 3600;
    const flexWeek = inFlex(addDays(w, 3)) || inFlex(w) || inFlex(addDays(w, 6));
    weeks.push({ start: w, swim: h("swim"), bike: h("bike"), run: h("run"), strength: h("strength"), winter: h("winter"), other: h("other"), extra: h("strength") + h("other"),
      flex: flexWeek, min: flexWeek && FX ? FX.weekMinimum(flexActs, w, FCFG) : null });
  }
  let showOther = FLEX.active; // im Flex-Zeitraum Kraft standardmäßig mit anzeigen
  const hasWinter = weeks.some((w) => w.winter > 0);   // eigene Spalte in der Tabelle nur mit Wintersport

  function volumeChart() {
    const keys = showOther ? ["swim", "bike", "run", "winter", "strength", "other"] : ["swim", "bike", "run"];
    const lastW = weeks[weeks.length - 1], curMon = monday(nowDate()).getTime();
    const total = (w) => keys.reduce((a, k) => a + w[k], 0);
    const colors = { swim: "var(--swim)", bike: "var(--bike)", run: "var(--run)", strength: "var(--strength)", winter: "var(--winter)", other: "var(--other)" };
    const labels = { swim: "Schwimmen", bike: "Rad", run: "Laufen", strength: "Kraft", winter: "Wintersport", other: "Sonstiges" };
    // Wintersport in der Legende nur, wenn es ihn gibt
    $("#volLegend").innerHTML = C.legendItems(keys.filter((k) => k !== "winter" || hasWinter).map((k) => ({ label: labels[k], color: colors[k] })));

    const el = $("#volChart");
    const ax = C.zeroAxis(Math.max(...weeks.map(total)));
    const fIdx = weeks.map((w, i) => (w.flex ? i : -1)).filter((i) => i >= 0);
    const aria = `Wochenstunden je Disziplin, ${weeks.length} Wochen, ${lastW && lastW.start.getTime() === curMon ? "diese Woche" : "zuletzt"} ${nf(lastW ? total(lastW) : 0, 1)} h`;
    const summary = { label: "Ø pro Woche", value: hv(nf(mean(weeks.map(total)), 1), "h"), period: range(weeks[0].start, addDays(lastW.start, 6)) };
    const select = (i) => {
      const w = weeks[i];
      return { label: w.flex ? `Woche, ${FLEX_NAME}` : "Woche", value: hv(hm(total(w) * 3600), "h"), period: range(w.start, addDays(w.start, 6)),
        detail: selRows(keys.filter((k) => w[k] > 0).map((k) => [colors[k], labels[k], `${hm(w[k] * 3600)} h`])) + (w.min ? `<div>Minimum ${w.min.items.filter((it) => it.ok).length}/${w.min.items.length}</div>` : "") };
    };
    mount(el, (W) => {
      const narrow = (W - 50) / weeks.length < 26;   // wenig Platz: ✓ / ○ statt „1/2“
      el.innerHTML = C.barChart({
        width: W, height: C.LARGE, aria, y: { ...ax, fmt: tickFmt(ax, " h") },
        groups: fIdx.length ? [{ from: fIdx[0], to: fIdx[fIdx.length - 1], label: FLEX_NAME }] : [],
        bands: weeks.map((w) => ({
          label: dmS(w.start), current: w.start.getTime() === curMon, dim: w.flex,
          stacks: keys.map((k) => ({ v: w[k], color: colors[k] })),
          below: w.flex && w.min ? (w.min.ok ? "✓" : narrow ? "○" : `${w.min.items.filter((it) => it.ok).length}/${w.min.items.length}`) : null,
          belowClass: w.flex && w.min && w.min.ok ? "min-ok" : "tick",
        })),
      });
      bindSel(el, { summary, select });
    });
    // Tabelle
    $("#volTable").innerHTML = `<table><thead><tr><th>Woche ab</th><th class="num">Schwimmen</th><th class="num">Rad</th><th class="num">Laufen</th>${hasWinter ? `<th class="num">Winter&shy;sport</th>` : ""}<th class="num">Kraft & Sonst.</th><th class="num">Tri gesamt</th></tr></thead><tbody>` +
      weeks.slice().reverse().map((w) => `<tr><td>${fmtDate(w.start)}</td><td class="num">${hm(w.swim * 3600)}</td><td class="num">${hm(w.bike * 3600)}</td><td class="num">${hm(w.run * 3600)}</td>${hasWinter ? `<td class="num">${hm(w.winter * 3600)}</td>` : ""}<td class="num">${hm(w.extra * 3600)}</td><td class="num"><b>${hm((w.swim + w.bike + w.run) * 3600)}</b></td></tr>`).join("") + `</tbody></table>`;
  }

  /* ---------- Zeitverlauf mit einer Linie (Disziplinen, Erholung, Prognose) ---------- */
  // pts aufsteigend nach Datum; o = { color, axis, fmt, val, aria, summary, select(p), band, refs, invert, height, emptyText }
  function trendLine(box, pts, o) {
    if (!box) return;
    if (pts.length < 2) { noChart(box, o.emptyText || "Zu wenig Daten."); return; }
    const last = pts[pts.length - 1];
    mount(box, (W) => {
      box.innerHTML = C.lineChart({
        width: W, height: o.height || C.SMALL, aria: o.aria, y: { ...o.axis, fmt: o.fmt, invert: !!o.invert },
        series: [{ pts, color: o.color }], band: o.band, refs: o.refs,
        latest: { d: last.d, v: last.v, label: o.val(last.v) }, hits: pts,
      });
      bindSel(box, { summary: o.summary, select: (i) => o.select(pts[i]) });
    });
  }
  // Wochenbalken einer Sportart (Rad-km)
  function weekBars(box, values, o) {
    const curMon = monday(nowDate()).getTime();
    const ax = C.zeroAxis(Math.max(...values.map((w) => w.v)));
    mount(box, (W) => {
      box.innerHTML = C.barChart({
        width: W, height: C.SMALL, aria: o.aria, y: { ...ax, fmt: tickFmt(ax) },
        bands: values.map((w) => ({ label: dmS(w.d), current: w.d.getTime() === curMon, stacks: [{ v: w.v, color: o.color }] })),
      });
      bindSel(box, { summary: o.summary, select: (i) => o.select(values[i]) });
    });
  }

  /* ---------- Disziplinen ---------- */
  // Anteil der FTP im Ironman-Tempo als Text („68–73 %“, aus prediction.bike.intensityRange)
  const imShare = () => `${((PCFG.bike || {}).intensityRange || []).map((x) => Math.round(x * 100)).sort((a, b) => a - b).join("–")} %`;
  function disciplines() {
    const swims = ofCat(acts, "swim"), bikes = ofCat(acts, "bike"), runs = ofCat(acts, "run");
    const z2b = z2PaceRange();   // grobe Zone-2-Pace [schnell, langsam] aus der Zone-2-Auswertung, sonst null
    const weeksN = weeks.length;
    const stat = (l, v) => `<div class="stat"><small>${l}</small><b>${v}</b></div>`;

    // Schwimmen
    const swimKm = sum(swims, (a) => a.km), swimSec = sum(swims, (a) => a.sec);
    const swimPts = swims.filter((a) => a.km >= 0.9).map((a) => ({ d: a.date, v: a.sec / (a.km * 10), a })).reverse();
    // ohne Einheiten „–“ statt „NaN“ oder „−∞“
    const pace100 = (sec, km) => (km > 0 && isFinite(sec) ? `${mmss(sec / km)}` : "–"), top = (list) => (list.length ? Math.max(...list.map((a) => a.km || 0)) : 0);
    const longestSwim = top(swims);
    // Rad
    const bikeKm = sum(bikes, (a) => a.km), bikeSec = sum(bikes, (a) => a.sec), bikeElev = sum(bikes, (a) => a.elev);
    const indoor = bikes.filter((a) => a.sport === "VirtualRide").length;
    const bikeWeekly = weeks.map((w) => ({ d: w.start, v: sum(ofCat(inRange(w.start, addDays(w.start, 7)), "bike"), (a) => a.km) }));
    // Laufen
    const runKm = sum(runs, (a) => a.km), runSec = sum(runs, (a) => a.sec), runElev = sum(runs, (a) => a.elev);
    const runPts = runs.filter((a) => a.km >= 4 && a.sport === "Run").map((a) => ({ d: a.date, v: a.sec / a.km, a })).reverse();
    const longestRun = top(runs);

    $("#disciplines").innerHTML = `
      <div class="card" id="dSwim">
        <h3><i class="swatch" style="background:var(--swim)"></i>Schwimmen</h3>
        <div class="stats">
          ${stat("Einheiten", swims.length)}${stat("Distanz", nf(swimKm, 1) + " km")}${stat("Zeit", hm(swimSec) + " h")}
          ${stat("Ø Pace", pace100(swimSec, swimKm * 10) + "/100m")}${stat("Beste Pace*", (swimPts.length ? mmss(Math.min(...swimPts.map((p) => p.v))) : "–") + "/100m")}${stat("Längste", nf(longestSwim * 1000) + " m")}
        </div>
        <div class="mini-title">Pace pro Einheit ab 900 m, schneller ist oben</div>
        <div class="chart" id="swimChart"></div>
        <p class="muted" style="font-size:12px;margin:6px 0 0">* nur Einheiten ab 900 m. Ø ${nf(swims.length / weeksN, 1)} Einheiten/Woche.</p>
      </div>
      <div class="card" id="dBike">
        <h3><i class="swatch" style="background:var(--bike)"></i>Rad</h3>
        <div class="stats">
          ${stat("Einheiten", bikes.length)}${stat("Distanz", nf(bikeKm) + " km")}${stat("Zeit", hm(bikeSec) + " h")}
          ${stat("Höhenmeter", nf(bikeElev) + " m")}${stat("Längste", nf(top(bikes)) + " km")}${stat("Indoor", indoor + " / " + bikes.length)}
        </div>
        <div class="mini-title">Kilometer pro Woche</div>
        <div class="chart" id="bikeChart"></div>
        <p class="muted" style="font-size:12px;margin:6px 0 0">FTP ${D.zones.ftp} W${D.zones.im ? `, Ironman-Tempo ${D.zones.im.join("–")} W (${imShare()} der FTP)` : ""}.</p>
      </div>
      <div class="card" id="dRun">
        <h3><i class="swatch" style="background:var(--run)"></i>Laufen</h3>
        <div class="stats">
          ${stat("Einheiten", runs.length)}${stat("Distanz", nf(runKm) + " km")}${stat("Zeit", hm(runSec) + " h")}
          ${stat("Ø Pace", pace100(runSec, runKm) + "/km")}${stat("Längster", nf(longestRun, 1) + " km")}${stat("Höhenmeter", nf(runElev) + " m")}
        </div>
        <div class="mini-title">Pace pro Lauf ab 4 km${z2b ? ", Band = grobe Zone-2-Pace" : ""}</div>
        <div class="chart" id="runChart"></div>
        <p class="muted" style="font-size:12px;margin:6px 0 0">Zone 2: ${D.zones.hr[1][0]}–${D.zones.hr[1][1]} bpm aus deinen HF-Zonen – nach Puls, nicht nach Tempo${z2b ? `; grobe Pace laut Zone-2-Auswertung ca. ${mmss(z2b[0])}–${mmss(z2b[1])} /km (Band im Diagramm)` : ""}.</p>
      </div>`;

    if (swimPts.length) trendLine($("#swimChart"), swimPts, {
      color: "var(--swim)", axis: C.paceAxis(swimPts.map((p) => p.v)), invert: true, fmt: mmss, val: mmss,
      aria: `Schwimm-Pace pro Einheit ab 900 m, ${swimPts.length} Einheiten, zuletzt ${mmss(swimPts[swimPts.length - 1].v)} pro 100 m`,
      summary: { label: "Ø Pace", value: hv(mmss(mean(swimPts.map((p) => p.v))), "/100 m"), period: range(swimPts[0].d, swimPts[swimPts.length - 1].d) },
      select: (p) => ({ label: "Pace", value: hv(mmss(p.v), "/100 m"), period: tipDay(p.d), detail: `${esc(p.a.name)}<br>${nf(p.a.km * 1000)} m in ${hm(p.a.sec)} h` }),
    }); else noChart($("#swimChart"), "Noch keine Einheit ab 900 m.");
    const lastBike = bikeWeekly[bikeWeekly.length - 1];
    weekBars($("#bikeChart"), bikeWeekly, {
      color: "var(--bike)", aria: `Rad-Kilometer pro Woche, ${bikeWeekly.length} Wochen, zuletzt ${nf(lastBike ? lastBike.v : 0)} km`,
      summary: { label: "Ø pro Woche", value: hv(nf(mean(bikeWeekly.map((w) => w.v))), "km"), period: range(bikeWeekly[0].d, addDays(bikeWeekly[bikeWeekly.length - 1].d, 6)) },
      select: (w) => ({ label: "Woche", value: hv(nf(w.v), "km"), period: range(w.d, addDays(w.d, 6)) }),
    });
    if (runPts.length) trendLine($("#runChart"), runPts, {
      color: "var(--run)", axis: C.paceAxis(runPts.map((p) => p.v), { include: z2b || [] }), invert: true, fmt: mmss, val: mmss,
      band: z2b ? { from: z2b[0], to: z2b[1], color: "var(--run)" } : null,
      aria: `Lauf-Pace pro Lauf ab 4 km, ${runPts.length} Läufe, zuletzt ${mmss(runPts[runPts.length - 1].v)} pro km`,
      summary: { label: "Ø Pace", value: hv(mmss(mean(runPts.map((p) => p.v))), "/km"), period: range(runPts[0].d, runPts[runPts.length - 1].d) },
      select: (p) => ({ label: "Pace", value: hv(mmss(p.v), "/km"), period: tipDay(p.d), detail: `${esc(p.a.name)}<br>${nf(p.a.km, 1)} km, ${p.a.elev} hm` }),
    }); else noChart($("#runChart"), "Noch kein Lauf ab 4 km.");
  }

  /* ---------- Rennvorbereitung ---------- */
  function raceReady() {
    const top = (c) => Math.max(0, ...ofCat(acts, c).map((a) => a.km || 0));
    const rows = [["swim", "Schwimmen", top("swim"), D.race.swimKm], ["bike", "Rad", top("bike"), D.race.bikeKm], ["run", "Laufen", top("run"), D.race.runKm]];
    $("#readiness").innerHTML = rows.map(([k, l, best, goal]) => {
      const pct = Math.min(100, (best / goal) * 100);
      return `<div class="ready-row"><span>${l}</span><div class="ready-track" role="img" aria-label="${l}: ${Math.round((best / goal) * 100)} %"><div class="ready-fill" style="width:${pct}%;background:var(--${k})"></div></div><span class="num">${nf(best, 1)} / ${nf(goal, 1)} km <b>(${Math.round((best / goal) * 100)}&nbsp;%)</b></span></div>`;
    }).join("");

    predictionCard();
  }

  /* ---------- Ziel vs. Prognose ---------- */
  const fmtDelta = (d) => { const a = Math.abs(Math.round(d)); return (d > 0 ? "+" : d < 0 ? "−" : "±") + (a >= 3600 ? hms(a) : mmss(a)); };
  const CONF = { hoch: "good", mittel: "neutral", niedrig: "warn" };
  const goalSec = () => ["swim", "t1", "bike", "t2", "run"].reduce((a, k) => a + toSec(D.goals[k]), 0);   // Zielzeit gesamt
  let PRED = null;
  const asOf = TEST_DAY && TEST_DAY < S.snapshotDate ? TEST_DAY : S.snapshotDate;   // Testansicht in der Vergangenheit
  // Prognose einmal rechnen: „Heute“ zeigt sie vor der großen Karte im Tab Plan
  function prediction() {
    if (PRED || typeof window.predictRace !== "function" || !window.TRAINING.prediction) return PRED;
    return (PRED = window.predictRace({ strava: S, garmin: GARMIN, asOf }, window.TRAINING.prediction));
  }

  function predictionCard() {
    const card = $("#predCard");
    const p = prediction();
    if (!p) { card.hidden = true; return; }
    const g = D.goals, swimM = D.race.swimKm * 1000, bikeKm = D.race.bikeKm, runKm = window.TRAINING.prediction.run.distanceKm;
    const legs = [
      { key: "swim", label: "Schwimmen", color: "var(--swim)", goal: toSec(g.swim), pred: p.swim, unit: (t) => `${mmss(t / (swimM / 100))} /100 m` },
      { key: "t1", label: "T1", color: "var(--other)", goal: toSec(g.t1), pred: p.t1, unit: () => "Wechsel" },
      { key: "bike", label: "Rad", color: "var(--bike)", goal: toSec(g.bike), pred: p.bike, unit: (t) => `${nf(bikeKm / (t / 3600), 1)} km/h` },
      { key: "t2", label: "T2", color: "var(--other)", goal: toSec(g.t2), pred: p.t2, unit: () => "Wechsel" },
      { key: "run", label: "Laufen", color: "var(--run)", goal: toSec(g.run), pred: p.run, unit: (t) => `${mmss(t / runKm)} /km` },
    ];
    const goalTotal = sum(legs, (l) => l.goal);
    $("#predAsOf").textContent = `Wenn heute Renntag wäre, Stand ${fmtDate(parse(p.asOf))}`;

    // Zwei gestapelte Balken auf derselben Zeitskala
    const max = Math.max(goalTotal, p.total.conservative, p.subTarget) * 1.03;
    const pct = (t) => (t / max) * 100;
    const bar = (label, total, key, range) => `
      <div class="pbar-row">
        <div class="pbar-label">${label}<b>${hm(total)}</b></div>
        <div class="pbar-track">
          <div class="pbar" style="width:${pct(total)}%">${legs.map((l) => { const t = key === "goal" ? l.goal : l.pred.realistic; return `<div class="pseg" data-k="${l.key}" data-t="${t}" style="flex:${t};background:${l.color}"></div>`; }).join("")}</div>
          ${range ? `<div class="prange" style="left:${pct(range[0])}%;width:${pct(range[1] - range[0])}%" title="Spanne ${hm(range[0])}–${hm(range[1])}"></div>` : ""}
        </div>
      </div>`;
    const ticks = [];
    for (let h = 0; h * 3600 <= max; h += 2) if (Math.abs(h * 3600 - p.subTarget) > 1800) ticks.push(`<span style="left:${pct(h * 3600)}%">${h} h</span>`);
    $("#predBars").innerHTML = `
      <div class="pbars">
        ${bar("Ziel", goalTotal, "goal")}
        ${bar("Prognose", p.total.realistic, "pred", [p.total.optimistic, p.total.conservative])}
        <div class="pbar-axis"><div class="pbar-label"></div><div class="pbar-ticks">${ticks.join("")}<span class="sub-mark" style="left:${pct(p.subTarget)}%">Sub-12</span></div></div>
        <div class="sub-line" style="--x:${pct(p.subTarget)}"></div>
      </div>
      <div class="legend" style="margin:6px 0 4px">${legs.filter((l) => l.key !== "t2").map((l) => `<span><i class="swatch" style="background:${l.color}"></i>${l.key === "t1" ? "Wechsel" : l.label}</span>`).join("")}<span><i class="swatch" style="background:var(--text-3);height:3px;border-radius:2px"></i>Spanne der Prognose</span></div>`;
    $("#predBars").querySelectorAll(".pseg").forEach((el) => {
      const l = legs.find((x) => x.key === el.dataset.k);
      el.addEventListener("mousemove", (ev) => showTip(`${tRow(l.color, l.label, hms(+el.dataset.t))}`, ev));
      el.addEventListener("mouseleave", hideTip);
    });

    // Tabelle Disziplin · Ziel · Prognose · Δ
    const deltaCell = (pred, goal) => `<td class="num delta ${pred <= goal ? "good" : "warn"}" data-label="Δ">${fmtDelta(pred - goal)}</td>`;
    const rows = legs.map((l) => {
      const r = l.pred, isT = l.key === "t1" || l.key === "t2";
      const main = `<tr class="${isT ? "t-row-small" : ""}">
        <td><span class="disc"><i class="swatch" style="background:${l.color}"></i>${l.label}</span>${isT ? "" : `<span class="badge ${CONF[r.confidence]}">Vertrauen ${r.confidence}</span>`}</td>
        <td class="num" data-label="Ziel">${hms(l.goal)}${isT ? "" : `<div class="sub">${l.unit(l.goal)}</div>`}</td>
        <td class="num" data-label="Prognose"><b>${hms(r.realistic)}</b>${isT ? "" : `<div class="sub">${l.unit(r.realistic)}</div><div class="sub">Spanne ${hm(r.optimistic)}–${hm(r.conservative)}</div>`}</td>
        ${deltaCell(r.realistic, l.goal)}
      </tr>`;
      const calc = isT ? "" : `<tr class="calc-row"><td colspan="4"><details><summary>Wie berechnet?</summary><ul>${r.inputs.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></details></td></tr>`;
      return main + calc;
    }).join("");
    // Sub-12 ehrlich (js/prediction.js, subState): Haken nur, wenn die ganze Spanne darunter liegt
    const subChip = `<span class="badge ${p.sub.cls}">${esc(p.sub.text)}</span>`;
    $("#predTable").innerHTML = `<thead><tr><th>Disziplin</th><th class="num">Ziel</th><th class="num">Prognose</th><th class="num">Δ</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr>
        <td><b>Gesamt</b> ${subChip}</td>
        <td class="num" data-label="Ziel"><b>${hms(goalTotal)}</b>${goalTotal <= p.subTarget ? `<div class="sub">Ziel ist Sub-12</div>` : ""}</td>
        <td class="num" data-label="Prognose"><b>${hms(p.total.realistic)}</b><div class="sub">Spanne ${hm(p.total.optimistic)}–${hm(p.total.conservative)}</div></td>
        ${deltaCell(p.total.realistic, goalTotal)}
      </tr></tfoot>`;
    $("#predNeed").innerHTML = needHtml({ strava: S, garmin: GARMIN, asOf }, g);
    const notes = [];
    // Stand von FTP und CSS zum Datum der Prognose (wie die Zahlen oben)
    const ftpUsed = { ftp: p.inputs.ftp, date: p.inputs.ftpDate || null, source: p.inputs.ftpSource };
    [testState("ftp", ftpUsed, p.asOf).text, testState("css", p.swim.test || null, p.asOf).text].filter(Boolean).forEach((t) => notes.push(`⚠️ ${esc(t)}`));
    if (p.bike.note) notes.push(`⚠️ ${esc(p.bike.note)}`);
    p.warnings.forEach((w) => notes.push(`⚠️ ${esc(w)}`));
    $("#predNotes").innerHTML = notes.map((n) => `<div>${n}</div>`).join("");
    $("#predNotes").hidden = !notes.length;
  }

  // Zielzeit auf dem Rad in Watt von heute: { need (FTP), watt, share (Anteil deiner FTP), max (obere Grenze fürs Rennen) }
  function bikeGoal(n = PR && PR.goalNeeds ? PR.goalNeeds({ strava: S, garmin: GARMIN, asOf: S.snapshotDate }, PCFG, D.goals) : null) {
    if (!n || !D.zones.im) return null;
    const im = PCFG.bike.intensity;
    return { need: n.bike.need, watt: Math.round(n.bike.need * im), share: n.bike.need * im / n.bike.now, max: Math.max(...D.zones.im) };
  }

  // „Was dein Ziel braucht“: dasselbe Modell rückwärts (js/prediction.js, goalNeeds), dazu was ein Schritt bringt (levers)
  function needHtml(data, goals) {
    if (!PR || !PR.goalNeeds) return "";
    const n = PR.goalNeeds(data, PCFG, goals);
    const state = (ok, gap) => (ok ? `<small class="due-ok">✓ reicht</small>` : `<small class="tile-warn">${gap}</small>`);
    const cssTest = testState("css", null, data.asOf);
    const row = (cat, need, goal, now, sub, extra = "") => irow({ lead: rowIcon(cat), title: need, sub: `für ${CATS[cat].label} in ${hm(goal)} h${extra}`, val: `<b>${now}</b>${sub}` });
    const rows = [
      row("swim", `CSS ${mmss(n.swim.need)} /100&nbsp;m`, n.swim.goal, n.swim.now == null ? "offen" : mmss(n.swim.now),
        n.swim.now == null ? `<small>${esc((cssTest.short || "kein CSS-Test").replace("Test geplant ", "Test "))}</small>` : state(n.swim.ok, `${Math.ceil(n.swim.now - n.swim.need)} s zu langsam`)),
      row("bike", `FTP ${Math.round(n.bike.need)} W`, n.bike.goal, `${n.bike.now} W`, state(n.bike.ok, `${Math.round(n.bike.need - n.bike.now)} W fehlen`)),
      row("run", `${n.run.km} km in ${mmss(n.run.need)}`, n.run.goal, mmss(n.run.now), state(n.run.ok, `${mmss(n.run.now - n.run.need)} zu langsam`), n.run.date ? `, Bestzeit vom ${fmtDate(parse(n.run.date), { day: "2-digit", month: "2-digit", year: "2-digit" })}` : ""),
    ];
    // Wer die Rad-Zielzeit fahren will, obwohl die FTP dafür nicht reicht, fährt zu hart für den Marathon danach
    const b = bikeGoal(n), tooHard = b && b.watt > b.max;
    const how = RPC && RPC.powerMeter ? `nach Watt fahren (${D.zones.im ? D.zones.im.join("–") : ""} W)` : `nach Puls in Zone 2 fahren (${PL.fill("{hr2}", D.zones)}${D.zones.im ? `, etwa ${D.zones.im.join("–")} W` : ""})`;
    const lev = PR.levers(data, PCFG).map((x) => `${esc(x.text).replace(" /100 m", "&nbsp;/100&nbsp;m")} rund ${Math.round(x.sec / 60)}&nbsp;min`);
    return `<p class="mini-title">Was dein Ziel braucht ${infoBtn("need", "Was dein Ziel braucht")}</p>
      <ul class="ios-list ic">${rows.join("")}</ul>
      ${tooHard ? `<p class="lift-note">Am Renntag ${how}, nicht nach der Zielzeit. ${hm(n.bike.goal)} h wären heute ${b.watt} W, also ${Math.round(b.share * 100)} % deiner FTP: zu viel für den Marathon danach.${n.bike.ride && n.bike.ride.kmh < n.bike.kmh ? ` Zum Vergleich: Dein Ziel sind ${nf(n.bike.kmh, 1)} km/h, deine beste Fahrt ab ${PCFG.bike.compare.minKm} km hatte ${nf(n.bike.ride.kmh, 1)} km/h (${fmtDate(parse(n.bike.ride.date), { day: "2-digit", month: "2-digit" })}).` : ""}</p>` : ""}
      <p class="ring-note">Das bringt laut Modell Zeit: ${lev.join(", ")}.</p>`;
  }

  /* ---------- Prognose-Verlauf (data/prediction-history.json) ---------- */
  function predictionHistory() {
    const box = $("#predHistory");
    const goalTotal = goalSec();
    fetch(`data/prediction-history.json?v=${window.__v || Date.now()}`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((hist) => {
        const pts = PR.withToday(hist, TEST_DAY ? null : PRED, ymdLocal(nowDate())).map((e) => ({ d: parse(e.date), v: e.total, e }));
        const note = PCFG.historyNote, nb = $("#predHistoryNote");   // Erklärung zu einem Sprung im Verlauf (js/data.js)
        if (nb && note) { nb.textContent = note.text; nb.hidden = ymdLocal(nowDate()) > note.until; }
        if (pts.length < 2) {
          noChart(box, `Der Verlauf startet mit dem ${pts[0] ? fmtDate(pts[0].d) : "nächsten Sync"} (Prognose ${pts[0] ? hm(pts[0].v) : "–"} h). Ab dem zweiten Tag siehst du hier, wie sich die Prognose entwickelt.`);
          return;
        }
        pts.sort((a, b) => a.d - b.d);
        const sub = PRED ? PRED.subTarget : 43200, last = pts[pts.length - 1];
        const refs = Math.abs(goalTotal - sub) < 60 ? [{ v: goalTotal, label: "Ziel = Sub-12" }] : [{ v: sub, label: "Sub-12" }, { v: goalTotal, label: "Ziel" }];
        trendLine(box, pts, {
          color: "var(--text-2)", axis: C.durationAxis(pts.map((p) => p.v), { include: [goalTotal, sub] }), invert: true, fmt: hm, val: hm, refs,
          aria: `Verlauf der Gesamtprognose seit ${fmtDate(pts[0].d)}, aktuell ${hm(last.v)} h, Ziel ${hm(goalTotal)} h`,
          summary: { label: "Aktuell", value: hv(hm(last.v), "h"), period: `Ziel ${hm(goalTotal)} h, seit ${dmS(pts[0].d)}` },
          select: (p) => ({ label: "Prognose", value: hv(hms(p.v), "h"), period: tipDay(p.d), detail: selRows([["var(--swim)", "Schwimmen", `Schwimmen ${hm(p.e.swim)}`], ["var(--bike)", "Rad", `Rad ${hm(p.e.bike)}`], ["var(--run)", "Laufen", `Laufen ${hm(p.e.run)}`]]) }),
        });
      })
      .catch(() => { noChart(box, "Verlauf nicht verfügbar (nur auf der veröffentlichten Seite)."); });
  }


  /* ---------- Zone-2-Entwicklung (data/z2-metrics.json, js/z2.js) ---------- */
  const ZCOL = ["20%", "36%", "52%", "68%", "84%"].map((p) => `color-mix(in srgb, var(--text) ${p}, var(--surface))`);   // Z1 hell → Z5 dunkel
  const STATUS_COL = { good: "var(--good)", warn: "var(--warn)", bad: "var(--bad)" };
  const STATUS_TXT = { good: "grün", warn: "gelb", bad: "rot" };
  const SRC_TXT = { strap: "Brustgurt", wrist: "Uhr (optisch)", unknown: "Pulsmesser unbekannt" };
  let Z2DATA = null, HRSRC = null;

  function zone2() {
    const cfg = window.TRAINING.z2, Z = window.Z2;
    if (!cfg || !Z) { $("#zone2").hidden = true; return; }
    const get = (f) => fetch(`${f}?v=${window.__v || Date.now()}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
    Promise.all([get("data/z2-metrics.json"), get("data/hr-sources.json").catch(() => null)])
      .then(([db, src]) => { Z2DATA = db; HRSRC = src; renderZone2(); insights(); disciplines(); if (FLEX.active) today(); z2Detail(); })
      .catch(() => {
        Z2FAIL = true; z2Detail(); insights();
        $("#z2Tiles").innerHTML = `<p class="muted">Zone-2-Daten nicht verfügbar (nur auf der veröffentlichten Seite).</p>`;
      });
  }

  // Offene Zone-2-Detailansicht neu zeichnen, sobald die Daten da sind (z. B. Direktlink #erholung-z2pace)
  const z2Detail = () => { const m = md.key && MX.byKey[md.key]; if (m && /^z2/.test(m.source || "")) renderMetric(); };
  function renderZone2() {
    const cfg = window.TRAINING.z2, Z = window.Z2, hrZ = D.zones.hr;
    const all = Z2DATA.activities.filter((r) => r.kind && !ignored(r));   // ohne Zwift im Flex-Zeitraum
    // Pulsmesser je Einheit: #gurt/#uhr-Markierung vor Garmin-Sensorliste (Start ±3 min)
    const srcs = (HRSRC && HRSRC.activities) || [];
    const mins = (iso) => Date.parse(String(iso).slice(0, 16) + ":00Z") / 60000;
    for (const r of all) {
      if (r.hrTag) { r.hrSrc = r.hrTag; r.hrSrcFrom = "Markierung"; continue; }
      const t = mins(r.date);
      // Kandidaten ±3 min; parallele Garmin-Aufzeichnung (z. B. Uhr neben Zwift) hat Vorrang vor „unbekannt“
      const cand = srcs.filter((x) => Math.abs(mins(x.start) - t) <= 3 && (r.kind === "run") === /run/.test(x.type));
      const m = cand.find((x) => x.source !== "unknown") || cand[0];
      r.hrSrc = m ? m.source : "unknown"; r.hrSrcFrom = m ? "Garmin" : null;
    }
    const strapOnly = (cfg.hrSource || {}).mode === "strapOnly";
    const recs = strapOnly ? all.filter((r) => r.hrSrc === "strap") : all;
    const lastDate = all.reduce((m, r) => (r.date > m ? r.date : m), "").slice(0, 10);
    const asOf = [S.snapshotDate, lastDate].sort().pop();
    const runBand = cfg.run.hrBand, rideBand = cfg.ride.hrBand;
    const runMid = Math.round((runBand[0] + runBand[1]) / 2), rideMid = Math.round((rideBand[0] + rideBand[1]) / 2);
    const pace = Z.paceSeries(recs), wIn = Z.wattSeries(recs, true), wOut = Z.wattSeries(recs, false);
    const decRuns = Z.decouplingSeries(recs, "run");
    const kP = Z.kpi(pace, asOf, cfg.windowDays, cfg.minPoints), kW = Z.kpi(wIn, asOf, cfg.windowDays, cfg.minPoints);
    const lastOf = (pts) => pts.slice().sort((a, b) => a.date.localeCompare(b.date)).pop();
    // Kacheln öffnen die Detailansicht (#erholung-z2pace …); die Diagramme leben dort
    const TILE_KEY = { Pace: "z2pace", Watt: "z2watts", Entkopplung: "z2dec", Anteil: "z2zones" };
    const tile = (label, value, sub, badge) => { const m = MX && MX.byKey[TILE_KEY[label.split(" ")[0]]];
      return htile({ cat: m ? m.cat : "heart", label, value: value.replace(/ <small>/g, "<small>"), sub: `${badge || ""}${sub}`, href: m ? `#${metricHash(m)}` : "" }); };
    const few = (n, what) => `noch zu wenig Daten (${n} ${n === 1 ? what[0] : what[1]} in 4 Wochen, mind. ${cfg.minPoints})`;

    // Kachel 1: Pace @ HF
    const lp = lastOf(pace);
    const t1 = kP.enough
      ? tile(`Pace bei ${runMid} bpm`, `${mmss(kP.value)} <small>/km</small>`, kP.delta != null ? `${kP.delta < 0 ? "▼" : kP.delta > 0 ? "▲" : "±"} ${mmss(Math.abs(kP.delta))} ${kP.delta <= 0 ? "schneller" : "langsamer"} als die 4 Wochen davor` : `Median aus ${kP.n} Läufen`)
      : tile(`Pace bei ${runMid} bpm`, "–", `${few(kP.n, ["Lauf", "Läufe"])}${lp ? `<br>zuletzt ${mmss(lp.v)} /km am ${fmtDate(parse(lp.date), { day: "2-digit", month: "2-digit" })}` : ""}`);
    // Kachel 2: Watt @ HF (Indoor)
    const lw = lastOf(wIn);
    const t2 = kW.enough
      ? tile(`Watt bei ${rideMid} bpm`, `${nf(kW.value)} <small>W</small>`, kW.delta != null ? `${kW.delta > 0 ? "▲ +" : kW.delta < 0 ? "▼ −" : "± "}${nf(Math.abs(kW.delta))} W zu den 4 Wochen davor` : `Median aus ${kW.n} Fahrten`)
      : tile(`Watt bei ${rideMid} bpm`, "–", `${few(kW.n, ["Fahrt", "Fahrten"])}${lw ? `<br>zuletzt ${lw.v} W am ${fmtDate(parse(lw.date), { day: "2-digit", month: "2-digit" })}` : ""}`);
    // Kachel 3: Ø Entkopplung lange Läufe
    const since = parse(asOf).getTime() - cfg.longRunWindowDays * DAY;
    const decRecent = decRuns.filter((p) => parse(p.date).getTime() > since);
    let t3;
    if (decRecent.length) {
      const avg = decRecent.reduce((a, p) => a + p.v, 0) / decRecent.length, st = Z.ampel(avg, cfg.decoupling.thresholds);
      t3 = tile("Entkopplung", `${nf(avg, 1)} <small>%</small>`, `${decRecent.length} Lauf${decRecent.length > 1 ? "e" : ""} ≥ 60 min, letzte 8 Wochen`, `<span class="badge ${st}" style="margin-right:6px">${st === "good" ? "✓ unter 5 %" : st === "warn" ? "5–10 %" : "über 10 %"}</span>`);
    } else t3 = tile("Entkopplung", "–", "noch keine ruhigen Läufe ≥ 60 min in den letzten 8 Wochen");
    // Kachel 4: Anteil Z1–2
    const sh = Z.zoneShare(all, asOf, cfg.windowDays, [0, 1]), sh3 = Z.zoneShare(all, asOf, cfg.windowDays, [2]);
    const t4 = sh ? tile("Anteil Z1–2", `${Math.round(sh.share * 100)} <small>%</small>`, `Z3 ${Math.round((sh3 ? sh3.share : 0) * 100)} %, Z4–5 ${Math.round((1 - sh.share - (sh3 ? sh3.share : 0)) * 100)} %<br>${hm(sh.totalSec)} h Lauf & Rad in 4 Wochen, Richtwert ~80&nbsp;%`)
      : tile("Anteil Z1–2", "–", "keine Einheiten mit Herzfrequenz");
    $("#z2Tiles").innerHTML = t1 + t2 + t3 + t4;
    // Puls-Zonen in js/data.js geändert, die gespeicherten Zeiten je Zone rechnen noch mit den alten (scripts/process_streams.js)
    const oldZones = !!(Z2DATA.zones && JSON.stringify(Z2DATA.zones) !== JSON.stringify(window.TRAINING.zones.hr));
    $("#z2Warn").hidden = !oldZones;
    if (oldZones) $("#z2Warn").textContent = `Die Puls-Zonen sind neu, ältere Einheiten rechnen noch mit den alten (Zone 2 früher ${Z2DATA.zones[1].join("–")} bpm). Sag Claude Code: „Zone-2-Daten mit den neuen Zonen neu berechnen“.`;

    $("#z2Asof").textContent = `${all.length} Läufe & Fahrten seit ${fmtDate(parse(all[0].date))}, Stand ${fmtDate(parse(asOf))}${strapOnly ? ". Nur Brustgurt-Einheiten gewertet." : ""}. Tippe auf eine Kachel für Verlauf und Details.`;
    const withHr = all.filter((r) => r.hasHr), cnt = (k) => withHr.filter((r) => r.hrSrc === k).length;
    const srcTxt = `Pulsmesser erkannt: ${cnt("strap")} × Brustgurt, ${cnt("wrist")} × Uhr, ${cnt("unknown")} × unbekannt (von ${withHr.length} Einheiten mit Puls). ${HRSRC && HRSRC.updated ? `Garmin-Sensordaten Stand ${new Date(HRSRC.updated).toLocaleDateString("de-DE")}.` : "Noch keine Garmin-Sensordaten, der nächste Garmin-Lauf holt sie."}`;
    // für die Detailansichten und das Highlight „Zone 2“ unter „Wo du gerade stehst“
    Z2S = { recs, all, runMid, rideMid, runBand, rideBand, srcTxt, share: sh ? sh.share : null, summary: Z.summary(recs, asOf, cfg, hrZ) };
  }
  // Tooltip-Zeilen einer Zone-2-Einheit (Name, Strecke, Zeit im Band, Pulsmesser)
  const recNote = (p) => `${esc(p.rec.name)}<br>${nf(p.rec.km, 1)} km in ${hm(p.rec.sec)} h${p.rec.pace ? `, ${Math.round(p.rec.pace.bandSec / 60)} min im Band` : p.rec.watts ? `, ${Math.round(p.rec.watts.bandSec / 60)} min im Band` : ""}<br>${SRC_TXT[p.rec.hrSrc] || SRC_TXT.unknown}${p.rec.hrSrcFrom ? ` (${p.rec.hrSrcFrom})` : ""}${p.gap ? ", steigungsbereinigt (GAP)" : ""}`;

  const DEC_BAR = "color-mix(in srgb, var(--text) 30%, var(--surface))";   // neutral, Ampel nur als Punkt

  /* ---------- Hilfetexte hinter ⓘ: kleiner Knopf neben der Überschrift, öffnet ein kurzes Blatt ---------- */
  const INFO_ICON = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="6.2" r="1.15" fill="currentColor"/><path d="M10 9.1v5.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const infoBtn = (key, title) => `<button type="button" class="info-btn" data-info="${key}" aria-label="Info: ${esc(title)}" aria-haspopup="dialog">${INFO_ICON}</button>`;
  // Texte für Karten, die per JS gezeichnet werden; Abschnitts-Untertitel holt setupHelp() direkt aus der Seite
  const HELP = {
    gymSplit: { title: "Split-Verteilung", html: () => `Gezählt werden die Krafteinheiten der letzten 4 Wochen: Oberkörper (dazu zählen auch ältere Push- und Pull-Einheiten), Legs und ohne Split.${gymPlanText()} „Legs kommen zu kurz“ erscheint, wenn es in den 4 Wochen weniger Legs als Oberkörper waren. „Ohne Split“: Titel ohne Oberkörper, Legs, Push oder Pull, z. B. „Gym Bali“. Quelle: der Titel in Garmin Connect, sonst der Name in Strava.` },
    need: { title: "Was dein Ziel braucht", html: () => `<p>Die Prognose rückwärts gerechnet: Mit genau diesem Wert käme deine Zielzeit heraus. Rechts steht dein Wert von heute.</p><p>CSS ist dein Schwimmtempo an der Dauergrenze, gemessen im CSS-Test. FTP ist die Leistung, die du rund eine Stunde halten kannst, gemessen im FTP-Test. Beim Laufen zählt deine Bestzeit über ${PCFG.run && PCFG.run.reference === "5k" ? 5 : 10} km.</p><p>Beim Rad rechnet das Modell mit ${Math.round(((PCFG.bike || {}).intensity || 0) * 100)} % deiner FTP. Die Zielzeiten stehen in js/data.js (goals); passt ein Ziel nicht zu deinen Werten, sag Claude Code die neue Zielzeit.</p>` },
    load: { title: "Belastung (Garmin)", html: () => "Garmin berechnet die Trainingsbelastung jeder Einheit aus dem Puls. Krafttraining wird dabei nur schwach abgebildet. Akut = letzte 7 Tage, chronisch = 28 Tage; liegt akut deutlich über chronisch, steigt das Überlastungsrisiko." },
  };
  function setupHelp() {
    // Untertitel von Abschnitten (auch solche, die das JS später füllt) wandern hinter ein ⓘ neben der Überschrift
    document.querySelectorAll("main .section-sub").forEach((sub, i) => {
      const sec = sub.closest("section");
      const h2 = sec && sec.querySelector("h2");
      if (!h2 || sub.dataset.helpReady) return;
      sub.dataset.helpReady = "1";
      if (!sub.id) sub.id = `help-${sec.id || i}`;
      sub.hidden = true;
      if (sub.closest(".card") || sub.dataset.title) return;   // Karten-Hilfen haben ihren eigenen Platz (.info-slot)
      const title = (h2.querySelector(".sec-title") || h2).textContent.trim();
      HELP[sub.id] = { title, el: sub };
      const head = h2.closest(".sec-head");
      if (head) h2.insertAdjacentHTML("afterend", infoBtn(sub.id, title));
      else h2.insertAdjacentHTML("beforeend", ` ${infoBtn(sub.id, title)}`);
    });
    // Hilfen in Karten: <span class="info-slot" data-info-src="ID"> neben der Kartenüberschrift
    document.querySelectorAll(".info-slot[data-info-src]").forEach((slot) => {
      const src = document.getElementById(slot.dataset.infoSrc);
      if (!src) return;
      src.hidden = true;
      HELP[src.id] = { title: src.dataset.title || "Info", el: src };
      slot.outerHTML = infoBtn(src.id, HELP[src.id].title);
    });
  }
  document.addEventListener("click", (e) => {
    const b = e.target && e.target.closest ? e.target.closest("button[data-info]") : null;   // ⓘ-Knöpfe und Highlights
    const h = b && HELP[b.dataset.info];
    if (!h) return;
    e.preventDefault(); e.stopPropagation();
    $("#infoTitle").textContent = h.title;
    const html = h.el ? h.el.innerHTML : h.html();
    $("#infoBody").innerHTML = /<(p|div|ul)\b/.test(html) ? html : `<p>${html}</p>`;
    openSheet("infoSheet", b);
  });

  /* ---------- Gym-Tracker (js/gym.js) ---------- */
  const PLACE_COLORS = ["var(--cat1)", "var(--cat2)", "var(--cat3)", "var(--cat4)", "var(--cat5)", "var(--cat6)"];
  // Orte → feste Farben in Reihenfolge des ersten Auftretens, „unbekannt“ grau
  const GYM_PLACES = [];
  GYM_SESS.forEach((x) => { const p = x.parsed && x.parsed.entry && x.parsed.place; if (p && !GYM_PLACES.includes(p)) GYM_PLACES.push(p); });
  const placeColor = (p) => (p === "unbekannt" || !p ? "var(--other)" : PLACE_COLORS[GYM_PLACES.indexOf(p) % PLACE_COLORS.length]);
  // Titelbeispiel für Garmin (wie in der Wochenvorlage js/data.js); Klimmzüge wie bisher
  const gymExample = (split) => (split === "Legs" ? "Legs 3x8x200 + Beinstrecker 3x12x60" : split === "Pull" ? "Pull 5x20" : "Oberkörper 3x6x80");
  // 1RM-Kennzahl einer Übung ins Register (Detailansicht #training-1rm-…)
  const liftMetricOf = (ex, gp = GYM.goalProgress(GYM_SESS, ex, GCFG)) => (MX ? MX.register(MX.liftMetric(ex, gp ? gp.goal : null, isBodyweight(ex) ? BODY_KG : null)) : null);
  const legsPlanned = (from, to) => !SEASON || !PL.legDays || !SEASON.weekFrom || from < SEASON.weekFrom || PL.legDays(SEASON, from, to).length > 0;
  function gymSection() {
    if (!GYM) { $("#gym").hidden = true; return; }
    const now = nowDate(), todayIso = ymdLocal(now), mon = ymdLocal(monday(now));
    const wk = GYM.splitCounts(GYM_SESS, mon, todayIso);
    // Hinweise zu Legs nur, wenn es laut Plan welche gibt (nicht im Trainingslager und in der Rennwoche); ohne Plan immer
    const legsDue = legsPlanned(mon, todayIso), legsSoon = legsPlanned(todayIso, ymdLocal(addDays(now, 6)));
    $("#gymWeek").innerHTML = htile({
      cat: "strength", label: "Gym diese Woche", time: `seit ${dmS(monday(now))}`, value: `${wk.total}<small>×</small>`,
      sub: `<div class="ht-split">${[["Oberkörper", wk.Oberkörper], ["Legs", wk.Legs]].map(([k, v]) => `<span><b>${v}</b>${k}</span>`).join("")}${wk.ohne ? `<span><b>${wk.ohne}</b>ohne Split</span>` : ""}</div>${wk.Legs || !legsDue ? "" : `<div class="ht-note">Noch kein Leg Day diese Woche.</div>`}`,
    });

    // Karten: gym.lifts (Bankdrücken, Beinpresse, Beinstrecker), sonst die Hauptübungen; Kürzel = Oberkörper bzw. Legs
    const mains = [...new Set(Object.values(GCFG.mainExercise || GYM.DEFAULTS.mainExercise))];
    const lifts = GCFG.lifts || mains;
    $("#gymLifts").innerHTML = lifts.map((ex) => {
      const raw = GYM.splitOfExercise(ex, GCFG), split = GYM.groupOf(raw) || "";
      const h = GYM.exerciseHistory(GYM_SESS, ex, GCFG);
      const gp = GYM.goalProgress(GYM_SESS, ex, GCFG);
      const lm = liftMetricOf(ex, gp);   // Detailansicht #training-1rm-…
      if (!h.length) return `<div class="card lift c-strength"><div class="lift-head"><span class="lift-name">${icon("strength", 15)}${esc(ex)} <span class="lift-split">${split}</span></span></div><p class="muted" style="margin:0;font-size:15px">Noch keine Einträge. Titel in Garmin Connect z. B. „${esc(gymExample(raw))}“ (unterwegs mit @Ort).</p>${gp ? `<p class="muted" style="margin:6px 0 0;font-size:13px">Ziel ${nf(gp.goal)} kg ${isBodyweight(ex) ? "Zusatzgewicht für eine Wiederholung" : "(geschätztes 1RM)"}</p>` : ""}</div>`;
      const last = h[h.length - 1];
      const machine = (GCFG.perPlace || []).includes(ex);
      const plan = GYM.liftPlan(GYM_SESS, ex, GCFG), pr = plan.prog;
      // Maschinen: Bestwert und Verlauf nur am Vergleichsort (ab 28.12. Konstanz), wie Ziel und Stagnation (Gym.liftPlan)
      const scope = machine ? h.filter((e) => e.place === plan.place) : h;
      const best = scope.length ? scope.reduce((m, e) => (e.e1rm > m.e1rm ? e : m), scope[0]) : null;
      const tag = lm ? "a" : "div", at = machine && plan.place ? ` (${esc(plan.place)})` : "";
      const dmy = (e) => fmtDate(parse(e.date), { day: "2-digit", month: "2-digit" });
      // oben einmal der große 1RM-Wert, daneben ein kleiner Ring zum Block-Ziel und das Ziel
      const goal = gp ? `<div class="lift-goalring">${C.rings({ size: 48, stroke: 6, gap: 0,
        items: [{ frac: gp.current != null ? gp.current / gp.goal : 0, color: gp.reached ? "var(--good)" : "var(--strength)" }],
        aria: gp.current == null ? `Ziel ${nf(gp.goal)} kg, noch kein Eintrag${gp.place ? ` in ${gp.place}` : ""}` : `${gp.pct} % vom Ziel ${nf(gp.goal)} kg` })}
        <div><b>${gp.current == null ? "–" : `${gp.pct}&nbsp;%`}</b><span>Ziel ${nf(gp.goal)}&nbsp;kg</span></div></div>` : "";
      const next = plan.target ? { val: setTxt(plan.target), sub: `zuletzt ${setTxt(plan.last, false)} · ${pr.reps[0]}–${pr.reps[1]} Wdh., +${kgTxt(pr.step)} kg` }
        : plan.noEntryAtPlace ? { val: "–", sub: `Noch kein Eintrag in ${esc(plan.place)} – Startgewicht frei wählen` } : { val: "–", sub: "" };
      return `<${tag} class="card lift c-strength${lm ? " tile-link" : ""}"${lm ? ` href="#${metricHash(lm)}"` : ""}>
        <div class="lift-head"><span class="lift-name">${icon("strength", 15)}${esc(ex)} <span class="lift-split">${split}</span></span>${last.pr && (!machine || last.place === plan.place) ? `<span class="badge good">PR</span>` : ""}${plan.reached ? `<span class="badge good">Wdh.-Ziel ✓</span>` : ""}${lm ? CHEV_R : ""}</div>
        <div class="lift-top">
          <div class="lift-main"><div class="lift-label">${isBodyweight(ex) ? "1RM Zusatzgewicht" : "1RM geschätzt"}${at}</div><div class="lift-val">${best ? `${nf(best.e1rm, 1)}<small>kg</small>` : "–"}</div></div>
          ${goal}
        </div>
        <div class="lift-spark" data-spark="${scope.map((e) => e.e1rm.toFixed(1)).join(" ")}"></div>
        <ul class="ios-list lift-rows">
          ${irow({ title: "Letzter Eintrag", sub: `${dmy(last)} ${placeTxt(last.place)}`, val: `<b>${setTxt(last)}</b>` })}
          ${irow({ title: `Bester Satz${at}`, sub: best ? dmy(best) : `noch kein Eintrag${plan.place ? ` in ${esc(plan.place)}` : ""}`, val: `<b>${best ? setTxt(best) : "–"}</b>` })}
          ${irow({ title: `Nächstes Ziel${plan.perPlace && plan.place ? ` (${esc(plan.place)})` : ""}`, sub: next.sub, val: `<b>${next.val}</b>` })}
        </ul>
        ${plan.stagnation ? `<p class="lift-note">${STAG_TXT(pr.stagnation)}</p>` : ""}
        ${lm ? `<span class="sr-only">, 1RM-Verlauf und alle Einträge öffnen</span>` : ""}
      </${tag}>`;
    }).join("");
    // Übungen ohne Karte (z. B. Klimmzüge): Detailansicht bleibt über #training-1rm-… erreichbar
    mains.filter((ex) => !lifts.includes(ex)).forEach((ex) => liftMetricOf(ex));
    // Mini-Linie des 1RM-Verlaufs (bei Maschinen nur am Vergleichsort) in voller Kartenbreite, gezeichnet sobald die Breite bekannt ist
    $("#gymLifts").querySelectorAll("[data-spark]").forEach((box) => {
      const vals = box.dataset.spark.split(" ").map(Number);
      if (vals.length < 2) { box.remove(); return; }
      mount(box, (W) => { box.innerHTML = C.sparkline(vals, { w: W, h: 36, color: "var(--strength)" }); });
    });

    // Split-Verteilung der letzten 4 Wochen
    const c4 = GYM.splitCounts(GYM_SESS, ymdLocal(addDays(now, -27)), todayIso);
    const maxN = Math.max(1, c4.Oberkörper, c4.Legs, c4.ohne);
    const short = legsSoon && c4.Legs < c4.Oberkörper;   // die Wochenvorlage hat mehr Leg Days als Oberkörper (Hilfetext gymSplit)
    $("#gymSplit").innerHTML = `<h3>Split-Verteilung der letzten 4 Wochen ${infoBtn("gymSplit", "Split-Verteilung")}${short ? ` <span class="badge warn">Legs kommen zu kurz</span>` : ""}</h3>
      <div class="split-bars">${[["Oberkörper", c4.Oberkörper], ["Legs", c4.Legs], ["ohne Split", c4.ohne]].map(([k, v]) => `<div class="split-row"><span>${k}</span><div class="ready-track"><div class="ready-fill" style="width:${(v / maxN) * 100}%;background:${k === "ohne Split" ? "var(--other)" : "var(--strength)"}"></div></div><b>${v}×</b></div>`).join("")}</div>
      <p class="muted" style="font-size:13px;margin:8px 0 0">${c4.total} Krafteinheiten seit dem ${fmtDate(addDays(now, -27), { day: "2-digit", month: "2-digit" })}</p>`;
  }

  /* ---------- Nächstes Ziel (doppelte Progression, Gym.liftPlan) ---------- */
  const kgTxt = (w) => nf(w, w % 1 ? 1 : 0);
  const setTxt = (e, unit = true) => `${e.sets > 1 ? e.sets + "×" : ""}${e.reps}×${kgTxt(e.weight)}${unit ? " kg" : ""}`;
  const STAG_TXT = (n) => `Seit ${n} Einheiten kein Fortschritt. Optionen: Gewicht ca. 10 % runter und neu aufbauen, Wiederholungsbereich wechseln oder auf Erholung achten.`;
  // Zeilen unter „Heute“: Ziel je Übung des Splits (Gym.liftsFor – Leg Day: Beinpresse und Beinstrecker, Oberkörper: Bankdrücken)
  function targetLine(split) {
    if (!GYM || !split) return "";
    return GYM.liftsFor(split, GCFG).map((ex) => {
      const p = GYM.liftPlan(GYM_SESS, ex, GCFG);
      const txt = p.target ? `Ziel ${esc(ex)}: <b>${setTxt(p.target)}</b> <span class="muted">(zuletzt ${setTxt(p.last, false)})</span>`
        : p.noEntryAtPlace ? `Ziel ${esc(ex)}: <span class="muted">Noch kein Eintrag in ${esc(p.place)} – Startgewicht frei wählen.</span>`
          : `<span class="muted">Noch kein Eintrag für ${esc(ex)} – z. B. „${esc(gymExample(split))}“ als Titel, unterwegs mit @Ort.</span>`;
      return `<p class="gym-target">${txt}</p>`;
    }).join("");
  }
  // Legende unter dem 1RM-Diagramm (Detailansicht): Orte nur, wenn es mehrere gibt (dann farbige Punkte), PR-Ring
  function liftLegend(h, placeColor, machine) {
    const places = [...new Set(h.map((e) => e.place))];
    const items = (places.length > 1 ? places.map((p) => ({ label: p, color: placeColor(p), shape: "dot" })) : [])
      .concat(h.some((e) => e.pr) ? [{ label: "PR", color: "var(--good)", shape: "ring" }] : []);
    return items.length || machine ? C.legend(items, machine ? `<span class="muted">PR nur am selben Ort</span>` : "") : "";
  }

  /* ---------- Trainingskalender (js/calendar.js) ---------- */
  const WD_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
  const LV_MIX = [0, 50, 74, 100];
  let calSel = null;
  const calColor = (cat, lv) => `color-mix(in srgb, ${(CATS[cat] || CATS.other).color} ${LV_MIX[lv] || 100}%, var(--surface))`;
  const itemLabel = (it) => (it.cat === "strength" ? `Kraft${it.split ? " (" + it.split + ")" : ""}` : SPORT_LABEL[it.sport] || CATS[it.cat].label);
  const durTxt = (sec) => (sec >= 3600 ? `${hm(sec)} h` : `${Math.round(sec / 60)} min`);

  function calendarSection() {
    const box = $("#calendar");
    if (!window.Calendar) { $("#kalender").hidden = true; return; }
    const cal = window.Calendar.buildCalendar({
      acts, today: nowDate(), weeks: 10, isFlex: FX ? inFlex : null,
      gymSessions: GYM_VIEW,
    });
    const cell = (d, wi, di) => {
      const label = `${WD_LONG[d.weekday]}, ${fmtDate(parse(d.date), { day: "2-digit", month: "2-digit" })}${d.isToday ? " (heute)" : ""}: `
        + (d.items.length ? d.items.map((it) => `${itemLabel(it)}, ${durTxt(it.sec)}`).join("; ") : d.future ? "noch offen" : "Ruhetag");
      const perCat = {};
      d.items.forEach((it) => { perCat[it.cat] = (perCat[it.cat] || 0) + it.sec; });
      const stripes = d.cats.map((c) => `<i style="flex:${Math.max(perCat[c], 1)};background:${calColor(c, d.level)}"></i>`).join("");
      const cls = ["cal-cell", d.items.length ? "has" : "rest", d.isToday ? "today" : "", d.future ? "future" : "", calSel === d.date ? "sel" : ""].join(" ");
      return `<button type="button" class="${cls}" data-w="${wi}" data-d="${di}" aria-label="${esc(label)}" aria-pressed="${calSel === d.date}">
        ${stripes ? `<span class="cal-stripes">${stripes}</span>` : ""}${d.split ? `<b class="cal-split">${d.split}</b>` : ""}${d.more ? `<b class="cal-more" title="weitere Sportarten">+</b>` : ""}</button>`;
    };
    const detail = (d) => {
      const head = `<b>${WD_LONG[d.weekday]}, ${fmtDate(parse(d.date), { day: "2-digit", month: "2-digit", year: "numeric" })}</b>${d.items.length ? `<div class="muted">${durTxt(d.totalSec)} in ${d.items.length} ${d.items.length === 1 ? "Einheit" : "Einheiten"}</div>` : ""}`;
      if (!d.items.length) return `<div class="cal-detail" role="region" aria-live="polite">${head}<p class="muted" style="margin:4px 0 0">${d.future ? "Noch keine Einheiten." : "Ruhetag."}</p></div>`;
      return `<div class="cal-detail" role="region" aria-live="polite">${head}<ul>${d.items.map((it) => {
        // alle Einträge der Einheit („Beinpresse 4×10×200 kg, Beinstrecker 3×12×60 kg @Konstanz“), ohne Eintrag die Hauptübung
        const ents = it.entries && it.entries.length ? it.entries : [];
        const lift = it.cat === "strength" && (ents.length || it.exercise)
          ? `, ${ents.length ? ents.map((e) => `${esc(e.exercise)} ${setTxt(e)}`).join(", ") : esc(it.exercise)}${it.entry && it.entry.place ? " @" + esc(it.entry.place) : ""}` : "";
        return `<li><i class="swatch" style="background:${(CATS[it.cat] || CATS.other).color}"></i><span><b>${esc(itemLabel(it))}</b><br><span class="muted">${esc(it.name || "")}${lift}</span></span><span class="muted">${durTxt(it.sec)}</span></li>`;
      }).join("")}</ul></div>`;
    };
    const head = `<div class="cal-row cal-head" aria-hidden="true"><span></span>${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((x) => `<span>${x}</span>`).join("")}<span></span></div>`;
    const rows = cal.weeks.map((w, wi) => {
      const selDay = w.days.find((d) => d.date === calSel);
      return `<div class="cal-row${w.flex ? " flex" : ""}">
        <div class="cal-label">${fmtDate(parse(w.monday), { day: "2-digit", month: "2-digit" })}${w.flex ? ` <span class="cal-flex">${esc(FLEX_NAME)}</span>` : ""}</div>
        ${w.days.map((d, di) => cell(d, wi, di)).join("")}
        <div class="cal-sum">${w.count ? `${nf(w.totalSec / 3600, 1)} h<span class="cal-n">${w.count}×</span>` : "–"}</div>
      </div>${selDay ? detail(selDay) : ""}`;
    }).join("");
    box.innerHTML = head + rows;
    box.querySelectorAll(".cal-cell").forEach((b) => b.addEventListener("click", () => {
      const d = cal.weeks[+b.dataset.w].days[+b.dataset.d];
      calSel = calSel === d.date ? null : d.date;
      calendarSection();
      const again = box.querySelector(`.cal-cell[data-w="${b.dataset.w}"][data-d="${b.dataset.d}"]`);
      if (again) again.focus({ preventScroll: true });
    }));
    $("#calLegend").innerHTML = ["swim", "bike", "run", "strength", "winter", "other"].map((c) => `<span><i class="swatch" style="background:${CATS[c].color}"></i>${c === "other" ? "Sonstiges (Klettern, Wandern …)" : CATS[c].label}</span>`).join("")
      + `<span class="cal-lv"><i style="background:${calColor("other", 1)}"></i><i style="background:${calColor("other", 2)}"></i><i style="background:${calColor("other", 3)}"></i> &lt; 45, 45–90, &gt; 90 min</span><span><b>O</b> Oberkörper, <b>L</b> Legs, <b>Pu</b> Push, <b>Pl</b> Pull</span>`;
  }

  /* ---------- Muskeln (js/muscles.js): zwei Figuren, Heute oder 7 Tage ---------- */
  const MU = window.Muscles, MUCFG = window.TRAINING.muscles || null;
  let muRange = null, muSel = null, muAll = false;   // muRange null = Heute, wenn es heute schon etwas einzufärben gibt, sonst 7 Tage
  function muscleSection() {
    if (!MU || !MUCFG || !PL) { $("#muskeln").hidden = true; return; }
    const now = nowDate(), today = ymdLocal(now), list = {
      acts: acts.map((a) => ({ start: startIso(a.date), sport: a.sport, name: a.name, sec: a.sec, src: "strava" }))
        .concat((G_LOADS || []).map((l) => ({ start: l.start, sport: l.type, sec: l.sec, load: l.load, src: "garmin" }))),
      gym: GYM_SESS, cfg: MUCFG,
    };
    const R = { day: MU.load({ ...list, from: today, to: today }), week: MU.load({ ...list, from: ymdLocal(addDays(now, -6)), to: today }) };
    const last = MU.lastUsed({ ...list, today }), box = $("#muscles");
    const wd = (iso) => fmtDate(parse(iso), { weekday: "short", day: "2-digit", month: "2-digit" });
    $("#muRoutine").innerHTML = `<b>Diese Übungen nimmt die App an</b>, auch wenn im Titel nur „Legs“, „Upper“ oder „Oberkörper“ steht: ${[["Leg Day", "Legs"], ["Oberkörper", "Oberkörper"]].map(([l, k]) => `${l}: ${((MUCFG.routine || {})[k] || []).map(([ex, n]) => `${esc(ex)} ${n}×`).join(", ")}`).join(". ")}. Ändert sich deine Liste, sag Claude Bescheid.`;

    const draw = (focus) => {
      const range = muRange || (R.day.muscles[0].level ? "day" : "week"), r = R[range];
      const active = r.muscles.filter((m) => m.level), rows = muAll ? r.muscles : active.slice(0, 5);
      const detail = (m) => {
        const it = m.items.slice(0, 5).map((i) => `<li>${esc(i.title)}, ${durTxt(i.min * 60)}${range === "week" ? ` <span class="muted">(${i.start.slice(0, 10) === today ? "heute" : wd(i.start.slice(0, 10))})</span>` : ""}</li>`).join("");
        const l = last[m.key], ago = l && `${FX ? FX.agoText(l.days) : wd(l.date)} (${esc(l.title)})`;
        return `${it ? `<ul>${it}</ul>${m.items.length > 5 ? `<p>und ${m.items.length - 5} weitere</p>` : ""}` : ""}${it && l && l.days === 0 ? "" : `<p>${l ? `Zuletzt spürbar beansprucht: ${ago}` : "In den letzten 60 Tagen nicht spürbar beansprucht"}</p>`}`;
      };
      const head = MU.summary(r) || (r.any ? "Trainiert, aber unklar, welche Muskeln." : range === "day" ? "Heute noch keine Einheit." : "In den letzten 7 Tagen keine Einheit.");
      box.innerHTML = `<div class="segmented seg-wide" role="group" aria-label="Zeitraum">${[["day", "Heute"], ["week", "7 Tage"]].map(([k, l]) => `<button type="button" id="mu-${k}" data-range="${k}" aria-pressed="${k === range}">${l}</button>`).join("")}</div>
        <div class="mu-grid"><div class="mu-fig">
          <div class="mu-pair">${MU.figure(Object.fromEntries(r.muscles.map((m) => [m.key, m.level])), muSel)}</div>
          <div class="mu-side" aria-hidden="true"><span>vorn</span><span>hinten</span></div>
          <div class="legend mu-legend">${[1, 2, 3].map((n) => `<span><i class="mu-dot l${n}"></i>${MU.LEVELS[n]}</span>`).join("")}</div>
        </div><div class="mu-list">
          <p class="mu-sum" role="status">${head}</p>
          <ul class="ios-list dots">${rows.map((m) => `<li><button type="button" class="ios-row" id="mu-${m.key}" data-mu="${m.key}" aria-expanded="${muSel === m.key}" aria-controls="mud-${m.key}"><i class="mu-dot l${m.level}" aria-hidden="true"></i><span class="row-main"><span class="row-title">${m.label}</span></span><span class="row-val">${m.level ? MU.LEVELS[m.level] : "–"}</span>${CHEV_R}</button><div class="mu-detail" id="mud-${m.key}"${muSel === m.key ? "" : " hidden"}>${detail(m)}</div></li>`).join("")}</ul>
          ${active.length > 5 || active.length < 12 ? `<button type="button" class="btn-text mu-more" id="mu-more" aria-expanded="${muAll}">${muAll ? "Weniger zeigen" : "Alle Muskeln zeigen"}</button>` : ""}
          ${r.unknown.length ? `<p class="muted mu-note">Nicht eingefärbt: ${r.unknown.map(esc).join(", ")}</p>` : ""}
        </div></div>`;
      const f = focus && document.getElementById(focus);
      if (f) f.focus({ preventScroll: true });
    };
    // Fokus nach dem Neuzeichnen nur bei der Tastatur zurücksetzen (detail 0), sonst zeigt der Laptop nach jedem Mausklick einen Rahmen
    const pick = (key, keys) => {
      muSel = muSel === key ? null : key;
      const r = R[muRange || (R.day.muscles[0].level ? "day" : "week")];
      if (muSel && !r.muscles.filter((m) => m.level).slice(0, 5).some((m) => m.key === muSel)) muAll = true;
      draw(keys && `mu-${key}`);
    };
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button"), m = e.target.closest("[data-m]"), keys = e.detail === 0;
      if (b && b.dataset.range) { muRange = b.dataset.range; draw(keys && b.id); }
      else if (b && b.dataset.mu) pick(b.dataset.mu, keys);
      else if (b && b.id === "mu-more") { muAll = !muAll; if (!muAll) muSel = null; draw(keys && b.id); }
      else if (m) pick(m.dataset.m);
    });
    draw();
  }

  /* ---------- Insights ---------- */
  /* ---------- Wo du gerade stehst: Highlights wie in Apple Health ---------- */
  // Oben Symbol und Titel in der Sportfarbe, ein kurzer Satz und eine Kennzahl; der ausführliche Text steht im Blatt (wie ⓘ)
  function insights() {
    const swims = ofCat(acts, "swim").filter((a) => a.km >= 0.9);
    const paces = swims.map((a) => a.sec / (a.km * 10));
    const avgSwim = swims.length ? sum(swims, (a) => a.km) / swims.length : null;
    const longestBike = Math.max(0, ...ofCat(acts, "bike").map((a) => a.km));
    const longestRun = Math.max(0, ...acts.filter((a) => a.sport === "Run").map((a) => a.km));
    const trail = acts.filter((a) => a.sport === "TrailRun").sort((a, b) => b.km - a.km)[0];
    const firstSwim = ofCat(acts, "swim").reduce((m, a) => (a.date < m ? a.date : m), snapEnd);
    const passes = ofCat(acts, "bike").filter((a) => a.elev >= 1000).length;
    const str = ofCat(acts, "strength").length;
    const last3 = inRange(addDays(snapEnd, -21), snapEnd);
    const tri3 = sum(last3.filter((a) => ["swim", "bike", "run"].includes(a.cat)), (a) => a.sec) / 3600 / 3;
    const dm = (d) => fmtDate(d, { day: "2-digit", month: "2-digit" });
    const z2 = D.zones.hr[1];
    // Häufigkeiten und Stunden aus der Saison (js/plan.js, weekCounts): diese Phase, auf der Reise die nächste mit Plan
    const wc = PL && PL.weekCounts && SEASON ? PL.weekCounts(SEASON, ymdLocal(nowDate())) : null;
    const planWeek = (txt) => (wc ? ` ${wc.current ? "Laut Plan" : `Ab ${dm(parse(wc.from))} plant die Seite`} pro Woche ${txt}.` : "");
    const upper1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    const bikeKm = D.race.bikeKm;
    const items = [
      { key: "swim", cat: "swim", title: "Schwimmen", text: "Der größte Hebel bis zum Rennen: regelmäßig ins Wasser.",
        value: avgSwim != null ? nf(avgSwim, 1) : "–", unit: "km", cap: "Ø pro Einheit",
        detail: `Erste Schwimmeinheit erst am ${dm(firstSwim)}${swims.length ? ` – seitdem Ø ${nf(avgSwim, 1)} km pro Einheit, Pace schwankt zwischen ${mmss(Math.min(...paces))} und ${mmss(Math.max(...paces))} /100m` : ""}. Für ${nf(D.race.swimKm, 1)} km im Rennen zählt Regelmäßigkeit, Technik vor Umfang.${planWeek(wc && wc.text.swim)}` },
      { key: "bike", cat: "bike", title: "Rad", text: longestBike >= bikeKm ? "Die Basis ist da: längste Fahrt schon über Renndistanz." : `Lange Fahrten Schritt für Schritt Richtung ${nf(bikeKm)} km.`,
        value: nf(longestBike, 1), unit: "km", cap: "längste Fahrt",
        detail: `Längste Fahrt seit der Anmeldung: ${nf(longestBike, 1)} km${longestBike >= bikeKm ? " – bereits über Renndistanz" : ""}, dazu ${passes} Ausfahrten mit über 1.000 Hm. FTP ${D.zones.ftp} W (${nf(D.zones.ftp / D.athlete.weightKg, 2)} W/kg).${planWeek(wc && wc.text.bike)}` },
      { key: "run", cat: "run", title: "Laufen", text: "Solide. Den langen Lauf langsam steigern.",
        value: nf(longestRun, 1), unit: "km", cap: "längster Straßenlauf",
        detail: `Längster Straßenlauf ${nf(longestRun, 1)} km${trail ? `, Trail ${nf(trail.km, 1)} km mit ${nf(trail.elev)} Hm` : ""}. Lockere Läufe in Zone 2: ${z2[0]}–${z2[1]} bpm – nach Puls, nicht nach Tempo${paceHint() ? ` (grobe Pace laut Zone-2-Auswertung: ${paceHint()})` : ""}. Den langen Lauf langsam steigern.${planWeek(wc && wc.text.run)}` },
      FLEX.active && GYM ? (() => {
        const now = nowDate(), gym4 = GYM.splitCounts(GYM_SESS, ymdLocal(addDays(now, -27)), ymdLocal(now)).total;
        const minGym = (FCFG.minimum || {}).gym || 4;
        return { key: "strength", cat: "strength", title: "Kraft", text: HAS_MIN ? `Schwerpunkt bis ${dm(FLEX.until)}, mindestens ${minGym}× Gym pro Woche.` : `Schwerpunkt bis ${dm(FLEX.until)}: Gym nach Lust.`,
          value: nf(gym4 / 4, 1), unit: "× pro Woche", cap: "Ø letzte 4 Wochen",
          detail: `${gym4} Krafteinheiten in den letzten 4 Wochen (Ø ${nf(gym4 / 4, 1)}/Woche). Bis ${dm(FLEX.until)} liegt der Schwerpunkt auf dem Gym${HAS_MIN ? ` – Wochen-Minimum ${minGym}× Gym` : ", ohne festes Soll"}.${wc && !wc.current && wc.strength ? planWeek(wc.text.strength) : ""}` };
      })() : { key: "strength", cat: "strength", title: "Kraft", text: `Konsequent dabei.${!wc ? "" : !wc.strength ? ` ${upper1(wc.text.strength)}.` : ` ${wc.current ? "Laut Plan" : `Ab ${dm(parse(wc.from))}`} ${wc.strength}× pro Woche.`}`,
        value: nf(str / weeks.length, 1), unit: "× pro Woche", cap: `Ø seit ${weeks.length} Wochen`,
        detail: `${str} Krafteinheiten in ${weeks.length} Wochen (Ø ${nf(str / weeks.length, 1)}/Woche).${!wc ? "" : wc.strength ? planWeek(wc.text.strength) : ` ${upper1(wc.text.strength)}.`}` },
      FLEX.active
        ? { key: "volume", cat: "other", icon: "activity", title: FLEX.label,
          text: HAS_MIN ? `Bis ${dm(FLEX.until)} zählt das Wochen-Minimum statt eines Umfangsziels.` : `Bis ${dm(FLEX.until)} kein Umfangsziel: Ausdauer, wenn es passt.`,
          value: nf(tri3, 1), unit: "h pro Woche", cap: "Swim/Bike/Run, letzte 3 Wochen",
          detail: `${HAS_MIN ? `Bis ${dm(FLEX.until)} zählt das Wochen-Minimum statt eines Umfangsziels: Schwerpunkt Gym, Ausdauer zur Erhaltung.` : `Bis ${dm(FLEX.until)} gibt es kein Umfangsziel: Gym nach Lust, Ausdauer, wenn es passt.`} In den letzten 3 Wochen Ø ${nf(tri3, 1)} h Swim/Bike/Run pro Woche.` }
        : { key: "volume", cat: "other", icon: "activity", title: "Umfang", text: wc && wc.text.endurance ? `Laut Plan ${wc.text.endurance}.` : wc ? `Ab ${dm(parse(wc.from))}: ${wc.phase.name} mit ${wc.phase.hours} pro Woche.` : "Schwimmen, Rad und Laufen zusammen.",
          value: nf(tri3, 1), unit: "h pro Woche", cap: "Swim/Bike/Run, letzte 3 Wochen",
          detail: `In den letzten 3 Wochen Ø ${nf(tri3, 1)} h Swim/Bike/Run pro Woche.${wc ? ` Phase ${wc.phase.name}${wc.current ? "" : ` ab ${dm(parse(wc.from))}`}: ${wc.phase.hours} pro Woche (mit Kraft)${wc.text.endurance ? `, ${wc.text.endurance}` : ""}.` : ""}` },
      (() => {
        const sh = Z2S && Z2S.share != null ? Math.round(Z2S.share * 100) : null;
        const text = Z2FAIL ? "Noch keine Zone-2-Auswertung verfügbar." : !Z2S ? "Wird aus deinen Läufen und Fahrten berechnet …"
          : sh == null ? "Noch keine Einheiten mit Herzfrequenz." : sh >= 75 ? "Der Großteil deiner Lauf- und Radzeit ist locker." : "Mehr ruhige Einheiten in Zone 2, Richtwert ~80 %.";
        return { key: "z2", cat: "heart", title: "Zone 2", text, value: sh == null ? "–" : String(sh), unit: "%", cap: "Anteil Z1–2, 4 Wochen",
          detail: `<p>Herzfrequenz-Zone 2: ${z2[0]}–${z2[1]} bpm. Der Anteil zählt die Zeit in Zone 1–2 aller Läufe und Fahrten der letzten 4 Wochen; Richtwert ~80 %.</p>${Z2S && Z2S.summary ? Z2S.summary.map((t) => `<p>${esc(t)}</p>`).join("") : ""}<p class="muted">Alle Werte und Verläufe: Abschnitt „Zone 2“ im Tab Erholung.</p>` };
      })(),
    ];
    items.forEach((it) => { HELP[`hl-${it.key}`] = { title: it.title, html: () => it.detail }; });
    $("#insights").innerHTML = items.map((it) => `<button type="button" class="card hl c-${it.cat}" data-info="hl-${it.key}" aria-haspopup="dialog">
      <span class="hl-head">${icon(it.icon || it.cat, 15)}<span class="hl-title">${esc(it.title)}</span>${CHEV_R}</span>
      <span class="hl-text">${it.text}</span>
      <span class="hl-fig"><span class="hl-val">${it.value}${it.value !== "–" ? `<small>${it.unit}</small>` : ""}</span><span class="hl-cap">${it.cap}</span></span>
    </button>`).join("");
  }

  /* ---------- Aktivitäten ---------- */
  // Im Tab nur die letzten Einträge, dazu „Alle anzeigen ›“ → eigene Ansicht von rechts mit Filter (#training-aktivitaeten)
  let filter = "all";
  const ACT_LIMIT = 5;
  const ACT_FILTERS = [["all", "Alle"], ["swim", "Schwimmen"], ["bike", "Rad"], ["run", "Laufen"], ["strength", "Kraft"], ["winter", "Wintersport"], ["other", "Sonstiges"]];
  function actRow(a) {
    const main = a.km ? (a.cat === "swim" ? `${nf(a.km * 1000)}<small>m</small>` : `${nf(a.km, 1)}<small>km</small>`) : `${hm(a.sec)}<small>h</small>`;
    const extra = [a.km ? `${hm(a.sec)} h` : null, a.info || null, a.elev ? `${nf(a.elev)} hm` : null].filter(Boolean).join(", ");
    return irow({
      lead: rowIcon(a.cat), title: esc(actName(a)),
      sub: `${fmtDate(a.date, { weekday: "short", day: "2-digit", month: "2-digit" })}, ${esc(SPORT_LABEL[a.sport] || a.sport)}`,
      val: `<b>${main}</b>${extra ? `<small>${esc(extra)}</small>` : ""}`,
    });
  }
  // Zeile „Alle anzeigen ›“ am Ende einer gekürzten Liste
  const moreRow = (href, count) => `<li><a class="ios-row more-row" href="#${href}"><span class="row-main"><span class="row-title">Alle anzeigen</span></span>${count != null ? `<span class="row-val">${count}</span>` : ""}${CHEV_R}</a></li>`;
  function activities() {
    $("#actSub").textContent = `Alle ${acts.length} Aktivitäten seit ${fmtDate(acts[acts.length - 1].date)}.${ignoredCount ? ` ${ignoredCount} Zwift-${ignoredCount === 1 ? "Fahrt" : "Fahrten"} in der Reisezeit ${ignoredCount === 1 ? "zählt" : "zählen"} nicht (anderer Fahrer).` : ""}`;
    $("#actList").innerHTML = acts.slice(0, ACT_LIMIT).map(actRow).join("") + (acts.length > ACT_LIMIT ? moreRow("training-aktivitaeten", acts.length) : "");
  }
  function renderAllActivities(body) {
    const list = filter === "all" ? acts : acts.filter((a) => a.cat === filter);
    body.innerHTML = `<div class="segmented seg-wide push-filter" role="group" aria-label="Sportart filtern">${ACT_FILTERS.map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${k === filter}">${l}</button>`).join("")}</div>
      <p class="push-count">${list.length} ${list.length === 1 ? "Eintrag" : "Einträge"}</p>
      <div class="card list-card"><ul class="ios-list ic act-list">${list.map(actRow).join("")}</ul></div>`;
    // gewählten Filter in der waagerecht scrollenden Leiste ins Bild holen (Wintersport, Sonstiges stehen hinten)
    const on = body.querySelector('.push-filter [aria-pressed="true"]'), bar = on && on.parentElement;
    if (bar) { const br = bar.getBoundingClientRect(), r = on.getBoundingClientRect(); if (r.right > br.right) bar.scrollLeft += r.right - br.right + 4; }
    body.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => {
      filter = b.dataset.f; renderAllActivities(body);
      const again = body.querySelector(`[data-f="${filter}"]`); if (again) again.focus({ preventScroll: true });
    }));
  }

  /* ---------- Testansicht (?heute=JJJJ-MM-TT, js/clock.js): Streifen oben mit „Beenden“ ---------- */
  function testBanner() {
    const el = $("#testBanner");
    if (!el || !CLK.banner || !window.Clock) return;
    el.className = `test-banner${CLK.test ? "" : " bad"}`;
    el.innerHTML = `<span class="dot ${CLK.test ? "ok" : "bad"}" aria-hidden="true"></span><b>${esc(CLK.banner)}</b>
      <a class="btn-text test-exit" href="${esc(window.Clock.exitUrl(location))}">Beenden</a>`;
    el.hidden = false;
    // „Beenden“: dieselbe Seite und derselbe Tab ohne heute= (der Tab kann sich inzwischen geändert haben)
    el.querySelector(".test-exit").addEventListener("click", (e) => { e.currentTarget.href = window.Clock.exitUrl(location); });
  }

  /* ---------- Datenstand: Warnung bei ausgefallenem Sync (js/freshness.js) ---------- */
  const FRESH_KEY = "ironman.freshDismiss";
  let FRESH = null;   // Datenstand (js/freshness.js) fürs Einstellungen-Blatt „Über die Daten“
  function freshBanner() {
    const el = $("#freshBanner"), FR = window.Freshness;
    if (!FR) return;
    const GD = window.GARMIN;   // Datenstand: immer die echten Daten und die echte Zeit, auch in der Testansicht
    const f = FR.freshness({
      now: realNow(),
      strava: { snapshotAt: S.snapshotAt, snapshotDate: S.snapshotDate },
      garmin: GD ? { updated: GD.updated, ...FR.watchDays(GD.days) } : null,   // letzter Tag mit Messwerten der Uhr, letzter mit Schlaf
      cfg: window.TRAINING.freshness || {},
    });
    FRESH = f;
    if (CLK.test) { el.hidden = true; return; }   // Testansicht: keine Hinweise zum Datenstand (Satz steht in „Heute“)
    let dismissed = null;
    try { dismissed = localStorage.getItem(FRESH_KEY); } catch (e) { /* ignore */ }
    if (!f.messages.length || dismissed === f.stamp) { el.hidden = true; return; }
    const DOT = { warn: "ok", bad: "bad", info: "na" };
    const LBL = { warn: "Hinweis", bad: "Warnung", info: "Info" };
    el.className = `fresh-banner ${f.worst}`;
    el.innerHTML = `<div class="fresh-list">${f.messages.map((m) => `<p class="fresh-item">
        <span class="dot ${DOT[m.level]}" aria-hidden="true"></span><span><span class="sr-only">${LBL[m.level]}: </span><b>${esc(m.text)}</b>${m.tip
          ? ` <span class="fresh-tip">Tipp: ${m.tip.href ? `<a href="${esc(m.tip.href)}" target="_blank" rel="noopener">${esc(m.tip.text)}</a>` : esc(m.tip.text)}</span>` : ""}</span></p>`).join("")}</div>
      <button type="button" class="btn-text fresh-close" aria-label="Warnung bis zum nächsten Update ausblenden">Ausblenden</button>`;
    el.hidden = false;
    el.querySelector(".fresh-close").addEventListener("click", () => {
      try { localStorage.setItem(FRESH_KEY, f.stamp); } catch (e) { /* ignore */ }
      el.hidden = true;
    });
  }

  /* ---------- Garmin: Erholung & Form ---------- */
  const G = GARMIN || { days: [] };
  const G_LOADS = G.loads ? G.loads.filter((l) => !ignored({ date: l.start, sport: l.type, name: l.name || "" })) : null;
  const gDays = (G.days || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const gLast = (key) => { for (let i = gDays.length - 1; i >= 0; i--) if (gDays[i][key] != null) return gDays[i]; return null; };
  const latestWeight = gLast("weight");
  if (latestWeight) D.athlete.weightKg = latestWeight.weight;

  const STATUS_DE = { PRODUCTIVE: "Produktiv", MAINTAINING: "Erhaltend", RECOVERY: "Erholung", UNPRODUCTIVE: "Unproduktiv", DETRAINING: "Leistungsabbau", OVERREACHING: "Überlastung", PEAKING: "Höchstform", STRAINED: "Strapaziert", NO_STATUS: "Kein Status" };
  const statusDe = (s) => { if (!s) return null; const k = String(s).replace(/_\d+$/, ""); return STATUS_DE[k] || "Unbekannt"; };

  // Garmin-Werte gelten nur für heute (js/freshness.js, garminToday): Tag mit heutigem Datum und Schlaf oder
  // Garmin-Bereitschaft. Sonst zeigt die Karte den letzten Wert als „gestern“ (fresh: false), Plan und
  // Reise-Vorschlag bleiben ohne Anpassung.
  function readiness() {
    if (CLK.test) return null;   // Testansicht: alte Garmin-Werte passen nicht zum Test-Datum (kein „angepasst“)
    const FRS = window.Freshness;
    const GT = FRS && FRS.garminToday ? FRS.garminToday(gDays, nowDate()) : { usable: false, shown: null, when: null };
    const today = GT.shown;
    if (!today) return null;
    const idx = gDays.indexOf(today);
    const f = [];
    const add = (label, value, state, score) => f.push({ label, value, state, score });
    if (today.sleepScore != null) {
      const v = today.sleepScore;
      add("Sleep Score", `${v}${today.sleepH ? ` (${nf(today.sleepH, 1)} h)` : ""}`, v >= 80 ? "good" : v >= 60 ? "ok" : "bad", v);
    }
    const hrv = window.Metrics.hrvStatus(today);
    if (hrv.score != null) add("HRV", `${today.hrv ?? "–"} ms${hrv.label ? ` (${hrv.label})` : ""}`, hrv.score >= 70 ? "good" : hrv.score >= 45 ? "ok" : "bad", hrv.score);
    const bb = today.bbHigh ?? today.bbNow;
    if (bb != null) add("Body Battery", `${bb}${today.bbNow != null && today.bbHigh != null ? ` (jetzt ${today.bbNow})` : ""}`, bb >= 70 ? "good" : bb >= 40 ? "ok" : "bad", bb);
    if (today.rhr != null) {
      const prior = gDays.slice(Math.max(0, idx - 7), idx).map((d) => d.rhr).filter((v) => v != null);   // 7 Tage davor
      const base = prior.length ? prior.reduce((a, b) => a + b, 0) / prior.length : null;
      const diff = base != null ? today.rhr - base : 0;
      add("Ruhepuls", `${today.rhr} bpm${base != null ? ` (Ø ${nf(base)})` : ""}`, diff <= 2 ? "good" : diff <= 5 ? "ok" : "bad", diff <= 2 ? 90 : diff <= 5 ? 60 : 30);
    }
    const prev = gDays[idx - 1];
    const stress = today.stressAvg ?? prev?.stressAvg;
    if (stress != null) add("Stress Ø", `${stress}`, stress <= 30 ? "good" : stress <= 50 ? "ok" : "bad", 100 - stress);
    const scores = f.map((x) => x.score).filter((v) => v != null);
    let R = today.readiness ?? (scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null);
    if (R == null) return null;
    let level = R >= 70 ? 0 : R >= 50 ? 1 : R >= 33 ? 2 : 3;
    const notes = [];
    if (today.sleepScore != null && today.sleepScore < 50 && level < 2) { level = 2; notes.push("sehr schlechter Schlaf"); }
    // Hohes Garmin-Belastungsverhältnis: mit readiness.loadRatioThrottle = false nur ein Hinweis (js/plan.js, loadCheck)
    const ratio = today.loadRatio ?? gLast("loadRatio")?.loadRatio;
    const lc = PL.loadCheck({ level, ratio, throttle: (window.TRAINING.readiness || {}).loadRatioThrottle !== false });
    level = lc.level;
    if (lc.note) notes.push(lc.note);
    const hints = lc.hint ? [lc.hint] : [];
    if (lc.hint) add("Belastung", lc.hint, "ok", null);
    return { R, level, factors: f, notes, hints, source: today.readiness != null ? "Garmin Trainingsbereitschaft" : "aus Schlaf, HRV, Body Battery, Ruhepuls & Stress berechnet", date: parse(today.date), day: today.date,
      fresh: GT.usable, when: GT.when };
  }
  // Stufe für Plan und Reise-Vorschlag: nur mit Garmin-Werten von heute
  const planLevel = (rd) => (rd && rd.fresh ? rd.level : 0);
  // Garmin-Update von Hand starten: Workflow-Seite mit „Run workflow“
  const garminRunUrl = () => `${((window.TRAINING.freshness || {}).actionsUrl || "https://github.com/stadiejan015-ux/Ironman-27/actions").replace(/\/$/, "")}/workflows/garmin.yml`;
  function garminRow() {
    return `<li><a class="ios-row" href="${esc(garminRunUrl())}" target="_blank" rel="noopener">${rowIcon("activity", "sleep")}
      <span class="row-main"><span class="row-title">Garmin jetzt holen</span><span class="row-sub">Auf GitHub „Run workflow“ antippen, nach 2–3 Minuten diese Seite neu laden</span></span>${CHEV_R}</a></li>`;
  }

  /* ---------- Tagesvorschlag (js/plan.js aus season.week in js/data.js) ---------- */
  const fmtMin = (m) => (m >= 90 ? `${hm(m * 60)} h` : `${m} min`);
  // Einheiten aus Strava und Garmin für „erledigt“ und „ersetzt“ (js/plan.js führt sie ohne Doppelte zusammen)
  const pad2 = (x) => String(x).padStart(2, "0");
  const startIso = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const PLAN_ACTS = acts.map((a) => ({ start: startIso(a.date), sport: a.sport, sec: a.sec, src: "strava" }))
    .concat((G_LOADS || []).map((l) => ({ start: l.start, sport: l.type, sec: l.sec, src: "garmin" })));
  // Plan des Tages (Phase, Termine, Vorlage) mit dem, was heute schon da ist, angepasst an die Bereitschaft
  function suggestion(now, rd) {
    const r = PL.todayPlan({ season: SEASON, date: now, level: planLevel(rd), acts: PLAN_ACTS });
    return { day: r.day, sessions: r.sessions.map(withValues) };
  }
  // Text einer Einheit mit deinen Werten (Watt, Pace, Puls); usesFtp/usesCss: Hinweis, wenn der Testwert alt ist
  function withValues(x) {
    const uses = (re) => re.test(String(x.detail || ""));
    return { ...x, usesFtp: uses(/\{(ss|p2|im)\}/), usesCss: uses(/\{css\}/), detail: PL.fill(x.detail, D.zones) };
  }
  // Verpflegung bei langen Einheiten (js/fuel.js, Richtwerte fuel in js/data.js)
  const FU = window.Fuel, FUEL = window.TRAINING.fuel || null;
  const fuelOf = (s) => (FU && FUEL && !s.status ? FU.fuelFor(s, FUEL) : null);
  // Aufgeklappte Details einer Einheit, gleich in „Heute dran“ und im Wochenplan. gym: Ziele fürs Gym zeigen
  function sessionDetail(s, { when = "today", gym = true, note = "" } = {}) {
    const plan = `„${esc(s.title)}“${s.min != null ? ` (geplant ${fmtMin(s.min)})` : ""}`;
    if (s.status === "done") {
      const at = s.by.on ? `Am ${fmtDate(parse(s.by.on), { weekday: "short", day: "2-digit", month: "2-digit" })}` : when === "today" ? "Heute" : "An diesem Tag";
      return `<p>${at} schon ${esc(s.by.label)} ${fmtMin(s.by.min)} – das zählt für ${plan}.</p>`;
    }
    if (s.status === "replaced") return `<p>${when === "today" ? "Heute" : "An diesem Tag"} ${fmtMin(s.by.min)} ${esc(s.by.label)} – das ersetzt „${esc(s.title)}“. Nachgeholt wird nichts.</p>`;
    const f = fuelOf(s), tests = [s.usesFtp && testState("ftp").text, s.usesCss && testState("css").text].filter(Boolean);
    if (s.sport === "event" && RPC && String(s.title).startsWith(D.race.name.replace(/\s*\d{4}$/, "")))
      return `<p>Zwischenzeiten, Tempo, Verpflegung und Packliste stehen im Rennplan.</p><p><a class="btn-text rp-link" href="#plan-rennen">Rennplan öffnen</a></p>`;
    return `<p>${esc(s.detail || "")}</p>${f ? `<p>${esc(f.text)}</p>` : ""}${tests.map((t) => `<p class="test-note">${esc(t)}</p>`).join("")}`
      + `${gym && s.sport === "strength" ? gymTargets(s.title) : ""}${note ? `<p class="due-note">${esc(note)}</p>` : ""}${s.changed ? `<p class="due-note">Angepasst: ${esc(s.changed)}</p>` : ""}`;
  }

  /* ---------- Hinweise des Tages (js/hints.js, Schwellen hints in js/data.js) ---------- */
  const HT = window.Hints, HINT_KEY = "ironman.hints";
  const hintsOff = () => { try { const v = JSON.parse(store.get(HINT_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  // Garmin nur, wenn der Tag von heute ist und der Plan nicht schon angepasst wurde (sonst steht der Grund bei „Bereitschaft“)
  function dayHints(now, sessions, rd) {
    if (!HT || !SEASON) return [];
    const today = ymdLocal(now), legs = GYM_SESS.filter((x) => x.start.slice(0, 10) <= today && x.split && GYM.groupOf(x.split) === "Legs").pop(), off = hintsOff();
    return HT.hints({
      season: SEASON, date: today, sessions, acts: PLAN_ACTS, flex: FLEX, kg: D.athlete.weightKg, cfg: window.TRAINING.hints || {}, fuel: FUEL,
      garmin: rd && rd.fresh && !FLEX.active && !planLevel(rd) ? gDays : [], lastLegs: legs ? legs.start.slice(0, 10) : null, streakWeeks: CLK.test ? null : D.athlete.streakWeeks,
    }).filter((h) => !h.dismiss || !off.includes(h.dismiss));
  }
  // Vorschlag auf der Reise: Lauf höchstens so lang wie nach der Regel (season.longRun), nach einer Laufpause start Minuten
  function runMax(now) {
    if (!HT || !SEASON) return null;
    const r = HT.runCap({ season: SEASON, acts: PLAN_ACTS, date: ymdLocal(now) });
    return r.longest ? r.cap : (SEASON.longRun || {}).start || 30;
  }
  /* ---------- Zusammenfassung kopieren (js/summary.js): Stand als Text, zum Einfügen in Claude ---------- */
  function summaryText() {
    const now = nowDate(), today = ymdLocal(now), rd = readiness(), cp = currentPhase(now), nx = cp ? PHASES[PHASES.indexOf(cp) + 1] : null, p = PRED;
    const total = ["swim", "t1", "bike", "t2", "run"].reduce((a, k) => a + toSec(D.goals[k]), 0);
    const since = FX && FX.sinceLast ? FX.sinceLast({ now, acts: flexActs, cfg: window.TRAINING.sinceLast || {}, splitCfg: FCFG }) : [];
    const days = [1, 2, 3, 4, 5, 6, 7].map((k) => ymdLocal(addDays(now, k)));
    const plan = PV && PL && SEASON ? days.map((d) => ({ date: d, ...(PV.daySummary(PL.dayPlan(SEASON, d)) || { title: null }) })) : [];
    return window.Summary.summary({
      today, race: { name: D.race.name.replace(/\s*\d{4}$/, ""), date: D.race.date },
      goal: { total, swim: toSec(D.goals.swim), bike: toSec(D.goals.bike), run: toSec(D.goals.run) },
      forecast: p ? { ...p.total, total: p.total.realistic, swim: p.swim.realistic, bike: p.bike.realistic, run: p.run.realistic } : null,
      phase: cp ? { name: cp.name, hours: cp.hours, until: ymdLocal(addDays(cp.end, -1)) } : null,
      next: nx ? { name: nx.name, hours: nx.hours } : null, week: weekPlan(monday(now), now),
      events: PL && SEASON ? PL.eventList(SEASON, now).filter((e) => e.state !== "past") : [],
      acts: acts.map((a) => ({ date: ymdLocal(a.date), cat: a.cat, sec: a.sec, km: a.km })),
      since: since.filter((x) => x.last).map((x) => ({ label: x.label, text: x.text })),
      garmin: CLK.test ? [] : gDays, readiness: rd ? { value: rd.R, when: rd.fresh ? "heute" : rd.when } : null,
      values: { ftp: FTPNOW.ftp, ftpDate: FTPNOW.date, css: CSSNOW && CSSNOW.sec, cssDate: CSSNOW && CSSNOW.date, kg: D.athlete.weightKg },
      z2: Z2S && Z2S.summary ? Z2S.summary : [],
      lifts: GYM ? (GCFG.lifts || []).map((ex) => ({ name: ex, ...(GYM.goalProgress(GYM_SESS, ex, GCFG) || { current: (GYM.exerciseHistory(GYM_SESS, ex, GCFG).pop() || {}).e1rm }) })).filter((l) => l.current != null).map((l) => ({ name: l.name, kg: l.current, goal: l.goal })) : [],
      plan: plan.some((d) => d.title) ? plan : [], hints: FLEX.active ? dayHints(now, [], rd).map((h) => h.title) : dayHints(now, suggestion(now, rd).sessions, rd).map((h) => h.title),
    });
  }
  const copyRow = () => (window.Summary ? `<li><button type="button" class="ios-row due-row" data-copy-summary>${rowIcon("activity", "copy")}<span class="row-main"><span class="row-title">Zusammenfassung kopieren</span>
      <span class="row-sub" aria-live="polite">Dein Stand als Text, zum Einfügen in Claude</span></span></button></li>` : "");
  // Plan als Kalender-Abo (plan.ics, scripts/build_calendar.js): „webcal“ öffnet auf iPhone und iPad gleich die Frage „Abonnieren?“
  const calUrl = () => { const u = new URL("plan.ics", location.href); return `webcal://${u.host}${u.pathname}`; };
  const calRow = () => `<li><a class="ios-row" href="${esc(calUrl())}">${rowIcon("activity", "calendar")}<span class="row-main"><span class="row-title">Plan im Kalender abonnieren</span>
      <span class="row-sub">Jede Einheit als ganztägiger Eintrag bis zum Rennen. Ändert sich der Plan, ändert sich der Kalender mit.</span></span>${CHEV_R}</a></li>`;
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copy-summary]");
    if (!b) return;
    const sub = b.querySelector(".row-sub"), text = summaryText();
    try { await navigator.clipboard.writeText(text); sub.textContent = "Kopiert. Öffne Claude, füge den Text ein und schreib deine Frage darunter."; }
    catch (err) {   // ohne Zugriff auf die Zwischenablage: Text zum Markieren zeigen
      $("#infoTitle").textContent = "Zusammenfassung";
      $("#infoBody").innerHTML = `<p>Kopieren hat nicht geklappt. Tippe in den Text, wähle „Alles auswählen“ und dann „Kopieren“.</p><textarea class="copy-text" readonly rows="16" aria-label="Zusammenfassung">${esc(text)}</textarea>`;
      openSheet("infoSheet", b);
    }
  });

  // Wichtige Hinweise stehen über „Heute dran“, die übrigen darunter (mit „Ausblenden“)
  const hintCard = (list) => (list.length ? `<div class="card hint-card"><ul class="hint-list">${list.map((h) => `<li class="hint"><span class="dot ${h.level === "strong" ? "ok" : "na"}" aria-hidden="true"></span>
      <div><b>${esc(h.title)}</b><p>${esc(h.text)}</p></div>${h.dismiss ? `<button type="button" class="hint-close" data-hint="${esc(h.dismiss)}" aria-label="Hinweis „${esc(h.title)}“ ausblenden">${CROSS}</button>` : ""}</li>`).join("")}</ul></div>` : "");
  function setupHints(root) {
    root.querySelectorAll("[data-hint]").forEach((b) => b.addEventListener("click", () => {
      store.set(HINT_KEY, JSON.stringify(hintsOff().concat(b.dataset.hint).slice(-30)));
      const card = b.closest(".hint-card");
      b.closest(".hint").remove();
      if (!card.querySelector(".hint")) card.remove();
    }));
  }

  /* ---------- Vorausschau: Morgen, Wochenplan Mo–So, alle Wochen bis zum Rennen (js/planview.js) ---------- */
  const PV = window.PlanView;
  const PV_UI = { icon: (c) => rowIcon(c), chev: CHEV_R, check: CHECK, tile: (o) => htile({ mini: true, ...o }) };
  const isoMon = (iso, add = 0) => ymdLocal(addDays(monday(parse(iso)), add * 7));
  // Erster und letzter Montag mit Plan (season.weekFrom bis zum Ende der letzten Phase)
  const PLAN_SPAN = PV && PL && SEASON && SEASON.weekFrom && (SEASON.phases || []).length
    ? { first: isoMon(SEASON.weekFrom), last: isoMon(SEASON.phases[SEASON.phases.length - 1].to) } : null;
  const weekTotal = (mon) => { const t = PL.weekTargets(SEASON, mon); return t ? t.total : null; };
  // Zeile „Morgen“ in Heute; vor dem ersten Plantag (Reise): „Dein Plan ab …“
  function tomorrowRow(now) {
    if (!PLAN_SPAN) return "";
    const iso = ymdLocal(addDays(now, 1)), t = PV.daySummary(PL.dayPlan(SEASON, iso)), from = SEASON.weekFrom;
    const row = (label, title, sub, to) => `<li><a class="ios-row next-row" href="#heute-plan-${to}">${rowIcon("activity", "calendar")}
      <span class="row-main"><span class="row-cat c-activity">${label}</span><span class="row-title">${esc(title)}</span><span class="row-sub">${esc(sub)}</span></span>${CHEV_R}</a></li>`;
    if (t) return row("Morgen", t.title.replace(/Zone (\d)/g, "Zone\u00a0$1"), `${t.min ? `${t.n > 1 ? "zusammen " : ""}${fmtMin(t.min)}, ` : ""}zum Wochenplan`, iso);
    const first = iso < from ? PL.dayPlan(SEASON, from).phase : null;
    return first ? row("Vorschau", `Dein Plan ab ${dmS(parse(from))}`, `${first.name}, erste Woche ${hDec(weekTotal(PLAN_SPAN.first))} h`, from) : "";
  }
  // Ansicht „Wochenplan“ (#heute-plan, #plan-woche, auch mit Datum dahinter): ← → blättert ohne neuen Eintrag im Verlauf
  function renderWeekPlan(body, arg, base) {
    const now = nowDate(), today = ymdLocal(now), { first, last } = PLAN_SPAN;
    const want = isoMon(arg || today), mon = want < first ? first : want > last ? last : want;
    const w = PL.weekPlan(SEASON, mon, { acts: PLAN_ACTS, today });
    const soon = ymdLocal(addDays(now, 6));
    w.days = w.days.map((d) => ({ ...d, sessions: d.when === "today" && d.sessions.length ? suggestion(now, readiness()).sessions : d.sessions.map(withValues) }));
    const started = mon <= today;
    body.innerHTML = PV.weekHtml(w, { ...PV_UI, detail: (s, d) => sessionDetail(s, { when: d.when, gym: d.when !== "past" && d.date <= soon }) }, {
      today, prev: mon > first ? isoMon(mon, -1) : null, next: mon < last ? isoMon(mon, 1) : null,
      actual: started ? PL.weekActual(PLAN_ACTS, mon, SEASON).planned : null })
      + `<div class="card list-card wp-more"><ul class="ios-list"><li><a class="ios-row more-row" href="#plan-wochen"><span class="row-main"><span class="row-title">Alle Wochen bis zum Rennen</span></span>${CHEV_R}</a></li>
        <li><a class="ios-row more-row" href="${esc(calUrl())}"><span class="row-main"><span class="row-title">Plan im Kalender abonnieren</span></span>${CHEV_R}</a></li></ul></div>
        <p class="muted wp-foot">Watt, Tempo und Puls rechnen mit deinen heutigen Werten. Am Tag selbst passt „Heute“ den Plan an deine Bereitschaft an. Tauschst du Tage in derselben Woche, zählt die Einheit trotzdem.</p>`;
    body.querySelectorAll("[data-wp]").forEach((b) => b.addEventListener("click", () => {
      const open = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", String(open));
      document.getElementById(b.dataset.wp).hidden = !open;
    }));
    body.querySelectorAll("[data-wp-go]").forEach((b) => b.addEventListener("click", () => {
      const back = b.getAttribute("aria-label"), id = `${base}-${b.dataset.wpGo}`;
      history.replaceState(history.state, "", `#${id}`);
      pv.id = id;
      renderWeekPlan(body, b.dataset.wpGo, base);
      const again = [...body.querySelectorAll("[data-wp-go]")].find((x) => x.getAttribute("aria-label") === back);
      if (again && !again.disabled) again.focus({ preventScroll: true });
    }));
  }
  // Ansicht „Alle Wochen“ (#plan-wochen): Soll je Woche als Balken, darunter die Liste nach Phasen
  function renderAllWeeks(body) {
    const today = ymdLocal(nowDate()), list = PL.seasonWeeks(SEASON, SEASON.weekFrom), cur = isoMon(today);
    const act = (m) => PL.weekActual(PLAN_ACTS, m, SEASON).planned;
    // Zum Einordnen: größte echte Woche bisher und wie viele Wochen im Plan darüber liegen (ohne die Wettkämpfe selbst)
    const big = PL.biggestWeek(PLAN_ACTS, SEASON), more = big ? list.filter((w) => w.targets && w.targets.total - w.targets.event > big.hours).length : 0;
    body.innerHTML = `<div class="card"><div class="chart" id="wksChart"></div>${C.legend(["swim", "bike", "run", "strength"].map((k) => ({ label: CATS[k].label, color: CATS[k].color })).concat(list.some((w) => w.targets && w.targets.event > 0) ? [{ label: "Wettkampf", color: "var(--accent)" }] : []))}
      ${big ? `<p class="muted chart-note">Gestrichelt: deine größte Woche bisher mit ${hDec(big.hours)}&nbsp;h (ab ${dmS(parse(big.monday))}). ${more ? `Im Plan ${more === 1 ? "liegt 1 Woche" : `liegen ${more} Wochen`} darüber. Dort zählen zuerst die langen Einheiten, lockere kurze darfst du weglassen.` : "Keine Woche im Plan liegt darüber."}</p>` : ""}</div>`
      + PV.weeksHtml(list, PV_UI, { today, href: (m) => `#plan-woche-${m}`, actual: act });
    const box = $("#wksChart"), ax = C.zeroAxis(Math.max(...list.map((w) => (w.targets ? w.targets.total : 0))));
    const top = list.reduce((a, w) => (w.targets && w.targets.total > a.targets.total ? w : a), list[0]);
    const KEYS = [["swim", "Schwimmen"], ["bike", "Rad"], ["run", "Laufen"], ["strength", "Kraft"], ["event", "Wettkampf"]];
    const colorOf = (k) => (k === "event" ? "var(--accent)" : CATS[k].color);
    const at = (w) => range(parse(w.monday), parse(w.sunday));
    mount(box, (W) => {
      box.innerHTML = C.barChart({ width: W, height: C.LARGE, aria: `Soll-Stunden je Woche bis zum Rennen, ${list.length} Wochen, höchstens ${hDec(top.targets.total)} Stunden (${at(top)})${big ? `, deine größte Woche bisher hatte ${hDec(big.hours)} Stunden` : ""}`, y: { ...ax, fmt: tickFmt(ax, " h") },
        refs: big ? [{ v: big.hours }] : [],
        bands: list.map((w) => ({ label: dmS(parse(w.monday)), current: w.monday === cur, stacks: KEYS.map(([k]) => ({ v: w.targets ? w.targets[k] : 0, color: colorOf(k) })) })) });
      bindSel(box, { summary: { label: "Umfangreichste Woche", value: hv(hDec(top.targets.total), "h"), period: at(top) },
        select: (i) => { const w = list[i]; return { label: w.deload ? "Erholungswoche" : w.phases.map((p) => p.short || p.name).join(" → "), value: hv(hDec(w.targets.total), "h"), period: at(w),
          detail: selRows(KEYS.filter(([k]) => w.targets[k] > 0).map(([k, l]) => [colorOf(k), l, `${hDec(w.targets[k])} h`])) }; } });
    });
  }
  // Karte oben im Tab Plan: Wochenplan und alle Wochen
  function planLinks() {
    const box = $("#planLinks");
    if (!box || !PLAN_SPAN) return;
    const today = ymdLocal(nowDate()), cur = isoMon(today), over = cur > PLAN_SPAN.last, wait = cur < PLAN_SPAN.first;
    const row = (href, key, title, sub) => `<li><a class="ios-row" href="#${href}">${rowIcon("activity", key)}<span class="row-main"><span class="row-title">${title}</span><span class="row-sub">${sub}</span></span>${CHEV_R}</a></li>`;
    const weeks = PL.seasonWeeks(SEASON, today).length;
    box.innerHTML = `<ul class="ios-list ic">${over ? "" : row("plan-woche", "calendar", "Wochenplan", wait ? `ab ${dmS(parse(SEASON.weekFrom))}, erste Woche ${hDec(weekTotal(PLAN_SPAN.first))}&nbsp;h` : `Diese Woche ${hDec(weekTotal(cur))}&nbsp;h, jeder Tag mit allen Einheiten`)}
      ${row("plan-wochen", "trend", "Alle Wochen", over ? "Rückblick auf die Saison" : `${weeks} ${weeks === 1 ? "Woche" : "Wochen"} mit Plan bis zum Rennen`)}
      ${RPC && !over ? row("plan-rennen", "race", "Rennplan", "Zwischenzeiten, Verpflegung, Packliste") : ""}</ul>`;
  }

  /* ---------- Rennplan (js/raceplan.js, Einstellungen racePlan in js/data.js): #plan-rennen ---------- */
  const PACK_KEY = "ironman.packing";
  const packTicks = () => { try { return JSON.parse(store.get(PACK_KEY) || "{}") || {}; } catch (e) { return {}; } };
  let rpMode = null;   // "goal" | "forecast", bis zum Neuladen gemerkt
  function renderRacePlan(body) {
    const RP = window.RacePlan, opt = { race: D.race, cfg: RPC, fuel: FUEL }, p = PRED;
    const goal = RP.build({ legs: D.goals, ...opt });
    const fore = p ? RP.build({ legs: Object.fromEntries(["swim", "t1", "bike", "t2", "run"].map((k) => [k, p[k].realistic])), ...opt }) : null;
    const g = bikeGoal(), first = RP.firstView({ needWatt: g && g.watt, maxWatt: g && g.max });
    const mode = !fore ? "goal" : !goal ? "forecast" : rpMode || first, plan = mode === "goal" ? goal : fore;
    const hr2 = PL.fill("{hr2}", D.zones), im = D.zones.im ? `${D.zones.im.join("–")} W` : "";
    const rules = Object.fromEntries(Object.entries(RPC.rules).map(([k, t]) => [k, PL.fill(t, D.zones)]));
    const tooHard = g && g.watt > g.max, share = g ? `${g.watt} W, ${Math.round(g.share * 100)} % deiner FTP` : "";
    const why = mode === "forecast"
      ? `So käme es heraus, wenn heute Renntag wäre.${tooHard ? ` Deine Zielzeit auf dem Rad (${hm(toSec(D.goals.bike))} h) braucht heute noch zu viel Kraft (${share}). Darum steht hier zuerst die Prognose.` : ""}`
      : tooHard ? `Mit deinen Zielzeiten. Auf dem Rad wären das heute ${share}: zu viel für den Marathon danach.` : "Mit deinen Zielzeiten.";
    // Packliste: für das nächste Rennen mit Datum, Häkchen je Renntag
    const next = PL.eventList(SEASON, nowDate()).find((e) => ["race", "main"].includes(e.type) && (e.state === "future" || e.state === "today"));
    const pack = next ? RP.packState(RPC.packing, packTicks(), next.date) : null;
    const seg = (k, l, x) => (x ? `<button type="button" data-rp="${k}" aria-pressed="${mode === k}">${l} ${hm(x.total)}&nbsp;h</button>` : "");
    body.innerHTML = `<div class="segmented seg-wide rp-seg" role="group" aria-label="Zeiten wählen">${seg("forecast", "Prognose", fore)}${seg("goal", "Ziel", goal)}</div>
      <p class="muted rp-why">${why}</p>
      ${plan ? RP.planHtml(plan, { ...PV_UI, hm, mmss, rules, pace: { bike: RPC.powerMeter && im ? im : `Puls ${hr2}` } }) : ""}
      <p class="muted wp-foot">Zeiten ab dem Start${RPC.start ? ` um ${esc(RPC.start)} Uhr` : ""}, in jeder Disziplin gleichmäßig gerechnet. Hügel, Wind und Hitze verschieben sie. Zeitlimits${RPC.start ? "" : " und deine Startzeit"} stehen in der Athleten-Info.</p>
      ${pack ? `<div class="rp-pack"><h2 class="rp-h">Packliste</h2><p class="muted">Für dein nächstes Rennen: ${esc(evShort(next))}, ${fmtDate(parse(next.date), { weekday: "short", day: "numeric", month: "long" })}. ${pack.done} von ${pack.total} eingepackt.</p>
        ${RP.packHtml(pack, { check: CHECK })}${pack.done ? `<button type="button" class="btn-text" data-pack-reset>Alle Häkchen entfernen</button>` : ""}</div>` : ""}`;
    const again = (sel) => { const y = pushScroll.scrollTop; renderRacePlan(body); pushScroll.scrollTop = y; const el = body.querySelector(sel); if (el) el.focus({ preventScroll: true }); };
    const save = (v) => store.set(PACK_KEY, JSON.stringify(v));
    body.querySelectorAll("[data-rp]").forEach((b) => b.addEventListener("click", () => { rpMode = b.dataset.rp; again(`[data-rp="${rpMode}"]`); }));
    body.querySelectorAll("[data-pack]").forEach((b, i) => b.addEventListener("click", () => {
      save(RP.packToggle(packTicks(), next.date, b.dataset.pack));
      const y = pushScroll.scrollTop; renderRacePlan(body); pushScroll.scrollTop = y;
      const el = body.querySelectorAll("[data-pack]")[i]; if (el) el.focus({ preventScroll: true });
    }));
    const rs = body.querySelector("[data-pack-reset]");
    if (rs) rs.addEventListener("click", () => { const v = packTicks(); delete v[next.date]; save(v); again("[data-pack]"); });
  }

  /* ---------- Essen heute (js/energy.js): grobe Untergrenze aus Grundumsatz, Alltag, Training und Gewichtstrend ---------- */
  const EN = window.Energy;
  const EN_ACTS = acts.map((a) => ({ start: startIso(a.date), sport: a.sport, sec: a.sec, km: a.km, name: a.name }));
  // Garmin-Einheiten roh (auch ignorierte, die zieht der Alltag ab); für das Training gilt dieselbe Zwift-Regel wie überall
  // Fehler in der Schätzung dürfen „Heute dran“ nicht kaputt machen: dann fehlt nur die Zeile
  const energyToday = (now, planned) => {
    try {
      return EN ? EN.need({ today: ymdLocal(now), kg: BODY_KG, days: gDays, loads: (G.loads || []), acts: EN_ACTS,
        planned, ignore: (x) => ignored({ date: x.start, sport: x.sport, name: x.name || "" }), cfg: window.TRAINING.energy }) : null;
    } catch (err) { console.warn("Essen heute:", err); return null; }
  };
  // Zeiträume und Rundung im Blatt aus energy in js/data.js (mit den Standardwerten aus js/energy.js)
  const EC = EN && EN.conf ? EN.conf(window.TRAINING.energy) : { everydayDays: 28, rateDays: 56, round: 100, trend: { days: 14, minWeighings: 6 } };
  const span = (d, dativ) => (d % 7 === 0 && d >= 14 ? `${d / 7}&nbsp;Wochen` : `${d}&nbsp;${dativ ? "Tagen" : "Tage"}`);
  const KCAL_HOW = { swim: "geschätzt aus Zeit und Tempo", garmin: "Garmin", met: "geschätzt aus der Dauer",
    plan: `geplant, dein Schnitt der letzten ${span(EC.rateDays)}`, "plan-met": "geplant, Richtwert" };
  const kcalVal = (v, pre = "") => `<b>${pre}${nf(Math.round(v))}<small>kcal</small></b>`;
  const kcalRow = (title, sub, val) => `<li class="ios-row"><span class="row-main"><span class="row-title">${title}</span>${sub ? `<span class="row-sub">${sub}</span>` : ""}</span><span class="row-val">${val}</span></li>`;
  function kcalSheet(en, note) {
    if (!en || en.total == null) return `<p>Für die Schätzung fehlt noch der Grundumsatz von Garmin (so viel verbrennt dein Körper in Ruhe). Er kommt mit dem nächsten Garmin-Abgleich, danach steht hier die Zahl.</p>`;
    const days = (n) => (n === 1 ? "des letzten Tages" : `der letzten ${n}&nbsp;Tage`);
    const rows = [
      kcalRow("Grundumsatz", `Ruhe-Verbrauch laut Garmin, typischer Wert ${days(en.bmr.n)}`, kcalVal(en.bmr.kcal)),
      kcalRow(`Alltag (Ø ${EC.everydayDays}&nbsp;Tage)`,en.everyday.n ? `Bewegung ohne Training laut Garmin, aus ${en.everyday.n}&nbsp;${en.everyday.n === 1 ? "Tag" : "Tagen"} ohne Schwimmen` : "noch keine Garmin-Werte", kcalVal(en.everyday.kcal)),
      ...(en.training.length
        ? en.training.map((t) => kcalRow(esc(t.title), [t.cat === "event" ? "Termin" : (CATS[t.cat] || CATS.other).label, fmtMin(t.min), KCAL_HOW[t.how]].join(" · "), kcalVal(t.kcal)))
        : [kcalRow("Training", "heute keins", kcalVal(0))]),
      ...(en.trend.add ? [kcalRow(`Gewicht sinkt seit ${span(EC.trend.days, true)} (−${nf(en.trend.drop, 1)}&nbsp;kg)`, "Zuschlag", kcalVal(en.trend.add, "+"))] : []),
      kcalRow("Summe", `auf ${nf(EC.round)} kcal gerundet`, `<b>ca. ${nf(en.total)}<small>kcal</small></b>`),
    ];
    return `<p>So viel solltest du heute mindestens essen, damit du nicht im Defizit trainierst.</p>
      <div class="card list-card sheet-list kcal-list"><ul class="ios-list">${rows.join("")}</ul></div>
      <p class="muted">Das ist eine grobe Schätzung, gerechnet mit ${nf(en.kg, 1)}&nbsp;kg. Schwimmen rechnet die Seite selbst aus Zeit und Tempo, weil dabei kein Puls aufgezeichnet wird. Erledigte Einheiten zählen mit dem echten Wert, sobald sie da sind.${note ? ` ${note}` : ""} Regelmäßiges Wiegen morgens (mindestens ${EC.trend.minWeighings}× in ${span(EC.trend.days, true)}) macht die Schätzung genauer.</p>`;
  }
  // Zeile unter „Heute dran“; Antippen öffnet die Aufschlüsselung (Blatt über HELP.kcal)
  const foodRow = (title, txt, html) => {
    HELP.kcal = { title, html };
    return `<button type="button" class="kcal-line" data-info="kcal" aria-haspopup="dialog"><span>${txt}</span>${CHEV_R}</button>`;
  };
  function kcalLine(en, note) {
    return en ? foodRow("Essen heute", en.total != null ? `Essen heute: mindestens ca. <b>${nf(en.total)}&nbsp;kcal</b>` : "Essen heute: noch keine Schätzung", () => kcalSheet(en, note)) : "";
  }
  // Carb-Loading und Wettkampf: dort zählen die Kohlenhydrate (js/fuel.js), nicht die Kalorien-Untergrenze
  function foodLine(now, planned, note) {
    const load = FU && FUEL ? FU.loading({ season: SEASON, date: ymdLocal(now), kg: D.athlete.weightKg, cfg: FUEL }) : null;
    const race = planned.find((x) => x.sport === "event" && !x.status), f = race && fuelOf(race), g = (x) => `<b>${nf(x[0])}–${nf(x[1])}&nbsp;g</b>`;
    if (load) return foodRow("Carb-Loading", `Essen heute: ${g(load.g)} Kohlenhydrate`, () => `<p>${esc(load.text)}</p>
      <p>Das sind allein rund ${nf(load.kcal[0])}–${nf(load.kcal[1])}&nbsp;kcal, also mehr als sonst. So ist es gewollt: Muskeln und Leber füllen ihren Vorrat für morgen${load.days > 1 ? " und übermorgen" : ""}. Verteil es auf viele kleine Portionen und trink dazu.</p>
      <p class="muted">Richtwert ${FUEL.loading.gPerKg.join("–")}&nbsp;g pro Kilogramm und Tag, gerechnet mit ${nf(D.athlete.weightKg, 1)}&nbsp;kg. Ein bis zwei Kilo mehr auf der Waage sind dabei normal, das ist Wasser.</p>`);
    if (f) return foodRow("Verpflegung im Rennen", `Im Rennen: ${g(f.perH)} Kohlenhydrate pro Stunde`, () => `<p>${esc(f.text)}</p><p>Iss und trink nach der Uhr, nicht nach Hunger: früh anfangen, dann alle 15–20&nbsp;Minuten eine kleine Portion. Nur, was du im Training getestet hast.</p>${RPC ? `<p><a class="btn-text rp-link" href="#plan-rennen">Rennplan öffnen</a></p>` : ""}`);
    return kcalLine(energyToday(now, planned), note);
  }

  const LEVELS = [
    { label: "Bereit", cls: "good", text: "Plan wie vorgesehen." },
    { label: "Moderat", cls: "warn", text: "Intensität reduzieren." },
    { label: "Eingeschränkt", cls: "warn", text: "Nur locker trainieren." },
    { label: "Erholung", cls: "bad", text: "Heute regenerieren." },
  ];

  /* ---------- Flex: Ausstattung & Tagesvorschlag ---------- */
  const EQ_KEY = "ironman.flexEquipment";
  function loadEquipment() {
    try { const v = JSON.parse(store.get(EQ_KEY) || "null"); if (Array.isArray(v) && v.length) return v; } catch (e) { /* ignore */ }
    return (FCFG.defaultEquipment || ["gym", "treadmill", "runOutside"]).slice();
  }
  function saveEquipment(list) { store.set(EQ_KEY, JSON.stringify(list)); }
  // Grobe Zone-2-Pace aus den letzten gewerteten Läufen (Median −10 / +20 s), null solange keine Daten
  function z2PaceRange() {
    if (!Z2DATA) return null;
    const vals = Z2DATA.activities.filter((r) => r.pace).slice(-5).map((r) => r.pace.sec).sort((a, b) => a - b);
    if (!vals.length) return null;
    const med = vals[Math.floor(vals.length / 2)];
    return [med - 10, med + 20];
  }
  function paceHint() {
    const r = z2PaceRange();
    return r ? `ca. ${mmss(r[0])}–${mmss(r[1])} /km` : null;
  }


  // Wochen-Minimum als drei konzentrische Ringe (außen Gym, Mitte Ausdauer, innen Schwimmen), daneben die Werte in Ringfarbe
  // Aufziehen nur in der ersten Sekunde nach dem Laden; wird „Heute“ währenddessen neu gezeichnet
  // (z. B. wenn die Zone-2-Daten eintreffen), läuft die Animation an derselben Stelle weiter.
  const RING_MS = 800;
  let ringsT0 = null;
  function ringsBlock(wk) {
    const by = Object.fromEntries(wk.items.map((x) => [x.key, x]));
    const R = [["gym", "Gym", "strength"], ["endurance", "Ausdauer", "run"], ["swim", "Schwimmen", "swim"]].filter(([k]) => by[k]);
    if (ringsT0 == null) ringsT0 = performance.now();
    const elapsed = performance.now() - ringsT0;
    const svg = C.rings({
      size: 200, stroke: 16, gap: 4, animate: elapsed < RING_MS, animDelay: elapsed,
      items: R.map(([k, , cat]) => ({ frac: by[k].need ? by[k].have / by[k].need : 1, color: `var(--${cat})` })),
      aria: `Wochen-Minimum: ${R.map(([k, l]) => `${l} ${by[k].have} von ${by[k].need}`).join(", ")}`,
    });
    const rest = FX.minimumRest(wk);
    return `<div class="rings-head"><h3>Wochen-Minimum</h3><span class="ht-time">${wk.ok ? "erfüllt ✓" : `Woche ab ${dmS(wk.weekStart)}`}</span></div>
      <div class="rings-body">${svg}
        <div class="ring-legend">${R.map(([k, l, cat]) => `<div class="c-${cat}"><span class="rl-name">${l}</span><span class="rl-val"><b>${by[k].have}</b>/${by[k].need}</span></div>`).join("")}</div>
      </div>
      ${rest ? `<p class="ring-note">Fehlt noch: ${esc(rest)}</p>` : ""}`;
  }
  // „Heute dran“: kompakte Zeilen (Titel, Wert, eine Zeile); Antippen klappt die Details auf
  let todayOpen = null;
  const PIN = '<path d="M8 14.5s-4.6-4.3-4.6-7.9a4.6 4.6 0 0 1 9.2 0c0 3.6-4.6 7.9-4.6 7.9z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="8" cy="6.6" r="1.7" fill="currentColor"/>';
  function dueRows(rows) {
    return rows.map((r) => `<li>
        <button type="button" class="ios-row due-row" data-open="${r.key}" aria-expanded="${todayOpen === r.key}" aria-controls="due-${r.key}">
          ${rowIcon(r.cat)}
          <span class="row-main"><span class="row-cat c-${r.cat}">${r.label}</span><span class="row-title">${r.value}</span>${r.line ? `<span class="row-sub">${r.line}</span>` : ""}</span>${CHEV_R}
        </button>
        <div class="due-detail" id="due-${r.key}"${todayOpen === r.key ? "" : " hidden"}>${r.detail}</div></li>`).join("");
  }
  // Ausstattung in fester Reihenfolge (Gym zuerst), Bezeichnungen aus js/flex.js
  const EQ_ORDER = ["gym", "pool", "treadmill", "runOutside", "bike", "heat"];
  const EQ_LABEL = () => {
    const all = FX ? FX.EQUIPMENT : {};
    return Object.fromEntries(EQ_ORDER.filter((k) => all[k]).map((k) => [k, all[k]]).concat(Object.entries(all).filter(([k]) => !EQ_ORDER.includes(k))));
  };
  function equipRow(eq) {
    const names = Object.entries(EQ_LABEL()).filter(([k]) => eq.includes(k)).map(([, l]) => l);
    return `<li><button type="button" class="ios-row" id="equipBtn" aria-haspopup="dialog" aria-controls="equipSheet">
        <span class="row-ic c-other"><svg class="ic" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">${PIN}</svg></span>
        <span class="row-main"><span class="row-title">Vor Ort: <span class="muted">${esc(names.join(", ") || "nichts gewählt")}</span></span></span>${CHEV_R}
      </button></li>`;
  }
  // Blatt „Vor Ort“: Schalter je Ausstattung (mindestens eine bleibt an)
  function renderEquipList() {
    const eq = loadEquipment();
    $("#equipList").innerHTML = Object.entries(EQ_LABEL()).map(([k, label]) => `<li class="ios-row eq-row" data-eq-row="${k}">
        <span class="row-main"><span class="row-title" id="eqlbl-${k}">${esc(label)}</span></span>
        <button type="button" class="switch" role="switch" aria-checked="${eq.includes(k)}" aria-labelledby="eqlbl-${k}" data-eq="${k}"><span class="knob"></span></button></li>`).join("");
  }

  const seasonOver = (now) => PHASES.length > 0 && now >= PHASES[PHASES.length - 1].end;
  // Ziel-Zeilen zu einer geplanten Gym-Einheit: Split aus dem Titel („Leg Day“, „Oberkörper“)
  const gymTargets = (title) => { const p = GYM ? GYM.parseGymTitle(title, "", GCFG) : null; return p ? targetLine(p.split) : ""; };
  function today() {
    const now = nowDate();
    const rd = readiness();
    // Garmin-Werte nicht von heute (z. B. morgens vor dem ersten Abgleich): als „gestern“ markiert, ohne Wirkung auf den Plan
    const isOld = !!rd && !rd.fresh;
    const lv = rd ? (isOld ? { cls: "neutral", label: rd.when || "alt" } : LEVELS[rd.level]) : null;
    let main, hintList;
    if (FLEX.active && FX) {
      const eq = loadEquipment();
      hintList = dayHints(now, [], rd);
      const sg = FX.suggestFlex({ now, acts: flexActs, equipment: eq, level: planLevel(rd), cfg: FCFG, zones: D.zones.hr, paceHint: paceHint(), runMax: runMax(now) });
      const e = sg.endurance, ecat = e ? (e.type === "swim" ? "swim" : e.type === "bike" ? "bike" : "run") : "run";
      const g = sg.gym;
      // Kalorien: offenes Gym zählt mit der eigenen typischen Dauer, die freiwillige Ausdauer erst, wenn sie gemacht ist
      const gymOpen = g.rest || g.done || g.skip ? [] : [{ title: `Gym: ${g.title}`, sport: "strength", min: null, typical: true }];
      const rows = [
        { key: "gym", cat: "strength", label: "Gym", value: esc(g.title),
          line: g.rest ? "Regeneration" : g.done ? "heute erledigt" : g.skip ? "kein Gym vor Ort" : "nächster Split",
          detail: `<p>${esc(g.detail)}</p>${g.rest ? "" : targetLine(sg.next && sg.next.split)}` },
        { key: "endu", cat: ecat, label: "Ausdauer",
          value: e ? `${esc(e.title)} · ${e.minutes} min` : planLevel(rd) >= 3 ? "Heute keine Ausdauer" : "Keine passende Ausstattung",
          line: e ? (e.done ? "erledigt" : e.forMinimum ? "fürs Wochen-Minimum" : "optional") : "",
          detail: `${e ? `<p>${esc(e.detail)}</p>` : `<p>${planLevel(rd) >= 3 ? "Heute regenerieren." : "Unter „Vor Ort“ auswählen, was du heute nutzen kannst."}</p>`}${sg.notes.length ? `<p class="due-note">${sg.notes.map(esc).join("<br>")}</p>` : ""}` },
      ];
      // ohne Wochen-Minimum (flex.minimum: null) keine Ringe
      main = `<div class="card today-main-card">${sg.week ? ringsBlock(sg.week) : ""}
        <div class="mini-title"${sg.week ? "" : ' style="margin-top:0"'}>Heute dran</div>
        <ul class="ios-list ic due-list">${dueRows(rows)}${equipRow(eq)}${tomorrowRow(now)}</ul>${kcalLine(energyToday(now, gymOpen), "Die Ausdauer ist auf der Reise freiwillig und zählt erst, wenn du sie gemacht hast.")}</div>`;
    } else {
      const { day, sessions } = suggestion(now, rd), cp = currentPhase(now);
      const ev = day.event;
      hintList = dayHints(now, sessions, rd);
      const rows = sessions.map((s, i) => {
        const isEvent = s.sport === "event";
        const label = s.type === "rest" ? "Pause"
          : isEvent ? (ev && ev.type === "main" ? "Rennen" : ev && ev.type === "training" ? "Termin" : "Wettkampf")
          : CATS[s.sport] ? CATS[s.sport].label : "Training";
        const kind = isEvent ? "heute" : PV.kindWord(s);
        const note = i === 0 && day.note && day.kind === "plan" ? day.note : "";
        const cat = isEvent ? "activity" : CATS[s.sport] ? s.sport : "other";
        // schon erledigt (heute oder an einem getauschten Tag) oder durch Wintersport ersetzt: Haken statt Vorschlag
        if (s.status) return { key: `session${i}`, cat, label, value: esc(s.title), line: PV.sessionLine(s, PV_UI), detail: sessionDetail(s) };
        const f = fuelOf(s);
        return { key: `session${i}`, cat, label,
          value: s.min != null ? `${esc(s.title)} · ${fmtMin(s.min)}` : esc(s.title),
          line: [kind, s.when, s.changed ? "angepasst" : "", f && !isEvent ? f.short : ""].filter(Boolean).join(", "),
          detail: sessionDetail(s, { note }) };
      });
      // freie Phase mit Lauf-Anker (phases[].anchor): eine Erinnerung ohne Soll, an schlechten Tagen Pause
      const anchor = PL && !rows.length ? PL.runAnchor(SEASON, ymdLocal(now), PLAN_ACTS) : null;
      if (anchor) {
        const tired = planLevel(rd) >= 3, z = D.zones.hr[1];
        rows.push({ key: "session0", cat: "other", label: "Training", value: tired ? "Heute eher Pause" : "Nach Gefühl", line: tired ? "deine Bereitschaft ist niedrig" : "worauf du Lust hast",
          detail: `<p>${tired ? "Dein Körper ist heute noch müde. Eine Pause oder ein Spaziergang bringt jetzt mehr als Training." : "Kein Plan und kein Soll. Trainiere, was dir Spaß macht, und hör auf, bevor es zäh wird."}</p>` });
        rows.push({ key: "anchor", cat: "run", label: "Anker", value: esc(anchor.title), line: anchor.line,
          detail: `<p>Ganz locker in Zone 2 (${z[0]}–${z[1]} bpm), nach Puls, nicht nach Tempo. An welchem Tag, ist egal.</p><p>Sehnen und Gelenke brauchen am längsten, bis sie sich wieder ans Laufen gewöhnt haben. Mit ein paar kurzen Läufen wird der Planstart am ${dmS(parse(SEASON.weekFrom))} leichter.</p>` });
      }
      if (!rows.length) rows.push({ key: "session0", cat: "other", label: "Training", value: seasonOver(now) ? "Saison abgeschlossen" : "Kein Plan für heute", line: "frei",
        detail: seasonOver(now) ? "<p>Der Plan ging bis zum Renntag. Trainiere nach Gefühl. Für ein neues Ziel sag Claude Code Rennen und Datum.</p>"
          : "<p>Für heute steht in der Wochenvorlage nichts (außerhalb der Saison oder Phase ohne Stundenziel). Trainiere nach Gefühl.</p>" });
      if (cp) rows.push({ key: "phase", cat: "activity", label: "Phase", value: esc(cp.short), line: window.Phases.leftText(cp, now),
        detail: `<p>${esc(hoursText(cp))}.</p>${cp.focus && cp.focus.length ? `<ul class="due-focus">${cp.focus.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}` });
      main = `<div class="card today-main-card"><div class="mini-title" style="margin-top:0">Heute dran</div><ul class="ios-list ic due-list">${dueRows(rows)}${tomorrowRow(now)}</ul>${foodLine(now, sessions)}</div>`;
    }
    // Bereitschaft: großer Ring, daneben HRV, Ruhepuls und Schlaf (neuester Wert, mit Tag, wenn er nicht von heute ist)
    const formSub = rd ? (isOld ? [`Wert ${rd.when === "gestern" ? "von gestern" : rd.when || "nicht von heute"} – passt den Plan heute nicht an`]
      : [rd.notes.length ? `Grund: ${rd.notes.join(", ")}` : "", ...(rd.hints || [])]).filter(Boolean).join(" · ") : "";
    const formCard = `<div class="card t-ready">${!rd
      ? `<div class="k-head"><span>Bereitschaft</span></div><p class="muted t-none">${CLK.test ? "Testansicht: ohne Garmin-Bereitschaft, Ist-Werte nur bis heute."
        : "Noch keine Garmin-Daten. Sobald Garmin verbunden ist, passt sich der Vorschlag täglich an Schlaf, HRV, Body Battery &amp; Co. an."}</p>`
      : `<div class="k-head"><span>Bereitschaft</span><span class="badge ${lv.cls}">${esc(lv.label)}</span></div>
        <div class="t-ready-body">
          <a class="t-ring" href="#erholung-readiness" aria-label="Bereitschaft ${rd.R} von 100, ${esc(lv.label)}. Verlauf öffnen">${C.rings({ size: 180, stroke: 12, items: [{ frac: rd.R / 100, color: isOld ? "var(--text-2)" : "var(--ready-ring)" }], aria: "" })}<b>${rd.R}</b></a>
          <ul class="t-vals">${[["hrv", "HRV", "hrv", (v) => `${nf(v)} ms`], ["rhr", "Ruhepuls", "rhr", (v) => `${nf(v)} bpm`], ["sleep", "Schlaf", "sleepH", (v) => `${hm(v * 3600)} h`]].map(([key, l, field, show]) => {
            const d = gLast(field), when = d ? dayLabel(d.date) : "";
            return d ? `<li><a href="#${metricHash(MX.byKey[key])}"><span>${l}${when === "Heute" ? "" : ` <small>${when === "Gestern" ? "gestern" : when}</small>`}</span><b>${show(d[field])}</b></a></li>` : "";
          }).join("")}</ul>
        </div>
        ${formSub ? `<p class="t-note">${esc(formSub)}</p>` : ""}${isOld ? `<ul class="ios-list ic t-garmin">${garminRow()}</ul>` : ""}`}</div>`;
    const rc = raceCount(now), pr = prediction();
    const numCard = (href, label, right, value, unit, sub) => `<a class="card t-num tile-link" href="${href}"><span class="k-head"><span>${label}</span><span>${right}</span></span>
      <span class="t-big">${value}${unit ? `<small>${unit}</small>` : ""}</span>${sub ? `<span class="t-sub">${esc(sub)}</span>` : ""}</a>`;
    const side = numCard("#plan-rennen", esc(rc.name), dmS(race), rc.over ? "vorbei" : rc.days || "Heute", rc.over || !rc.days ? "" : rc.days === 1 ? "Tag" : "Tage", rc.sub)
      + (pr ? numCard("#rennen", "Prognose", `Ziel ${hm(goalSec())}`, hm(pr.total.realistic), "h", `Spanne ${hm(pr.total.optimistic)}–${hm(pr.total.conservative)}`) : "");
    const hintsOf = (strong) => hintCard(hintList.filter((h) => (h.level === "strong") === strong));
    $("#today").innerHTML = `${formCard}<div class="t-main">${hintsOf(true)}${main}${hintsOf(false)}</div><div class="t-side">${side}</div>
      <div class="t-foot"><a class="card week-card tile-link" id="weekCard" href="#heute-woche"></a><div class="card today-since"><div id="sinceBox"></div></div></div>`;
    // Details auf-/zuklappen (ohne neu zu zeichnen)
    $("#today").querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => {
      const key = b.dataset.open, open = todayOpen !== key;
      $("#today").querySelectorAll("[data-open]").forEach((x) => { x.setAttribute("aria-expanded", "false"); const d = $(`#due-${x.dataset.open}`); if (d) d.hidden = true; });
      todayOpen = open ? key : null;
      b.setAttribute("aria-expanded", String(open));
      const d = $(`#due-${key}`); if (d) d.hidden = !open;
    }));
    const eqBtn = $("#equipBtn");
    if (eqBtn) eqBtn.addEventListener("click", (e) => { renderEquipList(); openSheet("equipSheet", e.currentTarget); });
    setupHints($("#today"));
    renderSince(now);
    renderWeekCompact(now);
    if (wks.open) renderWeek(now);
  }

  /* ---------- Wochenzusammenfassung (js/weekly.js) – feste Regeln, keine KI ---------- */
  const WK = window.Weekly, WCFG = window.TRAINING.weekly || {};
  let wkOffset = null;   // 0 = laufende Woche, 1 = Vorwoche …
  const TREND = { up: ["↑", "höher als in der Vorwoche"], down: ["↓", "niedriger als in der Vorwoche"], flat: ["→", "etwa wie in der Vorwoche"] };
  const REC_FMT = { sleepH: (v) => `${hm(v * 3600)}<small>h</small>`, sleepScore: (v) => nf(v), hrv: (v) => `${nf(v)}<small>ms</small>`, rhr: (v) => `${nf(v)}<small>bpm</small>` };
  const REC_CAT = { sleepH: "sleep", sleepScore: "sleep", hrv: "heart", rhr: "heart" };
  // Wochenrückblick für die Woche ab weekStart (js/weekly.js)
  const weekSummary = (now, weekStart) => WK.weeklySummary({
    acts, gymSessions: GYM_VIEW, garminDays: gDays, garminLoads: G_LOADS, today: now, weekStart,
    cfg: { weekly: WCFG, flex: FCFG, gym: GCFG, sinceLast: window.TRAINING.sinceLast || {} },
    equipment: FLEX.active ? loadEquipment() : null,
    legsDue: legsPlanned(ymdLocal(weekStart), ymdLocal(new Date(Math.min(now, addDays(weekStart, 6))))),
  });
  const wkDm = (iso) => fmtDate(parse(iso), { day: "2-digit", month: "2-digit" });
  // Soll/Ist einer Woche (js/plan.js): Soll aus der Wochenvorlage (null = kein Soll: Reise, vor dem Wiedereinstieg),
  // Ist aus Strava und Garmin ohne Doppelte. Laufende Woche: dazu das Soll bis einschließlich heute.
  const hDec = (x) => { const r = Math.round(x * 10) / 10; return nf(r, r % 1 ? 1 : 0); };
  function weekPlan(mon, now) {
    if (!PL || !PL.weekActual || !SEASON) return null;
    const iso = ymdLocal(mon), soll = PL.weekTargets(SEASON, iso);
    if (!soll) return null;
    const todayIso = ymdLocal(now), running = todayIso >= iso && todayIso <= ymdLocal(addDays(mon, 6));
    const events = (PL.eventList(SEASON, now) || []).filter((e) => e.type !== "camp" && e.date >= iso && e.date <= ymdLocal(addDays(mon, 6)) && e.durationH > 0);
    return { soll, ist: PL.weekActual(PLAN_ACTS, iso, SEASON), upTo: running ? PL.weekTargets(SEASON, iso, { until: todayIso }) : null, events };
  }
  // Wochenblatt: je Disziplin ein Balken Ist gegen Soll, feiner Strich = Soll bis heute
  function sollIstBlock(wp) {
    if (!wp) return "";
    const { soll, ist, upTo } = wp;
    const row = (label, color, a, b, mark, cls = "") => {
      const bar = b > 0 ? `<span class="si-track" aria-hidden="true"><i class="si-fill" style="width:${Math.min(100, (a / b) * 100)}%;background:${color}"></i>${mark != null ? `<i class="si-mark" style="left:${Math.min(100, (mark / b) * 100)}%"></i>` : ""}</span>` : `<span class="si-track none" aria-hidden="true"></span>`;
      // Vorlesen: „1,5 Stunden von 6,8 Stunden“ (Einzahl nur bei genau 1, js/plan.js hoursWords)
      const sr = `${b > 0 ? `${PL.hoursWords(a)} von ${PL.hoursWords(b)}` : PL.hoursWords(a)}${mark != null && b > 0 ? `, Soll bis heute ${PL.hoursWords(mark)}` : ""}`;
      return `<li class="si-row ${cls}"><span class="si-label">${label}</span>${bar}<span class="si-val"><span aria-hidden="true">${b > 0 ? `${hDec(a)} / ${hDec(b)}` : hDec(a)}&nbsp;h</span><span class="sr-only">${sr}</span></span></li>`;
    };
    const rows = [["swim", "Schwimmen"], ["bike", "Rad"], ["run", "Laufen"], ["strength", "Kraft"]]
      .filter(([k]) => soll[k] > 0 || ist[k] > 0)
      .map(([k, l]) => row(l, CATS[k].color, ist[k], soll[k], upTo ? upTo[k] : null));
    // Termine (Wettkampf): Soll = Dauer des Termins, Ist = was am Termin-Tag aufgezeichnet ist
    if (soll.event > 0 || ist.event > 0) rows.push(row("Wettkampf", "var(--accent)", ist.event, soll.event, upTo ? upTo.event : null));
    if (ist.winter > 0) rows.push(row("Wintersport", CATS.winter.color, ist.winter, 0, null));
    rows.push(row("Gesamt", "var(--text-2)", ist.planned, soll.total, upTo ? upTo.total : null, "total"));
    const notes = [
      wp.events.length ? `Soll inkl. ${wp.events.map((e) => `${esc(evShort(e))} ${fmtMin(Math.round(e.durationH * 60)).replace(" ", "&nbsp;")}`).join(", ")}.` : "",
      ist.winter > 0 ? "Wintersport zählt nur zu Gesamt." : "",
      ist.other > 0 ? `Nicht im Soll: ${hDec(ist.other)}&nbsp;h Sonstiges${ist.alpine > 0 ? `, davon Ski alpin ${hDec(ist.alpine)}&nbsp;h` : ""}.` : "",
      upTo ? "Der Strich im Balken zeigt das Soll bis heute." : "",
    ].filter(Boolean);
    return `<div class="mini-title">Ist / Soll</div><ul class="si-list">${rows.join("")}</ul>${notes.length ? `<p class="muted wk-note">${notes.join(" ")}</p>` : ""}`;
  }
  // Heute: kompakte Karte – Highlight-Zeile und 3 große Werte; Antippen öffnet die ganze Woche (#heute-woche)
  function renderWeekCompact(now) {
    const box = $("#weekCard");
    if (!box) return;
    if (!WK) { box.hidden = true; return; }
    const start = WK.defaultWeekStart(now), s = weekSummary(now, start);
    const sameAsRings = ymdLocal(start) === ymdLocal(monday(now));   // die Ringe zeigen die laufende Woche
    const hl = s.highlight && !(sameAsRings && s.highlight.type === "minimum") ? s.highlight : null;   // Minimum zeigen schon die Ringe
    const L = s.load, wp = weekPlan(start, now);
    const stats = [
      // mit Soll: „Ist / Soll“ (Soll = weekTargets dieser Woche), ohne Soll wie bisher nur die Stunden
      wp ? ["Ist / Soll", `${hDec(wp.ist.planned)}<small>/&nbsp;${hDec(wp.soll.total)}&nbsp;h</small>`] : ["Stunden", s.empty ? "–" : `${nf(s.totalSec / 3600, 1)}<small>h</small>`],
      ["Einheiten", `${s.count}`],
      ["Belastung", L && L.sum != null ? nf(L.sum) : "–"],
    ];
    box.innerHTML = `<div class="wk-cap"><span class="wk-cap-title">Woche</span><span class="wk-cap-range">${wkDm(s.monday)} – ${wkDm(s.sunday)}${s.running ? " · läuft noch" : ""}</span>${CHEV_R}</div>
      ${hl ? `<p class="wk-hl"><span aria-hidden="true">★</span><span>${esc(hl.short || hl.text)}</span></p>` : ""}
      <div class="wk-stats${wp ? " has-soll" : ""}">${stats.map(([l, v]) => `<div class="kpi"><div class="label">${l}</div><div class="value">${v}</div></div>`).join("")}</div>
      <span class="sr-only">, ganze Woche öffnen</span>`;
  }
  // Blatt „Woche“: der komplette Rückblick mit Blättern zwischen den Wochen
  function renderWeek(now) {
    const box = $("#weekBody");
    if (!box || !WK) return;
    const thisMon = monday(now), maxBack = (WCFG.weeksBack || 8) - 1;
    if (wkOffset == null) wkOffset = Math.round((thisMon - WK.defaultWeekStart(now)) / (7 * DAY));
    const s = weekSummary(now, addDays(thisMon, -7 * wkOffset));
    const dm = wkDm;
    const sp = s.gym.splits;
    const splitTxt = [["Oberkörper", sp.Oberkörper], ["Legs", sp.Legs]].filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).concat(sp.ohne ? [`${sp.ohne} ohne Split`] : []).join(", ");
    const sport = (x) => `<span class="wk-sport"><i class="swatch" style="background:${CATS[x.cat].color}"></i>${CATS[x.cat].label} ${x.count}×, ${durTxt(x.sec)}</span>`;
    const endu = s.sports.filter((x) => x.cat !== "other"), other = s.sports.find((x) => x.cat === "other");
    const pct = s.totalDiffPct;
    const rows = [
      ["Gym", s.gym.count ? `${s.gym.count}× Gym${splitTxt ? `: ${splitTxt}` : ""}${s.gym.goals ? `<div class="wk-sub">Ziele erreicht: ${s.gym.goals.reached}/${s.gym.goals.total}</div>` : ""}${s.gym.lifts.length ? `<div class="muted wk-sub">${s.gym.lifts.map((l) => esc(l.text)).join("<br>")}</div>` : ""}` : `<span class="muted">kein Gym</span>`],
      ["Ausdauer", (endu.length ? endu.map(sport).join("") : `<span class="muted">keine</span>`) + (other ? sport(other) : "")],
    ];
    if (s.minimum) rows.push(["Minimum", s.minimum.ok ? `<span class="wk-ok">✓ erfüllt</span>` : `${s.running ? "fehlt noch" : "gefehlt"}: ${s.minimum.missing.map(esc).join(", ")}`]);
    box.innerHTML = `
      <div class="week-head">
        <div class="week-nav">
          <button type="button" class="chip" data-wk="1" aria-label="Ältere Woche"${wkOffset >= maxBack ? " disabled" : ""}>←</button>
          <span class="week-range">${dm(s.monday)} – ${dm(s.sunday)}</span>
          <button type="button" class="chip" data-wk="-1" aria-label="Neuere Woche"${wkOffset <= 0 ? " disabled" : ""}>→</button>
        </div>
      </div>
      ${s.running ? `<div class="wk-running"><span class="badge neutral">läuft noch</span></div>` : ""}
      ${s.highlight ? `<p class="wk-hl"><span aria-hidden="true">★</span><span>${esc(s.highlight.text)}</span></p>` : `<p class="muted" style="margin:10px 0 0">Keine Einheiten in dieser Woche.</p>`}
      ${s.empty ? "" : `<div class="mtiles">${htile({ mini: true, cat: "activity", label: "Gesamt", value: `${nf(s.totalSec / 3600, 1)}<small>h</small>`, sub: s.avg4Sec ? `Ø 4 Wochen davor ${nf(s.avg4Sec / 3600, 1)}&nbsp;h (${pct > 0 ? "+" : pct < 0 ? "−" : "±"}${Math.abs(pct)}&nbsp;%)` : "" })}${htile({ mini: true, cat: "other", label: "Einheiten", value: `${s.count}`, sub: s.running ? "Woche läuft noch" : "" })}</div>`}
      ${sollIstBlock(weekPlan(parse(s.monday), now))}
      ${s.empty ? "" : `<div class="mini-title">Training</div><dl class="wk-dl">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`}
      ${loadBlock(s)}
      ${s.recovery ? `<div class="mini-title">Erholung (Garmin, Ø der Woche)</div>
        <div class="mtiles four">${s.recovery.map((r) => htile({ mini: true, cat: REC_CAT[r.key] || "other", label: r.label, value: r.value == null ? "–" : REC_FMT[r.key](r.value),
          time: r.trend ? `<em class="wk-trend" title="${TREND[r.trend][1]}">${TREND[r.trend][0]}</em><span class="sr-only">${TREND[r.trend][1]}</span>` : "" })).join("")}</div>` : ""}
      ${s.hints.length ? `<div class="mini-title">Hinweise</div><ul class="wk-hints">${s.hints.map((h) => `<li${h.strong ? ' class="wk-hint-strong"' : ""}>${h.strong ? `<span class="badge warn">Wiedereinstieg</span> ` : ""}${esc(h.text)}</li>`).join("")}</ul>` : ""}
      <ul class="ios-list ic wk-link">${copyRow()}</ul>`;
    box.querySelectorAll("[data-wk]").forEach((b) => b.addEventListener("click", () => {
      wkOffset = Math.min(maxBack, Math.max(0, wkOffset + Number(b.dataset.wk)));
      renderWeek(now);
      const again = box.querySelector(`[data-wk="${b.dataset.wk}"]`);
      if (again && !again.disabled) again.focus({ preventScroll: true });
    }));
    // Belastungsdiagramm: Tooltip je Woche, Antippen wählt die Woche
    if (s.load) loadChart(box.querySelector(".load-box"), s.load, now);
  }

  // Trainingsbelastung (Garmin) – nur echte Werte, Einheiten ohne Wert werden genannt statt geschätzt
  // von unten nach oben (Kraft-Indigo und Ausdauer-Blau nie nebeneinander, Wintersport-Lila oben)
  const LOAD_ORDER = ["strength", "other", "endurance", "winter"];
  const LOAD_COLORS = { strength: "var(--strength)", endurance: "var(--cat1)", winter: "var(--winter)", other: "var(--other)" };
  const LOAD_LABEL = { strength: "Kraft", endurance: "Ausdauer", winter: "Wintersport", other: "Sonstiges" };
  const LOAD_STATUS = { LOW: "niedrig", OPTIMAL: "optimal", HIGH: "hoch", VERY_HIGH: "sehr hoch" };
  function loadChart(box, L, now) {
    if (!box) return;
    const weeks = L.weeks.slice().reverse(), sel = weeks.length - 1 - L.index, cur = weeks.length - 1;   // älteste links, aktuelle Woche rechts
    const ax = C.zeroAxis(Math.max(1, ...weeks.map((w) => w.total)));
    const aria = `Trainingsbelastung der letzten ${weeks.length} Wochen (Garmin): ${weeks.map((w) => `${dmS(parse(w.monday))} ${w.n ? nf(w.total) : "keine Werte"}`).join(", ")}`;
    const wk = (w) => ({ label: "Trainingsbelastung", value: w && w.n ? nf(w.total) : "–", period: w ? range(parse(w.monday), addDays(parse(w.monday), 6)) : "",
      detail: w && w.n ? selRows(LOAD_ORDER.slice().reverse().filter((k) => w[k] > 0).map((k) => [LOAD_COLORS[k], "", `${LOAD_LABEL[k]} ${nf(w[k])}`])) : "keine Belastungswerte" });
    const pct = L.diffPct;
    const summary = { ...wk(weeks[sel]), value: L.sum == null ? "–" : nf(L.sum),
      period: `${weeks[sel] ? range(parse(weeks[sel].monday), addDays(parse(weeks[sel].monday), 6)) : ""}${L.prevSum != null ? `, Vorwoche ${nf(L.prevSum)}${pct != null ? ` (${pct > 0 ? "+" : pct < 0 ? "−" : "±"}${Math.abs(pct)}&nbsp;%)` : ""}` : ""}` };
    mount(box, (W) => {
      box.innerHTML = C.barChart({
        width: W, height: C.SMALL, aria, maxBar: 26, currentBg: "var(--surface-2)", y: { ...ax, fmt: tickFmt(ax) },   // aktuelle Woche neutral
        bands: weeks.map((w, i) => ({
          label: dmS(parse(w.monday)), current: i === cur, selected: i === sel && i !== cur, topLabel: i === sel && w.n ? nf(w.total) : null,
          stacks: LOAD_ORDER.map((k) => ({ v: w[k], color: LOAD_COLORS[k] })),
        })),
      });
      // Hovern zeigt die Woche oben im Kopf; Antippen/Klicken wählt die Woche für die ganze Karte
      bindSel(box, { summary, select: (i) => wk(weeks[i]), pick: (i) => { wkOffset = weeks.length - 1 - i; renderWeek(now); } });
    });
  }
  // Zeile zur Detailansicht Trainingsbelastung (Wochensummen, akut/chronisch)
  const loadLink = () => (MX && MX.byKey.belastung ? `<ul class="ios-list ic wk-link"><li><a class="ios-row" href="#${metricHash(MX.byKey.belastung)}">${rowIcon("activity", "trend")}<span class="row-main"><span class="row-title">Trainingsbelastung</span><span class="row-sub">Alle Wochen und akut/chronisch</span></span>${CHEV_R}</a></li></ul>` : "");
  function loadBlock(s) {
    const L = s.load;
    if (!L) return G.loads ? "" : `<div class="mini-title">Belastung (Garmin) ${infoBtn("load", "Belastung")}</div><p class="muted wk-note">Belastungswerte kommen mit dem nächsten Garmin-Update.</p>`;
    const pct = L.diffPct;
    const head = L.sum == null ? `<span class="muted">Keine Belastungswerte in dieser Woche.</span>`
      : `Trainingsbelastung: <b>${nf(L.sum)}</b>${L.prevSum != null ? ` <span class="muted" style="white-space:nowrap">(Vorwoche ${nf(L.prevSum)}${pct != null ? `, ${pct > 0 ? "+" : pct < 0 ? "−" : "±"}${Math.abs(pct)} %` : ""})</span>` : ""}`;
    const ac = L.acute != null ? `<p class="wk-load-line">Akut ${nf(L.acute)}, chronisch ${nf(L.chronic)}${L.ratio != null ? `, Verhältnis ${nf(L.ratio, 1)}` : ""}${L.status && LOAD_STATUS[L.status] ? `<br>Garmin: <b>${LOAD_STATUS[L.status]}</b>` : ""} <span class="muted">(Stand ${fmtDate(parse(L.statusDate), { day: "2-digit", month: "2-digit" })})</span></p>` : "";
    return `<div class="mini-title">Belastung (Garmin) ${infoBtn("load", "Belastung")}</div>
      <div class="chart load-box"></div>
      ${C.legend(LOAD_ORDER.slice().reverse().map((k) => ({ label: LOAD_LABEL[k], color: LOAD_COLORS[k] })))}
      ${ac}
      ${L.withoutLoad ? `<p class="muted wk-note">${L.withoutLoad} ${L.withoutLoad === 1 ? "Einheit" : "Einheiten"} ohne Belastungswert</p>` : ""}
      ${loadLink()}`;
  }

  /* ---------- Zuletzt gemacht (Flex.sinceLast) ---------- */
  let sinceSel = null;
  const SINCE_DOT = { good: "good", warn: "ok", bad: "bad", na: "na", info: "na" };
  const SINCE_STATE = { good: "im grünen Bereich", warn: "bald wieder dran", bad: "lange her", na: "nicht verfügbar", info: "nur Info, kein Soll" };
  function renderSince(now) {
    const box = $("#sinceBox");
    if (!box || !FX || !FX.sinceLast) return;
    const items = FX.sinceLast({
      now, acts: flexActs, cfg: window.TRAINING.sinceLast || {}, splitCfg: FCFG,
      flexActive: FLEX.active, equipment: FLEX.active ? loadEquipment() : null,
    }).map((x) => (freePhase() && x.state !== "good" ? { ...x, state: "info" } : x));
    const detail = (x) => {
      if (!x.last) return `<b>${esc(x.label)}</b>: seit der Anmeldung (${fmtDate(commit, { day: "2-digit", month: "2-digit", year: "numeric" })}) noch keine Einheit${x.minMinutes ? ` ab ${fmtMin(x.minMinutes)}` : ""}.`;
      const a = x.last;
      return `<b>${esc(x.label)}</b>: zuletzt ${fmtDate(a.date, { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" })}: ${esc(a.title || a.name || "")}${a.sec ? `, ${a.sec >= 3600 ? hm(a.sec) + " h" : Math.round(a.sec / 60) + " min"}` : ""}${x.minMinutes ? ` <span class="muted">(zählt ab ${fmtMin(x.minMinutes)})</span>` : ""}`;
    };
    box.innerHTML = `
      <div class="mini-title">Zuletzt gemacht</div>
      <ul class="ios-list dots since-list" style="--n:${items.length}">${items.map((x) => `<li>
        <button type="button" class="ios-row since-row ${x.state}" data-since="${x.key}" aria-expanded="${sinceSel === x.key}"
          aria-label="${esc(`${x.label}: ${x.text} – ${SINCE_STATE[x.state]}`)}">
          <span class="row-dot dot ${SINCE_DOT[x.state]}" aria-hidden="true"></span>
          <span class="row-main"><span class="row-title">${esc(x.label)}</span>${x.note ? `<span class="row-sub">${esc(x.note)}</span>` : ""}</span>
          <span class="row-val">${esc(x.text)}</span>${CHEV_R}
        </button>${sinceSel === x.key ? `<p class="since-detail" aria-live="polite">${detail(x)}</p>` : ""}</li>`).join("")}
      </ul>`;
    box.querySelectorAll("[data-since]").forEach((b) => b.addEventListener("click", () => {
      sinceSel = sinceSel === b.dataset.since ? null : b.dataset.since;
      renderSince(now);
      const again = box.querySelector(`[data-since="${b.dataset.since}"]`);
      if (again) again.focus({ preventScroll: true });
    }));
  }

  /* ---------- Detailansichten (js/metrics.js): großer Wert, Diagramm, Zeitraum, Statistik – wie in Apple Health ---------- */
  const MX = window.Metrics;
  const CAT_COLOR = { heart: "var(--heart)", sleep: "var(--sleep)", activity: "var(--bike)", body: "var(--body)", run: "var(--run)", bike: "var(--bike)", swim: "var(--swim)", strength: "var(--strength)", winter: "var(--winter)", other: "var(--other)" };
  const metricHash = (m) => `${m.tab}-${m.key}`;
  const metricOfHash = (id) => (MX && id ? MX.REGISTRY.find((m) => metricHash(m) === id) || null : null);
  const dShort = (iso) => fmtDate(parse(iso), { day: "numeric", month: "short" });
  const dWeek = (iso) => fmtDate(parse(iso), { weekday: "short", day: "numeric", month: "short" });
  const wLabel = (w) => (w.from === w.to ? dShort(w.from) : `${dShort(w.from)} – ${dShort(w.to)}`);
  const md = { key: null, period: null, pushed: false, opener: null, zf: "all" };
  let Z2S = null, Z2FAIL = false;   // Zone-2-Auswertung für die Detailansichten (setzt renderZone2)
  const byDate = (a, b) => a.date.localeCompare(b.date);
  const PER = { day: ["Tag", "Tage"], week: ["Woche", "Wochen"], run: ["Lauf", "Läufe"], ride: ["Fahrt", "Fahrten"], session: ["Einheit", "Einheiten"], entry: ["Eintrag", "Einträge"] };
  const perTxt = (m, n) => `${n} ${(PER[m.per] || PER.day)[n === 1 ? 0 : 1]}`;
  const when = (m, iso) => (m.per === "week" ? `Woche ab ${dShort(iso)}` : dWeek(iso));
  const placeTxt = (p) => (!p || p === "unbekannt" ? "Ort unbekannt" : `@${esc(p)}`);
  const metricSeries = (m) => MX.series(gDays, m.field);
  const metricName = (m) => (Z2S && m.source === "z2pace" ? `Pace bei ${Z2S.runMid} bpm` : Z2S && m.source === "z2watts" ? `Watt bei ${Z2S.rideMid} bpm` : m.name);
  // Mini-Linie der letzten 7 Tage für die großen Kacheln (ohne Achsen)
  const spark7 = (m) => C.sparkline(MX.daily(metricSeries(m), MX.windowOf("7", ymdLocal(nowDate()))).map((p) => p.v), { color: CAT_COLOR[m.cat] || "var(--text-2)" });
  // Garmin-Belastung je Woche seit Beginn der Belastungsdaten: abgeschlossene Wochen (Statistik) und die laufende Woche
  function loadWeekPts() {
    if (!WK || !G_LOADS || !G.loadsSince) return { done: [], cur: null };
    const now = nowDate(), thisMon = monday(now), n = Math.round((thisMon - monday(parse(G.loadsSince))) / (7 * DAY)) + 1;
    const all = WK.loadWeeks({ garminLoads: G_LOADS, acts, gymSessions: GYM_VIEW, today: now, weeks: Math.max(1, n) }).reverse()
      .filter((w) => w.monday >= G.loadsSince).map((w) => ({ date: w.monday, v: w.total, w }));   // erste Woche nur, wenn sie ganz erfasst ist
    const cur = ymdLocal(thisMon);
    return { done: all.filter((p) => p.date < cur), cur: all.find((p) => p.date === cur) || null };
  }
  // Punkte einer Kennzahl [{ date, v, … }] aufsteigend; null = Zone-2-Daten noch nicht da
  function metricPoints(m) {
    const Z = window.Z2;
    if (/^z2/.test(m.source || "") && !Z2S) return null;
    switch (m.source) {
      case "z2pace": return Z.paceSeries(Z2S.recs).sort(byDate);
      case "z2watts": return Z.wattSeries(Z2S.recs, true).sort(byDate);
      case "z2dec": return Z.decouplingSeries(Z2S.recs).sort(byDate);
      case "z2zones": return Z.weeklyZones(Z2S.all, md.zf === "all" ? null : md.zf).map((w) => {
        const tot = w.sec.reduce((a, b) => a + b, 0), z12 = w.sec[0] + w.sec[1];
        return { date: w.week, v: tot ? (z12 / tot) * 100 : null, z12, tot, sec: w.sec };
      }).filter((p) => p.tot > 0);
      case "lift": return GYM ? GYM.exerciseHistory(GYM_SESS, m.exercise, GCFG).map((e) => ({ date: e.date, v: e.e1rm, e })).sort(byDate) : [];
      case "weekload": return loadWeekPts().done;
      default: return metricSeries(m);
    }
  }
  // Zusatz zum „Über diese Werte“-Text aus den aktuellen Daten (Pulsband, erkannte Pulsmesser, Zonengrenzen)
  function aboutExtra(m) {
    if (!Z2S) return "";
    if (m.source === "z2pace") return ` Pulsband: ${Z2S.runBand[0]}–${Z2S.runBand[1]} bpm. ${Z2S.srcTxt}`;
    if (m.source === "z2watts") return ` Pulsband: ${Z2S.rideBand[0]}–${Z2S.rideBand[1]} bpm.`;
    if (m.source === "z2zones") return ` Zonen: ${D.zones.hr.map((z, i) => `Z${i + 1} ${i === 0 ? "unter " + D.zones.hr[1][0] : z[1] == null ? "ab " + z[0] : z[0] + "–" + z[1]}`).join(", ")} bpm.`;
    return "";
  }
  const hmVal = (h) => { let H = Math.floor(h), Mi = Math.round((h - H) * 60); if (Mi === 60) { H++; Mi = 0; } return `${H}<small>h</small> ${Mi}<small>min</small>`; };
  const mVal = (m, v) => (v == null ? "–" : m.fmt === "hm" ? hmVal(v) : m.fmt === "pace" ? hv(mmss(v), m.unit) : hv(nf(v, m.decimals || 0), m.unit));
  const mTxt = (m, v) => (v == null ? "–" : m.fmt === "hm" ? `${hm(v * 3600)} h` : m.fmt === "pace" ? `${mmss(v)} ${m.unit}` : `${nf(v, m.decimals || 0)}${m.unit ? " " + m.unit : ""}`);
  // Veränderung mit Pfeil; Pace: kleiner = schneller = oben im Diagramm (↑)
  function diffTxt(m, ch) {
    if (!ch) return "–";
    const eps = m.fmt === "hm" ? 1 / 120 : 0.5 / 10 ** (m.decimals || 0), d = Math.abs(ch.diff) < eps ? 0 : ch.diff, abs = mTxt(m, Math.abs(d));
    if (!d) return `→ ±${abs}`;
    if (m.invert) return `${d < 0 ? "↑" : "↓"} ${abs} ${d < 0 ? "schneller" : "langsamer"}`;
    return `${d > 0 ? "↑ +" : "↓ −"}${abs}`;
  }
  const bandOf = (m) => { const d = gDays[gDays.length - 1] || {}; return m.band && Number.isFinite(d[m.band[0]]) && Number.isFinite(d[m.band[1]]) ? { from: d[m.band[0]], to: d[m.band[1]], color: CAT_COLOR[m.cat] } : null; };
  const zoneFilterHtml = () => `<div class="segmented md-filter" role="group" aria-label="Sportart">${[["all", "Alle"], ["run", "Laufen"], ["ride", "Rad"]].map(([k, l]) => `<button type="button" data-zf="${k}" aria-pressed="${md.zf === k}">${l}</button>`).join("")}</div>`;

  function renderMetric() {
    const m = MX.byKey[md.key];
    if (!m) return;
    $("#mdTitle").innerHTML = `<span class="md-ic c-${m.cat}">${icon(m.icon || m.cat, 20)}</span><span class="md-name c-${m.cat}">${esc(metricName(m))}</span>`;
    const body = $("#mdBody"), about = `<p class="md-about"><b>Über diese Werte</b><br>${esc(m.about + aboutExtra(m))}</p>`;
    const pts = metricPoints(m);
    if (pts == null) {   // Zone-2-Daten kommen per fetch: Platzhalter statt leerer Fläche
      body.innerHTML = (Z2FAIL ? C.empty("Zone-2-Daten nicht verfügbar (nur auf der veröffentlichten Seite).")
        : `<div class="sk-wrap" aria-hidden="true"><div class="sk sk-num sk-w50"></div><div class="sk sk-line sk-w30"></div><div class="sk sk-chart"></div></div><p class="sr-only">Wird geladen …</p>`) + about;
      return;
    }
    const today = ymdLocal(nowDate()), periods = MX.availablePeriods(pts, today, m.periods || null);
    if (!periods.includes(md.period)) md.period = MX.defaultPeriod(m, periods);
    const filter = m.chart === "zones" ? zoneFilterHtml() : "";
    if (!md.period) { body.innerHTML = filter + C.empty("Noch keine Daten.") + about; bindDetail(body); return; }
    const w = MX.windowOf(md.period, today, pts[0].date), inW = MX.inWindow(pts, w);
    // Maschinen (gym.perPlace): Bestwert und Veränderung nur am Vergleichsort wie auf der Karte; Diagramm und Liste mit allen Orten
    const ref = m.chart === "lift" && GYM && (GCFG.perPlace || []).includes(m.exercise) ? GYM.liftPlan(GYM_SESS, m.exercise, GCFG).place : null;
    const atRef = (arr) => (ref ? arr.filter((p) => p.e.place === ref) : arr);
    const c = { m, pts, w, inW, ref, st: MX.stats(atRef(inW)), value: MX.summarizeMetric(m, atRef(inW)), ch: MX.change(atRef(pts), w, m, md.period), pw: MX.previousWindow(w) };
    body.innerHTML = `
      ${periods.length > 1 ? `<div class="segmented seg-wide md-periods" role="group" aria-label="Zeitraum">${MX.PERIODS.filter((p) => periods.includes(p.key)).map((p) => `<button type="button" data-period="${p.key}" aria-pressed="${p.key === md.period}">${p.label}</button>`).join("")}</div>` : ""}
      ${filter}<div class="chart md-chart" id="mdChart"></div>${legendHtml(c)}${statsHtml(c)}${extraHtml(c)}${about}`;
    bindDetail(body);
    drawMetricChart(c);
  }
  function bindDetail(body) {
    const again = (sel) => { const b = $(`#mdBody ${sel}`); if (b) b.focus({ preventScroll: true }); };
    body.querySelectorAll("[data-period]").forEach((b) => b.addEventListener("click", () => { md.period = b.dataset.period; renderMetric(); again(`[data-period="${md.period}"]`); }));
    body.querySelectorAll("[data-zf]").forEach((b) => b.addEventListener("click", () => { md.zf = b.dataset.zf; renderMetric(); again(`[data-zf="${md.zf}"]`); }));
  }
  // Zone-2-Punkte im Zeitraum (Outdoor-Fahrten hohl) und gleitende Mediane; einmal je Darstellung berechnet
  function scatterData(c) {
    if (c._sd) return c._sd;
    const { m, pts, w, inW } = c, Z = window.Z2, cfg = window.TRAINING.z2, pace = m.fmt === "pace", inWin = (p) => p.date >= w.from && p.date <= w.to;
    const outAll = m.source === "z2watts" ? Z.wattSeries(Z2S.recs, false).sort(byDate) : [];   // Outdoor: nicht in der Statistik
    const toP = (p, outdoor) => ({ d: parse(p.date), v: p.v, date: p.date, rec: p.rec, outdoor, gap: pace && !!(p.rec.pace && p.rec.pace.gap), hollow: pace ? p.rec.hrSrc !== "strap" : outdoor });
    const roll = (arr) => (arr.length >= cfg.minPoints ? Z.rollingMedian(arr, cfg.windowDays).filter(inWin).map((p) => ({ d: parse(p.date), v: p.v })) : []);
    c._sd = { pace, toP, sp: inW.map((p) => toP(p, false)).concat(outAll.filter(inWin).map((p) => toP(p, true))).sort((a, b) => a.d - b.d), med: roll(pts), medOut: roll(outAll) };
    return c._sd;
  }
  function legendHtml(c) {
    const { m, inW } = c, color = CAT_COLOR[m.cat];
    switch (m.chart) {
      case "scatter": {   // nur, was im Diagramm zu sehen ist
        const { sp, med, medOut } = scatterData(c), has = (f) => sp.some(f);
        if (m.source === "z2pace") {
          return C.legend([
            has((p) => !p.gap && !p.hollow) && { label: "Brustgurt", color, shape: "dot", opacity: 0.45 },
            has((p) => !p.gap && p.hollow) && { label: "Uhr / unbekannt", color, shape: "hollow" },
            has((p) => p.gap) && { label: "GAP (hügelig)", color, shape: "diamond", opacity: 0.45 },
            med.length > 1 && { label: "Median 4 Wochen", color, shape: "line" },
          ].filter(Boolean), `<span class="muted">schneller = oben</span>`);
        }
        return C.legend([
          has((p) => !p.outdoor) && { label: "Indoor (Zwift)", color, shape: "dot", opacity: 0.45 },
          has((p) => p.outdoor) && { label: "Outdoor", color, shape: "hollow" },
          med.length > 1 && { label: "Median Indoor", color, shape: "line" },
          medOut.length > 1 && { label: "Median Outdoor", color, shape: "dash" },
        ].filter(Boolean));
      }
      case "dec": return C.legend([{ label: "unter 5 %", color: "var(--good)", shape: "dot" }, { label: "5–10 %", color: "var(--warn)", shape: "dot" }, { label: "über 10 %", color: "var(--bad)", shape: "dot" }]);
      case "zones": return C.legend(D.zones.hr.map((z, i) => ({ color: ZCOL[i], label: `Z${i + 1}` })));
      case "lift": return liftLegend(inW.map((p) => p.e), placeColor, (GCFG.perPlace || []).includes(m.exercise));
      case "weekload": return C.legend(LOAD_ORDER.slice().reverse().map((k) => ({ label: LOAD_LABEL[k], color: LOAD_COLORS[k] })));
      default:
        if (m.field2) return C.legend([{ label: m.name1, color, shape: "line" }, { label: m.name2, color: "var(--text-2)", shape: "dash" }]);
        return bandOf(m) ? C.legend([{ label: "Normalbereich laut Garmin", color, opacity: 0.3 }]) : "";
    }
  }
  // Gruppierte Statistik: Durchschnitt/Median, Minimum, Maximum, Veränderung, letzter Wert (1RM: Bestwert, letzter Eintrag, Ziel)
  function statsHtml(c) {
    const { m, inW, st, value, ch, pw } = c, b = (x) => `<b>${x}</b>`;
    const chRow = irow({ title: "Veränderung", sub: ch ? `zum Vorzeitraum ${wLabel(pw)}` : md.period === "all" ? "bei „Alle“ kein Vorzeitraum" : "keine Daten im Vorzeitraum", val: b(diffTxt(m, ch)) });
    let rows;
    if (m.chart === "lift") {
      // Maschinen: Bestwert nur am Vergleichsort (c.ref); letzter Eintrag von überall
      const es = inW.map((p) => p.e), atRef = c.ref ? es.filter((e) => e.place === c.ref) : es, last = es[es.length - 1];
      const best = atRef.length ? atRef.reduce((a, e) => (e.e1rm > a.e1rm ? e : a), atRef[0]) : null;
      const gp = GYM.goalProgress(GYM_SESS, m.exercise, GCFG);
      rows = [
        irow({ title: `Bestes 1RM${c.ref ? ` in ${esc(c.ref)}` : ""}`, sub: best ? `${dWeek(best.date)} · ${setTxt(best)} ${placeTxt(best.place)}` : "noch kein Eintrag in diesem Zeitraum", val: b(best ? mVal(m, best.e1rm) : "–") }),
        irow({ title: "Letzter Eintrag", sub: `${dWeek(last.date)} · ${setTxt(last)} ${placeTxt(last.place)}`, val: b(mVal(m, last.e1rm)) }),
        gp ? irow({ title: "Ziel", sub: gp.current == null ? "noch kein Eintrag" : gp.reached ? "erreicht" : `${gp.pct} % erreicht${gp.perPlace && gp.place ? ` in ${esc(gp.place)}` : ""}`, val: b(hv(nf(gp.goal), "kg")) }) : "",
        chRow,
      ];
    } else {
      let first = ["Durchschnitt", st.avg], sub = `${perTxt(m, st.n)}${m.per ? "" : " mit Daten"}`;
      if (m.summary === "median") first = ["Median", st.median];
      if (m.aggregate) {
        const tot = inW.reduce((a, p) => a + p.tot, 0), z = (i) => inW.reduce((a, p) => a + i.reduce((s, k) => s + p.sec[k], 0), 0);
        first = [m.summaryLabel, value];
        sub = `${hm(tot)} h in ${perTxt(m, st.n)} · Z3 ${Math.round((z([2]) / tot) * 100)} %, Z4–5 ${Math.round((z([3, 4]) / tot) * 100)} %`;
      }
      if (m.chart === "weekload") sub = `${perTxt(m, st.n)}, nur abgeschlossene`;
      const [lo, hi] = m.invert ? ["Schnellste", "Langsamste"] : ["Minimum", "Maximum"];
      rows = [
        irow({ title: first[0], sub, val: b(mVal(m, first[1])) }),
        irow({ title: lo, sub: when(m, st.minAt), val: b(mVal(m, st.min)) }),
        irow({ title: hi, sub: when(m, st.maxAt), val: b(mVal(m, st.max)) }),
        chRow,
        irow({ title: m.chart === "weekload" ? "Letzte Woche" : m.per === "week" ? "Neueste Woche" : "Letzter Wert", sub: when(m, st.lastDate), val: b(mVal(m, st.last)) }),
      ];
      const cur = m.chart === "weekload" ? loadWeekPts().cur : null;
      if (cur) rows.push(irow({ title: "Diese Woche", sub: "läuft noch", val: b(cur.w.n ? mVal(m, cur.v) : "–") }));
    }
    return `<div class="card list-card md-stats"><ul class="ios-list">${rows.join("")}</ul></div>`;
  }
  // Unter der Statistik: 1RM → alle Einträge (neueste zuerst); Belastung → akut/chronisch
  function extraHtml(c) {
    const { m, pts } = c;
    if (m.chart === "lift") {
      return `<h3 class="md-sub">Alle Einträge <span class="md-count">${pts.length}</span></h3>
        <div class="card list-card md-entries"><ul class="ios-list">${pts.slice().reverse().map((p) => irow({
          title: `${dWeek(p.date)}${p.e.pr ? ` <span class="badge good">PR</span>` : ""}`, sub: `${setTxt(p.e)} ${placeTxt(p.e.place)}`, val: `<b>${mVal(m, p.v)}</b>` })).join("")}</ul></div>`;
    }
    if (m.chart === "weekload") {
      return `<h3 class="md-sub">Akut und chronisch</h3><div class="chart md-chart" id="mdChart2"></div>
        ${C.legend([{ label: "akut (7 Tage)", color: CAT_COLOR[m.cat], shape: "line" }, { label: "chronisch (28 Tage)", color: "var(--text-2)", shape: "dash" }])}`;
    }
    return "";
  }
  // Diagramm erst beim Öffnen zeichnen (dann ist die echte Breite bekannt)
  function drawMetricChart(c) {
    const { m, w, value, ref } = c;
    const summary = { label: `${m.summaryLabel || MX.SUMMARY_LABEL[m.summary]}${ref ? ` in ${esc(ref)}` : ""}`, value: mVal(m, value), period: wLabel(w) };
    const o = { color: CAT_COLOR[m.cat] || "var(--text-2)", refs: m.refs || [], summary, aria: `${metricName(m)}, ${wLabel(w)}: ${summary.label} ${mTxt(m, value)}` };
    (DRAW[m.chart] || DRAW.line)($("#mdChart"), c, o);
  }
  const xr = (w) => [parse(w.from), parse(w.to)];   // x-Achse über den ganzen Zeitraum
  const DRAW = {
    // Tageswerte als Balken (Schlaf, Schritte), fehlende Tage leer
    bar(box, { m, pts, w }, o) {
      const dl = MX.daily(pts, w), ax = MX.axis(m, dl.map((p) => p.v).concat(o.refs.map((r) => r.v)));
      mount(box, (W) => {
        box.innerHTML = C.barChart({ width: W, height: C.LARGE, aria: o.aria, refs: o.refs, maxBar: 14, y: { ...ax, fmt: tickFmt(ax, m.fmt === "hm" ? " h" : "") },
          bands: dl.map((p) => ({ label: dmS(parse(p.date)), stacks: p.v == null ? [] : [{ v: p.v, color: o.color }] })) });
        bindScrub(box, { summary: o.summary, select: (i) => ({ label: dl[i].v == null ? "Keine Daten" : m.name, value: dl[i].v == null ? "–" : mVal(m, dl[i].v), period: dWeek(dl[i].date) }) });
      });
    },
    // Tageswerte als Linie, optional zweite Reihe (gestrichelt), Normalbereich und Ziel-/Schwellenlinien
    line(box, { m, w, inW: raw }, o) {
      const band = bandOf(m), inW = raw.map((p) => ({ d: parse(p.date), v: p.v, date: p.date }));
      const sec = m.field2 ? MX.inWindow(MX.series(gDays, m.field2), w).map((p) => ({ d: parse(p.date), v: p.v })) : [];
      const ax = MX.axis(m, inW.map((p) => p.v).concat(sec.map((p) => p.v), o.refs.map((r) => r.v), band ? [band.from, band.to] : []));
      const v2 = new Map(sec.map((p) => [+p.d, p.v])), last = inW[inW.length - 1];
      mount(box, (W) => {
        box.innerHTML = C.lineChart({ width: W, height: C.LARGE, aria: o.aria, band, refs: o.refs, y: { ...ax, fmt: tickFmt(ax) }, xRange: xr(w),
          series: [{ pts: inW, color: o.color }].concat(sec.length ? [{ pts: sec, color: "var(--text-2)", dash: true, dots: false }] : []),
          latest: last ? { d: last.d, v: last.v, label: nf(last.v, m.decimals || 0) } : null, hits: inW });
        bindScrub(box, { summary: o.summary, select: (i) => {
          const p = inW[i], b = v2.get(+p.d);
          return { label: m.field2 ? `${m.name1}${b != null ? `, ${m.name2} ${nf(b)}` : ""}` : m.name, value: mVal(m, p.v), period: dWeek(p.date) };
        } });
      });
    },
    // Zone 2: Einzelwerte als blasse Punkte, gleitender Median (4 Wochen) als Linie; Pace mit schneller = oben
    scatter(box, c, o) {
      const { m, w, inW } = c, { pace, toP, sp, med, medOut } = scatterData(c), fmt = pace ? mmss : (v) => nf(v);
      const ax = pace ? C.paceAxis(sp.map((p) => p.v)) : C.padAxis(sp.map((p) => p.v));
      const last = inW.length ? toP(inW[inW.length - 1], false) : null;
      mount(box, (W) => {
        box.innerHTML = C.lineChart({ width: W, height: C.LARGE, aria: o.aria, y: { ...ax, fmt: pace ? mmss : tickFmt(ax), invert: !!m.invert }, xRange: xr(w),
          series: [{ pts: med, color: o.color, dots: false }, { pts: medOut, color: o.color, dash: true, dots: false }].filter((s) => s.pts.length > 1),
          scatter: sp.map((p) => ({ d: p.d, v: p.v, color: o.color, shape: p.gap ? "diamond" : p.hollow ? "hollow" : "dot", opacity: p.hollow ? 0.8 : 0.45 })),
          latest: last ? { d: last.d, v: last.v, label: fmt(last.v) } : null, hits: sp });
        bindScrub(box, { summary: o.summary, select: (i) => { const p = sp[i]; return { label: pace ? (p.gap ? "Pace (GAP)" : "Pace") : p.outdoor ? "Outdoor" : "Indoor", value: mVal(m, p.v), period: dWeek(p.date), detail: recNote(p) }; } });
      });
    },
    // Entkopplung je langer Einheit: neutrale Balken, Ampel als Punkt, Schwellen als Linien
    dec(box, { m, inW }, o) {
      const Z = window.Z2, thr = window.TRAINING.z2.decoupling.thresholds, vs = inW.map((p) => p.v);
      const ax = C.zeroAxis(Math.max(thr[1], ...vs), { min: Math.min(0, ...vs), clamp: [-100, 100] });
      mount(box, (W) => {
        box.innerHTML = C.barChart({ width: W, height: C.LARGE, minBands: 6, maxBar: 14, aria: o.aria, y: { ...ax, fmt: tickFmt(ax, " %") },
          refs: [{ v: thr[0], label: `Ziel < ${thr[0]} %` }, { v: thr[1], label: `${thr[1]} %` }],
          bands: inW.map((p) => ({ label: dmS(parse(p.date)), stacks: [{ v: p.v, color: DEC_BAR }], dot: STATUS_COL[Z.ampel(p.v, thr)] })) });
        bindScrub(box, { summary: o.summary, select: (i) => {
          const p = inW[i], r = p.rec, st = Z.ampel(p.v, thr);
          return { label: `Entkopplung, ${STATUS_TXT[st]}`, value: mVal(m, p.v), period: dWeek(p.date),
            detail: `${esc(r.name)}<br>${r.kind === "run" ? "Lauf" : "Rad"}, ${nf(r.km, 1)} km in ${hm(r.sec)} h<br>Z1–2 ${Math.round(r.decoupling.z12Share * 100)} %${r.decoupling.vi ? `, VI ${nf(r.decoupling.vi, 2)}` : ""}${r.decoupling.gap ? ", GAP" : ""}` };
        } });
      });
    },
    // Zeit pro HF-Zone und Woche (gestapelt, Z1 hell → Z5 dunkel), laufende Woche hervorgehoben
    zones(box, { m, inW }, o) {
      const curMon = ymdLocal(monday(nowDate())), ax = C.zeroAxis(Math.max(...inW.map((p) => p.tot / 3600)));
      mount(box, (W) => {
        box.innerHTML = C.barChart({ width: W, height: C.LARGE, maxBar: 22, aria: o.aria, y: { ...ax, fmt: tickFmt(ax, " h") },
          bands: inW.map((p) => ({ label: dmS(parse(p.date)), current: p.date === curMon, stacks: p.sec.map((sec, z) => ({ v: sec / 3600, color: ZCOL[z] })) })) });
        bindScrub(box, { summary: o.summary, select: (i) => {
          const p = inW[i];
          return { label: `Anteil Z1–2, ${hm(p.tot)} h`, value: mVal(m, p.v), period: `${range(parse(p.date), addDays(parse(p.date), 6))}${p.date === curMon ? ", läuft noch" : ""}`,
            detail: selRows(p.sec.map((sec, z) => [ZCOL[z], "", `Z${z + 1} ${hm(sec)}`]).filter((r, z) => p.sec[z] >= 30)) };
        } });
      });
    },
    // 1RM-Verlauf: neutrale Linie (bei mehreren Orten farbige Punkte), PR als Ring, Ziel als gestrichelte Linie
    lift(box, { m, w, inW }, o) {
      const goal = o.refs[0] ? o.refs[0].v : null, ps = inW.map((p) => ({ d: parse(p.date), v: p.v, date: p.date, e: p.e }));
      const ax = C.padAxis(ps.map((p) => p.v), { include: goal ? [goal] : [] });   // Ziel immer sichtbar
      const places = [...new Set(ps.map((p) => p.e.place))], multi = places.length > 1, last = ps[ps.length - 1];
      // Maschinen je Ort nicht verbinden: dann eine Linie je Ort
      const series = !multi || ps.every((p) => p.e.compareKey === "alle") ? [{ pts: ps, color: "var(--text-2)", dots: !multi }]
        : places.map((pl) => ({ pts: ps.filter((p) => p.e.place === pl), color: placeColor(pl), dots: false }));
      mount(box, (W) => {
        box.innerHTML = C.lineChart({ width: W, height: C.LARGE, aria: o.aria, y: { ...ax, fmt: tickFmt(ax) }, xRange: xr(w), series, refs: o.refs,
          scatter: multi ? ps.map((p) => ({ d: p.d, v: p.v, color: placeColor(p.e.place), shape: "dot", r: 3.5 })) : [],
          marks: ps.filter((p) => p.e.pr).map((p) => ({ d: p.d, v: p.v, color: "var(--good)" })),
          latest: { d: last.d, v: last.v, label: nf(last.v) }, hits: ps });
        bindScrub(box, { summary: o.summary, select: (i) => { const p = ps[i]; return { label: p.e.pr ? "1RM, PR" : "1RM", value: mVal(m, p.v), period: `${dWeek(p.date)} ${placeTxt(p.e.place)}`, detail: setTxt(p.e) }; } });
      });
    },
    // Wochensummen der Garmin-Belastung (gestapelt nach Kraft/Sonstiges/Ausdauer), dazu akut/chronisch als Linien
    weekload(box, { m, w, inW }, o) {
      const cur = loadWeekPts().cur, show = inW.concat(cur ? [cur] : []), ax = C.zeroAxis(Math.max(1, ...show.map((p) => p.v)));
      mount(box, (W) => {
        box.innerHTML = C.barChart({ width: W, height: C.LARGE, maxBar: 22, aria: o.aria, y: { ...ax, fmt: tickFmt(ax) },
          bands: show.map((p) => ({ label: dmS(parse(p.date)), current: p === cur, stacks: LOAD_ORDER.map((k) => ({ v: p.w[k], color: LOAD_COLORS[k] })) })) });
        bindScrub(box, { summary: o.summary, select: (i) => {
          const p = show[i];
          return { label: p === cur ? "Diese Woche, läuft noch" : "Trainingsbelastung", value: p.w.n ? nf(p.v) : "–", period: range(parse(p.date), addDays(parse(p.date), 6)),
            detail: p.w.n ? selRows(LOAD_ORDER.slice().reverse().filter((k) => p.w[k] > 0).map((k) => [LOAD_COLORS[k], "", `${LOAD_LABEL[k]} ${nf(p.w[k])}`])) : "keine Belastungswerte" };
        } });
      });
      const box2 = $("#mdChart2");
      const ac = MX.inWindow(MX.series(gDays, "acuteLoad"), w).map((p) => ({ d: parse(p.date), v: p.v, date: p.date }));
      const chr = MX.inWindow(MX.series(gDays, "chronicLoad"), w), chrOf = new Map(chr.map((p) => [p.date, p.v]));
      if (!ac.length) { noChart(box2, "Keine akuten Belastungswerte im Zeitraum."); return; }
      const crs = chr.map((p) => ({ d: parse(p.date), v: p.v })), lastA = ac[ac.length - 1], lastC = chrOf.get(lastA.date);
      const ax2 = C.zeroAxis(Math.max(...ac.map((p) => p.v), ...crs.map((p) => p.v)));
      const sum2 = { label: "Akut / chronisch", value: `${nf(lastA.v)}<small> / ${lastC != null ? nf(lastC) : "–"}</small>`, period: `Stand ${dWeek(lastA.date)}` };
      mount(box2, (W) => {
        box2.innerHTML = C.lineChart({ width: W, height: C.SMALL, aria: `Akute und chronische Belastung, ${wLabel(w)}: zuletzt akut ${nf(lastA.v)}${lastC != null ? `, chronisch ${nf(lastC)}` : ""}`,
          y: { ...ax2, fmt: tickFmt(ax2) }, xRange: xr(w), series: [{ pts: ac, color: o.color }, { pts: crs, color: "var(--text-2)", dash: true, dots: false }],
          latest: { d: lastA.d, v: lastA.v, label: nf(lastA.v) }, hits: ac });
        bindScrub(box2, { summary: sum2, select: (i) => { const p = ac[i], b = chrOf.get(p.date); return { label: `akut${b != null ? `, chronisch ${nf(b)}` : ""}`, value: nf(p.v), period: dWeek(p.date) }; } });
      });
    },
  };
  function openMetric(key) {
    const bd = $("#metricSheet");
    if (md.key !== key) { md.key = key; md.period = null; md.zf = "all"; }
    if (bd.hidden) openSheet("metricSheet", md.opener || document.activeElement);
    renderMetric();
  }
  /* ---------- Eigene Ansicht von rechts (wie ein iOS-Push) für lange Listen: „Alle anzeigen ›“ ---------- */
  // Die Tab-Leiste bleibt sichtbar; der Tab dahinter rückt ein Stück nach links (Parallaxe). Zurück: „‹ Training“,
  // Wischen vom linken Rand (folgt dem Finger 1:1, Schnippen reicht), Esc oder das Zurück des Browsers.
  const PUSH = {
    "training-aktivitaeten": { tab: "training", back: "Training", title: "Aktivitäten", render: (b) => renderAllActivities(b) },
    "plan-phasen": { tab: "plan", back: "Plan", title: "Alle Phasen", render: (b) => renderAllPhases(b) },
    ...(PLAN_SPAN ? {
      "heute-plan": { tab: "heute", back: "Heute", title: "Wochenplan", render: renderWeekPlan },
      "plan-woche": { tab: "plan", back: "Plan", title: "Wochenplan", render: renderWeekPlan },
      "plan-wochen": { tab: "plan", back: "Plan", title: "Alle Wochen", render: renderAllWeeks },
    } : {}),
    ...(RPC ? { "plan-rennen": { tab: "plan", back: "Plan", title: "Rennplan", render: (b) => renderRacePlan(b) } } : {}),
  };
  // Hash einer Ansicht, auch mit Datum: „plan-woche-2027-03-08“ → { base: "plan-woche", arg: "2027-03-08" }
  const pushOf = (id) => {
    if (PUSH[id]) return { base: id, arg: null };
    const m = /^(.+)-(\d{4}-\d{2}-\d{2})$/.exec(id || "");
    return m && PUSH[m[1]] && !isNaN(parse(m[2])) ? { base: m[1], arg: m[2] } : null;
  };
  // link: gerade per Link geöffnet ({ opener, from }); der Verlaufseintrag merkt sich das (history.state.push), auch über
  // mehrere Ansichten und nach dem Neuladen. scroll: Position je Ansicht für „Zurück“.
  const pv = { id: null, link: null, opener: null, scroll: {} };
  const pushEl = $("#pushView"), pushScroll = $("#pushScroll"), mainEl = $("main");
  const PARALLAX = 24;   // % um die der Tab dahinter nach links rückt
  function updatePushBar() {
    if (!pv.id || !NV) return;
    const h1 = $("#pushTitle"), bar = pushEl.querySelector(".push-bar"), r = h1.getBoundingClientRect();
    const p = NV.titleProgress(r.top, r.height, bar.offsetHeight);
    pushEl.querySelector(".push-bar-bg").style.opacity = p ? String(Math.round(p * 100) / 100) : "";
    pushEl.classList.toggle("compact", p > 0.85);
  }
  pushScroll.addEventListener("scroll", () => requestAnimationFrame(updatePushBar), { passive: true });
  function openPush(id) {
    const { base, arg } = pushOf(id), P = PUSH[base], link = pv.link, was = pv.id;
    if (link) history.replaceState({ push: true, from: link.from }, "");
    if (was) pv.scroll[was] = pushScroll.scrollTop;   // Ansicht über Ansicht: Position für „Zurück“
    else { pv.scroll = {}; pv.opener = link && link.opener; }
    pv.id = id; pv.link = null;
    const back = (history.state && history.state.push && history.state.from) || P.back;
    $("#pushBackLabel").textContent = back;
    $("#pushBack").setAttribute("aria-label", `Zurück zu ${back}`);
    $("#pushTitle").textContent = P.title; $("#pushBarTitle").textContent = P.title;
    $("#pushBody").innerHTML = "";
    pushEl.hidden = false;
    P.render($("#pushBody"), arg, base);
    pushScroll.scrollTop = link ? 0 : pv.scroll[id] || 0;
    if (was && pushScroll.animate && !reduceMotion()) pushScroll.animate([{ opacity: 0, transform: `translateX(${link ? 24 : -24}px)` }, { opacity: 1, transform: "none" }], { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
    document.documentElement.classList.add("push-open");
    mainEl.setAttribute("inert", "");
    void pushEl.offsetWidth;   // Startzustand zeichnen, dann hereinschieben
    pushEl.classList.add("open");
    updatePushBar();
    $("#pushBack").focus({ preventScroll: true });
  }
  function closePush() {
    if (!pv.id) return;
    const opener = pv.opener;
    pv.id = null; pv.link = null; pv.opener = null;
    pushEl.classList.remove("open", "dragging"); mainEl.classList.remove("dragging");
    pushEl.style.transform = ""; mainEl.style.transform = "";
    document.documentElement.classList.remove("push-open");
    mainEl.removeAttribute("inert");
    setTimeout(() => { if (!pv.id) pushEl.hidden = true; }, reduceMotion() ? 220 : 420);
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  }
  // Zurück: per Link geöffnet → im Verlauf zurück; per Direktlink → Hash des Tabs setzen
  function pushBack() {
    if (!pv.id) return;
    if (history.state && history.state.push) { history.back(); return; }
    history.replaceState(null, "", `#${PUSH[pushOf(pv.id).base].tab}`);
    route();
  }
  $("#pushBack").addEventListener("click", pushBack);
  // Esc: auch wenn der Fokus nach dem Wischen auf der Seite liegt; ein offenes Blatt darüber schließt zuerst
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || !pv.id || document.querySelector(".sheet-backdrop.open")) return;
    e.preventDefault(); pushBack();
  });
  // Wischen vom linken Rand (schmale Leiste .push-edge, damit Listen und Filter normal scrollen)
  (function edgeSwipe() {
    const edge = pushEl.querySelector(".push-edge");
    let x0 = null, pid = null, dx = 0, track = [];
    edge.addEventListener("pointerdown", (e) => {
      if (x0 != null || !pv.id) return;
      x0 = e.clientX; pid = e.pointerId; dx = 0; track = [{ x: 0, t: performance.now() }];
      pushEl.classList.add("dragging"); mainEl.classList.add("dragging");
      try { edge.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    edge.addEventListener("pointermove", (e) => {
      if (x0 == null || e.pointerId !== pid) return;
      dx = Math.max(0, e.clientX - x0);
      pushEl.style.transform = `translateX(${dx}px)`;
      if (!reduceMotion()) mainEl.style.transform = `translateX(${(-PARALLAX * (1 - Math.min(1, dx / window.innerWidth))).toFixed(2)}%)`;
      const now = performance.now();
      track.push({ x: dx, t: now });
      while (track.length > 2 && now - track[0].t > 100) track.shift();
    });
    const end = (e) => {
      if (x0 == null || (e && e.pointerId !== pid)) return;
      const a = track[0], b = track[track.length - 1], v = b && a && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;
      x0 = null; pid = null;
      pushEl.classList.remove("dragging"); mainEl.classList.remove("dragging");
      if (dx > window.innerWidth * 0.35 || (dx > 10 && v > 0.3)) { pushBack(); return; }
      pushEl.style.transform = ""; mainEl.style.transform = "";   // zurückfedern
    };
    edge.addEventListener("pointerup", end);
    edge.addEventListener("pointercancel", end);
  })();

  const wks = { open: false, pushed: false, opener: null };
  function openWeek() {
    wkOffset = null;   // immer mit der Standardwoche beginnen
    renderWeek(nowDate());
    wks.open = true;
    openSheet("weekSheet", wks.opener || document.activeElement);
  }
  function closeWeek() {
    wks.open = false; wks.pushed = false; wks.opener = null;
    closeSheet($("#weekSheet"));
  }
  function closeMetric() {
    md.key = null; md.pushed = false; md.opener = null;
    closeSheet($("#metricSheet"));
  }

  function recovery() {
    const el = $("#recovery");
    if (!gDays.length) { $("#recoverySection").hidden = true; return; }
    const last = (k) => gLast(k)?.[k];
    const avg7 = (k) => MX.recentAvg(gDays, k, ymdLocal(nowDate()));
    const v = (x, d = 0, unit = "") => (x == null ? "–" : `${nf(x, d)}${unit ? `<small>${unit}</small>` : ""}`);
    const when = (k) => (gLast(k) ? dayLabel(gLast(k).date) : "");
    const sleepVal = (h) => { if (h == null) return "–"; let H = Math.floor(h), M = Math.round((h - H) * 60); if (M === 60) { H++; M = 0; } return `${H}<small>h</small> ${M}<small>min</small>`; };
    const a = (k, d = 0, unit = "") => (avg7(k) == null ? "" : `Ø 7 Tage: ${nf(avg7(k), d)}${unit}`);
    const st = gLast("trainingStatus");
    // Die vier wichtigsten als Kacheln (mit Mini-Linie der letzten 7 Tage), der Rest als gruppierte Liste; alles öffnet die Detailansicht
    const mtile = (key, label, value, sub, time) => {
      const m = MX.byKey[key];
      return `<a class="card kpi tile-link c-${m.cat}" href="#${metricHash(m)}">
        <div class="label">${icon(m.icon || m.cat, 15)}<span class="ht-name">${label}</span>${time ? `<span class="ht-time">${time}</span>` : ""}${CHEV_R}</div>
        <div class="ht-bottom"><div class="ht-main"><div class="value">${value}</div>${sub ? `<div class="delta">${sub}</div>` : ""}</div>${spark7(m)}</div>
        <span class="sr-only">, Verlauf und Details öffnen</span></a>`;
    };
    const tiles = [
      mtile("sleep", "Schlaf", sleepVal(last("sleepH")), last("sleepScore") != null ? `Sleep Score ${nf(last("sleepScore"))}` : a("sleepH", 1, " h"), when("sleepH")),
      mtile("hrv", "HRV", v(last("hrv"), 0, "ms"), MX.hrvStatus(gLast("hrv")).label || a("hrv", 0, " ms"), when("hrv")),
      mtile("rhr", "Ruhepuls", v(last("rhr"), 0, "bpm"), a("rhr", 0, " bpm"), when("rhr")),
      mtile("readiness", "Bereitschaft", v(last("readiness")), last("recoveryH") != null ? `Erholungszeit ${nf(last("recoveryH"))} h` : "", when("readiness")),
    ];
    const more = [
      ["sleepScore", "Sleep Score", v(last("sleepScore")), a("sleepScore")],
      ["bodyBattery", "Body Battery", v(last("bbHigh"), 0, "max"), last("bbNow") != null ? `aktuell ${last("bbNow")}` : ""],
      ["stress", "Stress Ø", v(last("stressAvg")), a("stressAvg")],
      ["load", "Trainings&shy;status", st ? esc(statusDe(st.trainingStatus)).replace("sabbau", "s&shy;abbau") : "–", last("acuteLoad") != null ? `Belastung akut ${nf(last("acuteLoad"))}, chronisch ${nf(last("chronicLoad") || 0)}` : ""],
      ["vo2run", "VO2max Laufen", v(last("vo2run"), 1), ""],
      ["vo2bike", "VO2max Rad", v(last("vo2bike"), 1), ""],
      ["weight", "Gewicht", v(last("weight"), 1, "kg"), last("bodyFat") != null ? `Körperfett ${nf(last("bodyFat"), 1)} %` : ""],
      ["steps", "Schritte", v(last("steps")), a("steps")],
    ].filter((r) => r[2] !== "–");
    el.innerHTML = `<div class="grid g4 rec-tiles">${tiles.join("")}</div>` +
      (more.length ? `<div class="card list-card" style="margin-top:16px"><ul class="ios-list ic">${more.map(([key, label, value, sub]) => { const m = MX.byKey[key];
        return `<li><a class="ios-row" href="#${metricHash(m)}">${rowIcon(m.cat, m.icon)}<span class="row-main"><span class="row-title">${label}</span>${sub ? `<span class="row-sub">${sub}</span>` : ""}</span><span class="row-val"><b>${value}</b></span>${CHEV_R}</a></li>`; }).join("")}</ul></div>` : "");
    $("#recoverySub").textContent = `Garmin-Daten, zuletzt aktualisiert ${G.updated ? new Date(G.updated).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " Uhr" : "–"}. Tippe auf einen Wert für Verlauf und Details.`;
  }

  const reduceMotion = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  try { localStorage.removeItem("ironman.layout"); } catch (e) { /* alte Einklapp-Wahl aufräumen */ }

  /* ---------- Init ---------- */
  setupHelp();
  testBanner();
  today(); recovery(); gymSection(); muscleSection(); calendarSection();
  freshBanner();
  hero(); kpis(); insights(); planLinks(); season(); volumeChart(); disciplines(); raceReady(); predictionHistory(); zone2(); activities();
  /* ---------- Tabs: #heute, #training, #erholung, #plan; alte Anker (#zone2 …) öffnen den passenden Tab ---------- */
  const TABS = ["heute", "training", "erholung", "plan"];
  const tabScroll = {};   // jede Tab merkt sich ihre Scroll-Position
  let curTab = null;
  function tabOf(id) {
    if (!id || TABS.includes(id)) return id || "heute";
    const el = document.getElementById(id), panel = el && el.closest(".tab-panel");
    return panel ? panel.dataset.tab : "heute";
  }
  function showTab(tab) {
    if (tab === curTab) return false;
    const prev = curTab;
    if (curTab) tabScroll[curTab] = window.scrollY;
    curTab = tab;
    document.documentElement.dataset.tab = tab;   // dunkler Modus: Hintergrund bei Training und Plan stärker abgedunkelt (css/style.css)
    document.querySelectorAll(".tab-panel").forEach((p) => { p.hidden = p.dataset.tab !== tab; });
    document.querySelectorAll(".tabbar .tab").forEach((t) => t.setAttribute("aria-selected", String(t.getAttribute("href") === `#${tab}`)));
    hideTip(); if (selBox) resetSel(selBox);
    const panel = $(`#tab-${tab}`);
    redrawCharts(panel);   // Diagramme in echter Breite (waren versteckt)
    if (tab === "plan") layoutTimeline(true);
    // kurzes Einblenden beim Wechsel (nicht beim Start, nicht bei „Bewegung reduzieren“)
    if (prev && panel.animate && !reduceMotion()) panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
    const h1 = panel.querySelector("h1");
    if (navTitle) navTitle.textContent = h1 ? h1.dataset.nav || h1.textContent.trim() : "";
    queueNavbar();
    if (prev) queueMicrotask(() => countVisible(panel));   // nach dem Wiederherstellen der Scroll-Position, vor dem Zeichnen
    return true;
  }

  /* ---------- Obere Leiste wie in iOS: großer Titel → kleiner Titel (js/native.js) ---------- */
  // Verschwindet der große Titel beim Scrollen unter der Leiste, wird ihr Hintergrund im selben Maß sichtbar;
  // ist er fast ganz darunter, blendet der kleine Titel ein (Werte direkt am Element, nicht über CSS-Variablen)
  const NV = window.Native;
  const navbar = $("#navbar"), navBg = navbar && navbar.querySelector(".navbar-bg"), navTitle = $("#navbarTitle");
  let navRaf = 0, navCompact = null;
  function updateNavbar() {
    navRaf = 0;
    const h1 = curTab && document.querySelector(`#tab-${curTab} h1`);
    if (!navbar || !NV || !h1) return;
    const r = h1.getBoundingClientRect(), p = NV.titleProgress(r.top, r.height, navbar.offsetHeight);
    navBg.style.opacity = p ? String(Math.round(p * 100) / 100) : "";
    const compact = p > 0.85;
    if (compact !== navCompact) { navCompact = compact; navbar.classList.toggle("compact", compact); }
  }
  function queueNavbar() { if (!navRaf) navRaf = requestAnimationFrame(updateNavbar); }
  window.addEventListener("scroll", queueNavbar, { passive: true });
  window.addEventListener("resize", queueNavbar);
  function route() {
    const id = decodeURIComponent(location.hash.slice(1));
    // Detailansicht, z. B. #erholung-hrv: passenden Tab zeigen und das Blatt öffnen
    const push = pushOf(id);
    if (push) {   // eigene Ansicht von rechts (z. B. #training-aktivitaeten, #plan-woche-2027-03-08)
      if (md.key) closeMetric();
      if (wks.open) closeWeek();
      if (showTab(PUSH[push.base].tab)) window.scrollTo(0, tabScroll[curTab] || 0);
      if (pv.id !== id) { if (!pv.id) mdScrollY = window.scrollY; openPush(id); }
      return;
    }
    const metric = metricOfHash(id);
    if (metric) {
      if (showTab(metric.tab)) window.scrollTo(0, tabScroll[curTab] || 0);
      if (!md.key && !wks.open) mdScrollY = window.scrollY;   // Position merken, um sie nach dem Schließen wiederherzustellen
      openMetric(metric.key);
      return;
    }
    if (id === "heute-woche") {   // Wochenblatt; „Zurück“ aus einer Detailansicht darüber schließt nur diese
      if (md.key) closeMetric();
      if (showTab("heute")) window.scrollTo(0, tabScroll[curTab] || 0);
      if (!wks.open) { mdScrollY = window.scrollY; openWeek(); }
      return;
    }
    const fromMetric = !!md.key || wks.open || !!pv.id;   // „Zurück“ aus Blatt oder Ansicht: schließen, Scroll-Position behalten
    if (md.key) closeMetric();
    if (wks.open) closeWeek();
    if (pv.id) closePush();
    const changed = showTab(tabOf(id));
    if (id && !TABS.includes(id) && document.getElementById(id)) {
      requestAnimationFrame(() => { const el = document.getElementById(id); if (el) el.scrollIntoView({ block: "start" }); });
    } else if (fromMetric && !changed) {
      window.scrollTo(0, mdScrollY);   // der Browser springt sonst zum Abschnitt #erholung
    } else {
      window.scrollTo(0, changed ? tabScroll[curTab] || 0 : 0);
    }
  }
  let mdScrollY = 0;
  // Detailansicht oder Wochenblatt per Link geöffnet → „Fertig“ geht im Verlauf zurück; per Direktlink → Hash ersetzen
  document.addEventListener("click", (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    const h = decodeURIComponent(a.getAttribute("href").slice(1)), sheet = a.closest("#infoSheet, #settingsSheet");
    if (sheet) closeSheet(sheet);   // Link in einem Blatt (z. B. „Rennplan“ am Renntag): Blatt schließen, dann die Ansicht zeigen
    if (metricOfHash(h)) { md.pushed = true; md.opener = a; }
    else if (h === "heute-woche") { wks.pushed = true; wks.opener = a; }
    else if (pushOf(h)) pv.link = { opener: a, from: pv.id ? PUSH[pushOf(pv.id).base].title : null };
  });
  const wSheet = $("#weekSheet");
  setupSheet(wSheet);
  wSheet._onUserClose = () => {
    if (wks.pushed) { history.back(); return; }
    history.replaceState(null, "", "#heute");
    route();
  };
  setupSheet($("#infoSheet"));
  const mSheet = $("#metricSheet");
  setupSheet(mSheet);
  mSheet._onUserClose = () => {
    if (md.pushed) { history.back(); return; }
    const m = MX.byKey[md.key];
    history.replaceState(null, "", `#${m ? m.tab : "heute"}`);
    route();
  };
  window.addEventListener("hashchange", route);
  // Erneutes Tippen auf den aktiven Tab scrollt weich nach ganz oben – auch wenn gerade ein Abschnitt im Link steht (#gym)
  document.querySelectorAll(".tabbar .tab").forEach((t) => t.addEventListener("click", (e) => {
    if (t.getAttribute("href") !== `#${curTab}` || md.key || wks.open) return;
    e.preventDefault();
    if (pv.id) { history.replaceState(null, "", `#${curTab}`); route(); return; }   // wie iOS: zurück zur Übersicht des Tabs
    if (location.hash !== `#${curTab}`) history.replaceState(null, "", `#${curTab}`);
    window.scrollTo({ top: 0, behavior: reduceMotion() ? "auto" : "smooth" });
  }));

  /* ---------- Zahlen zählen beim ersten Anzeigen kurz hoch (Ringe, große Kachelwerte; js/native.js) ---------- */
  // Einmal pro Kachel und Sitzung, wenn sie zum ersten Mal sichtbar ist; gleiche Dauer und Kurve wie die Ringe.
  // Die Zahl steht dabei in fester Breite rechtsbündig, damit die Einheit daneben nicht wandert. Wird die Kachel
  // währenddessen neu gezeichnet (z. B. wenn Zone 2 nachlädt), läuft das Zählen auf der neuen an derselben Stelle weiter.
  const COUNT_MS = RING_MS, counted = new Map();   // Schlüssel (Tab + Kachel) → Startzeit
  const countKey = (el) => {
    const panel = el.closest(".tab-panel"), tile = el.closest(".kpi, .ring-legend > div, .lift, .hl"), label = tile && tile.querySelector(".label, .rl-name, .lift-name, .hl-title");
    return panel && label ? `${panel.id}|${label.textContent.trim()}` : null;
  };
  function runCount(el, t0) {
    if (/:/.test(el.textContent)) return;   // Uhrzeiten und Pace nicht
    const items = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { const p = NV.parseNumber(n.data); if (p && p.value) items.push({ n, p }); }
    items.forEach((it) => {
      const m = /^(\s*)(\S+)(\s*)$/.exec(it.n.data), span = document.createElement("span");
      span.textContent = m[2];
      it.n.replaceWith(...[m[1], span, m[3]].filter((x) => x !== ""));
      const w = span.getBoundingClientRect().width;
      Object.assign(span.style, { display: "inline-block", width: `${Math.ceil(w)}px`, textAlign: "right" });
      it.span = span; it.final = m[2];
    });
    if (!items.length) return;
    const step = () => {
      const t = Math.min(1, Math.max(0, (performance.now() - t0) / COUNT_MS));   // Uhrzeit statt Bild-Zeitstempel: nie rückwärts
      items.forEach((it) => { it.span.textContent = t < 1 ? NV.countText(it.p, t) : it.final; });
      if (t < 1) requestAnimationFrame(step); else items.forEach((it) => it.span.removeAttribute("style"));
    };
    items.forEach((it) => { it.span.textContent = NV.countText(it.p, Math.max(0, (performance.now() - t0) / COUNT_MS)); });
    requestAnimationFrame(step);
  }
  const COUNT_SEL = ".tab-panel .kpi .value, .tab-panel .rl-val b, .tab-panel .lift-val, .tab-panel .hl-val";
  const inView = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight; };
  const startCount = (el, k) => { const t0 = performance.now(); counted.set(k, t0); runCount(el, t0); };
  // Erst sichtbar werdende Zahlen (weiter unten): kurz bevor sie ins Bild kommen, damit nie der Endwert aufblitzt
  const countIO = typeof IntersectionObserver === "function" ? new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    countIO.unobserve(e.target);
    const k = countKey(e.target);
    if (k && !counted.has(k) && !reduceMotion()) startCount(e.target, k);
  }), { rootMargin: "0px 0px 20% 0px" }) : null;
  // Läuft vor dem nächsten Zeichnen: sichtbare Zahlen beginnen sofort bei 0, die übrigen warten aufs Sichtbarwerden
  function armCounts() {
    if (!countIO || !NV || reduceMotion()) return;
    document.querySelectorAll(COUNT_SEL).forEach((el) => {
      if (el._counted) return;
      el._counted = true;
      const k = countKey(el);
      if (!k || el.closest("[aria-live]")) return;
      if (counted.has(k)) { if (performance.now() - counted.get(k) < COUNT_MS) runCount(el, counted.get(k)); return; }   // neu gezeichnet: weiterzählen
      if (!el.closest(".tab-panel[hidden]") && inView(el)) startCount(el, k); else countIO.observe(el);
    });
  }
  // Tab-Wechsel: Zahlen, die jetzt im Bild sind, beginnen vor dem ersten Zeichnen
  function countVisible(panel) {
    if (!countIO || !NV || reduceMotion()) return;
    panel.querySelectorAll(COUNT_SEL).forEach((el) => {
      const k = countKey(el);
      if (!el._counted || !k || counted.has(k) || el.closest("[aria-live]") || !inView(el)) return;
      countIO.unobserve(el);
      startCount(el, k);
    });
  }
  // Direkt nach jedem Neuzeichnen (Mikrotask, also vor dem nächsten Bild) – so blitzt nie kurz der Endwert auf
  if (typeof MutationObserver === "function") new MutationObserver(armCounts).observe($("main"), { childList: true, subtree: true });
  route();
  armCounts();   // nach dem Routing: dann ist der richtige Tab sichtbar (Direktlink z. B. #erholung)

  // Vor Ort (Blatt mit Schaltern): Änderung gilt sofort für den Vorschlag
  setupSheet($("#equipSheet"));
  $("#equipList").addEventListener("click", (e) => {
    const row = e.target.closest("[data-eq-row]");
    if (!row) return;
    const k = row.dataset.eqRow, cur = loadEquipment();
    const next = cur.includes(k) ? cur.filter((x) => x !== k) : cur.concat(k);
    if (!next.length) return;   // mindestens eine Ausstattung bleibt an
    saveEquipment(next);
    renderEquipList();
    today();
    const sw = $(`#equipList [data-eq="${k}"]`); if (sw) sw.focus({ preventScroll: true });
  });

  // Einstellungen (Zahnrad neben „Heute“)
  const settings = $("#settingsSheet");
  setupSheet(settings);
  // Über die Daten: Stand von Strava und Garmin in Gerätezeit (js/freshness.js)
  function renderAbout() {
    const FR = window.Freshness, f = FRESH;
    const st = (x) => (x && x.at && FR ? FR.stamp(x.at) : null);
    const rows = [
      ["Strava", st(f && f.strava) || fmtDate(snap, { day: "2-digit", month: "2-digit" }), f && f.strava && f.strava.level !== "ok" ? "älter als erwartet" : ""],
      ["Garmin", st(f && f.garmin) || "–", f && f.garmin && f.garmin.level !== "ok" && f.garmin.level !== "unknown" ? "älter als erwartet" : ""],
    ];
    const cb = $("#copyBox"), kb = $("#calBox"); if (cb) cb.innerHTML = copyRow(); if (kb) kb.innerHTML = calRow();
    const times = FR && FR.localTimes ? FR.localTimes((window.TRAINING.freshness || {}).stravaRunsUtc, -realNow().getTimezoneOffset()) : [];
    $("#aboutWhen").textContent = `Neue Einheiten von Strava kommen zweimal am Tag${times.length ? `, etwa um ${times.join(" und ")} Uhr (deine Ortszeit)` : ""}. Garmin läuft danach und noch ein- bis viermal am Tag. Neu laden: ↻ neben „Heute“ oder in der App vom Home-Bildschirm nach unten ziehen.`;
    $("#aboutStand").innerHTML = rows.map(([title, val, sub]) => irow({ title, sub, val: `<b>${esc(val)}</b>` })).join("") + garminRow();
  }
  $("#settingsBtn").addEventListener("click", (e) => { renderAbout(); openSheet("settingsSheet", e.currentTarget); });
  // Größenänderung (Drehen, Fenster): Diagramme mit neuer Breite zeichnen (zusätzlich zum ResizeObserver)
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { hideTip(); redrawCharts(); layoutTimeline(false); }, 150); });
  $("#toggleOther").setAttribute("aria-pressed", showOther);
  $("#toggleOther").addEventListener("click", (e) => { showOther = !showOther; e.currentTarget.setAttribute("aria-pressed", showOther); volumeChart(); });
  $("#toggleTable").addEventListener("click", (e) => {
    const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
    e.currentTarget.setAttribute("aria-pressed", on);
    $("#volTable").hidden = !on; $("#volChart").hidden = on;
    if (!on) volumeChart();
  });
  window.__appReady = true;   // Start vollständig – sonst zeigt index.html eine Fehlermeldung statt grauer Platzhalter
})();
