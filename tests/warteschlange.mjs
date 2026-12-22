// v2.12 – „Kein Diktat geht verloren“: die Warteschlange im echten Browser (Chromium + WebKit, Handy 390 px).
// Der Ton ist nachgemacht (ein leiser Dauerton, nie über Lautsprecher), alles andere ist echt: MediaRecorder, Sekunden-
// Stücke in IndexedDB, Umwandlung in WAV, Service Worker, Netz aus/an, Neuladen, zwei Fenster. Der lokale Server nennt im
// Text die Länge des angekommenen Tons („… 2.4 s“) – so ist belegt, dass wirklich die gesicherte Aufnahme ankam.
//
//   1  Kein Netz beim Loslassen → Karte + „1 Diktat wartet …“, Eingabe sofort frei; Netz da → genau einmal gesendet,
//      Entwurf kommt, auf dem Gerät liegt nichts mehr
//   2  Dasselbe über ein Neuladen ohne Netz hinweg (App-Hülle vom Gerät)
//   3  App mitten im Diktat weggewischt → der gesicherte Teil wird beim nächsten Öffnen von selbst gesendet
//   4  Die Antwort des Servers geht verloren → noch einmal gesendet, im Gespräch steht das Diktat trotzdem genau einmal
//   5  Zwei Fenster, eine wartende Aufnahme → genau ein Senden
//   6  Abmelden löscht sie immer (auch ohne Häkchen) und sagt es vorher · 7  „Alle Gespräche löschen“ auch
//   8  Der Zugangscode gilt nicht mehr → bleibt auf dem Gerät, Anmeldeseite sagt es, nach dem Anmelden wird gesendet
//   9  Sehr langsames Netz → nach 10 s ist die Eingabe frei, die Aufnahme kommt trotzdem an
//  10  Entwurf speichern ohne Netz → wartet, wird von selbst gespeichert; auch wenn nur die Antwort verloren ging: eine Notiz
//  11  Getippte Frage ohne Netz → Antwort kommt von selbst nach
//  12  Gleich zum nächsten Gespräch gewechselt → der Entwurf entsteht im Hintergrund fertig, ein Hinweis führt hin
//  13  Der Browser speichert nichts (IndexedDB gesperrt) → ehrlicher Satz, gesendet wird trotzdem
//  14  „Rückgängig“ nach dem Wegziehen ohne Netz → liegt sicher und geht von selbst raus; ohne „Rückgängig“ ist sie weg
//  15  Server gestört (503) → sagt es, versucht es selbst wieder
//  16  Demo: ohne Netz ganz normal, nichts wartet
//  Aus der Fehlersuche der Nacht (jeder Fall war vor der Korrektur rot):
//  17  Zwei Fenster: Im einen abgemeldet → im anderen geht das wartende Diktat nicht doch noch raus; was dort danach
//      gesprochen wird, legt nichts mehr auf das Gerät
//  18  Der Speicher ist beim Start voll → was wartet, ist trotzdem zu sehen, und Abmelden löscht es
//  19  Status 200, aber die Antwort reißt mittendrin ab → nicht „nichts verstanden“ und gelöscht, sondern noch einmal
//  20  Das Gespräch lässt sich nicht sichern (Speicher voll) → nach dem Neustart ist das Diktat trotzdem da
//  21  Ein einzelnes Stück lässt sich nicht schreiben → „Verwerfen“ ist wirklich weg; angekommen bleibt nichts liegen
//  22  Zurück-Geste, während der Daumen noch hält → das Diktat behält seinen Patienten
//  23  Die Uhr des Geräts ging beim „Alle löschen“ vor → spätere Aufnahmen gelten nicht als mitgelöscht
//  24  Ein verstecktes Fenster blockiert das Nachsenden nicht, und im sichtbaren flackert nichts
//  25  Gesprochene Antwort im Brain-Interview, Neustart ohne Netz → sie landet bei ihrer Frage
//  26  Ein eingefrorenes Fenster hält die Sperre fest → nach drei Minuten übernimmt das andere
//  28  App ohne Netz frisch geöffnet, keine Patientenliste → bekannte Patienten zur Auswahl; ohne Auswahl genügt das Kürzel
//  27  iPhone in der Tasche, während gesendet wird → beim Zurückkommen gleich neu statt minutenlang „Wird gesendet …“
//  29  Das Gerät ist beim Start voll, Netz da → die Gespräche bleiben zu sehen, und das Diktat bleibt gesichert, bis es
//      wirklich in einem Gespräch auf dem Gerät steht
//  30  Zwei Fenster: Das eine geht mitten im Diktat zu → das andere übernimmt es gleich; auch die Rückfrage beim Abmelden kennt es
//  31  Im einen Fenster abgemeldet und Gespräche gelöscht → was im anderen noch entsteht, kommt nicht mehr auf das Gerät
//  32  Aufnahme abgelehnt, Gespräch nicht zu sichern, App zu → beim nächsten Öffnen ist ihre Karte wieder da
//  33  WLAN verbunden, aber kein Internet (der Browser meldet nichts) → ein Tipp auf den Bildschirm, und das Diktat geht raus
// Aufruf: PLAYWRIGHT_MODUL=…/playwright-core/index.mjs node tests/warteschlange.mjs [basis-url] [screenshot-ordner]
//   Eingrenzen: PULS_MOTOREN=chromium,webkit  PULS_NUR=1,2,…
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { zielPruefen } from "./ziel.mjs";
import { schonGesehen } from "./hilfen.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = resolve(fileURLToPath(new URL("..", import.meta.url)));
const [, , basis = "http://localhost:8788", aus = join(WURZEL, "screenshots", "v212")] = process.argv;
if (/puls\.automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
await mkdir(aus, { recursive: true });
const liste = (name, standard) => (process.env[name] || standard).split(",").map((s) => s.trim()).filter(Boolean);
const MOTOREN = liste("PULS_MOTOREN", "chromium,webkit");
const NUR = new Set(liste("PULS_NUR", Array.from({ length: 33 }, (_, i) => i + 1).join(",")));
const fehler = []; let n = 0;
const pruefe = (ok, t, zusatz = "") => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}${zusatz ? ` – ${zusatz}` : ""}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- nachgemachter Ton: ein Dauerton in einem echten MediaStream (geht nie auf die Lautsprecher) ----------
function mikrofon() {
  const w = window;
  try { Object.defineProperty(w, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {}, speaking: false }, configurable: true }); } catch { /* egal */ }
  const holen = async () => {
    const C = w.AudioContext || w.webkitAudioContext;
    const ctx = w.__quelle || (w.__quelle = new C());
    if (ctx.state !== "running") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 800))]);
    const ziel = ctx.createMediaStreamDestination();
    const ton = ctx.createOscillator();
    const laut = ctx.createGain();
    laut.gain.value = w.__laut === undefined ? 0.3 : w.__laut;
    ton.frequency.value = 300;
    ton.connect(laut);
    laut.connect(ziel);
    ton.start();
    return ziel.stream;
  };
  // Mitschrift für die Fehlersuche: alle Hinweise, die Stücke des Rekorders und was gesendet wird
  w.__mitschrift = [];
  const holeAlt = w.fetch;
  w.fetch = function (u, o) {
    const p = holeAlt.apply(this, arguments);
    if (/transkribieren|chat$|notizen$/.test(String(u))) { const k = String(u).replace(/.*\/api\//, ""); w.__mitschrift.push(`→ ${k} ${o && o.body ? o.body.length : 0}`); p.then((r) => w.__mitschrift.push(`← ${k} ${r.status}`), (e) => w.__mitschrift.push(`✗ ${k} ${e.name}`)); }
    return p;
  };
  const start = MediaRecorder.prototype.start;
  MediaRecorder.prototype.start = function (...a) {
    const uhr = () => (w.__quelle ? w.__quelle.currentTime : 0);
    w.__tonAb = uhr();
    w.__ton = () => uhr() - w.__tonAb; // so viel Ton hat die Attrappe wirklich erzeugt (unter Last stockt WebKit)
    this.addEventListener("dataavailable", (e) => w.__mitschrift.push(`Stück ${e.data.size}`));
    this.addEventListener("stop", () => { const s = w.__ton(); w.__ton = () => s; w.__mitschrift.push(`Stopp nach ${s.toFixed(1)} s Ton`); });
    w.__mitschrift.push(`Start ${this.mimeType}`);
    return start.apply(this, a);
  };
  addEventListener("DOMContentLoaded", () => {
    let fuss = "", zustand = "";
    const o = new MutationObserver((l) => {
      for (const m of l) for (const k of m.addedNodes) if (k.classList && (k.classList.contains("toast") || k.querySelector(".aufnahme-karte"))) w.__mitschrift.push(`${k.classList.contains("toast") ? "Hinweis" : "Karte"}: ${k.textContent.replace(/\s+/g, " ").trim().slice(0, 120)}`);
      const f = document.querySelector(".eingabe-fuss"), e = document.querySelector(".eingabe");
      if (f && f.textContent !== fuss) { fuss = f.textContent; w.__mitschrift.push(`Fuß: ${fuss.trim()}`); }
      if (e && e.className !== zustand) { zustand = e.className; w.__mitschrift.push(`${zustand} @${Math.round(performance.now())}`); }
    });
    o.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class"] });
  });
  if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: {}, configurable: true });
  if (typeof MediaDevices !== "undefined") Object.defineProperty(MediaDevices.prototype, "getUserMedia", { value: holen, configurable: true, writable: true });
  else navigator.mediaDevices.getUserMedia = holen;
}

