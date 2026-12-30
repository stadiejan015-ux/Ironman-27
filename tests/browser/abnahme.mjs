/*
 * Abnahme im Browser: jeder Stichtag nur über den Link ?heute=JJJJ-MM-TT (keine feste Uhr), iPhone und iPad,
 * hell und dunkel (hell in Europe/Berlin, dunkel in Asia/Makassar = Bali-Zeit). Dazu: ungültiges Datum, ohne Parameter,
 * „Beenden“, nichts gespeichert (auch nicht nach Antippen), die eigenen Ansichten (Wochenplan, Alle Wochen, Rennplan), das Kalender-Abo und die
 * Seite mit Parameter aus dem Service Worker (Server aus).
 *
 * Läuft nicht im normalen Testlauf (braucht Playwright mit Chromium). Aufruf aus dem Repo-Ordner:
 *   node tests/browser/abnahme.mjs              → Bericht, Exit-Code 1 bei Problemen
 *   node tests/browser/abnahme.mjs <Ordner>     → zusätzlich Bildschirmfotos (iPhone) in <Ordner>
 *   ABNAHME_NUR=2027-01-12,2027-06-27 node tests/browser/abnahme.mjs  → nur diese Stichtage (plus die Prüfungen am Ende);
 *     mit aufgeteilten Tagen in mehreren Aufrufen nebeneinander geht es schneller
 * Die Erwartungen stehen auch in README.md („Abnahme vor dem 11.01.“). Weicht etwas ab: Ursache suchen, nicht die
 * Erwartung anpassen. Angaben, die erst später dazukommen (Testwerte, Marathon-Datum, Startzeit, Zielzeiten), bleiben hier
 * außen vor (tests/stand.js), sonst würde jede davon die erwarteten Zahlen verschieben.
 */
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const { apply, stand, training } = require("../stand.js");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
if (JSON.stringify(stand()) !== JSON.stringify(training())) console.log("Hinweis: js/data.js hat neuere Angaben (Testwerte, Termine, Startzeit oder Zielzeiten). Die Abnahme rechnet ohne sie.");
const SHOTS = process.argv[2] ? path.resolve(process.argv[2]) : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

