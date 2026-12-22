// v2.8 – Das GEMEINSAME Brain (Server): alle mit dem Zugangscode sehen und ändern dasselbe. Zwei Geräte = zwei getrennte
// Browser-Profile (Laptop 1440, Handy 390), angemeldet am selben lokalen Server.
//   1  Anmelden → „Gemeinsam“, Grundwissen vom Server, keine Test-Patienten im Bild, kein Brain im Browser-Speicher, ?brain=0/1 ohne Wirkung
//   2  Laptop ändert einen Eintrag → das Handy hat ihn, sobald es zurückkommt (ohne Neuladen); Puls antwortet dort damit
//   3  „Merke dir …“ am Handy → Karte → Übernehmen → am Laptop da; „Ändere …“ ebenso, der Verlauf zeigt beide Fassungen
//   4  Gleichzeitig: der Laptop hat den Editor offen, das Handy speichert zuerst → Hinweis, nichts still überschrieben
//   5  Lücke vom Handy → steht am Laptop unter „Lücken“ (von allen im Team); ein übernommener Vorschlag, der sie beantwortet, schließt sie
//   6  Patientenbezug: Eintrag mit „TP-01“ wird abgelehnt – der Satz sagt, warum
//   7  Test-Patienten und Notizen einblenden/ausblenden (Menü) – nur lesen, nach dem Neuladen gemerkt
//   8  Brain lädt nicht: Fehler mit „Nochmal versuchen“; Puls beantwortet Praxisfragen trotzdem aus dem Brain (Server)
//   9  Altes Brain dieses Geräts (Testphase): Angebot, Vorschau, übernehmen → am anderen Gerät da, nie wieder gefragt
//  10  Abmelden: kein „Brain-Wissen löschen“, das Brain bleibt; Papierkorb, Rückgängig und Wiederherstellen über Geräte hinweg
//  11  Demo bleibt getrennt: dort das Beispiel-Brain nur in diesem Browser
// Aufruf: PLAYWRIGHT_MODUL=… node tests/brain-server.mjs [basis-url] [bilder-ordner]   (Server: `cd worker && npm run brain`, Code „test“)
// Eingrenzen: PULS_MOTOREN, PULS_TEILE=1,2,…
import { mkdir } from "node:fs/promises";
import { zielPruefen } from "./ziel.mjs";
import { schonGesehen } from "./hilfen.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const [, , basis = "http://localhost:8790", bilder = ""] = process.argv;
if (/automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
if (bilder) await mkdir(bilder, { recursive: true });
const MOTOREN = (process.env.PULS_MOTOREN || "chromium,webkit").split(",");
const TEILE = new Set((process.env.PULS_TEILE || "1,2,3,4,5,6,7,8,9,10,11").split(","));
const fehler = []; let n = 0;
const pruefe = (ok, t) => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function ablauf(name, f) { try { await f(); } catch (e) { pruefe(false, `${name}: abgebrochen – ${String((e && e.message) || e).split("\n")[0].slice(0, 180)}`); } }
const lauf = Date.now().toString(36).slice(-5);

async function geraet(browser, handy, { vorher = null } = {}) {
  const ctx = await browser.newContext({ viewport: handy ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: handy ? 2 : 1, isMobile: handy && browser.browserType().name() === "chromium", hasTouch: handy, reducedMotion: "reduce" });
  await ctx.addInitScript(() => { try { Object.defineProperty(window, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {} }, configurable: true }); } catch { /* egal */ } });
  const page = await ctx.newPage();
  page.konsole = [];
  page.on("pageerror", (e) => page.konsole.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Refused to apply a stylesheet|status of 4(09|22)|Failed to load resource/.test(m.text())) page.konsole.push(m.text()); });
  if (vorher) await vorher(page);
  await page.goto(`${basis}/#/`);
  await page.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 20000 });
  await page.fill("#zugang-code", "test");
  await page.click("#zugang-weiter");
  await page.waitForSelector("#ansicht-chat:not([hidden])", { timeout: 20000 });
  return { ctx, page };
}
const brainAuf = async (page, teil = "liste") => {
  await page.evaluate((h) => { location.hash = h; }, `#/brain/${teil}`);
  await page.waitForSelector("#ansicht-brain:not([hidden]) #brain-reiter", { timeout: 20000 });
  await page.waitForFunction(() => document.querySelector("#brain-zustand")?.hidden, null, { timeout: 20000 });
};
/** Zurück in den Tab: genau das Ereignis, das beim Wechsel zur App oder zum Fenster kommt (geholt wird, wenn der Stand älter als 3 s ist). */
const zurueckkommen = async (page) => { await warte(3200); await page.evaluate(() => { window.dispatchEvent(new Event("focus")); }); };
async function fragen(page, text) {
  await page.evaluate(() => { location.hash = "#/"; });
  await page.waitForSelector("#ansicht-chat:not([hidden])");
  const vorher = await page.locator(".von-puls").count();
  await page.fill("#eingabe-text", text);
  await page.click("#senden");
  await page.waitForFunction((v) => { const l = [...document.querySelectorAll(".von-puls")]; return l.length > v && !document.querySelector("#senden.stoppt") && !l.at(-1).querySelector(".tippen"); }, vorher, { timeout: 20000 });
  await warte(400);
  return page.locator(".von-puls").last();
}
/** Eintrag im Brain anlegen/ändern wie ein Mensch: Detail → Bearbeiten → speichern. */
async function aendern(page, id, inhalt) {
  await page.evaluate((h) => { location.hash = h; }, `#/brain/${id}`);
  await page.waitForSelector('#brain-detail:not([hidden]) [data-brain="bearbeiten"]', { timeout: 15000 });
  await page.click('#brain-detail [data-brain="bearbeiten"]');
  await page.fill("#brain-inhalt", inhalt);
  await page.click('.brain-form button[type="submit"]');
  await page.waitForFunction(() => !document.querySelector(".brain-form"), null, { timeout: 10000 });
}
const hol = (page, id) => page.evaluate((i) => { const k = window.PulsBrainAnsicht.aktuell.brain.hol(i); return k ? { titel: k.titel, inhalt: k.inhalt, status: k.status, rev: k.rev } : null; }, id);
const hats = (page, id, teil) => page.waitForFunction(([i, t]) => { const k = window.PulsBrainAnsicht.aktuell.brain?.hol(i); return k && k.inhalt.includes(t); }, [id, teil], { timeout: 12000 }).then(() => true, () => false);

