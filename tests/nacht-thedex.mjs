// Nacht 20.12.2026 – THEORG-Austausch über THEDEX (Prototyp) im Browser: Chromium + WebKit, Handy 390 px / Laptop 1440 px /
// schmal 320 px, Hell/Dunkel. Nur Demo-Daten und selbst gebaute Dateien mit erfundenen Personen.
//   0  Schalter AUS (zweiter Server ohne PULS_THEDEX): kein Knopf, kein Block in der Akte, kein „Für THEORG“, thedex.js wird nie geladen
//   1  Demo-Datei „Bekannt“ → Karte „Aus THEORG“, TP-05 eindeutig vorgewählt, Telefon aus der Datei, Hinweis „keine Rezeptdaten“,
//      gespeichert wird nichts von allein; „Nur Stammdaten abgleichen“ → „Nichts zu übernehmen“
//   2  „Umgezogen“ (ClientChange) → zugeordnet über die BISHERIGEN Daten, drei Änderungen einzeln; nur die Straße abhaken →
//      „Stammdaten abgeglichen“; in der Akte steht die neue Straße und noch die alte PLZ
//   3  „Gleicher Name + Geburtstag“ → mehrdeutig, nichts vorgewählt, Speichern gesperrt
//   4  „Neu mit Rezept“ ([PULS], Annahme) → neuer Patient mit Rezept angelegt
//   5  „Gelöscht“ → nur ein Satz („Puls löscht nie“), keine Karte
//   6  Eigene Dateien: kaputt, UTF-8, OEM, mehrere zugleich
//   7  Export: Bericht TP-04 „Für THEORG“ → ZIP mit PDF + TDX + LIESMICH; Akte TP-04 „Sitzungen für THEORG“ → TXT mit 24 Sitzungen;
//      TP-01 (ohne Stammdaten) → Hinweis statt Datei
//   Immer: kein /api/chat, keine Skriptfehler, kein seitliches Scrollen
// Aufruf: PLAYWRIGHT_MODUL=… PULS_BASIS_AUS=http://localhost:8797 node tests/nacht-thedex.mjs http://localhost:8796 [ordner]
import { mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { zielPruefen } from "./ziel.mjs";
import { schonGesehen } from "./hilfen.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = resolve(fileURLToPath(new URL("..", import.meta.url)));
const T = createRequire(import.meta.url)("../thedex.js");
const [, , basis = "http://localhost:8796", aus = join(WURZEL, "screenshots", "nacht-2026-12-20", "thedex")] = process.argv;
const basisAus = process.env.PULS_BASIS_AUS || "";
if (/puls\.automatilabs\.de|workers\.dev/.test(basis + basisAus)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
await mkdir(aus, { recursive: true });
const liste = (name, standard) => (process.env[name] || standard).split(",").map((s) => s.trim()).filter(Boolean);
const MOTOREN = liste("PULS_MOTOREN", "chromium,webkit");
const GERAETE = liste("PULS_GERAETE", "handy,laptop,schmal");
const SCHEMAS = liste("PULS_SCHEMAS", "light,dark");
const NUR = liste("PULS_NUR", "0,1,2,3,4,5,6,7");
const fehler = []; let n = 0;
const pruefe = (ok, t) => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function sicher(name, f) { try { await f(); } catch (e) { pruefe(false, `${name}: abgebrochen – ${String(e.message || e).split("\n")[0]}`); } }
const zuBreit = (page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);
const GROESSE = { handy: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 }, schmal: { width: 320, height: 640 } };

/** ZIP (stored) lesen → { name: Uint8Array } */
function zipLesen(buf) {
  const b = new Uint8Array(buf); const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); const aus = {};
  let o = 0;
  while (o + 30 <= b.length && dv.getUint32(o, true) === 0x04034b50) {
    const groesse = dv.getUint32(o + 18, true); const nl = dv.getUint16(o + 26, true); const el = dv.getUint16(o + 28, true);
    const name = String.fromCharCode(...b.slice(o + 30, o + 30 + nl));
    const daten = b.slice(o + 30 + nl + el, o + 30 + nl + el + groesse);
    if (T.crc32(daten) !== dv.getUint32(o + 14, true)) throw new Error(`CRC falsch: ${name}`);
    aus[name] = daten; o += 30 + nl + el + groesse;
  }
  return aus;
}

