// v2.12 – „Die ältere Kollegin tippt alles doppelt“: Jeder sichtbare Knopf in jeder Ansicht wird einmal einfach und einmal
// doppelt getippt (150 ms Abstand), jedes Mal in einer frischen App. Danach muss genau dasselbe dastehen: dieselbe Seite,
// dieselben Fenster, derselbe Text, dieselben Häkchen, dieselbe Schreibstelle. Anlass: Wer „Behandlung diktieren“ doppelt
// tippte, wählte bis v2.11 still den Patienten, der gerade unter dem Finger auftauchte. Nur lokal, nur Demo-Daten.
//  D  doppelt = einfach (Handy mit dem Finger, Laptop mit der Maus)
//  Z  „Zurück“ (Wischen am iPhone) bei offenem Fenster: Es schließt mit – es bleibt nicht über der neuen Seite liegen
// Aufruf: PLAYWRIGHT_MODUL=…/playwright-core/index.mjs node tests/doppeltipp.mjs [basis-url]
//   Eingrenzen: PULS_MOTOREN=chromium,webkit  PULS_GERAETE=handy,laptop  PULS_NUR=Hilfe,Rundgang (Ansichten)  PULS_BAHNEN=6
import { zielPruefen } from "./ziel.mjs";
import { mikrofon, schonGesehen } from "./hilfen.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const [, , basis = "http://localhost:8788"] = process.argv;
if (/puls\.automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
const liste = (name, standard) => (process.env[name] || standard).split(",").map((s) => s.trim()).filter(Boolean);
const MOTOREN = liste("PULS_MOTOREN", "chromium,webkit");
const GERAETE = liste("PULS_GERAETE", "handy,laptop");
const NUR = liste("PULS_NUR", "");
const BAHNEN = Number(process.env.PULS_BAHNEN) || 6;
const PAUSE = 150;
const GEDULD = Number(process.env.PULS_GEDULD) || 30000;
const UMGEBUNG = /Timeout|crashed|has been closed/; // der Rechner ist voll, nicht die App kaputt: dann bis zu dreimal versuchen
const fehler = []; let n = 0;
const pruefe = (ok, t, zusatz = "") => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}${zusatz ? ` – ${zusatz}` : ""}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Wege in jede Ansicht (Demo, frisch geöffnet) ----------
const gehZu = (p, hash) => p.evaluate((h) => { location.hash = h; }, hash);
const letzter = (p, s) => p.locator(s).last();
const schnell = async (p, was) => { await p.locator(`[data-schnell="${was}"]:visible`).first().click(); };
async function fragen(p, text) {
  await p.fill("#eingabe-text", text);
  await p.click("#senden");
  await p.waitForFunction(() => document.querySelector(".von-puls") && !document.querySelector("#senden.stoppt") && !document.querySelector(".von-puls .tippen"), null, { timeout: 20000 });
}
async function diktieren(p) {
  const k = await p.locator("#mikro").boundingBox();
  await p.mouse.move(k.x + k.width / 2, k.y + k.height / 2);
  await p.mouse.down();
  await p.waitForSelector(".eingabe.nimmt-auf");
  await warte(1100);
  await p.mouse.up();
}
const menue = async (p) => { if (await p.locator("#kopf-menue:visible").count()) { await p.click("#kopf-menue"); await p.waitForSelector("#schublade[open]"); } };
const einstellungen = async (p) => { await menue(p); await p.locator("#schublade-einstellungen:visible, #seite-einstellungen:visible").first().click(); await p.waitForSelector("#dialog-einstellungen[open]"); };
const brain = async (p, hash = "#/brain") => { await gehZu(p, hash); await p.waitForSelector("#ansicht-brain:not([hidden]) .brain-reiter-knopf", { timeout: 20000 }); await warte(500); };
const TP04 = "7e3c1a52-0004-4000-8000-000000000004";
const WEGE = {
  "Startseite": async () => {},
  "Startseite mit Text": async (p) => { await p.fill("#eingabe-text", "Was war bei TP-04 zuletzt?"); },
  "Patient wählen": async (p) => { await schnell(p, "diktat"); await p.waitForSelector('[data-aktion="waehle"]'); },
  "Diktat-Modus": async (p) => { await WEGE["Patient wählen"](p); await letzter(p, '[data-aktion="waehle"]:has-text("TP-01")').click(); await p.waitForSelector("#modus-pill:not([hidden])"); await warte(300); },
  "Entwurf": async (p) => { await WEGE["Diktat-Modus"](p); await diktieren(p); await p.waitForSelector(".karte-entwurf", { timeout: 20000 }); await warte(600); },
  "Entwurf bearbeiten": async (p) => { await WEGE.Entwurf(p); await letzter(p, '.karte-entwurf button:has-text("Bearbeiten")').click(); await p.waitForSelector(".karte-entwurf textarea"); },
  "Suche mit Quellen": (p) => fragen(p, "Was war bei TP-04 zuletzt?"),
  "Bericht": async (p) => { await fragen(p, "Bericht für TP-04"); await p.waitForSelector(".karte-bericht", { timeout: 20000 }); await warte(400); },
  "Rezept beginnen": async (p) => { await schnell(p, "rezept"); await p.waitForSelector(".rezept-start"); await warte(300); },
  "Rezept von Hand": async (p) => { await WEGE["Rezept beginnen"](p); await letzter(p, '[data-aktion="rezept-hand"]').click(); await p.waitForSelector(".karte-rezept"); await warte(300); },
  "Rückfrage": async (p) => { await WEGE["Rezept von Hand"](p); await warte(550); await letzter(p, '[data-aktion="rezept-verwerfen"]').click(); await p.waitForSelector("#dialog-frage[open]"); },
  "Neuer Patient": async (p) => { await WEGE["Patient wählen"](p); await letzter(p, '[data-aktion="neuer-patient"]').click(); await p.waitForSelector("#dialog-patient[open]"); },
  "Menü": async (p) => { await fragen(p, "Was war bei TP-04 zuletzt?"); await warte(500); await menue(p); await warte(300); },
  "Einstellungen": einstellungen,
  "Info zur Testversion": async (p) => { await p.click("#test-badge"); await p.waitForSelector("#dialog-info[open]"); },
  "Rundgang": async (p) => { await einstellungen(p); await p.click("#einstellungen-rundgang"); await p.waitForSelector("#dialog-rundgang[open]"); await warte(400); },
  "Puls als App": async (p) => { await einstellungen(p); await p.click("#einstellungen-app"); await p.waitForSelector("#dialog-app[open]"); await warte(300); },
  "Hilfe": async (p) => { await gehZu(p, "#/hilfe"); await p.waitForSelector("#ansicht-hilfe:not([hidden]) [data-hilfe-frage]"); },
  "Notizen": async (p) => { await gehZu(p, "#/notizen"); await p.waitForSelector('#ansicht-notizen:not([hidden]) a[href*="#/notizen/"]'); await warte(500); },
  "Akte": async (p) => { await gehZu(p, `#/notizen/p/${TP04}`); await p.waitForSelector(".akte .akte-block .akte-eintrag"); await warte(300); },
  "Notiz": async (p) => { await WEGE.Akte(p); await p.locator("#ansicht-notizen .notiz-karte").first().click(); await p.waitForSelector("#ansicht-notizen .leser .leser-aktionen"); await warte(300); },
  "Notiz bearbeiten": async (p) => { await WEGE.Notiz(p); await p.locator('#ansicht-notizen .leser-aktionen button:has-text("Bearbeiten")').first().click(); await p.waitForSelector("#ansicht-notizen textarea"); },
  "Brain": (p) => brain(p),
  "Brain alle Einträge": async (p) => { await brain(p); await p.click('.brain-reiter-knopf[data-wert="liste"]'); await p.waitForSelector("#brain-liste:not([hidden]) a.brain-zeile"); await warte(300); },
  "Brain Eintrag": async (p) => { await WEGE["Brain alle Einträge"](p); await p.locator("#brain-liste a.brain-zeile").nth(3).click(); await p.waitForSelector("#brain-detail:not([hidden]) .brain-detail-kopf"); await warte(500); },
  "Brain Eintrag bearbeiten": async (p) => { await WEGE["Brain Eintrag"](p); await p.click('#brain-detail [data-brain="bearbeiten"]'); await p.waitForSelector(".brain-form"); await warte(300); },
};

