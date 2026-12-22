// v2.7 – Umzug von der alten Adresse auf https://puls.automatilabs.de, Ende zu Ende (Chromium + WebKit, Handy + Laptop).
// Beide Adressen werden im Browser auf lokale Server umgeleitet (Playwright-Routen; keine einzige Anfrage geht ins Netz):
//   alte Adresse, Phase 1 → die echte alte Fassung v2.5 (Commit 9e6cf49) auf <alt-basis>  (legt Daten an wie bei Philipp)
//   alte Adresse, Phase 2 → der Ordner weiterleitung/ (die künftige Seite der alten Adresse)
//   neue Adresse          → dieser Stand auf <basis>
//   1  v2.5 anlegen: anmelden (Code), zwei Fragen, ein Demo-Gespräch – alles nur im Browser der alten Adresse
//   2  alte Adresse öffnen (mit Pfad/Anker) → landet auf der neuen mit gleichem Anker, angemeldet, Gespräch da, Antworten
//      sagen „Puls“, Rolle umgestellt, Hinweis „neue Adresse“ einmal, kein alter Name im DOM; alte Daten bleiben + Marke
//   3  zweiter Besuch → sofort weiter (kein zweiter Umzug), Demo-Gespräch ist auch da
//   4  leerer Browser → sofort weiter, Pfad + Suche + Anker bleiben, umzug.html wird gar nicht geladen
//   5  Ergänzen statt überschreiben: auf der neuen Adresse liegt schon ein anderer Code → er bleibt
//   6  Sicherheit: umzug.html nimmt nichts von einer fremden Seite und nichts mit fremden Schlüsseln/Datenbanken an
// Aufruf: PLAYWRIGHT_MODUL=… node tests/umzug.mjs [basis] [alt-basis] [screenshot-ordner]
//   Server: `cd worker && npm run lokal` (8788) und die alte Fassung v2.5: `git archive 9e6cf49 | tar -x -C <ordner>`,
//   worker/node_modules verlinken, dort `PORT=8798 node worker/dev/lokal.mjs`. Eingrenzen: PULS_MOTOREN, PULS_GERAETE
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { zielPruefen } from "./ziel.mjs";
import { schonGesehen } from "./hilfen.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = resolve(fileURLToPath(new URL("..", import.meta.url)));
const [, , basis = "http://127.0.0.1:8788", altBasis = "http://127.0.0.1:8798", aus = join(WURZEL, "screenshots", "v27")] = process.argv;
await zielPruefen(basis, { live: false });
await zielPruefen(altBasis, { live: false });
await mkdir(aus, { recursive: true });
const liste = (name, standard) => (process.env[name] || standard).split(",").map((s) => s.trim()).filter(Boolean);
const MOTOREN = liste("PULS_MOTOREN", "chromium,webkit");
const GERAETE = liste("PULS_GERAETE", "handy,laptop");
const ALT = "https://gabi.automatilabs.de";
const NEU = "https://puls.automatilabs.de";
const fehler = []; let n = 0;
const pruefe = (ok, t) => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function sicher(name, f) { try { await f(); } catch (e) { pruefe(false, `${name}: abgebrochen – ${String(e.message || e).split("\n")[0]}`); } }
// Ausgenommen: „Gabi Diem“ (echte Praxismanagerin) und die Adresse des bestehenden Workers in der CSP (technisch, nie sichtbar)
const alteStellen = (t) => (String(t).replace(/Gabi Diem/g, "").replace(/https:\/\/gabi-api\.julius-422\.workers\.dev/g, "").match(/gabi/gi) || []).length;

/** Anfrage an einen lokalen Server weiterreichen (Origin passend umschreiben – der lokale Server erlaubt nur sich selbst). */
async function weiterreichen(route, ziel) {
  const req = route.request();
  const u = new URL(req.url());
  const headers = { ...req.headers() };
  if (headers.origin) headers.origin = ziel;
  try {
    const r = await route.fetch({ url: ziel + u.pathname + u.search, headers, method: req.method(), postData: req.postDataBuffer() || undefined });
    await route.fulfill({ response: r });
  } catch { /* Seite schon weiter (Sprung) – die Anfrage braucht niemand mehr */ }
}
const WEITERLEITUNG = {
  "/weiterleitung.js": ["application/javascript", await readFile(join(WURZEL, "weiterleitung", "weiterleitung.js"))],
  "/": ["text/html; charset=utf-8", await readFile(join(WURZEL, "weiterleitung", "index.html"))],
  404: ["text/html; charset=utf-8", await readFile(join(WURZEL, "weiterleitung", "404.html"))],
};
/** Wie GitHub Pages die Weiterleitungs-Seite ausliefert: index.html, sonst 404.html (Status 404). */
async function weiterleitungAusliefern(route) {
  const p = new URL(route.request().url()).pathname;
  const [typ, body] = WEITERLEITUNG[p === "/index.html" ? "/" : p] || WEITERLEITUNG[404];
  await route.fulfill({ status: WEITERLEITUNG[p] || p === "/index.html" ? 200 : 404, contentType: typ, body });
}