// ---------- Erwartung je Stichtag (Werte ohne Bereitschafts-Anpassung) ----------
// sessions: Titel · Dauer wie in „Heute dran“; soll: Gesamt-Soll der Woche im Wochenblatt; event: Zeile „Wettkampf“
// notes (Paket 8): Hinweis zum Stand von FTP/CSS je Einheit ({} = an keiner Einheit); dayNote: Satz zum Tag;
// focus: „Fokus aktuell“ in der Rennvorbereitung (Tab Plan) = erster Fokus-Punkt der Phase aus js/data.js
const CASES = [
  { date: "2027-01-12", sessions: ["Schwimmen Technik · 40 min", "Oberkörper · 50 min"], soll: "6,5", noHard: true, focus: "Leicht in den Plan starten" },
  { date: "2027-01-20", sessions: ["Lauf locker · 30 min", "Rad Zone 2 · 35 min"], soll: "11", noHard: true, focus: "Umfang Woche für Woche steigern",
    notes: { "Rad Zone 2": "FTP 286 W vom 24.10., vor der Reise gemessen – Watt eher zu hoch, im Zweifel nach Puls. Neuer Test Mi 27.01." } },
  { date: "2027-01-27", sessions: ["Lauf locker · 35 min", "FTP-Test · 60 min"], soll: "12,6", notes: {}, dayNote: "FTP-Test heute: Lauf-Intervalle dafür locker.", focus: "Viel Zone 2 auf Rad (Zwift) und Lauf" },
  { date: "2027-01-29", sessions: ["CSS-Test · 45 min", "Oberkörper · 70 min"], soll: "12,6", notes: {} },
  { date: "2027-02-02", sessions: ["Schwimmen Serie · 35 min", "Rad Zone 2 · 65 min"], soll: "13",
    notes: { "Schwimmen Serie": "CSS-Test vom 29.01. noch nicht eingetragen – Zeiten Claude Code sagen", "Rad Zone 2": "FTP-Test vom 27.01. noch nicht eingetragen – Wert Claude Code sagen" } },
  { date: "2027-02-18", sessions: ["Leg Day · 70 min", "Schwimmen Technik · 45 min"], soll: "17,3", head: "Noch 2 Tage bis Trainingslager" },
  { date: "2027-02-20", sessions: ["Langer Lauf · 1:30 h", "Technik-Schwimmen · 60 min"], soll: "17,3", noSport: "Kraft" },
  { date: "2027-02-22", sessions: ["Lauf locker · 65 min"], soll: "16,5", noSport: "Kraft", focus: "Lange Fahrten mit echten Watt" },
  { date: "2027-03-10", sessions: ["Lauf-Intervalle · 55 min", "Rad Zone 2 · 70 min"], soll: "17,5" },
  { date: "2027-03-30", sessions: ["Schwimmen Serie · 45 min", "Rad Zone 2 · 75 min"], soll: "14,9" },
  { date: "2027-04-24", head: "Heute: Konstanzer Triathlon", soll: "6,9", event: "1,3" },
  { date: "2027-05-08", sessions: ["Langer Lauf · 1:50 h", "Technik-Schwimmen · 20 min"], soll: "8", noSport: "Rad" },
  { date: "2027-05-16", sessions: ["Lauf locker · 20 min"], soll: "8", noSport: "Rad", focus: "Erhaltung mit Laufen, Schwimmen, Gym" },
  { date: "2027-06-06", sessions: ["Lange Fahrt im Renntempo · 4:00 h", "Koppellauf · 30 min"], soll: "14,8" },
  { date: "2027-06-17", sessions: ["Schwimmen Technik · 25 min"], soll: "9", noSport: "Kraft", dayNote: "Kein Leg Day: noch 10 Tage bis „Ironman Frankfurt“." },
  { date: "2027-06-24", sessions: ["Schwimmen Technik · 20 min"], soll: "15,2", event: "11,7", noSport: "Kraft", head: "Noch 3 Tage bis Frankfurt" },
  { date: "2027-06-27", head: "Heute: Ironman Frankfurt", soll: "15,2", event: "11,7" },
];
if (process.env.ABNAHME_NUR) { const nur = process.env.ABNAHME_NUR.split(","); CASES.splice(0, CASES.length, ...CASES.filter((c) => nur.includes(c.date))); }
const WD = ["So.", "Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa."];
const ddmm = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
const utc = (iso) => new Date(`${iso}T12:00:00Z`);
const mondayIso = (iso) => { const d = utc(iso); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const bannerOf = (iso) => `Testansicht: ${WD[utc(iso).getUTCDay()]}, ${ddmm(iso)}${iso.slice(0, 4)}`;
const BAD_TEXT = /NaN|undefined|\bnull\b/;

// ---------- kleiner Server für den Repo-Ordner (ohne Abhängigkeiten) ----------
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const sockets = new Set();
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
  if (p === "/js/data.js") res.end(`${fs.readFileSync(file, "utf8")}\n(${apply})(window.TRAINING);\n`);
  else fs.createReadStream(file).pipe(res);
});
server.on("connection", (s) => { sockets.add(s); s.on("close", () => sockets.delete(s)); });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const stopServer = () => new Promise((r) => { server.close(r); sockets.forEach((s) => s.destroy()); });

const problems = [], notes = [];
const browser = await chromium.launch();
const DEVICES = [["iPhone", "iPhone 13"], ["iPad", "iPad (gen 7)"]];
const SCHEMES = [["hell", "light", "Europe/Berlin"], ["dunkel", "dark", "Asia/Makassar"]];

