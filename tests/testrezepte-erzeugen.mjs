// Erfundene Test-Rezepte (Heilmittelverordnung, an Muster 13 angelehnt) als Bild und Druck-PDF – NUR TESTDATEN.
// Für den Foto-Ablauf v2.6: ausdrucken oder am zweiten Bildschirm zeigen und mit „Rezept fotografieren“ aufnehmen.
// Die vier Rezepte passen zu den Beispielen der Demo (demo.js REZEPT_BEISPIELE) und zu den erfundenen Patienten
// TP-04 … TP-06 (supabase/seed_v26_test.sql): eindeutig, mehrdeutig (Adresse verwischt), neu (Datum verwischt),
// ohne Geburtsdatum. Alle Namen, Adressen, Kassen und Ärzte sind erfunden; Kassen- und Arztnummern bleiben leer.
// Aufruf: PLAYWRIGHT_MODUL=… node tests/testrezepte-erzeugen.mjs [ziel-ordner]   (Standard: testrezepte/)
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = resolve(fileURLToPath(new URL("..", import.meta.url)));
const [, , aus = join(WURZEL, "testrezepte")] = process.argv;
await mkdir(aus, { recursive: true });

const ARZT = "Dr. med. Erika Beispiel (erfunden)<br>Testpraxis · Musterallee 1<br>90000 Musterstadt";
const REZEPTE = [
  { datei: "testrezept-1-eindeutig", name: "Mustermann, Michael", geb: "17.09.85", strasse: "Beispielstraße 88", ort: "90429 Nürnberg", datum: "07.12.26", icd: "M17.1", diagnose: "Gonarthrose rechts", gruppe: "EX", leit: "a", heilmittel: "KG", einheiten: "6", frequenz: "1-2x wöchentlich", bericht: true },
  { datei: "testrezept-2-mehrdeutig", name: "Mustermann, Michael", geb: "03.04.61", strasse: "Musterweg 12", ort: "90402 Nürnberg", datum: "05.12.26", icd: "M51.2", diagnose: "Bandscheibenvorfall L4/L5", gruppe: "WS", leit: "b", heilmittel: "KG", einheiten: "6", frequenz: "2x wöchentlich", verwischt: ["adresse"] },
  { datei: "testrezept-3-neu", name: "Musterfrau, Erika", geb: "12.06.78", strasse: "Lindenweg 3", ort: "90491 Nürnberg", datum: "08.12.26", icd: "M54.5", diagnose: "LWS-Syndrom", gruppe: "WS", leit: "a", heilmittel: "KG", einheiten: "6", frequenz: "2x wöchentlich", verwischt: ["datum"] },
  { datei: "testrezept-4-ohne-geburtsdatum", name: "Mustermann, Michael", geb: "03.04.61", strasse: "Testgasse 5", ort: "90461 Nürnberg", datum: "08.12.26", icd: "M75.4", diagnose: "Impingement-Syndrom Schulter rechts", gruppe: "EX", leit: "a", heilmittel: "MT", einheiten: "6", frequenz: "2x wöchentlich", verwischt: ["geb", "adresse"] },
];