const KEIN_VORLESEN = () => { try { Object.defineProperty(window, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {} }, configurable: true }); } catch { /* egal */ } };
async function kontext(browser, geraet, { alt = "v25" } = {}) {
  const handy = geraet === "handy";
  const ctx = await browser.newContext({ viewport: handy ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: handy ? 2 : 1, isMobile: handy && browser.browserType().name() === "chromium", hasTouch: handy });
  await ctx.addInitScript(KEIN_VORLESEN);
  const zustand = { alt, umzugGeladen: 0, fremd: [] };
  await ctx.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith(`${ALT}/`) || url === ALT) {
      if (url.startsWith(`${ALT}/anlegen`)) return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>anlegen</title>" }); // leere Seite der alten Adresse (Test 5)
      if (zustand.alt === "v25") return weiterreichen(route, altBasis);
      return weiterleitungAusliefern(route);
    }
    if (url.startsWith(`${NEU}/`) || url === NEU) {
      if (new URL(url).pathname === "/umzug.html") zustand.umzugGeladen++;
      return weiterreichen(route, basis);
    }
    if (url.startsWith("https://fremd.example/")) return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>fremd</title><body></body>" });
    if (/^(data|blob|about):/.test(url)) return route.continue();
    zustand.fremd.push(url);
    return route.abort(); // nichts geht ins echte Netz
  });
  return { ctx, zustand };
}
async function antwortAbwarten(page, sel, muster, timeout = 25000) {
  await page.waitForFunction(([s, m]) => {
    const t = [...document.querySelectorAll(`${s} .nachricht-text`)].pop();
    return !document.querySelector("#senden.stoppt") && !document.querySelector(`${s} .tippen`) && t && new RegExp(m).test(t.textContent);
  }, [sel, muster], { timeout });
}
const speicherVon = (page) => page.evaluate(async () => {
  const lokal = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); lokal[k] = localStorage.getItem(k); }
  const db = indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name).sort() : [];
  return { lokal, db };
});
/** Inhalt einer IndexedDB (nur lesen, nichts anlegen). */
const dbInhalt = (page, name) => page.evaluate((nm) => new Promise((ok) => {
  const r = indexedDB.open(nm);
  r.onupgradeneeded = () => r.transaction.abort();
  r.onerror = () => ok(null);
  r.onsuccess = () => {
    const d = r.result; const aus = {};
    const namen = [...d.objectStoreNames];
    if (!namen.length) { d.close(); ok({}); return; }
    const t = d.transaction(namen, "readonly");
    for (const s of namen) { const q = t.objectStore(s).getAll(); q.onsuccess = () => { aus[s] = q.result; }; }
    t.oncomplete = () => { d.close(); ok(aus); };
  };
}), name);