// ---------- läuft in der Seite ----------
/** Alles, was man antippen kann (nur das oberste Fenster); von gleichartigen Knöpfen der erste und der letzte. */
function knoepfe() {
  const oben = [...document.querySelectorAll("dialog[open]")].pop() || document.querySelector("#ansicht-brain:not([hidden]) #brain-detail:not([hidden])") || document.body;
  const da = (e) => !e.disabled && !e.closest("[inert], [hidden]") && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).pointerEvents !== "none";
  const alle = [...oben.querySelectorAll('button, a[href^="#"], a[href=""], summary, label')].filter((e) => da(e) && e.id !== "mikro" && (e.tagName !== "LABEL" || (e.control && e.control.type === "checkbox" && !e.control.disabled)));
  const art = (e) => e.id || [e.tagName, ...["aktion", "schnell", "brain", "ordner", "notiz", "gespraechAktion", "gespraeche", "rundgang", "hilfeFrage"].map((k) => (k in e.dataset ? `${k}=${k === "hilfeFrage" ? "" : e.dataset[k]}` : "")), e.className].join(" ");
  const gruppen = new Map();
  for (const e of alle) { const k = art(e); if (!gruppen.has(k)) gruppen.set(k, []); gruppen.get(k).push(e); }
  window.__knoepfe = new Map([...gruppen].flatMap(([k, g]) => (g.length > 1 ? [[`${k} erster`, g[0]], [`${k} letzter`, g[g.length - 1]]] : [[`${k} erster`, g[0]]])));
  return [...window.__knoepfe].map(([art, e]) => ({ art, name: (e.getAttribute("aria-label") || e.innerText || e.id).replace(/\s+/g, " ").trim().slice(0, 46) }));
}
/** Den Knopf in Reichweite holen: seine Mitte, sofern dort wirklich er liegt. */
function mitte(art) {
  const e = window.__knoepfe.get(art);
  if (!e) return null;
  const frei = () => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; const t = document.elementFromPoint(x, y); return t && (e.contains(t) || t.contains(e)) ? { x, y } : null; };
  return frei() || (e.scrollIntoView({ block: "center", inline: "center" }), frei());
}
/** Was dasteht – ohne Zahlen und Kennungen, die sich je Aufruf ändern. */
function abdruck() {
  const glatt = (t) => (t || "").replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g, "ID").replace(/\d+/g, "0").replace(/\s+/g, " ").trim();
  const a = document.activeElement;
  const offen = [...document.querySelectorAll("dialog[open]")];
  const name = (e) => glatt(e.id || e.getAttribute("aria-label") || e.innerText || (e.parentElement && e.parentElement.innerText) || "").slice(0, 40);
  return {
    seite: glatt(location.hash), fenster: offen.map((d) => d.id).join(", "),
    schreibstelle: a && a.matches("textarea, input:not([type=checkbox], [type=radio])") ? a.id || a.name || a.className : "",
    umgeschaltet: [...document.querySelectorAll('[aria-expanded="true"], [aria-pressed="true"], details[open], input:checked')].filter((e) => e.getClientRects().length).map(name).join(" | "),
    nachrichten: document.querySelectorAll(".nachricht").length,
    hinweise: [...(window.__hinweise || [])].map(glatt).sort().join(" | "),
    fertig: !document.querySelector('.tippen, .skelett, [aria-busy="true"], #senden.stoppt, .schliesst'),
    text: glatt(offen.length ? offen[offen.length - 1].innerText : document.body.innerText),
  };
}

