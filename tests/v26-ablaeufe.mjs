// v2.6 – neue Abläufe im Browser (Chromium + WebKit, Handy 390 px und Laptop 1440 px, Hell/Dunkel), nur Demo- und Testdaten:
//   1  Start: fünf Schnellaktionen inkl. „Rezept fotografieren“, Bericht-Kachel „Ein Format, alle Sitzungen“
//   2  Rezept (Demo-Beispiele): Datenschutz-Hinweis vor dem Foto; „mehrdeutig“ (2 × Michael Mustermann mit gleichem Geburtsdatum)
//      → keine Vorauswahl, Knopf gesperrt, bis ein Mensch wählt → Rezept bei TP-04 gespeichert, Akte zeigt es
//   3  Rezept „neu“: Pflichtfelder (Rezeptdatum unleserlich, Telefon steht nie auf dem Rezept) sperren das Anlegen, bis sie
//      eingetragen sind → neuer Patient EM-01 mit Rezept; „ohne Geburtsdatum“: keine Zuordnung, nach Eintragen eindeutig
//   4  Echtes Foto (Bilddatei) im Demo-Modus: Hinweis „Beispiel statt deines Fotos“, Karte erscheint
//   5  Bericht TP-04 (24 Sitzungen): ein Format (v2.10: Format 3), Kopf mit Diagnose, Rezepte mit ihren Sitzungen,
//      Quellen (S…) erst hinter „Belege zeigen“, PDF
//   6  Akte TP-04: Stammdaten, Rezepte, Befund (PDF) hochladen, ansehen/laden, löschen
//   7  Verlauf-Frage „Wie hat sich TP-04 seit Beginn entwickelt?“ → Antwort mit Sitzung + Datum
//   8  Kein seitliches Scrollen, keine Skriptfehler; Screenshots nach <ordner>
//  10  Schmale Handys (320 und 360 px): Rezept-Start, alle Beispiel-Rezepte, Bericht, Patientenliste und Akte ohne seitlichen
//      Überstand (gemessen gegen clientWidth) – v2.6: lange Beispiel-Chips drückten die Startkarte 49 bzw. 11 px über den Rand
// Aufruf: PLAYWRIGHT_MODUL=…/playwright-core/index.mjs node tests/v26-ablaeufe.mjs [basis-url] [screenshot-ordner]
//   Eingrenzen: PULS_MOTOREN=chromium,webkit  PULS_GERAETE=handy,laptop  PULS_SCHEMAS=light,dark
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { zielPruefen } from "./ziel.mjs";
import { createRequire } from "node:module";
// Reihenfolge der Bericht-Abschnitte nur an einer Stelle (praxislogik.js) – die Prüfung liest sie dort
const { BERICHT_ABSCHNITTE } = createRequire(import.meta.url)("../praxislogik.js");

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = resolve(fileURLToPath(new URL("..", import.meta.url)));
const [, , basis = "http://localhost:8788", aus = join(WURZEL, "screenshots", "v26")] = process.argv;
if (/puls\.automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
await mkdir(aus, { recursive: true });
const liste = (name, standard) => (process.env[name] || standard).split(",").map((s) => s.trim()).filter(Boolean);
const MOTOREN = liste("PULS_MOTOREN", "chromium,webkit");
const GERAETE = liste("PULS_GERAETE", "handy,laptop");
const SCHEMAS = liste("PULS_SCHEMAS", "light,dark");
const fehler = []; let n = 0;
const pruefe = (ok, t) => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function sicher(name, f) { try { await f(); } catch (e) { pruefe(false, `${name}: abgebrochen – ${String(e.message || e).split("\n")[0]}`); } }

async function oeffnen(browser, geraet, schema) {
  const handy = geraet === "handy";
  const ctx = await browser.newContext({ viewport: handy ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: handy ? 2 : 1, isMobile: handy, hasTouch: handy, colorScheme: schema, acceptDownloads: true });
  await ctx.addInitScript(() => { try { Object.defineProperty(window, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {} }, configurable: true }); } catch { /* egal */ } });
  const page = await ctx.newPage();
  const fehlerSeite = [];
  page.on("pageerror", (e) => fehlerSeite.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::|Refused to apply a stylesheet/.test(m.text())) fehlerSeite.push(m.text()); });
  await page.goto(`${basis}/?demo=1#/`);
  await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
  return { ctx, page, fehlerSeite };
}
// v2.6: gegen clientWidth – Chromium im Handy-Modus verbreitert innerWidth bei Überstand einfach mit (blieb so unsichtbar)
const zuBreit = (page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);
let bildNr = 0;
async function bild(page, name, { ganz = false } = {}) { bildNr++; await warte(350); await page.screenshot({ path: join(aus, `${String(bildNr).padStart(2, "0")}-${name}.png`), fullPage: ganz }); }
async function karteBild(page, sel, name) { bildNr++; await warte(350); const k = page.locator(sel).last(); await k.scrollIntoViewIfNeeded(); await k.screenshot({ path: join(aus, `${String(bildNr).padStart(2, "0")}-${name}.png`) }); }
async function antwortAbwarten(page, muster, timeout = 25000) {
  await page.waitForFunction((m) => {
    const t = [...document.querySelectorAll(".von-puls .nachricht-text")].pop();
    return !document.querySelector("#senden.stoppt") && !document.querySelector(".von-puls .tippen") && t && new RegExp(m).test(t.textContent);
  }, muster, { timeout });
}
async function rezeptStarten(page) {
  const chip = page.locator('#chips-leiste:not([hidden]) [data-schnell="rezept"]');
  if (await chip.count()) await chip.click(); else await page.click('.vorschlag[data-schnell="rezept"]');
  await page.waitForSelector(".rezept-start:last-of-type");
}
/** Wartet, bis eine NEUE Rezept-Karte fertig gelesen dasteht (nicht die vorige). */
async function neueKarteAbwarten(page, vorher) {
  await page.waitForFunction((v) => {
    const alle = document.querySelectorAll(".karte-rezept, .von-puls [data-karte] .hinweis-box-kopf");
    const k = [...document.querySelectorAll(".karte-rezept")].pop();
    return document.querySelectorAll(".karte-rezept").length > v && k && k.querySelector(".rezept-dynamisch") && alle.length;
  }, vorher, { timeout: 15000 });
  await warte(200);
}
const kartenZahl = (page) => page.locator(".karte-rezept").count();
async function beispielLesen(page, id) {
  await rezeptStarten(page);
  const vorher = await kartenZahl(page);
  await page.locator(`[data-aktion="rezept-beispiel"][data-wert="${id}"]`).last().click();
  await neueKarteAbwarten(page, vorher);
}
async function speichernAbwarten(page) {
  await rezeptKarte(page).locator('[data-aktion="rezept-speichern"]').click();
  await page.waitForFunction(() => { const k = [...document.querySelectorAll(".karte-rezept")].pop(); return k && k.classList.contains("erledigt"); }, null, { timeout: 10000 });
  return rezeptKarte(page).textContent();
}
const rezeptKarte = (page) => page.locator(".karte-rezept").last();
const zustand = (page) => page.evaluate(() => {
  const k = [...document.querySelectorAll(".karte-rezept")].pop();
  if (!k) return null;
  return {
    status: (k.querySelector(".pflicht-status") || {}).textContent || "",
    knopf: k.querySelector('[data-aktion="rezept-speichern"]') ? { aus: k.querySelector('[data-aktion="rezept-speichern"]').disabled, text: k.querySelector('[data-aktion="rezept-speichern"]').textContent.trim() } : null,
    kandidaten: [...k.querySelectorAll(".kandidat:not(.neu) strong")].map((x) => x.textContent),
    gewaehlt: (k.querySelector("input[data-rezeptwahl]:checked") || {}).value || "",
    hinweis: (k.querySelector(".zuordnung-hinweis") || {}).textContent || "",
    unsicher: [...k.querySelectorAll(".rezept-feld.unsicher")].map((x) => x.dataset.feld),
  };
});
async function feld(page, name, wert) {
  const f = rezeptKarte(page).locator(`input[data-rezeptfeld="${name}"]`);
  await f.fill(wert);
  await warte(120);
}