async function lauf(motor, browser, geraet) {
  const tag = `${motor}/${geraet}`;
  const { ctx, zustand } = await kontext(browser, geraet);
  const fehlerSeite = [];
  try {
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fehlerSeite.push(`${new URL(page.url()).host}: ${e.message}`));
    let gespraechId = null;

    // 1 Alte Fassung v2.5 legt Daten an
    await sicher(`${tag} 1 v2.5`, async () => {
      await page.goto(`${ALT}/#/`);
      await page.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 20000 });
      pruefe(/^Gabi/.test(await page.title()), `${tag} 1: alte Fassung läuft auf der alten Adresse („${(await page.title()).slice(0, 4)}…“)`);
      await page.fill("#zugang-code", "test");
      await page.click("#zugang-weiter");
      await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 20000 });
      await page.fill("#eingabe-text", "Wer bist du?");
      await page.click("#senden");
      await antwortAbwarten(page, ".von-gabi", "Ich bin Gabi");
      await page.fill("#eingabe-text", "Wo sind die Standorte?");
      await page.click("#senden");
      await antwortAbwarten(page, ".von-gabi", "Kieslingstra|Standort");
      await page.waitForFunction(() => /^#\/gespraech\//.test(location.hash), null, { timeout: 10000 });
      gespraechId = (await page.evaluate(() => location.hash)).split("/")[2];
      await warte(800); // Speichern abwarten
      // Demo-Gespräch (eigene Ablage)
      await page.goto(`${ALT}/?demo=1#/`);
      await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
      await page.fill("#eingabe-text", "Was wollte TP-01?");
      await page.click("#senden");
      await antwortAbwarten(page, ".von-gabi", "TP-01");
      await warte(800);
      const s = await speicherVon(page);
      const inhalt = await dbInhalt(page, "gabi");
      pruefe(s.lokal["gabi.zugang"] === "test" && (inhalt?.meta || []).some((m) => m.id === gespraechId), `${tag} 1: v2.5 hat Code und Gespräch ${gespraechId} im Browser der alten Adresse`);
      pruefe(s.db.length === 0 || (s.db.includes("gabi") && s.db.includes("gabi-demo")), `${tag} 1: Datenbanken der alten Fassung (${s.db.join(", ")})`);
    });

    // 2 Umschalten: alte Adresse = Weiterleitung
    zustand.alt = "weiterleitung";
    await sicher(`${tag} 2 Umzug`, async () => {
      await page.goto(`${ALT}/#/gespraech/${gespraechId}`);
      await page.waitForURL(`${NEU}/#/gespraech/${gespraechId}`, { timeout: 15000 });
      pruefe(true, `${tag} 2: weiter auf ${NEU}/#/gespraech/… (gleicher Anker)`);
      await page.waitForSelector("#ansicht-chat:not([hidden]) .von-puls", { timeout: 20000 });
      pruefe(await page.isHidden("#ansicht-zugang"), `${tag} 2: angemeldet – der Code ist mitgekommen`);
      const nutzer = await page.$$eval(".von-nutzer .blase", (l) => l.map((x) => x.textContent.trim()));
      const puls = await page.$$eval(".von-puls .nachricht-text", (l) => l.map((x) => x.textContent.trim()));
      pruefe(nutzer.join("|") === "Wer bist du?|Wo sind die Standorte?", `${tag} 2: beide Fragen da (${nutzer.join(" | ")})`);
      pruefe(puls.length === 2 && /^Ich bin Puls/.test(puls[0]), `${tag} 2: beide Antworten da, sie sagen jetzt „Ich bin Puls“ (${puls.length})`);
      const avatare = await page.$$eval(".von-puls .avatar", (l) => [...new Set(l.map((a) => a.textContent.trim()))]);
      pruefe(avatare.join() === "P", `${tag} 2: Zeichen „P“ an den alten Antworten`);
      const toast = await page.waitForFunction(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" | "), null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => "");
      pruefe(/Puls hat eine neue Adresse: puls\.automatilabs\.de\. Deine Gespräche und Einstellungen sind mitgekommen\./.test(toast), `${tag} 2: Hinweis „Puls hat eine neue Adresse …“`);
      pruefe(alteStellen(await page.evaluate(() => document.title + document.documentElement.outerHTML)) === 0, `${tag} 2: kein alter Name im DOM nach dem Umzug`);
      const s = await speicherVon(page);
      const fremdeSchluessel = Object.keys(s.lokal).filter((k) => !k.startsWith("puls."));
      pruefe(s.lokal["puls.zugang"] === "test" && !fremdeSchluessel.length && !("puls.umzug-hinweis" in s.lokal), `${tag} 2: neue Adresse – Schlüssel „puls.…“, Code „test“, Hinweis-Marke verbraucht${fremdeSchluessel.length ? ` (fremd: ${fremdeSchluessel})` : ""}`);
      const inhalt = await dbInhalt(page, "puls");
      const g = (inhalt?.inhalt || []).find((x) => x.id === gespraechId);
      const rollen = g ? [...new Set(g.nachrichten.map((m) => m.rolle))].sort().join(",") : "";
      pruefe(rollen === "nutzer,puls", `${tag} 2: gespeicherte Rollen „${rollen}“`);
      if (geraet === "handy") await page.screenshot({ path: join(aus, `${motor}-umzug-nach-dem-umzug.png`) });
      // alte Adresse: Daten bleiben als Sicherheitskopie, Marke gesetzt (Blick über eine leere Seite der alten Adresse)
      zustand.alt = "leer";
    });

    await sicher(`${tag} 2b alte Daten bleiben`, async () => {
      await ctx.unroute("**/*");
      await ctx.route("**/*", async (route) => {
        const url = route.request().url();
        if (url.startsWith(ALT)) return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>leer</title>" });
        if (url.startsWith(NEU)) { if (new URL(url).pathname === "/umzug.html") zustand.umzugGeladen++; return weiterreichen(route, basis); }
        if (/^(data|blob|about):/.test(url)) return route.continue();
        zustand.fremd.push(url); return route.abort();
      });
      const p2 = await ctx.newPage();
      await p2.goto(`${ALT}/leer`);
      const s = await speicherVon(p2);
      pruefe(s.lokal["gabi.zugang"] === "test" && /^\d{4}-\d\d-\d\dT/.test(s.lokal["gabi.umgezogen"] || ""), `${tag} 2b: alte Adresse behält ihre Daten, Marke „umgezogen“ gesetzt`);
      await p2.close();
    });

    // 3 zweiter Besuch: sofort weiter, kein zweiter Umzug
    await sicher(`${tag} 3 zweiter Besuch`, async () => {
      await ctx.unroute("**/*");
      await ctx.route("**/*", async (route) => {
        const url = route.request().url();
        if (url.startsWith(ALT)) return weiterleitungAusliefern(route);
        if (url.startsWith(NEU)) { if (new URL(url).pathname === "/umzug.html") zustand.umzugGeladen++; return weiterreichen(route, basis); }
        if (/^(data|blob|about):/.test(url)) return route.continue();
        zustand.fremd.push(url); return route.abort();
      });
      const vorher = zustand.umzugGeladen;
      const t0 = Date.now();
      await page.goto(`${ALT}/?demo=1#/`);
      await page.waitForURL(`${NEU}/?demo=1#/`, { timeout: 10000 });
      pruefe(zustand.umzugGeladen === vorher, `${tag} 3: zweiter Besuch – sofort weiter (${Date.now() - t0} ms), kein zweiter Umzug`);
      await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 20000 });
      const titel = await page.evaluate(async () => { const r = await new Promise((ok) => { const q = indexedDB.open("puls-demo"); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }); if (!r || !r.objectStoreNames.contains("meta")) return []; return new Promise((ok) => { const q = r.transaction("meta").objectStore("meta").getAll(); q.onsuccess = () => ok(q.result.map((m) => m.titel)); }); });
      pruefe(titel.length >= 1, `${tag} 3: Demo-Gespräch ist mitgekommen (${titel.join(" | ")})`);
    });
    pruefe(zustand.fremd.length === 0, `${tag}: keine Anfrage ins echte Netz${zustand.fremd.length ? ` (${zustand.fremd.slice(0, 3).join(", ")})` : ""}`);
    pruefe(!fehlerSeite.length, `${tag}: keine Skriptfehler${fehlerSeite.length ? ` (${[...new Set(fehlerSeite)].join(" | ")})` : ""}`);
  } finally { await ctx.close(); }
}