const KENNUNG = {
  webkit: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  chromium: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36",
};

/** Ein frisches „Handy“: eigener Speicher, eigene Zählung der angekommenen Anfragen. */
// umleiten: Fälle mit nachgestellten Serverantworten laufen ohne Service Worker – sonst greift page.route in WebKit nicht
async function handy(browser, motor, { vorher = null, umleiten = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: KENNUNG[motor], ...(umleiten ? { serviceWorkers: "block" } : {}) });
  await ctx.addInitScript(mikrofon);
  if (vorher) await ctx.addInitScript(vorher);
  const zaehler = { erkannt: 0, gespeichert: 0, chat: 0, seite: [] };
  ctx.on("response", (r) => {
    if (r.request().method() !== "POST" || !r.ok()) return;
    if (/\/api\/transkribieren/.test(r.url())) zaehler.erkannt += 1;
    if (/\/api\/notizen$/.test(r.url())) zaehler.gespeichert += 1;
    if (/\/api\/chat$/.test(r.url())) zaehler.chat += 1;
  });
  const oeffnen = async (adresse = "/") => {
    const page = await ctx.newPage();
    page.on("pageerror", (e) => { if (!/access control checks/.test(e.message)) zaehler.seite.push(e.message); }); // WebKit: beim Verlassen abgebrochenes Lesen eines Stücks
    await page.goto(`${basis}${adresse}`);
    return page;
  };
  return { ctx, zaehler, oeffnen };
}
/** Bei einem Abbruch: Was zeigt die Seite gerade, was liegt auf dem Gerät? (für die Fehlersuche) */
async function lage(ctx) {
  const zeilen = [];
  for (const page of ctx.pages()) {
    zeilen.push(await Promise.race([warte(3000).then(() => "Seite antwortet nicht"), page.evaluate(async () => {
      const t = (s) => [...document.querySelectorAll(s)].map((x) => x.innerText.replace(/\s+/g, " ").trim().slice(0, 160));
      const dbs = await new Promise((ok) => { const r = indexedDB.open("puls-warteschlange"); r.onerror = () => ok("-"); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("eintraege")) { d.close(); ok([]); return; } const q = d.transaction("eintraege").objectStore("eintraege").getAll(); q.onsuccess = () => { d.close(); ok(q.result.map(({ id, text, ...e }) => ({ ...e, text: Boolean(text) }))); }; }; });
      return { eingabe: document.querySelector(".eingabe").className, fuss: t(".eingabe-fuss"), toast: t(".toast"), nachrichten: t(".nachricht").slice(-3), auf: dbs, jetzt: Date.now(), ton: window.__quelle && window.__quelle.state, mitschrift: window.__mitschrift };
    }).then((x) => JSON.stringify(x), (e) => String(e).slice(0, 200))]));
  }
  return zeilen.join("\n      ");
}
async function anmelden(page) {
  await page.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 15000 });
  await page.fill("#zugang-code", "test");
  await page.click("#zugang-weiter");
  await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
}
/** Die App-Hülle liegt auf dem Gerät und bedient die Seite (ein asynchrones waitForFunction wartet nicht auf das Ergebnis). */
const huelleBereit = async (page) => { if (!(await bis(() => page.evaluate(async () => Boolean(navigator.serviceWorker && navigator.serviceWorker.controller) && (await caches.keys()).length > 0), 20000))) throw new Error("App-Hülle nicht bereit"); };

async function diktatModus(page) {
  await page.locator('[data-schnell="diktat"]:visible').first().click();
  await page.locator('[data-aktion="waehle"]:visible', { hasText: "TP-01" }).last().click();
  await page.waitForSelector("#modus-pill:not([hidden]), .modus-pill:not([hidden])");
}
async function druecken(page) {
  const k = await page.locator("#mikro").boundingBox();
  await page.mouse.move(k.x + k.width / 2, k.y + k.height / 2);
  await page.mouse.down();
  await page.waitForSelector(".eingabe.nimmt-auf", { timeout: 6000 });
}
async function aufnehmen(page, ms = 1700) { await druecken(page); await warte(ms); await page.mouse.up(); }

