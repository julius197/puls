// v2.10 – „Nichts ploppt“: Alles, was in den Abläufen erscheint oder verschwindet, kommt weich (Animation oder Übergang
// auf dem Element oder einem Vorfahren im neuen Teilbaum). Ein MutationObserver merkt sich jedes neu eingefügte, sichtbare
// Element (ab 24 × 16 px) und jedes sichtbar entfernte; dazu Wechsel von hidden. Geprüft wird beim Einfügen bzw. im
// nächsten Bild: läuft dort eine Animation/ein Übergang (getAnimations), oder hat das Element eine Einblend-Animation?
// Ausnahmen: Inhalte INNERHALB einer Karte, die gerade an Ort und Stelle neu gezeichnet wird (Text tauscht sich, der Rahmen
// bleibt stehen) – sie zählen nur, wenn sich dabei die Höhe der Karte sprunghaft ändert (> 24 px ohne Übergang).
// Abläufe (Demo, Chromium + WebKit, Handy 390 + Laptop 1440): Start, Schnellaktion Rezept → „Von Hand eintragen“, Bericht
// TP-04 → „Belege zeigen“/„ausblenden“, Toast (Text kopieren), Einstellungen auf/zu, Schublade auf/zu (Handy), Akte →
// Dialog „Von Hand“ auf/zu. Dazu: „Bewegung reduzieren“ – dann keine Bewegung über 150 ms.
// Aufruf: PLAYWRIGHT_MODUL=… node tests/bewegung.mjs [basis-url]
import { zielPruefen } from "./ziel.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const [, , basis = "http://localhost:8788"] = process.argv;
if (/puls\.automatilabs\.de|workers\.dev/.test(basis)) { console.error("Nur lokal."); process.exit(2); }
await zielPruefen(basis, { live: false });
const liste = (name, standard) => (process.env[name] || standard).split(",").map((s) => s.trim()).filter(Boolean);
const MOTOREN = liste("PULS_MOTOREN", "chromium,webkit");
const GERAETE = liste("PULS_GERAETE", "handy,laptop");
const fehler = []; let n = 0;
const pruefe = (ok, t) => { n++; if (!ok) { fehler.push(t); console.log(`✗ ${t}`); } else console.log(`✓ ${t}`); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

function waechter() {
  const w = window;
  w.__ploppt = [];
  const gross = (el) => { const r = el.getBoundingClientRect(); return r.width >= 24 && r.height >= 16 && r.bottom > 0 && r.top < innerHeight; };
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.classList.length ? `.${[...el.classList].slice(0, 3).join(".")}` : ""}${el.dataset && el.dataset.aktion ? `[${el.dataset.aktion}]` : ""}`;
  // Höhe des ersetzten Knotens merken (replaceWith) – so lässt sich ein Sprung beim Neuzeichnen an Ort und Stelle messen
  const ersetzen = Element.prototype.replaceWith;
  Element.prototype.replaceWith = function (...neu) {
    const h = this.isConnected ? this.getBoundingClientRect().height : -1;
    for (const x of neu) if (x && x.nodeType === 1) x.__altHoehe = h;
    return ersetzen.apply(this, neu);
  };
  const weich = (el, bis) => {
    if (el.getAnimations && el.getAnimations({ subtree: true }).some((a) => a.playState === "running" || a.playState === "pending")) return true;
    for (let x = el; x && x !== bis; x = x.parentElement) {
      if (x.getAnimations && x.getAnimations().some((a) => a.playState === "running" || a.playState === "pending")) return true;
      const cs = getComputedStyle(x);
      if (cs.animationName && cs.animationName !== "none" && parseFloat(cs.animationDuration) > 0) return true;
    }
    return false;
  };
  const beobachter = new MutationObserver((liste) => {
    // nur umgehängt (z. B. #toasts in den offenen Dialog und zurück): war schon sichtbar, erscheint nicht neu
    const umgehaengt = new Set(liste.flatMap((m) => [...m.removedNodes]));
    for (const m of liste) {
      if (m.type === "childList") {
        for (const k of m.addedNodes) {
          if (k.nodeType !== 1 || umgehaengt.has(k) || k.closest("svg") || k.matches("script, style, link, template, svg *")) continue;
          requestAnimationFrame(() => {
            if (!k.isConnected || !gross(k)) return;
            if (weich(k, null)) return;
            // an Ort und Stelle neu gezeichnet ohne Größensprung: ruhig, kein Ploppen
            if (typeof k.__altHoehe === "number" && k.__altHoehe >= 0 && Math.abs(k.getBoundingClientRect().height - k.__altHoehe) <= 24) return;
            if (typeof k.__altHoehe === "number" && k.__altHoehe >= 0) { w.__ploppt.push(`springt: ${name(k)} ${Math.round(k.__altHoehe)} → ${Math.round(k.getBoundingClientRect().height)} px`); return; }
            // an Ort und Stelle neu gezeichnet (z. B. Karte zeichnet sich neu): Rahmen bleibt, Inhalt tauscht – ok
            if (m.target.closest && m.target.closest(".karte, .nachricht-text, .akte, .liste, .bericht-kopf, .schublade-liste, .seiten-liste, #seiten-gespraeche, #seiten-patienten") && m.removedNodes.length) return;
            w.__ploppt.push(`rein: ${name(k)} in ${name(m.target)}`);
          });
        }
      } else if (m.type === "attributes" && m.attributeName === "hidden") {
        const el = m.target;
        if (el.hidden) continue;
        requestAnimationFrame(() => { if (el.isConnected && gross(el) && !weich(el, null)) w.__ploppt.push(`zeigt: ${name(el)}`); });
      }
    }
  });
  addEventListener("DOMContentLoaded", () => beobachter.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }));
  try { Object.defineProperty(w, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {} }, configurable: true }); } catch { /* egal */ }
}

async function lauf(browser, motor, geraet) {
  const handy = geraet === "handy";
  const ctx = await browser.newContext({ viewport: handy ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: handy && motor === "chromium", hasTouch: handy, acceptDownloads: true, permissions: motor === "chromium" ? ["clipboard-read", "clipboard-write"] : [] });
  await ctx.addInitScript(waechter);
  const page = await ctx.newPage();
  const tag = `${motor}/${geraet}`;
  const ploppt = async (schritt) => {
    await warte(550); // länger als jede Bewegung – und als ein Doppeltipp (zweimal dieselbe Stelle binnen 500 ms zählt einmal)
    const l = await page.evaluate(() => window.__ploppt.splice(0));
    pruefe(l.length === 0, `${tag} ${schritt}: weich${l.length ? ` – ploppt: ${[...new Set(l)].join("; ")}` : ""}`);
  };
  try {
    await page.goto(`${basis}/?demo=1#/`);
    await page.waitForSelector("#ansicht-chat:not([hidden]) .vorschlag", { timeout: 20000 });
    await warte(800);
    await page.evaluate(() => { window.__ploppt = []; });
    await page.click('.vorschlag[data-schnell="rezept"]');
    await page.waitForSelector(".rezept-start");
    await ploppt("Rezept-Start erscheint");
    await page.locator('[data-aktion="rezept-hand"]').last().click();
    await page.waitForSelector(".karte-rezept");
    await ploppt("„Von Hand eintragen“ → Rezept-Karte");
    await page.locator('#chips-leiste [data-schnell="bericht"]').click();
    await page.locator('[data-aktion="waehle"]:has-text("TP-04")').last().click();
    await page.waitForSelector(".karte-bericht", { timeout: 20000 });
    await ploppt("Bericht erscheint");
    await page.locator('.karte-bericht [data-aktion="bericht-belege"]').last().click();
    await ploppt("„Belege zeigen“");
    await page.locator('.karte-bericht [data-aktion="bericht-belege"]').last().click();
    await ploppt("„Belege ausblenden“");
    await page.locator('.karte-bericht [data-aktion="bericht-kopieren"]').last().click();
    await ploppt("Toast „kopiert“");
    if (handy) { await page.click("#kopf-menue"); await page.waitForSelector("#schublade[open]"); await ploppt("Schublade auf"); await page.click("#schublade-einstellungen"); }
    else await page.click("#seite-einstellungen");
    await page.waitForSelector("#dialog-einstellungen[open]");
    await ploppt("Einstellungen auf");
    await page.keyboard.press("Escape");
    await warte(400);
    if (handy) { await page.keyboard.press("Escape"); await warte(400); }
    await ploppt("Einstellungen/Schublade zu");
    // reduzierte Bewegung: nichts bewegt sich länger als 150 ms
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator('#chips-leiste [data-schnell="rezept"]').click();
    await page.waitForSelector(".rezept-start");
    const lang = await page.evaluate(() => document.getAnimations().filter((a) => { const t = a.effect && a.effect.getTiming(); return t && (t.iterations === Infinity || Number(t.duration) > 150); }).map((a) => `${a.animationName || a.transitionProperty || "?"} ${a.effect.getTiming().duration}`));
    pruefe(lang.length === 0, `${tag} „Bewegung reduzieren“: nichts länger als 150 ms (${lang.join(", ")})`);
  } finally { await ctx.close(); }
}

for (const motor of MOTOREN) {
  const browser = await pw[motor].launch();
  try { for (const g of GERAETE) await lauf(browser, motor, g); } finally { await browser.close(); }
}
console.log(`\n${n - fehler.length}/${n} grün${fehler.length ? `, ${fehler.length} rot:\n  ${fehler.join("\n  ")}` : ""}`);
process.exit(fehler.length ? 1 : 0);
