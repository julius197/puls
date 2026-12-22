// v2.12 – Handy-Feinschliff im echten Browser: Puls mit einem Daumen, im Stehen, zwischen zwei Patienten. Nur lokal, nur
// Testdaten (lokaler Server mit Demo-Assistent, keine KI, keine Kosten).
//  T  Tippflächen: jede Ansicht, jeder Knopf, Link und jedes Feld – mindestens 44 × 44 px treffbar. Gemessen wird, wo ein
//     Finger wirklich ankommt (elementFromPoint), nicht, wie groß etwas gezeichnet ist. Ausnahme: Links mitten im Satz.
//  B  nichts läuft seitlich aus dem Bild, kein Platzhalter ist abgeschnitten (jede dieser Ansichten)
//  K  Tastatur offen (Android verkleinert das Fenster): Das Feld, in dem man schreibt, und sein Speichern-Knopf bleiben erreichbar
//  R  Ränder: Notch oben, Home-Leiste unten – kein Knopf liegt darunter (Chromium, nachgestellte sichere Ränder)
//  E  einhändig: Mikrofon, Stopp und Chips liegen unten, wo der Daumen hinkommt; ein abrutschender Daumen verliert nichts
// Aufruf: PLAYWRIGHT_MODUL=…/playwright-core/index.mjs node tests/handy.mjs [basis-url] [bilder-ordner]
//   Eingrenzen: PULS_MOTOREN=chromium,webkit  PULS_TEILE=T,K,R,E  PULS_BREITEN=320,390  PULS_LISTE=1 (nur auflisten)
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
const TEILE = new Set(liste("PULS_TEILE", "T,K,R,E"));
const BREITEN = liste("PULS_BREITEN", "320,390").map(Number);
const NUR_LISTE = process.env.PULS_LISTE === "1";
const [HOCHKANT, QUER] = [process.env.PULS_LAGE !== "quer", process.env.PULS_LAGE !== "hochkant"];
const fehler = []; let n = 0;
const pruefe = (ok, t, zusatz = "") => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}${zusatz ? ` – ${zusatz}` : ""}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const HOEHE = { 320: 568, 360: 640, 375: 667, 390: 844, 430: 932 };

