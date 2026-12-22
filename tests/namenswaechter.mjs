// v2.7 – Namens-Wächter: Der alte Platzhalter-Name darf nirgends mehr auftauchen, wo Menschen oder Claude ihn sehen.
// Rot, sobald er irgendwo steht – Ausnahme nur „Gabi Diem“ (echte Praxismanagerin im Praxiswissen).
//   A  Worker-Bundle (wrangler deploy --dry-run, nichts wird hochgeladen): kein alter Name, „Du bist Puls“ ist drin
//   B  Browser (Chromium + WebKit, Handy 390 px / Laptop 1440 px, Hell/Dunkel): das GANZE DOM (Text, versteckte Teile,
//      Attribute, Titel) in diesen Zuständen – Anmeldung, Start, Antwort „Wer bist du?“ und Hilfe, Rezept-Karte,
//      Therapiebericht + PDF (entpackt), Akte, Notizen, Einstellungen, Info, Brain (Übersicht, Graph, Liste, Fähigkeiten, offene Fragen),
//      Offline-Seite, umzug.html direkt geöffnet. Dazu: „Puls“ steht sichtbar da, das runde Zeichen ist „P“, alle
//      Speicher-Schlüssel und Datenbanken heißen „puls…“.
// Aufruf: PLAYWRIGHT_MODUL=… node tests/namenswaechter.mjs [basis-url] [screenshot-ordner]
//   Server: `cd worker && npm run lokal` (Port 8788, Code „test“). Eingrenzen: PULS_MOTOREN, PULS_GERAETE, PULS_SCHEMAS
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { zielPruefen } from "./ziel.mjs";
import { schonGesehen } from "./hilfen.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = resolve(fileURLToPath(new URL("..", import.meta.url)));
const [, , basis = "http://localhost:8788", aus = join(WURZEL, "screenshots", "v27")] = process.argv;
if (/automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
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

/** Stellen mit dem alten Namen (± 30 Zeichen), „Gabi Diem“ ausgenommen – und die Adresse des bestehenden Workers
 *  (Livegang 14.12.2026: Puls läuft auf ihm weiter; steht nur technisch in der CSP, nie sichtbar). */
const ALT = /gabi/gi;
const WORKER_ADRESSE = /https:\/\/gabi-api\.julius-422\.workers\.dev/g;
function alteStellen(text) {
  const t = String(text).replace(/Gabi Diem/g, "").replace(WORKER_ADRESSE, "");
  return [...t.matchAll(ALT)].map((m) => t.slice(Math.max(0, m.index - 30), m.index + 34).replace(/\s+/g, " "));
}
const zeige = (l) => (l.length ? ` – ${l.slice(0, 3).map((s) => `„${s}“`).join(" · ")}` : "");

// ── A Worker-Bundle ─────────────────────────────────────────────────────────────────────────────────────────────
await sicher("A Worker-Bundle", async () => {
  const ordner = await mkdtemp(join(tmpdir(), "puls-bundle-"));
  try {
    execFileSync("npx", ["wrangler", "deploy", "--dry-run", "--outdir", ordner], { cwd: join(WURZEL, "worker"), stdio: "pipe", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
    const dateien = (await readdir(ordner)).filter((d) => /\.(m?js|map)$/.test(d) && !d.endsWith(".map"));
    let gesamt = "";
    for (const d of dateien) gesamt += await readFile(join(ordner, d), "utf8");
    pruefe(gesamt.length > 500000, `A: Worker-Bundle gebaut (${dateien.join(", ")}, ${Math.round(gesamt.length / 1024)} KiB)`);
    // Läuft der Test in einer Momentaufnahme mit VERLINKTEM node_modules, schreibt esbuild die Modul-Herkunft als Pfad
    // aus dem Ordner hinaus („../../…/<echter Projektordner>/worker/node_modules/…“). Das ist der Ordnername auf diesem
    // Mac, kein Text von Puls; im Repo selbst gebaut steht dort nur „node_modules/…“ (geprüft 10.12.: nur „Gabi Diem“).
    const PFAD = /(?:\.\.\/){2,}[^\s"]*/g;
    const pfade = (gesamt.match(PFAD) || []).filter((z) => /gabi/i.test(z)).length;
    // Rückfall auf den bisherigen Secret-Namen und die bisherige Kopfzeile (Livegang 14.12.): je genau einmal, nie sichtbar
    const RUECKFALL = ['"GABI_ZUGANGSCODE"', '"X-Gabi-Zugang"'];
    pruefe(RUECKFALL.every((r) => gesamt.split(r).length === 2), "A: Rückfall-Namen (Secret, Kopfzeile) je genau einmal im Bundle");
    const st = alteStellen(RUECKFALL.reduce((t, r) => t.split(r).join('""'), gesamt.replace(PFAD, "")));
    pruefe(st.length === 0, `A: Worker-Bundle ohne alten Namen (${st.length})${zeige(st)}`);
    if (pfade) console.log(`  Hinweis: ${pfade} Modul-Pfade aus dem Ordner hinaus (verlinktes node_modules dieser Momentaufnahme) – im Repo gebaut gibt es sie nicht`);
    pruefe(gesamt.includes("Du bist ${MARKE.NAME}") || gesamt.includes('NAME = "Puls"'), "A: Bundle nimmt den Namen aus marke.js (NAME = „Puls“)");
    // v2.10: die Version aus dem Worker-Code lesen statt fest einzutragen (stand hier seit v2.8 als 2.8.0)
    const version = ((await readFile(join(WURZEL, "worker", "src", "app.js"), "utf8")).match(/VERSION = "([\d.]+)"/) || [])[1];
    pruefe(version && gesamt.includes(`"${version}"`), `A: Bundle meldet Version ${version}`);
    pruefe(gesamt.includes("Gabi Diem"), "A: die echte Praxismanagerin steht weiter im Praxiswissen");
  } finally { await rm(ordner, { recursive: true, force: true }); }
});

// ── B Browser ───────────────────────────────────────────────────────────────────────────────────────────────────
const KEIN_VORLESEN = () => { try { Object.defineProperty(window, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {} }, configurable: true }); } catch { /* egal */ } };
async function kontext(browser, geraet, schema) {
  const handy = geraet === "handy";
  const ctx = await browser.newContext({ viewport: handy ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: handy ? 2 : 1, isMobile: handy && browser.browserType().name() === "chromium", hasTouch: handy, colorScheme: schema, acceptDownloads: true });
  await ctx.addInitScript(KEIN_VORLESEN);
  return ctx;
}
/** Das ganze DOM: sichtbarer und versteckter Text, alle Attribute, Titel. */
const domText = (page) => page.evaluate(() => `${document.title}\n${document.documentElement.outerHTML}`);
async function sauber(page, tag, was) {
  const st = alteStellen(await domText(page));
  pruefe(st.length === 0, `${tag}: ${was} – kein alter Name im DOM${zeige(st)}`);
}
async function antwortAbwarten(page, muster, timeout = 25000) {
  await page.waitForFunction((m) => {
    const t = [...document.querySelectorAll(".von-puls .nachricht-text")].pop();
    return !document.querySelector("#senden.stoppt") && !document.querySelector(".von-puls .tippen") && t && new RegExp(m).test(t.textContent);
  }, muster, { timeout });
}
async function fragen(page, text, muster) {
  await page.fill("#eingabe-text", text);
  await page.click("#senden");
  await antwortAbwarten(page, muster);
}
async function bild(page, name) { await warte(300); await page.screenshot({ path: join(aus, `${name}.png`) }); }
/** Text eines jsPDF-Dokuments: FlateDecode-Ströme entpacken, sonst roh. */
function pdfText(buf) {
  const roh = buf.toString("latin1");
  let text = roh;
  for (const m of roh.matchAll(/stream\r?\n/g)) {
    const start = m.index + m[0].length;
    const ende = roh.indexOf("endstream", start);
    if (ende < 0) continue;
    try { text += `\n${inflateSync(buf.subarray(start, ende)).toString("latin1")}`; } catch { /* nicht gepackt */ }
  }
  return text;
}

async function lauf(motor, browser, geraet, schema) {
  const tag = `${motor}/${geraet}/${schema}`;
  const name = (s) => `${motor}-${geraet}-${schema}-${s}`;
  const bilder = schema === "light" || geraet === "handy";
  const fehlerSeite = [];

  // 1 Anmeldung (ohne Demo, ohne Code)
  await sicher(`${tag} 1 Anmeldung`, async () => {
    const ctx = await kontext(browser, geraet, schema);
    try {
      const page = await ctx.newPage();
      page.on("pageerror", (e) => fehlerSeite.push(e.message));
      await page.goto(`${basis}/#/`);
      await page.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 20000 });
      pruefe(/Willkommen bei Puls/.test(await page.textContent("#ansicht-zugang h1")) && (await page.textContent(".zugang-zeichen")).trim() === "P", `${tag} 1: „Willkommen bei Puls“, Zeichen „P“`);
      pruefe(await page.title() === "Puls – PhysioWorks (Testversion)", `${tag} 1: Seitentitel „${await page.title()}“`);
      await sauber(page, tag, "Anmeldung");
      if (bilder) await bild(page, name("anmeldung"));
    } finally { await ctx.close(); }
  });

  // 2 … 9 Demo
  const ctx = await kontext(browser, geraet, schema);
  try {
    const page = await ctx.newPage();
    page.on("pageerror", (e) => fehlerSeite.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::|Refused to apply a stylesheet/.test(m.text())) fehlerSeite.push(m.text()); });
    await page.goto(`${basis}/?demo=1#/`);
    await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });

    await sicher(`${tag} 2 Start`, async () => {
      pruefe(/Hallo|Guten|ich bin Puls/.test(await page.textContent("#gruss")) && /ich bin Puls/.test(await page.textContent("#gruss")), `${tag} 2: Gruß „… ich bin Puls.“`);
      pruefe((await page.textContent(".marke-wort")).trim() === "Puls.", `${tag} 2: Wortmarke „Puls.“`);
      pruefe(await page.getAttribute("#eingabe-text", "placeholder") === "Frag Puls oder diktiere …", `${tag} 2: Eingabe „Frag Puls oder diktiere …“`);
      pruefe(/^Puls kann sich irren/.test((await page.textContent(".eingabe-fuss")).trim()), `${tag} 2: Fußzeile „Puls kann sich irren …“`);
      await sauber(page, tag, "Start");
      if (bilder) await bild(page, name("start"));
    });

    await sicher(`${tag} 3 Antworten`, async () => {
      await fragen(page, "Wer bist du?", "Ich bin Puls");
      await fragen(page, "Was kannst du?", "Ich bin Puls, die Assistenz");
      const zeichen = await page.$$eval(".nachricht .avatar", (l) => [...new Set(l.map((a) => a.textContent.trim()))]);
      pruefe(zeichen.join() === "P", `${tag} 3: rundes Zeichen „P“ (${zeichen.join(",")})`);
      await sauber(page, tag, "Antwort und Hilfe");
      if (bilder) await bild(page, name("antwort"));
    });

    await sicher(`${tag} 4 Rezept`, async () => {
      const chip = page.locator('#chips-leiste:not([hidden]) [data-schnell="rezept"]');
      if (await chip.count()) await chip.click(); else await page.click('.vorschlag[data-schnell="rezept"]');
      await page.waitForSelector(".rezept-start");
      await page.locator('[data-aktion="rezept-beispiel"][data-wert="mehrdeutig"]').last().click();
      await page.waitForFunction(() => { const k = [...document.querySelectorAll(".karte-rezept")].pop(); return k && k.querySelector(".rezept-dynamisch"); }, null, { timeout: 15000 });
      pruefe(/Michael Mustermann/.test(await page.locator(".karte-rezept").last().textContent()), `${tag} 4: Rezept-Karte mit erfundenem Testnamen „Michael Mustermann“`);
      await sauber(page, tag, "Rezept-Karte");
    });

    await sicher(`${tag} 5 Bericht + PDF`, async () => {
      await page.locator('#chips-leiste [data-schnell="bericht"]').click();
      await page.locator('[data-aktion="waehle"]:has-text("TP-04")').last().click();
      await page.waitForSelector(".karte-bericht", { timeout: 20000 });
      await antwortAbwarten(page, "Therapiebericht für TP-04");
      await sauber(page, tag, "Therapiebericht");
      if (bilder) { await page.locator(".karte-bericht").last().scrollIntoViewIfNeeded(); await bild(page, name("bericht")); }
      if (schema === "light") {
        const [d] = await Promise.all([page.waitForEvent("download"), page.locator(".karte-bericht").last().locator('[data-aktion="bericht-pdf"]').click()]);
        const pfad = join(aus, `${motor}-${geraet}-therapiebericht.pdf`);
        await d.saveAs(pfad);
        const text = pdfText(await readFile(pfad));
        const st = alteStellen(text);
        pruefe(st.length === 0 && /Puls \\?\(PhysioWorks\\?\)/.test(text) && /erstellt mit Puls/.test(text), `${tag} 5: PDF „${d.suggestedFilename()}“ – „erstellt mit Puls“, Ersteller „Puls (PhysioWorks)“, kein alter Name${zeige(st)}`);
        pruefe(alteStellen(d.suggestedFilename()).length === 0, `${tag} 5: PDF-Dateiname ohne alten Namen`);
      }
    });

    await sicher(`${tag} 6 Akte + Notizen`, async () => {
      await page.goto(`${basis}/?demo=1#/notizen/p/7e3c1a52-0004-4000-8000-000000000004`);
      await page.waitForSelector(".akte .akte-block", { timeout: 15000 });
      await sauber(page, tag, "Akte TP-04");
      if (bilder) await bild(page, name("akte"));
      await page.goto(`${basis}/?demo=1#/notizen`);
      await page.waitForSelector("#ansicht-notizen:not([hidden])", { timeout: 15000 });
      await warte(400);
      await sauber(page, tag, "Notizen");
    });

    await sicher(`${tag} 7 Einstellungen + Info`, async () => {
      await page.goto(`${basis}/?demo=1#/`);
      await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 20000 });
      await page.evaluate(() => document.getElementById("seite-einstellungen").click());
      await page.waitForSelector("#dialog-einstellungen[open]");
      const v = await page.textContent("#einstellungen-version");
      pruefe(/^Puls \d+\.\d+\.\d+ · Demo/.test(v.trim()), `${tag} 7: Einstellungen „${v.trim()}“`);
      await sauber(page, tag, "Einstellungen");
      if (bilder) await bild(page, name("einstellungen"));
      await page.keyboard.press("Escape");
      await page.click("#test-badge");
      await page.waitForSelector("#dialog-info[open]");
      pruefe(/Mit KI versteht Puls freie Fragen/.test(await page.textContent("#dialog-info")), `${tag} 7: Info „Mit KI versteht Puls freie Fragen …“`);
      await sauber(page, tag, "Info");
      await page.keyboard.press("Escape");
    });

    await sicher(`${tag} 8 Brain`, async () => {
      for (const teil of ["uebersicht", "graph", "liste", "faehigkeiten", "luecken"]) { // v2.9: Übersicht ist die Standardansicht
        await page.goto(`${basis}/?demo=1#/brain/${teil}`);
        await page.waitForSelector("#ansicht-brain:not([hidden])", { timeout: 20000 });
        await warte(900);
        await sauber(page, tag, `Brain „${teil}“`);
        if (teil === "faehigkeiten") {
          pruefe(/Was Puls kann/.test(await page.textContent("#ansicht-brain")), `${tag} 8: Fähigkeiten „Was Puls kann – und was sie darf“`);
          if (bilder) await bild(page, name("brain-faehigkeiten"));
        }
      }
    });

    await sicher(`${tag} 9 Speicher`, async () => {
      const s = await page.evaluate(async () => ({
        lokal: Object.keys(localStorage), sitzung: Object.keys(sessionStorage),
        db: indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : null,
      }));
      const fremd = [...s.lokal, ...s.sitzung].filter((k) => !k.startsWith("puls."));
      pruefe(s.lokal.length > 0 && fremd.length === 0, `${tag} 9: Speicher-Schlüssel nur „puls.…“ (${s.lokal.length + s.sitzung.length}${fremd.length ? `, fremd: ${fremd.join(", ")}` : ""})`);
      if (s.db) pruefe(s.db.length > 0 && s.db.every((d) => /^puls(-|$)/.test(d)), `${tag} 9: Datenbanken ${s.db.join(", ")}`);
    });
  } finally { await ctx.close(); }

  // 10 Offline-Seite (Code gemerkt, Server weg)
  await sicher(`${tag} 10 Offline`, async () => {
    const c = await kontext(browser, geraet, schema);
    try {
      await c.addInitScript(() => { try { localStorage.setItem("puls.zugang", "test"); } catch { /* egal */ } });
      await c.route("**/api/**", (r) => r.abort());
      const page = await c.newPage();
      await page.goto(`${basis}/#/`);
      await page.waitForSelector("#ansicht-offline:not([hidden])", { timeout: 20000 });
      pruefe(/Puls erreicht den Server gerade nicht/.test(await page.textContent("#ansicht-offline")), `${tag} 10: Offline „Puls erreicht den Server gerade nicht …“`);
      await sauber(page, tag, "Offline-Seite");
      if (bilder && geraet === "handy") await bild(page, name("offline"));
      // umzug.html direkt geöffnet: nur ein Hinweis
      await page.goto(`${basis}/umzug.html`);
      await page.waitForSelector("#hinweis:not([hidden])");
      pruefe(await page.title() === "Puls – Umzug", `${tag} 10: umzug.html direkt – Titel „Puls – Umzug“, Hinweis sichtbar`);
      await sauber(page, tag, "umzug.html");
    } finally { await c.close(); }
  });

  pruefe(!fehlerSeite.length, `${tag}: keine Skriptfehler${fehlerSeite.length ? ` (${[...new Set(fehlerSeite)].join(" | ")})` : ""}`);
}

for (const motor of MOTOREN) {
  const browser = schonGesehen(await pw[motor].launch(), { umleiten: true, tempo: true });
  try {
    for (const geraet of GERAETE) for (const schema of SCHEMAS) await lauf(motor, browser, geraet, schema);
  } finally { await browser.close(); }
}

console.log(`\n${n - fehler.length} von ${n} grün`);
await writeFile(join(aus, "namenswaechter-ergebnis.txt"), `${n - fehler.length} von ${n} grün\n${fehler.map((f) => `✗ ${f}`).join("\n")}\n`);
process.exit(fehler.length ? 1 : 0);