/** Was liegt gerade auf dem Gerät? (nur gezählt) */
const geraet = (page, name = "puls-warteschlange") => page.evaluate(async (db) => {
  const dbs = indexedDB.databases ? await indexedDB.databases() : [{ name: db }];
  if (!dbs.some((d) => d.name === db)) return { eintraege: 0, stuecke: 0 };
  return new Promise((ok) => {
    const r = indexedDB.open(db);
    r.onerror = () => ok({ eintraege: -1, stuecke: -1 });
    r.onsuccess = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains("eintraege")) { d.close(); ok({ eintraege: 0, stuecke: 0 }); return; }
      const t = d.transaction(["eintraege", "stuecke"], "readonly");
      const a = t.objectStore("eintraege").count();
      const b = t.objectStore("stuecke").count();
      t.oncomplete = () => { d.close(); ok({ eintraege: a.result, stuecke: b.result }); };
    };
  });
}, name);
const leer = async (page, name) => { const g = await geraet(page, name); return g.eintraege === 0 && g.stuecke === 0; };
const bis = async (f, ms = 12000) => { const ende = Date.now() + ms; let w; do { w = await f(); if (w) return w; await warte(120); } while (Date.now() < ende); return w; };
const diktate = (page) => page.$$eval(".nachricht .blase", (l) => l.map((x) => x.textContent).filter((t) => /Demo ohne Spracherkennung/.test(t)));
const sekunden = (t) => Number((/, ([\d.]+) s\]/.exec(t || "") || [])[1] || 0);
const erzeugt = (page) => page.evaluate(() => window.__ton()); // Sekunden Ton, die der Rekorder bekommen hat
/** Einträge aus einer Datenbank des Geräts (Aufnahme-Stücke ohne ihren Inhalt). */
const inhalt = (page, db = "puls-warteschlange", st = "eintraege") => page.evaluate(([name, store]) => new Promise((ok) => {
  const r = indexedDB.open(name);
  r.onerror = () => ok([]);
  r.onsuccess = () => {
    const d = r.result;
    if (!d.objectStoreNames.contains(store)) { d.close(); ok([]); return; }
    const q = d.transaction(store).objectStore(store).getAll();
    q.onsuccess = () => { d.close(); ok(q.result.map((x) => (x.puffer ? { id: x.id, nr: x.nr } : x))); };
  };
}), [db, st]);
/** Diktate, die in den gespeicherten Gesprächen dieses Geräts stehen: [{ gespraech, kuerzel }] */
const gespeicherteDiktate = async (page) => (await inhalt(page, "puls", "inhalt")).flatMap((g) => g.nachrichten.filter((n) => n.rolle === "nutzer" && /Demo ohne Spracherkennung/.test(n.text || "")).map((n) => ({ gespraech: g.id, art: n.art, kuerzel: n.kuerzel })));
const abmelden = async (page, { gespraecheBehalten = false } = {}) => {
  await page.click("#test-badge");
  await page.click("#info-abmelden");
  await page.waitForSelector("#dialog-frage[open]");
  if (gespraecheBehalten) await page.uncheck("#frage-haken");
  const satz = (await page.locator("#dialog-frage").innerText()).replace(/\s+/g, " ");
  await page.click("#frage-ja");
  await page.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 25000 });
  return satz;
};
/** Schreiben in einen Speicher von IndexedDB scheitert wie bei vollem Gerät (die Transaktion bricht ab), solange localStorage[schalter] = "1" ist. */
const vollWenn = (schalter, store) => `(() => { const alt = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { const r = alt.apply(this, a); if (this.name === "${store}" && localStorage.getItem("${schalter}") === "1") { const tx = this.transaction; Promise.resolve().then(() => { try { tx.abort(); } catch { /* schon abgebrochen */ } }); } return r; }; })()`;
/** „Versteckt“ zum Umschalten – Playwright kennt keine Fenster im Hintergrund. */
const versteckbar = () => {
  window.__weg = false;
  Object.defineProperty(document, "hidden", { get: () => window.__weg, configurable: true });
  Object.defineProperty(document, "visibilityState", { get: () => (window.__weg ? "hidden" : "visible"), configurable: true });
  window.__verstecken = (ja) => { window.__weg = ja; document.dispatchEvent(new Event("visibilitychange")); };
};
/** Uhr des Geräts: um localStorage.versatz verstellt. */
const uhrVerstellbar = `(() => { const alt = Date.now.bind(Date); Date.now = () => alt() + Number(localStorage.getItem("versatz") || 0); })()`;
const fuss = (page) => page.$eval(".eingabe-fuss", (e) => [...e.childNodes].filter((k) => k.nodeType === 3 || getComputedStyle(k).display !== "none").map((k) => k.textContent).join("").trim());
const toastText = (page) => page.$$eval(".toast", (l) => l.map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "));
const eingabeFrei = (page) => page.evaluate(() => !document.querySelector(".eingabe.erkennt, .eingabe.nimmt-auf") && !document.querySelector("#mikro").disabled);

const FAELLE = {
  async 1(b, motor, t) {
    const h = await handy(b, motor);
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await h.ctx.setOffline(true);
    await aufnehmen(page, 2300);
    await page.waitForSelector(".aufnahme-karte", { timeout: 6000 });
    const karte = await page.locator(".aufnahme-karte").innerText();
    pruefe(/Diktat für TP-01 · 0:0[2-6]/.test(karte) && /Netz da ist/.test(karte), `${t} Karte nennt Patient, Länge und dass sie wartet`, karte.replace(/\n/g, " / "));
    pruefe(/^1 Diktat wartet/.test(await bis(async () => /wartet/.test(await fuss(page)) && fuss(page))), `${t} unter der Eingabe steht „1 Diktat wartet …“`, await fuss(page));
    pruefe(await eingabeFrei(page), `${t} die Eingabe ist sofort wieder frei`);
    const da = await geraet(page);
    pruefe(da.eintraege === 1 && da.stuecke >= 2, `${t} die Aufnahme liegt auf dem Gerät (${da.stuecke} Stücke)`);
    await page.screenshot({ path: join(aus, `${motor}-1-wartet.png`) });
    await h.ctx.setOffline(false);
    await bis(async () => (await diktate(page)).length > 0, 15000);
    const d = await diktate(page);
    const ton = await erzeugt(page);
    pruefe(d.length === 1 && sekunden(d[0]) >= ton - 0.4, `${t} Netz da → von selbst gesendet, mit vollem Ton (${sekunden(d[0])} s von ${ton.toFixed(1)} s)`);
    await page.waitForSelector(".karte-entwurf", { timeout: 15000 });
    pruefe(/Nachgeschickt/.test(await page.locator(".nachrichten, #nachrichten").first().innerText()), `${t} die Karte sagt „Nachgeschickt.“`);
    pruefe(await bis(() => leer(page)), `${t} danach liegt nichts mehr auf dem Gerät`, JSON.stringify(await geraet(page)));
    pruefe(h.zaehler.erkannt === 1 && (await diktate(page)).length === 1, `${t} genau einmal gesendet (${h.zaehler.erkannt})`);
    pruefe(await bis(async () => !/wartet|gesendet/.test(await fuss(page)), 6000), `${t} die Zeile unter der Eingabe ist wieder normal`, await fuss(page));
    await page.screenshot({ path: join(aus, `${motor}-1-angekommen.png`) });
    return h;
  },
  async 2(b, motor, t) {
    const h = await handy(b, motor);
    let page = await h.oeffnen();
    await anmelden(page);
    await huelleBereit(page);
    await diktatModus(page);
    await h.ctx.setOffline(true);
    await aufnehmen(page, 1900);
    await page.waitForSelector(".aufnahme-karte");
    await page.reload({ waitUntil: "load" }).catch(() => {}); // WebKit meldet beim Neuladen ohne Netz einen Fehler, obwohl die Seite kommt
    await page.waitForSelector("#ansicht-chat:not([hidden]) .aufnahme-karte", { timeout: 8000 });
    pruefe(/wartet/.test(await bis(async () => /wartet/.test(await fuss(page)) && fuss(page)) || ""), `${t} nach dem Neuladen ohne Netz wartet das Diktat noch`, await fuss(page));
    pruefe((await page.locator(".aufnahme-karte").count()) === 1, `${t} genau eine Karte`);
    // App ganz zu, später wieder auf – inzwischen mit Netz
    await page.close();
    await h.ctx.setOffline(false);
    page = await h.oeffnen();
    await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    pruefe(await bis(() => leer(page), 15000), `${t} App zu, wieder auf, Netz da → von selbst gesendet und vom Gerät gelöscht`);
    pruefe(h.zaehler.erkannt === 1, `${t} genau einmal gesendet (${h.zaehler.erkannt})`);
    const hinweis = await bis(async () => /TP-01/.test(await toastText(page)) && toastText(page), 15000);
    pruefe(/Entwurf für TP-01 ist fertig/.test(hinweis || ""), `${t} ein Hinweis führt zum Entwurf`, hinweis);
    await page.locator(".toast .knopf", { hasText: "Ansehen" }).click();
    await page.waitForSelector(".karte-entwurf", { timeout: 6000 });
    pruefe((await diktate(page)).length === 1, `${t} im Gespräch steht das Diktat genau einmal`);
    return h;
  },
  async 3(b, motor, t) {
    const h = await handy(b, motor);
    let page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await druecken(page);
    await warte(3400);
    const ton = await erzeugt(page);
    await page.close(); // weggewischt: kein Loslassen, kein Abschied
    page = await h.oeffnen();
    await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    pruefe(await bis(() => leer(page), 15000), `${t} der gesicherte Teil wird von selbst gesendet`, JSON.stringify(await geraet(page)));
    await bis(async () => /Entwurf für TP-01/.test(await toastText(page)), 12000);
    await page.locator(".toast .knopf", { hasText: "Ansehen" }).click();
    await page.waitForSelector(".karte-entwurf", { timeout: 8000 });
    const d = await diktate(page);
    // je Sekunde ein gesichertes Stück: höchstens die letzten rund zwei Sekunden dürfen fehlen
    pruefe(d.length === 1 && sekunden(d[0]) >= ton - 2.4, `${t} angekommen sind ${sekunden(d[0])} s von ${ton.toFixed(1)} s`);
    const text = await page.locator("#nachrichten").innerText();
    // Meldet der Browser den Abschied noch, ist alles da („noch nicht angekommen“) – sonst sagt Puls, dass das Ende fehlen kann
    const ganz = sekunden(d[0]) >= ton - 0.4 && /war noch nicht angekommen, als Puls geschlossen wurde/.test(text);
    pruefe(ganz || (/brach ab, als Puls geschlossen wurde/.test(text) && /ob am Ende etwas fehlt/.test(text)), `${t} Puls sagt ehrlich, was mit dem Ende ist${ganz ? " (nichts verloren)" : ""}`, text.replace(/\s+/g, " ").slice(0, 500));
    pruefe(h.zaehler.erkannt === 1, `${t} genau einmal gesendet (${h.zaehler.erkannt})`);
    await page.screenshot({ path: join(aus, `${motor}-3-gerettet.png`) });
    return h;
  },
  async 4(b, motor, t) {
    const h = await handy(b, motor, { umleiten: true });
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    let mal = 0;
    await page.route("**/api/transkribieren", async (route) => {
      mal += 1;
      if (mal > 1) { await route.continue(); return; }
      await fetch(route.request().url(), { method: "POST", headers: { "X-Puls-Zugang": "test", "Content-Type": "text/plain" }, body: route.request().postData() }); // kam an …
      await route.abort("connectionreset"); // … aber die Antwort nicht zurück
    });
    await aufnehmen(page);
    await page.waitForSelector(".karte-entwurf", { timeout: 25000 });
    pruefe(mal === 2 && (await diktate(page)).length === 1, `${t} noch einmal gesendet, im Gespräch steht es genau einmal (${mal}×/${(await diktate(page)).length})`);
    pruefe(await bis(() => leer(page)), `${t} danach liegt nichts mehr auf dem Gerät`);
    return h;
  },
  async 5(b, motor, t) {
    const h = await handy(b, motor);
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await h.ctx.setOffline(true);
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte");
    await h.ctx.setOffline(false);
    const zwei = await h.oeffnen(new URL(page.url()).hash ? `/${new URL(page.url()).hash}` : "/");
    await zwei.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    await bis(() => leer(zwei), 20000);
    await warte(2500);
    pruefe(h.zaehler.erkannt === 1, `${t} zwei Fenster, ein Senden (${h.zaehler.erkannt})`);
    const [a, c] = [await diktate(page), await diktate(zwei)];
    pruefe(a.length === 1 && c.length === 1, `${t} in beiden Fenstern steht das Diktat genau einmal (${a.length}/${c.length})`);
    pruefe((await page.locator(".karte-entwurf").count()) === 1 && (await zwei.locator(".karte-entwurf").count()) === 1, `${t} und genau ein Entwurf`);
    return h;
  },
  async 6(b, motor, t) {
    const h = await handy(b, motor);
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await h.ctx.setOffline(true);
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte");
    const satz = await abmelden(page, { gespraecheBehalten: true });
    pruefe(/Eine Aufnahme ist noch nicht gesendet und geht verloren/.test(satz), `${t} die Rückfrage sagt, dass eine Aufnahme verloren geht`, satz.replace(/\n/g, " "));
    pruefe(await leer(page), `${t} abgemeldet, Gespräche behalten → die Aufnahme ist trotzdem vom Gerät gelöscht`, JSON.stringify(await geraet(page)));
    pruefe(await page.locator("#zugang-wartet").isHidden(), `${t} die Anmeldeseite kündigt nichts mehr an`);
    await h.ctx.setOffline(false);
    await anmelden(page);
    await warte(2500);
    pruefe(h.zaehler.erkannt === 0, `${t} nach dem Anmelden wird nichts mehr gesendet`);
    return h;
  },
  async 7(b, motor, t) {
    const h = await handy(b, motor);
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await h.ctx.setOffline(true);
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte");
    await page.click("#kopf-menue");
    await page.waitForSelector("#schublade[open]");
    await page.click('#schublade [data-gespraeche="alle-loeschen"]');
    await page.waitForSelector("#dialog-frage[open]");
    const satz = await page.locator("#dialog-frage").innerText();
    pruefe(/Aufnahme ist noch nicht gesendet und geht verloren/.test(satz), `${t} die Rückfrage nennt die wartende Aufnahme`, satz.replace(/\n/g, " "));
    await page.click("#frage-ja");
    pruefe(await bis(() => leer(page), 6000), `${t} „Alle Gespräche löschen“ leert auch die Warteschlange`);
    await h.ctx.setOffline(false);
    await warte(3500);
    pruefe(h.zaehler.erkannt === 0 && !/wartet/.test(await fuss(page)), `${t} danach wird nichts gesendet`);
    return h;
  },
  async 8(b, motor, t) {
    const h = await handy(b, motor, { umleiten: true });
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await page.route("**/api/transkribieren", (route) => route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ fehler: "Zugangscode falsch." }) }));
    await aufnehmen(page);
    await page.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 10000 });
    await page.waitForSelector("#zugang-wartet:not([hidden])", { timeout: 5000 });
    pruefe(/1 Aufnahme wartet auf diesem Gerät – nach dem Anmelden wird sie gesendet/.test(await page.locator("#zugang-wartet").innerText()), `${t} die Anmeldeseite sagt, dass eine Aufnahme wartet`);
    await page.screenshot({ path: join(aus, `${motor}-8-anmelden.png`) });
    await page.unroute("**/api/transkribieren");
    await anmelden(page);
    pruefe(await bis(() => leer(page), 15000), `${t} nach dem Anmelden von selbst gesendet`);
    pruefe(h.zaehler.erkannt === 1, `${t} genau einmal (${h.zaehler.erkannt})`);
    return h;
  },
  async 9(b, motor, t) {
    const h = await handy(b, motor, { umleiten: true });
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await page.route("**/api/transkribieren", async (route) => { await warte(13000); await route.continue(); });
    await aufnehmen(page);
    await warte(1200);
    pruefe(/Ich schreibe mit/.test(await page.locator(".eingabe").innerText()), `${t} zuerst wie immer „Ich schreibe mit …“`);
    await page.waitForSelector(".aufnahme-karte", { timeout: 12000 });
    pruefe(await eingabeFrei(page), `${t} nach rund 10 s ist die Eingabe frei`);
    pruefe(/Wird gesendet/.test(await page.locator(".aufnahme-karte").innerText()), `${t} die Karte zeigt „Wird gesendet …“`);
    await page.screenshot({ path: join(aus, `${motor}-9-langsam.png`) });
    await page.fill("#eingabe-text", "Was steht heute an?");
    await page.click("#senden");
    await page.waitForSelector(".karte-entwurf", { timeout: 20000 });
    pruefe((await diktate(page)).length === 1 && h.zaehler.erkannt === 1, `${t} die Aufnahme kommt an, während man schon weiterfragt`);
    pruefe(await bis(() => leer(page)), `${t} danach liegt nichts mehr auf dem Gerät`);
    return h;
  },
  async 10(b, motor, t) {
    const h = await handy(b, motor, { umleiten: true });
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await aufnehmen(page);
    await page.waitForSelector(".karte-entwurf [data-aktion=\"entwurf-speichern\"]:not([disabled])", { timeout: 15000 });
    await h.ctx.setOffline(true);
    await page.click('[data-aktion="entwurf-speichern"]');
    await page.waitForSelector(".karte-warten", { timeout: 6000 });
    pruefe(/auf diesem Gerät sicher/.test(await page.locator(".karte-warten").innerText()) && /1 Entwurf wartet/.test(await bis(async () => /Entwurf/.test(await fuss(page)) && fuss(page)) || ""), `${t} Speichern ohne Netz: der Entwurf wartet`, await fuss(page));
    await page.screenshot({ path: join(aus, `${motor}-10-entwurf-wartet.png`) });
    // Netz wieder da, aber die erste Antwort geht verloren: gespeichert ist dann schon – trotzdem nur eine Notiz
    let mal = 0;
    await page.route("**/api/notizen", async (route) => {
      if (route.request().method() !== "POST") { await route.continue(); return; }
      mal += 1;
      if (mal > 1) { await route.continue(); return; }
      await fetch(route.request().url(), { method: "POST", headers: { "X-Puls-Zugang": "test", "Content-Type": "application/json" }, body: route.request().postData() });
      await route.abort("connectionreset");
    });
    const vorher = await page.evaluate(async (u) => (await (await fetch(`${u}/api/notizen`, { headers: { "X-Puls-Zugang": "test" } }).catch(() => ({ json: () => ({ notizen: null }) }))).json()).notizen, basis).catch(() => null);
    await h.ctx.setOffline(false);
    await page.waitForSelector(".karte-entwurf.erledigt", { timeout: 25000 });
    const notizen = await page.evaluate(async (u) => (await (await fetch(`${u}/api/notizen`, { headers: { "X-Puls-Zugang": "test" } })).json()).notizen.length, basis);
    pruefe(mal === 2, `${t} von selbst gespeichert, zweiter Versuch nach der verlorenen Antwort (${mal})`);
    await h.ctx.newPage().then((p) => p.close());
    pruefe(notizen - (Array.isArray(vorher) ? vorher.length : notizen - 1) === 1, `${t} es ist genau eine Notiz entstanden`, `${notizen}`);
    h.notizen = notizen;
    return h;
  },
  async 11(b, motor, t) {
    const h = await handy(b, motor);
    const page = await h.oeffnen();
    await anmelden(page);
    await h.ctx.setOffline(true);
    await page.fill("#eingabe-text", "Was steht heute an?");
    await page.click("#senden");
    await page.waitForSelector("[data-wartet]", { timeout: 6000 });
    pruefe(/ich hole die Antwort von selbst/.test(await page.locator("[data-wartet]").innerText()), `${t} ohne Netz: Puls sagt, dass sie die Antwort nachholt`);
    pruefe(/1 Frage wartet/.test(await fuss(page)), `${t} und unter der Eingabe steht es auch`, await fuss(page));
    await warte(1500);
    await h.ctx.setOffline(false);
    pruefe(await bis(async () => (await page.locator("[data-wartet]").count()) === 0 && (await page.locator(".nachricht-aktionen").count()) > 0, 20000), `${t} Netz da → die Antwort kommt von selbst`);
    pruefe(h.zaehler.chat === 1 && (await page.locator(".nachricht .blase").count()) === 1, `${t} die Frage steht einmal da, geantwortet wurde einmal`);
    return h;
  },
  async 12(b, motor, t) {
    const h = await handy(b, motor, { umleiten: true });
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await page.route("**/api/chat", async (route) => { await warte(2500); await route.continue(); });
    await aufnehmen(page);
    await bis(async () => (await diktate(page)).length === 1, 8000);
    await page.click("#kopf-neu");
    await page.waitForSelector(".vorschlag:visible", { timeout: 5000 });
    const hinweis = await bis(async () => /TP-01/.test(await toastText(page)) && toastText(page), 12000);
    pruefe(/Der Entwurf für TP-01 ist fertig/.test(hinweis || ""), `${t} gleich weiter zum nächsten Gespräch: der Entwurf wird trotzdem fertig`, hinweis || "kein Hinweis");
    await page.locator(".toast .knopf", { hasText: "Ansehen" }).click();
    await page.waitForSelector(".karte-entwurf", { timeout: 6000 });
    pruefe(!/Abgebrochen/.test(await page.locator("#nachrichten").innerText()), `${t} im alten Gespräch steht der Entwurf, nicht „Abgebrochen“`);
    return h;
  },
  async 13(b, motor, t) {
    const h = await handy(b, motor, { vorher: () => { try { Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true }); } catch { /* egal */ } } });
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await h.ctx.setOffline(true);
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte", { timeout: 6000 });
    pruefe(/Bitte lass Puls so lange offen/.test(await page.locator(".aufnahme-karte").innerText()), `${t} speichert der Browser nichts, sagt die Karte es ehrlich`, (await page.locator(".aufnahme-karte").innerText()).replace(/\n/g, " / "));
    await h.ctx.setOffline(false);
    pruefe(await bis(async () => (await diktate(page)).length === 1, 15000), `${t} gesendet wird trotzdem`);
    return h;
  },
  async 14(b, motor, t) {
    const h = await handy(b, motor);
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await h.ctx.setOffline(true);
    const wegziehen = async () => { await druecken(page); await warte(1500); const k = await page.locator("#mikro").boundingBox(); await page.mouse.move(k.x - 60, k.y - 60, { steps: 4 }); await page.mouse.move(k.x - 160, k.y - 160, { steps: 6 }); await page.mouse.up(); };
    await wegziehen();
    await page.locator(".toast .knopf", { hasText: "Rückgängig" }).click();
    await page.waitForSelector(".aufnahme-karte", { timeout: 6000 });
    pruefe((await geraet(page)).eintraege === 1, `${t} „Rückgängig“ ohne Netz: die Aufnahme liegt sicher auf dem Gerät`);
    await h.ctx.setOffline(false);
    pruefe(await bis(async () => (await diktate(page)).length === 1, 15000), `${t} und geht von selbst raus`);
    await page.waitForSelector(".karte-entwurf", { timeout: 15000 });
    await diktatModus(page);
    await wegziehen();
    await page.reload();
    await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    pruefe(await bis(() => leer(page), 60000), `${t} verworfen bleibt verworfen: ohne „Rückgängig“ ist sie nach dem Neuladen weg`);
    pruefe(h.zaehler.erkannt === 1, `${t} gesendet wurde nur die zurückgeholte (${h.zaehler.erkannt})`);
    return h;
  },
  async 15(b, motor, t) {
    const h = await handy(b, motor, { umleiten: true });
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    let mal = 0;
    await page.route("**/api/transkribieren", (route) => { mal += 1; return mal === 1 ? route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ fehler: "Die Spracherkennung ist gerade nicht erreichbar." }) }) : route.continue(); });
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte", { timeout: 8000 });
    const karte = await page.locator(".aufnahme-karte").innerText();
    pruefe(/nicht erreichbar/.test(karte) && /noch da/.test(karte) && /von selbst/.test(karte), `${t} Server gestört: Grund, „noch da“ und dass Puls es selbst wieder versucht`, karte.replace(/\n/g, " / "));
    pruefe(await bis(async () => (await diktate(page)).length === 1, 45000), `${t} ohne Zutun kommt sie an (${mal} Versuche)`);
    return h;
  },
  async 16(b, motor, t) {
    const h = await handy(b, motor);
    const page = await h.oeffnen("/?demo=1#/");
    await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 15000 });
    await diktatModus(page);
    await h.ctx.setOffline(true);
    await aufnehmen(page);
    await page.waitForSelector(".karte-entwurf", { timeout: 15000 });
    pruefe((await page.locator(".aufnahme-karte").count()) === 0 && !/Netz|wartet/.test(await fuss(page)), `${t} die Demo braucht kein Netz und nichts wartet`, await fuss(page));
    pruefe(await bis(() => leer(page, "puls-demo-warteschlange")), `${t} auch dort bleibt nichts liegen`);
    await h.ctx.setOffline(false);
    return h;
  },
  async 17(b, motor, t) {
    const h = await handy(b, motor);
    const a = await h.oeffnen();
    await anmelden(a);
    const c = await h.oeffnen();
    await c.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    await diktatModus(c);
    await h.ctx.setOffline(true);
    await aufnehmen(c);
    await c.waitForSelector(".aufnahme-karte", { timeout: 6000 });
    const satz = await abmelden(a, { gespraecheBehalten: true });
    pruefe(/Eine Aufnahme ist noch nicht gesendet und geht verloren/.test(satz), `${t} Fenster A kündigt an, dass die Aufnahme aus Fenster B verloren geht`, satz);
    pruefe(await leer(a), `${t} danach liegt sie nicht mehr auf dem Gerät`);
    await h.ctx.setOffline(false);
    await warte(3500);
    pruefe(h.zaehler.erkannt === 0, `${t} Netz wieder da: Fenster B schickt sie nicht doch noch (${h.zaehler.erkannt})`);
    pruefe(await bis(async () => /nicht mehr auf dem Gerät/.test(await c.locator(".aufnahme-karte").innerText()), 5000), `${t} Fenster B sagt, dass sie weg ist`, (await c.locator(".aufnahme-karte").innerText()).replace(/\n/g, " / "));
    // Fenster B ist noch offen: Was hier jetzt entsteht, bleibt nur im Fenster
    await diktatModus(c);
    await h.ctx.setOffline(true);
    await aufnehmen(c);
    await bis(async () => (await c.locator(".aufnahme-karte").count()) === 2, 6000);
    const karte = await c.locator(".aufnahme-karte").last().innerText();
    pruefe(await leer(c), `${t} ein neues Diktat in Fenster B liegt nicht auf dem Gerät`, JSON.stringify(await geraet(c)));
    pruefe(/Bitte lass Puls so lange offen/.test(karte), `${t} und die Karte sagt es`, karte.replace(/\n/g, " / "));
    await h.ctx.setOffline(false);
    pruefe(await bis(async () => (await diktate(c)).length === 1, 15000), `${t} gesendet wird es trotzdem`);
    pruefe(await leer(c), `${t} auch danach ist das Gerät leer`);
    return h;
  },
  async 18(b, motor, t) {
    const h = await handy(b, motor, { umleiten: true, vorher: vollWenn("voll", "eintraege") });
    let page = await h.oeffnen();
    await anmelden(page);
    let gestoert = true;
    let versuche = 0;
    await h.ctx.route("**/api/transkribieren", (route) => { versuche += 1; return gestoert ? route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ fehler: "Die Spracherkennung ist gerade nicht erreichbar." }) }) : route.continue(); });
    await diktatModus(page);
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte", { timeout: 8000 });
    await page.evaluate(() => localStorage.setItem("voll", "1"));
    await page.close();
    page = await h.oeffnen();
    await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    pruefe(/1 Diktat wartet/.test((await bis(async () => /wartet/.test(await fuss(page)) && fuss(page), 8000)) || ""), `${t} Speicher beim Start voll: Das wartende Diktat ist trotzdem zu sehen`, await fuss(page));
    const satz = await abmelden(page);
    pruefe(/Eine Aufnahme ist noch nicht gesendet und geht verloren/.test(satz), `${t} die Rückfrage beim Abmelden kennt es`, satz);
    pruefe(await leer(page), `${t} abgemeldet → gelöscht, auch bei vollem Speicher`, JSON.stringify(await geraet(page)));
    gestoert = false;
    const bisher = versuche;
    await page.evaluate(() => localStorage.setItem("voll", "0"));
    await anmelden(page);
    await warte(2500);
    pruefe(versuche === bisher, `${t} nach der nächsten Anmeldung geht nichts mehr raus (${versuche - bisher})`);
    return h;
  },
  async 19(b, motor, t) {
    const h = await handy(b, motor, { umleiten: true });
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    let mal = 0;
    await page.route("**/api/transkribieren", (route) => { mal += 1; return mal === 1 ? route.fulfill({ status: 200, contentType: "application/json", body: '{"text":"Patientin klagt ü' }) : route.continue(); });
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte", { timeout: 8000 });
    pruefe((await geraet(page)).eintraege === 1 && !/nichts verstanden/.test(await page.locator("#nachrichten").innerText()), `${t} abgerissene Antwort: Die Aufnahme bleibt liegen, niemand behauptet „nichts verstanden“`);
    pruefe(await bis(async () => (await diktate(page)).length === 1, 45000), `${t} beim nächsten Versuch kommt sie an (${mal} Versuche)`);
    pruefe(await bis(() => leer(page)), `${t} und ist dann vom Gerät weg`);
    return h;
  },
  async 20(b, motor, t) {
    const h = await handy(b, motor, { vorher: `localStorage.getItem("voll") === null && localStorage.setItem("voll", "1"); ${vollWenn("voll", "inhalt")}` });
    let page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await aufnehmen(page);
    await page.waitForSelector(".karte-entwurf", { timeout: 20000 });
    pruefe(await bis(async () => { const l = await inhalt(page); return l.length === 1 && l[0].abgegeben && /Demo ohne/.test(l[0].text || ""); }, 6000), `${t} Gespräch nicht zu sichern: Der erkannte Text bleibt gesichert`, JSON.stringify((await inhalt(page)).map((e) => ({ zustand: e.zustand, abgegeben: e.abgegeben }))));
    pruefe((await geraet(page)).stuecke === 0 && !/wartet/.test(await fuss(page)), `${t} der Ton ist weg, und niemand sagt „wartet“`, await fuss(page));
    await page.evaluate(() => localStorage.setItem("voll", "0"));
    await page.close();
    page = await h.oeffnen();
    await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    pruefe(await bis(async () => (await gespeicherteDiktate(page)).length === 1, 12000), `${t} nach dem Neustart steht das Diktat im gespeicherten Gespräch`);
    pruefe(await bis(() => leer(page)), `${t} und erst dann ist der Eintrag weg`, JSON.stringify(await geraet(page)));
    await page.locator(".toast .knopf", { hasText: "Ansehen" }).click({ timeout: 8000 });
    await page.waitForSelector(".karte-entwurf", { timeout: 15000 });
    pruefe((await diktate(page)).length === 1 && h.zaehler.erkannt === 1, `${t} „Ansehen“ führt zum Entwurf; der Ton ging nur einmal raus (${h.zaehler.erkannt})`);
    return h;
  },
  async 21(b, motor, t) {
    // genau das dritte Stück lässt sich nicht schreiben („Speicher kurz voll“) – der Rest danach wieder
    const h = await handy(b, motor, { vorher: () => {
      const alt = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v, ...r) { const x = alt.call(this, v, ...r); if (this.name === "stuecke" && v && v.nr === 2) { const tx = this.transaction; Promise.resolve().then(() => tx.abort()); } return x; };
    } });
    let page = await h.oeffnen();
    await anmelden(page);
    await huelleBereit(page);
    await diktatModus(page);
    await h.ctx.setOffline(true);
    await aufnehmen(page, 3700);
    await page.waitForSelector(".aufnahme-karte", { timeout: 8000 });
    pruefe(/Bitte lass Puls so lange offen/.test(await page.locator(".aufnahme-karte").innerText()), `${t} ein Stück fehlt auf dem Gerät: Die Karte sagt, dass Puls offen bleiben soll`);
    await page.locator('[data-aktion="aufnahme-verwerfen"]').click();
    await page.locator("#dialog-frage[open] #frage-ja").click();
    pruefe(await bis(() => leer(page), 6000), `${t} „Verwerfen“ löscht auch den angefangenen Teil vom Gerät`, JSON.stringify(await geraet(page)));
    await h.ctx.setOffline(false);
    await diktatModus(page);
    await aufnehmen(page, 3700);
    await page.waitForSelector(".karte-entwurf", { timeout: 20000 });
    pruefe(await bis(() => leer(page), 6000), `${t} angekommen: Auch dann bleibt nichts liegen`, JSON.stringify(await geraet(page)));
    await page.close();
    await warte(500);
    page = await h.oeffnen();
    await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    await warte(2500);
    pruefe(h.zaehler.erkannt === 1, `${t} nach dem Neustart wird nichts noch einmal gesendet (${h.zaehler.erkannt})`);
    return h;
  },
  async 22(b, motor, t) {
    const h = await handy(b, motor);
    const page = await h.oeffnen();
    await anmelden(page);
    await page.locator('[data-schnell="heute"]:visible').first().click();
    await page.waitForFunction(() => /#\/gespraech\//.test(location.hash), null, { timeout: 8000 });
    await bis(() => page.evaluate(() => !document.querySelector(".nachricht.laeuft, .nachricht .denkt")), 8000);
    const erstes = await page.evaluate(() => location.hash.split("/").pop());
    await page.locator("#kopf-neu:visible, #seite-neu:visible").first().click();
    await diktatModus(page);
    await druecken(page);
    await warte(1200);
    await page.evaluate(() => history.back()); // Zurück-Geste, während der Daumen noch hält
    await page.waitForFunction((id) => location.hash.endsWith(id), erstes, { timeout: 6000 });
    await warte(700);
    await page.mouse.up();
    const d = await bis(async () => { const l = await gespeicherteDiktate(page); return l.length ? l : null; }, 15000) || [];
    pruefe(d.length === 1 && d[0].gespraech !== erstes && d[0].art === "diktat" && d[0].kuerzel === "TP-01", `${t} das Diktat steht in seinem Gespräch und beim richtigen Patienten`, JSON.stringify(d));
    return h;
  },
  async 23(b, motor, t) {
    const h = await handy(b, motor, { vorher: uhrVerstellbar });
    let page = await h.oeffnen();
    await anmelden(page);
    await huelleBereit(page);
    await page.locator('[data-schnell="heute"]:visible').first().click();
    await page.waitForFunction(() => /#\/gespraech\//.test(location.hash), null, { timeout: 8000 });
    await page.evaluate(() => localStorage.setItem("versatz", String(86400000))); // geht einen Tag vor
    await page.click("#kopf-menue");
    await page.waitForSelector("#schublade[open]");
    await page.click('#schublade [data-gespraeche="alle-loeschen"]');
    await page.click("#dialog-frage[open] #frage-ja");
    await bis(async () => (await inhalt(page, "puls", "inhalt")).length === 0, 6000);
    await page.evaluate(() => localStorage.setItem("versatz", "0")); // wieder richtig gestellt
    if (await page.locator("#schublade[open]").count()) await page.keyboard.press("Escape");
    await page.waitForSelector("#schublade:not([open])", { state: "attached" });
    await diktatModus(page);
    await h.ctx.setOffline(true);
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte", { timeout: 8000 });
    await page.close();
    await h.ctx.setOffline(false);
    page = await h.oeffnen();
    pruefe(await bis(async () => h.zaehler.erkannt === 1 && (await gespeicherteDiktate(page)).length === 1, 15000), `${t} Uhr ging beim Löschen vor: Das spätere Diktat kommt trotzdem an (${h.zaehler.erkannt})`);
    return h;
  },
  async 24(b, motor, t) {
    const h = await handy(b, motor, { vorher: versteckbar });
    const a = await h.oeffnen();
    await anmelden(a);
    await diktatModus(a);
    await h.ctx.setOffline(true);
    await aufnehmen(a);
    await a.waitForSelector(".aufnahme-karte", { timeout: 6000 });
    const hash = await a.evaluate(() => { window.__verstecken(true); return location.hash; });
    await h.ctx.setOffline(false);
    await warte(800);
    const c = await h.oeffnen(`/${hash}`);
    await c.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    pruefe(await bis(async () => (await diktate(c)).length === 1, 12000), `${t} das sichtbare Fenster schickt, während das andere versteckt ist`);
    const zeilen = await c.evaluate(() => window.__mitschrift.filter((x) => /wird gesendet/.test(x)).length);
    pruefe(zeilen <= 1, `${t} „wird gesendet …“ erscheint dabei höchstens einmal, nichts flackert (${zeilen})`);
    await a.evaluate(() => window.__verstecken(false));
    await warte(1500);
    pruefe(h.zaehler.erkannt === 1 && await leer(c), `${t} und zwar genau einmal (${h.zaehler.erkannt})`);
    pruefe(await bis(async () => (await diktate(a)).length === 1, 6000), `${t} wieder vorn zeigt auch das andere Fenster das Diktat genau einmal`);
    return h;
  },
  async 25(b, motor, t) {
    // Das Brain lädt nach dem Neustart langsam – die gesprochene Antwort ist vorher erkannt
    const h = await handy(b, motor, { umleiten: true });
    let langsam = false;
    await h.ctx.route(/\/api\/brain/, async (route) => { if (langsam) await warte(2500); await route.continue().catch(() => {}); });
    let page = await h.oeffnen();
    await anmelden(page);
    await page.fill("#eingabe-text", "Brain füllen");
    await page.click("#senden");
    await page.waitForSelector(".modus-pill:not([hidden])", { timeout: 15000 });
    await warte(600);
    await h.ctx.setOffline(true);
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte", { timeout: 8000 });
    pruefe((await inhalt(page))[0].modus.typ === "interview", `${t} die Antwort wartet und weiß noch, zu welcher Frage sie gehört`);
    const hash = await page.evaluate(() => location.hash);
    await page.close();
    langsam = true;
    await h.ctx.setOffline(false);
    page = await h.oeffnen(`/${hash}`);
    await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    pruefe(await bis(async () => (await diktate(page)).length === 1, 15000), `${t} nach dem Neustart kommt sie an`);
    await bis(async () => /inzwischen geklärt|Übernehmen|Passt das so/.test(await page.locator("#nachrichten").innerText()), 12000);
    const text = await page.locator("#nachrichten").innerText();
    pruefe(!/inzwischen geklärt/.test(text) && /Übernehmen|Passt das so/.test(text), `${t} und landet bei ihrer Frage, nicht bei „inzwischen geklärt“`, text.replace(/\s+/g, " ").slice(-260));
    pruefe(await bis(() => leer(page)), `${t} danach liegt nichts mehr auf dem Gerät`);
    return h;
  },
  async 26(b, motor, t) {
    const h = await handy(b, motor, { vorher: uhrVerstellbar });
    const a = await h.oeffnen();
    await anmelden(a);
    // Fenster A hält die Sperre und rührt sich nicht mehr (iOS hat den Tab mitten im Senden eingefroren)
    await a.evaluate(() => { navigator.locks.request("puls-nachsenden", () => new Promise(() => {})).catch(() => {}); });
    const c = await h.oeffnen();
    await c.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    await diktatModus(c);
    await h.ctx.setOffline(true);
    await aufnehmen(c);
    await c.waitForSelector(".aufnahme-karte", { timeout: 6000 });
    await h.ctx.setOffline(false);
    await warte(3000);
    pruefe(h.zaehler.erkannt === 0 && /1 Diktat wartet/.test(await fuss(c)), `${t} die Sperre ist belegt: erst einmal warten (${h.zaehler.erkannt})`, await fuss(c));
    await c.evaluate(() => localStorage.setItem("versatz", String(200000))); // drei Minuten später
    pruefe(await bis(async () => (await diktate(c)).length === 1, 20000), `${t} nach drei Minuten ohne Lebenszeichen schickt dieses Fenster`);
    pruefe(await bis(() => leer(c)) && h.zaehler.erkannt === 1, `${t} genau einmal, danach ist das Gerät leer (${h.zaehler.erkannt})`);
    return h;
  },
  async 27(b, motor, t) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: KENNUNG.webkit, serviceWorkers: "block" });
    for (const s of [mikrofon, versteckbar, uhrVerstellbar]) await ctx.addInitScript(s);
    const zaehler = { seite: [] };
    const page = await ctx.newPage();
    page.on("pageerror", (e) => { if (!/access control checks/.test(e.message)) zaehler.seite.push(e.message); });
    await page.goto(`${basis}/`);
    await anmelden(page);
    await diktatModus(page);
    let mal = 0;
    await page.route("**/api/transkribieren", (route) => { mal += 1; if (mal > 1) return route.continue(); return undefined; }); // die erste Übertragung meldet sich nie mehr
    await aufnehmen(page);
    await bis(() => mal === 1, 6000);
    await page.evaluate(() => { window.__verstecken(true); localStorage.setItem("versatz", String(90000)); }); // eineinhalb Minuten in der Tasche
    await warte(300);
    await page.evaluate(() => window.__verstecken(false));
    pruefe(await bis(async () => (await diktate(page)).length === 1, 12000), `${t} zurück aus der Tasche: gleich neu gesendet statt auf die Zeitgrenze zu warten (${mal} Versuche)`);
    await page.waitForSelector(".karte-entwurf", { timeout: 15000 });
    pruefe(mal === 2 && await leer(page), `${t} der Entwurf ist da, auf dem Gerät liegt nichts mehr`);
    return { zaehler };
  },
  async 28(b, motor, t) {
    const h = await handy(b, motor);
    let page = await h.oeffnen();
    await anmelden(page);
    await huelleBereit(page);
    await diktatModus(page); // TP-01 kommt damit in einem Gespräch auf diesem Gerät vor
    await aufnehmen(page);
    await page.waitForSelector(".karte-entwurf", { timeout: 15000 });
    await warte(500);
    await page.close();
    await h.ctx.setOffline(true);
    page = await h.oeffnen().catch(() => null) || h.ctx.pages().at(-1); // WebKit meldet beim Start ohne Netz einen Fehler, die Seite kommt trotzdem
    await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    await page.locator('[data-schnell="diktat"]:visible').first().click();
    await page.waitForSelector("#nachrichten .hinweis-box", { timeout: 8000 });
    const karte = await page.locator("#nachrichten .hinweis-box").innerText();
    pruefe(/diktieren geht trotzdem/.test(karte) && /TP-01/.test(karte) && !/konnten nicht geladen/.test(karte), `${t} statt einer Sackgasse: diktieren geht trotzdem`, karte.replace(/\n/g, " / "));
    await page.screenshot({ path: join(aus, `${motor}-28-ohne-liste.png`) });
    await warte(550); // der Patient liegt da, wo eben „Behandlung diktieren“ war – schneller hintereinander wäre es ein Doppeltipp
    await page.locator('#nachrichten .chip[data-aktion="waehle"]', { hasText: "TP-01" }).click();
    await page.waitForSelector(".modus-pill:not([hidden])", { timeout: 6000 });
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte", { timeout: 6000 });
    pruefe(/Diktat für TP-01/.test(await page.locator(".aufnahme-karte").innerText()), `${t} das Diktat gehört zu TP-01`);
    await h.ctx.setOffline(false);
    pruefe(await bis(async () => (await page.locator(".karte-entwurf").count()) === 1, 20000), `${t} Netz da → der Entwurf entsteht`);
    pruefe(await bis(async () => (await page.locator('#nachrichten [data-aktion="neuer-patient"]').count()) === 1, 6000), `${t} und die Karte zeigt wieder die Liste vom Server`);
    return h;
  },
  async 29(b, motor, t) {
    const h = await handy(b, motor, { vorher: ["meta", "inhalt", "eintraege"].map((s) => vollWenn("voll", s)).join("; ") });
    let page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    await h.ctx.setOffline(true);
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte", { timeout: 8000 });
    await bis(async () => (await inhalt(page, "puls", "inhalt")).length === 1, 4000);
    await page.evaluate(() => localStorage.setItem("voll", "1"));
    await page.close();
    await h.ctx.setOffline(false);
    page = await h.oeffnen();
    await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    pruefe((await page.evaluate(() => new Set([...document.querySelectorAll("[data-gespraech]")].map((x) => x.dataset.gespraech)).size)) === 1, `${t} Gerät voll: Das Gespräch steht trotzdem in der Liste`);
    pruefe(await bis(() => h.zaehler.erkannt === 1, 12000), `${t} das wartende Diktat geht raus`);
    await warte(1500);
    pruefe((await geraet(page)).eintraege === 1, `${t} und bleibt auf dem Gerät, weil das Gespräch nicht zu sichern war`, JSON.stringify(await geraet(page)));
    pruefe(!/wartet/.test(await fuss(page)), `${t} angekommen heißt angekommen: Niemand sagt „wartet“`, await fuss(page));
    await page.evaluate(() => localStorage.setItem("voll", "0"));
    await page.close();
    page = await h.oeffnen();
    await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    pruefe(await bis(async () => (await gespeicherteDiktate(page)).length === 1, 15000), `${t} wieder Platz, neu geöffnet → das Diktat steht genau einmal im gespeicherten Gespräch`, JSON.stringify(await gespeicherteDiktate(page)));
    pruefe(await bis(() => leer(page), 8000), `${t} und erst dann ist der Eintrag weg`, JSON.stringify(await geraet(page)));
    return h;
  },
  async 30(b, motor, t) {
    const h = await handy(b, motor);
    const a = await h.oeffnen();
    await anmelden(a);
    const c = await h.oeffnen();
    await c.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    await diktatModus(a);
    await druecken(a);
    await warte(3400);
    const ton = await erzeugt(a);
    pruefe(h.zaehler.erkannt === 0 && (await geraet(c)).eintraege === 1, `${t} solange Fenster A aufnimmt, rührt Fenster B nichts an`);
    await a.close();
    pruefe(await bis(() => h.zaehler.erkannt === 1, 20000), `${t} Fenster A geht mitten im Diktat zu → Fenster B schickt den gesicherten Teil`, JSON.stringify(await inhalt(c)));
    pruefe(await bis(async () => (await gespeicherteDiktate(c)).length === 1 && leer(c), 12000), `${t} er steht einmal im Gespräch, die Warteschlange ist leer`, JSON.stringify(await gespeicherteDiktate(c)));
    await c.locator(".toast .knopf", { hasText: "Ansehen" }).click({ timeout: 10000 });
    await c.waitForSelector(".karte-entwurf", { timeout: 12000 });
    const [d] = await diktate(c);
    pruefe(sekunden(d) >= ton - 2.4, `${t} „Ansehen“ führt hin; angekommen sind ${sekunden(d)} s von ${ton.toFixed(1)} s`);
    // dasselbe noch einmal ohne Netz – und gleich danach abmelden
    const e = await h.oeffnen();
    await e.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    await diktatModus(e);
    await druecken(e);
    await warte(2400);
    await h.ctx.setOffline(true);
    await e.close();
    const satz = await abmelden(c, { gespraecheBehalten: true });
    pruefe(/Eine Aufnahme ist noch nicht gesendet und geht verloren/.test(satz), `${t} die Rückfrage beim Abmelden nennt auch die Aufnahme aus dem geschlossenen Fenster`, satz);
    pruefe(await leer(c), `${t} danach ist sie weg`);
    return h;
  },
  async 31(b, motor, t) {
    const h = await handy(b, motor);
    const a = await h.oeffnen();
    await anmelden(a);
    const c = await h.oeffnen();
    await c.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    await abmelden(a); // mit „Gespräche auf diesem Gerät auch löschen“
    await diktatModus(c);
    await aufnehmen(c);
    pruefe(await bis(async () => /Neue Gespräche bleiben hier nur, bis du dieses Fenster schließt/.test(await toastText(c)), 8000), `${t} Fenster B sagt, dass Neues nur hier bleibt`, await toastText(c));
    await c.waitForSelector(".karte-entwurf", { timeout: 20000 });
    await warte(800);
    const ls = await c.evaluate(() => Object.keys(localStorage).filter((k) => /gespraech\.v1|gespraeche\.v1/.test(k)));
    pruefe((await inhalt(c, "puls", "inhalt")).length === 0 && (await inhalt(c, "puls", "meta")).length === 0 && !ls.length && await leer(c), `${t} das Diktat aus Fenster B liegt nirgends auf dem Gerät`, JSON.stringify(await gespeicherteDiktate(c)));
    await c.locator("#kopf-neu:visible, #seite-neu:visible").first().click();
    await c.click("#kopf-menue");
    await c.locator("#schublade [data-gespraech] a").first().click();
    pruefe(await bis(async () => (await c.locator(".karte-entwurf").count()) === 1, 6000), `${t} im Fenster selbst ist es noch da`);
    await c.reload();
    await c.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 15000 });
    await anmelden(a);
    pruefe((await a.evaluate(() => document.querySelectorAll("[data-gespraech]").length)) === 0, `${t} wer sich danach anmeldet, findet nichts davon`);
    return h;
  },
  async 32(b, motor, t) {
    const h = await handy(b, motor, { umleiten: true, vorher: `localStorage.getItem("voll") === null && localStorage.setItem("voll", "1"); ${vollWenn("voll", "inhalt")}` });
    let page = await h.oeffnen();
    await anmelden(page);
    let ablehnen = true;
    await h.ctx.route("**/api/transkribieren", (route) => (ablehnen ? route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ fehler: "Diese Aufnahme lässt sich nicht lesen." }) }) : route.continue()));
    await diktatModus(page);
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte", { timeout: 8000 });
    pruefe(await bis(async () => { const l = await inhalt(page); return l.length === 1 && l[0].zustand === "fest" && l[0].karte; }, 6000), `${t} abgelehnt: Die Aufnahme bleibt liegen, bis jemand entscheidet`, JSON.stringify(await inhalt(page)));
    await page.evaluate(() => localStorage.setItem("voll", "0"));
    await page.close();
    ablehnen = false;
    page = await h.oeffnen();
    await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
    await page.click("#kopf-menue");
    await page.locator("#schublade [data-gespraech] a").first().click({ timeout: 6000 });
    await page.waitForSelector(".aufnahme-karte", { timeout: 6000 });
    pruefe(true, `${t} neu geöffnet: Die Karte ist wieder da, obwohl das Gespräch nie gesichert war`);
    await page.locator('.aufnahme-karte [data-aktion="aufnahme-senden"]').click();
    pruefe(await bis(async () => (await page.locator(".karte-entwurf").count()) === 1, 15000), `${t} „Nochmal senden“ bringt sie ins Gespräch`);
    pruefe(await bis(() => leer(page), 6000), `${t} und dann ist sie vom Gerät weg`);
    return h;
  },

  async 33(b, motor, t) {
    const h = await handy(b, motor, { umleiten: true });
    const page = await h.oeffnen();
    await anmelden(page);
    await diktatModus(page);
    let tot = true, gefragt = 0;
    await h.ctx.route("**/api/**", (route) => { if (/\/api\/status/.test(route.request().url())) gefragt += 1; return tot ? route.abort("failed") : route.continue(); });
    await aufnehmen(page);
    await page.waitForSelector(".aufnahme-karte", { timeout: 8000 });
    // Puls fragt selbst nach, in wachsendem Abstand (3, 6, 12 … s) – nach der zweiten Nachfrage dauert es also noch
    await bis(() => gefragt >= 2, 20000);
    pruefe(await page.evaluate(() => navigator.onLine) && gefragt === 2, `${t} der Browser hält sich für verbunden, Puls fragt trotzdem nach (${gefragt}×)`);
    await warte(2700);
    tot = false;
    const los = Date.now();
    await page.touchscreen.tap(195, 420);
    const da = await bis(async () => (await diktate(page)).length === 1, 4500);
    pruefe(da, `${t} Netz wieder da, jemand tippt auf den Bildschirm: Das Diktat geht sofort raus, nicht erst bei der nächsten Nachfrage`, `${Date.now() - los} ms`);
    pruefe(await bis(() => leer(page), 8000) && h.zaehler.erkannt === 1, `${t} genau einmal gesendet, danach vom Gerät weg (${h.zaehler.erkannt})`);
    return h;
  },
};

