// v2.12 – die App-Hülle im Browser (Chromium + WebKit): Service Worker, Start ohne Netz, neue Fassungen, Rückweg. Nur lokal.
//  a  Nach dem Anmelden bedient der Service Worker die Seite, im Speicher liegt genau die Liste – nach Benutzung nichts von der API
//  b  Netz aus + neu laden: in unter 3 s da, angemeldet, vollständig      c  Server weg + neu laden: ebenso
//  d  Neue Version bei offener Seite: nie mitten im Tippen/Dialog und nicht, solange ein Patient fürs Diktat gewählt ist; genau
//     einmal von selbst nach einer Minute im Hintergrund
//  e  Neue Version + F5: spätestens beim zweiten Laden da                 f  Rückweg auf eine Fassung ohne sw.js räumt alles weg
//  g  Falsche Datei: alte Fassung läuft weiter, kein halber Speicher; richtig geliefert kommt die neue
//     Bleibt eine Prüfsumme dauerhaft falsch, gibt die Seite den Service Worker nach der Geduld (huelle.js) auf
//  h  Manifest, Zeichen und sw.js: 200 und richtiger Inhaltstyp (vom lokalen Server)
//  i  Allererster Besuch bei langsamem Netz: alle Skripte werden gleichzeitig geholt; der Ladekreis blitzt nicht auf, dauert es
//     länger, steht ein Satz darunter – und dabei springt nichts
// Der Test stellt selbst einen umschaltbaren Server davor (Dateien aus dem Arbeitsspeicher, /api/* geht an die Basis); die Uhr
// und „Seite im Hintergrund“ sind verstellbar, damit keine Minuten echt vergehen.
// Aufruf: PLAYWRIGHT_MODUL=… node tests/app-huelle.mjs [basis-url]   (Server: cd worker && npm run lokal)
//   PULS_MOTOREN=chromium,webkit   PULS_NUR=abc,d,e,f,g,h,i (nur einzelne Abschnitte)
import { createServer, request as httpAnfrage } from "node:http";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { zielPruefen } from "./ziel.mjs";
import { swText } from "../worker/dev/huelle_erzeugen.mjs";
import { schonGesehen } from "./hilfen.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const [, , basis = "http://localhost:8788"] = process.argv;
if (/puls\.automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
const MOTOREN = (process.env.PULS_MOTOREN || "chromium,webkit").split(",").map((s) => s.trim()).filter(Boolean);
const NUR = (process.env.PULS_NUR || "abc,d,e,f,g,h,i").split(",");
const fehler = []; let n = 0;
const pruefe = (ok, t) => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const MIN = 60_000;

// ---------- Fassungen ----------
const WURZEL = fileURLToPath(new URL("../", import.meta.url));
const AUSGELASSEN = /^(worker|supabase|tests|screenshots|knowledge|testdaten|testrezepte|weiterleitung|node_modules)\/|(^|\/)\.|\.md$/;
const DATEIEN = new Map(readdirSync(WURZEL, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => `${e.parentPath || e.path}/${e.name}`.slice(WURZEL.length).replace(/^\/+/, ""))
  .filter((d) => !AUSGELASSEN.test(d))
  .map((d) => [d, readFileSync(WURZEL + d)]));
const text = (d) => DATEIEN.get(d).toString("utf8");
DATEIEN.set("config.js", Buffer.from('window.PULS_CONFIG = { apiUrl: "", brain: true }; // Test\n'));
const ALT = text("app.js").match(/const VERSION = "([^"]+)"/)[1];
const NEU = ALT.replace(/\d+$/, (z) => String(Number(z) + 1));
const PDF_DATEI = "vendor/jspdf.umd.min.js";