async function oeffnen(browser, geraet, schema, url = basis) {
  const handy = geraet !== "laptop";
  const ctx = await browser.newContext({ viewport: GROESSE[geraet], deviceScaleFactor: handy ? 2 : 1, isMobile: handy, hasTouch: handy, colorScheme: schema, acceptDownloads: true });
  await ctx.addInitScript(() => { try { Object.defineProperty(window, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {} }, configurable: true }); } catch { /* egal */ } });
  const page = await ctx.newPage();
  const fehlerSeite = []; const chat = []; const geladen = [];
  page.on("pageerror", (e) => fehlerSeite.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::|Refused to apply a stylesheet/.test(m.text())) fehlerSeite.push(m.text()); });
  page.on("request", (r) => { if (/\/api\/chat\b/.test(r.url())) chat.push(r.postData() || ""); geladen.push(r.url()); });
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.goto(`${url}/?demo=1#/`);
  await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
  return { ctx, page, fehlerSeite, chat, geladen };
}
async function rezeptStarten(page) {
  const vorher = await page.locator(".rezept-start").count();
  const chip = page.locator('#chips-leiste:not([hidden]) [data-schnell="rezept"]');
  if (await chip.count()) await chip.click(); else await page.click('.vorschlag[data-schnell="rezept"]');
  await page.waitForFunction((v) => document.querySelectorAll(".rezept-start").length > v, vorher, { timeout: 10000 });
}
async function beispiel(page, id) {
  await rezeptStarten(page);
  const vorher = await page.locator(".nachricht").count();
  await page.locator(`.rezept-start [data-aktion="rezept-thedex-beispiel"][data-wert="${id}"]`).last().click();
  await page.waitForFunction((v) => document.querySelectorAll(".nachricht").length >= v + 2, vorher, { timeout: 10000 });
  await warte(300);
}
const letzteKarte = (page) => page.locator(".karte-rezept").last();
async function bild(page, sel, name) { await warte(300); const k = page.locator(sel).last(); await k.scrollIntoViewIfNeeded(); await k.screenshot({ path: join(aus, `${name}.png`) }); }
async function akte(page, kuerzel, url = basis) {
  await page.goto(`${url}/?demo=1#/notizen`);
  const zeile = page.locator(`a[href^="#/notizen/p/"]:has-text("${kuerzel}")`).first();
  await zeile.waitFor({ state: "attached", timeout: 15000 });
  await page.goto(`${url}/?demo=1${await zeile.getAttribute("href")}`);
  await page.waitForSelector(".akte .akte-block", { timeout: 10000 });
  await page.waitForFunction(() => !document.querySelector('.akte[aria-busy="true"]'), null, { timeout: 10000 });
}
async function zurueck(page, url = basis) {
  await page.goto(`${url}/?demo=1#/`);
  await page.waitForSelector("#ansicht-chat:not([hidden])", { state: "attached", timeout: 20000 });
  await warte(300);
}

async function schalterAus(motor, browser) {
  if (!basisAus) return pruefe(false, `${motor} 0: PULS_BASIS_AUS fehlt – Schalter-aus nicht geprüft`);
  const { ctx, page, geladen, fehlerSeite } = await oeffnen(browser, "laptop", "light", basisAus);
  try {
    pruefe(await page.evaluate(() => !window.PULS_CONFIG.thedex), `${motor} 0: config.js ohne thedex`);
    await rezeptStarten(page);
    pruefe(await page.locator('[data-aktion="rezept-thedex"], [data-aktion="rezept-thedex-beispiel"]').count() === 0, `${motor} 0: Rezept-Start ohne THEORG-Knopf`);
    await akte(page, "TP-04", basisAus);
    pruefe(await page.locator('[data-ordner="thedex-sitzungen"]').count() === 0 && !/THEORG/.test(await page.locator(".akte").innerText()), `${motor} 0: Akte ohne THEORG-Block`);
    await zurueck(page, basisAus);
    const chip = page.locator('#chips-leiste:not([hidden]) [data-schnell="bericht"]');
    if (await chip.count()) await chip.click(); else await page.click('.vorschlag[data-schnell="bericht"]');
    await page.locator('[data-aktion="waehle"]:has-text("TP-04")').last().click();
    await page.waitForSelector(".karte-bericht", { timeout: 20000 });
    pruefe(await page.locator('[data-aktion="bericht-thedex"]').count() === 0, `${motor} 0: Bericht ohne „Für THEORG“`);
    pruefe(!geladen.some((u) => /thedex\.js/.test(u)), `${motor} 0: thedex.js nie geladen`);
    pruefe(fehlerSeite.length === 0, `${motor} 0: keine Skriptfehler (${fehlerSeite.join(" | ").slice(0, 160)})`);
  } finally { await ctx.close(); }
}