for (const motor of MOTOREN) {
  const browser = schonGesehen(await pw[motor].launch(), { umleiten: true, tempo: true });
  const tag = (t) => `${motor} ${t}`;
  let laptop = null; let handy = null;
  await ablauf(tag("1"), async () => {
    laptop = await geraet(browser, false); handy = await geraet(browser, true);
    if (!TEILE.has("1")) return;
    for (const [wer, g] of [["Laptop", laptop], ["Handy", handy]]) {
      await brainAuf(g.page);
      // v2.9: kein Kennzeichen „Gemeinsam“ und keine Kennzahlen im Kopf mehr – das sagt jetzt die Unterzeile in Worten;
      // gezählt wird gegen das Brain selbst (eigene Einträge, ohne Notizen und feste Regeln)
      const t = await g.page.evaluate(() => { const b = document.querySelector("#brain-badge"); return { badgeSichtbar: Boolean(b && !b.hidden && b.getClientRects().length), unterzeile: document.querySelector("#brain-unterzeile")?.textContent, satz: document.querySelector("#brain-liste .suche-hinweis")?.textContent, kopf: String(window.PulsBrainAnsicht.aktuell.brain.eigene().length), patienten: [...document.querySelectorAll("#brain-filter .chip")].map((c) => c.textContent), ueberstand: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
      pruefe(!t.badgeSichtbar && /für alle im Team gleich/.test(t.unterzeile || ""), tag(`1 ${wer}: gemeinsam – in Worten statt Kennzeichen („${t.unterzeile}“)`));
      pruefe(new RegExp(`^${t.kopf} Einträge und die festen Regeln von Puls$`).test(t.satz || ""), tag(`1 ${wer}: die Liste zählt die Einträge im Brain („${t.satz}“)`));
      pruefe(!t.patienten.some((c) => /Test-Patienten|Notizen/.test(c)), tag(`1 ${wer}: nur Praxiswissen im Bild (${t.patienten.length} Arten)`));
      pruefe(t.ueberstand <= 0, tag(`1 ${wer}: nichts ragt seitlich heraus (${t.ueberstand} px)`));
      const dbs = await g.page.evaluate(async () => (indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : []));
      pruefe(!dbs.includes("puls-brain"), tag(`1 ${wer}: kein zweites Brain im Browser (${dbs.join(", ")})`));
      if (bilder) await g.page.screenshot({ path: `${bilder}/${motor}-${wer.toLowerCase()}-1-liste.png` });
    }
    await laptop.page.goto(`${basis}/?brain=0#/brain/graph`);
    await laptop.page.waitForSelector("#ansicht-brain:not([hidden]) .brain-graph-flaeche", { timeout: 20000 });
    pruefe(await laptop.page.evaluate(() => window.PulsBrainAnsicht.aktuell.brain.gemeinsam), tag("1 ?brain=0 schaltet nichts ab (keine Hintertür mehr)"));
    if (bilder) { await warte(1200); await laptop.page.screenshot({ path: `${bilder}/${motor}-laptop-1-graph.png` }); }
    await laptop.page.goto(`${basis}/#/`); await laptop.page.waitForSelector("#ansicht-chat:not([hidden])");
  });
  if (!laptop || !handy) { await browser.close(); continue; }

  if (TEILE.has("2")) await ablauf(tag("2"), async () => {
    await brainAuf(handy.page);
    await brainAuf(laptop.page);
    const neu = `- Telefon: +49 911 23 99 823 · E-Mail: info@physio-works.de\n- WhatsApp-Nummer (Test ${lauf}-${motor}): 0911 555 0199`;
    await aendern(laptop.page, "s-kontakt", neu);
    pruefe(!((await hol(handy.page, "s-kontakt")) || {}).inhalt?.includes(`${lauf}-${motor}`), tag("2 vor dem Zurückkommen zeigt das Handy noch den alten Stand"));
    await zurueckkommen(handy.page);
    pruefe(await hats(handy.page, "s-kontakt", `${lauf}-${motor}`), tag("2 Handy kommt zurück: die Änderung vom Laptop ist da, ohne Neuladen"));
    // Puls antwortet am Handy sofort damit: Der Server liest das Brain bei jeder Frage selbst, das Handy schickt nichts mit
    let mitKontext = null;
    const lauscher = (r) => { if (r.url().endsWith("/api/chat") && r.method() === "POST") mitKontext = /brainKontext/.test(r.postData() || ""); };
    handy.page.on("request", lauscher);
    await aendern(laptop.page, "s-kontakt", `${neu}\n- Fax: 0911 555 0198`);
    const a = await fragen(handy.page, "Wie lautet das Fax?"); // ohne KI sucht der Server nach Wörtern – mit Claude liest er alles
    handy.page.off("request", lauscher);
    pruefe(mitKontext === false, tag("2 das Gerät schickt kein eigenes Brain mit – der Server liest das gemeinsame"));
    const text = await a.locator(".nachricht-text").innerText();
    pruefe(/0911 555 0198/.test(text), tag(`2 Puls antwortet am Handy mit der Änderung („${text.replace(/\s+/g, " ").slice(0, 70)}…“)`));
    pruefe(await a.locator(".brain-quelle").count() > 0, tag("2 mit Quelle „Aus dem Brain“"));
  });

  if (TEILE.has("3")) await ablauf(tag("3"), async () => {
    await brainAuf(laptop.page);
    const titel = `Parken im Hof ${lauf} ${motor}`;
    const a = await fragen(handy.page, `Merke dir: ${titel}: drei Plätze links neben dem Eingang, kostenlos.`);
    pruefe(await a.locator('.brain-karte [data-aktion="brain-uebernehmen"]').count() === 1, tag("3 „Merke dir …“ → Vorschlagskarte, noch nichts gespeichert"));
    pruefe(!(await laptop.page.evaluate((t) => window.PulsBrainAnsicht.aktuell.brain.findeTitel(t), titel)), tag("3 vor dem Übernehmen ist am Laptop nichts da"));
    if (bilder) await handy.page.screenshot({ path: `${bilder}/${motor}-handy-3-karte.png` });
    await a.locator('[data-aktion="brain-uebernehmen"]').click();
    await handy.page.waitForSelector(".brain-karte.erledigt", { timeout: 8000 });
    await zurueckkommen(laptop.page);
    const da = await laptop.page.waitForFunction((t) => { const b = window.PulsBrainAnsicht.aktuell.brain; const k = b.eigene().find((x) => x.titel.includes(t)); return k && k.inhalt; }, titel, { timeout: 12000 }).then((h) => h.jsonValue(), () => "");
    pruefe(/drei Plätze/i.test(da), tag(`3 am Laptop da: „${String(da).slice(0, 50)}…“`));
    // „Ändere …“: Karte mit Vorher/Nachher, erst „Übernehmen“ speichert – am Laptop steht die neue Fassung, die alte im Verlauf
    const vorher = (await hol(laptop.page, "s-telefonzeiten")).inhalt;
    const zusatz = `an Brückentagen nur bis 12 Uhr (${lauf} ${motor})`;
    const c = await fragen(handy.page, `Ändere die Telefonzeiten: ${zusatz}`);
    const karte = c.locator('.brain-karte:has([data-aktion="brain-uebernehmen"])');
    pruefe(await karte.count() === 1 && /Vorher/i.test(await karte.innerText()) && !/Kein Vorschlag/.test(await c.innerText()), tag("3 „Ändere …“ → Karte mit Vorher/Nachher, kein widersprüchlicher Hinweis"));
    if (bilder) await handy.page.screenshot({ path: `${bilder}/${motor}-handy-3-aendern.png` });
    await karte.locator('[data-aktion="brain-uebernehmen"]').click();
    await c.locator(".brain-karte.erledigt").waitFor({ timeout: 8000 });
    await brainAuf(laptop.page);
    await zurueckkommen(laptop.page);
    pruefe(await hats(laptop.page, "s-telefonzeiten", `(${lauf} ${motor})`), tag("3 die Änderung ist am Laptop da"));
    const verlauf = await laptop.page.evaluate(() => window.PulsBrainAnsicht.aktuell.brain.verlauf("s-telefonzeiten"));
    pruefe(verlauf.length > 0 && verlauf[0].inhalt === vorher, tag(`3 im Verlauf steht die Fassung davor (${verlauf.length} Fassungen)`));
  });

  if (TEILE.has("4")) await ablauf(tag("4"), async () => {
    await brainAuf(laptop.page); await brainAuf(handy.page);
    await laptop.page.evaluate(() => { location.hash = "#/brain/s-trainingszeiten"; });
    await laptop.page.waitForSelector('#brain-detail:not([hidden]) [data-brain="bearbeiten"]');
    await laptop.page.click('#brain-detail [data-brain="bearbeiten"]');
    await laptop.page.fill("#brain-inhalt", `Laptop-Fassung ${lauf} ${motor}`); // je Browser ein eigener Text – sonst steht er schon da („Nichts geändert“)
    await aendern(handy.page, "s-trainingszeiten", `Handy-Fassung ${lauf} ${motor}`);
    await laptop.page.click('.brain-form button[type="submit"]');
    await laptop.page.waitForSelector(".brain-form .hinweis-box", { timeout: 8000 });
    const h = await laptop.page.locator(".brain-form .hinweis-box").innerText();
    const sichtbar = await laptop.page.evaluate(() => { const r = document.querySelector(".brain-form .hinweis-box").getBoundingClientRect(); const f = document.querySelector("#brain-detail").getBoundingClientRect(); return r.top >= f.top && r.bottom <= f.bottom; });
    pruefe(sichtbar, tag("4 der Hinweis ist im Bild, auch wenn „Speichern“ unten steht"));
    pruefe(/inzwischen an einem anderen Gerät geändert/.test(h), tag(`4 Laptop speichert zu spät: Hinweis statt Überschreiben („${h.split("\n")[0].slice(0, 70)}“)`));
    pruefe((await hol(laptop.page, "s-trainingszeiten")).inhalt.startsWith("Handy-Fassung"), tag("4 gespeichert ist die Fassung vom Handy"));
    pruefe((await laptop.page.inputValue("#brain-inhalt")).startsWith("Laptop-Fassung"), tag("4 das Getippte am Laptop ist noch da"));
    if (bilder) await laptop.page.screenshot({ path: `${bilder}/${motor}-laptop-4-konflikt.png` });
    await laptop.page.click('[data-brain="konflikt-meine"]');
    await laptop.page.waitForFunction(() => !document.querySelector(".brain-form"), null, { timeout: 8000 });
    await zurueckkommen(handy.page);
    pruefe(await hats(handy.page, "s-trainingszeiten", "Laptop-Fassung"), tag("4 bewusst „meine Fassung“: gilt überall"));
    const verlauf = await laptop.page.evaluate(() => window.PulsBrainAnsicht.aktuell.brain.verlauf("s-trainingszeiten").then((v) => v.map((x) => x.inhalt)));
    pruefe(verlauf.some((x) => x.startsWith("Handy-Fassung")), tag(`4 die Fassung vom Handy steht im Verlauf (${verlauf.length})`));
  });

  if (TEILE.has("5")) await ablauf(tag("5"), async () => {
    const ding = `Sauna${lauf}${motor[0]}`; // ein eigenes Wort je Lauf und Browser: Der andere hat die Frage im gemeinsamen Brain schon beantwortet
    const frage = `Gibt es eine ${ding} im Haus?`;
    const a = await fragen(handy.page, frage);
    pruefe(/nichts im Brain|noch nicht im Brain/.test(await a.innerText()), tag("5 unbekannte Frage: ehrlich „steht noch nicht im Brain“"));
    await brainAuf(laptop.page, "luecken"); await zurueckkommen(laptop.page);
    const da = await laptop.page.waitForFunction((f) => [...document.querySelectorAll("#brain-luecken .brain-luecke strong")].some((x) => x.textContent.includes(f.slice(0, 25))), frage, { timeout: 12000 }).then(() => true, () => false);
    pruefe(da, tag("5 die offene Frage vom Handy steht am Laptop"));
    pruefe(/gesammelt von allen im Team/.test(await laptop.page.locator("#brain-luecken").innerText()), tag("5 „gesammelt von allen im Team“"));
    if (bilder) await laptop.page.screenshot({ path: `${bilder}/${motor}-laptop-5-luecken.png` });
    // Die Antwort kommt als Vorschlag (so liefert sie echtes Claude: luecke = die offene Frage) → Übernehmen schließt die Lücke
    const offen = await handy.page.evaluate((f) => window.PulsBrainAnsicht.aktuell.brain.luecken().find((l) => l.frage.includes(f))?.frage, frage.slice(0, 25));
    const titel = `${ding} im Haus`;
    const strom = [{ t: "brain_vorschlag", vorschlag: { typ: "neu", titel, inhalt: `Eine ${ding} gibt es nicht.`, grund: "gespraech", luecke: offen } }, { t: "text", d: "Ich habe dir einen Eintrag vorbereitet." }, { t: "fertig" }];
    await handy.page.route("**/api/chat", (r) => r.fulfill({ status: 200, contentType: "application/x-ndjson; charset=utf-8", body: strom.map((z) => JSON.stringify(z)).join("\n") + "\n" }));
    const b = await fragen(handy.page, `Merke dir: Eine ${ding} gibt es nicht.`);
    await handy.page.unroute("**/api/chat");
    const karte = b.locator(".brain-karte");
    // v2.9: „Lücke“ heißt für alle „offene Frage“
    pruefe((await karte.locator(".brain-schliesst").innerText()) === `Beantwortet die Frage „${offen}“.`, tag("5 die Karte sagt, welche offene Frage sie beantwortet"));
    if (bilder) { await karte.scrollIntoViewIfNeeded(); await warte(300); await handy.page.screenshot({ path: `${bilder}/${motor}-handy-5-karte-luecke.png` }); }
    await karte.locator('[data-aktion="brain-uebernehmen"]').click();
    const zu = await handy.page.waitForFunction(() => /Die offene Frage ist damit beantwortet/.test([...document.querySelectorAll(".brain-karte")].at(-1)?.textContent || ""), null, { timeout: 12000 }).then(() => true, () => false);
    pruefe(zu, tag("5 „Übernehmen“: gespeichert, die offene Frage ist beantwortet"));
    const haken = await handy.page.evaluate(() => [...document.querySelectorAll(".von-puls .haken")].map((h) => { const r = h.getBoundingClientRect(); return Math.abs(r.width - r.height); }));
    pruefe(haken.length >= 2 && haken.every((d) => d < 0.6), tag(`5 Häkchen bleiben rund, auch neben zweizeiligem Text (${haken.map((d) => d.toFixed(1)).join(", ")})`));
    const chatText = await handy.page.locator("#nachrichten, .nachrichten").first().innerText();
    pruefe(/Die Antwort steht jetzt im Brain/.test(chatText) && !/Das weiß Puls noch nicht/.test(chatText), tag("5 der Hinweis weiter oben im Gespräch stimmt wieder"));
    if (bilder) { await warte(300); await handy.page.screenshot({ path: `${bilder}/${motor}-handy-5-luecke-zu.png` }); }
    await zurueckkommen(laptop.page);
    const weg = await laptop.page.waitForFunction((f) => !window.PulsBrainAnsicht.aktuell.brain.luecken().some((l) => l.frage === f) && Boolean(window.PulsBrainAnsicht.aktuell.brain.findeTitel), offen, { timeout: 12000 }).then(() => true, () => false);
    pruefe(weg && Boolean(await laptop.page.evaluate((t) => window.PulsBrainAnsicht.aktuell.brain.findeTitel(t), titel)), tag("5 am Laptop: Eintrag da, offene Frage weg"));
  });

  if (TEILE.has("6")) await ablauf(tag("6"), async () => {
    await brainAuf(laptop.page);
    await laptop.page.click('[data-brain="neu"]');
    await laptop.page.fill('.brain-form [name="titel"]', `Hinweis ${lauf}`);
    await laptop.page.fill("#brain-inhalt", "TP-01 kommt immer montags um 8 Uhr.");
    await laptop.page.click('.brain-form button[type="submit"]');
    await warte(900);
    const h = await laptop.page.locator("#ansicht-brain").innerText();
    pruefe(/TP-01/.test(h) && /gehört in eine Notiz|Patientenliste/.test(h), tag("6 Eintrag mit Test-Patient: abgelehnt, mit Grund"));
    pruefe(!(await laptop.page.evaluate((t) => window.PulsBrainAnsicht.aktuell.brain.findeTitel(t), `Hinweis ${lauf}`)), tag("6 nichts gespeichert"));
    if (bilder) await laptop.page.screenshot({ path: `${bilder}/${motor}-laptop-6-patient.png` });
    await laptop.page.evaluate(() => document.querySelector('[data-brain="bearbeiten-abbrechen"]')?.click()); await warte(200);
    const ja = laptop.page.locator("#dialog-frage[open] button", { hasText: "Verwerfen" }); if (await ja.count()) await ja.click();
  });

  if (TEILE.has("7")) await ablauf(tag("7"), async () => {
    await brainAuf(handy.page);
    const menue = async (text) => { await handy.page.click("#brain-mehr"); await handy.page.locator("#brain-menue .brain-menue-punkt", { hasText: text }).click(); };
    await menue("Test-Patienten und Notizen zeigen"); // v2.9: einfachere Wörter im Menü
    await handy.page.waitForFunction(() => [...document.querySelectorAll("#brain-filter .chip")].some((c) => /Test-Patienten/.test(c.textContent)), null, { timeout: 10000 });
    const satz = await handy.page.locator("#brain-liste .suche-hinweis").innerText();
    pruefe(/aus den Notizen \(nur lesen\)/.test(satz), tag(`7 eingeblendet: „${satz}“`));
    await handy.page.reload(); await brainAuf(handy.page);
    pruefe(await handy.page.waitForFunction(() => [...document.querySelectorAll("#brain-filter .chip")].some((c) => /Test-Patienten/.test(c.textContent)), null, { timeout: 10000 }).then(() => true, () => false), tag("7 nach dem Neuladen gemerkt"));
    await menue("Test-Patienten ausblenden");
    await warte(600);
    pruefe(!(await handy.page.evaluate(() => [...document.querySelectorAll("#brain-filter .chip")].some((c) => /Test-Patienten/.test(c.textContent)))), tag("7 wieder ausgeblendet"));
  });

  if (TEILE.has("8")) await ablauf(tag("8"), async () => {
    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const p = await ctx2.newPage();
    let mitKontext = null;
    p.on("request", (r) => { if (r.url().endsWith("/api/chat") && r.method() === "POST") mitKontext = /brainKontext/.test(r.postData() || ""); });
    await ctx2.route("**/api/brain", (r) => r.abort());
    await p.goto(`${basis}/#/`); await p.waitForSelector("#ansicht-zugang:not([hidden])"); await p.fill("#zugang-code", "test"); await p.click("#zugang-weiter"); await p.waitForSelector("#ansicht-chat:not([hidden])");
    const a = await fragen(p, "Was kostet Osteopathie?");
    const text = await a.locator(".nachricht-text").innerText();
    pruefe(mitKontext === false && /85 €/.test(text), tag(`8 Brain lädt am Gerät nicht: Puls antwortet trotzdem daraus („${text.replace(/\s+/g, " ").slice(0, 60)}…“)`));
    await p.evaluate(() => { location.hash = "#/brain"; });
    await p.waitForSelector('#brain-zustand [data-brain="neu-laden"]', { timeout: 15000 });
    const z = await p.locator("#brain-zustand").innerText();
    pruefe(/Puls beantwortet Praxisfragen trotzdem aus dem Brain/.test(z), tag("8 Fehlerbild erklärt es"));
    if (bilder) await p.screenshot({ path: `${bilder}/${motor}-laptop-8-fehler.png` });
    await ctx2.unroute("**/api/brain");
    await p.click('[data-brain="neu-laden"]');
    pruefe(await p.waitForFunction(() => document.querySelector("#brain-zustand")?.hidden, null, { timeout: 15000 }).then(() => true, () => false), tag("8 „Nochmal versuchen“: das Brain ist da"));
    await ctx2.close();
  });

  if (TEILE.has("9")) await ablauf(tag("9"), async () => {
    const titel = `Altbestand ${lauf} ${motor}`;
    // vor der Anmeldung: ein Brain aus der Testphase in diesem Browser (eigener Eintrag, unberührtes und geändertes Grundwissen)
    const alt = await geraet(browser, true, { vorher: async (page) => {
      await page.route(`${basis}/saat`, (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>Saat</title>" }));
      await page.goto(`${basis}/saat`);
      await page.evaluate(async (t) => {
        await new Promise((ok, nein) => {
          const r = indexedDB.open("puls-brain", 1);
          r.onupgradeneeded = () => { for (const [s, k] of [["knoten", "id"], ["versionen", "id"], ["kanten", "id"], ["luecken", "id"], ["nutzung", "id"], ["meta", "schluessel"]]) r.result.createObjectStore(s, { keyPath: k }); };
          r.onsuccess = () => {
            const t2 = r.result.transaction(["knoten", "meta"], "readwrite"); const z = Date.now() - 5 * 86400000;
            const k = (id, extra) => ({ id, art: "praxiswissen", titel: id, inhalt: "", tags: [], status: "bestaetigt", quelle: "Philipp", erstellt: z, geaendert: z, geschuetzt: false, rev: 1, geloescht: 0, ...extra });
            t2.objectStore("knoten").put(k("kalt00001", { titel: t, inhalt: "Aus der Testphase: Schlüssel liegt im Büro." }));
            t2.objectStore("knoten").put(k("s-geschichte", { titel: "Geschichte der Praxis", inhalt: "alte Seed-Fassung", seed: "geschichte", rev: 1 }));
            t2.objectStore("meta").put({ schluessel: "schema", wert: 1 }); t2.objectStore("meta").put({ schluessel: "seed", wert: "alt" });
            t2.oncomplete = () => { r.result.close(); ok(); }; t2.onerror = nein;
          };
          r.onerror = nein;
        });
        localStorage.setItem("puls.brain.ablage", "indexeddb");
      }, titel);
      await page.unroute(`${basis}/saat`);
    } });
    await brainAuf(alt.page);
    await alt.page.waitForSelector('#brain-hinweis [data-brain="alt-ansehen"]', { timeout: 12000 });
    const h = await alt.page.locator("#brain-hinweis").innerText();
    pruefe(/liegt noch ein eigener Eintrag aus der Testphase/.test(h), tag(`9 Angebot: „${h.split("\n")[0].slice(0, 80)}“ (unberührtes altes Grundwissen zählt nicht)`));
    if (bilder) await alt.page.screenshot({ path: `${bilder}/${motor}-handy-9-altbestand.png` });
    await alt.page.click('[data-brain="alt-ansehen"]');
    await alt.page.waitForSelector("#brain-import-ja");
    await alt.page.click("#brain-import-ja");
    await zurueckkommen(laptop.page); await brainAuf(laptop.page);
    const da = await laptop.page.waitForFunction((t) => Boolean(window.PulsBrainAnsicht.aktuell.brain.findeTitel(t)), titel, { timeout: 12000 }).then(() => true, () => false);
    pruefe(da, tag("9 übernommen: am anderen Gerät da"));
    await alt.page.reload(); await brainAuf(alt.page); await warte(800);
    pruefe(await alt.page.locator('#brain-hinweis [data-brain="alt-ansehen"]').count() === 0, tag("9 danach nie wieder gefragt"));
    await alt.ctx.close();
  });

  if (TEILE.has("10")) await ablauf(tag("10"), async () => {
    await brainAuf(laptop.page);
    const id = await laptop.page.evaluate(async (t) => (await window.PulsBrainAnsicht.aktuell.brain.anlegen({ art: "praxiswissen", titel: t, inhalt: "x", tags: [], status: "bestaetigt", quelle: "Test" })).knoten.id, `Kurz da ${lauf} ${motor}`);
    await laptop.page.evaluate((i) => window.PulsBrainAnsicht.aktuell.brain.loeschen(i), id);
    await brainAuf(handy.page); await zurueckkommen(handy.page);
    pruefe(await handy.page.waitForFunction((i) => window.PulsBrainAnsicht.aktuell.brain.papierkorb().some((p) => p.knoten.id === i), id, { timeout: 12000 }).then(() => true, () => false), tag("10 am Laptop gelöscht: am Handy im Papierkorb"));
    const r = await handy.page.evaluate((i) => window.PulsBrainAnsicht.aktuell.brain.wiederherstellen(i), id);
    await zurueckkommen(laptop.page);
    pruefe(r.ok && await laptop.page.waitForFunction((i) => Boolean(window.PulsBrainAnsicht.aktuell.brain.hol(i)), id, { timeout: 12000 }).then(() => true, () => false), tag("10 am Handy wiederhergestellt: am Laptop wieder da"));
    // Laptop ändert, Handy ändert denselben Eintrag danach: „Rückgängig“ am Laptop nimmt die fremde Änderung nicht mit
    await laptop.page.evaluate((i) => window.PulsBrainAnsicht.aktuell.brain.aendern(i, { inhalt: "vom Laptop" }), id);
    await handy.page.evaluate(async (i) => { const b = window.PulsBrainAnsicht.aktuell.brain; await b.neuLaden(); await b.aendern(i, { inhalt: "vom Handy" }); }, id);
    const u = await laptop.page.evaluate(async () => { const b = window.PulsBrainAnsicht.aktuell.brain; await b.neuLaden(); const r2 = await b.rueckgaengig(); return r2.ok ? "ok" : r2.fehler.allgemein; });
    pruefe(/inzwischen geändert/.test(u) && (await hol(laptop.page, id)).inhalt === "vom Handy", tag(`10 Rückgängig am Laptop nimmt die Änderung vom Handy nicht zurück („${u}“)`));
    // Abmelden am Handy: nur das Häkchen für Gespräche, das Brain bleibt beim Server
    await handy.page.evaluate(() => { location.hash = "#/"; }); await warte(300);
    await handy.page.click("#test-badge"); await handy.page.click("#info-abmelden");
    await handy.page.waitForSelector("#dialog-frage[open]");
    const haken2 = await handy.page.evaluate(() => { const h = document.querySelector("#frage-haken2"); return Boolean(h && h.closest("label") && !h.closest("label").hidden && h.offsetParent); });
    pruefe(!haken2, tag("10 Abmelden: kein Häkchen „Brain-Wissen löschen“ (es gehört der Praxis)"));
    await handy.page.locator("#dialog-frage button", { hasText: "Abmelden" }).click();
    await handy.page.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 15000 });
    pruefe(await laptop.page.evaluate(async (i) => { const b = window.PulsBrainAnsicht.aktuell.brain; await b.neuLaden(); return Boolean(b.hol(i)); }, id), tag("10 nach dem Abmelden: das Brain ist für alle unverändert"));
  });

  if (TEILE.has("11")) await ablauf(tag("11"), async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const p = await ctx.newPage();
    const anfragen = []; p.on("request", (r) => { if (r.url().includes("/api/brain")) anfragen.push(r.url()); });
    await p.goto(`${basis}/?demo=1#/brain/liste`);
    await p.waitForFunction(() => document.querySelector("#brain-zustand")?.hidden, null, { timeout: 20000 });
    const b = await p.locator("#brain-badge").innerText();
    pruefe(b === "Beispiel" && !(await p.evaluate(() => window.PulsBrainAnsicht.aktuell.brain.gemeinsam)) && !anfragen.length, tag(`11 Demo: „${b}“, eigenes Brain in diesem Browser, keine Server-Anfrage`));
    await ctx.close();
  });
  for (const [wer, g] of [["Laptop", laptop], ["Handy", handy]]) pruefe(g.page.konsole.length === 0, tag(`${wer}: keine Fehler in der Konsole${g.page.konsole.length ? ` – ${g.page.konsole.slice(0, 2).join(" | ")}` : ""}`));
  await browser.close();
}
console.log(`\n${n - fehler.length} von ${n} grün`);
if (fehler.length) { console.log(fehler.map((f) => `  ✗ ${f}`).join("\n")); process.exit(1); }
