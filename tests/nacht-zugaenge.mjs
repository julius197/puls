// Nacht 20.12.2026 – eigene Zugänge pro Person (Prototyp, live aus), so wie Philipp und sein Team es erleben.
// Jeder Durchlauf startet einen eigenen frischen lokalen Server (Arbeitsspeicher, kein KI-Schlüssel, nichts geht raus):
//   1 Schalter aus: kein Hinweis, kein Abschnitt, „Benutzerkonto – Folgt“ bleibt
//   2 Ersteinrichtung mit dem gemeinsamen Code: Inhaber „Philipp“ anlegen (Enter schließt den Dialog nicht), Code genau
//     einmal sichtbar, „Hier als Philipp anmelden“ → „Angemeldet als Philipp“
//   3 Philipp legt Anna an, Fehler (leer, doppelt), sperrt, entsperrt, gibt einen neuen Code aus
//   4 Anna meldet sich an: „Angemeldet als Anna“, sieht keine Zugänge; ihre Notiz und ihre Brain-Änderung zeigen „von Anna“
//   5 Philipp sperrt Anna: Annas offene Seite landet bei der Anmeldung mit „gesperrt“
//   6 gemeinsamer Code gilt weiter (ohne Verwaltung); mit PULS_GEMEINSAMER_CODE=aus nicht mehr – mit klarem Satz
// Dazu „Nichts ploppt“ (derselbe Wächter wie tests/bewegung.mjs) für alles Neue und Bilder nach screenshots/nacht-2026-12-20/zugaenge.
// Aufruf: PLAYWRIGHT_MODUL=… node tests/nacht-zugaenge.mjs   (PULS_MOTOREN, PULS_GERAETE, PULS_SCHEMAS eingrenzbar)
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { schonGesehen } from "./hilfen.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = fileURLToPath(new URL("..", import.meta.url));
const BILDER = new URL("../screenshots/nacht-2026-12-20/zugaenge/", import.meta.url);
await mkdir(BILDER, { recursive: true });
const liste = (name, standard) => (process.env[name] || standard).split(",").map((s) => s.trim()).filter(Boolean);
const MOTOREN = liste("PULS_MOTOREN", "chromium,webkit");
const GERAETE = liste("PULS_GERAETE", "handy,laptop,schmal");
const SCHEMAS = liste("PULS_SCHEMAS", "light,dark");
const MASSE = { handy: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 }, schmal: { width: 320, height: 640 } };
const fehler = []; let n = 0;
const pruefe = (ok, t) => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
// der Wächter aus tests/bewegung.mjs – eine Quelle, keine Kopie
const BEWEGUNG = await readFile(new URL("bewegung.mjs", import.meta.url), "utf8");
const WAECHTER = BEWEGUNG.slice(BEWEGUNG.indexOf("function waechter() {"), BEWEGUNG.indexOf("\n}\n", BEWEGUNG.indexOf("function waechter() {")) + 2);

