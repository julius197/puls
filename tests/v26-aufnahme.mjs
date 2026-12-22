// v2.6 – Aufnahme-Knopf (Push-to-Talk): Nach dem Loslassen stoppt die Aufnahme IMMER – Regressionstest für Philipps
// Fehler „Nach dem Loslassen läuft die Aufnahme weiter und lässt sich nicht stoppen“ (gemeldet 12.11. und 09.12.2026).
//
// Ursache (v2.5): Kam das Loslassen nicht als pointerup/pointercancel beim Mikrofon an (Freigabe-Abfrage, App-Wechsel,
// Mitteilungen/Kontrollzentrum, verlorene Zeigerbindung), blieb der Finger gemerkt – die Aufnahme lief bis 5 Minuten
// weiter, und jeder neue Druck aufs Mikrofon wurde ignoriert. Nach der Freigabe-Abfrage startete sie sogar ohne Finger.
//
// Mikrofon, Rekorder und Audio sind Attrappen (deterministisch, stumm, ohne Gerät): getUserMedia liefert nach einer
// einstellbaren Zeit einen Schein-Strom, MediaRecorder zählt start/stop, AudioContext liefert Pegel und eine leere WAV.
// Eingaben: echte Maus (beide Motoren), echte Berührung per CDP (nur Chromium) und nachgestellte Zeiger-Ereignisse
// (beide Motoren) – so lassen sich genau die Ereignisfolgen der Randfälle erzeugen, die ein Handy liefert.
//
// Fälle je Motor (Chromium = installiertes Chrome, WebKit) × Gerät (Handy 390 px mit Touch, Laptop 1440 px mit Maus)
// × Modus (Gespräch, Diktat):
//   A  normal halten und loslassen → Aufnahme stoppt und wird gesendet (Blase „Gesprochen“ bzw. „Diktat“)
//   B  außerhalb des Knopfs loslassen · C  wegziehen = verwerfen · D  pointercancel (Scrollgeste) · E  Kontextmenü
//   F  Loslassen geht verloren, erneut aufs Mikrofon tippen → stoppt               (v2.5: rot – Druck ignoriert)
//   G  pointerup kommt woanders an (ohne Zeigerbindung)                             (v2.5: rot)
//   H  Zeigerbindung verloren (lostpointercapture ohne pointerup)                   (v2.5: rot)
//   I  Freigabe-Abfrage: Fenster verliert den Fokus, Loslassen kommt nie an         (v2.5: rot – startet danach)
//   J  Freigabe-Abfrage ohne Fokusverlust: Aufnahme startet, Tippen beendet sie     (v2.5: rot)
//   K  App-Wechsel beim Halten, danach neue Aufnahme                                (v2.5: rot – Knopf gesperrt)
//   L  Fenster verliert beim Halten den Fokus (Mitteilung, Kontrollzentrum)          (v2.5: rot)
//   M  Not-Aus „Stopp“ sichtbar und wirksam                                         (v2.5: rot – gibt es nicht)
//   N  Tastatur: Leertaste halten/loslassen; Fokus wandert weg                      (v2.5: Fokus-Fall rot)
//   O  Rekorder geht still aus (kein stop-Ereignis) → Loslassen räumt auf           (v2.5: rot – hängt)
//   P  Textfeld hatte den Fokus (Tastatur offen), dann Mikrofon halten
//   Q  stop-Ereignis kommt nie → Wächter schließt nach 4 s ab
//   R  Losgelassen, bevor das Mikrofon bereit ist (langsam, antwortet nie, Ton-Prüfung hängt): Puls sagt, dass nichts
//      aufgenommen ist, statt zu schweigen                                          (v2.11: rot – schweigt)
// Aufruf: PLAYWRIGHT_MODUL=…/playwright-core/index.mjs node tests/v26-aufnahme.mjs [basis-url] [screenshot-ordner]
//   Eingrenzen: PULS_MOTOREN=chromium,webkit  PULS_GERAETE=handy,laptop  PULS_FAELLE=A,F,…  PULS_MODI=gespraech,diktat
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { zielPruefen } from "./ziel.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = resolve(fileURLToPath(new URL("..", import.meta.url)));
const [, , basis = "http://localhost:8788", aus = join(WURZEL, "screenshots", "v26")] = process.argv;
if (/puls\.automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
await mkdir(aus, { recursive: true });
const liste = (name, standard) => (process.env[name] || standard).split(",").map((s) => s.trim()).filter(Boolean);
const MOTOREN = liste("PULS_MOTOREN", "chromium,webkit");
const GERAETE = liste("PULS_GERAETE", "handy,laptop");
const FAELLE = new Set(liste("PULS_FAELLE", "A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R"));
const MODI = liste("PULS_MODI", "gespraech,diktat");
const fehler = []; let n = 0;
const pruefe = (ok, t) => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function sicher(name, f) { try { await f(); } catch (e) { pruefe(false, `${name}: abgebrochen – ${String(e.message || e).split("\n")[0]}`); } }

// ---------- Attrappen: Mikrofon, Rekorder, Audio, Sprachausgabe (vor jedem Seitenskript) ----------
function attrappen() {
  const w = window;
  Object.assign(w, { __gum: 0, __recStarts: 0, __recStopps: 0, __trackStopps: 0, __offen: 0, __pegel: 0, __mikroMs: 40, __abfrageBlur: false, __stoppNie: false, __stillAus: false });
  try { Object.defineProperty(w, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {}, speaking: false }, configurable: true }); } catch { /* egal */ }
  const holen = () => new Promise((ok) => {
    w.__gum++;
    if (w.__abfrageBlur) setTimeout(() => w.dispatchEvent(new Event("blur")), 60); // Abfrage nimmt dem Fenster den Fokus
    setTimeout(() => {
      w.__offen++;
      const spur = { kind: "audio", readyState: "live", onended: null, stop() { if (this.readyState !== "ended") { this.readyState = "ended"; w.__trackStopps++; w.__offen--; } } };
      ok({ getTracks: () => [spur], getAudioTracks: () => [spur] });
    }, w.__mikroMs);
  });
  if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: {}, configurable: true });
  // WebKit ersetzt das mediaDevices-Objekt nach dem Laden des Dokuments – darum am Prototyp ersetzen (gilt für jedes Objekt)
  if (typeof MediaDevices !== "undefined") Object.defineProperty(MediaDevices.prototype, "getUserMedia", { value: holen, configurable: true, writable: true });
  else navigator.mediaDevices.getUserMedia = holen;
  if (navigator.mediaDevices.getUserMedia !== holen) throw new Error("Attrappe getUserMedia greift nicht");
  class Rekorder {
    constructor() { this.state = "inactive"; this.mimeType = "audio/webm"; this.ondataavailable = null; this.onstop = null; this.onerror = null; w.__rec = this; }
    static isTypeSupported(m) { return /webm|mp4/.test(m); }
    start() { this.state = "recording"; w.__recStarts++; if (w.__stillAus) setTimeout(() => { this.state = "inactive"; }, 300); }
    stop() {
      w.__recStopps++;
      if (w.__stoppNie || this.state === "inactive") return;
      this.state = "inactive";
      setTimeout(() => { if (this.ondataavailable) this.ondataavailable({ data: new Blob([new Uint8Array(3000)], { type: this.mimeType }) }); if (this.onstop) this.onstop(); }, 15);
    }
  }
  w.MediaRecorder = Rekorder;
  class Audio {
    constructor() { this.state = w.__tonHaengt ? "suspended" : "running"; }
    resume() { return w.__tonHaengt ? new Promise(() => {}) : Promise.resolve(); }
    close() { this.state = "closed"; return Promise.resolve(); }
    createAnalyser() { return { fftSize: 512, smoothingTimeConstant: 0, getByteTimeDomainData(d) { for (let i = 0; i < d.length; i++) d[i] = 128 + Math.round(Math.sin(i / 2) * w.__pegel * 120); } }; }
    createMediaStreamSource() { return { connect() {} }; }
    decodeAudioData(_p, ok) { const b = { length: 16000, numberOfChannels: 1, sampleRate: 16000, getChannelData: () => new Float32Array(16000) }; if (ok) ok(b); return Promise.resolve(b); }
  }
  w.AudioContext = Audio;
  w.webkitAudioContext = Audio;
}