async function newPage(devName, scheme, tz, sw = "block") {
  const { defaultBrowserType, ...dev } = devices[devName];
  const ctx = await browser.newContext({ ...dev, colorScheme: scheme, timezoneId: tz, locale: "de-DE", serviceWorkers: sw });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(`JS-Fehler: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errs.push(`Konsole: ${m.text()}`); });
  return { ctx, page, errs };
}
const ready = (page) => page.waitForFunction(() => window.__appReady && document.querySelector("#today .today-main-card"), null, { timeout: 15000 });
// Text und Überlauf eines Bereichs (sichtbare Seite)
const pageCheck = (page) => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, text: document.body.innerText }));

// iPhone und iPad, hell und dunkel laufen gleichzeitig (vier Fenster), je Fenster ein Stichtag nach dem anderen
await Promise.all(DEVICES.flatMap(([dk, devName]) => SCHEMES.map(async ([sk, scheme, tz]) => {
  for (const c of CASES) {
    const id = `${ddmm(c.date)} [${dk} ${sk}]`;
    const bad = (msg) => problems.push(`${id} ${msg}`);
    const { ctx, page, errs } = await newPage(devName, scheme, tz);
    await page.goto(`${BASE}?heute=${c.date}#heute`, { waitUntil: "load" });
    await ready(page);
    await page.waitForTimeout(300);
    const h = await page.evaluate(() => ({
      banner: (() => { const b = document.querySelector("#testBanner"); return b && !b.hidden ? b.querySelector("b").textContent : null; })(),
      exit: (() => { const a = document.querySelector("#testBanner .test-exit"); return a ? a.getAttribute("href") : null; })(),
      exitH: (() => { const a = document.querySelector("#testBanner .test-exit"); return a ? a.getBoundingClientRect().height : 0; })(),
      date: document.querySelector("#todayDate").textContent,
      line: document.querySelector("#todayLine").textContent,
      rows: [...document.querySelectorAll('#today .due-row[data-open^="session"]')].map((r) => ({ cat: r.querySelector(".row-cat").textContent, title: r.querySelector(".row-title").textContent, sub: (r.querySelector(".row-sub") || {}).textContent || "",
        notes: [...(document.getElementById(`due-${r.dataset.open}`) || document.createElement("div")).querySelectorAll(".test-note")].map((p) => p.textContent) })),
      dayNotes: [...document.querySelectorAll("#today .due-detail .due-note")].map((p) => p.textContent),
      main: document.querySelector("#today").innerText,
      fresh: !document.querySelector("#freshBanner").hidden,
      stored: Object.keys(localStorage),
    }));
    if (h.banner !== bannerOf(c.date)) bad(`Streifen „${h.banner}“ statt „${bannerOf(c.date)}“`);
    if (h.exit !== "/#heute") bad(`„Beenden“ zeigt auf ${h.exit}`);
    if (h.exitH < 44) bad(`„Beenden“ nur ${h.exitH}px hoch`);
    if (c.sessions) {
      const got = h.rows.map((r) => r.title);
      if (JSON.stringify(got) !== JSON.stringify(c.sessions)) bad(`Heute dran: ${JSON.stringify(got)} statt ${JSON.stringify(c.sessions)}`);
    }
    if (c.noHard && h.rows.some((r) => /intensiv/.test(r.sub))) bad("harte Einheit im Wiedereinstieg");
    if (c.notes) for (const r of h.rows) {   // Hinweis zu FTP/CSS genau unter den erwarteten Einheiten
      const want = Object.entries(c.notes).find(([t]) => r.title.startsWith(`${t} ·`));
      if (JSON.stringify(r.notes) !== JSON.stringify(want ? [want[1]] : [])) bad(`Hinweis unter „${r.title}“: ${JSON.stringify(r.notes)} statt ${JSON.stringify(want ? [want[1]] : [])}`);
    }
    if (c.dayNote && !h.dayNotes.includes(c.dayNote)) bad(`Satz zum Tag fehlt: „${c.dayNote}“ (${JSON.stringify(h.dayNotes)})`);
    if (c.noSport && h.rows.some((r) => r.cat === c.noSport)) bad(`${c.noSport} sollte fehlen`);
    if (c.head && !h.line.startsWith(c.head)) bad(`Kopf „${h.line}“, erwartet „${c.head} …“`);
    if (/angepasst/i.test(h.main)) bad("„angepasst“ in der Testansicht");
    if (!/Testansicht: ohne Garmin-Bereitschaft, Ist-Werte nur bis heute/.test(h.main)) bad("Satz zur Testansicht fehlt");
    if (h.fresh) bad("Hinweis zum Datenstand sichtbar");
    if (h.stored.length) bad(`gespeichert: ${h.stored.join(", ")}`);
    // Wochenkarte auf „Heute“ (Mo/Di zeigt sie absichtlich die Vorwoche, js/weekly.js defaultWeekStart)
    await page.evaluate(() => document.querySelector("#weekCard").scrollIntoView({ block: "center" }));
    await page.waitForTimeout(1500);   // Zahlen zählen beim ersten Sichtbarwerden hoch
    const wc = await page.evaluate(() => ({ range: document.querySelector("#weekCard .wk-cap-range").textContent, stat: document.querySelector("#weekCard .kpi .label").textContent, val: document.querySelector("#weekCard .kpi .value").textContent }));
    if (dk === "iPhone" && sk === "hell") {
      const wcSoll = wc.stat === "Ist / Soll" ? wc.val.split("/")[1].replace(/\s|h/g, "") : "–";
      if (!wc.range.startsWith(ddmm(mondayIso(c.date)))) notes.push(`${ddmm(c.date)} Wochenkarte zeigt die Vorwoche (${wc.range}, ${wc.stat} ${wc.val.replace(/\s+/g, " ")}); Soll ${c.soll} h steht im Wochenblatt nach Tippen auf →`);
      else if (wcSoll !== c.soll) bad(`Wochenkarte Soll ${wcSoll} statt ${c.soll}`);
    }
    if (SHOTS && dk === "iPhone") await page.screenshot({ path: `${SHOTS}/${c.date}-heute-${sk}.png`, fullPage: false });
    // Wochenblatt: Woche des Stichtags, Gesamt-Soll und Summe der Zeilen
    await page.click("#weekCard");
    await page.waitForSelector("#weekBody .week-range");
    await page.waitForTimeout(400);
    for (let i = 0; i < 2; i++) {
      const r = await page.textContent("#weekBody .week-range");
      if (r.startsWith(ddmm(mondayIso(c.date)))) break;
      await page.click('#weekBody [data-wk="-1"]');
      await page.waitForTimeout(250);
    }
    const wk = await page.evaluate(() => ({
      range: document.querySelector("#weekBody .week-range").textContent,
      rows: [...document.querySelectorAll("#weekBody .si-row")].map((r) => ({ label: r.querySelector(".si-label").textContent, val: r.querySelector(".si-val [aria-hidden]").textContent.replace(/ /g, " "), sr: r.querySelector(".si-val .sr-only").textContent })),
      text: document.querySelector("#weekBody").innerText,
    }));
    if (!wk.range.startsWith(ddmm(mondayIso(c.date)))) bad(`Wochenblatt zeigt ${wk.range}`);
    const soll = (r) => (r && r.val.includes("/") ? r.val.split("/")[1].replace(/\s|h/g, "") : null);
    const num = (x) => Number(String(x).replace(",", "."));
    const tot = wk.rows.find((r) => r.label === "Gesamt"), ev = wk.rows.find((r) => r.label === "Wettkampf");
    if (soll(tot) !== c.soll) bad(`Soll ${soll(tot)} statt ${c.soll} (${JSON.stringify(wk.rows.map((r) => [r.label, r.val]))})`);
    if (c.event ? soll(ev) !== c.event : ev) bad(`Zeile Wettkampf ${ev ? ev.val : "fehlt"}${c.event ? `, erwartet Soll ${c.event}` : ", erwartet keine"}`);
    const parts = wk.rows.filter((r) => !["Gesamt", "Wintersport"].includes(r.label) && soll(r) != null);
    const sum = parts.reduce((a, r) => a + num(soll(r)), 0);
    if (Math.abs(sum - num(soll(tot))) > 0.05 * parts.length + 1e-9) bad(`Summe der Zeilen ${sum} ≠ Gesamt ${soll(tot)}`);
    if (wk.rows.some((r) => /\b1,\d Stunde\b|\b(?!1 )\d+(,\d)? Stunde\b/.test(r.sr))) bad(`Vorlesetext „Stunde“: ${wk.rows.map((r) => r.sr).join(" | ")}`);
    if (BAD_TEXT.test(wk.text)) bad("Wochenblatt: NaN/undefined/null");
    if (SHOTS && dk === "iPhone") await page.screenshot({ path: `${SHOTS}/${c.date}-woche-${sk}.png`, fullPage: false });
    if (dk === "iPhone" && sk === "hell") console.log(`${ddmm(c.date)} ${h.rows.map((r) => r.title).join(" + ") || "–"} | ${h.line} | Woche ${wk.range}: ${wk.rows.map((r) => `${r.label} ${r.val}`).join(", ")}`
      + `${h.rows.some((r) => r.notes.length) ? ` | Hinweise: ${h.rows.filter((r) => r.notes.length).map((r) => `${r.title.split(" ·")[0]}: ${r.notes.join(" / ")}`).join("; ")}` : ""}`);
    // alle Tabs: kein NaN/undefined/null, kein seitlicher Überlauf
    for (const tab of ["heute", "training", "erholung", "plan"]) {
      await page.evaluate((t) => { location.hash = `#${t}`; }, tab);
      await page.waitForFunction((t) => !document.querySelector(`#tab-${t}`).hidden && !document.documentElement.classList.contains("push-open"), tab, { timeout: 5000 }).catch(() => bad(`Tab ${tab} öffnet nicht`));
      await page.waitForTimeout(250);
      const pc = await pageCheck(page);
      if (pc.sw > pc.iw) bad(`Tab ${tab}: seitlicher Überlauf ${pc.sw} > ${pc.iw}`);
      if (tab === "plan" && c.focus) {
        const f = await page.evaluate(() => { const e = document.querySelector("#raceCard .race-focus"); return e ? e.textContent : null; });
        if (f !== `Fokus aktuell: ${c.focus}`) bad(`Fokus „${f}“ statt „Fokus aktuell: ${c.focus}“`);
      }
      if (BAD_TEXT.test(pc.text)) bad(`Tab ${tab}: ${pc.text.match(new RegExp(`.{0,40}${BAD_TEXT.source}.{0,20}`))?.[0]}`);
    }
    errs.forEach((e) => bad(e));
    await ctx.close();
  }
})));

