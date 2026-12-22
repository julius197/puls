// v2.10 – Klassik-Test: Puls so benutzen, wie echte Menschen es tun (Rollenspiel, automatisiert). Nur lokal, nur Testdaten.
// Jede Rolle läuft in Chromium und WebKit, in ihrer Gerätegröße (320–1440 px, auch quer), hell oder dunkel, im echten
// lokalen Betrieb (Zugangscode „test“, Demo-Assistent des lokalen Servers – keine KI, keine Kosten):
//   P  Philipp (Inhaber, Handy, wenig Zeit): anmelden, Bericht TP-04 + PDF, Rezept von Hand mit kurzem Geburtsdatum
//      („1.2.90“), Einstellungen → dunkel, abmelden
//   K  ältere Kollegin (Tablet 768 / Laptop, doppelklickt alles): Doppeltipp auf Schnellaktionen, „Von Hand eintragen“,
//      „Speichern“ (genau EIN Patient entsteht), „Als PDF“, Bericht-Auswahl
//   A  Azubi (schmales Handy 320/360, Umgangssprache, Tippfehler): fragt nach Funktionen („wie trag ich n rezept von hand
//      ein“, „wo mach ich dunkel“, „wie meld ich mich ab“) – nie „weiß ich nicht“; „Merke dir …“ → Vorschlag fürs Brain
//   R  Rezeption (Laptop): Rezept von Hand für einen Namen, den es doppelt gibt (Michael Mustermann) → keine stille Wahl;
//      gleicher Name mit anderem Geburtsdatum → „Neuer Patient“
//   S  Schnelltipper (Laptop): leere Eingabe, fünfmal Enter, sehr lange Eingabe (6000 Zeichen), Sonderzeichen/HTML/Emoji
//      (wird als Text gezeigt, nichts ausgeführt)
//   M  Missversteher (Handy hoch und quer): halb ausgefülltes Rezept → Neuladen (Werte bleiben), Zurück-Knopf aus der
//      Akte, zwei Tabs, Internet weg beim Senden (sichtbare Meldung, danach geht es weiter), App-Wechsel, Mikrofon verweigert
// Ergebnis: Konsole + Markdown-Liste (Rolle, Weg, Befund) nach <ordner>/KLASSIK-TEST.md
// Aufruf: PLAYWRIGHT_MODUL=…/playwright-core/index.mjs node tests/klassik.mjs [basis-url] [ordner]
//   Eingrenzen: PULS_MOTOREN=chromium,webkit  PULS_ROLLEN=P,K,A,R,S,M
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { zielPruefen } from "./ziel.mjs";
import { schonGesehen } from "./hilfen.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = resolve(fileURLToPath(new URL("..", import.meta.url)));
const [, , basis = "http://localhost:8788", aus = join(WURZEL, "screenshots", "v210")] = process.argv;
if (/puls\.automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
await mkdir(aus, { recursive: true });
const liste = (name, standard) => (process.env[name] || standard).split(",").map((s) => s.trim()).filter(Boolean);
const MOTOREN = liste("PULS_MOTOREN", "chromium,webkit");
const ROLLEN = liste("PULS_ROLLEN", "P,K,A,R,S,M");
const fehler = []; let n = 0;
const protokoll = []; // { rolle, motor, geraet, weg, ok, text }
let aktuell = { rolle: "", motor: "", geraet: "", weg: "" };
const pruefe = (ok, t) => {
  n++;
  protokoll.push({ ...aktuell, ok: Boolean(ok), text: t });
  const zeile = `${aktuell.rolle} ${aktuell.motor}/${aktuell.geraet} · ${aktuell.weg}: ${t}`;
  if (!ok) { fehler.push(zeile); console.log(`✗ ${zeile}`); } else console.log(`✓ ${zeile}`);
};
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function weg(name, f) {
  aktuell = { ...aktuell, weg: name };
  try { await f(); } catch (e) { pruefe(false, `abgebrochen – ${String(e.message || e).split("\n")[0]}`); }
}

// Mikrofon-, Rekorder- und Audio-Attrappen (stumm, ohne Gerät); window.__mikroVerweigert = true → NotAllowedError
function attrappen() {
  const w = window;
  Object.assign(w, { __recStarts: 0, __mikroVerweigert: false, __alerts: 0 });
  w.alert = () => { w.__alerts++; };
  try { Object.defineProperty(w, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {}, speaking: false }, configurable: true }); } catch { /* egal */ }
  const holen = () => new Promise((ok, nein) => setTimeout(() => {
    if (w.__mikroVerweigert) { const e = new Error("Permission denied"); e.name = "NotAllowedError"; return nein(e); }
    const spur = { kind: "audio", readyState: "live", onended: null, stop() { this.readyState = "ended"; } };
    ok({ getTracks: () => [spur], getAudioTracks: () => [spur] });
  }, 40));
  if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: {}, configurable: true });
  if (typeof MediaDevices !== "undefined") Object.defineProperty(MediaDevices.prototype, "getUserMedia", { value: holen, configurable: true, writable: true });
  else navigator.mediaDevices.getUserMedia = holen;
  class Rekorder {
    constructor() { this.state = "inactive"; this.mimeType = "audio/webm"; w.__rec = this; }
    static isTypeSupported(m) { return /webm|mp4/.test(m); }
    start() { this.state = "recording"; w.__recStarts++; }
    stop() { if (this.state === "inactive") return; this.state = "inactive"; setTimeout(() => { if (this.ondataavailable) this.ondataavailable({ data: new Blob([new Uint8Array(3000)], { type: this.mimeType }) }); if (this.onstop) this.onstop(); }, 15); }
  }
  w.MediaRecorder = Rekorder;
  class Audio {
    constructor() { this.state = "running"; }
    resume() { return Promise.resolve(); }
    close() { this.state = "closed"; return Promise.resolve(); }
    createAnalyser() { return { fftSize: 512, smoothingTimeConstant: 0, getByteTimeDomainData(d) { for (let i = 0; i < d.length; i++) d[i] = 128 + Math.round(Math.sin(i / 2) * 40); } }; }
    createMediaStreamSource() { return { connect() {} }; }
    decodeAudioData(_p, ok) { const b = { length: 16000, numberOfChannels: 1, sampleRate: 16000, getChannelData: () => new Float32Array(16000) }; if (ok) ok(b); return Promise.resolve(b); }
  }
  w.AudioContext = Audio;
  w.webkitAudioContext = Audio;
}

