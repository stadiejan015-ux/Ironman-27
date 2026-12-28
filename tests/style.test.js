/* Tests für das Aussehen (css/style.css): dunkler Modus, Kontraste, Bilder im Repo – Aufruf: node tests/style.test.js */
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const CSS = read("css/style.css").replace(/\/\*[\s\S]*?\*\//g, "");

let passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log("✓", name); } catch (e) { console.error("✗", name, "\n  ", e.message); process.exitCode = 1; } };

/* ---------- Farbwerte aus den drei Blöcken ---------- */
const blockOf = (selector) => {
  const at = CSS.indexOf(selector);
  assert.ok(at >= 0, `Block „${selector}“ fehlt`);
  return CSS.slice(CSS.indexOf("{", at) + 1, CSS.indexOf("}", at));
};
const tokensOf = (block) => Object.fromEntries(block.split(";").map((d) => /^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(d)).filter(Boolean).map((m) => [m[1], m[2]]));
const LIGHT = tokensOf(blockOf(":root {"));
const AUTO = tokensOf(blockOf(':root:not([data-theme="light"]) {')), CHOSEN = tokensOf(blockOf(':root[data-theme="dark"] {'));
const DARK = { ...LIGHT, ...CHOSEN };

/* ---------- Farben rechnen: [r, g, b, a] ---------- */
function color(value, T) {
  const v = value.trim();
  let m;
  if ((m = /^var\((--[\w-]+)\)$/.exec(v))) return color(T[m[1]], T);
  if (v === "transparent") return [0, 0, 0, 0];
  if ((m = /^#([0-9a-f]{6})$/i.exec(v))) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
  if ((m = /^rgba?\(([^)]+)\)$/.exec(v))) { const p = m[1].split(",").map(Number); return [p[0], p[1], p[2], p[3] == null ? 1 : p[3]]; }
  if ((m = /^color-mix\(in srgb, (.+?) (\d+)%, (.+)\)$/.exec(v))) {   // wie im Browser: mit der Deckkraft gewichtet
    const a = color(m[1], T), b = color(m[3], T), p = m[2] / 100, al = a[3] * p + b[3] * (1 - p);
    return [0, 1, 2].map((i) => (a[i] * a[3] * p + b[i] * b[3] * (1 - p)) / (al || 1)).concat(al);
  }
  throw new Error(`Farbe nicht lesbar: ${v}`);
}
const over = (top, below) => [0, 1, 2].map((i) => top[i] * top[3] + below[i] * (1 - top[3])).concat(1);
const lum = (c) => { const [r, g, b] = c.map((x) => { const s = x / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hex = (c) => "#" + c.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");

test("Rechenweg: Schwarz auf Weiß 21:1, halbdurchsichtig gemischt wie im Browser", () => {
  assert.strictEqual(Math.round(contrast([0, 0, 0, 1], [255, 255, 255, 1])), 21);
  assert.strictEqual(hex(over([255, 0, 0, 0.5], [0, 0, 255, 1])), "#800080");
  assert.strictEqual(hex(color("color-mix(in srgb, #ff0000 25%, #0000ff)", {})), "#4000bf");
});

/* ---------- Dunkler Modus ---------- */
test("Die beiden dunklen Blöcke (automatisch und von Hand gewählt) sind gleich", () => {
  assert.deepStrictEqual(AUTO, CHOSEN);
});

test("Dunkel ist nicht mehr schwarz, der Akzent ist nicht mehr rot", () => {
  const bg = color(DARK["--bg"], DARK), acc = color(DARK["--accent"], DARK);
  assert.ok(bg[2] > bg[0] + 20 && bg[2] >= 50, `--bg ${DARK["--bg"]} soll dunkelblau sein`);
  assert.ok(acc[0] > 220 && acc[1] > 200 && acc[2] > 170 && acc[0] > acc[2], `--accent ${DARK["--accent"]} soll warmes Creme sein`);
});

test("Farbe von Statusleiste und Startbildern passt zum Hintergrund (hell und dunkel)", () => {
  const meta = (s) => new RegExp(`<meta name="theme-color" content="([^"]+)" media="\\(prefers-color-scheme: ${s}\\)">`).exec(read("index.html"))[1];
  assert.strictEqual(meta("light"), LIGHT["--bg"]);
  assert.strictEqual(meta("dark"), DARK["--bg"]);
  for (const [scheme, T] of [["light", LIGHT], ["dark", DARK]]) {
    const dir = path.join(ROOT, "icons", "startup");
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(`-${scheme}.png`))) {
      const b = fs.readFileSync(path.join(dir, f)), at = b.indexOf("PLTE") + 4;   // einfarbiges Palettenbild
      assert.strictEqual("#" + b.subarray(at, at + 3).toString("hex"), T["--bg"], f);
    }
  }
});

test("Detailseiten und Blätter sind deckend, der helle Modus hat kein Hintergrundbild", () => {
  for (const T of [LIGHT, DARK]) for (const k of ["--bg", "--surface", "--sheet-bg", "--sheet-card", "--tip-bg"]) assert.strictEqual(color(T[k], T)[3], 1, k);
  const push = /\.push-view \{[^}]*background:([^;]+);/.exec(CSS)[1];
  assert.ok(/var\(--bg\)\s*$/.test(push), `.push-view braucht --bg als unterste Fläche: ${push}`);
  assert.deepStrictEqual([LIGHT["--backdrop"], LIGHT["--photo"], LIGHT["--bg-fade"], LIGHT["--dim"]], ["none", "none", "none", "transparent"]);
});

// Alle Farben, die hinter Text stehen können: Seite (an jeder Stelle des Verlaufs, normal und abgedunkelt), Karte darauf, Innenfläche, Blatt
function surfaces(T) {
  const stops = T["--bg-fade"] === "none" ? [T["--bg"]] : T["--bg-fade"].match(/#[0-9a-f]{6}/gi);
  const list = [];
  stops.map((s) => color(s, T)).forEach((s) => [s, over(color(T["--dim"], T), s)].forEach((page, i) => {
    const n = `${hex(s)}${i ? " abgedunkelt" : ""}`, card = over(color(T["--card"], T), page);
    list.push([`Seite ${n}`, page, false], [`Karte auf ${n}`, card, true], [`Innenfläche auf ${n}`, over(color(T["--surface-2"], T), card), true]);
  }));
  for (const k of ["--sheet-bg", "--sheet-card"]) list.push([k, color(T[k], T), k === "--sheet-card"]);
  return list;
}
for (const [mode, T] of [["hell", LIGHT], ["dunkel", DARK]]) {
  test(`Schrift ${mode}: mindestens 4,5:1 auf Seite, Karten, Innenflächen und Blättern`, () => {
    const base = ["--text", "--text-2", "--accent-ink"];
    const inks = ["--good-ink", "--warn-ink", "--bad-ink", "--heart-ink", "--sleep-ink", "--body-ink", "--swim-ink", "--bike-ink", "--run-ink", "--strength-ink", "--winter-ink"];
    const low = [];
    for (const [name, bg, card] of surfaces(T)) for (const k of card ? base.concat(inks) : base) {
      const c = contrast(over(color(T[k], T), bg), bg);
      if (c < 4.5) low.push(`${k} auf ${name}: ${c.toFixed(2)}`);
    }
    assert.deepStrictEqual(low, []);
  });
  test(`Gewählter Tab und Kapseln ${mode}: Akzent auf seiner Tönung mindestens 4,5:1`, () => {
    const soft = color(T["--accent-soft"], T);
    assert.ok(contrast(color(T["--accent-ink"], T), soft) >= 4.5, contrast(color(T["--accent-ink"], T), soft).toFixed(2));
  });
}

test("Jede benutzte CSS-Variable ist auch festgelegt", () => {
  const js = fs.readdirSync(path.join(ROOT, "js")).filter((f) => !/-data\.js$/.test(f)).map((f) => read(`js/${f}`)).join("\n");
  const used = new Set([...(CSS + js).matchAll(/var\((--[a-z][\w-]*)\)/g)].map((m) => m[1]));
  const set = new Set([...(CSS + js + read("index.html")).matchAll(/(--[a-z][\w-]*)\s*:/g)].map((m) => m[1]));
  assert.deepStrictEqual([...used].filter((v) => !set.has(v)), []);
});

/* ---------- Bilder: das Repo ist öffentlich ---------- */
// Metadaten in Bilddateien: EXIF (auch GPS), XMP, IPTC, Kommentare und Textfelder
const META = ["Exif\0\0", "EXIF", "eXIf", "http://ns.adobe.com/xap", "<x:xmpmeta", "Photoshop 3.0", "GPSLatitude", "tEXt", "iTXt", "zTXt", "XMP "];
const metaIn = (buf) => META.filter((k) => buf.includes(Buffer.from(k, "latin1")));
const images = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.name.startsWith(".") || e.name === "node_modules" ? [] : e.isDirectory() ? images(path.join(dir, e.name)) : /\.(jpe?g|png|webp|avif|heic)$/i.test(e.name) ? [path.join(dir, e.name)] : []));

test("Kein Bild im Repo enthält Metadaten (Standort, Kamera, Datum)", () => {
  assert.deepStrictEqual(metaIn(Buffer.from("\xff\xd8\xff\xe1\0\x10Exif\0\0GPSLatitude", "latin1")), ["Exif\0\0", "GPSLatitude"]);   // die Prüfung kann scheitern
  const list = images(".");
  assert.ok(list.length > 10, "Bilder gefunden");
  for (const f of list) { const b = fs.readFileSync(path.join(ROOT, f)); assert.deepStrictEqual(metaIn(b), [], f); assert.ok(b.length < 400 * 1024, `${f}: ${b.length} Byte`); }
});

test("Das Hintergrundfoto (falls es eins gibt) liegt im Repo und in der Offline-Kopie", () => {
  const m = /url\(["']?\.\.\/([^"')]+)/.exec(DARK["--photo"]);
  if (!m) { assert.strictEqual(DARK["--photo"], "none"); assert.ok(/^linear-gradient\(/.test(DARK["--bg-fade"]), "ohne Foto ein Verlauf"); return; }
  assert.ok(fs.existsSync(path.join(ROOT, m[1])), m[1]);
  assert.ok(read("sw.js").includes(`"${m[1]}"`), `${m[1]} fehlt in CORE (sw.js)`);
});

console.log(`\n${passed} Tests bestanden`);