/** Stummes Mikrofon ohne Gerät: der Rekorder liefert je Sekunde ein Stück. */
function mikrofon() {
  const w = window;
  try { Object.defineProperty(w, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {}, speaking: false }, configurable: true }); } catch { /* egal */ }
  const holen = async () => { const spur = { kind: "audio", readyState: "live", onended: null, addEventListener() {}, stop() { this.readyState = "ended"; } }; return { getTracks: () => [spur], getAudioTracks: () => [spur] }; };
  if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: {}, configurable: true });
  if (typeof MediaDevices !== "undefined") Object.defineProperty(MediaDevices.prototype, "getUserMedia", { value: holen, configurable: true, writable: true });
  else navigator.mediaDevices.getUserMedia = holen;
  class Rekorder extends EventTarget {
    constructor() { super(); this.state = "inactive"; this.mimeType = "audio/webm"; }
    static isTypeSupported(m) { return /webm|mp4/.test(m); }
    #stueck() { const e = new Event("dataavailable"); e.data = new Blob([new Uint8Array(3000)], { type: this.mimeType }); this.dispatchEvent(e); if (this.ondataavailable) this.ondataavailable(e); }
    start(ms) { this.state = "recording"; if (ms) this.uhr = setInterval(() => this.#stueck(), ms); }
    requestData() { this.#stueck(); }
    stop() { if (this.state === "inactive") return; this.state = "inactive"; clearInterval(this.uhr); setTimeout(() => { this.#stueck(); const e = new Event("stop"); this.dispatchEvent(e); if (this.onstop) this.onstop(e); }, 15); }
  }
  w.MediaRecorder = Rekorder;
  class Audio {
    constructor() { this.state = "running"; }
    resume() { return Promise.resolve(); }
    close() { this.state = "closed"; return Promise.resolve(); }
    createAnalyser() { return { fftSize: 512, smoothingTimeConstant: 0, connect() {}, getByteTimeDomainData(d) { for (let i = 0; i < d.length; i++) d[i] = 128 + Math.round(Math.sin(i / 2) * 40); } }; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    decodeAudioData(_p, ok) { const b = { length: 32000, duration: 2, numberOfChannels: 1, sampleRate: 16000, getChannelData: () => new Float32Array(32000).fill(0.2) }; if (ok) ok(b); return Promise.resolve(b); }
  }
  w.AudioContext = Audio;
  w.webkitAudioContext = Audio;
}

const KENNUNG = {
  webkit: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  chromium: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36",
};
async function handy(b, motor, breite, { hoehe = HOEHE[breite] || 800, frisch = false, demo = false, rand = null } = {}) {
  const ctx = await b.newContext({ viewport: { width: breite, height: hoehe }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: KENNUNG[motor], serviceWorkers: "block" });
  await ctx.addInitScript(mikrofon);
  if (!frisch) await ctx.addInitScript(() => { if (!localStorage.getItem("puls.rundgang")) localStorage.setItem("puls.rundgang", "gesehen"); });
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  if (rand) { // Notch und Home-Leiste nachstellen (env(safe-area-inset-…)); das kann nur Chromium
    const cdp = await ctx.newCDPSession(page);
    const { oben = 0, unten = 0, links = 0, rechts = 0 } = rand;
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: oben, topMax: oben, bottom: unten, bottomMax: unten, left: links, leftMax: links, right: rechts, rightMax: rechts } });
    page.rand = { oben, unten, links, rechts };
  }
  page.fehler = [];
  page.on("pageerror", (e) => page.fehler.push(e.message));
  await page.goto(demo ? `${basis}/?demo=1#/` : `${basis}/`);
  await page.waitForSelector(demo ? "#ansicht-chat:not([hidden]) .vorschlag" : "#ansicht-zugang:not([hidden])", { timeout: 15000 });
  await warte(demo ? 400 : 0);
  return page;
}
async function anmelden(page) {
  await page.fill("#zugang-code", "test");
  await page.click("#zugang-weiter");
  await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 15000 });
  await warte(350);
}

/** Läuft in der Seite: alles Antippbare, dessen Trefferfläche kleiner als 44 px ist. */
function zuKlein() {
  const MIN = 44;
  const offen = [...document.querySelectorAll("dialog[open]")].pop();
  const blatt = document.querySelector("#ansicht-brain:not([hidden]) #brain-detail:not([hidden])"); // Brain am Handy: das Blatt liegt über der Liste
  const wurzel = offen || blatt || document.body;
  const sichtbar = (e) => {
    if (e.closest("[inert], [hidden]") || e.disabled || e.getAttribute("aria-hidden") === "true") return false;
    const s = getComputedStyle(e);
    if (s.visibility === "hidden" || s.display === "none" || s.pointerEvents === "none") return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && !(r.width <= 1 && r.height <= 1);
  };
  const name = (e) => {
    const t = (e.getAttribute("aria-label") || e.innerText || e.placeholder || e.value || e.title || "").replace(/\s+/g, " ").trim().slice(0, 40);
    const k = e.id ? `#${e.id}` : e.tagName.toLowerCase() + (typeof e.className === "string" && e.className.trim() ? `.${e.className.trim().split(/\s+/).slice(0, 3).join(".")}` : "");
    return `${k} „${t}“`;
  };
  const ergebnis = [];
  let geprueft = 0;
  const vorher = { x: scrollX, y: scrollY };
  const ziele = [...wurzel.querySelectorAll('a[href], button, input:not([type="hidden"]):not([type="file"]), select, textarea, summary, [role="button"], [role="switch"], [role="tab"]')].filter(sichtbar);
  for (const e of ziele) {
    // Link mitten im Satz: Der Platz gehört dem Text (so auch WCAG 2.5.8)
    if (e.tagName === "A" && getComputedStyle(e).display === "inline" && e.parentElement && e.parentElement.textContent.trim().length > e.textContent.trim().length + 12) continue;
    e.scrollIntoView({ block: "center", inline: "center" });
    const r = e.getBoundingClientRect();
    const feld = e.labels && e.labels.length ? [...e.labels] : [];
    const meins = (x, y) => {
      const t = document.elementFromPoint(x, y);
      if (!t) return false;
      if (e.contains(t) || t.contains(e) && t.tagName === "LABEL") return true;
      return feld.some((l) => l.contains(t));
    };
    // Mitte suchen, die wirklich zum Ziel gehört (bei runden Ecken und verdeckten Rändern)
    let x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 2), y = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 2);
    if (!meins(x, y)) { const q = r.left + Math.min(12, r.width / 2); if (meins(q, y)) x = q; else continue; } // liegt gerade unter etwas anderem (z. B. Kopfzeile)
    geprueft += 1;
    // in halben Pixeln: Eine Fläche von genau 44 px zwischen zwei ganzen Pixeln zählte sonst als 43
    const weit = (dx, dy) => { let i = 0; while (i < 120 && meins(x + dx * (i + 1) * 0.5, y + dy * (i + 1) * 0.5)) i += 1; return i * 0.5; };
    const breit = weit(-1, 0) + weit(1, 0) + 0.5, hoch = weit(0, -1) + weit(0, 1) + 0.5;
    // Belege („S1 · 25.10.“) stehen mitten im Text des Berichts: dort ist die Zeile die Grenze (Ausnahme auch in WCAG 2.5.8)
    const min = e.classList.contains("quelle-s") ? 22 : MIN;
    if (breit < min - 0.5 || hoch < min - 0.5) ergebnis.push(`${name(e)} ${breit}×${hoch}`);
  }
  scrollTo(vorher.x, vorher.y);
  const breiter = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth;
  // Platzhalter („Frag Puls oder diktiere …“) passen ganz ins Feld
  const stift = document.createElement("canvas").getContext("2d");
  const schnitt = [...wurzel.querySelectorAll("input[placeholder], textarea[placeholder]")].filter((e) => sichtbar(e) && !e.value).map((e) => {
    const s = getComputedStyle(e);
    stift.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    // nicht clientWidth: Chromium zieht bei Suchfeldern den Innenabstand schon ab
    const platz = e.offsetWidth - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth) - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), noetig = Math.max(...e.placeholder.split("\n").map((z) => stift.measureText(z).width));
    return noetig > platz + 0.5 ? `„${e.placeholder}“ ${Math.ceil(noetig)} statt ${Math.floor(platz)} px` : "";
  }).filter(Boolean);
  return { geprueft, klein: [...new Set(ergebnis)], breiter, schnitt };
}