async function lauf(motor, browser, geraet, schema) {
  const tag = `${motor} ${geraet} ${schema}`;
  const zeigen = schema === "light" || geraet === "handy";
  const { ctx, page, fehlerSeite, chat } = await oeffnen(browser, geraet, schema);
  try {
    if (NUR.includes("1")) await sicher(`${tag} 1`, async () => {
      await beispiel(page, "bekannt");
      const k = letzteKarte(page);
      const text = (await k.innerText()).replace(/\s+/g, " ");
      pruefe(/Aus THEORG · Personendaten|Aus THEORG · neue Person/.test(text), `${tag} 1: Karte „Aus THEORG“`);
      pruefe(/THEDEX überträgt keine Rezeptdaten/.test(text), `${tag} 1: Hinweis „keine Rezeptdaten“`);
      const gewaehlt = await k.locator(".kandidat.gewaehlt").innerText().catch(() => "");
      pruefe(/TP-05/.test(gewaehlt), `${tag} 1: TP-05 eindeutig vorgewählt (${gewaehlt.replace(/\s+/g, " ").slice(0, 40)})`);
      pruefe(await k.locator('input[data-rezeptfeld="telefon"]').inputValue() === "0911 000 0105", `${tag} 1: Telefon aus der Datei`);
      pruefe(await k.locator('[data-aktion="rezept-speichern"]').isDisabled(), `${tag} 1: Rezept speichern gesperrt (Diagnose/Rezeptdatum fehlen)`);
      if (zeigen) await bild(page, ".karte-rezept", `${motor}-${geraet}-${schema}-1-bekannt`);
      await k.locator('[data-aktion="rezept-thedex-stamm"]').click();
      await page.waitForSelector('.toast:has-text("Nichts zu übernehmen")', { timeout: 5000 });
      pruefe(true, `${tag} 1: „Nur Stammdaten abgleichen“ → „Nichts zu übernehmen“`);
      pruefe(await page.locator(".karte-rezept.erledigt").count() === 0, `${tag} 1: nichts gespeichert`);
      pruefe(await zuBreit(page) <= 0, `${tag} 1: kein seitliches Scrollen`);
    });

    if (NUR.includes("2")) await sicher(`${tag} 2`, async () => {
      await beispiel(page, "umzug");
      const k = letzteKarte(page);
      const text = (await k.innerText()).replace(/\s+/g, " ");
      pruefe(/THEORG meldet Änderungen/i.test(text) && /Beispielstraße 88 → Marktplatz 17/.test(text) && /90429 → 90403/.test(text), `${tag} 2: Änderungen einzeln gelistet${/THEORG meldet/i.test(text) ? "" : ` (${text.slice(0, 160)})`}`);
      pruefe(/TP-05/.test(await k.locator(".kandidat.gewaehlt").innerText().catch(() => "")), `${tag} 2: über die bisherigen Daten TP-05 zugeordnet`);
      pruefe(await k.locator("input[data-thedexfeld]:checked").count() === 0, `${tag} 2: nichts vorab abgehakt`);
      await k.locator('input[data-thedexfeld="strasse"]').check();
      if (zeigen) await bild(page, ".karte-rezept", `${motor}-${geraet}-${schema}-2-umzug`);
      await k.locator('[data-aktion="rezept-thedex-stamm"]').click();
      await page.waitForSelector(".karte-rezept.erledigt", { timeout: 8000 });
      const fertig = (await page.locator(".karte-rezept.erledigt").last().innerText()).replace(/\s+/g, " ");
      pruefe(/Stammdaten abgeglichen · TP-05/.test(fertig) && /übernommen: Straße/.test(fertig), `${tag} 2: „Stammdaten abgeglichen“ (${fertig.slice(0, 80)})`);
      await akte(page, "TP-05");
      const a = (await page.locator(".akte").innerText()).replace(/\s+/g, " ");
      pruefe(/Marktplatz 17, 90429/.test(a) && /0911 000 0105/.test(a), `${tag} 2: Akte – neue Straße, alte PLZ und altes Telefon (nur Abgehaktes)`);
      await zurueck(page);
    });

    if (NUR.includes("3")) await sicher(`${tag} 3`, async () => {
      await beispiel(page, "doppelt");
      const k = letzteKarte(page);
      const text = (await k.innerText()).replace(/\s+/g, " ");
      pruefe(/2 Patienten haben denselben Namen und dasselbe Geburtsdatum/.test(text), `${tag} 3: mehrdeutig erkannt`);
      pruefe(await k.locator(".kandidat.gewaehlt").count() === 0, `${tag} 3: nichts vorgewählt`);
      pruefe(await k.locator('[data-aktion="rezept-thedex-stamm"]').isDisabled() && await k.locator('[data-aktion="rezept-speichern"]').isDisabled(), `${tag} 3: beide Speichern-Knöpfe gesperrt`);
      if (zeigen) await bild(page, ".karte-rezept", `${motor}-${geraet}-${schema}-3-doppelt`);
    });

    if (NUR.includes("4")) await sicher(`${tag} 4`, async () => {
      await beispiel(page, "neu");
      const k = letzteKarte(page);
      pruefe(/Abschnitt \[PULS\]/.test(await k.innerText()), `${tag} 4: Annahme [PULS] steht dran`);
      pruefe(await k.locator('input[data-rezeptfeld="diagnose"]').inputValue() === "LWS-Syndrom", `${tag} 4: Diagnose aus [PULS]`);
      await k.locator('.kandidat.neu input').check();
      const knopf = k.locator('[data-aktion="rezept-speichern"]');
      pruefe(!(await knopf.isDisabled()) && /Patient anlegen und Rezept speichern/.test(await knopf.innerText()), `${tag} 4: alle Pflichtfelder da`);
      await knopf.click();
      await page.waitForSelector(".karte-rezept.erledigt", { timeout: 8000 });
      pruefe(/Rezept gespeichert · EB-01/.test(await page.locator(".karte-rezept.erledigt").last().innerText()), `${tag} 4: EB-01 mit Rezept angelegt`);
    });

    if (NUR.includes("5")) await sicher(`${tag} 5`, async () => {
      const karten = await page.locator(".karte-rezept").count();
      await beispiel(page, "geloescht");
      const t = (await page.locator(".nachricht").last().innerText()).replace(/\s+/g, " ");
      pruefe(/Puls löscht nie/.test(t) && /TP-05/.test(t), `${tag} 5: „Puls löscht nie“ – TP-05 bleibt`);
      pruefe(await page.locator(".karte-rezept").count() === karten, `${tag} 5: keine Karte`);
    });

    if (NUR.includes("6")) await sicher(`${tag} 6`, async () => {
      const person = { vorname: "Jörg", nachname: "Übermüller", geburtsdatum: "1950-02-28", strasse: "Ölweg 3", plz: "90402", ort: "Nürnberg", telefon: "0911 123456" };
      const oem = T.kodieren(T.dekodieren(T.beispielDatei({ person }), "ANSI").replace("MessageCodePageInformation=ANSI", "MessageCodePageInformation=OEM"), "OEM");
      const utf8 = new TextEncoder().encode(T.dekodieren(T.beispielDatei({ person: { ...person, vorname: "Jürgen" } }), "ANSI"));
      await rezeptStarten(page);
      const [wahl] = await Promise.all([page.waitForEvent("filechooser", { timeout: 5000 }), page.locator('.rezept-start [data-aktion="rezept-thedex"]').last().click()]);
      const vorher = await page.locator(".karte-rezept").count();
      await wahl.setFiles([
        { name: "KAPUTT01.TDX", mimeType: "text/plain", buffer: Buffer.from("das ist kein THEDEX") },
        { name: "OEM00001.TDX", mimeType: "text/plain", buffer: Buffer.from(oem) },
        { name: "UTF80001.tdx", mimeType: "text/plain", buffer: Buffer.from(utf8) },
      ]);
      await page.waitForFunction((v) => document.querySelectorAll(".karte-rezept").length >= v + 2, vorher, { timeout: 10000 });
      const t = (await page.locator(".nachricht").last().innerText()).replace(/\s+/g, " ");
      if (!/KAPUTT01/.test(t)) console.log("   …", t.slice(0, 300));
      pruefe(/KAPUTT01\.TDX: nicht übernommen – Das ist keine THEDEX-Datei/.test(t), `${tag} 6: kaputte Datei → klarer Satz`);
      pruefe(/2 Personen aus THEORG/.test(t), `${tag} 6: zwei Personen gelesen`);
      const namen = await page.locator(".karte-rezept").evaluateAll((l) => l.slice(-2).map((k) => `${k.querySelector('[data-rezeptfeld="vorname"]').value} ${k.querySelector('[data-rezeptfeld="nachname"]').value} ${k.querySelector('[data-rezeptfeld="strasse"]').value}`));
      pruefe(namen[0] === "Jörg Übermüller Ölweg 3" && namen[1] === "Jürgen Übermüller Ölweg 3", `${tag} 6: Umlaute aus OEM und UTF-8 (${namen.join(" / ")})`);
      pruefe(/UTF-8/.test(await page.locator(".karte-rezept").last().innerText()), `${tag} 6: UTF-8-Hinweis`);
    });

    if (NUR.includes("7")) await sicher(`${tag} 7`, async () => {
      await zurueck(page);
      const chip = page.locator('#chips-leiste:not([hidden]) [data-schnell="bericht"]');
      if (await chip.count()) await chip.click(); else await page.click('.vorschlag[data-schnell="bericht"]');
      await page.locator('[data-aktion="waehle"]:has-text("TP-04")').last().click();
      await page.waitForSelector(".karte-bericht", { timeout: 20000 });
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.locator(".karte-bericht").last().locator('[data-aktion="bericht-thedex"]').click()]);
      const z = zipLesen(await readFile(await dl.path()));
      const namen = Object.keys(z);
      const tdx = namen.find((x) => /^P[0-9A-Z]{7}\.TDX$/.test(x));
      const pdf = namen.find((x) => /^P[0-9A-Z]{7}\.PDF$/.test(x));
      pruefe(/^THEORG-TP-04-Bericht-P[0-9A-Z]{7}\.zip$/.test(dl.suggestedFilename()) && tdx && pdf && namen.includes("LIESMICH.TXT"), `${tag} 7: Bericht-ZIP (${namen.join(", ")})`);
      const nachricht = T.nachrichtLesen(z[tdx], { dateiname: tdx });
      pruefe(nachricht.ok && nachricht.typ === "ClientReport" && nachricht.person.nachname === "Mustermann" && nachricht.person.geburtsdatum === "1961-04-03" && nachricht.bericht.datei === pdf && nachricht.bericht.typ === "PDF", `${tag} 7: TDX liest sich (ClientReport, Mustermann 03.04.1961, ReportFile=${pdf})`);
      pruefe(String.fromCharCode(...z[pdf].slice(0, 4)) === "%PDF", `${tag} 7: Anhang ist ein PDF`);
      const roh = T.dekodieren(z[tdx]);
      pruefe(nachricht.sender.id === "PULS" && !roh.includes("?") && T.kodieren(roh).every((x, i) => x === z[tdx][i]), `${tag} 7: Sender PULS, sauber in Windows-1252 (kein Ersatzzeichen)`);
      await akte(page, "TP-04");
      const [dl2] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.locator('[data-ordner="thedex-sitzungen"]').click()]);
      const z2 = zipLesen(await readFile(await dl2.path()));
      const txt = Object.keys(z2).find((x) => /\.TXT$/.test(x) && x !== "LIESMICH.TXT");
      const inhalt = txt ? T.dekodieren(z2[txt]) : "";
      pruefe(/Sitzung 1 · /.test(inhalt) && /Sitzung 24 · /.test(inhalt) && !/Sitzung 25/.test(inhalt), `${tag} 7: Sitzungen 1–24 als Text`);
      pruefe(T.nachrichtLesen(z2[Object.keys(z2).find((x) => /\.TDX$/.test(x))]).bericht.typ === "TXT", `${tag} 7: TDX verweist auf TXT`);
      if (zeigen && geraet !== "laptop") await bild(page, ".akte-block:last-child", `${motor}-${geraet}-${schema}-7-akte`);
      await akte(page, "TP-01");
      await page.locator('[data-ordner="thedex-sitzungen"]').click();
      await page.waitForSelector('.toast:has-text("Für THEORG fehlt")', { timeout: 5000 });
      pruefe(true, `${tag} 7: TP-01 ohne Stammdaten → Hinweis statt Datei`);
      pruefe(await zuBreit(page) <= 0, `${tag} 7: kein seitliches Scrollen`);
    });

    pruefe(chat.length === 0, `${tag}: kein /api/chat (${chat.length})`);
    pruefe(fehlerSeite.length === 0, `${tag}: keine Skriptfehler (${fehlerSeite.join(" | ").slice(0, 200)})`);
  } finally { await ctx.close(); }
}

for (const motor of MOTOREN) {
  const browser = schonGesehen(await pw[motor].launch(), { tempo: true });
  try {
    if (NUR.includes("0")) await sicher(`${motor} 0`, () => schalterAus(motor, browser));
    for (const g of GERAETE) for (const s of SCHEMAS) await lauf(motor, browser, g, s);
  } finally { await browser.close(); }
}
console.log(`\n${n - fehler.length}/${n} grün${fehler.length ? `, ${fehler.length} rot:\n  ${fehler.join("\n  ")}` : ""}`);
process.exit(fehler.length ? 1 : 0);