async function freierPort() {
  return new Promise((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
}
async function server(extra = {}) {
  const port = await freierPort();
  const env = { ...process.env, PORT: String(port), ...extra };
  delete env.ANTHROPIC_API_KEY; // nie echtes Claude
  const p = spawn(process.execPath, ["dev/lokal.mjs"], { cwd: `${WURZEL}worker`, env, stdio: "ignore" });
  const basis = `http://localhost:${port}`;
  for (let i = 0; ; i++) { try { if ((await fetch(`${basis}/api/status`)).ok) break; } catch { /* startet */ } if (i > 60) throw new Error("Server startet nicht"); await warte(150); }
  return { basis, stopp: () => p.kill() };
}
const api = async (basis, pfad, code, { methode = "GET", body } = {}) => {
  const r = await fetch(`${basis}${pfad}`, { method: methode, headers: { "X-Puls-Zugang": code, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, d: r.status === 204 ? null : await r.json().catch(() => null) };
};

async function lauf(browser, motor, geraet, schema) {
  const tag = `${motor} ${geraet} ${schema}`;
  const handy = geraet !== "laptop";
  const neueSeite = async () => {
    const ctx = await browser.newContext({ viewport: MASSE[geraet], colorScheme: schema, hasTouch: handy, isMobile: handy && motor === "chromium", permissions: motor === "chromium" ? ["clipboard-read", "clipboard-write"] : [] });
    await ctx.addInitScript({ content: `(${WAECHTER})()` });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => pruefe(false, `${tag}: Fehler in der Seite – ${e.message}`));
    return { ctx, page };
  };
  const ploppt = async (page, schritt) => {
    await warte(450);
    const l = await page.evaluate(() => window.__ploppt.splice(0));
    pruefe(l.length === 0, `${tag} ${schritt}: weich${l.length ? ` – ploppt: ${[...new Set(l)].join("; ")}` : ""}`);
  };
  const anmelden = async (page, basis, code) => {
    await page.goto(`${basis}/#/`);
    await page.waitForSelector("#ansicht-zugang:not([hidden])");
    await page.fill("#zugang-code", code);
    await page.click("#zugang-weiter");
  };
  const einstellungen = async (page) => {
    if (geraet === "laptop") await page.click("#seite-einstellungen");
    else { await page.click("#kopf-menue"); await page.waitForSelector("#schublade[open]"); await page.click("#schublade-einstellungen"); }
    await page.waitForSelector("#dialog-einstellungen[open]");
    await warte(350);
  };
  const angemeldetText = async (page) => (await page.locator(geraet === "laptop" ? "#seiten-angemeldet" : "#einstellungen-abmelden-text").innerText().catch(() => "")).replace(/\s+/g, " ");
  // Bilder nur für eine Auswahl (das Repo ist öffentlich und soll schlank bleiben); PULS_ALLE_BILDER=1 für alle
  const mitBild = process.env.PULS_ALLE_BILDER === "1" || (motor === "chromium" && geraet !== "schmal") || (motor === "webkit" && geraet === "handy" && schema === "light");
  const bild = async (page, name) => (mitBild ? page.screenshot({ path: fileURLToPath(new URL(`${motor}-${geraet}-${schema}-${name}.png`, BILDER)) }) : null);

  // 1 Schalter aus
  let s = await server({});
  try {
    const { ctx, page } = await neueSeite();
    await page.goto(`${s.basis}/#/`);
    await page.waitForSelector("#ansicht-zugang:not([hidden])");
    pruefe(await page.locator("#zugang-eigener").isHidden(), `${tag} 1: Schalter aus – kein Hinweis auf eigene Codes`);
    await anmelden(page, s.basis, "test");
    await page.waitForSelector("#ansicht-chat:not([hidden])");
    await einstellungen(page);
    pruefe(await page.locator("#einstellungen-zugaenge").isHidden() && await page.locator("#einstellungen-konto-folgt").isVisible() && await page.locator("#seiten-angemeldet").isHidden(), `${tag} 1: Schalter aus – keine Zugänge, „Benutzerkonto – Folgt“ wie bisher`);
    await ctx.close();
  } finally { s.stopp(); }

  // 2–6 Schalter an
  s = await server({ PULS_ZUGAENGE: "1" });
  let philippCode = ""; let annaCode = "";
  try {
    const { ctx, page } = await neueSeite();
    await page.goto(`${s.basis}/#/`);
    await page.waitForSelector("#ansicht-zugang:not([hidden])");
    pruefe(await page.locator("#zugang-eigener").isVisible(), `${tag} 2: Anmeldung nennt den eigenen Code`);
    await bild(page, "1-anmeldung");
    await anmelden(page, s.basis, "test");
    // wie tests/bewegung.mjs: erst zählen, wenn die Startseite aufgebaut ist (ihr Erscheinen prüft bewegung.mjs)
    await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
    await warte(800);
    await page.evaluate(() => { window.__ploppt = []; });
    await einstellungen(page);
    await page.waitForSelector("#einstellungen-zugaenge:not([hidden])");
    await ploppt(page, "2: Einstellungen mit Zugängen auf");
    const t2 = (await page.locator("#einstellungen-zugaenge").innerText()).replace(/\s+/g, " ");
    pruefe(/Noch hat niemand einen eigenen Zugang/.test(t2) && /Inhaber-Zugang anlegen/.test(t2) && await page.locator("#zugang-rolle").isHidden(), `${tag} 2: Ersteinrichtung erklärt, Rolle fest „Inhaber“`);
    pruefe(/gemeinsamen Code/.test(await page.locator("#einstellungen-abmelden-text").innerText()), `${tag} 2: „Angemeldet mit dem gemeinsamen Code“`);
    await page.locator("#zugang-name").scrollIntoViewIfNeeded();
    await page.fill("#zugang-name", "Philipp");
    await page.press("#zugang-name", "Enter");
    await page.waitForSelector("#zugang-neu:not([hidden]) .zugang-code");
    await ploppt(page, "2: neuer Code erscheint");
    philippCode = (await page.locator("#zugang-code-neu").innerText()).trim();
    pruefe(/^[1-9][0-9]{3} [0-9]{4}$/.test(philippCode) && await page.locator("#dialog-einstellungen[open]").count() === 1, `${tag} 2: Enter legt an, Dialog bleibt offen, Code „${philippCode.replace(/[0-9]/g, "#")}“`);
    pruefe(/nur jetzt sichtbar/.test(await page.locator("#zugang-neu").innerText()), `${tag} 2: „nur jetzt sichtbar“`);
    await page.locator("#zugang-neu").scrollIntoViewIfNeeded();
    await bild(page, "2-erster-code");
    await page.click('[data-zugang="als-anmelden"]');
    await page.waitForFunction(() => /Philipp/.test(document.querySelector("#einstellungen-abmelden-text").textContent));
    await page.waitForSelector(".zugang-zeile");
    await ploppt(page, "2: als Philipp angemeldet, Liste erscheint");
    const eigene = (await page.locator(".zugang-zeile").first().innerText()).replace(/\s+/g, " ");
    pruefe(/Philipp \(du\)/.test(eigene) && /jetzt angemeldet/.test(eigene) && !/noch nie/.test(eigene), `${tag} 2: eigene Zeile „jetzt angemeldet“ (${eigene})`);
    pruefe(/Angemeldet als Philipp \(Inhaber\)/.test(await page.locator("#einstellungen-abmelden-text").innerText()), `${tag} 2: „Angemeldet als Philipp (Inhaber)“`);
    const zeile = (await page.locator(".zugang-zeile").first().innerText()).replace(/\s+/g, " ");
    pruefe(/Philipp \(du\)/.test(zeile) && !/Sperren/.test(zeile), `${tag} 2: Liste: „Philipp (du)“ ohne „Sperren“`);

    // 3 Anna anlegen, Fehler, sperren, entsperren, neuer Code
    pruefe(await page.locator("#zugang-rolle").isVisible(), `${tag} 3: jetzt mit Rolle Team/Inhaber`);
    await page.click("#zugang-anlegen-knopf");
    pruefe(/mindestens 2 Zeichen/.test(await page.locator("#zugang-anlegen-fehler").innerText()), `${tag} 3: leerer Name → klarer Satz`);
    await page.fill("#zugang-name", "Anna");
    await page.click("#zugang-anlegen-knopf");
    await page.waitForFunction(() => /Anna/.test(document.querySelector("#zugang-neu").textContent));
    annaCode = (await page.locator("#zugang-code-neu").innerText()).trim();
    pruefe(/^[1-9][0-9]{3} [0-9]{4}$/.test(annaCode) && annaCode !== philippCode && await page.locator('[data-zugang="als-anmelden"]').count() === 0, `${tag} 3: Annas Code, kein „hier anmelden“ (das ist nicht Philipps Code)`);
    await ploppt(page, "3: Anna dazu");
    await page.click('[data-zugang="erledigt"]');
    await warte(250);
    pruefe(await page.locator("#zugang-neu").isHidden(), `${tag} 3: „Erledigt“ – der Code ist weg`);
    await page.fill("#zugang-name", "anna");
    await page.click("#zugang-anlegen-knopf");
    await page.waitForSelector("#zugang-anlegen-fehler:not([hidden])");
    pruefe(/schon einen Zugang/.test(await page.locator("#zugang-anlegen-fehler").innerText()), `${tag} 3: doppelter Name → klarer Satz`);
    await page.fill("#zugang-name", "");
    const anna = page.locator(".zugang-zeile", { hasText: "Anna" });
    await anna.locator('[data-zugang="sperren"]').click();
    await page.waitForFunction(() => [...document.querySelectorAll(".zugang-zeile")].some((z) => /gesperrt/.test(z.textContent) && z.querySelector('[data-zugang="entsperren"]')));
    await ploppt(page, "3: Anna gesperrt");
    pruefe(await api(s.basis, "/api/ich", annaCode).then((r) => r.status === 401), `${tag} 3: gesperrt – Annas Code gilt nicht mehr`);
    await bild(page, "3-liste-gesperrt");
    await anna.locator('[data-zugang="entsperren"]').click();
    await page.waitForFunction(() => [...document.querySelectorAll(".zugang-zeile")].some((z) => /Anna/.test(z.textContent) && z.querySelector('[data-zugang="sperren"]')));
    await anna.locator('[data-zugang="neuer-code"]').click();
    await page.waitForSelector("#zugang-neu:not([hidden])");
    const annaNeu = (await page.locator("#zugang-code-neu").innerText()).trim();
    pruefe(annaNeu !== annaCode && (await api(s.basis, "/api/ich", annaCode)).status === 401 && (await api(s.basis, "/api/ich", annaNeu)).status === 200, `${tag} 3: neuer Code – der alte gilt nicht mehr, der neue schon`);
    annaCode = annaNeu;
    await page.click('[data-zugang="erledigt"]');
    await page.keyboard.press("Escape");
    if (geraet === "laptop") pruefe(/Angemeldet als Philipp/.test(await angemeldetText(page)), `${tag} 3: Seitenleiste „Angemeldet als Philipp“`);
    await ctx.close();

    // 4 Anna
    const a = await neueSeite();
    await anmelden(a.page, s.basis, annaCode.replace(" ", " ")); // mit Leerzeichen, wie abgeschrieben
    await a.page.waitForSelector("#ansicht-chat:not([hidden])");
    await einstellungen(a.page);
    await a.page.waitForFunction(() => /Anna/.test(document.querySelector("#einstellungen-abmelden-text").textContent));
    pruefe(/Angemeldet als Anna \(Team\)/.test(await a.page.locator("#einstellungen-abmelden-text").innerText()) && await a.page.locator("#einstellungen-zugaenge").isHidden(), `${tag} 4: „Angemeldet als Anna (Team)“, keine Verwaltung`);
    await bild(a.page, "4-anna-einstellungen");
    await a.page.keyboard.press("Escape");
    const pat = await api(s.basis, "/api/patienten", annaCode);
    const tp = pat.d.patienten[0];
    const notiz = await api(s.basis, "/api/notizen", annaCode, { methode: "POST", body: { patient_id: tp.id, rohtext: "Knie rechts, Flexion 95 Grad.", strukturiert: { befund: ["Flexion Knie rechts 95°"] } } });
    await api(s.basis, `/api/notizen/${notiz.d.notiz.id}`, philippCode.replace(" ", ""), { methode: "PATCH", body: { strukturiert: { befund: ["Flexion Knie rechts 100°"] } } });
    await a.page.goto(`${s.basis}/#/notizen/p/${tp.id}`);
    await a.page.waitForSelector(".notiz-karte-kopf", { timeout: 15000 });
    const kopf = (await a.page.locator(".notiz-karte-kopf").first().innerText()).replace(/\s+/g, " ");
    pruefe(/bearbeitet von Philipp/.test(kopf), `${tag} 4: Notiz-Liste „bearbeitet von Philipp“ (${kopf})`);
    // die Schublade war noch offen (Einstellungen über ☰) – der Adresswechsel muss sie schließen
    pruefe(await a.page.waitForFunction(() => !document.getElementById("schublade").open, null, { timeout: 3000 }).then(() => true, () => false), `${tag} 4: Adresswechsel schließt die Schublade`);
    await a.page.locator(".notiz-karte").first().click();
    await a.page.waitForSelector(".leser-zeit");
    const zeit = (await a.page.locator(".leser-zeit").innerText()).replace(/\s+/g, " ");
    pruefe(/erfasst von Anna/.test(zeit) && /bearbeitet .* von Philipp/.test(zeit), `${tag} 4: Notiz „erfasst von Anna · bearbeitet … von Philipp“`);
    await bild(a.page, "4-notiz-von");
    // Brain: Anna ändert einen Eintrag (über die Schnittstelle der Oberfläche), die Ansicht zeigt es
    const b = await api(s.basis, "/api/brain", annaCode);
    const k = b.d.knoten.find((x) => x.id === "s-kontakt") || b.d.knoten[0];
    const geaendert = await api(s.basis, `/api/brain/knoten/${k.id}`, annaCode, { methode: "PUT", body: { knoten: { ...k, inhalt: `${k.inhalt}\n\n(geprüft im Test)`, geaendert: Date.now() }, erwartet: k.rev, version: { zeit: Date.now(), grund: "bearbeitet", art: k.art, titel: k.titel, inhalt: k.inhalt, tags: k.tags, status: k.status, quelle: k.quelle } } });
    pruefe(geaendert.status === 200 && geaendert.d.knoten.geaendertVon === "Anna", `${tag} 4: Brain-Änderung gespeichert „von Anna“`);
    await a.page.goto(`${s.basis}/#/brain`);
    await a.page.reload(); // die Änderung kam von außen (Schnittstelle) – frisch laden
    await a.page.locator(`a[href="#/brain/${k.id}"]`).first().click({ timeout: 15000 });
    // „Zuletzt geändert“ steht in den aufklappbaren Angaben zum Eintrag
    await a.page.waitForFunction(() => [...document.querySelectorAll("dt")].some((d) => d.textContent === "Zuletzt geändert"), null, { timeout: 15000 });
    const det = await a.page.evaluate(() => { const d = [...document.querySelectorAll("dt")].find((x) => x.textContent === "Zuletzt geändert"); const z = d.closest("details"); if (z) z.open = true; return d.nextElementSibling.textContent; });
    pruefe(/von Anna/.test(det), `${tag} 4: Brain-Detail „Zuletzt geändert … von Anna“ (${det.trim()})`);
    await bild(a.page, "4-brain-von");

    // 5 Philipp sperrt Anna – Annas offene Seite merkt es beim nächsten Schritt
    const id = (await api(s.basis, "/api/zugaenge", philippCode)).d.zugaenge.find((x) => x.name === "Anna").id;
    await api(s.basis, `/api/zugaenge/${id}`, philippCode, { methode: "PATCH", body: { gesperrt: true } });
    await a.page.goto(`${s.basis}/#/notizen`);
    await a.page.waitForSelector("#ansicht-zugang:not([hidden])", { timeout: 15000 });
    pruefe(/gesperrt/.test(await a.page.locator("#zugang-fehler").innerText()), `${tag} 5: gesperrt – Anna landet bei der Anmeldung mit „gesperrt“`);
    await bild(a.page, "5-gesperrt");
    await a.ctx.close();

    // 6 gemeinsamer Code: gilt weiter, verwaltet aber nichts mehr
    const g = await neueSeite();
    await anmelden(g.page, s.basis, "test");
    await g.page.waitForSelector("#ansicht-chat:not([hidden])");
    await einstellungen(g.page);
    await warte(400);
    pruefe(/gemeinsamen Code/.test(await g.page.locator("#einstellungen-abmelden-text").innerText()) && await g.page.locator("#einstellungen-zugaenge").isHidden(), `${tag} 6: gemeinsamer Code gilt weiter – ohne Verwaltung`);
    await g.ctx.close();
  } finally { s.stopp(); }

  // 6b gemeinsamer Code abgeschaltet
  s = await server({ PULS_ZUGAENGE: "1", PULS_GEMEINSAMER_CODE: "aus" });
  try {
    const p = await api(s.basis, "/api/zugaenge", "test", { methode: "POST", body: { name: "Philipp", rolle: "inhaber" } });
    const { ctx, page } = await neueSeite();
    await anmelden(page, s.basis, "test");
    await page.waitForSelector("#zugang-fehler:not([hidden])");
    pruefe(/gilt nicht mehr/.test(await page.locator("#zugang-fehler").innerText()), `${tag} 6: gemeinsamer Code abgeschaltet → „gilt nicht mehr … eigenen Code“`);
    await page.fill("#zugang-code", p.d.code);
    await page.click("#zugang-weiter");
    await page.waitForSelector("#ansicht-chat:not([hidden])");
    pruefe(true, `${tag} 6: mit dem eigenen Code geht es`);
    await ctx.close();
  } finally { s.stopp(); }
}

for (const motor of MOTOREN) {
  const browser = schonGesehen(await pw[motor].launch(), { tempo: true });
  for (const geraet of GERAETE) for (const schema of SCHEMAS) {
    try { await lauf(browser, motor, geraet, schema); } catch (e) { pruefe(false, `${motor} ${geraet} ${schema}: abgebrochen – ${e.message.split("\n")[0]}`); }
  }
  await browser.close();
}
console.log(`\n${n - fehler.length}/${n} grün${fehler.length ? `, ${fehler.length} rot:\n  ${fehler.join("\n  ")}` : ""}`);
process.exit(fehler.length ? 1 : 0);
