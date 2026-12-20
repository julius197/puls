// v2.10 Klassik-Test, Teil 2: viele Verzweigungen per Zufall (reproduzierbar über PULS_SAAT). Ein „Mensch ohne Plan“
// tippt im Demo-Modus auf irgendeinen sichtbaren Knopf (Schnellaktionen, Chips, Karten-Knöpfe, Auswahl, Rückfragen),
// mal einfach, mal doppelt, tippt ab und zu Text, lädt neu oder geht zurück – je Motor × Breite (320/360/390/768/1024/1440)
// × Hell/Dunkel. Nach JEDEM Schritt gilt:
//   – kein Skriptfehler, kein Browser-Dialog (alert/confirm; „Seite verlassen?“ bei offenem Entwurf ist gewollt)
//   – kein seitliches Scrollen (gegen clientWidth)
//   – kein Knopf landet als Text im Gespräch: keine Nutzerblase und keine /api/chat-Frage, deren Text eine Knopf-
//     beschriftung ist (das war Julius' Fund „Von Hand eintragen“ → „Rezept von Hand eintragen“)
//   – keine Karte bleibt ewig „lädt“
// Aufruf: PLAYWRIGHT_MODUL=… node tests/klassik-zweige.mjs [basis-url] [ordner]
//   PULS_MOTOREN=chromium,webkit  PULS_BREITEN=320,360,390,768,1024,1440  PULS_SCHEMAS=light,dark  PULS_SCHRITTE=40  PULS_SAAT=210
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { zielPruefen } from "./ziel.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = resolve(fileURLToPath(new URL("..", import.meta.url)));
const [, , basis = "http://localhost:8788", aus = join(WURZEL, "screenshots", "v210")] = process.argv;
if (/puls\.automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
await mkdir(aus, { recursive: true });
const liste = (name, standard) => (process.env[name] || standard).split(",").map((s) => s.trim()).filter(Boolean);
const MOTOREN = liste("PULS_MOTOREN", "chromium,webkit");
const BREITEN = liste("PULS_BREITEN", "320,360,390,768,1024,1440").map(Number);
const SCHEMAS = liste("PULS_SCHEMAS", "light,dark");
const SCHRITTE = Number(process.env.PULS_SCHRITTE || 40);
let saat = Number(process.env.PULS_SAAT || 210);
const zufall = () => { saat = (saat * 1103515245 + 12345) % 2147483648; return saat / 2147483648; };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const fehler = []; let schritteGesamt = 0; let laeufe = 0;
const wege = new Map(); // Knopf-Art → Anzahl (für die Übersicht)

// Texte, die ein Mensch so tippt (auch Tippfehler, Slang, Sonderzeichen, leer)
// gewollte Echo-Blasen: Beispiel/Foto (nur Anzeige), Schnellaktion „Was steht heute an?“, Bericht als Aktion, Diktat
const GEWOLLT = /^(Beispiel-Rezept|Rezept-Foto|Was steht heute an\?|Therapiebericht für TP-\d+|Diktat · )/;
const TEXTE = ["", "  ", "Was steht heute an?", "wie trag ich n rezept von hand ein", "TP-04 bericht", "danke!!", "<b>fett</b> & „Anführung“ 😀", "Wie geht es TP-01?", "x".repeat(800), "merke dir: Test-Notiz (Klassik)", "hallo", "Bericht für TP-04 bitte"];

async function lauf(browser, motor, breite, schema) {
  laeufe++;
  const tag = `${motor}/${breite}/${schema}`;
  const touch = breite < 1024;
  const ctx = await browser.newContext({ viewport: { width: breite, height: breite < 500 ? 760 : 900 }, deviceScaleFactor: 1, isMobile: touch && motor === "chromium", hasTouch: touch, colorScheme: schema, acceptDownloads: true });
  await ctx.addInitScript(() => {
    try { Object.defineProperty(window, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {} }, configurable: true }); } catch { /* egal */ }
    // Mikrofon verweigert: Zufalls-Tipper sollen keine Aufnahme starten, aber den Hinweis sehen dürfen
    const nein = () => Promise.reject(Object.assign(new Error("verweigert"), { name: "NotAllowedError" }));
    if (typeof MediaDevices !== "undefined") Object.defineProperty(MediaDevices.prototype, "getUserMedia", { value: nein, configurable: true, writable: true });
  });
  const page = await ctx.newPage();
  const seite = [];
  const fragen = [];
  page.on("pageerror", (e) => seite.push(`Skriptfehler: ${e.message}`));
  // „Seite verlassen?“ (beforeunload) ist gewollt, solange ein Entwurf offen ist – der Mensch bestätigt „Neu laden“.
  // Jeder andere Browser-Dialog (alert/confirm) ist ein Befund.
  page.on("dialog", (d) => { if (d.type() === "beforeunload") { d.accept().catch(() => {}); return; } seite.push(`Browser-Dialog: ${d.message()}`); d.dismiss().catch(() => {}); });
  page.on("request", (r) => { if (/\/api\/chat\b/.test(r.url())) fragen.push(r.postData() || ""); });
  page.on("filechooser", (f) => f.setFiles([]).catch(() => {}));
  await page.goto(`${basis}/?demo=1#/`);
  await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
  const protokoll = [];
  const melde = (t) => { const z = `${tag} Schritt ${protokoll.length}: ${t} – Weg: ${protokoll.slice(-6).join(" → ")}`; fehler.push(z); console.log(`✗ ${z}`); };
  try {
    for (let i = 0; i < SCHRITTE; i++) {
      schritteGesamt++;
      const r = zufall();
      let was;
      if (r < 0.08) {
        const t = TEXTE[Math.floor(zufall() * TEXTE.length)];
        was = `tippt „${t.slice(0, 24)}${t.length > 24 ? "…" : ""}“`;
        if (await page.locator("#eingabe-text:visible").count()) {
          await page.fill("#eingabe-text", t);
          if (breite >= 1024) await page.keyboard.press("Enter"); else await page.locator("#senden").click({ timeout: 2000 }).catch(() => {});
        }
      } else if (r < 0.11) {
        was = "lädt neu"; await page.reload({ waitUntil: "domcontentloaded", timeout: 20000 }); await page.waitForSelector("#app", { timeout: 20000 });
      } else if (r < 0.14) {
        was = "Zurück"; await page.goBack().catch(() => {}); await warte(300);
        // Zurück über den Anfang hinaus verlässt die Seite (wie im echten Browser) – der Mensch öffnet Puls dann wieder
        if (!page.url().startsWith(basis)) { was += " (Seite verlassen, wieder geöffnet)"; await page.goto(`${basis}/?demo=1#/`); await page.waitForSelector("#app", { timeout: 20000 }); }
      } else if (r < 0.16) {
        was = "Escape"; await page.keyboard.press("Escape");
      } else {
        // sichtbare, freie Knöpfe – nichts, was echte Daten löscht oder abmeldet
        const knoepfe = await page.$$eval("button, a[href^='#/'], [role=button], label.kandidat", (l) => l.map((b, idx) => {
          const r = b.getBoundingClientRect();
          const sichtbar = r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(b).visibility !== "hidden" && !b.closest("[hidden]") && !b.closest("dialog:not([open])");
          const text = (b.getAttribute("aria-label") || b.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40);
          const art = b.dataset.aktion || b.dataset.schnell || b.dataset.ordner || b.id || (b.matches("label.kandidat") ? "kandidat" : b.getAttribute("href") ? "link" : "knopf");
          return { idx, sichtbar, frei: !b.disabled, text, art };
        }).filter((k) => k.sichtbar && k.frei && !/abmelden|alle-loeschen|einstellungen-abmelden|info-abmelden|info-zuruecksetzen|notaus|zugang|loeschen|muell/i.test(k.art + " " + k.text)));
        if (!knoepfe.length) { was = "kein Knopf"; await page.goto(`${basis}/?demo=1#/`); }
        else {
          // Karten-Knöpfe und Schnellaktionen sind die Abläufe – sie zählen mehr als Links und Kopfzeile
          const gewicht = (k) => (/^(rezept-|bericht-|entwurf-|aufnahme-|aenderung-|waehle|beispiel|kopieren|wiederholen|neuer-patient|kandidat)/.test(k.art) ? 6 : /^(diktat|rezept|suche|bericht|heute)$/.test(k.art) ? 4 : 1);
          const summe = knoepfe.reduce((a, k) => a + gewicht(k), 0);
          let wurf = zufall() * summe;
          const k = knoepfe.find((x) => (wurf -= gewicht(x)) < 0) || knoepfe[0];
          const doppelt = zufall() < 0.3;
          was = `${doppelt ? "doppelt " : ""}${k.art} „${k.text}“`;
          wege.set(k.art, (wege.get(k.art) || 0) + 1);
          const ziel = page.locator("button, a[href^='#/'], [role=button], label.kandidat").nth(k.idx);
          if (doppelt) await ziel.dblclick({ timeout: 3000 }).catch(() => {}); else await ziel.click({ timeout: 3000 }).catch(() => {});
          // Knopf-Beschriftung darf nie als Frage an Puls gehen
          k.text && (protokoll.knopfTexte = [...(protokoll.knopfTexte || []), k.text]);
        }
      }
      protokoll.push(was);
      await warte(450);
      // Prüfungen nach jedem Schritt
      if (seite.length) { melde(seite.splice(0).join(" | ")); }
      const breit = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth).catch(() => 0);
      if (breit > 0) melde(`seitliches Scrollen ${breit} px`);
      const texte = protokoll.knopfTexte || [];
      const blasen = await page.$$eval(".nachricht.von-nutzer .nachricht-text, .nachricht.von-nutzer", (l) => l.map((x) => x.textContent.replace(/\s+/g, " ").trim())).catch(() => []);
      // Blase enthält eine Knopf-Beschriftung, die niemand getippt hat (alt: „Von Hand eintragen“ → „Rezept von Hand eintragen“)
      const getippt = (b) => TEXTE.some((t) => t.trim() && b.includes(t.trim().slice(0, 40)));
      const falsch = blasen.find((b) => !getippt(b) && !GEWOLLT.test(b) && texte.some((t) => t.length >= 6 && b.toLowerCase().includes(t.toLowerCase())));
      if (falsch) { melde(`Knopf landete als Nachricht: „${falsch}“`); protokoll.knopfTexte = []; }
      const frage = fragen.splice(0).map((f) => { try { const j = JSON.parse(f); const m = (j.nachrichten || j.messages || []).filter((x) => x.rolle === "nutzer" || x.role === "user").pop(); return typeof (m && (m.text ?? m.content)) === "string" ? (m.text ?? m.content) : ""; } catch { return ""; } }).find((t) => t && texte.includes(t) && !TEXTE.includes(t) && t !== "Was steht heute an?");
      if (frage) melde(`Knopf ging als Frage an Puls: „${frage}“`);
    }
    // Ende: nichts lädt ewig
    await warte(4000);
    const haengt = await page.locator(".rezept-laedt, .von-puls .tippen").count();
    if (haengt) melde(`${haengt} Element(e) laden nach 4 s noch`);
  } catch (e) { melde(`abgebrochen – ${String(e.message || e).split("\n")[0]}`); } finally { await ctx.close(); }
}

for (const motor of MOTOREN) {
  const browser = await pw[motor].launch();
  try { for (const b of BREITEN) for (const s of SCHEMAS) await lauf(browser, motor, b, s); } finally { await browser.close(); }
}
const uebersicht = [...wege.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}×`).join(", ");
const text = `# Klassik-Test v2.10 – Zufalls-Zweige\n\n${laeufe} Läufe (Motoren ${MOTOREN.join(", ")} × Breiten ${BREITEN.join("/")} × ${SCHEMAS.join("/")}), ${schritteGesamt} Schritte, Saat ${process.env.PULS_SAAT || 210}.\n\nGetippte Knöpfe: ${uebersicht}\n\n${fehler.length ? `## Befunde\n\n${fehler.map((f) => `- ${f}`).join("\n")}` : "Keine Befunde: kein Skriptfehler, kein seitliches Scrollen, kein Knopf als Nachricht, nichts hängt."}\n`;
await writeFile(join(aus, "KLASSIK-ZWEIGE.md"), text);
console.log(`\n${schritteGesamt} Schritte in ${laeufe} Läufen, ${fehler.length} Befunde`);
process.exit(fehler.length ? 1 : 0);