const summe = { ansichten: 0, ziele: 0, klein: new Set() };
async function messen(page, wo, t) {
  await warte(260);
  if (process.env.PULS_BILDER === "1") await page.screenshot({ path: join(aus, `${t} ${wo}.png`.replace(/[ ,()/]+/g, "-")) });
  if (page.rand) return raenderMessen(page, wo, t);
  const e = await page.evaluate(zuKlein);
  summe.ansichten += 1;
  summe.ziele += e.geprueft;
  for (const k of e.klein) summe.klein.add(k.replace(/ \d+×\d+$/, "").replace(/„.*“/, "").trim());
  if (NUR_LISTE) { console.log(`${t} ${wo}: ${e.geprueft} Ziele, ${e.klein.length} zu klein${e.breiter > 0 ? `, ${e.breiter} px zu breit` : ""}`); for (const k of [...e.klein, ...e.schnitt]) console.log(`     ${k}`); return; }
  pruefe(e.klein.length === 0 && e.geprueft > 0, `${t} ${wo}: alle ${e.geprueft} Tippflächen mindestens 44 px`, e.klein.join(" · "));
  pruefe(e.breiter <= 0, `${t} ${wo}: nichts läuft seitlich hinaus`, `${e.breiter} px`);
  pruefe(!e.schnitt.length, `${t} ${wo}: jeder Platzhalter passt ganz in sein Feld`, e.schnitt.join(" · "));
}

/** Läuft in der Seite: alles Antippbare und jede Schrift, die sich nicht aus Notch oder Home-Leiste herausschieben lässt. */
function imRand({ oben, unten, links, rechts }) {
  const offen = [...document.querySelectorAll("dialog[open]")].pop();
  const wurzel = offen || document.body;
  const vorher = { x: scrollX, y: scrollY };
  const treffer = new Set();
  let geprueft = 0;
  const text = (e) => (e.getAttribute("aria-label") || e.innerText || e.placeholder || "").replace(/\s+/g, " ").trim().slice(0, 30);
  const zugeklappt = (e) => { for (let d = e.closest("details:not([open])"); d; d = d.parentElement.closest("details:not([open])")) { const kopf = d.querySelector(":scope > summary"); if (!kopf || !kopf.contains(e)) return true; } return false; };
  const eigenerText = (e) => [...e.childNodes].some((k) => k.nodeType === 3 && k.textContent.trim());
  const ziele = [...wurzel.querySelectorAll("*")].filter((e) => (e.matches('a[href], button, input:not([type="hidden"]):not([type="file"]), select, textarea, summary, [role="switch"]') || eigenerText(e))
    && !e.closest("[inert], [hidden], .unsichtbar, svg, script, style, [aria-hidden='true']")
    && !zugeklappt(e));
  for (const e of ziele) {
    const s = getComputedStyle(e);
    if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0) continue;
    e.scrollIntoView({ block: "center", inline: "center" });
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    geprueft += 1;
    const x = [];
    let halter = e.parentElement; // der Kasten, in dem es scrollt: Größeres als er passt nie ganz ins Bild
    while (halter && !/auto|scroll/.test(getComputedStyle(halter).overflowY)) halter = halter.parentElement;
    const passt = r.height < Math.min(innerHeight - oben - unten, halter ? halter.clientHeight : Infinity);
    if (r.top < oben - 0.5 && passt) x.push(`oben ${Math.round(oben - r.top)}`);
    if (r.bottom > innerHeight - unten + 0.5 && passt) x.push(`unten ${Math.round(r.bottom - innerHeight + unten)}`);
    if (r.left < links - 0.5) x.push(`links ${Math.round(links - r.left)}`);
    if (r.right > innerWidth - rechts + 0.5) x.push(`rechts ${Math.round(r.right - innerWidth + rechts)}`);
    if (x.length) treffer.add(`${e.id ? `#${e.id}` : `${e.tagName.toLowerCase()}.${String(e.className).trim().split(/\s+/)[0]}`}${e.id ? "" : ` in ${e.parentElement.id ? `#${e.parentElement.id}` : `.${String(e.parentElement.className).trim().split(/\s+/)[0]}`}`} „${text(e)}“ ${x.join(", ")} px`);
  }
  scrollTo(vorher.x, vorher.y);
  return { geprueft, treffer: [...treffer] };
}
const innerHeightZuKlein = (page) => page.viewportSize().height < 500; // quer ist die Anmeldung höher als der Bildschirm
async function raenderMessen(page, wo, t) {
  const e = await page.evaluate(imRand, page.rand);
  if (NUR_LISTE) { console.log(`${t} ${wo}: ${e.geprueft} Teile, ${e.treffer.length} im Rand`); for (const k of e.treffer.slice(0, 14)) console.log(`     ${k}`); return; }
  pruefe(e.treffer.length === 0 && e.geprueft > 0, `${t} ${wo}: nichts unter Notch oder Home-Leiste (${e.geprueft} Teile)`, e.treffer.slice(0, 8).join(" · "));
}
/** Eine Ansicht öffnen und messen – ein Abbruch ist ein Befund, hält aber den Rest nicht auf. */
async function ansicht(page, wo, t, oeffnen) {
  try { if (oeffnen) await oeffnen(); await messen(page, wo, t); } catch (e) { pruefe(false, `${t} ${wo}: abgebrochen`, String(e.message || e).split("\n")[0]); }
}
async function halten(page, ms) {
  const k = await page.locator("#mikro").boundingBox();
  await page.mouse.move(k.x + k.width / 2, k.y + k.height / 2);
  await page.mouse.down();
  await page.waitForSelector(".eingabe.nimmt-auf", { timeout: 6000 });
  if (ms) { await warte(ms); await page.mouse.up(); }
}
const gehZu = (page, hash) => page.evaluate((h) => { location.hash = h; }, hash);
const da = (page, s) => page.locator(s).count();
const zuletzt = (page, s) => page.locator(s).last();
async function absenden(page, text) {
  const vorher = await da(page, ".von-puls");
  await page.fill("#eingabe-text", text);
  await page.click("#senden");
  await page.waitForFunction((v) => document.querySelectorAll(".von-puls").length > v && !document.querySelector("#senden.stoppt") && !document.querySelector(".von-puls .tippen"), vorher, { timeout: 20000 });
}
const schliessen = async (page) => { await page.keyboard.press("Escape"); await page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 4000 }).catch(() => {}); await warte(200); };