function fassung(version) {
  const dateien = new Map(DATEIEN);
  if (version !== ALT) {
    dateien.set("app.js", Buffer.from(text("app.js").replace(`const VERSION = "${ALT}"`, `const VERSION = "${version}"`)));
    dateien.set("index.html", Buffer.from(text("index.html").replaceAll(`?v=${ALT}`, `?v=${version}`)));
  }
  const ersatz = Object.fromEntries([...dateien].filter(([d]) => /\.(html|js|css|svg)$/.test(d)).map(([d, b]) => [d, b.toString("utf8")]));
  dateien.set("sw.js", Buffer.from(swText({ ersatz })));
  return dateien;
}
const alt = fassung(ALT), neu = fassung(NEU);
const ohne = new Map(neu); ohne.delete("sw.js");
const falsch = new Map(neu).set("app.js", alt.get("app.js")); // sw.js neu, app.js noch der alte Stand
// sw.js wurde nach der letzten Änderung nicht neu erzeugt: eine Prüfsumme passt nie
const kaputt = new Map(neu).set("sw.js", Buffer.from(neu.get("sw.js").toString("utf8").replace(/("vendor\/jspdf[^"]*": )"[^"]+"/, '$1"falsch="')));
const FASSUNGEN = { alt, neu, ohne, falsch, kaputt };
const LISTE = [...alt.get("sw.js").toString("utf8").matchAll(/^  "([^"]+)": "([^"]+)",$/gm)].map((m) => ({ name: m[1], summe: m[2] }));

// ---------- Umschaltbarer Server ----------
const TYPEN = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
let modus = "alt";
let bremse = 0; // ms vor jeder Datei (langsames Netz)
let halt = null; // Versprechen: app.js bleibt so lange aus
const ziel = new URL(basis);
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith("/api/")) {
    const kopf = { ...req.headers, host: ziel.host };
    if (kopf.origin) kopf.origin = ziel.origin;
    const weiter = httpAnfrage(new URL(req.url, ziel), { method: req.method, headers: kopf }, (a) => { res.writeHead(a.statusCode, a.headers); a.pipe(res); });
    weiter.on("error", () => res.destroy());
    req.pipe(weiter);
    return;
  }
  const name = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
  const inhalt = FASSUNGEN[modus].get(name);
  const senden = () => {
    if (!inhalt) { res.writeHead(404, { "Content-Type": "text/plain" }); res.end("Nicht gefunden"); return; }
    // wie GitHub Pages: zehn Minuten im Zwischenspeicher des Browsers
    res.writeHead(200, { "Content-Type": TYPEN[extname(name)] || "application/octet-stream", "Cache-Control": "max-age=600" });
    res.end(inhalt);
  };
  // „kaputt“: die große Datei braucht ihre Zeit (wie am Handy) – das Einrichten läuft noch, wenn die Seite nachsieht
  if (modus === "kaputt" && name === PDF_DATEI) setTimeout(senden, 1500);
  else if (halt && name === "app.js") halt.then(senden);
  else if (bremse) setTimeout(senden, bremse);
  else senden();
});
const lauschen = (port) => new Promise((ok) => server.listen(port, "127.0.0.1", ok));
await lauschen(0);
const PORT = server.address().port;
const HIER = `http://127.0.0.1:${PORT}`;
const serverAus = () => new Promise((ok) => { server.close(() => ok()); server.closeAllConnections(); });

// ---------- Seite ----------
/** Verstellbare Uhr, verstellbares „im Hintergrund“, Zähler für geladene Seiten. */
function werkzeug() {
  if (window.top !== window) return;
  let versatz = Number(localStorage.getItem("test.uhr") || 0);
  const echt = Date.now.bind(Date);
  Date.now = () => echt() + versatz;
  let versteckt = false;
  Object.defineProperty(document, "hidden", { get: () => versteckt, configurable: true });
  Object.defineProperty(document, "visibilityState", { get: () => (versteckt ? "hidden" : "visible"), configurable: true });
  window.__uhr = (ms) => { versatz += ms; localStorage.setItem("test.uhr", String(versatz)); };
  window.__sicht = (h) => { versteckt = h; document.dispatchEvent(new Event("visibilitychange")); };
  // huelle.js sieht alle 15 s nach, ob jetzt neu geladen werden darf – hier öfter
  const takt = window.setInterval.bind(window);
  window.setInterval = (f, ms, ...a) => takt(f, ms === 15_000 ? 300 : ms, ...a);
  sessionStorage.setItem("test.ladungen", String(Number(sessionStorage.getItem("test.ladungen") || 0) + 1));
  window.__post = [];
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", (e) => window.__post.push(e.data));
}

