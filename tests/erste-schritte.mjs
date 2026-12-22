// v2.12 – Erste Schritte (Chromium + WebKit): Rundgang, Hinweis auf der Startseite, Anleitung „als App“, Hilfe. Nur lokal.
//   1  Nach der ersten Anmeldung öffnet sich der Rundgang von selbst (390 und 320 px): vier Karten, „Los geht’s“, gemerkt
//   2  Schließen (Überspringen, ×, Esc, daneben), Zurück, Pfeiltasten, Wischen        3  Doppelt tippen überspringt nichts
//   4  Mittendrin neu geladen: beim nächsten Start noch einmal
//   5  Nicht von selbst: Demo, vorhandene Gespräche, installierte iPhone-App (dort „Neu hier?“), weitergegebenes Gerät
//   6  Wieder aufrufbar (Einstellungen, Hilfe), danach am selben Ort, Tastatur-Fokus nicht verloren
//   7  Installations-Hinweis: nur am Handy, ×, „So geht’s“, höchstens drei Tage, nie in der installierten App
//   8  Anleitung je Gerät und Browser, Installieren-Knopf, Adresse kopieren
//   9  Hilfe-Seite: zehn Fragen, auf/zu, Direktlink, Zurück, Menü am Handy und am Laptop, Hell/Dunkel
//  10  Nichts ploppt (layout-shift in Chromium, Positionen in beiden)     11  Passt überall (6 Größen × hell/dunkel)
//  12  Weniger Bewegung                                                    13  Keine Seitenfehler, keine CSP-Meldungen
// Der Service Worker ist in allen Kontexten gesperrt (ihn prüft tests/app-huelle.mjs). tests/hilfen.mjs (schonGesehen) wird
// hier absichtlich nicht benutzt: Es geht gerade um den ersten Start.
// Aufruf: PLAYWRIGHT_MODUL=… node tests/erste-schritte.mjs [basis-url] [screenshot-ordner bei Rot]
//   Server: cd worker && npm run lokal (Code „test“). PULS_MOTOREN=chromium,webkit · PULS_NUR=1,2,… (einzelne Abschnitte)
//   PULS_BAHNEN=2 (so viele Abschnitte nebeneinander; 1 zum Eingrenzen)
import { AsyncLocalStorage } from "node:async_hooks";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { zielPruefen } from "./ziel.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const [, , basis = "http://localhost:8788", aus = ""] = process.argv;
if (/puls\.automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
if (aus) await mkdir(aus, { recursive: true });
const MOTOREN = (process.env.PULS_MOTOREN || "chromium,webkit").split(",").map((s) => s.trim()).filter(Boolean);
const NUR = (process.env.PULS_NUR || "1,2,3,4,5,6,7,8,9,10,11,12").split(",").map((s) => s.trim());
const fehler = []; let n = 0;
// Zwei Abschnitte laufen nebeneinander (jeder auf eigenen Geräten); ausgegeben wird in fester Reihenfolge je Abschnitt.
const BAHNEN = Number(process.env.PULS_BAHNEN || 2);
const lauf = new AsyncLocalStorage(); // { zeilen, kontexte } des laufenden Abschnitts
const pruefe = (ok, t) => {
  n++; if (!ok) fehler.push(t);
  const zeile = `${ok ? "✓" : "✗"} ${t}`, a = lauf.getStore();
  if (a) a.zeilen.push(zeile); else console.log(zeile);
  return ok;
};
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Geräte ----------
const IOS = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
const AND = "AppleWebKit/537.36 (KHTML, like Gecko)";
const UA = {
  iphone: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) ${IOS} Version/18.5 Mobile/15E148 Safari/604.1`,
  ipad: `Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) ${IOS} Version/18.5 Mobile/15E148 Safari/604.1`,
  ipadWieMac: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${IOS} Version/18.5 Safari/605.1.15`,
  iphoneChrome: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) ${IOS} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`,
  android: `Mozilla/5.0 (Linux; Android 10; K) ${AND} Chrome/140.0.0.0 Mobile Safari/537.36`,
  samsung: `Mozilla/5.0 (Linux; Android 14; SM-S911B) ${AND} SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36`,
  firefoxAndroid: "Mozilla/5.0 (Android 14; Mobile; rv:141.0) Gecko/141.0 Firefox/141.0",
  inAppIphone: `Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) ${IOS} Mobile/15E148 Instagram 360.0.0.0`,
  inAppAndroid: `Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) ${AND} Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 [FBAN/FB4A;FBAV/500.0]`,
  macSafari: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${IOS} Version/18.5 Safari/605.1.15`,
  macFirefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:141.0) Gecko/20100101 Firefox/141.0",
};
const TITEL = ["Halten, sprechen, loslassen", "Rezept einfach fotografieren", "Der Bericht kommt aus den Notizen", "Frag das Brain"];
const CHAT = "#ansicht-chat:not([hidden]) #eingabe-text";
const RUND = "#dialog-rundgang";
const HINWEIS = "#start-hinweis";

// ---------- Seite ----------
const meldungen = []; // pageerror und CSP über alle Kontexte
const HARMLOS = /due to access control checks|Refused to apply a stylesheet/;
let motorName = "";

/**
 * Frisches Gerät. lager: localStorage-Vorbelegung (nur beim ersten Laden), angemeldet: Code schon gespeichert,
 * app: installiert („iphone“ = navigator.standalone, „anzeige“ = display-mode), beruehrpunkte: navigator.maxTouchPoints.
 */