// ---------- eigene Ansichten: Wochenplan, Alle Wochen, Rennplan, Kalender-Abo, nach dem Rennen ----------
await Promise.all(DEVICES.map(async ([dk, devName], k) => {
  const [sk, scheme, tz] = SCHEMES[k], { ctx, page, errs } = await newPage(devName, scheme, tz);
  const bad = (msg) => problems.push(`Ansichten [${dk} ${sk}] ${msg}`);
  const open = async (hash, day) => {
    await page.goto(`${BASE}?heute=${day}#${hash}`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__appReady, null, { timeout: 15000 });
    await page.waitForTimeout(500);
    const pc = await pageCheck(page);
    if (pc.sw > pc.iw) bad(`#${hash}: seitlicher Überlauf ${pc.sw} > ${pc.iw}`);
    if (BAD_TEXT.test(pc.text)) bad(`#${hash}: NaN/undefined/null`);
    return pc.text.replace(/\u00a0/g, " ");
  };
  const woche = await open("plan-woche-2027-02-20", "2027-02-10");
  for (const t of ["15.02. – 21.02.", "Soll 17,3 h", "Montag 15.02.", "Sonntag 21.02.", "Lange Ausfahrt · 4:55 h"]) if (!woche.includes(t)) bad(`Wochenplan: „${t}“ fehlt`);
  const alle = await open("plan-wochen", "2027-02-10");
  for (const t of ["Umfangreichste Woche", "12.04. – 18.04.", "langer Lauf 2:45 h, lange Fahrt 5:30 h", "Gestrichelt: deine größte Woche bisher"]) if (!alle.includes(t)) bad(`Alle Wochen: „${t}“ fehlt`);
  const rennen = await open("plan-rennen", "2027-06-20");
  for (const t of ["Prognose ", "Ziel 11:40 h", "Wechsel 1, 6 min.", "g Kohlenhydrate pro Stunde", "Packliste"]) if (!rennen.includes(t)) bad(`Rennplan: „${t}“ fehlt`);
  // Auch nach dem Antippen speichert die Testansicht nichts: Packliste abhaken, Hinweis ausblenden
  const done = () => page.evaluate(() => /(\d+) von \d+ eingepackt/.exec(document.body.innerText)?.[1]);
  await page.click("[data-pack]");
  if ((await done()) !== "1") bad(`Packliste: ${await done()} statt 1 eingepackt`);
  await open("heute", "2027-06-02");
  const hints = await page.locator("[data-hint]").count();
  await page.locator("[data-hint]").first().click();
  if (!hints || (await page.locator("[data-hint]").count()) !== hints - 1) bad(`Hinweis ausblenden: ${hints} Knöpfe vorher`);
  const stored = await page.evaluate(() => Object.entries(localStorage).map(([k, v]) => `${k}=${v}`));
  if (stored.length) bad(`Testansicht hat gespeichert: ${stored.join(", ")}`);
  const danach = await open("heute", "2027-07-05");
  if (!/Ironman Frankfurt war vor 8 Tagen/.test(danach)) bad("nach dem Rennen: „Ironman Frankfurt war vor 8 Tagen“ fehlt");
  // Kalender-Abo: Link öffnet die Kalender-App (webcal), die Datei liegt daneben und ist ein Kalender
  await page.click("#settingsBtn");
  const cal = await page.evaluate(async () => { const a = document.querySelector('#calBox a'), r = await fetch("plan.ics"); return { href: a && a.href, status: r.status, start: (await r.text()).slice(0, 15) }; });
  if (!/^webcal:\/\/.+\/plan\.ics$/.test(cal.href || "") || cal.status !== 200 || cal.start !== "BEGIN:VCALENDAR") bad(`Kalender-Abo: ${JSON.stringify(cal)}`);
  if (dk === "iPhone") console.log(`Ansichten: Wochenplan, Alle Wochen, Rennplan, nach dem Rennen, Kalender-Abo (${cal.href})`);
  errs.forEach((e) => bad(e));
  await ctx.close();
}));