// ---------- ein Tipp, ein Doppeltipp, vergleichen ----------
const KENNUNG = {
  webkit: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  chromium: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36",
};
async function oeffnen(b, motor, geraet) {
  const handy = geraet === "handy";
  const groesse = !handy ? { width: 1280, height: 800 } : motor === "webkit" ? { width: 390, height: 844 } : { width: 320, height: 568 };
  const ctx = await b.newContext({ viewport: groesse, locale: "de-DE", serviceWorkers: "block", ...(handy ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: KENNUNG[motor] } : {}) });
  await ctx.addInitScript(mikrofon);
  await ctx.addInitScript(() => {
    window.__hinweise = new Set(); window.__aufgesetzt = [];
    window.addEventListener("pointerdown", (e) => window.__aufgesetzt.push(e.timeStamp), true);
    new MutationObserver((l) => { for (const m of l) for (const k of m.addedNodes) if (k.nodeType === 1 && k.classList.contains("toast")) window.__hinweise.add(k.querySelector(".toast-text").textContent); }).observe(document, { childList: true, subtree: true });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(GEDULD);
  page.fehler = []; page.wahl = 0;
  page.on("pageerror", (e) => page.fehler.push(e.message));
  page.on("filechooser", () => { page.wahl = 1; });
  await page.goto(`${basis}/?demo=1#/`);
  await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
  await warte(350);
  return page;
}
async function ruhe(page) { // bis sich 600 ms lang nichts mehr ändert
  let alt = "", gleich = 0;
  for (let i = 0; i < 60 && gleich < 4; i++) {
    await warte(150);
    const a = await page.evaluate(abdruck).catch(() => ({ fertig: false })); // die Seite lädt gerade neu („Mit Server verbinden“)
    const neu = JSON.stringify(a);
    gleich = neu === alt && a.fertig ? gleich + 1 : 0;
    alt = neu;
  }
  return { ...JSON.parse(alt), dateiwahl: page.wahl, fehler: page.fehler.join(" | ") };
}
async function probe(b, motor, geraet, weg, art, mal) {
  for (let versuch = 0; ; versuch++) {
    const page = await oeffnen(b, motor, geraet);
    try {
      await WEGE[weg](page);
      await warte(550); // der Weg hierher bestand aus Tipps – sonst zählte schon der erste Tipp als „doppelt“
      await page.evaluate(knoepfe);
      const m = await page.evaluate(mitte, art);
      if (!m) return null; // liegt unter etwas anderem
      const tipp = () => (geraet === "handy" ? page.touchscreen.tap(m.x, m.y) : page.mouse.click(m.x, m.y));
      await page.evaluate(() => { window.__aufgesetzt.length = 0; });
      await tipp();
      if (mal === 2) {
        await warte(PAUSE);
        await tipp();
        const abstand = await page.evaluate(() => window.__aufgesetzt[1] - window.__aufgesetzt[0]).catch(() => 0);
        if (abstand > 420 && versuch < 4) continue; // Rechner beschäftigt: Das waren zwei einzelne Tipps
      }
      return await ruhe(page);
    } finally { await page.context().close(); }
  }
}

async function teilD(b, motor, geraet) {
  const auftraege = [];
  const gesehen = new Map(); // derselbe Knopf (Kopfzeile, alte Karten) steht in vielen Ansichten – zwei davon genügen
  for (const weg of Object.keys(WEGE).filter((w) => !NUR.length || NUR.includes(w))) {
    auftraege.push(async () => {
      const page = await oeffnen(b, motor, geraet);
      let namen = [];
      try { await WEGE[weg](page); namen = await page.evaluate(knoepfe); } catch (e) { throw new Error(`${weg}: Ansicht öffnet nicht – ${String(e.message || e).split("\n")[0]}`); } finally { await page.context().close(); }
      namen.forEach(({ art, name }) => {
        const schon = gesehen.get(art) || new Set();
        if (schon.size >= 2 && !schon.has(weg)) return;
        gesehen.set(art, schon.add(weg));
        auftraege.push(async () => {
        const [eins, zwei] = [await probe(b, motor, geraet, weg, art, 1), await probe(b, motor, geraet, weg, art, 2)];
        if (!eins || !zwei) return;
        const anders = Object.keys(eins).filter((k) => eins[k] !== zwei[k]);
        const stelle = (x, y) => { const [s, z] = [String(x), String(y)]; let j = 0; while (j < s.length && s[j] === z[j]) j++; const ab = Math.max(0, j - 20); return `„${s.slice(ab, ab + 90)}“ → „${z.slice(ab, ab + 90)}“`; };
        pruefe(!anders.length && !zwei.fehler, `${motor} ${geraet} ${weg}: „${name}“ doppelt getippt = einmal getippt`, anders.map((k) => `${k}: ${stelle(eins[k], zwei[k])}`).join(" · "));
        });
      });
    });
  }
  let naechster = 0;
  const beharrlich = async (a) => { for (let versuch = 1; ; versuch++) { try { return await a(); } catch (e) { if (versuch === 3 || !UMGEBUNG.test(String(e.message))) throw e; } } };
  const bahn = async () => { while (naechster < auftraege.length || laufend) { if (naechster >= auftraege.length) { await warte(100); continue; } const a = auftraege[naechster++]; laufend++; try { await beharrlich(a); } catch (e) { pruefe(false, `${motor} ${geraet}: abgebrochen`, String(e.message || e).split("\n")[0]); } finally { laufend--; } } };
  let laufend = 0;
  await Promise.all(Array.from({ length: BAHNEN }, bahn));
}

async function teilZ(b, motor) {
  for (const [weg, id] of [["Einstellungen", "dialog-einstellungen"], ["Info zur Testversion", "dialog-info"], ["Rundgang", "dialog-rundgang"], ["Puls als App", "dialog-app"]]) {
    const page = await oeffnen(b, motor, "handy");
    try {
      await gehZu(page, "#/notizen");
      await page.waitForSelector("#ansicht-notizen:not([hidden])");
      await WEGE[weg](page);
      await page.goBack();
      await page.waitForSelector("#ansicht-chat:not([hidden])");
      const zu = await page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 3000 }).then(() => true, () => false);
      pruefe(zu && !page.fehler.length, `${motor} Zurück bei offenem Fenster „${weg}“: Es schließt, statt über der neuen Seite zu liegen`, page.fehler.join(" | ") || id);
    } finally { await page.context().close(); }
  }
}

for (const motor of MOTOREN) {
  const b = schonGesehen(motor === "chromium" ? await pw.chromium.launch({ channel: process.env.PULS_CHROMIUM_KANAL || "chrome", args: ["--mute-audio"] }) : await pw.webkit.launch());
  try {
    for (const geraet of GERAETE) await teilD(b, motor, geraet);
    if (!NUR.length) await teilZ(b, motor);
  } finally { await b.close(); }
}
console.log(`\n${n - fehler.length} von ${n} Prüfungen grün.`);
if (fehler.length) { console.log("Rot:"); for (const f of fehler) console.log(`  ✗ ${f}`); process.exit(1); }