/** Wartet, bis fn im Browser wahr ist; false statt Abbruch (auch über ein Neuladen hinweg). */
async function bis(page, fn, arg, ms = 8000) {
  const ende = Date.now() + ms;
  for (;;) {
    try { if (await page.evaluate(fn, arg)) return true; } catch { /* lädt gerade */ }
    if (Date.now() > ende) return false;
    await warte(100);
  }
}
const CHAT = "#ansicht-chat:not([hidden]) #eingabe-text";
/** Fertig eingerichtete Fassungen: Name des Speichers → Zahl der Einträge. */
const speicherStand = (page) => page.evaluate(async () => {
  const aus = {};
  for (const k of await caches.keys()) aus[k] = (await (await caches.open(k)).keys()).length;
  return aus;
});
const vollstaendig = ([zahl, soll]) => caches.keys().then(async (k) => {
  if (k.length !== zahl) return false;
  for (const name of k) if ((await (await caches.open(name)).keys()).length !== soll) return false;
  return Boolean(navigator.serviceWorker.controller);
});
const ladungen = (page) => page.evaluate(() => Number(sessionStorage.getItem("test.ladungen")));
const version = (page) => page.evaluate(() => { const s = document.querySelector('script[src^="app.js"]'); return s ? s.src.split("?v=")[1] : ""; });
const versionLaut = async (page) => {
  await page.click("#seite-einstellungen");
  await page.waitForSelector("#dialog-einstellungen[open]");
  const t = await page.textContent("#einstellungen-version");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("#dialog-einstellungen").open);
  return t;
};
const registrierungen = () => navigator.serviceWorker.getRegistrations().then((r) => r.length);
/** Nach zehn Minuten wieder hinschauen: dann sieht huelle.js nach, ob es etwas Neues gibt. */
const nachsehen = (page, spaeter = 11 * MIN) => page.evaluate((ms) => { window.__sicht(true); window.__uhr(ms); window.__sicht(false); }, spaeter);
/** Eine gute Minute im Hintergrund. */
const weglegen = (page, ms = 61_000) => page.evaluate((x) => { window.__sicht(true); window.__uhr(x); }, ms);
async function senden(page, satz) {
  const vorher = await page.locator("#nachrichten > *").count();
  await page.fill("#eingabe-text", satz);
  await page.click("#senden");
  await page.waitForFunction((v) => document.querySelectorAll("#nachrichten > *").length >= v + 2 && !document.querySelector("#senden.stoppt"), vorher, { timeout: 20000 });
}

/** Frisches Gerät mit Fassung „alt“: anmelden und warten, bis die Hülle liegt und bedient. */
async function neuesGeraet(browser) {
  modus = "alt";
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  await ctx.addInitScript(() => { try { Object.defineProperty(window, "speechSynthesis", { value: undefined, configurable: true }); } catch { /* egal */ } });
  await ctx.addInitScript(werkzeug);
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const fehlerSeite = [];
  // WebKit meldet jeden Abruf, der am fehlenden Netz scheitert, als „pageerror“ (… due to access control checks) – kein Skriptfehler
  page.on("pageerror", (e) => { if (!/due to access control checks/.test(e.message)) fehlerSeite.push(e.message); });
  await page.goto(`${HIER}/#/`);
  await page.fill("#zugang-code", "test");
  await page.click("#zugang-weiter");
  await page.waitForSelector(CHAT);
  const bereit = await bis(page, vollstaendig, [1, LISTE.length], 12000);
  return { ctx, page, fehlerSeite, bereit };
}