/** Der Weg durch jede Ansicht der App; gemessen wird Tippfläche (Teil T) oder Rand (Teil R, mit rand). */
async function alleAnsichten(b, motor, breite, t, mehr = {}) {
  // --- frisch angemeldet: Anmeldung, Rundgang, Hinweis
  const neu = await handy(b, motor, breite, { frisch: true, ...mehr });
  await ansicht(neu, "Anmeldung", t);
  if (mehr.rand && !NUR_LISTE) {
    const zuLang = await neu.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    pruefe(zuLang <= 0 || innerHeightZuKlein(neu), `${t} Anmeldung: die Seite ist genau so hoch wie der Bildschirm`, `${zuLang} px zu lang`);
  }
  await anmelden(neu);
  if (await neu.locator("dialog.rundgang[open]").count()) {
    await ansicht(neu, "Rundgang", t);
    await neu.click('[data-rundgang="zu"]');
    await warte(300);
    await ansicht(neu, "Startseite mit Hinweis", t);
    await ansicht(neu, "Puls als App", t, async () => { await neu.click('[data-start="app"]'); await neu.waitForSelector("dialog.app-anleitung[open]"); });
  }
  // --- wartende Aufnahme ohne Netz (braucht den Server; die Demo hat nie „kein Netz“)
  await schliessen(neu);
  await ansicht(neu, "Diktat wartet", t, async () => {
    await neu.context().setOffline(true);
    await halten(neu, 1300);
    await neu.waitForSelector(".aufnahme-karte");
  });
  await neu.context().close();

  const page = await handy(b, motor, breite, { demo: true, ...mehr });
  await ansicht(page, "Startseite", t);
  // --- Diktat
  await ansicht(page, "Patient wählen", t, async () => { await page.locator('[data-schnell="diktat"]:visible').first().click(); await page.waitForSelector('[data-aktion="waehle"]'); });
  await ansicht(page, "Diktat-Modus", t, async () => { await zuletzt(page, '[data-aktion="waehle"]:has-text("TP-01")').click(); await page.waitForSelector("#modus-pill:not([hidden])"); });
  await ansicht(page, "während der Aufnahme", t, () => halten(page, 0));
  await warte(900);
  await page.mouse.up();
  await page.waitForSelector(".karte-entwurf", { timeout: 20000 });
  await ansicht(page, "Entwurf", t);
  await ansicht(page, "Entwurf bearbeiten", t, async () => { await zuletzt(page, '.karte-entwurf button:has-text("Bearbeiten")').click(); await page.waitForSelector(".karte-entwurf textarea"); });
  await ansicht(page, "Entwurf gespeichert", t, async () => {
    await zuletzt(page, '.karte-entwurf button:has-text("Übernehmen")').click();
    await warte(300);
    await zuletzt(page, '.karte-entwurf button:has-text("Speichern")').click();
    await page.waitForFunction(() => [...document.querySelectorAll(".karte-entwurf")].pop().innerText.includes("Gespeichert") || [...document.querySelectorAll(".karte-entwurf")].pop().classList.contains("erledigt"), null, { timeout: 10000 });
  });
  // --- Antworten, Bericht, Suche
  await ansicht(page, "Suche mit Quellen", t, () => absenden(page, "Was war bei TP-04 zuletzt?"));
  await ansicht(page, "Bericht", t, async () => { await absenden(page, "Bericht für TP-04"); await page.waitForSelector(".karte-bericht", { timeout: 20000 }); });
  await ansicht(page, "Bericht mit Belegen", t, async () => { const x = zuletzt(page, '.karte-bericht :text("Belege zeigen")'); if (await x.count()) await x.click(); });
  // --- Rezept
  await ansicht(page, "Rezept beginnen", t, async () => { await page.locator('[data-schnell="rezept"]:visible').first().click(); await page.waitForSelector(".rezept-start"); });
  await ansicht(page, "Rezept von Hand", t, async () => { await zuletzt(page, '[data-aktion="rezept-hand"]').click(); await page.waitForSelector(".karte-rezept"); });
  await ansicht(page, "Rückfrage", t, async () => { await zuletzt(page, '[data-aktion="rezept-verwerfen"]').click(); await page.waitForSelector("#dialog-frage[open]"); });
  await page.click("#frage-ja");
  await warte(400);
  await ansicht(page, "Neuer Test-Patient", t, async () => {
    await page.locator('[data-schnell="diktat"]:visible').first().click();
    await warte(300);
    await zuletzt(page, '[data-aktion="neuer-patient"]').click();
    await page.waitForSelector("dialog[open]");
  });
  await schliessen(page);
  await ansicht(page, "Hinweis unten (Kopieren)", t, async () => { await zuletzt(page, '.nachricht-aktionen button').click(); await warte(200); });
  // --- Schublade, Einstellungen, Test-Hinweis
  await ansicht(page, "Schublade", t, async () => { await page.click("#kopf-menue"); await page.waitForSelector("#schublade[open]"); });
  await ansicht(page, "Gespräch umbenennen", t, async () => { await page.locator('#schublade [data-gespraech-aktion="umbenennen"]').first().click(); await page.waitForSelector("#schublade .gespraech-feld"); });
  await page.keyboard.press("Escape");
  await ansicht(page, "Einstellungen", t, async () => { if (await page.locator("#schublade-einstellungen:visible").count()) await page.click("#schublade-einstellungen"); await page.waitForSelector("#dialog-einstellungen[open]"); });
  await schliessen(page);
  if (await page.locator("#schublade[open]").count()) await schliessen(page);
  await ansicht(page, "Info zur Testversion", t, async () => { await page.click("#test-badge"); await page.waitForSelector("dialog[open]"); });
  await schliessen(page);
  // --- Notizen
  await ansicht(page, "Notizen", t, async () => { await gehZu(page, "#/notizen"); await page.waitForSelector("#ansicht-notizen:not([hidden])"); await warte(700); });
  await ansicht(page, "Notizen durchsuchen", t, async () => { await page.locator("#ansicht-notizen input[type=search], #ansicht-notizen input").first().fill("Knie"); await warte(900); });
  await page.locator("#ansicht-notizen input[type=search], #ansicht-notizen input").first().fill("");
  await warte(500);
  await ansicht(page, "Patientenakte", t, async () => { await page.locator('#ansicht-notizen a[href*="#/notizen/"]:has-text("TP-04")').first().click(); await warte(900); });
  await ansicht(page, "Notiz lesen", t, async () => { await page.locator("#ansicht-notizen .notiz-karte").first().click(); await page.waitForSelector("#ansicht-notizen .leser .leser-aktionen"); });
  await ansicht(page, "Notiz bearbeiten", t, async () => { await page.locator('#ansicht-notizen .leser-aktionen button:has-text("Bearbeiten")').first().click(); await page.waitForSelector("#ansicht-notizen textarea"); });
  // --- Brain und Hilfe
  await ansicht(page, "Brain", t, async () => { await gehZu(page, "#/brain"); await warte(300); const ja = page.locator("#dialog-frage[open] #frage-ja"); if (await ja.count()) await ja.click(); await warte(1600); });
  await ansicht(page, "Brain alle Einträge", t, async () => { await page.click('.brain-reiter-knopf[data-wert="liste"]'); await page.waitForSelector("#brain-liste:not([hidden]) a.brain-zeile"); });
  await ansicht(page, "Brain Eintrag", t, async () => { await page.locator("#brain-liste a.brain-zeile").nth(3).click(); await page.waitForSelector("#brain-detail:not([hidden])"); await warte(500); });
  await ansicht(page, "Brain Eintrag bearbeiten", t, async () => { await page.click('#brain-detail [data-brain="bearbeiten"]'); await page.waitForSelector(".brain-form"); await warte(400); });
  await page.locator('.brain-detail-kopf [data-brain="bearbeiten-abbrechen"]').click();
  await ansicht(page, "Brain Zusammenhänge", t, async () => { await gehZu(page, "#/brain"); await warte(400); await page.click('.brain-reiter-knopf[data-wert="graph"]'); await page.waitForSelector("#brain-graph:not([hidden])"); await warte(1500); });
  if (await page.locator("#einstellungen-fragen").count()) {
    await ansicht(page, "Hilfe", t, async () => { await gehZu(page, "#/hilfe/netz"); await page.waitForSelector("#ansicht-hilfe:not([hidden])"); await warte(400); });
  }
  if (!NUR_LISTE) pruefe(page.fehler.length === 0, `${t} keine Skriptfehler`, page.fehler.join(" | ").slice(0, 200));
  await page.context().close();
}