for (const motor of MOTOREN) {
  // Die Fälle hängen nicht voneinander ab (eigener Speicher je Fall) – drei nebeneinander, jede Spur mit eigenem Browser:
  // Erzeugen drei Seiten desselben WebKit zugleich Ton, bleibt bei einer davon der Rekorder stehen
  const offen = Object.keys(FAELLE).filter((k) => NUR.has(k));
  const laufen = async () => {
    const browser = schonGesehen(await pw[motor].launch());
    for (let k = offen.shift(); k; k = offen.shift()) {
      const t = `${motor} ${k}`;
      let h = null;
      try {
        h = await FAELLE[k](browser, motor, t);
        pruefe(h.zaehler.seite.length === 0, `${t} keine Skriptfehler`, h.zaehler.seite.join(" · "));
      } catch (e) {
        pruefe(false, `${t}: abgebrochen`, String(e.message || e).split("\n").slice(0, 3).join(" "));
        for (const ctx of browser.contexts()) console.log(`      ${await lage(ctx)}`);
      }
      for (const ctx of browser.contexts()) await ctx.close().catch(() => {});
    }
    await browser.close();
  };
  await Promise.all([laufen(), laufen(), laufen()]);
}
console.log(`\n${n - fehler.length}/${n} gut${fehler.length ? ` · ${fehler.length} rot:\n  ${fehler.join("\n  ")}` : ""}`);
process.exit(fehler.length ? 1 : 0);
