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
const NUR = new Set(liste("PULS_NUR", "1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16"));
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
    await page.click("#test-badge");
    await page.click("#info-abmelden");
    await page.waitForSelector("#dialog-frage[open]");
    const satz = await page.locator("#dialog-frage").innerText();
    pruefe(/Eine Aufnahme ist noch nicht gesendet und geht verloren/.test(satz), `${t} die Rückfrage sagt, dass eine Aufnahme verloren geht`, satz.replace(/\n/g, " "));
    await page.click("#frage-ja");
    await page.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 25000 });
    pruefe(await leer(page), `${t} abgemeldet → vom Gerät gelöscht (ohne Häkchen)`, JSON.stringify(await geraet(page)));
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
