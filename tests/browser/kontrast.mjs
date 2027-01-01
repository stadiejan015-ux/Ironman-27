/*
 * Lesbarkeit im Browser: misst den Kontrast jedes Textes am fertigen Bildschirm, also samt Hintergrundbild, halbdurchsichtigen
 * Karten und Schatten, an vielen Scroll-Positionen. Dafür macht das Skript ein Bildschirmfoto mit unsichtbarer Schrift und
 * vergleicht die Schriftfarbe mit den Bildpunkten dahinter. Wichtig nach jeder Änderung am Hintergrundbild oder an den Karten.
 *
 * Läuft nicht im normalen Testlauf (braucht Playwright mit Chromium). Aufruf aus dem Repo-Ordner:
 *   node tests/browser/kontrast.mjs          → dunkel; Exit-Code 1, wenn etwas unter 4,5:1 liegt
 *   node tests/browser/kontrast.mjs light    → hell
 */
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MODE = process.argv[2] === "light" ? "light" : "dark";
const MIN = 4.5;
const SIZES = [[390, 844], [844, 390], [820, 1180], [1180, 820], [1366, 650], [1536, 730], [1920, 950]];
const VIEWS = ["#heute", "?heute=2027-02-02", "?heute=2027-06-17", "#erholung", "#training", "#plan", "#plan-rennen"];
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };

const server = http.createServer((req, res) => {
  let f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (f.endsWith("/")) f += "index.html";
  fs.readFile(f, (e, body) => { res.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "text/plain" }); res.end(body); });
});
await new Promise((r) => server.listen(0, r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();

// Sichtbare Texte dieser Scroll-Position mit Schriftfarbe (Deckkraft eingerechnet) und Lage; verdeckte und SVG-Texte nicht
function texts() {
  // nur zwischen den Leisten: darunter verschwindet der Text absichtlich; die Beschriftung der Leisten selbst zählt mit
  const wide = innerWidth >= 768, top = wide ? 75 : 45, bottom = innerHeight - (wide ? 0 : 50);
  const out = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walk.nextNode())) {
    const e = n.parentElement;
    if (!n.textContent.trim() || e instanceof SVGElement || e.closest(".sr-only") || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      const bar = e.closest(".tabbar, .push-back");
      if (r.width < 2 || r.top < (bar ? 0 : top) || r.bottom > (bar ? innerHeight : bottom) || r.left < 0 || r.right > innerWidth) continue;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!hit || !(hit === e || e.contains(hit) || hit.contains(e))) continue;
      let op = 1; for (let a = e; a; a = a.parentElement) op *= +getComputedStyle(a).opacity;
      if (op < 1) continue;   // bewusst ausgegraut (z. B. gesperrte Knöpfe)
      const c = getComputedStyle(e).color.match(/[\d.]+/g).map(Number);
      out.push({ ink: [c[0], c[1], c[2], c[3] ?? 1], x: r.left, y: r.top, w: r.width, h: r.height, text: `${(e.className || e.tagName)} „${n.textContent.trim().slice(0, 28)}“` });
    }
  }
  return out;
}
// Bildschirmfoto lesen und je Text den schlechtesten Kontrast bestimmen (die obersten 5 % der Bildpunkte zählen nicht: Haarlinien)
async function measure({ png, list }) {
  const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
  const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
  const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(img, 0, 0);
  const lum = (c) => { const f = c.map((x) => { const s = x / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  return list.map((t) => {
    // oben runden, nicht abschneiden: Der Browser zeichnet Flächen ab dem nächsten ganzen Bildpunkt (sonst zählt die Zeile darüber)
    const d = cx.getImageData(Math.floor(t.x), Math.round(t.y), Math.max(1, Math.floor(t.w)), Math.max(1, Math.floor(t.h))).data, ks = [];
    for (let i = 0; i < d.length; i += 12) {
      const bg = [d[i], d[i + 1], d[i + 2]], ink = bg.map((x, j) => t.ink[j] * t.ink[3] + x * (1 - t.ink[3])), a = lum(ink), b = lum(bg);
      ks.push((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
    }
    ks.sort((p, q) => p - q);
    return { k: ks[Math.floor(ks.length * 0.05)], text: t.text };
  });
}

let count = 0;
const low = new Map();
async function run([width, height]) {
  const page = await (await browser.newContext({ colorScheme: MODE, reducedMotion: "reduce", serviceWorkers: "block", viewport: { width, height } })).newPage();
  const reader = await browser.newPage();
  for (const view of VIEWS) {
    await page.goto("about:blank"); await page.goto(BASE + view);
    await page.waitForFunction(() => window.__appReady); await page.waitForTimeout(300);
    const box = view === "#plan-rennen" ? "#pushScroll" : "html";
    const max = await page.evaluate((s) => { const e = document.querySelector(s); return e.scrollHeight - e.clientHeight; }, box);
    for (let i = 0, n = Math.min(9, Math.ceil(max / (height * 0.3))); i <= n; i++) {
      await page.evaluate(([s, y]) => document.querySelector(s).scrollTo(0, y), [box, n ? (max * i) / n : 0]); await page.waitForTimeout(60);
      const list = await page.evaluate(texts);
      const style = await page.addStyleTag({ content: "*, *::before, *::after { color: transparent !important; transition: none !important; } svg { visibility: hidden !important; }" });
      const png = (await page.screenshot()).toString("base64");
      await style.evaluate((e) => e.remove());
      for (const r of await reader.evaluate(measure, { png, list })) { count++; if (r.k < MIN) { const key = `${width}x${height} ${view} ${r.text}`; low.set(key, Math.min(r.k, low.get(key) || 99)); } }
    }
  }
  await page.context().close(); await reader.close();
}
const queue = [...SIZES];
await Promise.all([0, 1, 2, 3].map(async () => { while (queue.length) await run(queue.shift()); }));
await browser.close(); server.close();
[...low].sort((a, b) => a[1] - b[1]).slice(0, 30).forEach(([k, v]) => console.log(`${v.toFixed(2)}  ${k}`));
console.log(`\n${count} Texte gemessen (${MODE === "dark" ? "dunkel" : "hell"}), ${low.size} unter 4,5:1`);
process.exit(low.size ? 1 : 0);
