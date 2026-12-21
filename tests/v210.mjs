// v2.10 – „Rezept von Hand“ und der neue Therapiebericht im Browser (Chromium + WebKit, Handy 390 px und Laptop 1440 px,
// Hell/Dunkel), nur Demo- und Testdaten:
//   1  „Von Hand eintragen“ (Rezept-Start): öffnet sofort die leere Rezept-Karte an derselben Stelle – keine Nachricht
//      „Rezept von Hand eintragen“, kein /api/chat, kein Skriptfehler. Bis v2.9 stürzte die Karte beim Zeichnen ab und nur der
//      Text blieb stehen (den bekam Puls beim nächsten Senden: „Ob man ein Rezept von Hand eintragen kann, weiß ich leider
//      nicht.“). Gegen den alten Stand (v2.9) läuft dieser Schritt rot – so ist der Fehler belegt.
//   2  Die Hand-Karte: leer, nicht schon beim Öffnen rot; ein leer verlassenes Pflichtfeld wird markiert; ausfüllen →
//      „Neuer Patient“ → gespeichert; nach dem Neuladen steht die Karte noch da, Gesprächstitel „Rezept …“, keine Nutzerblase
//   3  Akte → „Von Hand“: Dialog mit Rezeptdatum + Diagnose als Pflicht (bestehender Weg, darf nicht kaputtgehen)
//   4  Bericht TP-04 (24 Sitzungen, zwei Rezepte): Kopf mit Praxis + Berichtsdatum; erstes Rezept → Sitzungen 1–10, Rezept
//      zweites Rezept (Demo: relativ zu heute) → Sitzungen 15–24, „Ohne Rezept“ 11–14 (abrechnungsrelevant); keine Quellen und kein „Pat.:“ im Text; Verlauf
//      Beginn → Ende (NRS 7 → 2, FBA 40 → 10 cm); Empfehlung nicht erfunden; „Belege zeigen“ blendet Quellen ein (FBA: 9)
//   5  PDF über „Als PDF“: Datei kommt (den Text der Seiten prüft worker/test/v210.test.js)
//   6  Kein seitliches Scrollen (gegen clientWidth), keine Skriptfehler; Bilder nach <ordner>
// Aufruf: PLAYWRIGHT_MODUL=…/playwright-core/index.mjs node tests/v210.mjs [basis-url] [screenshot-ordner]
//   Eingrenzen: PULS_MOTOREN=chromium,webkit  PULS_GERAETE=handy,laptop  PULS_SCHEMAS=light,dark  PULS_NUR=1,2
import { mkdir } from "node:fs/promises";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { zielPruefen } from "./ziel.mjs";
import { createRequire } from "node:module";
// Reihenfolge der Bericht-Abschnitte nur an einer Stelle (praxislogik.js) – die Prüfung liest sie dort
const { BERICHT_ABSCHNITTE } = createRequire(import.meta.url)("../praxislogik.js");

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = resolve(fileURLToPath(new URL("..", import.meta.url)));
const [, , basis = "http://localhost:8788", aus = join(WURZEL, "screenshots", "v210")] = process.argv;
if (/puls\.automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
await mkdir(aus, { recursive: true });
const liste = (name, standard) => (process.env[name] || standard).split(",").map((s) => s.trim()).filter(Boolean);
const MOTOREN = liste("PULS_MOTOREN", "chromium,webkit");
const GERAETE = liste("PULS_GERAETE", "handy,laptop");
const SCHEMAS = liste("PULS_SCHEMAS", "light,dark");
const NUR = liste("PULS_NUR", "1,2,3,4,5");
const fehler = []; let n = 0;
const pruefe = (ok, t) => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function sicher(name, f) { try { await f(); } catch (e) { pruefe(false, `${name}: abgebrochen – ${String(e.message || e).split("\n")[0]}`); } }
const zuBreit = (page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);

async function oeffnen(browser, geraet, schema) {
  const handy = geraet === "handy";
  const ctx = await browser.newContext({ viewport: handy ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: handy ? 2 : 1, isMobile: handy, hasTouch: handy, colorScheme: schema, acceptDownloads: true });
  await ctx.addInitScript(() => { try { Object.defineProperty(window, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {} }, configurable: true }); } catch { /* egal */ } });
  const page = await ctx.newPage();
  const fehlerSeite = [];
  const chat = [];
  page.on("pageerror", (e) => fehlerSeite.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::|Refused to apply a stylesheet/.test(m.text())) fehlerSeite.push(m.text()); });
  page.on("request", (r) => { if (/\/api\/chat\b/.test(r.url())) chat.push(r.postData() || ""); });
  await page.goto(`${basis}/?demo=1#/`);
  await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
  return { ctx, page, fehlerSeite, chat };
}
async function karteBild(page, sel, name) { await warte(350); const k = page.locator(sel).last(); await k.scrollIntoViewIfNeeded(); await k.screenshot({ path: join(aus, `${name}.png`) }); }
const nutzerBlasen = (page) => page.$$eval(".nachricht.von-dir, .nachricht.nutzer, .nachricht.von-nutzer", (l) => l.map((x) => x.textContent.replace(/\s+/g, " ").trim()));
async function rezeptStarten(page) {
  const chip = page.locator('#chips-leiste:not([hidden]) [data-schnell="rezept"]');
  if (await chip.count()) await chip.click(); else await page.click('.vorschlag[data-schnell="rezept"]');
  await page.waitForSelector(".rezept-start");
}
const handKarte = (page) => page.locator(".karte-rezept").last();