// ---------- Hilfen ----------
async function seiteOeffnen(browser, geraet) {
  const handy = geraet === "handy";
  // Handy: WebKit als iPhone-Safari, Chromium als Android-Chrome (Kennung) – so laufen auch die Gerätezweige der App
  const kennung = !handy ? undefined : browser.browserType().name() === "webkit"
    ? "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1"
    : "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";
  const ctx = await browser.newContext({ viewport: handy ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: handy ? 2 : 1, isMobile: handy, hasTouch: handy, ...(kennung ? { userAgent: kennung } : {}) });
  await ctx.addInitScript(attrappen);
  const page = await ctx.newPage();
  const fehlerSeite = [];
  page.on("pageerror", (e) => fehlerSeite.push(e.message));
  await page.goto(`${basis}/?demo=1#/`);
  await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
  return { ctx, page, fehlerSeite };
}
async function diktatModus(page) {
  await page.click('.vorschlag[data-schnell="diktat"]');
  await page.locator('[data-aktion="waehle"]:has-text("TP-01")').last().click();
  await page.waitForSelector("#modus-pill:not([hidden])");
  await warte(200);
}
const zustand = (page) => page.evaluate(() => ({
  nimmtAuf: document.querySelector("#eingabe").classList.contains("nimmt-auf"),
  erkennt: document.querySelector("#eingabe").classList.contains("erkennt"),
  rec: window.__rec ? window.__rec.state : "keiner",
  starts: window.__recStarts, stopps: window.__recStopps, offen: window.__offen, gum: window.__gum,
  fuss: (document.querySelector(".eingabe-fuss") || {}).textContent || "",
  notaus: (() => { const b = document.querySelector("#notaus"); return Boolean(b && b.getClientRects().length && getComputedStyle(b).visibility !== "hidden"); })(),
  mikroAus: document.querySelector("#mikro").disabled,
}));
async function bisAufnahme(page, ms = 4000) {
  await page.waitForFunction(() => document.querySelector("#eingabe").classList.contains("nimmt-auf") && window.__rec && window.__rec.state === "recording", null, { timeout: ms });
}
/** Aufnahme beendet: keine Anzeige „nimmt auf“, Rekorder aus, Mikrofon wieder frei (Spur gestoppt). */
async function gestoppt(page, ms = 1500) {
  try {
    await page.waitForFunction(() => !document.querySelector("#eingabe").classList.contains("nimmt-auf") && (!window.__rec || window.__rec.state === "inactive") && window.__offen === 0, null, { timeout: ms });
    return true;
  } catch { return false; }
}
/** Ruhe: nichts nimmt auf, nichts erkennt, Puls antwortet nicht mehr – Mikrofon wieder bedienbar. */
async function ruhe(page, ms = 15000) {
  await page.waitForFunction(() => {
    const e = document.querySelector("#eingabe");
    return !e.classList.contains("nimmt-auf") && !e.classList.contains("erkennt") && !document.querySelector("#senden.stoppt") && !document.querySelector("#mikro").disabled;
  }, null, { timeout: ms });
  await warte(150);
}
const mitte = async (page, sel = "#mikro") => { const k = await page.locator(sel).boundingBox(); return { x: k.x + k.width / 2, y: k.y + k.height / 2 }; };
/** Nachgestellte Zeiger-Ereignisse (wie ein Handy sie liefert), Ziel per Selektor oder Dokument. */
const zeigerEreignis = (page, typ, { id, sel = "#mikro", x, y, art = "touch" }) => page.evaluate(([t, i, s, px, py, a]) => {
  const ziel = s === "body" ? document.body : s === "window" ? window : document.querySelector(s);
  const k = s === "body" || s === "window" ? { left: px ?? 10, top: py ?? 10, width: 0, height: 0 } : ziel.getBoundingClientRect();
  const ev = new PointerEvent(t, { pointerId: i, pointerType: a, isPrimary: true, bubbles: true, cancelable: true, composed: true, button: t === "pointermove" ? -1 : 0, buttons: t === "pointerup" || t === "pointercancel" || t === "lostpointercapture" ? 0 : 1, clientX: px ?? k.left + k.width / 2, clientY: py ?? k.top + k.height / 2 });
  ziel.dispatchEvent(ev);
}, [typ, id, sel, x, y, art]);
const gesendet = (page, kopf) => page.waitForFunction((k) => [...document.querySelectorAll(".von-nutzer .blase-kopf")].some((b) => b.textContent.includes(k)), kopf, { timeout: 15000 }).then(() => true).catch(() => false);
let bildNr = 0;
async function bild(page, name) { bildNr++; await page.screenshot({ path: join(aus, `${String(bildNr).padStart(2, "0")}-${name}.png`) }); }