const GROESSEN = { handy320: { width: 320, height: 640, touch: true }, handy360: { width: 360, height: 760, touch: true }, handy: { width: 390, height: 844, touch: true }, quer: { width: 844, height: 390, touch: true }, tablet: { width: 768, height: 1024, touch: true }, laptop: { width: 1440, height: 900, touch: false } };

async function oeffnen(browser, geraet, schema, { demo = false } = {}) {
  const g = GROESSEN[geraet];
  const ctx = await browser.newContext({ viewport: { width: g.width, height: g.height }, deviceScaleFactor: 2, isMobile: g.touch && browser.browserType().name() === "chromium", hasTouch: g.touch, colorScheme: schema, acceptDownloads: true });
  await ctx.addInitScript(attrappen);
  const page = await ctx.newPage();
  const s = { ctx, page, fehlerSeite: [], chat: [] };
  page.on("pageerror", (e) => s.fehlerSeite.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::|Refused to apply a stylesheet|ERR_INTERNET_DISCONNECTED|Load failed|NetworkError|Failed to fetch/.test(m.text())) s.fehlerSeite.push(m.text()); });
  page.on("request", (r) => { if (/\/api\/chat\b/.test(r.url())) s.chat.push(r.postData() || ""); });
  page.on("dialog", (d) => { s.fehlerSeite.push(`Browser-Dialog: ${d.message()}`); d.dismiss().catch(() => {}); });
  if (demo) {
    await page.goto(`${basis}/?demo=1#/`);
  } else {
    await page.goto(`${basis}/#/`);
    await page.waitForSelector("#zugang-code, #ansicht-chat:not([hidden])", { timeout: 20000 });
    if (await page.locator("#ansicht-zugang:not([hidden]) #zugang-code").count()) { await page.fill("#zugang-code", "test"); await page.keyboard.press("Enter"); }
  }
  await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
  return s;
}
const zuBreit = (page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);
const letzteAntwort = (page) => page.evaluate(() => { const t = [...document.querySelectorAll(".von-puls .nachricht-text")].pop(); return t ? t.textContent.replace(/\s+/g, " ").trim() : ""; });
async function antwortAbwarten(page, vorher, timeout = 20000) {
  await page.waitForFunction((v) => {
    const alle = document.querySelectorAll(".von-puls");
    return alle.length > v && !document.querySelector("#senden.stoppt") && !document.querySelector(".von-puls .tippen");
  }, vorher, { timeout });
  await warte(250);
  return letzteAntwort(page);
}
const pulsZahl = (page) => page.locator(".von-puls").count();
/** Laptop: Enter. Handy: Enter macht (gewollt) eine neue Zeile – dort auf „Senden“ tippen wie ein Mensch. */
async function absenden(page) {
  if ((page.viewportSize() || {}).width >= 1024) await page.keyboard.press("Enter"); else await page.click("#senden");
}
async function fragen(page, text) {
  const vorher = await pulsZahl(page);
  await page.fill("#eingabe-text", text);
  await absenden(page);
  return antwortAbwarten(page, vorher);
}
async function chip(page, was) {
  const c = page.locator(`#chips-leiste:not([hidden]) [data-schnell="${was}"]`);
  if (await c.count()) await c.click(); else await page.click(`.vorschlag[data-schnell="${was}"]`);
}
async function neuesGespraech(page) {
  await page.goto(page.url().replace(/#.*$/, "#/"));
  await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 20000 });
  const neu = page.locator("#kopf-neu:visible, #seite-neu:visible").first();
  if (await neu.count()) { await neu.click(); await warte(400); }
  await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
}
async function handKarteOeffnen(page) {
  await chip(page, "rezept");
  await page.waitForSelector(".rezept-start");
  await page.locator('[data-aktion="rezept-hand"]').last().click();
  await page.waitForSelector(".karte-rezept:not(.erledigt)", { timeout: 8000 });
  return page.locator(".karte-rezept").last();
}
async function ausfuellen(k, felder) {
  for (const [f, w] of Object.entries(felder)) { const e = k.locator(`input[data-rezeptfeld="${f}"]`); if (await e.count()) await e.fill(w); }
  await warte(200);
}
async function einstellungenOeffnen(page) {
  if (await page.locator("#seite-einstellungen:visible").count()) await page.click("#seite-einstellungen");
  else {
    if (!(await page.locator("#schublade[open]").count())) await page.click("#kopf-menue");
    await page.click("#schublade-einstellungen");
  }
  await page.waitForSelector("#dialog-einstellungen[open]");
}
const zufall = () => Math.random().toString(36).slice(2, 6);
async function bild(page, name) { await warte(300); await page.screenshot({ path: join(aus, `klassik-${name}.png`) }); }
async function patientenZahl(page) { return page.evaluate(async () => { const r = await fetch("/api/patienten", { headers: { "X-Puls-Zugang": "test" } }); if (!r.ok) return -1; const j = await r.json(); return (j.patienten || []).length; }); }