const teilT = (b, motor, breite) => alleAnsichten(b, motor, breite, `${motor} ${breite}`);

/** Ränder: iPhone mit Notch hochkant (59/34 px), quer (links/rechts 59, unten 21) – nur Chromium kann sie nachstellen. */
async function teilR(b, motor, breite) {
  if (motor !== "chromium" || breite !== BREITEN[BREITEN.length - 1]) return;
  if (HOCHKANT) await alleAnsichten(b, motor, 390, `${motor} Notch hochkant`, { rand: { oben: 59, unten: 34 } });
  if (QUER) await alleAnsichten(b, motor, 844, `${motor} Notch quer`, { hoehe: 390, rand: { links: 59, rechts: 59, unten: 21 } });
}

/** Bildschirm mit offener Tastatur: Android verkleinert das Fenster darum (interactive-widget=resizes-content). */
const TASTATUR = { 320: 253, 360: 270, 375: 260, 390: 336, 430: 346 };
async function tastatur(page, auf) {
  const { width } = page.viewportSize();
  await page.setViewportSize({ width, height: (HOEHE[width] || 800) - (auf ? TASTATUR[width] || 300 : 0) });
  await warte(120);
}
/** Läuft in der Seite: Wie viel vom Feld (höchstens die ersten 44 px) und welcher Teil des Knopfes ist frei? */
function frei(e) {
  const r = e.getBoundingClientRect(), hoehe = Math.min(r.height, 44);
  let n = 0;
  for (let y = r.top + 2; y < r.top + hoehe - 1; y += 1) { const t = document.elementFromPoint(r.left + Math.min(24, r.width / 2), y); if (t && (e === t || e.contains(t))) n += 1; }
  return Math.round((n / Math.max(1, hoehe - 3)) * 100);
}
/** Ein Feld antippen, Tastatur auf, tippen; dann den Knopf dazu suchen (nur scrollen, wie ein Daumen) und antippen. */
async function schreibstelle(page, wo, t, { feld, knopf, text = "Test", danach, zugleich = false }) {
  try {
    const f = page.locator(feld).last();
    await f.scrollIntoViewIfNeeded();
    await f.tap();
    await tastatur(page, true);
    await f.evaluate((e) => e.scrollIntoView({ block: "nearest" })); // das macht der Browser mit dem Feld, in dem man schreibt
    await warte(80);
    const sichtbar = await f.evaluate(frei);
    if (process.env.PULS_BILDER === "1") await page.screenshot({ path: join(aus, `K ${t} ${wo}.png`.replace(/[ ,()/]+/g, "-")) });
    pruefe(sichtbar >= 95, `${t} ${wo}: Tastatur offen, das Feld ist ganz zu sehen`, `${sichtbar} %`);
    if (text) { await page.keyboard.press("End"); await page.keyboard.type(text); pruefe((await f.inputValue()).includes(text), `${t} ${wo}: Getipptes landet im Feld`); }
    if (!knopf) return;
    const k = page.locator(knopf).last();
    if (zugleich) pruefe((await k.evaluate(frei)) >= 95, `${t} ${wo}: Knopf ist mit offener Tastatur ohne Scrollen zu sehen`, `${await k.evaluate(frei)} %`);
    await k.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await warte(80);
    const erreichbar = await k.evaluate(frei);
    pruefe(erreichbar >= 95, `${t} ${wo}: Knopf bleibt mit offener Tastatur erreichbar`, `${erreichbar} %`);
    await k.tap();
    if (danach) { await danach(); pruefe(true, `${t} ${wo}: ein Tipp auf den Knopf genügt`); }
  } catch (e) { pruefe(false, `${t} ${wo}: abgebrochen`, String(e.message || e).split("\n")[0]); } finally { await tastatur(page, false); await warte(500); }
}
async function teilK(b, motor, breite) {
  const t = `${motor} ${breite}`;
  const neu = await handy(b, motor, breite, { frisch: true });
  await schreibstelle(neu, "Anmeldung", t, { feld: "#zugang-code", knopf: "#zugang-weiter", text: "test", zugleich: breite >= 360, danach: () => neu.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 9000 }) });
  await neu.context().close();

  const page = await handy(b, motor, breite, { demo: true });
  await schreibstelle(page, "Frage tippen", t, { feld: "#eingabe-text", knopf: "#senden", text: "Was kostet eine Osteopathie?", zugleich: true, danach: () => page.waitForSelector(".von-puls .nachricht-text") });
  await page.waitForFunction(() => !document.querySelector("#senden.stoppt") && !document.querySelector(".von-puls .tippen"), null, { timeout: 20000 });
  // Wie viel vom Gespräch bleibt beim Tippen zu sehen?
  await page.tap("#eingabe-text");
  await tastatur(page, true);
  const gespraech = await page.evaluate(() => { let n = 0; for (let y = 1; y < innerHeight; y += 1) { const e = document.elementFromPoint(innerWidth / 2, y); if (e && !e.closest(".eingabe-bereich, .kopf, .toasts")) n += 1; } return n; });
  pruefe(gespraech >= 150, `${t} Tippen mit offener Tastatur: mindestens 150 px vom Gespräch bleiben frei (${gespraech})`);
  await tastatur(page, false);
  await page.evaluate(() => document.activeElement.blur());
  await warte(450);

  // Entwurf bearbeiten: jedes Feld, dann Übernehmen
  await page.locator('[data-schnell="diktat"]:visible').first().click();
  await zuletzt(page, '[data-aktion="waehle"]:has-text("TP-01")').click();
  await page.click('[data-aktion="beispiel"]');
  await page.waitForSelector(".karte-entwurf", { timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector("#senden.stoppt"));
  await zuletzt(page, '.karte-entwurf button:has-text("Bearbeiten")').click();
  await page.waitForSelector(".karte-entwurf textarea");
  const teile = await page.locator(".karte-entwurf textarea").evaluateAll((x) => x.map((e) => e.dataset.abschnitt));
  for (const [i, teil] of teile.entries()) {
    const letzter = i === teile.length - 1;
    await schreibstelle(page, `Entwurf, ${teil}`, t, { feld: `.karte-entwurf textarea[data-abschnitt="${teil}"]`, text: ` ${teil}-Test`,
      ...(letzter ? { knopf: '.karte-entwurf button:has-text("Übernehmen")', danach: () => page.waitForFunction((x) => !document.querySelector(".karte-entwurf textarea") && [...document.querySelectorAll(".karte-entwurf")].pop().innerText.includes(x), `${teil}-Test`) } : {}) });
  }
  // Rezept von Hand: jedes Feld
  await page.locator('[data-schnell="rezept"]:visible').first().click();
  await zuletzt(page, '[data-aktion="rezept-hand"]').click();
  await page.waitForSelector(".karte-rezept [data-rezeptfeld]");
  for (const name of await page.locator(".karte-rezept [data-rezeptfeld]:is(input:not([type=checkbox]), textarea)").evaluateAll((x) => x.map((e) => e.dataset.rezeptfeld))) {
    await schreibstelle(page, `Rezept, ${name}`, t, { feld: `.karte-rezept [data-rezeptfeld="${name}"]`, text: "1" });
  }
  await zuletzt(page, '[data-aktion="rezept-verwerfen"]').click();
  await warte(300);
  if (await page.locator("#dialog-frage[open]").count()) await page.click("#frage-ja");
  await warte(500);
  // Dialog: Neuer Test-Patient
  await page.locator('[data-schnell="diktat"]:visible').first().click();
  await zuletzt(page, '[data-aktion="neuer-patient"]').click();
  await page.waitForSelector("#dialog-patient[open]");
  await schreibstelle(page, "Neuer Test-Patient, Beschreibung", t, { feld: "#patient-pseudonym", text: "erfunden" });
  await schreibstelle(page, "Neuer Test-Patient, Kürzel", t, { feld: "#patient-kuerzel", text: "TP-77", knopf: "#patient-anlegen", danach: () => page.waitForFunction(() => !document.querySelector("#dialog-patient[open]")) });
  await warte(500);
  // Schublade: Gespräch umbenennen
  await page.click("#kopf-menue");
  await page.waitForSelector("#schublade[open]");
  await page.locator('#schublade [data-gespraech-aktion="umbenennen"]').first().click();
  await schreibstelle(page, "Gespräch umbenennen", t, { feld: "#schublade .gespraech-feld", text: " neu" });
  await page.keyboard.press("Escape");
  await warte(200);
  if (await page.locator("#schublade[open]").count()) await schliessen(page);
  // Notizen: suchen, Stammdaten, Notiz
  await gehZu(page, "#/notizen");
  await page.waitForSelector("#suche");
  await schreibstelle(page, "Notizen durchsuchen", t, { feld: "#suche", text: "Knie" });
  await page.fill("#suche", "");
  await warte(600);
  await page.locator('#ansicht-notizen a[href*="#/notizen/"]:has-text("TP-04")').first().click();
  await page.click('[data-ordner="stammdaten"]');
  await page.waitForSelector("#dialog-akte[open]");
  for (const name of (await page.locator("#dialog-akte input.eingabefeld").evaluateAll((x) => x.map((e) => e.name)))) await schreibstelle(page, `Stammdaten, ${name}`, t, { feld: `#dialog-akte [name="${name}"]`, text: null });
  await schreibstelle(page, "Stammdaten speichern", t, { feld: "#dialog-akte input.eingabefeld", text: null, knopf: "#dialog-akte button[type=submit]", danach: () => page.waitForFunction(() => !document.querySelector("#dialog-akte[open]")) });
  await page.locator("#ansicht-notizen .notiz-karte").first().click();
  await page.locator('#ansicht-notizen .leser-aktionen button:has-text("Bearbeiten")').first().click();
  await page.waitForSelector("#ansicht-notizen textarea");
  await schreibstelle(page, "Notiz bearbeiten", t, { feld: "#ansicht-notizen textarea", text: " getippt", knopf: '#ansicht-notizen button:has-text("Speichern")', danach: () => page.waitForFunction(() => !document.querySelector("#ansicht-notizen textarea")) });
  // Brain: suchen, Eintrag bearbeiten
  await gehZu(page, "#/brain");
  await page.waitForSelector("#brain-suche");
  await warte(900);
  await schreibstelle(page, "Im Brain suchen", t, { feld: "#brain-suche", text: "Parken" });
  await page.fill("#brain-suche", "");
  await warte(500);
  if (await page.locator('.brain-werkzeuge > [data-brain="neu"]:visible').count()) await page.click('.brain-werkzeuge > [data-brain="neu"]');
  else { await page.click("#brain-mehr"); await page.click('#brain-menue [data-brain="neu"]'); } // am Handy steckt „Neu“ im Menü
  await page.waitForSelector(".brain-form");
  await warte(500);
  for (const name of ["titel", "inhalt", "tags", "quelle"]) await schreibstelle(page, `Brain-Eintrag, ${name}`, t, { feld: `.brain-form [name="${name}"]`, text: name === "titel" ? "Testeintrag" : "erfunden" });
  await schreibstelle(page, "Brain-Eintrag speichern", t, { feld: '.brain-form [name="quelle"]', text: null, knopf: ".brain-form button[type=submit]", danach: () => page.waitForFunction(() => !document.querySelector(".brain-form")) });
  pruefe(page.fehler.length === 0, `${t} Tastatur: keine Skriptfehler`, page.fehler.join(" | ").slice(0, 200));
  await page.context().close();
}