/** b und c: Seite neu laden und messen, ob Puls vollständig da ist. */
async function startPruefen(page, fehlerSeite, wo) {
  fehlerSeite.length = 0;
  const t0 = Date.now();
  let ms = null, da = null;
  try {
    await page.reload({ timeout: 8000 });
    await page.waitForSelector(CHAT, { timeout: 8000 });
    ms = Date.now() - t0;
    await bis(page, () => [...document.fonts].filter((f) => f.status === "loaded").length >= 2 && !document.querySelector('.navi a[data-navi="brain"]').hidden, null, 4000);
    da = await page.evaluate(async () => {
      await document.fonts.ready;
      return {
        angemeldet: Boolean(localStorage.getItem("puls.zugang")) && document.querySelector("#ansicht-zugang").hidden,
        schrift: document.fonts.check('700 20px "Red Hat Display"') && [...document.fonts].some((f) => /Red Hat/.test(f.family) && f.status === "loaded"),
        stil: getComputedStyle(document.body).backgroundColor,
        brain: !document.querySelector('.navi a[data-navi="brain"]').hidden,
        veraltet: Boolean(document.querySelector(".veraltet")),
      };
    });
  } catch (e) { da = { abbruch: e.message.split("\n")[0] }; }
  pruefe(ms !== null && ms < 3000 && da.angemeldet && !da.veraltet, `${wo}: neu laden – nach ${ms} ms da und angemeldet ${da.abbruch ? `(${da.abbruch})` : ""}`);
  pruefe(da.schrift === true && da.brain === true && da.stil === "rgb(237, 244, 250)" && !fehlerSeite.length,
    `${wo}: vollständig – Schrift, Stile, Brain, keine Skriptfehler ${JSON.stringify({ ...da, fehler: fehlerSeite })}`);
}