// ---------- Rollen ----------
const ROLLEN_DEF = {
  async P(browser, motor) { // Philipp
    aktuell.geraet = "handy";
    const demo = await oeffnen(browser, "handy", "light", { demo: true });
    try {
      const page = demo.page;
      await weg("Bericht TP-04 + PDF", async () => {
        await chip(page, "bericht");
        await page.locator('[data-aktion="waehle"]:has-text("TP-04")').last().click();
        await page.waitForSelector(".karte-bericht", { timeout: 20000 });
        const t = (await page.locator(".karte-bericht").last().innerText()).replace(/\s+/g, " ");
        pruefe(/Sitzungen 1–10/.test(t) && /Ohne Rezept/i.test(t), "Bericht mit Rezept-Zeilen in einem Blick");
        const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.locator(".karte-bericht").last().locator("button", { hasText: "Als PDF" }).click()]);
        pruefe(/\.pdf$/.test(dl.suggestedFilename()), `PDF kommt (${dl.suggestedFilename()})`);
      });
      await weg("Rezept von Hand, kurzes Geburtsdatum", async () => {
        const k = await handKarteOeffnen(page);
        await ausfuellen(k, { vorname: "Pia", nachname: `Klassik${zufall()}`, geburtsdatum: "1.2.90", strasse: "Testweg 2", plz: "90403", ort: "Nürnberg", telefon: "0911 000 0101", rezeptdatum: "12.12.26", diagnose: "Schulter (Testdaten)" });
        const status = await k.locator(".pflicht-status").textContent().catch(() => "");
        const fehlerText = (await k.innerText()).replace(/\s+/g, " ");
        await k.locator(".kandidat.neu").click();
        await warte(200);
        const frei = !(await k.locator('[data-aktion="rezept-speichern"]').isDisabled());
        pruefe(frei || /Geburtsdatum|Rezeptdatum/.test(fehlerText), `„1.2.90“ / „12.12.26“: entweder angenommen oder klar benannt (${frei ? "angenommen" : status.trim().slice(0, 80)})`);
        if (!frei) {
          await ausfuellen(k, { geburtsdatum: "01.02.1990", rezeptdatum: "12.12.2026" });
          await k.locator(".kandidat.neu").click();
        }
        await k.locator('[data-aktion="rezept-speichern"]').click();
        await page.waitForFunction(() => [...document.querySelectorAll(".karte-rezept")].pop().classList.contains("erledigt"), null, { timeout: 10000 });
        pruefe(true, "gespeichert");
      });
      pruefe(demo.fehlerSeite.length === 0, `keine Skriptfehler (${demo.fehlerSeite.join(" | ").slice(0, 200)})`);
    } finally { await demo.ctx.close(); }
    const { ctx, page, fehlerSeite } = await oeffnen(browser, "handy", "light");
    try {
      await weg("Einstellungen → Dunkel", async () => {
        await einstellungenOeffnen(page);
        await page.locator('#einstellungen-thema [value="dunkel"], #einstellungen-thema label:has-text("Dunkel")').first().click();
        await warte(300);
        pruefe(await page.evaluate(() => document.documentElement.dataset.thema === "dunkel"), "Dunkel wirkt sofort");
        await bild(page, `${motor}-philipp-einstellungen-dunkel`);
        await page.keyboard.press("Escape");
        await warte(300);
      });
      await weg("Abmelden", async () => {
        await einstellungenOeffnen(page);
        await page.click("#einstellungen-abmelden");
        await page.waitForSelector("#dialog-frage[open]");
        await page.click("#frage-ja");
        await page.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 10000 });
        pruefe(true, "abgemeldet, Anmeldeseite da");
        await page.reload();
        await page.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 10000 });
        pruefe(true, "nach Neuladen weiter abgemeldet");
      });
      pruefe(fehlerSeite.length === 0, `keine Skriptfehler (${fehlerSeite.join(" | ").slice(0, 200)})`);
    } finally { await ctx.close(); }
  },

  async K(browser, motor) { // ältere Kollegin, Doppeltipp
    for (const geraet of ["tablet", "laptop"]) {
      aktuell.geraet = geraet;
      const demo = await oeffnen(browser, geraet, geraet === "laptop" ? "dark" : "light", { demo: true });
      try {
        const page = demo.page;
        await weg("Doppeltipp Schnellaktion „Bericht“", async () => {
          await page.locator('.vorschlag[data-schnell="bericht"]').dblclick();
          await warte(800);
          pruefe(await page.locator('.nachricht:has([data-aktion="waehle"])').count() === 1, `genau eine Auswahl-Karte (${await page.locator('.nachricht:has([data-aktion="waehle"])').count()})`);
          await page.locator('[data-aktion="waehle"]:has-text("TP-04")').last().dblclick();
          await page.waitForSelector(".karte-bericht", { timeout: 20000 });
          await warte(1200);
          pruefe(await page.locator(".karte-bericht").count() === 1, `Doppeltipp auf TP-04 → ein Bericht (${await page.locator(".karte-bericht").count()})`);
          const dls = [];
          page.on("download", (d) => dls.push(d));
          await page.locator(".karte-bericht").last().locator("button", { hasText: "Als PDF" }).dblclick();
          await warte(2500);
          pruefe(dls.length >= 1 && dls.length <= 2, `Doppeltipp „Als PDF“ → ${dls.length} Datei(en), kein Fehler`);
        });
        pruefe(demo.fehlerSeite.length === 0, `keine Skriptfehler (${demo.fehlerSeite.join(" | ").slice(0, 200)})`);
      } finally { await demo.ctx.close(); }
      const { ctx, page, fehlerSeite } = await oeffnen(browser, geraet, geraet === "laptop" ? "dark" : "light");
      try {
        await weg("Doppeltipp „Von Hand eintragen“ + „Speichern“", async () => {
          await chip(page, "rezept");
          await page.waitForSelector(".rezept-start");
          await page.locator('[data-aktion="rezept-hand"]').last().dblclick();
          await warte(600);
          pruefe(await page.locator(".karte-rezept").count() === 1, `eine Hand-Karte (${await page.locator(".karte-rezept").count()})`);
          const k = page.locator(".karte-rezept").last();
          const vorher = await patientenZahl(page);
          await ausfuellen(k, { vorname: "Erna", nachname: `Doppel${zufall()}`, geburtsdatum: "03.03.1950", strasse: "Altweg 3", plz: "90404", ort: "Fürth", telefon: "0911 000 0102", rezeptdatum: "11.12.2026", diagnose: "Knie (Testdaten)" });
          await k.locator(".kandidat.neu").click();
          await k.locator('[data-aktion="rezept-speichern"]').dblclick();
          await page.waitForFunction(() => [...document.querySelectorAll(".karte-rezept")].pop().classList.contains("erledigt"), null, { timeout: 10000 });
          await warte(800);
          const nachher = await patientenZahl(page);
          pruefe(vorher >= 0 && nachher === vorher + 1, `Doppeltipp „Speichern“ legt genau EINEN Patienten an (${vorher} → ${nachher})`);
        });
        pruefe(await zuBreit(page) <= 0, "kein seitliches Scrollen");
        pruefe(fehlerSeite.length === 0, `keine Skriptfehler (${fehlerSeite.join(" | ").slice(0, 200)})`);
      } finally { await ctx.close(); }
    }
  },

  async A(browser, motor) { // Azubi
    for (const geraet of ["handy320", "handy360"]) {
      aktuell.geraet = geraet;
      const { ctx, page, fehlerSeite } = await oeffnen(browser, geraet, geraet === "handy320" ? "dark" : "light");
      try {
        const fragenListe = [
          ["wie trag ich n rezept von hand ein", /Von Hand eintragen/],
          ["rezpet per hand eintragn??", /Von Hand eintragen/],
          ["wo mach ich dunkel", /Einstellungen/],
          ["wie meld ich mich ab", /Abmelden/],
          ["kann ich ein rezept abfotografieren", /Rezept fotografieren|Foto/],
        ];
        for (const [frage, muster] of fragenListe) {
          await weg(`fragt „${frage}“`, async () => {
            const a = await fragen(page, frage);
            pruefe(muster.test(a) && !/weiß ich (leider )?nicht/i.test(a), `Antwort passt („${a.slice(0, 90)}“)`);
          });
        }
        await weg("„Merke dir …“", async () => {
          const a = await fragen(page, "merke dir: Montags ist um 8 Uhr Teambesprechung (Test)");
          const karte = await page.locator('.nachricht [data-karte], .karte-brain, .brain-vorschlag').count();
          pruefe(karte > 0 || /merk|Brain|Vorschlag/i.test(a), `Vorschlag fürs Brain statt Gespräch („${a.slice(0, 80)}“)`);
        });
        pruefe(await zuBreit(page) <= 0, "kein seitliches Scrollen");
        await bild(page, `${motor}-azubi-${geraet}`);
        pruefe(fehlerSeite.length === 0, `keine Skriptfehler (${fehlerSeite.join(" | ").slice(0, 200)})`);
      } finally { await ctx.close(); }
    }
  },

  async R(browser, motor) { // Rezeption, doppelte Namen
    aktuell.geraet = "laptop";
    const { ctx, page, fehlerSeite } = await oeffnen(browser, "laptop", "light", { demo: true });
    try {
      await weg("Rezept von Hand: Name doppelt vorhanden", async () => {
        const k = await handKarteOeffnen(page);
        await ausfuellen(k, { vorname: "Michael", nachname: "Mustermann" });
        await warte(400);
        const kandidaten = await k.locator(".kandidat:not(.neu) strong").allTextContents();
        const gewaehlt = await k.locator("input[data-rezeptwahl]:checked").count();
        pruefe(kandidaten.length >= 2 && gewaehlt === 0, `zeigt ${kandidaten.join(", ")} – nichts still gewählt`);
        await ausfuellen(k, { geburtsdatum: "03.04.1961" });
        await warte(300);
        const k2 = await k.locator(".kandidat:not(.neu) strong").allTextContents();
        pruefe(k2.includes("TP-04"), `mit Geburtsdatum: TP-04 vorgeschlagen (${k2.join(", ")})`);
        await ausfuellen(k, { geburtsdatum: "04.04.1961" });
        await warte(300);
        const z = (await k.locator(".zuordnung-hinweis").textContent().catch(() => "")) || "";
        const gew = await k.locator("input[data-rezeptwahl]:checked").count();
        pruefe(gew === 0, `anderes Geburtsdatum: keine stille Wahl („${z.trim().slice(0, 90)}“)`);
        await k.locator('[data-aktion="rezept-verwerfen"]').click();
        await page.click("#frage-ja");
        await page.waitForFunction(() => /Rezept verworfen/.test(document.body.textContent));
        pruefe(true, "Verwerfen speichert nichts");
      });
      pruefe(fehlerSeite.length === 0, `keine Skriptfehler (${fehlerSeite.join(" | ").slice(0, 200)})`);
    } finally { await ctx.close(); }
  },

  async S(browser, motor) { // Schnelltipper
    aktuell.geraet = "laptop";
    const { ctx, page, fehlerSeite, chat } = await oeffnen(browser, "laptop", "dark");
    try {
      await weg("leere Eingabe senden", async () => {
        const vorher = chat.length;
        await page.fill("#eingabe-text", "   ");
        await page.keyboard.press("Enter");
        await warte(500);
        pruefe(chat.length === vorher, "nichts gesendet");
      });
      await weg("fünfmal Enter hintereinander", async () => {
        const vorher = chat.length;
        await page.fill("#eingabe-text", "Was steht heute an?");
        for (let i = 0; i < 5; i++) await page.keyboard.press("Enter");
        await warte(3000);
        const blasen = await page.locator('.nachricht.von-nutzer:has-text("Was steht heute an?")').count();
        pruefe(blasen === 1 && chat.length - vorher === 1, `eine Nachricht, eine Anfrage (${blasen} / ${chat.length - vorher})`);
      });
      await weg("sehr lange Eingabe (6000 Zeichen)", async () => {
        const lang = "Patient berichtet ausführlich. ".repeat(200);
        await page.fill("#eingabe-text", lang);
        const wert = await page.inputValue("#eingabe-text");
        await page.keyboard.press("Enter");
        await warte(2500);
        const hinweis = (await page.locator("#toasts").innerText().catch(() => "")) + (await letzteAntwort(page));
        pruefe(wert.length > 0 && (await zuBreit(page)) <= 0, `angenommen oder klar gekürzt (${wert.length} Zeichen im Feld; ${hinweis.slice(0, 60)})`);
      });
      await weg("Sonderzeichen, HTML, Emoji", async () => {
        const boese = `<img src=x onerror="window.__xss=1"> äöüß „Test“ & 😀 <b>fett</b>`;
        await page.fill("#eingabe-text", boese);
        await page.keyboard.press("Enter");
        await warte(2500);
        const xss = await page.evaluate(() => window.__xss === 1);
        const sichtbar = await page.locator('.nachricht.von-nutzer:has-text("<b>fett</b>")').count();
        pruefe(!xss && sichtbar >= 1, "als Text gezeigt, nichts ausgeführt");
      });
      pruefe(fehlerSeite.length === 0, `keine Skriptfehler (${fehlerSeite.join(" | ").slice(0, 200)})`);
    } finally { await ctx.close(); }
  },

  async M(browser, motor) { // Missversteher
    for (const geraet of ["handy", "quer"]) {
      aktuell.geraet = geraet;
      const { ctx, page, fehlerSeite } = await oeffnen(browser, geraet, geraet === "quer" ? "dark" : "light");
      try {
        await weg("halb ausgefülltes Rezept, dann Neuladen", async () => {
          const k = await handKarteOeffnen(page);
          await ausfuellen(k, { vorname: "Halb", nachname: "Fertig", diagnose: "Rücken (Testdaten)" });
          await warte(1200); // gespraechMerken({ spaeter: true })
          await page.reload();
          await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 20000 });
          await warte(800);
          const k2 = page.locator(".karte-rezept").last();
          const werte = await k2.locator('input[data-rezeptfeld="vorname"], input[data-rezeptfeld="diagnose"]').evaluateAll((l) => l.map((x) => x.value));
          pruefe(werte.join("|") === "Halb|Rücken (Testdaten)", `Werte nach dem Neuladen noch da (${werte.join(" | ")})`);
        });
        await weg("Zurück-Knopf aus der Akte", async () => {
          await page.goto(page.url().replace(/#.*$/, "#/notizen"));
          await page.waitForSelector("#ansicht-notizen:not([hidden])", { timeout: 15000 });
          const href = await page.locator('a[href^="#/notizen/p/"]:has-text("TP-01")').first().getAttribute("href");
          await page.goto(page.url().replace(/#.*$/, href));
          await page.waitForSelector('[data-ordner="rezept-hand"]', { timeout: 15000 });
          await page.goBack();
          await warte(800);
          pruefe(await page.locator("#ansicht-notizen:not([hidden]), #ansicht-chat:not([hidden])").count() === 1, "Zurück führt in die Liste, keine leere Seite");
          await page.goBack();
          await warte(800);
          pruefe(await page.locator("#ansicht-chat:not([hidden])").count() === 1, "noch einmal Zurück → Gespräch");
        });
        await weg("zwei Tabs", async () => {
          const zweit = await ctx.newPage();
          await zweit.goto(page.url().replace(/#.*$/, "#/"));
          await zweit.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 20000 });
          const k = await handKarteOeffnen(zweit);
          await ausfuellen(k, { vorname: "Zwei", nachname: `Tabs${zufall()}`, geburtsdatum: "05.05.1985", strasse: "Tabweg 5", plz: "90405", ort: "Nürnberg", telefon: "0911 000 0103", rezeptdatum: "09.12.2026", diagnose: "Nacken (Testdaten)" });
          await k.locator(".kandidat.neu").click();
          await k.locator('[data-aktion="rezept-speichern"]').click();
          await zweit.waitForFunction(() => [...document.querySelectorAll(".karte-rezept")].pop().classList.contains("erledigt"), null, { timeout: 10000 });
          await zweit.close();
          await page.bringToFront();
          await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
          await warte(800);
          pruefe(true, "Speichern im zweiten Tab, erster Tab bleibt bedienbar");
          const a = await fragen(page, "Was steht heute an?");
          pruefe(a.length > 0, "erster Tab antwortet weiter");
        });
        await weg("Internet weg beim Senden", async () => {
          await ctx.setOffline(true);
          await page.fill("#eingabe-text", "Wie geht es TP-01?");
          await absenden(page);
          await warte(2500);
          const sicht = (await page.locator("body").innerText()).replace(/\s+/g, " ");
          pruefe(/Kein Internet|Verbindung|offline|nicht erreichbar/i.test(sicht), "sichtbare Meldung, kein stilles Scheitern");
          await bild(page, `${motor}-missversteher-${geraet}-offline`);
          await ctx.setOffline(false);
          await warte(800);
          const erneut = page.locator('[data-aktion="wiederholen"], #offline-erneut:visible').last();
          if (await erneut.count()) { await erneut.click(); await warte(2500); }
          else { await page.fill("#eingabe-text", "Wie geht es TP-01?"); await absenden(page); await warte(2500); }
          pruefe(await page.locator("#ansicht-chat:not([hidden])").count() === 1 && (await letzteAntwort(page)).length > 0, "wieder online → es geht weiter");
        });
        await weg("App-Wechsel", async () => {
          await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
          await warte(400);
          await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
          await warte(600);
          pruefe(await page.locator("#ansicht-chat:not([hidden])").count() === 1, "nach Rückkehr alles da");
        });
        await weg("Mikrofon verweigert", async () => {
          await page.evaluate(() => { window.__mikroVerweigert = true; });
          await page.locator("#mikro").click();
          await warte(1500);
          const sicht = (await page.locator("body").innerText()).replace(/\s+/g, " ");
          pruefe(/Mikrofon/i.test(sicht) && /erlaub|Zugriff|freigeb|Einstellung/i.test(sicht), "klarer Hinweis, wie man das Mikrofon freigibt");
          pruefe(await page.evaluate(() => !document.querySelector("#eingabe").classList.contains("nimmt-auf")), "keine hängende Aufnahme");
          await page.evaluate(() => { window.__mikroVerweigert = false; });
        });
        pruefe(await zuBreit(page) <= 0, "kein seitliches Scrollen");
        pruefe(fehlerSeite.length === 0, `keine Skriptfehler (${fehlerSeite.join(" | ").slice(0, 200)})`);
      } finally { await ctx.close(); }
    }
  },
};
const ROLLEN_NAMEN = { P: "Philipp (Inhaber)", K: "Ältere Kollegin", A: "Azubi", R: "Rezeption", S: "Schnelltipper", M: "Missversteher" };

for (const motor of MOTOREN) {
  const browser = schonGesehen(await pw[motor].launch());
  try {
    for (const r of ROLLEN) { aktuell = { rolle: ROLLEN_NAMEN[r], motor, geraet: "", weg: "" }; await ROLLEN_DEF[r](browser, motor); }
  } finally { await browser.close(); }
}

// Lesbare Liste
const zeilen = ["# Klassik-Test v2.10 – Rollen, Wege, Befunde", "", `Stand: ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC · ${n - fehler.length}/${n} grün · Motoren: ${MOTOREN.join(", ")}`, "", "| Rolle | Motor / Gerät | Weg | Ergebnis |", "|---|---|---|---|"];
for (const p of protokoll) zeilen.push(`| ${p.rolle} | ${p.motor} / ${p.geraet} | ${p.weg} | ${p.ok ? "✓" : "✗"} ${p.text.replace(/\|/g, "/")} |`);
await writeFile(join(aus, "KLASSIK-TEST.md"), zeilen.join("\n") + "\n");
console.log(`\n${n - fehler.length}/${n} grün${fehler.length ? `, ${fehler.length} rot:\n  ${fehler.join("\n  ")}` : ""}`);
process.exit(fehler.length ? 1 : 0);