async function lauf(motor, browser, geraet, schema) {
  const tag = `${motor}/${geraet}/${schema}`;
  const { ctx, page, fehlerSeite, chat } = await oeffnen(browser, geraet, schema);
  const zeigen = schema === "light" || geraet === "handy";
  try {
    if (NUR.includes("1")) await sicher(`${tag} 1 Von Hand`, async () => {
      await rezeptStarten(page);
      const blasenVorher = (await nutzerBlasen(page)).length;
      await page.locator('[data-aktion="rezept-hand"]').last().click();
      const da = await page.waitForSelector(".karte-rezept", { timeout: 5000 }).then(() => true).catch(() => false);
      await warte(600);
      pruefe(da, `${tag} 1: „Von Hand eintragen“ öffnet die Rezept-Karte`);
      pruefe(fehlerSeite.length === 0, `${tag} 1: kein Skriptfehler (${fehlerSeite.join(" | ").slice(0, 160)})`);
      const blasen = await nutzerBlasen(page);
      pruefe(blasen.length === blasenVorher && !blasen.some((b) => /von Hand/i.test(b)), `${tag} 1: keine Nachricht „Rezept von Hand eintragen“ im Gespräch (${blasen.slice(-1)})`);
      pruefe(chat.length === 0, `${tag} 1: nichts an Puls geschickt (/api/chat: ${chat.length})`);
      pruefe(await page.locator(".rezept-start").count() === 0, `${tag} 1: Start-Karte an derselben Stelle ersetzt (kein ausgegrauter Foto-Knopf)`);
      if (!da) return;
      const titel = await handKarte(page).locator(".karte-titel").textContent();
      pruefe(/Rezept von Hand/.test(titel), `${tag} 1: Titel „${titel.trim()}“`);
    });

    if (NUR.includes("2")) await sicher(`${tag} 2 Hand-Karte`, async () => {
      if (!(await page.locator(".karte-rezept").count())) { await rezeptStarten(page); await page.locator('[data-aktion="rezept-hand"]').last().click(); await page.waitForSelector(".karte-rezept"); }
      const k = handKarte(page);
      const werte = await k.locator("input[data-rezeptfeld]:not([type=checkbox])").evaluateAll((l) => l.map((x) => x.value).join(""));
      pruefe(werte === "", `${tag} 2: alle Felder leer`);
      pruefe(await k.locator(".rezept-feld.wert-fehlt").count() === 0, `${tag} 2: beim Öffnen nichts rot`);
      if (zeigen) await karteBild(page, ".karte-rezept", `${motor}-${geraet}-${schema}-hand-leer`);
      await k.locator('input[data-rezeptfeld="vorname"]').focus();
      await k.locator('input[data-rezeptfeld="nachname"]').focus();
      pruefe(await k.locator('.rezept-feld[data-feld="vorname"].wert-fehlt').count() === 1, `${tag} 2: leer verlassenes Pflichtfeld wird markiert`);
      const knopf = k.locator('[data-aktion="rezept-speichern"]');
      pruefe(await knopf.isDisabled(), `${tag} 2: Speichern gesperrt, solange Pflichtfelder fehlen`);
      const felder = { vorname: "Testa", nachname: "Handeintrag", geburtsdatum: "02.02.1990", strasse: "Teststraße 1", plz: "90402", ort: "Nürnberg", telefon: "0911 000 0199", rezeptdatum: "10.12.2026", diagnose: "Lumbago (Testdaten)", anzahl: "6" };
      for (const [f, w] of Object.entries(felder)) { const e = k.locator(`input[data-rezeptfeld="${f}"]`); if (await e.count()) await e.fill(w); }
      await warte(200);
      await k.locator(".kandidat.neu").click();
      await warte(150);
      pruefe(!(await knopf.isDisabled()), `${tag} 2: alles da → Speichern frei („${(await knopf.textContent()).trim()}“)`);
      pruefe(await k.locator(".rezept-feld.wert-fehlt").count() === 0, `${tag} 2: ausgefüllt → keine rote Markierung mehr`);
      await knopf.click();
      await page.waitForFunction(() => { const x = [...document.querySelectorAll(".karte-rezept")].pop(); return x && x.classList.contains("erledigt"); }, null, { timeout: 10000 });
      const t = await handKarte(page).textContent();
      pruefe(/Rezept gespeichert · TH-\d\d/.test(t), `${tag} 2: neuer Patient mit Rezept gespeichert (${(t.match(/Rezept gespeichert · \S+/) || [""])[0]})`);
      await page.reload();
      await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 20000 });
      await warte(800);
      pruefe(await page.locator(".karte-rezept.erledigt").count() >= 1, `${tag} 2: nach Neuladen steht die Karte noch da`);
      const blasen = await nutzerBlasen(page);
      pruefe(!blasen.some((b) => /von Hand/i.test(b)), `${tag} 2: nach Neuladen keine Nutzernachricht „von Hand“`);
      pruefe(fehlerSeite.length === 0, `${tag} 2: kein Skriptfehler`);
      pruefe(await zuBreit(page) <= 0, `${tag} 2: kein seitliches Scrollen`);
    });

    if (NUR.includes("3")) await sicher(`${tag} 3 Akte`, async () => {
      await page.goto(`${basis}/?demo=1#/notizen`);
      const zeile = page.locator('a[href^="#/notizen/p/"]:has-text("TP-04")').first();
      await zeile.waitFor({ state: "attached", timeout: 15000 });
      await page.goto(`${basis}/?demo=1${await zeile.getAttribute("href")}`); // die Akte über ihre Adresse (Liste am Handy im Menü)
      const hand = page.locator('[data-ordner="rezept-hand"]').first();
      await hand.waitFor({ timeout: 10000 });
      await hand.click();
      const dlg = page.locator("dialog[open]").last();
      await dlg.waitFor({ timeout: 5000 });
      const text = await dlg.textContent();
      pruefe(/Rezept von Hand · TP-04/.test(text) && /Rezeptdatum/.test(text) && /Diagnose/.test(text), `${tag} 3: Akte → „Von Hand“ öffnet den Rezept-Dialog`);
      await page.keyboard.press("Escape");
      await warte(400);
      await page.goto(`${basis}/?demo=1#/`);
      await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 20000 });
    });

    if (!(await page.locator("#ansicht-chat:not([hidden])").count())) { await page.goto(`${basis}/?demo=1#/`); await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 20000 }); }
    if (NUR.includes("4")) await sicher(`${tag} 4 Bericht`, async () => {
      const chip = page.locator('#chips-leiste:not([hidden]) [data-schnell="bericht"]');
      if (await chip.count()) await chip.click(); else await page.click('.vorschlag[data-schnell="bericht"]');
      await page.locator('[data-aktion="waehle"]:has-text("TP-04")').last().click();
      await page.waitForSelector(".karte-bericht", { timeout: 20000 });
      await warte(500);
      const k = page.locator(".karte-bericht").last();
      const text = (await k.innerText()).replace(/\s+/g, " ");
      pruefe(/Praxis PhysioWorks/i.test(text) && /Berichtsdatum \d\d\.\d\d\.\d{4}/i.test(text), `${tag} 4: Kopf mit Praxis und Berichtsdatum`);
      pruefe(/Michael Mustermann, geb\. 03\.04\.1961/.test(text) && /Bandscheibenvorfall L4\/L5/.test(text), `${tag} 4: Patient und Diagnose`);
      pruefe(/24 Sitzungen/i.test(text), `${tag} 4: 24 Sitzungen`);
      // Die Demo datiert die Rezepte relativ zu heute (am 17.12.: 17.10. und 23.11.) – geprüft wird die Zuordnung, nicht das Datum
      const erstes = text.match(/Rezept vom (\d\d\.\d\d\.\d{4})(?:(?!Rezept vom).)*?Sitzungen 1–10/);
      pruefe(!!erstes, `${tag} 4: erstes Rezept${erstes ? ` (${erstes[1]})` : ""} → Sitzungen 1–10`);
      const zweites = text.match(/Rezept vom (\d\d\.\d\d\.\d{4})(?:(?!Rezept vom).)*?Sitzungen 15–24/);
      pruefe(!!zweites && !!erstes && zweites[1] !== erstes[1], `${tag} 4: zweites Rezept${zweites ? ` (${zweites[1]})` : ""} → Sitzungen 15–24`);
      pruefe(/Ohne Rezept.*Sitzungen 11–14/.test(text) && /abrechnungsrelevant/.test(text), `${tag} 4: Sitzungen 11–14 ohne Rezept, als offener Punkt`);
      pruefe(!/\bS\d+ · \d\d\./.test(text) && !/\[S\d/.test(text), `${tag} 4: keine Quellen im Text`);
      pruefe(!/Pat\.:/.test(text), `${tag} 4: kein „Pat.:“`);
      pruefe(/Schmerz \(NRS\) 7\s*→\s*2/.test(text) && /40 cm\s*→\s*10 cm/.test(text), `${tag} 4: Verlauf Beginn → Ende (NRS 7 → 2, FBA 40 → 10 cm)`);
      const titel = await k.locator("h3.augenbraue").allTextContents();
      const reihe = BERICHT_ABSCHNITTE.map(([, t]) => t).filter((t) => t !== "Offene Punkte");
      const pos = reihe.map((r) => titel.findIndex((t) => t.trim() === r));
      pruefe(pos.every((p, i) => p >= 0 && (i === 0 || p > pos[i - 1])), `${tag} 4: Abschnitte in Arzt-Reihenfolge (${titel.map((t) => t.trim()).join(" · ")})`);
      const ohneEmpfehlung = (text.match(/Keine Empfehlung diktiert/g) || []).length; // v2.11: stand vorher auch unter „Offene Punkte“
      pruefe(ohneEmpfehlung === 1 && /Empfehlung\s*Keine Empfehlung diktiert/i.test(text), `${tag} 4: Empfehlung nicht erfunden – steht genau einmal, unter „Empfehlung“ (${ohneEmpfehlung})`);
      pruefe(await k.locator(".angabe-patient").count() >= 2, `${tag} 4: Patientenangaben als Zitat markiert`);
      if (zeigen) await karteBild(page, ".karte-bericht", `${motor}-${geraet}-${schema}-bericht`);
      const belege = k.locator('[data-aktion="bericht-belege"]');
      await belege.click();
      await warte(300);
      const fba = await page.locator(".karte-bericht").last().locator('.messwerte > li:has-text("Finger-Boden-Abstand") .quelle-s').count();
      pruefe(fba === 9, `${tag} 4: „Belege zeigen“ → FBA mit 9 Quellen (${fba})`);
      pruefe(await page.locator(".karte-bericht").last().locator('[data-aktion="bericht-belege"]').getAttribute("aria-pressed") === "true", `${tag} 4: Belege-Knopf meldet „gedrückt“`);
      if (zeigen && geraet === "handy") await karteBild(page, ".karte-bericht", `${motor}-${geraet}-${schema}-bericht-belege`);
      pruefe(await zuBreit(page) <= 0, `${tag} 4: kein seitliches Scrollen`);
    });

    if (NUR.includes("5")) await sicher(`${tag} 5 PDF`, async () => {
      if (!(await page.locator(".karte-bericht").count())) return pruefe(false, `${tag} 5: kein Bericht da`);
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.locator(".karte-bericht").last().locator("button", { hasText: "Als PDF" }).click()]);
      const datei = join(aus, `${motor}-${geraet}-${schema}-bericht.pdf`);
      await dl.saveAs(datei);
      const roh = (await readFile(datei)).toString("latin1");
      pruefe(/Therapiebericht_TP-04/.test(dl.suggestedFilename()) && roh.startsWith("%PDF"), `${tag} 5: PDF heruntergeladen (${dl.suggestedFilename()})`);
      pruefe(roh.length > 5000 && /\/Count 2\b/.test(roh), `${tag} 5: PDF: Bericht auf Seite 1, Belege als Anhang auf Seite 2 (Inhalt prüft worker/test/v210.test.js)`);
    });
    pruefe(fehlerSeite.length === 0, `${tag}: keine Skriptfehler (${fehlerSeite.join(" | ").slice(0, 200)})`);
  } finally { await ctx.close(); }
}

for (const motor of MOTOREN) {
  const browser = await pw[motor].launch();
  try { for (const g of GERAETE) for (const s of SCHEMAS) await lauf(motor, browser, g, s); } finally { await browser.close(); }
}
console.log(`\n${n - fehler.length}/${n} grün${fehler.length ? `, ${fehler.length} rot:\n  ${fehler.join("\n  ")}` : ""}`);
process.exit(fehler.length ? 1 : 0);