const ABSCHNITTE = {
  async abc(browser, motor) {
    const { ctx, page, fehlerSeite, bereit } = await neuesGeraet(browser);
    pruefe(bereit, `${motor} a: Service Worker bedient die Seite, ${LISTE.length} Dateien im Speicher ${JSON.stringify(await speicherStand(page))}`);
    const ausSw = [];
    ctx.on("response", (r) => { if (new URL(r.url()).pathname.startsWith("/api/") && r.fromServiceWorker()) ausSw.push(r.url()); });
    // echte Benutzung
    const MARKE = "Prüfmarke-4711";
    await senden(page, `Wo sind die Standorte? ${MARKE}`);
    await page.evaluate(() => { location.hash = "#/notizen"; });
    await page.waitForSelector("#ansicht-notizen:not([hidden])");
    await warte(800);
    const inhalt = await page.evaluate(async (marke) => {
      const aus = [];
      for (const k of await caches.keys()) {
        const c = await caches.open(k);
        for (const a of await c.keys()) {
          const u = new URL(a.url);
          const bytes = await (await c.match(a)).arrayBuffer();
          const roh = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
          aus.push({ speicher: k, name: u.pathname.slice(1) + u.search, summe: btoa(String.fromCharCode(...roh)), marke: new TextDecoder().decode(bytes).includes(marke) });
        }
      }
      return aus;
    }, MARKE);
    const namen = inhalt.map((e) => e.name).sort();
    pruefe(namen.join() === LISTE.map((e) => e.name).sort().join(), `${motor} a: im Speicher liegt genau die Liste (${namen.length} von ${LISTE.length})`);
    // Jeder Eintrag ist Byte für Byte eine Programmdatei (demo.js enthält selbst erfundene „TP-0…“ – darum Summen statt Textsuche)
    const fremd = inhalt.filter((e) => !e.speicher.startsWith("puls-huelle-") || e.name.startsWith("api/") || e.marke || LISTE.find((l) => l.name === e.name)?.summe !== e.summe);
    pruefe(inhalt.length > 0 && !fremd.length, `${motor} a: nach Anmelden, Nachricht und Notizen in keinem Speicher etwas von der API oder aus der Benutzung (${fremd.map((e) => e.name).join(", ") || "nichts"})`);
    pruefe(!ausSw.length, `${motor} a: keine API-Antwort kam vom Service Worker (${ausSw.length})`);

    await page.evaluate(() => { location.hash = "#/"; });
    await page.waitForSelector(CHAT);
    await ctx.setOffline(true);
    await startPruefen(page, fehlerSeite, `${motor} b (Netz aus)`);
    await ctx.setOffline(false);
    await serverAus();
    try { await startPruefen(page, fehlerSeite, `${motor} c (Server weg)`); } finally { await lauschen(PORT); }
    await ctx.close();
  },

  async d(browser, motor) {
    const { ctx, page } = await neuesGeraet(browser);
    const MARKE = "Gespräch vor der neuen Fassung";
    await senden(page, MARKE);
    await page.fill("#eingabe-text", "halb getippter Satz");
    modus = "neu";
    await nachsehen(page);
    const gemeldet = await bis(page, (v) => window.__post.some((d) => d.version === v), NEU);
    pruefe(gemeldet, `${motor} d: offene Seite erfährt von ${NEU}`);

    const bleibt = async (womit) => {
      await weglegen(page);
      await warte(1200);
      await page.evaluate(() => window.__sicht(false)); // zurück nach über einer Minute
      await warte(400);
      await page.evaluate(() => window.__uhr(6 * 60_000)); // und lange ohne Bedienung
      await warte(1200);
      const l = await ladungen(page);
      pruefe(l === 1 && (await version(page)) === ALT, `${motor} d: lädt nicht neu, solange ${womit} (${l} Ladung)`);
    };
    await bleibt("Text im Eingabefeld steht");
    pruefe((await page.inputValue("#eingabe-text")) === "halb getippter Satz", `${motor} d: der getippte Satz ist noch da`);
    await page.click("#seite-einstellungen"); // erst öffnen, dann das Feld leeren – sonst wäre kurz alles ruhig
    await page.waitForSelector("#dialog-einstellungen[open]");
    await page.evaluate(() => { document.querySelector("#eingabe-text").value = ""; });
    await bleibt("ein Dialog offen ist");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#dialog-einstellungen").open);
    // „Diktat für TP-01“ ist gewählt, dann klingelt das Telefon: Nach einem Neuladen spräche sie ohne Patient weiter
    await page.locator('[data-schnell="diktat"]:visible').first().click();
    await page.locator('[data-aktion="waehle"]:visible').last().click();
    await page.waitForSelector("#modus-pill:not([hidden])");
    await bleibt("ein Patient fürs Diktat gewählt ist");
    pruefe(/TP-01/.test(await page.textContent("#modus-text")), `${motor} d: … und danach ist er noch gewählt`);
    await page.click("#modus-weg");
    await page.waitForSelector("#modus-pill", { state: "hidden" });
    // eben bedient, dann kurz weg: unter einer Minute passiert nichts
    await page.evaluate(() => { window.__sicht(false); dispatchEvent(new KeyboardEvent("keydown")); });
    await weglegen(page, 30_000);
    await warte(1000);
    await page.evaluate(() => window.__sicht(false));
    await warte(500);
    pruefe((await ladungen(page)) === 1, `${motor} d: 30 s im Hintergrund reichen nicht`);

    await weglegen(page);
    const geladen = await bis(page, () => sessionStorage.getItem("test.ladungen") === "2", null, 6000);
    await page.waitForSelector(CHAT);
    pruefe(geladen && (await version(page)) === NEU, `${motor} d: eine Minute im Hintergrund, nichts läuft → lädt von selbst, jetzt ${await version(page)}`);
    const laut = await versionLaut(page);
    pruefe(laut.includes(NEU), `${motor} d: Einstellungen → Version „${laut}“`);
    const gespraech = await bis(page, (m) => document.querySelector("#seiten-gespraeche .gespraech-eintrag") && document.body.textContent.includes(m), MARKE);
    pruefe(gespraech, `${motor} d: das Gespräch von vorher ist noch da`);
    await weglegen(page);
    await warte(5000);
    pruefe((await ladungen(page)) === 2, `${motor} d: kein zweites Neuladen (5 s beobachtet, ${await ladungen(page)} Ladungen)`);
    await ctx.close();
  },

  async e(browser, motor) {
    const { ctx, page } = await neuesGeraet(browser);
    modus = "neu";
    await page.reload();
    await page.waitForSelector(CHAT);
    const erste = await version(page);
    const geholt = await bis(page, vollstaendig, [2, LISTE.length]);
    pruefe(geholt, `${motor} e: nach dem ersten Laden (${erste}) liegt die neue Fassung neben der alten`);
    await page.reload();
    await page.waitForSelector(CHAT);
    await warte(2000);
    const zweite = await version(page);
    pruefe(zweite === NEU && !(await page.$(".veraltet")), `${motor} e: zweites Laden zeigt ${zweite}, kein „wurde aktualisiert“`);
    await ctx.close();
  },

  async f(browser, motor) {
    const { ctx, page } = await neuesGeraet(browser);
    modus = "ohne";
    await page.reload(); // noch aus der Hülle, huelle.js sieht dann nach
    await page.waitForSelector(CHAT);
    const weg = await bis(page, async () => (await navigator.serviceWorker.getRegistrations()).length === 0 && (await caches.keys()).length === 0, null, 9000);
    pruefe(weg, `${motor} f: sw.js fehlt im Netz → Service Worker und Speicher weggeräumt`);
    await weglegen(page);
    await bis(page, (v) => (document.querySelector('script[src^="app.js"]')?.src || "").endsWith(v), NEU, 6000);
    await page.waitForSelector(CHAT);
    await warte(2500); // Anmelden der (fehlenden) sw.js läuft an
    const stand = { version: await version(page), sw: await page.evaluate(registrierungen), speicher: Object.keys(await speicherStand(page)).length, veraltet: Boolean(await page.$(".veraltet")), laden: await ladungen(page) };
    pruefe(stand.version === NEU && stand.sw === 0 && stand.speicher === 0 && !stand.veraltet && stand.laden <= 3, `${motor} f: danach die Version aus dem Netz, nichts hängt ${JSON.stringify(stand)}`);
    await ctx.close();
  },

  async g(browser, motor) {
    {
      const { ctx, page } = await neuesGeraet(browser);
      const vorher = Object.keys(await speicherStand(page));
      modus = "falsch";
      await nachsehen(page);
      await warte(2500);
      const s = await speicherStand(page);
      pruefe(Object.keys(s).join() === vorher.join() && Object.values(s)[0] === LISTE.length, `${motor} g: falscher Inhalt → kein halber neuer Speicher ${JSON.stringify(s)}`);
      await page.reload();
      await page.waitForSelector(CHAT);
      await warte(2500);
      pruefe((await version(page)) === ALT && !(await page.$(".veraltet")) && Object.keys(await speicherStand(page)).length === 1, `${motor} g: die alte Fassung läuft weiter (${await version(page)})`);
      modus = "neu";
      await nachsehen(page);
      const kommt = await bis(page, vollstaendig, [2, LISTE.length]);
      await weglegen(page);
      await bis(page, (v) => (document.querySelector('script[src^="app.js"]')?.src || "").endsWith(v), NEU, 6000);
      await page.waitForSelector(CHAT);
      pruefe(kommt && (await version(page)) === NEU, `${motor} g: sobald der Server richtig liefert, kommt ${await version(page)}`);
      await ctx.close();
    }
    {
      // Dauerhaft falsche Prüfsumme: nach 20 Minuten Geduld soll die Seite ohne Service Worker aus dem Netz kommen
      const { ctx, page } = await neuesGeraet(browser);
      modus = "kaputt";
      let weg = false;
      for (let i = 0; i < 4 && !weg; i++) {
        await nachsehen(page, 21 * MIN);
        await warte(3000);
        weg = (await page.evaluate(registrierungen)) === 0;
      }
      const merker = await page.evaluate(() => localStorage.getItem("puls.huelle.andere"));
      pruefe(weg, `${motor} g: Prüfsumme dauerhaft falsch, 4× im Abstand von 21 min nachgesehen → Service Worker aufgegeben (Merker: ${merker})`);
      await ctx.close();
    }
  },

  async h(_browser, motor) {
    const manifest = await (await fetch(new URL("manifest.webmanifest", `${basis}/`))).json();
    const faelle = [["manifest.webmanifest", /^application\/manifest\+json/], ["sw.js", /javascript/], ["huelle.js", /javascript/], ["assets/apple-touch-icon.png", /^image\/png/],
      ...manifest.icons.map((i) => [i.src, new RegExp(`^${i.type.replace("+", "\\+")}`)])];
    const schlecht = [];
    for (const [pfad, typ] of faelle) {
      const a = await fetch(new URL(pfad, `${basis}/`));
      await a.arrayBuffer();
      if (a.status !== 200 || !typ.test(a.headers.get("content-type") || "")) schlecht.push(`${pfad}: ${a.status} ${a.headers.get("content-type")}`);
    }
    pruefe(!schlecht.length, `${motor} h: Manifest, sw.js und ${manifest.icons.length + 1} Zeichen mit 200 und richtigem Typ ${schlecht.join("; ")}`);
  },

  async i(browser, motor) {
    modus = "alt";
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-DE", serviceWorkers: "block" });
    const page = await ctx.newPage();
    let los; halt = new Promise((r) => { los = r; }); bremse = 250;
    try {
      // Jedes Bild: Deckkraft von Ladekreis und Satz, Lage des Kreises
      await page.addInitScript(() => {
        window.__bilder = [];
        const sicht = (e) => { const s = getComputedStyle(e); return s.visibility === "hidden" ? 0 : Number(s.opacity); };
        const bild = () => {
          const kreis = document.querySelector(".laden-inhalt"), satz = document.querySelector(".laden-langsam"), ring = document.querySelector("#laden-drehen");
          const da = [...document.styleSheets].some((s) => /style\.css/.test(s.href || ""));
          if (kreis && satz && ring && da && !document.querySelector("#ansicht-laden").hidden) {
            const r = ring.parentElement.getBoundingClientRect();
            window.__bilder.push([performance.now(), sicht(kreis), Math.min(sicht(kreis), sicht(satz)), Math.round(r.top + r.height / 2)]);
          }
          requestAnimationFrame(bild);
        };
        requestAnimationFrame(bild);
      });
      await page.goto(`${HIER}/?demo=1#/`, { waitUntil: "commit" });
      await page.waitForFunction(() => window.__bilder.length && window.__bilder.at(-1)[0] - window.__bilder[0][0] > 5700, null, { timeout: 30000 });
      const b = await page.evaluate(() => { const l = window.__bilder, t0 = l[0][0]; return l.map(([t, ...rest]) => [t - t0, ...rest]); });
      const erstes = (spalte) => { const x = b.find((z) => z[spalte] > 0.02); return x ? Math.round(x[0]) : null; };
      pruefe(erstes(1) >= 330 && erstes(1) < 1200, `${motor} i: Der Ladekreis erscheint erst nach etwa 0,4 s (${erstes(1)} ms)`);
      pruefe(erstes(2) >= 4900 && b.at(-1)[2] === 1, `${motor} i: Der Satz „Verbindung ist gerade langsam“ kommt nach 5 s (${erstes(2)} ms)`);
      pruefe(new Set(b.map((z) => z[3])).size === 1, `${motor} i: Dabei springt nichts (${[...new Set(b.map((z) => z[3]))].join("/")} px)`);
      los(); halt = null;
      await page.waitForSelector(CHAT, { timeout: 20000 });
      const start = await page.evaluate(() => performance.getEntriesByType("resource").filter((r) => /\/[a-z]+\.js\?v=/.test(r.name) && !/\/(brain|darstellung)/.test(r.name)).map((r) => [r.name.split("/").pop().split("?")[0], Math.round(r.startTime)]));
      const zeiten = start.map((x) => x[1]);
      pruefe(start.length >= 12 && Math.max(...zeiten) - Math.min(...zeiten) < bremse, `${motor} i: ${start.length} Skripte werden gleichzeitig geholt, nicht nacheinander (Abstand ${Math.max(...zeiten) - Math.min(...zeiten)} ms, je Datei ${bremse} ms Netz)`);
      pruefe(await page.evaluate(() => performance.getEntriesByType("resource").filter((r) => /\/style\.css/.test(r.name)).length === 1), `${motor} i: Die Gestaltung lädt genau einmal`);
    } finally { los(); halt = null; bremse = 0; }
    await ctx.close();
  },
};

try {
  for (const motor of MOTOREN) {
    const t0 = Date.now();
    const browser = schonGesehen(await pw[motor].launch());
    for (const [name, lauf] of Object.entries(ABSCHNITTE)) {
      if (!NUR.includes(name)) continue;
      try { await lauf(browser, motor); } catch (e) { pruefe(false, `${motor} ${name}: abgebrochen – ${e.message.split("\n")[0]}`); }
      if (!server.listening) await lauschen(PORT);
    }
    await browser.close();
    console.log(`— ${motor}: ${Math.round((Date.now() - t0) / 1000)} s`);
  }
} finally {
  await serverAus();
}
console.log(`\n${n - fehler.length} von ${n} Prüfungen grün${fehler.length ? ` – ${fehler.length} rot` : "."}`);
process.exit(fehler.length ? 1 : 0);