async function lauf(motor, browser, geraet, schema) {
  const tag = `${motor}/${geraet}/${schema}`;
  const handy = geraet === "handy";
  const { ctx, page, fehlerSeite } = await oeffnen(browser, geraet, schema);
  const zeigen = schema === "light" || geraet === "handy"; // Bilder: alle hellen, dazu dunkel am Handy
  try {
    // 1 Start
    await sicher(`${tag} 1 Start`, async () => {
      const titel = await page.$$eval(".vorschlag strong", (l) => l.map((x) => x.textContent));
      pruefe(titel.join("|") === "Behandlung diktieren|Rezept fotografieren|Notiz suchen|Bericht erstellen|Was steht heute an?", `${tag} 1: fünf Schnellaktionen inkl. Rezept (${titel.join(", ")})`);
      pruefe(await page.locator('.vorschlag[data-schnell="bericht"]').textContent().then((t) => /Ein Format, alle Sitzungen/.test(t)), `${tag} 1: Bericht-Kachel „Ein Format, alle Sitzungen“`);
      pruefe(await zuBreit(page) <= 0, `${tag} 1: kein seitliches Scrollen`);
      if (zeigen) await bild(page, `${motor}-${geraet}-${schema}-start`);
    });

    // 2 Rezept mehrdeutig
    await sicher(`${tag} 2 Rezept mehrdeutig`, async () => {
      await rezeptStarten(page);
      const start = await page.locator(".rezept-start").last().textContent();
      pruefe(/Nur erfundene Test-Rezepte fotografieren/.test(start) && /AV-Vertrag/.test(start), `${tag} 2: Datenschutz-Hinweis vor dem Foto`);
      if (zeigen) await karteBild(page, ".rezept-start", `${motor}-${geraet}-${schema}-rezept-start`);
      const vorher = await kartenZahl(page);
      await page.locator('[data-aktion="rezept-beispiel"][data-wert="mehrdeutig"]').last().click();
      await neueKarteAbwarten(page, vorher);
      let z = await zustand(page);
      pruefe(z.kandidaten.join(",") === "TP-04,TP-06" && z.gewaehlt === "", `${tag} 2: zwei gleiche Namen + Geburtsdatum → Auswahl, nichts vorgewählt (${z.kandidaten}; „${z.gewaehlt}“)`);
      pruefe(z.knopf && z.knopf.aus && /Erst auswählen/.test(z.knopf.text), `${tag} 2: Speichern gesperrt, bis ein Mensch wählt`);
      pruefe(/Bitte selbst auswählen/.test(z.hinweis), `${tag} 2: klarer Hinweis („${z.hinweis.trim()}“)`);
      pruefe(["strasse", "plz", "ort"].every((f) => z.unsicher.includes(f)), `${tag} 2: unleserliche Felder markiert (${z.unsicher})`);
      if (zeigen) await karteBild(page, ".karte-rezept", `${motor}-${geraet}-${schema}-rezept-mehrdeutig`);
      await rezeptKarte(page).locator('.kandidat:has-text("TP-04")').click();
      z = await zustand(page);
      pruefe(z.gewaehlt && !z.knopf.aus && /bei TP-04 speichern/.test(z.knopf.text), `${tag} 2: nach der Wahl „Rezept bei TP-04 speichern“ (${z.knopf.text})`);
      pruefe(/Rezept gespeichert · TP-04/.test(await speichernAbwarten(page)), `${tag} 2: gespeichert bei TP-04`);
      if (zeigen) await karteBild(page, ".karte-rezept.erledigt", `${motor}-${geraet}-${schema}-rezept-gespeichert`);
    });

    // 3 Rezept neu + ohne Geburtsdatum
    await sicher(`${tag} 3 Rezept neu`, async () => {
      await beispielLesen(page, "neu");
      let z = await zustand(page);
      pruefe(z.kandidaten.length === 0 && /Rezeptdatum/.test(z.status) && /Telefonnummer/.test(z.status), `${tag} 3: neu, es fehlen Rezeptdatum + Telefon („${z.status.trim()}“)`);
      await rezeptKarte(page).locator(".kandidat.neu").click();
      z = await zustand(page);
      pruefe(z.gewaehlt === "neu" && z.knopf.aus, `${tag} 3: „Neuer Patient“ gewählt, Anlegen gesperrt wegen Pflichtfeldern`);
      if (zeigen) await karteBild(page, ".karte-rezept", `${motor}-${geraet}-${schema}-rezept-neu-pflichtfelder`);
      await feld(page, "rezeptdatum", "01.12.2026");
      await feld(page, "telefon", "0911 000 0177");
      z = await zustand(page);
      pruefe(!z.knopf.aus && /Alle Pflichtfelder sind da/.test(z.status), `${tag} 3: alles da → „${z.knopf.text}“`);
      pruefe(/Rezept gespeichert · EM-01/.test(await speichernAbwarten(page)), `${tag} 3: neuer Patient EM-01 mit Rezept`);
      await beispielLesen(page, "ohne-geburtsdatum");
      z = await zustand(page);
      pruefe(z.kandidaten.join(",") === "TP-04,TP-05,TP-06" && z.gewaehlt === "" && /ohne Geburtsdatum ordne ich nicht zu/.test(z.hinweis), `${tag} 3: ohne Geburtsdatum keine Zuordnung (${z.kandidaten})`);
      await feld(page, "geburtsdatum", "17.09.1985");
      z = await zustand(page);
      pruefe(z.kandidaten.join(",") === "TP-05" && z.gewaehlt === "", `${tag} 3: mit Geburtsdatum nur noch TP-05 – trotzdem keine stille Wahl`);
      await rezeptKarte(page).locator('[data-aktion="rezept-verwerfen"]').click();
      await page.click("#frage-ja");
      await page.waitForFunction(() => /Rezept verworfen/.test(document.body.textContent));
      pruefe(true, `${tag} 3: Verwerfen speichert nichts`);
    });

    // 4 echtes Foto im Demo-Modus
    await sicher(`${tag} 4 Foto`, async () => {
      await rezeptStarten(page);
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAFElEQVR4nGP8z8DAwMDAxMDAwAAAH/4DAbPq3IEAAAAASUVORK5CYII=", "base64");
      const vorher = await kartenZahl(page);
      const [wahl] = await Promise.all([page.waitForEvent("filechooser"), page.locator('[data-aktion="rezept-foto"]').last().click()]);
      await wahl.setFiles({ name: "testrezept.png", mimeType: "image/png", buffer: png });
      await neueKarteAbwarten(page, vorher);
      const t = await page.locator(".von-puls .nachricht-text").last().textContent();
      pruefe(/Statt deines Fotos habe ich ein Beispiel-Rezept gelesen/.test(t), `${tag} 4: Foto gewählt → Demo sagt ehrlich „Beispiel statt deines Fotos“`);
    });

    // 4b Neuladen, während das Rezept gelesen wird (Handy gesperrt, Safari lädt neu): Karte hängt nicht
    await sicher(`${tag} 4b Neuladen beim Lesen`, async () => {
      await rezeptStarten(page);
      await page.locator('[data-aktion="rezept-beispiel"][data-wert="eindeutig"]').last().click();
      await page.waitForSelector(".rezept-laedt", { timeout: 5000 });
      const FERTIG = ".karte-rezept:not(:has(.rezept-laedt))"; // die ladende Karte trägt dieselbe Klasse
      const fertigVorher = await page.locator(FERTIG).count();
      await page.reload();
      await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 20000 });
      // v2.12: Startet der Service Worker beim Neuladen erst (Safari), liest die alte Seite manchmal noch zu Ende – dann steht
      // die fertige Karte da. Beides ist richtig, nur ewig „Lese das Rezept …“ nicht.
      const ok = await page.waitForFunction(([fertig, v]) => !document.querySelector(".rezept-laedt")
        && (/Das Lesen wurde unterbrochen/.test(document.body.textContent) || document.querySelectorAll(fertig).length > v), [FERTIG, fertigVorher], { timeout: 8000 }).then(() => true).catch(() => false);
      pruefe(ok, `${tag} 4b: nach dem Neuladen „unterbrochen“ oder fertig gelesen – nie ewig „Lese das Rezept …“`);
    });

    // 5 Bericht TP-04
    await sicher(`${tag} 5 Bericht`, async () => {
      await page.locator('#chips-leiste [data-schnell="bericht"]').click();
      await page.locator('[data-aktion="waehle"]:has-text("TP-04")').last().click();
      await page.waitForSelector(".karte-bericht", { timeout: 20000 });
      await antwortAbwarten(page, "Therapiebericht für TP-04");
      const k = page.locator(".karte-bericht").last();
      const text = (await k.innerText()).replace(/\s+/g, " ");
      pruefe(/Therapiebericht · TP-04/.test(text) && /Michael Mustermann, geb\. 03\.04\.1961/.test(text), `${tag} 5: Bericht-Kopf mit Patient`);
      pruefe(/Diagnose laut Rezept/i.test(text) && /Bandscheibenvorfall L4\/L5/.test(text) && /Rezept vom \d\d\.\d\d\.\d{4}/.test(text), `${tag} 5: Diagnose im Kopf, Rezepte mit Datum`);
      pruefe(/24 Sitzungen/i.test(text), `${tag} 5: 24 Sitzungen`);
      const abschnitte = (await k.locator(".abschnitt h3").allTextContents()).map((t) => t.trim());
      pruefe(abschnitte.slice(1).join("|") === BERICHT_ABSCHNITTE.map(([, t]) => t).join("|"), `${tag} 5: einheitliche Abschnitte (${abschnitte.join(", ")})`);
      pruefe(await k.locator(".quelle-s").count() === 0, `${tag} 5: keine Quellen im Text`);
      await k.locator('[data-aktion="bericht-belege"]').click();
      await warte(250);
      pruefe(await page.locator(".karte-bericht").last().locator(".quelle-s").count() >= 6, `${tag} 5: „Belege zeigen“ → Quellen (S…)`);
      if (zeigen) await karteBild(page, ".karte-bericht", `${motor}-${geraet}-${schema}-bericht-einheitlich`);
      if (schema === "light") {
        const [d] = await Promise.all([page.waitForEvent("download"), k.locator('[data-aktion="bericht-pdf"]').click()]);
        const pfad = join(aus, `${motor}-${geraet}-therapiebericht-TP-04.pdf`);
        await d.saveAs(pfad);
        pruefe(/^PhysioWorks_Therapiebericht_TP-04_/.test(d.suggestedFilename()), `${tag} 5: PDF „${d.suggestedFilename()}“`);
      }
      const quelle = page.locator(".karte-bericht").last().locator(".quelle-s").first();
      const ziel = await quelle.getAttribute("href");
      pruefe(/^#\/notizen\/n\//.test(ziel || ""), `${tag} 5: Quelle verlinkt die Notiz`);
    });

    // 6 Akte TP-04
    await sicher(`${tag} 6 Akte`, async () => {
      await page.goto(`${basis}/?demo=1#/notizen/p/7e3c1a52-0004-4000-8000-000000000004`);
      await page.waitForSelector(".akte .akte-block", { timeout: 15000 });
      await page.waitForFunction(() => document.querySelectorAll(".akte .akte-eintrag").length >= 2);
      const t = await page.locator(".akte").textContent();
      pruefe(/Musterweg 12, 90402 Nürnberg/.test(t) && /0911 000 0104/.test(t), `${tag} 6: Stammdaten in der Akte`);
      pruefe((await page.locator(".akte-block:has-text('Rezepte') .akte-eintrag").count()) >= 3, `${tag} 6: Rezepte (zwei alte + das neue per Foto)`);
      if (zeigen) await bild(page, `${motor}-${geraet}-${schema}-akte`, { ganz: false });
      // langsames Gerät: Wer gleich das zweite Feld antippt, wird nicht ins erste zurückgeholt (sonst landet das Getippte dort)
      const feld = await page.evaluate(() => new Promise((ok) => {
        document.querySelector('.akte [data-ordner="stammdaten"]').click();
        const nach = () => { const f = document.querySelector('#dialog-akte[open] [name="nachname"]'); if (!f) { requestAnimationFrame(nach); return; } f.focus(); setTimeout(() => ok(document.activeElement.name || document.activeElement.tagName), 200); };
        nach();
      }));
      pruefe(feld === "nachname", `${tag} 6: Dialog holt den Cursor nicht aus dem Feld, das man schon angetippt hat (${feld})`);
      await page.click("#akte-abbrechen");
      await page.waitForFunction(() => !document.querySelector("#dialog-akte").open);
      const pdf = Buffer.concat([Buffer.from("%PDF-1.4\n% Testbefund – erfunden\n"), Buffer.alloc(800, 32)]);
      const [wahl] = await Promise.all([page.waitForEvent("filechooser"), page.click('[data-ordner="dokument-hochladen"]')]);
      await wahl.setFiles({ name: "MRT LWS Testbefund.pdf", mimeType: "application/pdf", buffer: pdf });
      await page.waitForSelector("#dialog-akte[open]");
      pruefe(await page.inputValue('#dialog-akte [name="titel"]') === "MRT LWS Testbefund" && await page.inputValue('#dialog-akte [name="art"]') === "mrt", `${tag} 6: Titel und Art aus dem Dateinamen vorgeschlagen`);
      await page.fill('#dialog-akte [name="datum"]', "03.11.2026");
      if (zeigen && handy) await bild(page, `${motor}-${geraet}-${schema}-befund-dialog`);
      await page.click("#akte-ok");
      await page.waitForFunction(() => /MRT LWS Testbefund/.test((document.querySelector(".akte") || {}).textContent || ""), null, { timeout: 10000 });
      pruefe(/MRT-Bericht · 03\.11\.2026 · PDF/.test(await page.locator(".akte").textContent()), `${tag} 6: Befund in der Akte (MRT-Bericht, Datum, PDF)`);
      const [d] = await Promise.all([page.waitForEvent("download"), page.click('[data-ordner="dokument-oeffnen"]')]);
      pruefe(d.suggestedFilename() === "MRT LWS Testbefund.pdf", `${tag} 6: Befund laden (${d.suggestedFilename()})`);
      await page.click('[data-ordner="dokument-loeschen"]');
      await page.click("#frage-ja");
      await page.waitForFunction(() => !/MRT LWS Testbefund/.test((document.querySelector(".akte") || {}).textContent || ""), null, { timeout: 10000 });
      pruefe(true, `${tag} 6: Befund gelöscht`);
      pruefe(await zuBreit(page) <= 0, `${tag} 6: Akte ohne seitliches Scrollen`);
    });

    // 7 Verlauf-Frage
    await sicher(`${tag} 7 Verlauf`, async () => {
      await page.goto(`${basis}/?demo=1#/`);
      await page.waitForSelector("#ansicht-chat:not([hidden])");
      await page.fill("#eingabe-text", "Wie hat sich TP-04 seit Beginn entwickelt?");
      await page.click("#senden");
      await antwortAbwarten(page, "Sitzungen");
      const t = await page.locator(".von-puls .nachricht-text").last().textContent();
      pruefe(/alle 24 Sitzungen/.test(t) && /Erstbefund \(Sitzung 1 am \d\d\.\d\d\.\)/.test(t) && /Zuletzt \(Sitzung 24 am/.test(t), `${tag} 7: Antwort aus der Historie mit Sitzung + Datum`);
      if (zeigen) await bild(page, `${motor}-${geraet}-${schema}-verlauf-antwort`);
    });

    pruefe(!fehlerSeite.length, `${tag}: keine Skriptfehler${fehlerSeite.length ? ` (${fehlerSeite.join(" | ")})` : ""}`);
  } finally { await ctx.close(); }
}