async function sonderfaelle(motor, browser) {
  const tag = `${motor}`;
  // 4 leerer Browser
  await sicher(`${tag} 4 leer`, async () => {
    const { ctx, zustand } = await kontext(browser, "laptop", { alt: "weiterleitung" });
    try {
      const page = await ctx.newPage();
      const t0 = Date.now();
      await page.goto(`${ALT}/irgend/wo?demo=1&x=2#/notizen`);
      await page.waitForURL(`${NEU}/irgend/wo?demo=1&x=2#/notizen`, { timeout: 10000 });
      pruefe(zustand.umzugGeladen === 0, `${tag} 4: leerer Browser – sofort weiter (${Date.now() - t0} ms), Pfad/Suche/Anker bleiben, umzug.html nicht geladen`);
      pruefe(zustand.fremd.length === 0, `${tag} 4: keine Anfrage ins echte Netz`);
    } finally { await ctx.close(); }
  });

  // 5 ergänzen statt überschreiben
  await sicher(`${tag} 5 ergänzen`, async () => {
    const { ctx } = await kontext(browser, "laptop", { alt: "weiterleitung" });
    try {
      const page = await ctx.newPage();
      await page.goto(`${NEU}/umzug.html`); // nur, um auf der neuen Adresse etwas abzulegen
      await page.evaluate(() => { localStorage.setItem("puls.zugang", "schon-da"); localStorage.setItem("puls.sortierung", "\"neu\""); });
      await page.goto(`${ALT}/anlegen`);
      await page.evaluate(() => { localStorage.setItem("gabi.zugang", "alt-code"); localStorage.setItem("gabi.darstellung", JSON.stringify({ thema: "dunkel" })); });
      await page.goto(`${ALT}/#/`);
      await page.waitForURL(`${NEU}/#/`, { timeout: 15000 });
      const s = await speicherVon(page);
      pruefe(s.lokal["puls.zugang"] === "schon-da" && s.lokal["puls.sortierung"] === "\"neu\"", `${tag} 5: was auf der neuen Adresse schon lag, bleibt (Code „${s.lokal["puls.zugang"]}“)`);
      pruefe(s.lokal["puls.darstellung"] === JSON.stringify({ thema: "dunkel" }), `${tag} 5: Fehlendes wird ergänzt (Darstellung)`);
    } finally { await ctx.close(); }
  });

  // 6 Sicherheit
  await sicher(`${tag} 6 Sicherheit`, async () => {
    const { ctx } = await kontext(browser, "laptop", { alt: "weiterleitung" });
    try {
      const page = await ctx.newPage();
      const paket = (lokal, datenbanken = []) => ({ typ: "umzug-daten", version: 1, lokal, sitzung: {}, datenbanken });
      /** Auf der aktuellen Seite umzug.html einbetten und ein Paket schicken; liefert die Antwort (oder null). */
      const schicken = (p, pk) => p.evaluate(([neu, pk2]) => new Promise((ok) => {
        const f = document.createElement("iframe");
        f.src = `${neu}/umzug.html`;
        addEventListener("message", (e) => { if (e.data && e.data.typ === "umzug-fertig") ok(e.data); });
        f.onload = () => f.contentWindow.postMessage(pk2, "*"); // „*“: auch von fremden Seiten
        document.body.append(f);
        setTimeout(() => ok(null), 2500);
      }), [NEU, pk]);
      // a) fremde Seite bettet umzug.html ein und schickt ein Paket → nichts abgelegt
      await page.goto("https://fremd.example/");
      const a = await schicken(page, paket({ "puls.zugang": "boese" }));
      await page.goto(`${NEU}/umzug.html?ziel=%2F`);
      await page.waitForURL(`${NEU}/`, { timeout: 10000 });
      let s = await speicherVon(page);
      pruefe(a === null && !("puls.zugang" in s.lokal) && !("puls.umzug-paket" in s.lokal), `${tag} 6: fremde Seite – keine Antwort, nichts abgelegt`);
      // b) von der alten Adresse, aber fremde Schlüssel/Datenbanken → nur „puls.…“ und die vier Puls-Datenbanken zählen
      await page.goto(`${ALT}/anlegen`);
      const b = await schicken(page, paket({ "andere.zugang": "x", "puls.ok": "1", "puls.umzug-hinweis": "x", "puls.umzug-paket": "x" }, [{ name: "fremd", version: 1, stores: [{ name: "s", keyPath: "id", eintraege: [{ wert: { id: 1 } }] }] }]));
      await page.goto(`${NEU}/umzug.html?ziel=%2F`);
      await page.waitForURL(`${NEU}/`, { timeout: 10000 });
      s = await speicherVon(page);
      pruefe(b && b.ok && s.lokal["puls.ok"] === "1" && !("andere.zugang" in s.lokal) && !s.db.includes("fremd") && s.lokal["puls.umzug-hinweis"] !== "x" && !("puls.umzug-paket" in s.lokal), `${tag} 6: nur „puls.…“-Schlüssel und Puls-Datenbanken, Paket danach weg (${Object.keys(s.lokal).join(", ")}; ${s.db.join(", ") || "keine DB"})`);
      // c) Ziel ist nie eine fremde Adresse
      for (const boese of ["//fremd.example/x", "https://fremd.example/x", "/\\fremd.example/x", "javascript:alert(1)"]) {
        await page.goto(`${ALT}/anlegen`);
        await schicken(page, paket({ "puls.c": "1" }));
        await page.goto(`${NEU}/umzug.html?ziel=${encodeURIComponent(boese)}`);
        await page.waitForURL(/^https:\/\/(puls\.automatilabs\.de|fremd\.example)\/(?!umzug)/, { timeout: 10000 });
        pruefe(page.url() === `${NEU}/`, `${tag} 6: Ziel „${boese}“ → Startseite der neuen Adresse (${page.url()})`);
      }
    } finally { await ctx.close(); }
  });
}

for (const motor of MOTOREN) {
  const browser = schonGesehen(await pw[motor].launch(), { umleiten: true });
  try {
    for (const geraet of GERAETE) await lauf(motor, browser, geraet);
    await sonderfaelle(motor, browser);
  } finally { await browser.close(); }
}
console.log(`\n${n - fehler.length} von ${n} grün`);
await writeFile(join(aus, "umzug-ergebnis.txt"), `${n - fehler.length} von ${n} grün\n${fehler.map((f) => `✗ ${f}`).join("\n")}\n`);
process.exit(fehler.length ? 1 : 0);