const kasten = (an) => `<span class="kasten">${an ? "✕" : ""}</span>`;
function html(r) {
  const v = (f) => ((r.verwischt || []).includes(f) ? " verwischt" : "");
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; } body { margin: 0; background: #e9e6df; font-family: "Courier New", monospace; }
  .blatt { position: relative; width: 1480px; height: 1050px; margin: 0; padding: 34px 40px; background: #fdf3f3; color: #2a2a2a; overflow: hidden; }
  .blatt::before { content: "TESTREZEPT · ERFUNDEN · NUR FÜR TESTS"; position: absolute; left: 120px; top: 470px; transform: rotate(-17deg); font: 700 64px Arial, sans-serif; color: rgba(200, 30, 30, 0.13); letter-spacing: 4px; white-space: nowrap; }
  .kopf { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #c43c3c; padding-bottom: 10px; font-family: Arial, sans-serif; }
  .titel { font-size: 30px; font-weight: 700; color: #b22c2c; } .klein { font-size: 15px; color: #6b4b4b; font-family: Arial, sans-serif; }
  .raster { display: grid; grid-template-columns: 640px 1fr; gap: 26px; margin-top: 18px; }
  .feld { border: 2px solid #d38e8e; border-radius: 6px; padding: 8px 12px; margin-bottom: 12px; background: rgba(255,255,255,.55); }
  .feld b { display: block; font: 600 13px Arial, sans-serif; color: #a14b4b; margin-bottom: 4px; text-transform: uppercase; letter-spacing: .04em; }
  .wert { font-size: 27px; line-height: 1.3; font-weight: 600; } .leer { color: #b9a3a3; font-size: 20px; }
  .zeile { display: flex; gap: 12px; } .zeile .feld { flex: 1; }
  .kasten { display: inline-grid; place-items: center; width: 26px; height: 26px; border: 2px solid #a14b4b; margin-right: 8px; font: 700 22px Arial; color: #1f3c8f; vertical-align: -5px; }
  .haken { font: 18px Arial, sans-serif; margin: 6px 0; }
  .stempel { margin-top: 18px; padding: 14px 18px; border: 3px solid #3a5bb0; color: #3a5bb0; border-radius: 8px; transform: rotate(-2deg); font: 700 20px Arial, sans-serif; width: 470px; }
  .unterschrift { margin-top: 10px; font: italic 34px "Brush Script MT", cursive; color: #1f3c8f; }
  .verwischt { position: relative; } .verwischt .wert { filter: blur(7px); opacity: .55; }
  .verwischt::after { content: ""; position: absolute; inset: 22% 4% 8% 6%; background: radial-gradient(ellipse at 40% 50%, rgba(120,90,60,.55), rgba(120,90,60,.12) 60%, transparent 72%); border-radius: 40%; }
  .hand { color: #1f3c8f; font-family: "Bradley Hand", "Segoe Script", cursive; font-size: 30px; }
  .fuss { position: absolute; left: 40px; right: 40px; bottom: 18px; font: 14px Arial, sans-serif; color: #8a6a6a; display: flex; justify-content: space-between; }
</style></head><body><div class="blatt">
  <div class="kopf"><div><div class="titel">Heilmittelverordnung · Physiotherapie</div><div class="klein">an Muster 13 angelehnt – ERFUNDENES TESTREZEPT ohne Kassen- und Arztnummern</div></div>
    <div class="klein" style="text-align:right">Gültig nur für Tests der App<br>Keine echte Verordnung</div></div>
  <div class="raster"><div>
    <div class="feld"><b>Krankenkasse bzw. Kostenträger</b><div class="wert">Test-Krankenkasse (erfunden)</div></div>
    <div class="feld"><b>Name, Vorname des Versicherten</b><div class="wert">${r.name}</div></div>
    <div class="zeile"><div class="feld${v("geb")}"><b>geb. am</b><div class="wert">${r.geb}</div></div><div class="feld${v("datum")}"><b>Datum</b><div class="wert hand">${r.datum}</div></div></div>
    <div class="feld${v("adresse")}"><b>Anschrift</b><div class="wert">${r.strasse}<br>${r.ort}</div></div>
    <div class="zeile"><div class="feld"><b>Kostenträgerkennung</b><div class="leer">—</div></div><div class="feld"><b>Versicherten-Nr.</b><div class="leer">—</div></div><div class="feld"><b>Status</b><div class="leer">—</div></div></div>
    <div class="zeile"><div class="feld"><b>Betriebsstätten-Nr.</b><div class="leer">—</div></div><div class="feld"><b>Arzt-Nr.</b><div class="leer">—</div></div></div>
  </div><div>
    <div class="haken">${kasten(true)}Physiotherapie ${kasten(false)}Podologie ${kasten(false)}Ergotherapie ${kasten(false)}Stimm-, Sprech-, Sprach-, Schlucktherapie</div>
    <div class="zeile"><div class="feld"><b>ICD-10-Code</b><div class="wert">${r.icd}</div></div><div class="feld"><b>Diagnosegruppe</b><div class="wert">${r.gruppe}</div></div><div class="feld"><b>Leitsymptomatik</b><div class="wert">${r.leit}</div></div></div>
    <div class="feld"><b>Behandlungsrelevante Diagnose</b><div class="wert hand">${r.diagnose}</div></div>
    <div class="zeile"><div class="feld"><b>Heilmittel</b><div class="wert">${r.heilmittel}</div></div><div class="feld"><b>Behandlungseinheiten</b><div class="wert">${r.einheiten}</div></div><div class="feld"><b>Therapiefrequenz</b><div class="wert">${r.frequenz}</div></div></div>
    <div class="haken">${kasten(false)}Dringlicher Behandlungsbedarf innerhalb von 14 Tagen</div>
    <div class="haken">Hausbesuch: ${kasten(false)}ja ${kasten(true)}nein &nbsp;&nbsp; Therapiebericht: ${kasten(Boolean(r.bericht))}ja ${kasten(!r.bericht)}nein</div>
    <div class="stempel">${ARZT}</div><div class="unterschrift">E. Beispiel</div>
  </div></div>
  <div class="fuss"><span>Puls v2.6 · Testdaten · ${r.datei}</span><span>Alle Angaben erfunden – keine echte Person, Praxis oder Krankenkasse</span></div>
</div></body></html>`;
}

const browser = await pw.chromium.launch({ channel: process.env.PULS_CHROMIUM_KANAL || "chrome" });
const page = await browser.newPage({ viewport: { width: 1480, height: 1050 }, deviceScaleFactor: 1.5 });
for (const r of REZEPTE) {
  await page.setContent(html(r), { waitUntil: "load" });
  await page.locator(".blatt").screenshot({ path: join(aus, `${r.datei}.png`) });
  // „Foto“: leicht gedreht, mit Schatten und Tischkante – näher an einer echten Handyaufnahme
  await page.setContent(`<!doctype html><html><body style="margin:0;background:linear-gradient(160deg,#7b6a58,#4d4136);display:grid;place-items:center;width:1700px;height:1300px">
    <img src="data:image/png;base64,${(await page.screenshot({ type: "png", fullPage: false })).toString("base64")}" style="width:1480px;transform:rotate(-3deg) perspective(1600px) rotateX(4deg);box-shadow:0 30px 60px rgba(0,0,0,.45);filter:brightness(.96) contrast(.97)"></body></html>`);
  await page.setViewportSize({ width: 1700, height: 1300 });
  await page.screenshot({ path: join(aus, `${r.datei}-foto.jpg`), type: "jpeg", quality: 82 });
  await page.setViewportSize({ width: 1480, height: 1050 });
  console.log(`✓ ${r.datei}`);
}
// Druckfassung: alle vier auf A4 quer
await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>@page { size: A4 landscape; margin: 8mm; } body { margin: 0; } .seite { page-break-after: always; display: grid; place-items: center; height: 190mm; } .seite:last-child { page-break-after: auto; } iframe { border: 0; width: 1480px; height: 1050px; transform: scale(0.72); transform-origin: center; }</style></head><body>
  ${REZEPTE.map((r) => `<div class="seite"><iframe srcdoc="${html(r).replace(/"/g, "&quot;")}"></iframe></div>`).join("")}</body></html>`, { waitUntil: "load" });
await new Promise((ok) => setTimeout(ok, 500));
await page.pdf({ path: join(aus, "Testrezepte-zum-Ausdrucken.pdf"), format: "A4", landscape: true, printBackground: true });
await browser.close();
await writeFile(join(aus, "LIESMICH.md"), `# Erfundene Test-Rezepte (Puls v2.6) – NUR TESTDATEN

Alle Personen, Adressen, Krankenkassen und Ärzte sind erfunden; Kassen-, Versicherten-, Betriebsstätten- und Arztnummern
bleiben leer. Zum Testen von „Rezept fotografieren“: ausdrucken (\`Testrezepte-zum-Ausdrucken.pdf\`) oder am zweiten
Bildschirm zeigen und abfotografieren – oder die \`-foto.jpg\` direkt hochladen.

| Datei | Erwartung in der App (mit den erfundenen Patienten TP-04 … TP-06) |
|---|---|
| testrezept-1-eindeutig | Michael Mustermann, geb. 17.09.1985 → genau ein Treffer (TP-05), Vorschlag, Mensch bestätigt |
| testrezept-2-mehrdeutig | Michael Mustermann, geb. 03.04.1961, Adresse verwischt → zwei Treffer (TP-04, TP-06), Auswahl nötig |
| testrezept-3-neu | Erika Musterfrau → neuer Patient; Datum verwischt → „Rezeptdatum fehlt“, Telefon fehlt immer |
| testrezept-4-ohne-geburtsdatum | Geburtsdatum verwischt → keine Zuordnung, alle „Michael Mustermann“ zur Auswahl |

Erzeugt mit: \`node tests/testrezepte-erzeugen.mjs\` (Playwright).
`);
console.log(`fertig: ${aus}`);