/**
 * 9 Neuer Name (v2.7): Puls überall – Titel, Gruß, Zeichen „P“, Eingabe, Antwort der Demo, Einstellungen –, der alte
 * Name nirgends sichtbar (außer „Gabi Diem“, der echten Praxismanagerin im Praxiswissen). Tiefer: tests/namenswaechter.mjs.
 */
async function umbenennen(motor, browser) {
  const tag = `${motor}/name`;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { try { Object.defineProperty(window, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {} }, configurable: true }); } catch { /* egal */ } });
  const page = await ctx.newPage();
  const fehlerSeite = [];
  page.on("pageerror", (e) => fehlerSeite.push(e.message));
  try {
    await page.goto(`${basis}/?demo=1#/`);
    await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
    const alterName = () => page.evaluate(() => {
      const texte = [document.title, document.body.innerText];
      for (const el of document.querySelectorAll("[placeholder],[aria-label],[title],[alt],meta[name=description]")) for (const a of ["placeholder", "aria-label", "title", "alt", "content"]) texte.push(el.getAttribute(a) || "");
      return texte.join("\n").replace(/Gabi Diem/g, "").match(/gabi/gi) || [];
    });
    pruefe((await alterName()).length === 0 && /ich bin Puls/.test(await page.textContent("#gruss")), `${tag} 9: Start mit „Puls“, alter Name nirgends`);
    pruefe(/^Puls – /.test(await page.title()), `${tag} 9: Seitentitel „${await page.title()}“`);
    pruefe(await page.getAttribute("#eingabe-text", "placeholder") === "Frag Puls oder diktiere …", `${tag} 9: Eingabe „Frag Puls …“`);
    await page.fill("#eingabe-text", "Wer bist du?");
    await page.click("#senden");
    await antwortAbwarten(page, "Ich bin Puls");
    const zeichen = await page.$$eval(".nachricht .avatar", (l) => l.map((a) => a.textContent.trim()));
    pruefe(zeichen.length > 0 && zeichen.every((z) => z === "P"), `${tag} 9: rundes Zeichen der Antworten „P“ (${[...new Set(zeichen)].join(",")})`);
    pruefe((await alterName()).length === 0, `${tag} 9: Antwort der Demo nennt „Puls“, alter Name nirgends (${(await alterName()).length})`);
    pruefe(!fehlerSeite.length, `${tag} 9: keine Skriptfehler${fehlerSeite.length ? ` (${fehlerSeite.join(" | ")})` : ""}`);
    await bild(page, `${motor}-name-puls`);
  } finally { await ctx.close(); }
}