/** Einhändig: alles fürs Diktat liegt unten, ein rutschender Daumen verliert nichts. */
async function teilE(b, motor, breite) {
  const t = `${motor} ${breite}`;
  const page = await handy(b, motor, breite, { demo: true });
  const h = page.viewportSize().height;
  const unten = async (sel, wo) => { const k = await page.locator(sel).last().boundingBox(); pruefe(k && (k.y + k.height / 2) / h >= 0.6, `${t} ${wo}: liegt im Daumenbereich (untere 40 %)`, k ? `${Math.round(((k.y + k.height / 2) / h) * 100)} % der Höhe` : "nicht da"); };
  await unten("#mikro", "Mikrofon auf der Startseite");
  await page.locator('[data-schnell="diktat"]:visible').first().click();
  await zuletzt(page, '[data-aktion="waehle"]:has-text("TP-01")').click();
  await page.waitForSelector("#modus-pill:not([hidden])");
  await unten("#mikro", "Mikrofon im Diktat");
  await unten("#senden", "Senden");
  await unten('#chips-leiste [data-schnell="diktat"]', "Schnellwahl „Behandlung diktieren“");
  await unten("#modus-pill", "Anzeige, für wen diktiert wird");
  const nutzer = () => da(page, ".von-nutzer");
  const mitte = async () => { const k = await page.locator("#mikro").boundingBox(); return [k.x + k.width / 2, k.y + k.height / 2]; };
  // Der Daumen rutscht 60 px nach oben und links: Aufnahme läuft weiter, Loslassen sendet
  let vorher = await nutzer();
  await halten(page, 0);
  await unten(".notaus", "Stopp während der Aufnahme");
  let [x, y] = await mitte();
  for (let i = 1; i <= 6; i += 1) { await page.mouse.move(x - i * 7, y - i * 7); await warte(60); }
  pruefe(await page.locator(".eingabe.nimmt-auf").count() === 1, `${t} Daumen rutscht 60 px weg: die Aufnahme läuft weiter`);
  await warte(900);
  await page.mouse.up();
  await page.waitForFunction((n) => document.querySelectorAll(".von-nutzer").length > n, vorher, { timeout: 15000 }).catch(() => {});
  pruefe((await nutzer()) === vorher + 1, `${t} … und Loslassen sendet`);
  await page.waitForFunction(() => !document.querySelector("#senden.stoppt") && !document.querySelector(".von-puls .tippen"), null, { timeout: 20000 });
  // Weit weggezogen: verworfen – mit „Rückgängig“ ist sie wieder da
  await page.locator('[data-schnell="diktat"]:visible').first().click();
  await zuletzt(page, '[data-aktion="waehle"]:has-text("TP-02")').click();
  await page.waitForFunction(() => /TP-02/.test(document.querySelector("#modus-pill").innerText));
  vorher = await nutzer();
  await halten(page, 0);
  [x, y] = await mitte();
  await warte(1300);
  for (let i = 1; i <= 8; i += 1) { await page.mouse.move(x - i * 10, y - i * 25); await warte(25); }
  await page.mouse.up();
  const zurueck = page.locator('.toast button:has-text("Rückgängig")');
  await zurueck.waitFor({ timeout: 4000 });
  pruefe((await nutzer()) === vorher, `${t} weit weggezogen: nichts wird gesendet`);
  await zurueck.tap();
  await page.waitForFunction((n) => document.querySelectorAll(".von-nutzer").length > n, vorher, { timeout: 15000 }).catch(() => {});
  pruefe((await nutzer()) === vorher + 1, `${t} … „Rückgängig“ holt das Diktat zurück`);
  pruefe(page.fehler.length === 0, `${t} einhändig: keine Skriptfehler`, page.fehler.join(" | ").slice(0, 200));
  await page.context().close();
}

const TEIL = { T: teilT, R: teilR, K: teilK, E: teilE };
for (const motor of MOTOREN) {
  const b = await pw[motor].launch();
  for (const teil of Object.keys(TEIL)) if (TEILE.has(teil)) for (const breite of BREITEN) {
    try { await TEIL[teil](b, motor, breite); } catch (e) { pruefe(false, `${motor} ${breite} Teil ${teil} abgebrochen`, String(e.message || e).split("\n")[0]); }
  }
  await b.close();
}
console.log(`\n${summe.ansichten} Ansichten, ${summe.ziele} Tippflächen gemessen, ${summe.klein.size} Arten zu klein: ${[...summe.klein].join(" · ")}`);
console.log(fehler.length ? `${n - fehler.length}/${n} gut · ${fehler.length} rot` : `${n}/${n} gut`);
process.exit(fehler.length ? 1 : 0);