async function geraet(browser, { ua, breite = 390, hoehe = 844, schema = "light", ruhe = false, lager = {}, angemeldet = false, app = "", beruehrpunkte = 0, mobil = breite < 768, beruehrung = breite < 1024 } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: breite, height: hoehe }, isMobile: mobil, hasTouch: beruehrung, colorScheme: schema,
    reducedMotion: ruhe ? "reduce" : "no-preference", serviceWorkers: "block", ...(ua ? { userAgent: ua } : {}),
  });
  const vor = { ...(angemeldet ? { "puls.zugang": "test" } : {}), ...lager };
  await ctx.addInitScript(({ vor, app, beruehrpunkte }) => {
    try { Object.defineProperty(window, "speechSynthesis", { value: undefined, configurable: true }); } catch { /* egal */ }
    try {
      if (!sessionStorage.getItem("test.vorbelegt")) {
        sessionStorage.setItem("test.vorbelegt", "1");
        for (const [k, v] of Object.entries(vor)) localStorage.setItem(k, v);
      }
    } catch { /* about:blank */ }
    if (app === "iphone") Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true });
    if (app === "anzeige") {
      const echt = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q === "(display-mode: standalone)" ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : echt(q));
    }
    if (beruehrpunkte) Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: () => beruehrpunkte, configurable: true });
    window.__kopiert = [];
    if (navigator.clipboard) Object.defineProperty(navigator.clipboard, "writeText", { value: async (t) => { window.__kopiert.push(t); }, configurable: true });
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    // Verschiebungen sammeln (nur Chromium kennt layout-shift)
    window.__cls = [];
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) window.__cls.push({ v: e.value, wer: (e.sources || []).map((s) => (s.node && (s.node.id || s.node.className || s.node.nodeName)) || "?").join(",") });
      }).observe({ type: "layout-shift", buffered: true });
    } catch { /* WebKit */ }
  }, { vor, app, beruehrpunkte });
  if (lauf.getStore()) lauf.getStore().kontexte.push(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  const wo = `${motorName} ${breite}×${hoehe}`;
  page.on("pageerror", (e) => { if (!HARMLOS.test(e.message)) meldungen.push(`${wo}: ${e.message}`); });
  page.on("console", (m) => { const t = m.text(); if (/Content.Security.Policy|Refused to /i.test(t) && !HARMLOS.test(t)) meldungen.push(`${wo}: ${t}`); });
  return { ctx, page };
}
async function zu(ctx) {
  for (const p of ctx.pages()) {
    const csp = await p.evaluate(() => window.__csp || []).catch(() => []);
    // die Stil-Meldung von WebKit beim Bildschirmfoto ist bekannt und harmlos
    for (const c of csp) if (!(motorName === "webkit" && /^style-src/.test(c))) meldungen.push(`${motorName}: CSP ${c}`);
  }
  await ctx.close();
}
const zweiBilder = (page) => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
/** Warten, bis keine endliche Animation mehr läuft. */
const ausgelaufen = (page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getComputedTiming().iterations === Infinity));
/** Start ist durch: Gespräch da, Schriften geladen, Rundgang (falls fällig) wäre offen. */
async function gestartet(page) {
  await page.waitForSelector("#ansicht-chat:not([hidden]) #eingabe-text, #ansicht-notizen:not([hidden]), #ansicht-hilfe:not([hidden])", { state: "attached" });
  await page.evaluate(() => document.fonts.ready);
  await zweiBilder(page);
  await warte(500);
}
async function laden(page, pfad = "/#/") {
  await page.goto(`${basis}${pfad}`);
  await gestartet(page);
}
async function neuLaden(page) {
  await page.reload();
  await gestartet(page);
}
async function anmelden(page) {
  await page.waitForSelector("#zugang-code", { state: "visible" });
  await page.fill("#zugang-code", "test");
  await page.click("#zugang-weiter");
  await gestartet(page);
}
const offen = (page, id = RUND) => page.evaluate((s) => Boolean(document.querySelector(s) && document.querySelector(s).open), id);
const lager = (page, k) => page.evaluate((s) => localStorage.getItem(s), k);
const warteZu = (page, id = RUND) => page.waitForFunction((s) => { const d = document.querySelector(s); return !d || !d.open; }, id);
/** „gesehen“ merkt erst das close-Ereignis, das kurz nach dem Schließen kommt – darauf warten, dann den Stand lesen. */
async function gemerkt(page, k, soll) {
  await page.waitForFunction(([k, soll]) => localStorage.getItem(k) === soll, [k, soll], { timeout: 5000 }).catch(() => {});
  return lager(page, k);
}
/** Welche Karte ist vorn? Wartet, bis genau sie auch zu sehen ist. */
async function karte(page, nr) {
  try {
    await page.waitForFunction((i) => {
      const d = document.querySelector("#dialog-rundgang");
      if (!d || !d.open) return false;
      return [...d.querySelectorAll(".rundgang-karte")].every((k, j) => { const s = getComputedStyle(k); return j === i ? s.visibility === "visible" && Number(s.opacity) > 0.99 && !k.inert : s.visibility === "hidden" && k.inert; });
    }, nr, { timeout: 6000 });
    return true;
  } catch { return false; }
}
const vorne = (page) => page.evaluate(() => [...document.querySelectorAll("#dialog-rundgang .rundgang-karte")].findIndex((k) => k.classList.contains("aktiv")));
/** Ein bewusster Tipp: später als die Doppeltipp-Sperre (350 ms) nach dem letzten Wechsel. */
async function tipp(page, was) { await warte(420); await page.click(`${RUND} [data-rundgang="${was}"]`); }
/** Gerät, auf dem der Rundgang gleich nach dem Laden offen ist (beim letzten Mal mittendrin abgebrochen). */
async function mitRundgang(browser, opt = {}) {
  const g = await geraet(browser, { ...opt, angemeldet: true, lager: { "puls.rundgang": "offen", ...(opt.lager || {}) } });
  await laden(g.page);
  await g.page.waitForSelector(`${RUND}[open]`);
  await karte(g.page, 0);
  return g;
}
const startMasse = (page) => page.evaluate(() => [...document.querySelectorAll("#gruss, #start-hinweis:not([hidden]), #vorschlaege .vorschlag")].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((z) => Math.round(z * 10) / 10).join(" "); }).join(" | "));
const hinweis = (page) => page.evaluate(() => { const k = document.querySelector("#start-hinweis"); return { da: !k.hidden && k.getBoundingClientRect().height > 20, art: k.dataset.art || "", text: k.textContent.replace(/\s+/g, " ").trim() }; });
async function einstellungen(page, breite) {
  if (breite >= 1024) await page.click("#seite-einstellungen");
  else {
    if (!await offen(page, "#schublade")) {
      await page.click("#kopf-menue");
      await page.waitForSelector("#schublade[open]");
      await ausgelaufen(page);
    }
    await page.click("#schublade-einstellungen");
  }
  await page.waitForSelector("#dialog-einstellungen[open]");
  await ausgelaufen(page);
}

/**
 * Passt das? Kein seitliches Scrollen, Dialog ganz im Bild, Knöpfe nicht abgeschnitten und (am Handy) 44×44 treffbar.
 * Gibt die Mängel als Liste zurück.
 */
const maengel = (page, { dialog = "", wurzel, knoepfe, gross }) => page.evaluate(({ dialog, wurzel, knoepfe, gross }) => {
  const aus = [];
  const de = document.documentElement;
  if (de.scrollWidth > innerWidth) aus.push(`Seite scrollt seitlich (${de.scrollWidth} > ${innerWidth})`);
  if (dialog) {
    const d = document.querySelector(dialog);
    if (!d || !d.open) return [`${dialog} nicht offen`];
    const r = d.getBoundingClientRect();
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) aus.push(`${dialog} ragt aus dem Bild (${[r.left, r.top, r.right, r.bottom].map(Math.round)})`);
    if (d.scrollWidth > d.clientWidth + 1) aus.push(`${dialog} scrollt seitlich`);
  }
  const w = document.querySelector(wurzel);
  const sichtbar = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !e.closest("[inert]");
  const name = (e) => `„${(e.getAttribute("aria-label") || e.textContent).trim().slice(0, 30)}“`;
  for (const e of w.querySelectorAll("button, h1, h2, strong")) {
    if (!sichtbar(e)) continue;
    if (e.clientWidth && e.scrollWidth > e.clientWidth + 1) aus.push(`${name(e)} abgeschnitten (${e.scrollWidth} > ${e.clientWidth})`);
    const r = e.getBoundingClientRect();
    if (r.left < -0.5 || r.right > innerWidth + 0.5) aus.push(`${name(e)} ragt seitlich hinaus`);
  }
  const ziele = [...w.querySelectorAll(knoepfe)].filter(sichtbar);
  if (!ziele.length) aus.push(`keine Knöpfe unter ${wurzel}`);
  for (const k of ziele) {
    k.scrollIntoView({ block: "nearest" });
    const r = k.getBoundingClientRect();
    if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) aus.push(`${name(k)} nicht ins Bild zu holen`);
    if (!gross || (r.width >= 43.5 && r.height >= 43.5)) continue;
    // kleiner gezeichnet: zählt die Trefferfläche (z. B. ::after)?
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const trifft = [[-21.5, 0], [21.5, 0], [0, -21.5], [0, 21.5]].every(([x, y]) => { const t = document.elementFromPoint(cx + x, cy + y); return t && (t === k || k.contains(t)); });
    if (!trifft) aus.push(`${name(k)} nur ${Math.round(r.width)}×${Math.round(r.height)} px`);
  }
  return aus;
}, { dialog, wurzel, knoepfe, gross });

// =====================================================================================================================
let browser;
let aufgaben = [];
function abschnitt(nr, f) {
  if (NUR.includes(String(nr))) aufgaben.push([nr, f]);
}
async function ausfuehren() {
  const fertig = aufgaben.map(() => null);
  let naechste = 0, gedruckt = 0;
  const bahn = async () => {
    while (naechste < aufgaben.length) {
      const i = naechste++, [nr, f] = aufgaben[i];
      const a = { zeilen: [], kontexte: [] };
      await lauf.run(a, async () => {
        try { await f(); } catch (e) { pruefe(false, `${motorName} Abschnitt ${nr}: abgebrochen – ${String(e.message || e).split("\n").slice(0, 3).join(" ")}`); }
      });
      for (const c of a.kontexte) await c.close().catch(() => {});
      fertig[i] = a.zeilen;
      while (gedruckt < fertig.length && fertig[gedruckt]) for (const z of fertig[gedruckt++]) console.log(z);
    }
  };
  await Promise.all(Array.from({ length: BAHNEN }, bahn));
  aufgaben = [];
}