/** 10 Schmale Handys: kein seitlicher Überstand in den neuen Ansichten (Chromium verbreitert innerWidth – darum clientWidth). */
async function schmal(motor, browser) {
  for (const breite of [320, 360]) {
    const tag = `${motor} ${breite}px`;
    const ctx = await browser.newContext({ viewport: { width: breite, height: 844 }, deviceScaleFactor: 2, isMobile: motor === "chromium", hasTouch: true });
    await ctx.addInitScript(() => { try { Object.defineProperty(window, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {} }, configurable: true }); } catch { /* egal */ } });
    try {
      const page = await ctx.newPage();
      await page.goto(`${basis}/?demo=1#/`);
      await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
      pruefe(await zuBreit(page) <= 0, `${tag} 10: Start ohne Überstand`);
      for (const id of ["mehrdeutig", "neu", "ohne-geburtsdatum"]) {
        await sicher(`${tag} 10 Rezept ${id}`, async () => {
          await beispielLesen(page, id);
          const w = await zuBreit(page);
          pruefe(w <= 0, `${tag} 10: Rezept „${id}“ mit Startkarte ohne Überstand${w > 0 ? ` (${w} px zu breit)` : ""}`);
        });
      }
      await sicher(`${tag} 10 Bericht`, async () => {
        await page.locator('#chips-leiste [data-schnell="bericht"]').click({ timeout: 5000 });
        await page.locator('[data-aktion="waehle"]:has-text("TP-04")').last().click({ timeout: 5000 });
        await antwortAbwarten(page, "Therapiebericht für TP-04");
        pruefe(await zuBreit(page) <= 0, `${tag} 10: Therapiebericht ohne Überstand`);
      });
      await sicher(`${tag} 10 Akte`, async () => {
        await page.evaluate(() => { location.hash = "#/notizen"; });
        await page.waitForSelector('.patient-karte:has-text("TP-04")');
        pruefe(await zuBreit(page) <= 0, `${tag} 10: Patientenliste ohne Überstand`);
        await page.click('.patient-karte:has-text("TP-04")');
        await page.waitForSelector(".akte");
        pruefe(await zuBreit(page) <= 0, `${tag} 10: Akte ohne Überstand`);
      });
      if (breite === 320) await bild(page, `${motor}-320-akte`);
    } finally { await ctx.close(); }
  }
}

for (const motor of MOTOREN) {
  const browser = motor === "chromium"
    ? await pw.chromium.launch({ channel: process.env.PULS_CHROMIUM_KANAL || "chrome", args: ["--mute-audio"] })
    : await pw.webkit.launch();
  try {
    for (const geraet of GERAETE) for (const schema of SCHEMAS) await lauf(motor, browser, geraet, schema);
    await sicher(`${motor} 9 Umbenennen`, () => umbenennen(motor, browser));
    await sicher(`${motor} 10 Schmal`, () => schmal(motor, browser));
  } finally { await browser.close(); }
}
await writeFile(join(aus, "ablaeufe-ergebnis.txt"), `${n - fehler.length} von ${n} grün\n${fehler.map((f) => `✗ ${f}`).join("\n")}\n`);
console.log(`\n${n - fehler.length} von ${n} Prüfungen grün.`);
if (fehler.length) { console.log("Rot:"); for (const f of fehler) console.log(`  ✗ ${f}`); }
process.exit(fehler.length ? 1 : 0);