// ---------- ungültiges Datum, ohne Parameter, „Beenden“ ----------
{
  const { ctx, page, errs } = await newPage("iPhone 13", "light", "Europe/Berlin");
  await page.goto(`${BASE}?heute=2027-02-30#heute`, { waitUntil: "load" });
  await ready(page);
  const inv = await page.evaluate(() => ({ banner: document.querySelector("#testBanner").hidden ? null : document.querySelector("#testBanner b").textContent, date: document.querySelector("#todayDate").textContent, main: document.querySelector("#today").innerText }));
  const realDate = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "short", timeZone: "Europe/Berlin" });
  if (inv.banner !== "Test-Datum ungültig") problems.push(`ungültig: Streifen „${inv.banner}“`);
  if (inv.date !== realDate) problems.push(`ungültig: Datum „${inv.date}“ statt heute „${realDate}“`);
  if (/Testansicht: ohne Garmin/.test(inv.main)) problems.push("ungültig: Satz zur Testansicht sichtbar");
  console.log(`ungültig (2027-02-30): Streifen „${inv.banner}“, Datum ${inv.date}`);
  await page.goto(`${BASE}#plan`, { waitUntil: "load" });
  await ready(page);
  if (!(await page.evaluate(() => document.querySelector("#testBanner").hidden))) problems.push("ohne Parameter: Streifen sichtbar");
  // „Beenden“ nach Tab-Wechsel: gleiche Seite, gleicher Tab, ohne heute=
  await page.goto(`${BASE}?heute=2027-02-22#heute`, { waitUntil: "load" });
  await ready(page);
  await page.evaluate(() => { location.hash = "#plan"; });
  await page.waitForTimeout(300);
  await Promise.all([page.waitForNavigation(), page.click("#testBanner .test-exit")]);
  await ready(page);
  const ex = await page.evaluate(() => ({ url: location.pathname + location.search + location.hash, banner: !document.querySelector("#testBanner").hidden, tab: !document.querySelector("#tab-plan").hidden }));
  if (ex.url !== "/#plan" || ex.banner || !ex.tab) problems.push(`Beenden: ${JSON.stringify(ex)}`);
  console.log(`Beenden: ${ex.url}, Streifen ${ex.banner ? "sichtbar" : "weg"}, Tab Plan ${ex.tab ? "offen" : "zu"}`);
  errs.forEach((e) => problems.push(`ungültig/Beenden: ${e}`));
  await ctx.close();
}