// ---------- Fälle ----------
async function fall(motor, browser, geraet, modus, buchstabe, titel, f) {
  if (!FAELLE.has(buchstabe)) return;
  const name = `${motor}/${geraet}/${modus} ${buchstabe} ${titel}`;
  let offen;
  try { offen = await seiteOeffnen(browser, geraet); } catch (e) { pruefe(false, `${name}: Seite lädt nicht – ${String(e.message || e).split("\n")[0]}`); return; }
  const { ctx, page, fehlerSeite } = offen;
  try {
    if (modus === "diktat") await diktatModus(page);
    await sicher(name, () => f(page, name, ctx));
    pruefe(!fehlerSeite.length, `${name}: keine Skriptfehler${fehlerSeite.length ? ` (${fehlerSeite.join(" | ")})` : ""}`);
  } finally { await ctx.close(); }
}

async function alleFaelle(motor, browser, geraet, modus) {
  const handy = geraet === "handy";
  const blase = modus === "diktat" ? "Diktat" : "Gesprochen";
  const F = (b, t, f) => fall(motor, browser, geraet, modus, b, t, f);

  await F("A", "normal halten und loslassen", async (page, name, ctx) => {
    await page.evaluate(() => { window.__pegel = 0.5; });
    const p = await mitte(page);
    if (handy && motor === "chromium") {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
      await bisAufnahme(page);
      await warte(1200);
      if (modus === "gespraech" && geraet === "handy") await bild(page, `${motor}-handy-aufnahme-mit-notaus`);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else if (handy) {
      await zeigerEreignis(page, "pointerdown", { id: 5 });
      await bisAufnahme(page);
      await warte(1200);
      if (modus === "gespraech") await bild(page, `${motor}-handy-aufnahme-mit-notaus`);
      await zeigerEreignis(page, "pointerup", { id: 5 });
    } else {
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      await bisAufnahme(page);
      await warte(1200);
      if (modus === "gespraech") await bild(page, `${motor}-laptop-aufnahme-mit-notaus`);
      await page.mouse.up();
    }
    pruefe(await gestoppt(page), `${name}: stoppt sofort nach dem Loslassen`);
    pruefe(await gesendet(page, blase), `${name}: Aufnahme wird gesendet (Blase „${blase}“)`);
    await ruhe(page);
  });

  await F("B", "außerhalb des Knopfs loslassen", async (page, name, ctx) => {
    const p = await mitte(page);
    if (handy && motor === "chromium") {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
      await bisAufnahme(page);
      await warte(900);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: p.x - 60, y: p.y - 80, id: 1 }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else if (handy) {
      await zeigerEreignis(page, "pointerdown", { id: 6 });
      await bisAufnahme(page);
      await warte(900);
      await zeigerEreignis(page, "pointerup", { id: 6, sel: "body", x: p.x - 60, y: p.y - 80 });
    } else {
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      await bisAufnahme(page);
      await warte(900);
      await page.mouse.move(p.x - 70, p.y - 90, { steps: 4 });
      await page.mouse.up();
    }
    pruefe(await gestoppt(page), `${name}: stoppt`);
    await ruhe(page);
  });

  await F("C", "wegziehen = verwerfen", async (page, name, ctx) => {
    const p = await mitte(page);
    if (handy && motor === "chromium") {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
      await bisAufnahme(page);
      await warte(900);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: p.x - 200, y: p.y - 10, id: 1 }] });
      await warte(100);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else if (handy) {
      await zeigerEreignis(page, "pointerdown", { id: 7 });
      await bisAufnahme(page);
      await warte(900);
      await zeigerEreignis(page, "pointermove", { id: 7, x: p.x - 200, y: p.y - 10 });
      await zeigerEreignis(page, "pointerup", { id: 7, sel: "body", x: p.x - 200, y: p.y - 10 });
    } else {
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      await bisAufnahme(page);
      await warte(900);
      await page.mouse.move(p.x - 220, p.y - 10, { steps: 5 });
      await page.mouse.up();
    }
    pruefe(await gestoppt(page), `${name}: stoppt`);
    const verworfen = await page.waitForFunction(() => /Aufnahme verworfen/.test(document.body.textContent), null, { timeout: 3000 }).then(() => true).catch(() => false);
    const blasen = await page.evaluate(() => document.querySelectorAll(".von-nutzer").length);
    pruefe(verworfen && blasen === 0, `${name}: wird verworfen (mit „Rückgängig“), nichts gesendet`);
    await ruhe(page);
  });

  await F("D", "pointercancel (Scrollgeste, System)", async (page, name, ctx) => {
    if (handy && motor === "chromium") {
      const p = await mitte(page);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
      await bisAufnahme(page);
      await warte(900);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    } else {
      await zeigerEreignis(page, "pointerdown", { id: 8, art: handy ? "touch" : "mouse" });
      await bisAufnahme(page);
      await warte(900);
      await zeigerEreignis(page, "pointercancel", { id: 8, art: handy ? "touch" : "mouse" });
    }
    pruefe(await gestoppt(page), `${name}: stoppt`);
    await ruhe(page);
  });

  await F("E", "Kontextmenü (langes Drücken) unterbricht nicht", async (page, name) => {
    await zeigerEreignis(page, "pointerdown", { id: 9 });
    await bisAufnahme(page);
    const abgebrochen = await page.evaluate(() => !document.querySelector("#mikro").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
    await warte(400);
    const s = await zustand(page);
    pruefe(abgebrochen && s.nimmtAuf && s.rec === "recording", `${name}: Kontextmenü unterdrückt, Aufnahme läuft weiter`);
    await zeigerEreignis(page, "pointerup", { id: 9 });
    pruefe(await gestoppt(page), `${name}: Loslassen stoppt`);
    await ruhe(page);
  });

  await F("F", "Loslassen verloren, erneut tippen", async (page, name) => {
    await zeigerEreignis(page, "pointerdown", { id: 11 });
    await bisAufnahme(page);
    await warte(900); // … das Loslassen von Finger 11 erreicht die Seite nie
    await zeigerEreignis(page, "pointerdown", { id: 12 });
    await zeigerEreignis(page, "pointerup", { id: 12 });
    pruefe(await gestoppt(page), `${name}: erneutes Tippen beendet die Aufnahme`);
    await ruhe(page);
    const vorher = (await zustand(page)).starts;
    await zeigerEreignis(page, "pointerdown", { id: 13 });
    const neu = await bisAufnahme(page, 3000).then(() => true).catch(() => false);
    await zeigerEreignis(page, "pointerup", { id: 13 });
    pruefe(neu && (await zustand(page)).starts === vorher + 1 && (await gestoppt(page)), `${name}: danach wieder normal (neue Aufnahme startet und stoppt)`);
    await ruhe(page);
  });

  await F("G", "pointerup kommt woanders an", async (page, name) => {
    await zeigerEreignis(page, "pointerdown", { id: 21 });
    await bisAufnahme(page);
    await warte(900);
    await page.evaluate(() => { try { document.querySelector("#mikro").releasePointerCapture(21); } catch { /* nachgestellter Zeiger */ } });
    await zeigerEreignis(page, "pointerup", { id: 21, sel: "body", x: 40, y: 200 });
    pruefe(await gestoppt(page), `${name}: stoppt`);
    await ruhe(page);
  });

  await F("H", "Zeigerbindung verloren ohne pointerup", async (page, name) => {
    await zeigerEreignis(page, "pointerdown", { id: 31 });
    await bisAufnahme(page);
    await warte(900);
    await zeigerEreignis(page, "lostpointercapture", { id: 31 });
    pruefe(await gestoppt(page), `${name}: stoppt`);
    await ruhe(page);
  });

  await F("I", "Freigabe-Abfrage mit Fokusverlust", async (page, name) => {
    await page.evaluate(() => { window.__mikroMs = 2500; window.__abfrageBlur = true; });
    await zeigerEreignis(page, "pointerdown", { id: 41 });
    await warte(3200); // Abfrage beantwortet; das Loslassen kam bei der Abfrage an, nicht bei der Seite
    const s = await zustand(page);
    pruefe(s.starts === 0 && !s.nimmtAuf && s.offen === 0, `${name}: keine Aufnahme ohne Finger, Mikrofon wieder frei (starts ${s.starts}, offen ${s.offen})`);
    pruefe(/bereit|gedrückt halten/i.test(s.fuss), `${name}: Hinweis „jetzt gedrückt halten“ („${s.fuss.trim()}“)`);
    await page.evaluate(() => { window.__mikroMs = 40; window.__abfrageBlur = false; });
    await zeigerEreignis(page, "pointerdown", { id: 42 });
    const neu = await bisAufnahme(page, 3000).then(() => true).catch(() => false);
    await warte(800);
    await zeigerEreignis(page, "pointerup", { id: 42 });
    pruefe(neu && (await gestoppt(page)), `${name}: danach normal halten und loslassen`);
    await ruhe(page);
  });

  await F("J", "Freigabe-Abfrage ohne Fokusverlust", async (page, name) => {
    await page.evaluate(() => { window.__mikroMs = 2000; });
    await zeigerEreignis(page, "pointerdown", { id: 51 });
    await bisAufnahme(page, 5000).catch(() => {}); // startet nach der Abfrage – der Finger ist längst weg (kein Ereignis)
    const s = await zustand(page);
    pruefe(!s.nimmtAuf || s.notaus, `${name}: läuft die Aufnahme trotzdem, ist der Not-Aus sichtbar`);
    await zeigerEreignis(page, "pointerdown", { id: 52 });
    await zeigerEreignis(page, "pointerup", { id: 52 });
    pruefe(await gestoppt(page), `${name}: Tippen aufs Mikrofon beendet sie`);
    await ruhe(page);
  });

  await F("K", "App-Wechsel beim Halten", async (page, name) => {
    await zeigerEreignis(page, "pointerdown", { id: 61 });
    await bisAufnahme(page);
    await warte(900);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: true, configurable: true });
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    pruefe(await gestoppt(page), `${name}: stoppt beim Wechsel in den Hintergrund`);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: false, configurable: true });
      Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await ruhe(page);
    const vorher = (await zustand(page)).starts;
    await zeigerEreignis(page, "pointerdown", { id: 62 });
    const neu = await bisAufnahme(page, 3000).then(() => true).catch(() => false);
    await warte(800);
    await zeigerEreignis(page, "pointerup", { id: 62 });
    pruefe(neu && (await zustand(page)).starts === vorher + 1 && (await gestoppt(page)), `${name}: zurück in der App nimmt das Mikrofon wieder auf`);
    await ruhe(page);
  });

  await F("L", "Fenster verliert beim Halten den Fokus", async (page, name) => {
    await zeigerEreignis(page, "pointerdown", { id: 71 });
    await bisAufnahme(page);
    await warte(900);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    pruefe(await gestoppt(page), `${name}: stoppt`);
    await ruhe(page);
  });

  await F("M", "Not-Aus", async (page, name) => {
    await page.evaluate(() => { window.__pegel = 0.5; });
    const leisteVorher = await page.evaluate(() => Math.round(document.querySelector("#eingabe").getBoundingClientRect().height));
    const mikroMitte = () => page.evaluate(() => { const r = document.querySelector("#mikro").getBoundingClientRect(); return Math.round(r.left + r.width / 2); });
    const mikroVorher = await mikroMitte();
    await zeigerEreignis(page, "pointerdown", { id: 81 });
    await bisAufnahme(page);
    await warte(900);
    const s = await zustand(page);
    pruefe(s.notaus, `${name}: „Stopp“ ist während der Aufnahme sichtbar`);
    const groesse = await page.evaluate(() => { const b = document.querySelector("#notaus"); const r = b && b.getBoundingClientRect(); return r ? { b: Math.round(r.width), h: Math.round(r.height), text: b.textContent.trim() } : null; });
    if (groesse) pruefe(groesse.h >= (handy ? 44 : 40) && groesse.b >= (handy ? 44 : 60) && groesse.text === "Stopp", `${name}: Tippziel ${groesse.b}×${groesse.h} px, Text „${groesse.text}“`);
    // v2.12: Bis v2.11 rückte das Mikrofon beim Halten eine Knopfbreite nach rechts, unter dem Daumen lag „Stopp“
    const mikroJetzt = await mikroMitte();
    pruefe(Math.abs(mikroJetzt - mikroVorher) <= 1, `${name}: Das Mikrofon bleibt unter dem Finger (Mitte bei ${mikroVorher} → ${mikroJetzt} px)`);
    const frei = await page.evaluate(() => { const [m, s, t] = ["#mikro", "#notaus", "#aufnahme-text"].map((x) => document.querySelector(x).getBoundingClientRect()); const an = (r, x) => { const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return Boolean(e && e.closest(x)); }; return an(s, "#notaus") && an(m, "#mikro") && (s.left >= m.right - 3 || s.right <= m.left + 3) && t.right <= Math.min(m.left, s.left) + 1; });
    pruefe(frei, `${name}: „Stopp“, Mikrofon und Hinweis liegen nebeneinander, nichts verdeckt sich`);
    // Der Hinweis daneben ist ganz lesbar (am Handy zweizeilig statt „Loslassen zum Sen…“), die Leiste springt nicht.
    // +1 px: Chromium zählt bei enger Zeilenhöhe den Tintenüberstand der letzten Zeile mit.
    const hinweis = await page.evaluate(() => { const t = document.querySelector("#aufnahme-text"); return { text: t.textContent.trim(), ganz: t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 1, b: t.clientWidth, h: t.clientHeight, leiste: Math.round(document.querySelector("#eingabe").getBoundingClientRect().height) }; });
    pruefe(hinweis.ganz, `${name}: Hinweis „${hinweis.text}“ neben „Stopp“ ganz lesbar (${hinweis.b}×${hinweis.h} px)`);
    pruefe(hinweis.leiste === leisteVorher, `${name}: Leiste springt nicht (${leisteVorher} → ${hinweis.leiste} px)`);
    await page.click("#notaus", { timeout: 2000 });
    pruefe(await gestoppt(page), `${name}: Stopp beendet die Aufnahme`);
    pruefe(await gesendet(page, blase), `${name}: und sendet sie (Blase „${blase}“)`);
    await ruhe(page);
    pruefe(!(await zustand(page)).notaus, `${name}: „Stopp“ verschwindet danach`);
  });

  await F("N", "Tastatur", async (page, name) => {
    await page.focus("#mikro");
    await page.keyboard.down(" ");
    await bisAufnahme(page);
    await warte(800);
    await page.keyboard.up(" ");
    pruefe(await gestoppt(page), `${name}: Leertaste loslassen stoppt`);
    await ruhe(page);
    await page.focus("#mikro");
    await page.keyboard.down(" ");
    await bisAufnahme(page);
    await warte(800);
    await page.evaluate(() => document.querySelector("#mikro").blur()); // Fokus wandert weg, kein keyup mehr am Knopf
    pruefe(await gestoppt(page), `${name}: Fokus weg stoppt`);
    await page.keyboard.up(" ");
    await ruhe(page);
  });

  await F("O", "Rekorder geht still aus", async (page, name) => {
    await page.evaluate(() => { window.__stillAus = true; });
    await zeigerEreignis(page, "pointerdown", { id: 91 });
    await page.waitForFunction(() => window.__recStarts === 1, null, { timeout: 4000 });
    await warte(900);
    await zeigerEreignis(page, "pointerup", { id: 91 });
    const ok = await page.waitForFunction(() => { const e = document.querySelector("#eingabe"); return !e.classList.contains("nimmt-auf") && !e.classList.contains("erkennt") && window.__offen === 0; }, null, { timeout: 2500 }).then(() => true).catch(() => false);
    pruefe(ok, `${name}: Loslassen räumt auf, nichts hängt`);
  });

  await F("P", "Textfeld hatte den Fokus", async (page, name) => {
    await page.click("#eingabe-text");
    await page.keyboard.type("Hallo");
    await page.fill("#eingabe-text", "");
    const p = await mitte(page);
    if (handy) {
      await zeigerEreignis(page, "pointerdown", { id: 101 });
      await bisAufnahme(page);
      await warte(800);
      await zeigerEreignis(page, "pointerup", { id: 101 });
    } else {
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      await bisAufnahme(page);
      await warte(800);
      await page.mouse.up();
    }
    pruefe(await gestoppt(page), `${name}: Aufnahme startet und stoppt`);
    await ruhe(page);
  });

  await F("Q", "stop-Ereignis kommt nie", async (page, name) => {
    await page.evaluate(() => { window.__stoppNie = true; });
    await zeigerEreignis(page, "pointerdown", { id: 111 });
    await bisAufnahme(page);
    await warte(900);
    await zeigerEreignis(page, "pointerup", { id: 111 });
    const ok = await page.waitForFunction(() => { const e = document.querySelector("#eingabe"); return !e.classList.contains("nimmt-auf") && !e.classList.contains("erkennt"); }, null, { timeout: 7000 }).then(() => true).catch(() => false);
    pruefe(ok, `${name}: der Wächter schließt ab (≤ 4 s), nichts hängt`);
  });

  await F("R", "Losgelassen, bevor das Mikrofon bereit ist", async (page, name) => {
    const halten = async (id, ms) => { await zeigerEreignis(page, "pointerdown", { id }); await warte(ms); await zeigerEreignis(page, "pointerup", { id }); };
    const sagt = (anfang, ms) => page.waitForFunction((m) => { const f = document.querySelector(".eingabe-fuss"); return f.textContent.startsWith(m) && f.getClientRects().length > 0; }, anfang, { timeout: ms, polling: 50 }).then(() => true, () => false);
    const fussLeer = () => page.waitForFunction(() => !document.querySelector(".eingabe-fuss").classList.contains("hinweis"), null, { timeout: 12000 });
    // Zwei Zeilen Hinweis schöben das Mikrofon 17 px hoch – genau dann, wenn man drücken soll
    const zeilen = async () => {
      let hoch = 0;
      for (const breit of geraet === "handy" ? [320, 390] : [1440]) {
        await page.setViewportSize({ width: breit, height: geraet === "handy" ? 844 : 900 });
        hoch = Math.max(hoch, await page.evaluate(() => document.querySelector(".eingabe-fuss").getBoundingClientRect().height / 17));
      }
      return Math.round(hoch);
    };
    await page.evaluate(() => { window.__mikroMs = 3000; });
    await halten(121, 1200);
    pruefe(await sagt("Noch nichts aufgenommen", 1000), `${name}: langsames Mikrofon – sofort „Noch nichts aufgenommen“`);
    const eins = await zeilen();
    pruefe(await sagt("Mikrofon bereit", 5000), `${name}: … und sobald es da ist: „Mikrofon bereit. Jetzt halten und sprechen“`);
    const zwei = await zeilen();
    pruefe(eins === 1 && zwei === 1, `${name}: beide Hinweise einzeilig${geraet === "handy" ? " (auch bei 320 px)" : ""}, das Mikrofon verrutscht nicht (${eins}, ${zwei})`);
    await fussLeer();
    await page.evaluate(() => { window.__mikroMs = 2000; });
    await halten(122, 120);
    pruefe(await sagt("Halte das Mikrofon gedrückt", 1000), `${name}: nur getippt – gleich „Halte das Mikrofon gedrückt“`);
    await sagt("Mikrofon bereit", 5000);
    await fussLeer();
    await page.evaluate(() => { window.__mikroMs = 40; window.__tonHaengt = true; });
    await halten(123, 850);
    pruefe(await sagt("Mikrofon bereit", 3000), `${name}: Ton-Prüfung hängt (Safari) – auch dann ein Hinweis`);
    await page.evaluate(() => { window.__tonHaengt = false; });
    await fussLeer();
    if (geraet === "handy" && modus === "gespraech") {
      await page.evaluate(() => { window.__mikroMs = 1e8; });
      await halten(124, 1200);
      pruefe(await sagt("Das Mikrofon reagiert nicht", 15000), `${name}: Mikrofon antwortet nie – nach 12 s „reagiert nicht, bitte nochmal drücken“`);
      await page.evaluate(() => { window.__mikroMs = 40; });
      await fussLeer();
    }
    const s = await zustand(page);
    pruefe(s.starts === 0 && !s.nimmtAuf && s.offen === 0, `${name}: nichts aufgenommen, Mikrofon wieder frei (starts ${s.starts}, offen ${s.offen})`);
    await zeigerEreignis(page, "pointerdown", { id: 125 });
    const neu = await bisAufnahme(page).then(() => true, () => false);
    await warte(900);
    await zeigerEreignis(page, "pointerup", { id: 125 });
    pruefe(neu && (await gestoppt(page)), `${name}: danach normal aufnehmen`);
    await ruhe(page);
  });
}

for (const motor of MOTOREN) {
  const browser = motor === "chromium"
    ? await pw.chromium.launch({ channel: process.env.PULS_CHROMIUM_KANAL || "chrome", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] })
    : await pw.webkit.launch();
  try {
    for (const geraet of GERAETE) for (const modus of MODI) await alleFaelle(motor, browser, geraet, modus);
  } finally { await browser.close(); }
}

console.log(`\n${n - fehler.length} von ${n} Prüfungen grün.`);
if (fehler.length) { console.log("Rot:"); for (const f of fehler) console.log(`  ✗ ${f}`); }
process.exit(fehler.length ? 1 : 0);
