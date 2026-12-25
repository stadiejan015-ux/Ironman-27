/* Tests für sw.js (Offline-Kopie) und die Dateilisten – Aufruf: node tests/sw.test.js */
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const SW = read("sw.js"), HTML = read("index.html");

let passed = 0;
const pending = [];
const test = (name, fn) => pending.push([name, fn]);

const core = vm.runInNewContext(`${/const CORE = \[[\s\S]*?\];/.exec(SW)[0].replace("const CORE =", "")}`);
const scripts = vm.runInNewContext(`(${/var files = (\[[\s\S]*?\]);/.exec(HTML)[1]})`);

test("Jede JS-Datei steht genau einmal in index.html und in sw.js, in derselben Reihenfolge", () => {
  const onDisk = fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js")).map((f) => `js/${f}`).sort();
  assert.deepStrictEqual([...scripts].sort(), onDisk);
  assert.deepStrictEqual([...core.filter((f) => f.startsWith("js/"))], [...scripts]);
});

test("Jede Datei der Offline-Kopie gibt es wirklich", () => {
  for (const f of core) if (f !== "./") assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

// Service Worker mit nachgebauter Umgebung: Netz und Speicher von Hand
function worker({ net, stored = {} }) {
  const on = {}, cache = new Map(Object.entries(stored).map(([k, body]) => [`https://x.test/app/${k}`, new Response(body)]));
  const box = {
    self: { registration: { scope: "https://x.test/app/" }, location: { origin: "https://x.test" }, addEventListener: (k, f) => { on[k] = f; }, skipWaiting() {}, clients: { claim() {} } },
    caches: { open: async () => ({ match: async (k) => (cache.has(k) ? cache.get(k).clone() : undefined), put: async (k, r) => { cache.set(k, r); } }), keys: async () => [] },
    fetch: async () => { const r = net(); if (r instanceof Error) throw r; Object.defineProperty(r, "type", { value: "basic" }); return r; },
    URL, Request: function (u) { this.url = u.url || u; }, Response, Promise, Error,
  };
  vm.runInNewContext(SW, box);
  const get = async (p, mode = "no-cors") => { let out; on.fetch({ request: { method: "GET", url: `https://x.test/app/${p}`, mode, cache: "default" }, respondWith: (r) => { out = r; } }); const r = await out; return { status: r.status, body: r.status ? await r.text() : null }; };
  return { get, cache };
}

test("Online: Antwort vom Server, die Kopie wird erneuert", async () => {
  const w = worker({ net: () => new Response("neu"), stored: { "js/plan.js": "alt" } });
  assert.deepStrictEqual(await w.get("js/plan.js?v=1"), { status: 200, body: "neu" });
  await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual(await w.cache.get("https://x.test/app/js/plan.js").clone().text(), "neu");
});

test("Offline: die gespeicherte Kopie, bei Seitenaufrufen notfalls die Startseite", async () => {
  const w = worker({ net: () => new Error("offline"), stored: { "js/plan.js": "alt", "index.html": "Seite" } });
  assert.strictEqual((await w.get("js/plan.js?v=1")).body, "alt");
  assert.strictEqual((await w.get("andere.html", "navigate")).body, "Seite");
});

test("Server-Fehler (GitHub antwortet mit 503 oder kurz mit 404): gespeicherte Kopie statt Fehlerseite", async () => {
  for (const status of [500, 503, 404]) {
    const w = worker({ net: () => new Response("Fehler", { status }), stored: { "js/strava-data.js": "Daten", "index.html": "Seite" } });
    assert.deepStrictEqual(await w.get("js/strava-data.js?v=2"), { status: 200, body: "Daten" }, String(status));
    assert.strictEqual((await w.get("", "navigate")).body, "Seite");
    // ohne Kopie bleibt die echte Antwort sichtbar
    assert.strictEqual((await w.get("gibt-es-nicht.json")).status, status);
    await new Promise((r) => setTimeout(r, 5));
    assert.strictEqual(await w.cache.get("https://x.test/app/js/strava-data.js").clone().text(), "Daten");   // Fehler wird nie gespeichert
  }
});

(async () => {
  for (const [name, fn] of pending) { try { await fn(); passed++; console.log("✓", name); } catch (e) { console.error("✗", name, "\n  ", e.message); process.exitCode = 1; } }
  console.log(`\n${passed} Tests bestanden`);
})();