// ---------- Service Worker: Seite mit Parameter aus dem Cache (Server aus) ----------
{
  const { ctx, page, errs } = await newPage("iPad (gen 7)", "light", "Asia/Makassar", "allow");
  await page.goto(`${BASE}#heute`, { waitUntil: "load" });
  await ready(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => { const k = await caches.keys(); if (!k.length) return false; const c = await caches.open(k[0]); return (await c.keys()).length >= 25; }, null, { timeout: 20000, polling: 300 });
  await page.reload({ waitUntil: "load" });
  await ready(page);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) problems.push("Service Worker steuert die Seite nicht");
  await stopServer();
  await page.goto(`${BASE}?heute=2027-02-22#heute`, { waitUntil: "load" });
  await ready(page);
  const off = await page.evaluate(() => ({ banner: document.querySelector("#testBanner b")?.textContent, rows: [...document.querySelectorAll('#today .due-row[data-open^="session"] .row-title')].map((r) => r.textContent), sw: !!navigator.serviceWorker.controller }));
  if (off.banner !== bannerOf("2027-02-22") || off.rows.join() !== "Lauf locker · 65 min" || !off.sw) problems.push(`Service Worker offline: ${JSON.stringify(off)}`);
  console.log(`Service Worker, Server aus: ${off.banner} · ${off.rows.join(" + ")}`);
  errs.filter((e) => !/Failed to load resource|ERR_CONNECTION_REFUSED|net::ERR/.test(e)).forEach((e) => problems.push(`Service Worker: ${e}`));
  await ctx.close();
}

await browser.close();
if (server.listening) await stopServer();
notes.forEach((n) => console.log(`Hinweis: ${n}`));
console.log(problems.length ? `\n${problems.length} Probleme:\n${problems.join("\n")}` : "\nAbnahme: keine Probleme.");
process.exit(problems.length ? 1 : 0);