for (const motor of MOTOREN) {
  motorName = motor;
  browser = await pw[motor].launch();

  // 1 Erste Anmeldung: Rundgang von selbst, vier Karten, „Los geht’s“
  abschnitt(1, async () => {
    for (const [breite, hoehe] of [[390, 844], [320, 568]]) {
      const wo = `${motor} ${breite}×${hoehe}`;
      const { ctx, page } = await geraet(browser, { ua: UA.iphone, breite, hoehe });
      await page.goto(`${basis}/#/`);
      await anmelden(page);
      const auf = await offen(page);
      pruefe(auf && await karte(page, 0), `${wo}: nach der ersten Anmeldung öffnet sich der Rundgang von selbst`);
      if (!auf) { await zu(ctx); continue; }
      const gesehen = [];
      for (let i = 0; i < 4; i++) {
        if (!await karte(page, i)) break;
        gesehen.push(await page.evaluate(() => {
          const d = document.querySelector("#dialog-rundgang");
          return { titel: d.querySelector(".rundgang-karte.aktiv h2").textContent, punkte: d.querySelector(".rundgang-punkte").getAttribute("aria-label"), links: d.querySelector('[data-rundgang="links"]').textContent, weiter: d.querySelector('[data-rundgang="weiter"]').textContent };
        }));
        if (i < 3) await tipp(page, "weiter");
      }
      const zahl = await page.locator(`${RUND} .rundgang-karte`).count();
      pruefe(zahl === 4 && gesehen.map((g) => g.titel).join("|") === TITEL.join("|"), `${wo}: genau vier Karten – Diktieren, Rezept, Bericht, Brain (${zahl}: ${gesehen.map((g) => g.titel).join(" / ")})`);
      pruefe(gesehen.map((g) => g.punkte).join("|") === [1, 2, 3, 4].map((i) => `Karte ${i} von 4`).join("|") && gesehen.map((g) => g.links).join() === "Überspringen,Zurück,Zurück,Zurück" && gesehen.map((g) => g.weiter).join() === "Weiter,Weiter,Weiter,Los geht’s",
        `${wo}: Knöpfe und Punkte je Karte richtig (Überspringen/Zurück · Weiter/Los geht’s · „Karte i von 4“)`);
      await tipp(page, "weiter");
      await warteZu(page);
      pruefe(await gemerkt(page, "puls.rundgang", "gesehen") === "gesehen", `${wo}: „Los geht’s“ schließt, gemerkt als „gesehen“`);
      await neuLaden(page);
      pruefe(!await offen(page), `${wo}: nach dem Neuladen kommt der Rundgang nicht wieder`);
      await zu(ctx);
    }
  });

  // 2 Schließen, Zurück, Pfeiltasten, Wischen
  abschnitt(2, async () => {
    const wo = `${motor} Rundgang`;
    const { ctx, page } = await mitRundgang(browser, { ua: UA.iphone });
    const nochmal = async () => { await page.evaluate(() => localStorage.setItem("puls.rundgang", "offen")); await neuLaden(page); await page.waitForSelector(`${RUND}[open]`); await karte(page, 0); };
    const wege = [
      ["„Überspringen“ auf Karte 1", () => tipp(page, "links")],
      ["„×“", () => page.click(`${RUND} [data-rundgang="zu"]`)],
      ["die Esc-Taste", () => page.keyboard.press("Escape")],
      ["ein Tipp neben den Dialog", () => page.mouse.click(8, 8)],
    ];
    for (let i = 0; i < wege.length; i++) {
      if (i) await nochmal();
      await ausgelaufen(page);
      await wege[i][1]();
      let zuGing = true;
      await warteZu(page).catch(() => { zuGing = false; });
      const stand = await gemerkt(page, "puls.rundgang", "gesehen");
      await neuLaden(page);
      pruefe(zuGing && stand === "gesehen" && !await offen(page), `${wo}: ${wege[i][0]} schließt, bleibt auch nach Neuladen weg (${stand})`);
    }
    await nochmal();
    await ausgelaufen(page);
    const r = await page.locator(RUND).boundingBox();
    for (const [x, y] of [[r.x + 24, r.y + r.height - 4], [r.x + r.width / 2, r.y + r.height - 4], [r.x + 4, r.y + r.height / 2]]) await page.mouse.click(x, y);
    await warte(400);
    pruefe(await offen(page) && await vorne(page) === 0, `${wo}: ein Tipp auf freie Stellen im Dialog schließt ihn nicht`);

    await tipp(page, "weiter"); await karte(page, 1);
    await tipp(page, "links");
    pruefe(await karte(page, 0) && await offen(page), `${wo}: „Zurück“ auf Karte 2 führt zu Karte 1`);

    await page.keyboard.press("ArrowLeft");
    await warte(300);
    const links0 = await offen(page) && await vorne(page) === 0;
    await page.keyboard.press("ArrowRight"); const r1 = await karte(page, 1);
    await page.keyboard.press("ArrowRight"); const r2 = await karte(page, 2);
    await page.keyboard.press("ArrowLeft"); const l1 = await karte(page, 1);
    pruefe(links0 && r1 && r2 && l1, `${wo}: Pfeiltasten rechts/links blättern, links auf Karte 1 tut nichts`);
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
    await warte(300);
    pruefe(await karte(page, 3) && await offen(page), `${wo}: Pfeil rechts auf der letzten Karte schließt nicht versehentlich`);
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
    await karte(page, 0);

    // Wischen: in Chromium echte Berührung (auch touch-action zählt), in WebKit nachgestellte Zeiger-Ereignisse
    const cdp = motor === "chromium" ? await ctx.newCDPSession(page) : null;
    const wisch = async (dx, dy = 0) => {
      const b = await page.locator(`${RUND} .rundgang-karten`).boundingBox();
      const x = b.x + b.width / 2 - dx / 2, y = b.y + b.height / 2 - dy / 2;
      if (cdp) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / 6, y: y + (dy * i) / 6 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await page.evaluate(({ x, y, dx, dy }) => {
          const ziel = document.elementFromPoint(x, y);
          const e = (art, px, py) => ziel.dispatchEvent(new PointerEvent(art, { bubbles: true, pointerId: 7, pointerType: "touch", clientX: px, clientY: py }));
          e("pointerdown", x, y); e("pointerup", x + dx, y + dy);
        }, { x, y, dx, dy });
      }
      await warte(400);
    };
    await wisch(-160); const w1 = await vorne(page);
    await wisch(-160); const w2 = await vorne(page);
    await wisch(160); const w3 = await vorne(page);
    pruefe(w1 === 1 && w2 === 2 && w3 === 1, `${wo}: Wischen nach links blättert weiter, nach rechts zurück (${w1},${w2},${w3}; erwartet 1,2,1)`);
    await wisch(-20); const k1 = await vorne(page);
    await wisch(-30, -140); const k2 = await vorne(page);
    pruefe(k1 === 1 && k2 === 1 && await offen(page), `${wo}: kurzes oder senkrechtes Wischen blättert nicht (${k1},${k2})`);
    await zu(ctx);
  });

  // 3 Doppelt tippen
  abschnitt(3, async () => {
    const wo = `${motor} Doppeltipp`;
    const { ctx, page } = await mitRundgang(browser, { ua: UA.iphone });
    /** Zwei Klicks mit ~120 ms Abstand in der Seite; war der Rechner zu langsam (>300 ms), noch einmal von derselben Karte. */
    const doppelt = async (was, vonKarte) => {
      for (let versuch = 0; versuch < 5; versuch++) {
        await karte(page, vonKarte);
        await warte(420);
        const abstand = await page.evaluate((was) => new Promise((ok) => {
          const k = document.querySelector(`#dialog-rundgang [data-rundgang="${was}"]`);
          const t = performance.now();
          k.click();
          setTimeout(() => { const d = performance.now() - t; k.click(); ok(d); }, 120);
        }), was);
        await warte(300);
        if (abstand < 300) return { abstand, nun: await vorne(page), auf: await offen(page) };
        await page.keyboard.press(vonKarte === 0 ? "ArrowLeft" : "ArrowRight");
      }
      return { abstand: -1, nun: -1, auf: false };
    };
    const a = await doppelt("weiter", 0);
    pruefe(a.auf && a.nun === 1, `${wo}: zweimal „Weiter“ kurz hintereinander geht nur eine Karte weiter (Karte ${a.nun + 1})`);
    const b = await doppelt("links", 1);
    pruefe(b.auf && b.nun === 0, `${wo}: zweimal „Zurück“ auf Karte 2 landet auf Karte 1 und schließt nicht über „Überspringen“`);
    await karte(page, 0); await warte(420);
    await page.dblclick(`${RUND} [data-rundgang="weiter"]`);
    await warte(300);
    pruefe(await offen(page) && await vorne(page) === 1, `${wo}: echter Doppelklick auf „Weiter“ überspringt nichts (Karte ${await vorne(page) + 1})`);
    await zu(ctx);
  });

  // 4 Mittendrin weg
  abschnitt(4, async () => {
    const wo = `${motor} mittendrin`;
    const { ctx, page } = await geraet(browser, { ua: UA.android });
    await page.goto(`${basis}/#/`);
    await anmelden(page);
    await karte(page, 0);
    await tipp(page, "weiter"); await karte(page, 1);
    const stand = await lager(page, "puls.rundgang");
    await neuLaden(page);
    pruefe(stand === "offen" && await offen(page) && await karte(page, 0), `${wo}: auf Karte 2 neu geladen – der Rundgang ist wieder da (gemerkt „${stand}“)`);
    await zu(ctx);
  });

  // 5 Nicht von selbst
  abschnitt(5, async () => {
    {
      const { ctx, page } = await geraet(browser, { ua: UA.iphone, lager: { "puls.rundgang": "offen" } });
      await laden(page, "/?demo=1#/");
      await page.waitForSelector("body.demo");
      pruefe(!await offen(page) && !(await hinweis(page)).da, `${motor} Demo: kein Rundgang (auch nicht nach Abbruch) und kein Hinweis`);
      await zu(ctx);
    }
    {
      // Gespräch anlegen, dann mit und ohne Löschen abmelden
      const { ctx, page } = await geraet(browser, { breite: 1440, hoehe: 900 });
      await page.goto(`${basis}/#/`);
      await anmelden(page);
      await page.click(`${RUND} [data-rundgang="zu"]`);
      await warteZu(page);
      await page.fill("#eingabe-text", "Wer bist du?");
      await page.click("#senden");
      await page.waitForFunction(() => location.hash.startsWith("#/gespraech/") && !document.querySelector("#senden.stoppt"));
      const abmelden = async (loeschen) => {
        await einstellungen(page, 1440);
        await page.click("#einstellungen-abmelden");
        await page.waitForSelector("#dialog-frage[open]");
        await page.setChecked("#frage-haken", loeschen);
        await page.click("#frage-ja");
        await page.waitForSelector("#zugang-code", { state: "visible" });
      };
      await abmelden(false);
      await page.evaluate(() => localStorage.removeItem("puls.rundgang"));
      await anmelden(page);
      const gespraeche = await page.locator("#seiten-gespraeche [data-gespraech]").count();
      pruefe(gespraeche > 0 && !await offen(page), `${motor}: neu angemeldet, aber es liegen schon Gespräche auf dem Gerät (${gespraeche}) – kein Rundgang`);
      await abmelden(true);
      const gemerkt = await lager(page, "puls.rundgang");
      await anmelden(page);
      const h = await hinweis(page);
      pruefe(gemerkt === "anbieten" && !await offen(page) && h.da && h.art === "rundgang" && /Neu hier\?/.test(h.text), `${motor}: Gerät weitergegeben (abgemeldet und gelöscht) – „Neu hier?“ statt Rundgang (${gemerkt}, „${h.text}“)`);
      await page.click(`${HINWEIS} [data-start="rundgang"]`);
      pruefe(await karte(page, 0), `${motor}: „Ansehen“ bei „Neu hier?“ öffnet den Rundgang`);
      await zu(ctx);
    }
    {
      const { ctx, page } = await geraet(browser, { ua: UA.iphone, app: "iphone" });
      await page.goto(`${basis}/#/`);
      await anmelden(page);
      pruefe(!await offen(page) && await lager(page, "puls.rundgang") === "anbieten", `${motor} installierte iPhone-App: der Rundgang drängt sich nicht auf`);
      const h1 = await hinweis(page);
      pruefe(h1.da && /Neu hier\?/.test(h1.text), `${motor} installierte iPhone-App: gleich beim ersten Start steht „Neu hier?“ auf der Startseite (da: ${h1.da}, „${h1.text}“)`);
      await neuLaden(page);
      const h2 = await hinweis(page);
      pruefe(!await offen(page) && h2.da && h2.art === "rundgang" && /Neu hier\?/.test(h2.text), `${motor} installierte iPhone-App: beim nächsten Start steht „Neu hier?“ da`);
      await page.click(`${HINWEIS} [data-start="weg"]`);
      await page.waitForSelector(HINWEIS, { state: "hidden" });
      await neuLaden(page);
      pruefe(!(await hinweis(page)).da && !await offen(page) && await lager(page, "puls.rundgang") === "gesehen", `${motor} installierte iPhone-App: „Neu hier?“ ausgeblendet bleibt weg`);
      await zu(ctx);
    }
  });

  // 6 Wieder aufrufbar, gleicher Ort, Fokus
  abschnitt(6, async () => {
    for (const [breite, hoehe] of [[1440, 900], [390, 844]]) {
      const wo = `${motor} ${breite} px`;
      const { ctx, page } = await geraet(browser, { breite, hoehe, angemeldet: true, lager: { "puls.rundgang": "gesehen", "puls.app-hinweis": "weg" } });
      await laden(page, "/#/notizen");
      await page.waitForSelector("#ansicht-notizen", { state: "visible" }).catch(() => {});
      await page.waitForFunction(() => !document.querySelector("#ansicht-notizen").hidden);
      const fokus = () => page.evaluate(() => { const a = document.activeElement; return a && a !== document.body && !a.closest("dialog:not([open]), [hidden]") ? a.id || a.textContent.trim().slice(0, 30) || a.tagName : ""; });
      const druecken = async (sel) => { await page.focus(sel); await page.keyboard.press("Enter"); };
      // alles mit der Tastatur
      if (breite < 1024) {
        await druecken("#kopf-menue");
        await page.waitForSelector("#schublade[open]");
        await ausgelaufen(page);
        await druecken("#schublade-einstellungen");
      } else await druecken("#seite-einstellungen");
      await page.waitForSelector("#dialog-einstellungen[open]");
      await ausgelaufen(page);
      await druecken("#einstellungen-rundgang");
      await page.waitForSelector(`${RUND}[open]`);
      const auf = await karte(page, 0) && !await offen(page, "#dialog-einstellungen");
      await page.keyboard.press("Escape");
      await warteZu(page);
      await ausgelaufen(page);
      await zweiBilder(page);
      const da = await page.evaluate(() => location.hash === "#/notizen" && !document.querySelector("#ansicht-notizen").hidden);
      pruefe(auf && da, `${wo}: Rundgang aus den Einstellungen – öffnet bei Karte 1, danach wieder in den Notizen`);
      const f1 = await fokus();
      pruefe(Boolean(f1) && (breite >= 1024 || f1 === "kopf-menue"), `${wo}: … und der Tastatur-Fokus liegt nicht im Nirgendwo (${f1 || "body"})`);
      if (breite < 1024) pruefe(!await offen(page, "#schublade"), `${wo}: … das Menü, aus dem die Einstellungen kamen, ist mit zugegangen`);
      // von der Hilfe-Seite
      await page.evaluate(() => { location.hash = "#/hilfe"; });
      await page.waitForSelector('#ansicht-hilfe [data-hilfe="rundgang"]');
      await druecken('#ansicht-hilfe [data-hilfe="rundgang"]');
      await page.waitForSelector(`${RUND}[open]`);
      const auf2 = await karte(page, 0);
      await warte(420);
      await page.focus(`${RUND} [data-rundgang="zu"]`);
      await page.keyboard.press("Enter");
      await warteZu(page);
      await ausgelaufen(page);
      await zweiBilder(page);
      const f2 = await page.evaluate(() => ({ hash: location.hash, auf: document.activeElement && document.activeElement.dataset.hilfe }));
      pruefe(auf2 && f2.hash === "#/hilfe" && f2.auf === "rundgang", `${wo}: Rundgang von der Hilfe-Seite – danach wieder dort, Fokus auf „Rundgang ansehen“ (${f2.hash}, ${f2.auf || "anderswo"})`);
      await zu(ctx);
    }
  });

  // 7 Installations-Hinweis
  abschnitt(7, async () => {
    const basisLager = { "puls.rundgang": "gesehen" };
    for (const [art, ua] of [["iPhone Safari", UA.iphone], ["Android Chrome", UA.android]]) {
      const { ctx, page } = await geraet(browser, { ua, angemeldet: true, lager: basisLager });
      await laden(page);
      const h = await hinweis(page);
      pruefe(h.da && h.art === "app" && /als App/.test(h.text), `${motor} ${art}: Hinweis „als App“ steht auf der Startseite („${h.text}“)`);
      // weich: eine Höhen-Animation, am Ende versteckt. Mitgeschrieben statt nach dem Klick nachgesehen – sie dauert nur 200 ms.
      await page.evaluate(() => { const k = document.querySelector("#start-hinweis"); const los = k.animate; k.animate = function (bilder, zeit) { window.zugeklappt = { hoehe: bilder.some((f) => "height" in f), ms: zeit.duration }; return los.call(this, bilder, zeit); }; });
      await page.click(`${HINWEIS} [data-start="weg"]`);
      await page.waitForSelector(HINWEIS, { state: "hidden" });
      const lauf = await page.evaluate(() => window.zugeklappt || null);
      pruefe(Boolean(lauf && lauf.hoehe && lauf.ms >= 120 && lauf.ms <= 300), `${motor} ${art}: „×“ klappt den Hinweis weich zu (${lauf ? lauf.ms : 0} ms)`);
      await neuLaden(page);
      pruefe(!(await hinweis(page)).da && await lager(page, "puls.app-hinweis") === "weg", `${motor} ${art}: nach „×“ und Neuladen bleibt er weg`);
      await zu(ctx);
    }
    {
      const { ctx, page } = await geraet(browser, { ua: UA.iphone, angemeldet: true, lager: basisLager });
      await laden(page);
      await page.click(`${HINWEIS} [data-start="app"]`);
      await page.waitForSelector("#dialog-app[open]");
      await page.waitForSelector(HINWEIS, { state: "hidden" });
      const stand = await lager(page, "puls.app-hinweis");
      await page.click('#dialog-app [data-app="zu"]');
      await warteZu(page, "#dialog-app");
      await neuLaden(page);
      pruefe(stand === "weg" && !(await hinweis(page)).da, `${motor}: „So geht’s“ öffnet die Anleitung, der Hinweis kommt nicht wieder`);
      await zu(ctx);
    }
    {
      // Mit der Tastatur: Der Knopf, der die Anleitung geöffnet hat, ist danach weg – der Fokus landet auf der ersten Kachel, nicht im Leeren
      const { ctx, page } = await geraet(browser, { ua: UA.android, angemeldet: true, lager: basisLager });
      const wo = () => page.evaluate(() => { const a = document.activeElement; const erste = [...document.querySelectorAll("#ansicht-chat .vorschlag")].find((k) => k.getClientRects().length); return a === erste ? "erste Kachel" : a === document.body ? "body" : a.id || a.className || a.tagName; });
      await laden(page);
      await page.focus(`${HINWEIS} [data-start="app"]`);
      await page.keyboard.press("Enter");
      await page.waitForSelector("#dialog-app[open]");
      await page.waitForSelector(HINWEIS, { state: "hidden" });
      await ausgelaufen(page);
      await page.keyboard.press("Escape");
      await warteZu(page, "#dialog-app");
      await zweiBilder(page);
      const nachAnleitung = await wo();
      await page.evaluate(() => localStorage.removeItem("puls.app-hinweis"));
      await neuLaden(page);
      await page.focus(`${HINWEIS} [data-start="weg"]`);
      await page.keyboard.press("Enter");
      await page.waitForSelector(HINWEIS, { state: "hidden" });
      await zweiBilder(page);
      const nachWeg = await wo();
      pruefe(nachAnleitung === "erste Kachel" && nachWeg === "erste Kachel", `${motor}: mit der Tastatur – nach „So geht’s“ und Esc wie nach „×“ steht der Fokus auf der ersten Kachel (${nachAnleitung}, ${nachWeg})`);
      await zu(ctx);
    }
    {
      // drei verschiedene Tage, mehrmals am Tag zählt einmal
      const { ctx, page } = await geraet(browser, { ua: UA.android, angemeldet: true, lager: basisLager });
      const tag = (t) => page.clock.setFixedTime(new Date(2027, 0, t, 10, 0, 0));
      const verlauf = [];
      await tag(4); await laden(page); verlauf.push((await hinweis(page)).da);
      for (let i = 0; i < 3; i++) { await neuLaden(page); verlauf.push((await hinweis(page)).da); }
      await tag(5); await neuLaden(page); verlauf.push((await hinweis(page)).da);
      await tag(9); await neuLaden(page); verlauf.push((await hinweis(page)).da);
      await neuLaden(page); verlauf.push((await hinweis(page)).da); // am dritten Tag noch einmal
      pruefe(verlauf.every(Boolean), `${motor}: an drei verschiedenen Tagen zu sehen, mehrmals am selben Tag zählt einmal (${verlauf.map((x) => (x ? "da" : "weg")).join(",")})`);
      await tag(10); await neuLaden(page);
      const vierter = (await hinweis(page)).da;
      await tag(11); await neuLaden(page);
      pruefe(!vierter && !(await hinweis(page)).da && await lager(page, "puls.app-hinweis") === "weg", `${motor}: am vierten Tag und danach ist er weg`);
      await zu(ctx);
    }
    for (const [art, ua] of [["Computer Safari", UA.macSafari], ["Computer Firefox", UA.macFirefox], ["Computer Chrome", ""]]) {
      const { ctx, page } = await geraet(browser, { ua, breite: 1440, hoehe: 900, angemeldet: true, lager: basisLager });
      await laden(page);
      pruefe(!(await hinweis(page)).da, `${motor} ${art}: kein Installations-Hinweis am Computer`);
      await zu(ctx);
    }
    for (const [art, ua, app] of [["iPhone-App", UA.iphone, "iphone"], ["Android-App", UA.android, "anzeige"]]) {
      const { ctx, page } = await geraet(browser, { ua, app, angemeldet: true, lager: basisLager });
      await laden(page);
      pruefe(!(await hinweis(page)).da, `${motor} installierte ${art}: nie ein Installations-Hinweis`);
      await zu(ctx);
    }
  });

  // 8 Anleitung je Gerät
  abschnitt(8, async () => {
    const basisLager = { "puls.rundgang": "gesehen" };
    const lies = (page) => page.evaluate(() => {
      const d = document.querySelector("#dialog-app");
      return {
        titel: d.querySelector("h2").textContent, text: d.textContent.replace(/\s+/g, " "), schritte: [...d.querySelectorAll(".schritte li")].map((l) => l.textContent.trim()),
        knoepfe: [...d.querySelectorAll("button")].map((b) => b.textContent.trim()), adresse: (d.querySelector(".app-adresse") || {}).textContent || "",
      };
    });
    const faelle = [
      ["iPhone Safari", { ua: UA.iphone }, ["Teilen", "Menü neben der Adresse", "Zu Home-Bildschirm hinzufügen", "Hinzufügen"]],
      ["iPad", { ua: UA.ipad, breite: 768, hoehe: 1024 }, ["oben auf Teilen", "Zu Home-Bildschirm hinzufügen", "Hinzufügen"]],
      ["iPad mit Computer-Kennung", { ua: UA.ipadWieMac, breite: 768, hoehe: 1024, beruehrpunkte: 5 }, ["oben auf Teilen", "Zu Home-Bildschirm hinzufügen", "Hinzufügen"]],
      ["Chrome auf dem iPhone", { ua: UA.iphoneChrome }, ["Menü des Browsers", "Teilen", "Zu Home-Bildschirm hinzufügen", "Hinzufügen"]],
      ["Android Chrome", { ua: UA.android }, ["oben rechts", "⋮", "Zum Startbildschirm hinzufügen", "App installieren", "Installieren"]],
      ["Samsung-Browser", { ua: UA.samsung }, ["≡", "Seite hinzufügen zu", "Startbildschirm", "Hinzufügen"]],
      ["Firefox Android", { ua: UA.firefoxAndroid }, ["⋮", "Zum Startbildschirm hinzufügen", "Hinzufügen"]],
    ];
    for (const [name, opt, soll] of faelle) {
      const { ctx, page } = await geraet(browser, { ...opt, angemeldet: true, lager: basisLager });
      await laden(page);
      await page.click(`${HINWEIS} [data-start="app"]`);
      await page.waitForSelector("#dialog-app[open]");
      const a = await lies(page);
      const fehlt = soll.filter((s) => !a.schritte.join(" ").includes(s));
      pruefe(a.schritte.length === 3 && !fehlt.length && !/\*\*|undefined/.test(a.text) && a.knoepfe.join() === "Verstanden",
        `${motor} Anleitung ${name}: drei passende Schritte${fehlt.length ? ` – es fehlt: ${fehlt.join(", ")} (${a.schritte.join(" / ")})` : ""}`);
      await zu(ctx);
    }
    // Android mit Einladung des Browsers: ein Knopf, prompt() genau einmal
    for (const antwort of ["accepted", "dismissed"]) {
      const { ctx, page } = await geraet(browser, { ua: UA.android, angemeldet: true, lager: basisLager });
      await laden(page);
      await page.evaluate((antwort) => {
        window.__prompts = 0;
        const e = new Event("beforeinstallprompt", { cancelable: true });
        e.prompt = async () => { window.__prompts++; };
        e.userChoice = new Promise((ok) => setTimeout(() => ok({ outcome: antwort }), 200));
        window.dispatchEvent(e);
      }, antwort);
      await page.click(`${HINWEIS} [data-start="app"]`);
      await page.waitForSelector("#dialog-app[open]");
      const a = await lies(page);
      const da = a.knoepfe.join() === "Später,Installieren" && !a.schritte.length;
      if (antwort === "accepted") pruefe(da, `${motor} Android mit Einladung: Knopf „Installieren“ statt Schritte (${a.knoepfe.join(", ")})`);
      if (da) {
        await ausgelaufen(page);
        await page.evaluate(() => { const k = document.querySelector('#dialog-app [data-app="installieren"]'); k.click(); k.click(); });
        await warteZu(page, "#dialog-app");
      }
      const prompts = await page.evaluate(() => window.__prompts);
      const toast = await page.evaluate(() => [...document.querySelectorAll(".toast")].map((t) => t.textContent).join(" "));
      if (antwort === "accepted") pruefe(da && prompts === 1 && /liegt jetzt bei deinen Apps/.test(toast), `${motor} Android: „Installieren“ (doppelt getippt) ruft prompt() genau einmal (${prompts}), Dialog zu, Bestätigung`);
      else pruefe(da && prompts === 1 && !/liegt jetzt/.test(toast), `${motor} Android: im Browser-Dialog abgelehnt – Anleitung zu, keine falsche Erfolgsmeldung (prompt ${prompts}×)`);
      await zu(ctx);
    }
    for (const [name, ua, ziel] of [["iPhone", UA.inAppIphone, "Safari"], ["Android", UA.inAppAndroid, "Chrome"]]) {
      const { ctx, page } = await geraet(browser, { ua, angemeldet: true, lager: basisLager });
      await laden(page);
      await page.click(`${HINWEIS} [data-start="app"]`);
      await page.waitForSelector("#dialog-app[open]");
      const a = await lies(page);
      pruefe(a.titel === `Erst in ${ziel} öffnen` && a.adresse === "puls.automatilabs.de", `${motor} In-App-Browser ${name}: „Erst in ${ziel} öffnen“ mit sichtbarer Adresse („${a.titel}“, ${a.adresse})`);
      await ausgelaufen(page);
      await page.click('#dialog-app [data-app="kopieren"]');
      await page.waitForFunction(() => window.__kopiert.length > 0, null, { timeout: 5000 }).catch(() => {});
      const k = await page.evaluate(() => window.__kopiert);
      pruefe(k.length === 1 && k[0] === "https://puls.automatilabs.de", `${motor} In-App-Browser ${name}: „Adresse kopieren“ legt https://puls.automatilabs.de in die Zwischenablage (${JSON.stringify(k)})`);
      await zu(ctx);
    }
  });

  // 9 Hilfe-Seite
  abschnitt(9, async () => {
    const basisLager = { "puls.rundgang": "gesehen", "puls.app-hinweis": "weg" };
    {
      const { ctx, page } = await geraet(browser, { ua: UA.iphone, angemeldet: true, lager: basisLager });
      await laden(page, "/#/notizen");
      await page.click("#kopf-menue");
      await page.waitForSelector("#schublade[open]");
      await ausgelaufen(page);
      await page.click("#schublade-hilfe");
      await page.waitForSelector("#ansicht-hilfe:not([hidden]) .hilfe-frage");
      await warteZu(page, "#schublade");
      pruefe(await page.evaluate(() => location.hash === "#/hilfe"), `${motor} Hilfe: vom Handy-Menü erreichbar, Menü geht zu`);
      const stand = await page.evaluate(() => {
        const s = document.querySelector("#ansicht-hilfe");
        return { zahl: s.querySelectorAll(".hilfe-frage").length, soll: window.PulsEinfuehrung.fragen({ brain: true, mikroSchritte: [] }).length, zu: [...s.querySelectorAll(".hilfe-antwort")].every((a) => a.inert && getComputedStyle(a).visibility === "hidden"), text: s.textContent };
      });
      pruefe(stand.zahl === 10 && stand.soll === 10, `${motor} Hilfe: genau 10 Fragen (${stand.zahl})`);
      pruefe(stand.zu && !/\*\*|undefined|\[object/.test(stand.text), `${motor} Hilfe: am Anfang alle zu und für Vorlesehilfen gesperrt, kein Rohtext im Text`);
      const schlecht = [];
      for (let i = 0; i < stand.zahl; i++) {
        const knopf = page.locator("#ansicht-hilfe [data-hilfe-frage]").nth(i);
        const lies = () => knopf.evaluate((k) => { const a = document.getElementById(k.getAttribute("aria-controls")); return { aria: k.getAttribute("aria-expanded"), inert: a.inert, sicht: getComputedStyle(a).visibility, hoehe: a.getBoundingClientRect().height }; });
        await knopf.click(); await ausgelaufen(page);
        const a = await lies();
        await warte(550); // zwei einzelne Tipps – schneller hintereinander zählen sie als einer (Doppeltipp-Schutz)
        await knopf.click(); await ausgelaufen(page);
        const b = await lies();
        if (!(a.aria === "true" && !a.inert && a.sicht === "visible" && a.hoehe > 30 && b.aria === "false" && b.inert && b.sicht === "hidden" && b.hoehe < 1)) schlecht.push(`${i + 1}: ${JSON.stringify([a, b])}`);
      }
      pruefe(stand.zahl > 0 && !schlecht.length, `${motor} Hilfe: jede Frage klappt auf und wieder zu, aria-expanded stimmt ${schlecht.slice(0, 2).join(" ")}`);
      await page.click('#ansicht-hilfe [data-hilfe-frage="app"]'); await ausgelaufen(page);
      await page.click('#ansicht-hilfe [data-hilfe="app"]');
      const app = await page.waitForSelector("#dialog-app[open]", { timeout: 5000 }).then(() => true, () => false);
      pruefe(app, `${motor} Hilfe: „Anleitung zeigen“ öffnet die Anleitung`);
      if (app) { await ausgelaufen(page); await page.click('#dialog-app [data-app="zu"]'); await warteZu(page, "#dialog-app"); }
      await page.goBack();
      await page.waitForFunction(() => !document.querySelector("#ansicht-notizen").hidden, null, { timeout: 8000 }).catch(() => {});
      pruefe(await page.evaluate(() => location.hash === "#/notizen" && !document.querySelector("#ansicht-notizen").hidden && document.querySelector("#ansicht-hilfe").hidden), `${motor} Hilfe: Zurück-Taste führt in die Notizen, wo man war`);
      // aus den Einstellungen
      await page.evaluate(() => { location.hash = "#/"; });
      await page.waitForSelector(CHAT);
      await einstellungen(page, 390);
      await page.click("#einstellungen-fragen");
      await page.waitForSelector("#ansicht-hilfe:not([hidden])");
      await warteZu(page, "#dialog-einstellungen"); await warteZu(page, "#schublade");
      await page.goBack();
      await page.waitForSelector(CHAT);
      pruefe(await page.evaluate(() => document.querySelector("#ansicht-hilfe").hidden), `${motor} Hilfe: aus den Einstellungen erreichbar, Zurück führt ins Gespräch`);
      // Direktlink
      for (const [wie, los] of [["frisch geladen", async () => { await page.goto("about:blank"); await laden(page, "/#/hilfe/netz"); }], ["in der offenen App", async () => { await laden(page, "/#/"); await page.evaluate(() => { location.hash = "#/hilfe/netz"; }); }]]) {
        await los();
        await page.waitForSelector("#ansicht-hilfe:not([hidden]) #hilfe-netz.offen");
        await ausgelaufen(page);
        const d = await page.evaluate(() => { const r = document.querySelector("#hilfe-netz h2").getBoundingClientRect(); return { offen: [...document.querySelectorAll("#ansicht-hilfe .hilfe-frage.offen")].map((e) => e.id).join(), aria: document.querySelector("#hilfe-netz button").getAttribute("aria-expanded"), imBild: r.top >= 0 && r.bottom <= innerHeight }; });
        pruefe(d.offen === "hilfe-netz" && d.aria === "true" && d.imBild, `${motor} Hilfe: Direktlink #/hilfe/netz (${wie}) öffnet genau diese Frage, im Bild`);
      }
      await zu(ctx);
    }
    for (const schema of ["light", "dark"]) {
      const { ctx, page } = await geraet(browser, { breite: 1440, hoehe: 900, schema, angemeldet: true, lager: basisLager });
      await laden(page);
      await page.click("#seite-hilfe");
      await page.waitForSelector("#ansicht-hilfe:not([hidden]) .hilfe-frage");
      await page.click('#ansicht-hilfe [data-hilfe-frage="netz"]'); await ausgelaufen(page);
      const k = await page.evaluate(() => {
        const zahl = (f) => f.match(/[\d.]+/g).slice(0, 3).map(Number);
        const hell = (f) => { const [r, g, b] = zahl(f).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const grund = getComputedStyle(document.querySelector(".hilfe-liste")).backgroundColor;
        const verhaeltnis = (sel) => { const [a, b] = [hell(getComputedStyle(document.querySelector(sel)).color), hell(grund)].sort((x, y) => y - x); return Math.round(((a + 0.05) / (b + 0.05)) * 10) / 10; };
        return { thema: document.documentElement.dataset.thema, grundHell: hell(grund), frage: verhaeltnis(".hilfe-frage h2 button"), antwort: verhaeltnis("#hilfe-text-netz p") };
      });
      const passt = schema === "dark" ? k.thema === "dunkel" && k.grundHell < 0.2 : k.thema === "hell" && k.grundHell > 0.8;
      pruefe(passt && k.frage >= 4.5 && k.antwort >= 4.5, `${motor} Hilfe am Laptop (Fußleiste), ${schema === "dark" ? "dunkel" : "hell"}: passender Grund, Kontrast Frage ${k.frage}:1, Antwort ${k.antwort}:1`);
      if (schema === "light") {
        await page.focus('#ansicht-hilfe [data-hilfe="fragen"]');
        await page.keyboard.press("Enter");
        await page.waitForSelector(CHAT);
        await zweiBilder(page);
        const feld = await page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
        pruefe(feld === "eingabe-text", `${motor} Hilfe am Laptop: „fragen“ führt ins Gespräch, der Cursor steht schon im Textfeld (${feld})`);
      }
      await zu(ctx);
    }
  });

  // 10 Nichts ploppt
  abschnitt(10, async () => {
    // Nicht mitgezählt wird genau EIN Eintrag: der Wechsel vom Ladekreis zur App (nur der Rahmen „haupt“ rückt unter die
    // Kopfzeile, noch bevor Inhalt dasteht – auch ohne Hinweis und so alt wie die Kopfzeile). Alles andere zählt.
    const summe = (page) => page.evaluate(() => {
      const rahmen = window.__cls.findIndex((e) => e.wer === "haupt");
      const liste = window.__cls.filter((e, i) => i !== rahmen);
      return { s: liste.reduce((a, e) => a + e.v, 0), wer: liste.filter((e) => e.v > 0.0005).map((e) => `${e.wer} ${e.v.toFixed(4)}`).slice(0, 3).join("; ") };
    });
    for (const [name, rundgang] of [["mit Hinweis", "gesehen"], ["mit Hinweis und Rundgang", "offen"]]) {
      const { ctx, page } = await geraet(browser, { ua: UA.iphone, angemeldet: true, lager: { "puls.rundgang": rundgang } });
      await laden(page);
      await neuLaden(page);
      await warte(800);
      const da = (await hinweis(page)).da && await offen(page) === (rundgang === "offen");
      if (motor === "chromium") {
        const c = await summe(page);
        pruefe(da && c.s < 0.001, `${motor} Start ${name}: nichts verschiebt sich (${c.s.toFixed(4)}) ${c.wer}`);
      } else pruefe(da, `${motor} Start ${name}: ${name} steht da`);
      await zu(ctx);
    }
    const { ctx, page } = await geraet(browser, { ua: UA.iphone, angemeldet: true, lager: { "puls.rundgang": "gesehen" } });
    await laden(page);
    await warte(800);
    const vorher = await startMasse(page);
    await page.evaluate(() => { window.__cls.length = 0; });
    await einstellungen(page, 390);
    await page.click("#einstellungen-rundgang");
    await page.waitForSelector(`${RUND}[open]`); await karte(page, 0);
    for (let i = 1; i < 4; i++) { await tipp(page, "weiter"); await karte(page, i); }
    await tipp(page, "weiter");
    await warteZu(page); await ausgelaufen(page); await warte(500);
    const nachher = await startMasse(page);
    pruefe(vorher.split("|").length >= 7 && vorher === nachher, `${motor}: Überschrift, Hinweis und Karten der Startseite stehen nach dem Rundgang genau wie vorher${vorher === nachher ? "" : ` (vorher ${vorher} · nachher ${nachher})`}`);
    await einstellungen(page, 390);
    await page.click("#einstellungen-app");
    await page.waitForSelector("#dialog-app[open]"); await ausgelaufen(page);
    await warte(550); // „Verstanden“ liegt da, wo eben „So geht’s“ war – schneller hintereinander wäre es ein Doppeltipp
    await page.click('#dialog-app [data-app="zu"]');
    await warteZu(page, "#dialog-app"); await ausgelaufen(page); await warte(500);
    pruefe(await startMasse(page) === vorher, `${motor}: ebenso nach Öffnen und Schließen der Anleitung`);
    await page.keyboard.press("Escape"); // die Schublade darunter ist noch offen
    await warteZu(page, "#schublade");
    await page.evaluate(() => { location.hash = "#/hilfe"; });
    await page.waitForSelector("#ansicht-hilfe:not([hidden]) .hilfe-frage"); await ausgelaufen(page); await warte(500);
    await page.evaluate(() => history.back());
    await page.waitForSelector(CHAT); await ausgelaufen(page); await warte(500);
    pruefe(await startMasse(page) === vorher, `${motor}: ebenso nach einem Besuch der Hilfe`);
    if (motor === "chromium") {
      const c = await summe(page);
      pruefe(c.s < 0.001, `${motor}: keine Layout-Verschiebung beim Öffnen/Schließen von Rundgang, Anleitung und Hilfe (${c.s.toFixed(4)}) ${c.wer}`);
    }
    await zu(ctx);
  });

  // 11 Passt überall
  abschnitt(11, async () => {
    const groessen = [[320, 568, UA.iphone], [360, 640, UA.android], [390, 844, UA.iphone], [768, 1024, UA.ipad], [1440, 900, ""], [740, 360, UA.iphone]];
    for (const [breite, hoehe, ua] of groessen) {
      // hell und dunkel nebeneinander (zwei eigene Geräte), ausgegeben in fester Reihenfolge
      const paar = await Promise.all(["light", "dark"].map(async (schema) => {
        const wo = `${motor} ${breite}×${hoehe} ${schema === "dark" ? "dunkel" : "hell"}`;
        const handy = breite < 768 || hoehe < 480;
        const { ctx, page } = await mitRundgang(browser, { ua, breite, hoehe, schema, mobil: handy });
        const alle = [];
        const foto = async (was) => { if (aus && alle.length) await page.screenshot({ path: join(aus, `${motor}-${breite}x${hoehe}-${schema}-${was}.png`) }).catch(() => {}); };
        const sammeln = async (was, opt) => { const m = await maengel(page, { ...opt, gross: handy }); if (m.length) { alle.push(...m.map((x) => `${was}: ${x}`)); await foto(was); } };
        for (let i = 0; i < 4; i++) {
          await karte(page, i); await ausgelaufen(page);
          // die beiden Knöpfe unten müssen ohne Scrollen zu sehen sein
          const unten = await page.evaluate(() => [...document.querySelectorAll("#dialog-rundgang .rundgang-fuss button, #dialog-rundgang .rundgang-weg")].every((k) => { const r = k.getBoundingClientRect(), d = k.closest("dialog").getBoundingClientRect(); return r.top >= d.top - 0.5 && r.bottom <= Math.min(d.bottom, innerHeight) + 0.5; }));
          if (!unten) { alle.push(`Karte ${i + 1}: Knöpfe erst nach Scrollen zu sehen`); await foto(`karte${i + 1}`); }
          await sammeln(`karte${i + 1}`, { dialog: RUND, wurzel: RUND, knoepfe: "button" });
          if (i < 3) await page.keyboard.press("ArrowRight");
        }
        await page.keyboard.press("Escape");
        await warteZu(page); await ausgelaufen(page);
        const mitHinweis = (await hinweis(page)).da;
        if (Boolean(ua) !== mitHinweis) alle.push(`Hinweis ${mitHinweis ? "unerwartet da" : "fehlt"}`);
        if (mitHinweis) {
          await sammeln("hinweis", { wurzel: HINWEIS, knoepfe: "button" });
          await page.click(`${HINWEIS} [data-start="app"]`);
        } else {
          await einstellungen(page, breite);
          await page.click("#einstellungen-app");
        }
        await page.waitForSelector("#dialog-app[open]"); await ausgelaufen(page);
        await sammeln("anleitung", { dialog: "#dialog-app", wurzel: "#dialog-app", knoepfe: "button" });
        await page.click('#dialog-app [data-app="zu"]');
        await warteZu(page, "#dialog-app");
        await page.evaluate(() => { location.hash = "#/hilfe"; });
        await page.waitForSelector("#ansicht-hilfe:not([hidden]) .hilfe-frage"); await ausgelaufen(page);
        await sammeln("hilfe", { wurzel: "#ansicht-hilfe", knoepfe: "button" });
        await page.evaluate(() => document.querySelectorAll("#ansicht-hilfe [data-hilfe-frage]").forEach((k) => k.click()));
        await ausgelaufen(page);
        await sammeln("hilfe-offen", { wurzel: "#ansicht-hilfe", knoepfe: "button" });
        const u = [...new Set(alle)];
        await zu(ctx);
        return [!u.length, `${wo}: Rundgang, Hinweis, Anleitung und Hilfe passen${handy ? " (Knöpfe ≥ 44 px)" : ""}${u.length ? ` – ${u.slice(0, 5).join(" · ")}${u.length > 5 ? ` · +${u.length - 5}` : ""}` : ""}`];
      }));
      for (const [ok, t] of paar) pruefe(ok, t);
    }
    // Computer mit niedrigem Fenster: Das Kreuz liegt hier auf der Karte statt auf der dunklen Bühne – im Hellen war es
    // unter der Maus und mit Tastatur-Fokus weiß auf weiß
    for (const schema of ["light", "dark"]) {
      const { ctx, page } = await mitRundgang(browser, { breite: 1000, hoehe: 420, schema, beruehrung: false });
      const kontrast = (was) => page.evaluate((was) => {
        const zahl = (f) => { const z = f.match(/[\d.]+/g).map(Number); return { rgb: z.slice(0, 3), deckt: (z[3] ?? 1) > 0.99 }; };
        const hell = (rgb) => { const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const k = document.querySelector("#dialog-rundgang .rundgang-weg"), s = getComputedStyle(k);
        const eigen = zahl(s.backgroundColor);
        const grund = eigen.deckt ? eigen : zahl(getComputedStyle(k.closest("dialog")).backgroundColor);
        const [a, b] = [hell(zahl(was === "rahmen" ? s.outlineColor : s.color).rgb), hell(grund.rgb)].sort((x, y) => y - x);
        return Math.round(((a + 0.05) / (b + 0.05)) * 10) / 10;
      }, was);
      await page.hover(`${RUND} .rundgang-weg`);
      await warte(300); await ausgelaufen(page);
      const maus = await kontrast("zeichen");
      await page.mouse.move(5, 5);
      let da = false;
      // Safari springt mit Tab nur über Felder, mit ⌥+Tab auch über Knöpfe
      for (let i = 0; i < 8 && !da; i++) { await page.keyboard.press(motor === "webkit" ? "Alt+Tab" : "Tab"); da = await page.evaluate(() => document.activeElement.matches("#dialog-rundgang .rundgang-weg:focus-visible")); }
      await warte(300);
      const rahmen = da ? await kontrast("rahmen") : 0;
      pruefe(maus >= 3 && rahmen >= 3, `${motor} 1000×420 ${schema === "dark" ? "dunkel" : "hell"}: Kreuz im Rundgang gut zu sehen – unter der Maus ${maus}:1, Fokusrahmen ${rahmen}:1`);
      await zu(ctx);
    }
  });

  // 12 Weniger Bewegung
  abschnitt(12, async () => {
    const { ctx, page } = await geraet(browser, { ua: UA.iphone, ruhe: true, angemeldet: true, lager: { "puls.rundgang": "gesehen" } });
    await laden(page);
    // jede Animation mitschreiben, die irgendwann läuft (auch Übergänge), Bild für Bild
    await page.evaluate(() => {
      window.__anim = new Map();
      const sehen = () => {
        for (const a of document.getAnimations()) {
          if (window.__anim.has(a)) continue;
          const t = a.effect.getComputedTiming();
          const was = [...new Set(a.effect.getKeyframes().flatMap((f) => Object.keys(f)))].filter((k) => !["offset", "computedOffset", "easing", "composite"].includes(k));
          window.__anim.set(a, { wer: a.effect.target ? a.effect.target.id || a.effect.target.className : "?", teil: a.effect.pseudoElement === null ? "" : a.effect.pseudoElement || "::backdrop" /* WebKit meldet hier "" */, was, ms: t.endTime });
        }
      };
      const lauf = () => { sehen(); requestAnimationFrame(lauf); };
      lauf();
      const echt = Element.prototype.animate;
      Element.prototype.animate = function (...a) { const r = echt.apply(this, a); sehen(); return r; };
      new MutationObserver(sehen).observe(document.body, { subtree: true, attributes: true, childList: true });
    });
    await einstellungen(page, 390);
    await page.evaluate(() => window.__anim.clear());
    await page.click("#einstellungen-rundgang");
    await page.waitForSelector(`${RUND}[open]`);
    let ging = await karte(page, 0);
    await zweiBilder(page);
    await tipp(page, "weiter"); ging = await karte(page, 1) && ging;
    await zweiBilder(page);
    await tipp(page, "links"); ging = await karte(page, 0) && ging;
    await zweiBilder(page);
    await page.click(`${RUND} [data-rundgang="zu"]`);
    await warteZu(page);
    await zweiBilder(page);
    const liste = await page.evaluate(() => [...window.__anim.values()]);
    const stoert = liste.filter((a) => a.ms > 1 && (a.ms > 121 || a.was.some((k) => !["opacity", "visibility"].includes(k))));
    pruefe(ging, `${motor} weniger Bewegung: Rundgang öffnet, blättert und schließt`);
    pruefe(!stoert.length, `${motor} weniger Bewegung: nichts verschiebt sich, höchstens Einblenden bis 120 ms (Abdunkelung dahinter bis 200 ms; ${liste.length} Animationen gesehen${stoert.length ? `; störend: ${JSON.stringify(stoert.slice(0, 3))}` : ""})`);
    await zu(ctx);
  });

  await ausfuehren();
  await browser.close();
  // 13 Seitenfehler und CSP
  const meine = meldungen.filter((m) => m.startsWith(motor));
  pruefe(!meine.length, `${motor}: keine Seitenfehler und keine CSP-Meldungen ${[...new Set(meine)].slice(0, 4).join(" · ")}`);
}

console.log(`\n${n - fehler.length} von ${n} Prüfungen grün${fehler.length ? ` – ${fehler.length} rot:\n  ${fehler.join("\n  ")}` : "."}`);
process.exit(fehler.length ? 1 : 0);
