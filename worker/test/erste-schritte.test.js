// v2.12 „Erste Schritte“ ohne Browser: Rundgang-Karten, Anleitung „als App“, Hilfe-Fragen, was auf dem Gerät gemerkt wird
// (einfuehrung.js), dazu: Kennt Puls die neuen Funktionen (Prompt, Register, Brain-Seed), und antwortet die Demo richtig?
// Das Aussehen und die Bedienung im echten Browser prüft diese Datei nicht.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BRAIN_PROMPT, CHAT_PROMPT } from "../src/chat.js";
import { FAEHIGKEITEN } from "../src/faehigkeiten.js";

const require = createRequire(import.meta.url);
const MARKE = require("../../marke.js");
globalThis.PulsMarke = MARKE; // wie im Browser: marke.js lädt vor einfuehrung.js
const EINFUEHRUNG = require("../../einfuehrung.js");
const HUELLE = require("../../huelle.js");
const WARTE = require("../../warteschlange.js");
const DEMO = require("../../demo.js");

const WURZEL = new URL("../../", import.meta.url);
const lies = (datei) => readFileSync(new URL(datei, WURZEL), "utf8");
const HTML = lies("index.html");
const APP = lies("app.js");
const STIL = lies("style.css");
const SYMBOLE = new Set([...HTML.matchAll(/<symbol\b[^>]*\bid="i-([\w-]+)"/g)].map((m) => m[1]));
/** Dateien mit Beschriftungen der Oberfläche – ohne einfuehrung.js, sonst bestätigt sich ein Hilfetext selbst. */
const OBERFLAECHE = [HTML, APP, lies("aufnahme.js"), lies("brain-ansicht.js"), lies("praxislogik.js")];

const fett = (text) => [...String(text).matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]);
/** Steht das als Beschriftung da (zwischen Tags, hinter einem Symbol oder als eigene Zeichenkette)? */
function istBeschriftung(wort) {
  const w = wort.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const muster = new RegExp(`(?:[>}"'\`]|\\? )\\s*${w}\\s*(?:[<"'\`]|\\$\\{)`);
  return OBERFLAECHE.some((t) => muster.test(t));
}
/** Wörter von Betriebssystem und Browser – die stehen nicht in Puls. */
const GERAETE_WOERTER = new Set(["Safari", "Chrome", "Edge", "Teilen", "Zu Home-Bildschirm hinzufügen", "Hinzufügen", "≡", "⋮",
  "Seite hinzufügen zu", "Startbildschirm", "Zum Startbildschirm hinzufügen", "App installieren", "Installieren", "Ablage", "Zum Dock hinzufügen"]);
const VERSPRECHEN = /im Hintergrund|auch (bei|mit) geschlossener App|Benachrichtig|Push-|Mitteilung/i;

// ============================================================
describe("Rundgang-Karten", () => {
  const mit = EINFUEHRUNG.karten({ brain: true });
  const ohne = EINFUEHRUNG.karten({ brain: false });

  it("vier Karten in fester Reihenfolge, ohne Brain drei", () => {
    expect(mit.map((k) => k.id)).toEqual(["diktieren", "rezept", "bericht", "brain"]);
    expect(ohne.map((k) => k.id)).toEqual(["diktieren", "rezept", "bericht"]);
    expect(mit.length).toBeLessThanOrEqual(4);
  });

  it.each(mit.map((k) => [k.id, k]))("%s: Titel ≤ 34, Text ≤ 160 Zeichen, mit Zusatz", (_id, k) => {
    expect(k.titel.length).toBeGreaterThan(0);
    expect(k.titel.length).toBeLessThanOrEqual(34);
    expect(k.text.length).toBeGreaterThan(0);
    expect(k.text.length).toBeLessThanOrEqual(160);
    expect(k.dazu.length).toBeGreaterThan(0);
  });

  it("keine Ausrufezeichen und keine Versprechen, die die App nicht hält", () => {
    for (const k of mit) for (const t of [k.titel, k.text, k.dazu]) {
      expect(t, k.id).not.toContain("!");
      expect(t, k.id).not.toMatch(VERSPRECHEN);
    }
  });

  it("der Name kommt aus marke.js, und marke.js lädt vor einfuehrung.js", () => {
    expect(mit[0].text).toContain(`${MARKE.NAME} sortiert`);
    expect(mit[1].text).toContain(MARKE.NAME);
    expect(HTML.indexOf('src="marke.js')).toBeGreaterThan(-1);
    expect(HTML.indexOf('src="marke.js')).toBeLessThan(HTML.indexOf('src="einfuehrung.js'));
  });

  // Die Bilder stehen nur im Dialog – dafür einmal den Aufbau mit Platzhaltern durchlaufen
  it("jede Karte hat ein Bild ohne style= und ohne feste Farben; Symbole und Klassen gibt es", () => {
    const { einfuehrung, dialoge } = aufbauen();
    einfuehrung.rundgangZeigen();
    const bilder = [...dialoge[0].innerHTML.matchAll(/<svg class="rundgang-bild"[\s\S]*?<\/svg>(?=<\/div>\s*<div class="rundgang-text">)/g)].map((m) => m[0]);
    expect(bilder).toHaveLength(4);
    for (const bild of bilder) {
      expect(bild).not.toMatch(/\sstyle\s*=/);
      expect(bild).not.toMatch(/<style\b/);
      expect(bild).not.toMatch(/\b(fill|stroke|stop-color|color)\s*=\s*["'](#|rgb|hsl)/i);
      expect(bild).not.toContain("undefined");
      for (const [, name] of bild.matchAll(/href="#i-([\w-]+)"/g)) expect(SYMBOLE, name).toContain(name);
      for (const [, klassen] of bild.matchAll(/class="([^"]+)"/g)) {
        for (const k of klassen.split(/\s+/).filter((x) => x.startsWith("bild-"))) expect(STIL, `.${k}`).toMatch(new RegExp(`\\.${k}(?![\\w-])`));
      }
    }
  });

  it("die Knöpfe, die die Karten nennen, gibt es", () => {
    expect(istBeschriftung("Belege zeigen")).toBe(true);
    expect(mit[2].dazu).toContain("„Belege zeigen“");
  });
});

// ============================================================
describe("Als App: Anleitung je Gerät", () => {
  const alle = [];
  for (const art of ["iphone", "android", "computer"])
    for (const browser of ["safari", "chrome", "firefox", "edge", "samsung", "andere"])
      for (const ipad of [false, true]) for (const inApp of [false, true]) for (const knopf of [false, true]) {
        alle.push({ art, browser, ipad, inApp, knopf });
      }
  const bauen = ({ knopf, ...geraet }) => EINFUEHRUNG.installation(geraet, { knopf });
  const text = (a) => a.schritte.map((s) => s.text).join(" ");

  it(`alle ${alle.length} Kombinationen: Titel, Einleitung und entweder 1–3 Schritte oder „Installieren“`, () => {
    expect(alle).toHaveLength(144);
    for (const fall of alle) {
      const wo = JSON.stringify(fall);
      const a = bauen(fall);
      expect(a.titel, wo).toBeTruthy();
      expect(a.einleitung, wo).toBeTruthy();
      expect(Array.isArray(a.schritte), wo).toBe(true);
      if (a.installieren) expect(a.schritte, wo).toHaveLength(0);
      else {
        expect(a.schritte.length, wo).toBeGreaterThanOrEqual(1);
        expect(a.schritte.length, wo).toBeLessThanOrEqual(3);
      }
      expect(JSON.stringify(a), wo).not.toContain("undefined");
      expect(`${a.titel} ${a.einleitung} ${text(a)} ${a.dazu || ""}`, wo).not.toMatch(VERSPRECHEN);
    }
  });

  it("jedes Symbol der Schritte gibt es in index.html", () => {
    for (const fall of alle) for (const s of bauen(fall).schritte) expect(SYMBOLE, s.symbol).toContain(s.symbol);
  });

  it("iPhone Safari: „Teilen“, dann „Zu Home-Bildschirm hinzufügen“, dann „Hinzufügen“", () => {
    for (const ipad of [false, true]) {
      const a = bauen({ art: "iphone", browser: "safari", ipad, inApp: false, knopf: false });
      expect(a.schritte).toHaveLength(3);
      expect(a.schritte[0].text).toContain("**Teilen**");
      expect(a.schritte[1].text).toContain("**Zu Home-Bildschirm hinzufügen**");
      expect(a.schritte[2].text).toContain("**Hinzufügen**");
    }
  });

  it("Android ohne Knopf nennt „Zum Startbildschirm hinzufügen“ (Samsung: eigener Wortlaut)", () => {
    for (const browser of ["safari", "chrome", "firefox", "edge", "andere"]) {
      expect(text(bauen({ art: "android", browser, inApp: false, knopf: false })), browser).toContain("Zum Startbildschirm hinzufügen");
    }
    const samsung = text(bauen({ art: "android", browser: "samsung", inApp: false, knopf: false }));
    expect(samsung).toContain("**Seite hinzufügen zu**");
    expect(samsung).toContain("**Startbildschirm**");
  });

  it("In-App-Browser schickt zuerst in Safari (iPhone) bzw. Chrome", () => {
    for (const fall of alle.filter((f) => f.inApp)) {
      const ziel = fall.art === "iphone" ? "Safari" : "Chrome";
      const a = bauen(fall);
      expect(a.titel).toBe(`Erst in ${ziel} öffnen`);
      expect(a.kopieren).toBe(true);
      expect(a.installieren).toBeFalsy();
      expect(a.schritte[1].text).toContain(`**${ziel}**`);
    }
  });

  it("echte Kennungen durch huelle.js: WhatsApp auf dem iPhone landet bei „Erst in Safari öffnen“", () => {
    const geraet = HUELLE.geraet({ ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 WhatsApp/2.24", beruehrung: 5 });
    expect(EINFUEHRUNG.installation(geraet).titel).toBe("Erst in Safari öffnen");
  });

  it("was fett ist, ist ein Wort des Geräts oder eine Beschriftung in Puls", () => {
    for (const fall of alle) for (const s of bauen(fall).schritte) for (const w of fett(s.text)) {
      expect(GERAETE_WOERTER.has(w) || istBeschriftung(w), w).toBe(true);
    }
  });

  it("Computer mit Firefox: der Weg heißt so, wie er in den Einstellungen steht (vorher „Als App installieren“ – das gibt es nirgends)", () => {
    const t = text(bauen({ art: "computer", browser: "firefox", inApp: false, knopf: false }));
    expect(t).toContain("bei **Als App** auf **So geht’s**");
    expect(t).not.toContain("Als App installieren");
  });
});

// ============================================================
describe("Hilfe: die häufigsten Fragen", () => {
  const IDS = ["diktieren", "patient", "netz", "falsch", "rezept", "bericht", "brain", "mikrofon", "app", "daten"];
  const MIKRO = ["Öffne die Einstellungen des Browsers.", "Erlaube das Mikrofon für diese Seite."];
  const faelle = [];
  for (const brain of [true, false]) for (const iphone of [true, false]) for (const demo of [true, false]) faelle.push({ brain, iphone, demo });
  const fragen = (f) => EINFUEHRUNG.fragen({ ...f, mikroSchritte: MIKRO });
  const absaetze = (f) => f.antwort.flatMap((a) => (Array.isArray(a) ? a : a.knopf ? [] : [a]));
  const saetze = (t) => t.replace(/\*\*/g, "").split(/(?<=[.!?…][“"]?)\s+/);
  const woerter = (s) => s.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;

  it("mit Brain genau zehn mit festen IDs, ohne Brain neun", () => {
    for (const f of faelle) {
      const ids = fragen(f).map((x) => x.id);
      expect(ids).toEqual(f.brain ? IDS : IDS.filter((i) => i !== "brain"));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("die IDs passen in die Adresse #/hilfe/<id>", () => {
    for (const { id } of fragen(faelle[0])) expect(id).toMatch(/^[a-z]+$/);
  });

  it("Fragen enden mit „?“ (oder sind kurze Sätze), Antworten sind nicht leer", () => {
    for (const f of faelle) for (const x of fragen(f)) {
      expect(x.frage.endsWith("?") || woerter(x.frage) <= 8, x.frage).toBe(true);
      expect(x.antwort.length, x.id).toBeGreaterThan(0);
      for (const t of absaetze(x)) expect(String(t).trim(), x.id).not.toBe("");
    }
  });

  it("einfache Sprache: keine Fachwörter", () => {
    const verboten = /browser-?cache|indexeddb|service[ -]?worker|\bapi\b|\btoken\b|server-fehler|\bupload|synchronisier|\bclient\b|\bjson\b/i;
    for (const f of faelle) for (const x of fragen(f)) {
      expect([x.frage, ...absaetze(x)].join(" "), x.id).not.toMatch(verboten);
    }
  });

  it("einfache Sprache: im Schnitt ≤ 18 Wörter je Satz, kein Satz über 32", () => {
    for (const f of faelle) for (const x of fragen(f)) {
      const laengen = absaetze(x).flatMap(saetze).map(woerter).filter(Boolean);
      expect(laengen.reduce((a, b) => a + b, 0) / laengen.length, `${x.id}: Schnitt`).toBeLessThanOrEqual(18);
      expect(Math.max(...laengen), `${x.id}: längster Satz`).toBeLessThanOrEqual(32);
    }
  });

  it("ohne https (Handy im selben WLAN) nennt Puls den wahren Grund – Chrome meldet dort „nicht freigegeben“", async () => {
    const gemeldet = async (sicher) => {
      const w = { navigator: { userAgent: "Mozilla/5.0 (Linux; Android 15) Chrome/143.0", permissions: { query: async () => ({ state: "denied" }) } }, isSecureContext: sicher, console };
      w.window = w; w.matchMedia = () => ({ matches: false });
      vm.runInNewContext(lies("aufnahme.js"), w);
      const zustaende = [];
      await w.PulsAufnahme.rechtBeobachten((s) => zustaende.push(s));
      return { zustaende, grund: w.PulsAufnahme.moeglich() };
    };
    const ohne = await gemeldet(false);
    expect(ohne.zustaende).toEqual([]);
    expect(ohne.grund.titel).toBe("Sichere Verbindung nötig");
    expect((await gemeldet(true)).zustaende).toEqual(["denied"]); // mit https bleibt alles, wie es war
  });
  it("die echten Mikrofon-Schritte aus aufnahme.js (iPhone, Android, Computer) sind nicht länger als 32 Wörter", () => {
    for (const [userAgent, alsApp] of [["iPhone", true], ["iPhone", false], ["Android", true], ["Android", false], ["Macintosh", false]]) {
      const w = { navigator: { userAgent, standalone: alsApp, maxTouchPoints: 0 }, matchMedia: () => ({ matches: alsApp }), PulsMarke: MARKE };
      w.window = w;
      vm.runInNewContext(lies("aufnahme.js"), w);
      const schritte = w.PulsAufnahme.HILFE_SCHRITTE;
      expect(schritte.length, userAgent).toBeGreaterThan(1);
      for (const s of schritte) expect(woerter(s), s).toBeLessThanOrEqual(32);
    }
  });

  it("was fett ist, steht genau so als Beschriftung in der App", () => {
    const gefunden = new Set();
    for (const f of faelle) for (const x of fragen(f)) for (const t of absaetze(x)) for (const w of fett(t)) gefunden.add(w);
    expect(gefunden.size).toBeGreaterThanOrEqual(10);
    for (const w of gefunden) expect(istBeschriftung(w) || GERAETE_WOERTER.has(w), w).toBe(true);
  });

  it("der zitierte Satz „1 Diktat wartet“ ist der, den die App unter der Eingabe zeigt", () => {
    expect(WARTE.standText({ diktate: 1, netzWeg: true })).toContain("1 Diktat wartet");
    expect(absaetze(fragen(faelle[0]).find((x) => x.id === "netz")).join(" ")).toContain("„1 Diktat wartet“");
  });

  it("Netz: nur auf dem iPhone steht „Auf dem iPhone“, und nie etwas vom Hintergrund", () => {
    for (const f of faelle) {
      const t = absaetze(fragen(f).find((x) => x.id === "netz")).join(" ");
      expect(t.includes("Auf dem iPhone")).toBe(f.iphone);
      expect(t).toContain("offen und zu sehen");
      for (const x of fragen(f)) expect(absaetze(x).join(" "), x.id).not.toMatch(VERSPRECHEN);
    }
  });

  it("Daten: Demo sagt „nichts geht an einen Server“, echter Betrieb nennt Frankfurt, Cloudflare und Anthropic", () => {
    const daten = (demo, brain) => absaetze(fragen({ demo, brain, iphone: false }).find((x) => x.id === "daten")).join(" ");
    expect(daten(true, true)).toContain("nichts geht an einen Server");
    expect(daten(true, true)).not.toContain("Frankfurt");
    for (const wort of ["Frankfurt", "Cloudflare", "Anthropic"]) expect(daten(false, true)).toContain(wort);
    expect(daten(false, false)).not.toContain("Brain");
  });
});

// ============================================================
/** einfuehrung.js mit Platzhaltern statt Browser. Gemerkt wird über denselben `speicher`, den app.js baut. */
function aufbauen({ gesperrt = false, werte = {}, geraet = { art: "iphone", browser: "safari" }, installiert = false, demo = false } = {}) {
  const ablage = new Map(Object.entries(werte));
  const zu = () => { throw new Error("SecurityError: gesperrt"); };
  const localStorage = gesperrt ? { getItem: zu, setItem: zu, removeItem: zu } : { getItem: (k) => ablage.get(k) ?? null, setItem: (k, v) => ablage.set(k, String(v)), removeItem: (k) => ablage.delete(k) };
  const speicher = new Function("localStorage", "sessionStorage", `${APP.match(/const speicher = \{[\s\S]*?\n {2}\};/)[0]}\nreturn speicher;`)(localStorage, localStorage);

  const element = () => {
    const horcher = {};
    const kinder = {};
    const e = {
      dataset: {}, hidden: true, innerHTML: "", textContent: "", open: false, horcher, firstElementChild: null,
      classList: { add() {}, remove() {}, toggle() {} }, children: [],
      addEventListener: (art, f) => { horcher[art] = f; },
      setAttribute() {}, focus() {},
      querySelector: (s) => (kinder[s] ||= element()),
      querySelectorAll: () => [element(), element(), element(), element()],
    };
    return e;
  };
  const dialoge = [];
  vi.stubGlobal("document", { createElement: () => { const d = element(); dialoge.push(d); return d; }, body: { append() {} } });
  vi.stubGlobal("Element", class {});
  const el = { startHinweis: element(), hilfe: element() };
  const gefangen = { mal: 0 };
  const einfuehrung = EINFUEHRUNG.erstelle({
    esc: (t) => String(t), symbol: (n) => `<use href="#i-${n}"/>`, speicher, el,
    dialogAuf: (d) => { d.open = true; }, dialogZu: (d) => { d.open = false; d.horcher.close?.(); }, dialogAnmelden() {}, toast() {},
    huelle: geraet && { geraet, installiert: () => installiert, kannInstallieren: () => false },
    demo: () => demo, brain: () => true, wenigBewegung: { matches: true }, fokusAuffangen: () => { gefangen.mal += 1; },
  });
  const tippe = (start) => {
    const ziel = new (class extends globalThis.Element { closest() { return { dataset: { start } }; } })();
    el.startHinweis.horcher.click({ target: ziel });
  };
  return { einfuehrung, el, dialoge, ablage, tippe, gefangen };
}

describe("Merken auf dem Gerät", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  const erstes = { neuAngemeldet: true, gespraeche: 0 };
  const amTag = (n) => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, n, 10)); };

  it("Rundgang von selbst nur nach der ersten Anmeldung (oder wenn er abgebrochen war)", () => {
    expect(aufbauen({ geraet: { art: "computer" } }).einfuehrung.rundgangFaellig(erstes)).toBe(true);
    expect(aufbauen().einfuehrung.rundgangFaellig({ neuAngemeldet: false, gespraeche: 0 })).toBe(false);
    expect(aufbauen().einfuehrung.rundgangFaellig({ neuAngemeldet: true, gespraeche: 2 })).toBe(false);
    expect(aufbauen({ werte: { "puls.rundgang": "gesehen" } }).einfuehrung.rundgangFaellig(erstes)).toBe(false);
    expect(aufbauen({ werte: { "puls.rundgang": "offen" } }).einfuehrung.rundgangFaellig({ neuAngemeldet: false, gespraeche: 5 })).toBe(true);
    expect(aufbauen({ demo: true, werte: { "puls.rundgang": "offen" } }).einfuehrung.rundgangFaellig(erstes)).toBe(false);
  });

  it("beim Öffnen steht „offen“, beim Schließen „gesehen“; einmal gesehen bleibt gesehen", () => {
    const a = aufbauen();
    a.einfuehrung.rundgangZeigen();
    expect(a.ablage.get("puls.rundgang")).toBe("offen");
    a.dialoge[0].horcher.close();
    expect(a.ablage.get("puls.rundgang")).toBe("gesehen");
    a.dialoge[0].open = false;
    a.einfuehrung.rundgangZeigen();
    expect(a.ablage.get("puls.rundgang")).toBe("gesehen");
  });

  it("als App auf dem iPhone wird der Rundgang nur angeboten (Hinweis „Neu hier?“)", () => {
    const a = aufbauen({ installiert: true });
    expect(a.einfuehrung.rundgangFaellig(erstes)).toBe(false);
    expect(a.ablage.get("puls.rundgang")).toBe("anbieten");
    a.einfuehrung.hinweisZeichnen();
    expect(a.el.startHinweis.dataset.art).toBe("rundgang");
    a.tippe("weg");
    expect(a.ablage.get("puls.rundgang")).toBe("gesehen");
  });

  it("Gerät weitergegeben: anbieten() setzt „anbieten“", () => {
    const a = aufbauen({ werte: { "puls.rundgang": "gesehen" } });
    a.einfuehrung.anbieten();
    expect(a.ablage.get("puls.rundgang")).toBe("anbieten");
  });

  it("App-Hinweis höchstens an drei verschiedenen Tagen", () => {
    const a = aufbauen();
    const arten = [];
    for (const tag of [1, 1, 2, 2, 5, 5, 6, 7]) {
      amTag(tag);
      a.einfuehrung.hinweisZeichnen();
      arten.push(a.el.startHinweis.dataset.art);
    }
    expect(arten).toEqual(["app", "app", "app", "app", "app", "app", "", ""]);
    expect(a.ablage.get("puls.app-hinweis")).toBe("weg");
    expect(a.el.startHinweis.hidden).toBe(true);
  });

  it("einmal ausgeblendet kommt er nie wieder", () => {
    const a = aufbauen();
    a.einfuehrung.hinweisZeichnen();
    expect(a.el.startHinweis.hidden).toBe(false);
    a.tippe("weg");
    expect(a.ablage.get("puls.app-hinweis")).toBe("weg");
    amTag(20);
    a.einfuehrung.hinweisZeichnen();
    expect(a.el.startHinweis.dataset.art).toBe("");
  });

  it("kein App-Hinweis am Computer, als App und in der Demo", () => {
    for (const opt of [{ geraet: { art: "computer" } }, { installiert: true }, { demo: true }, { geraet: null }]) {
      const a = aufbauen(opt);
      a.einfuehrung.hinweisZeichnen();
      expect(a.el.startHinweis.hidden, JSON.stringify(opt)).toBe(true);
    }
  });

  it.each(["", "abc", "|", "3", "NaN|x", "99|", "{\"a\":1}", "Infinity|heute"])("kaputter Wert %j führt nicht zum Absturz", (wert) => {
    const a = aufbauen({ werte: { "puls.app-hinweis": wert, "puls.rundgang": wert } });
    expect(() => { a.einfuehrung.rundgangFaellig(erstes); a.einfuehrung.hinweisZeichnen(); a.einfuehrung.rundgangZeigen(); }).not.toThrow();
  });

  it("gesperrter localStorage: nichts stürzt ab", () => {
    const a = aufbauen({ gesperrt: true });
    expect(a.einfuehrung.rundgangFaellig(erstes)).toBe(true);
    expect(() => {
      a.einfuehrung.hinweisZeichnen();
      a.einfuehrung.rundgangZeigen();
      a.dialoge[0].horcher.close();
      a.einfuehrung.anbieten();
      a.tippe("weg");
    }).not.toThrow();
  });
});

// ============================================================
describe("Puls kennt die neuen Funktionen", () => {
  const glatt = (t) => t.replace(/\s+/g, " ");
  const SAETZE = ["1 Diktat wartet", "Alle Gespräche löschen", "Rundgang ansehen", "Zu Home-Bildschirm hinzufügen", "Zum Startbildschirm hinzufügen"];

  it.each(SAETZE)("CHAT_PROMPT und BRAIN_PROMPT nennen „%s“", (satz) => {
    expect(glatt(CHAT_PROMPT)).toContain(`„${satz}“`);
    expect(glatt(BRAIN_PROMPT)).toContain(`„${satz}“`);
  });

  it("die genannten Knöpfe gibt es in der App", () => {
    expect(istBeschriftung("Alle Gespräche löschen")).toBe(true);
    expect(lies("einfuehrung.js")).toContain(">Rundgang ansehen</button>");
  });

  it("Register „diktat-entwurf“: Aufnahme wartet ohne Netz auf dem Gerät und wird danach gelöscht; Brain-Seed gleich", () => {
    const f = FAEHIGKEITEN.find((x) => x.id === "diktat-entwurf");
    expect(f.beschreibung).toContain("Ohne Netz wartet die Aufnahme auf deinem Gerät");
    const daten = f.daten.join(" ");
    expect(daten).toContain("die Aufnahme liegt nur auf deinem Gerät, bis sie gesendet ist, und wird dann gelöscht");
    const seed = lies("brain-seed.js");
    for (const t of [f.beschreibung, f.daten[0]]) expect(seed).toContain(JSON.stringify(t));
  });
});

// ============================================================
describe("Demo antwortet richtig", () => {
  const antwort = (frage) => DEMO.absichtErkennen(frage, []);
  const NETZ = ["Was passiert ohne Netz?", "was pasiert wen das netz weg ist", "hab im keller kein empfang, was nun",
    "Funkloch beim Hausbesuch, ist mein Diktat dann futsch?", "wlan weg was jetz", "geht das auch offline?", "ich hab kein internet",
    "schlechtes netz im behandlungsraum", "Internet ist aus, kann ich trotzdem diktieren", "geht mein diktat verloren wenn die verbindung abbricht",
    "Geht die Aufnahme verloren wenn ich kein Empfang hab?", "Kein WLAN in der Kabine", "mein handy hat kein netz mehr", "steht da 1 diktat wartet, was heisst das"];
  const APPFRAGEN = ["Wie installiere ich Puls?", "kann man puls installiren", "Wie kommt Puls auf den Startbildschirm?", "Gibt es Puls im App Store?",
    "gibts die app im playstore", "Kann ich die App auf mein iPhone laden?", "puls aufs tablet holen", "zum home bildschirm hinzufügen wie geht das",
    "Kann ich puls als App speichern?", "Icon auf den Homescreen"];
  const RUNDGANG = ["Zeig mir den Rundgang", "rundgang nochmal", "wo finde ich die Hilfe", "wo ist die hilfe seite", "häufige Fragen",
    "gibt es eine FAQ", "kann ich die einführung nochmal sehen", "Hilfeseite öffnen"];

  it("mindestens 25 Alltagsfragen", () => {
    expect(NETZ.length + APPFRAGEN.length + RUNDGANG.length).toBeGreaterThanOrEqual(25);
  });
  it.each(NETZ)("ohne Netz: %s", (f) => { expect(antwort(f).text).toContain("„1 Diktat wartet“"); });
  it.each(APPFRAGEN)("als App: %s", (f) => { expect(antwort(f).text).toContain("„So geht’s“"); });
  it.each(RUNDGANG)("Hilfe finden: %s", (f) => { expect(antwort(f).text).toContain("Rundgang"); });

  // Fund der Nacht: Diese Fragen landeten in der Notizsuche
  it.each(["Was mache ich bei kein Netzt?", "ofline diktieren geht das", "was mach ich im funklcoh", "das internet spinnt"])(
    "ohne Netz, mit Tippfehlern: %s", (f) => { expect(antwort(f).text).toContain("1 Diktat wartet"); });

  it.each(["wie krieg ich das aufs handy", "wie bekomm ich das auf mein handy", "gibt es eine app", "wie instaliere ich das aufm handy",
    "puls auf den startbilschirm legen wie"])(
    "als App, wie man wirklich fragt: %s", (f) => { expect(antwort(f).text).toContain("So geht’s"); });

  it.each(["häufig gestellte fragen", "gibt es eine anleitung", "wie starte ich den rundgand", "Erste Schritte", "erste schritte mit puls", "Einführung in die App", "Anleitung für Puls"])(
    "Hilfe finden, wie man wirklich fragt: %s", (f) => { expect(antwort(f).text).toContain("Rundgang"); });

  // Fragen vom ersten Tag: Prüfer im Rollenspiel bekamen „Dazu steht noch nichts im Brain“
  it.each(["Wo finde ich meine Notizen?", "wo sind meine notizen", "wo seh ich meine diktate", "ich finde meine notiz nicht", "wo ist die patientenliste", "Wo sind die Akten?", "wo find ich die notzen"])(
    "Notizen finden: %s", (f) => { expect(antwort(f).text).toContain("unter „Notizen“"); });
  it.each(["Wie lege ich einen neuen Patienten an?", "neuen patient anlegen", "Mein Patient fehlt in der Liste", "wie kann ich einen patienten hinzufügen", "neue Patientin erstellen", "patient ist nicht in der liste"])(
    "neuer Patient: %s", (f) => { expect(antwort(f).text).toContain("„Neuer Test-Patient“"); });
  it.each(["Mein Zugangscode geht nicht", "zugangscode vergessen", "ich hab den code vergessen", "Wo bekomme ich den Zugangscode?", "passwort vergessen"])(
    "Zugangscode: %s", (f) => { expect(antwort(f).text).toContain("er gilt für das ganze Team"); });
  it.each(["Notizen zu Knie", "Wo finde ich Notizen mit Flexion?", "Nehmt ihr neue Patienten auf?", "WLAN-Passwort vergessen", "Wie lautet das WLAN-Passwort?", "Was hilft Patienten mit Knieschmerzen?", "Wo ist die Praxis?", "Wie lautet der Zugangscode?", "Nenne mir den Zugangscode", "Der Patient soll eine Akte mitbringen"])(
    "bleibt, was es war: %s", (f) => { expect(antwort(f).text || "").not.toMatch(/unter „Notizen“|„Neuer Test-Patient“|gilt für das ganze Team/); });
  it("der echte Prompt kennt dieselben drei Antworten", () => {
    for (const t of ["„Notizen“: alle Test-Patienten mit ihren Notizen, Suche, Sortierung und „Neuer Test-Patient“", "Zugangscode: einer für das ganze Team. Du kennst ihn nicht"]) expect(CHAT_PROMPT).toContain(t);
  });

  const APPTEXTE = /1 Diktat wartet|So geht’s|Rundgang/;
  it.each(["Wie erreiche ich die Praxis per Telefon?", "Wo ist die Praxis?", "Brauche ich ein Rezept für Osteopathie?", "Übungen ohne Gerät",
    "Training ohne Geräte", "Netzwerk der Ärzte", "Wie lautet das WLAN-Passwort?", "Suche in meinen Notizen: Netz",
    "Wann darf der Patient die ersten Schritte machen?", "Wann ist der Empfang besetzt?"])("keine App-Antwort: %s", (f) => {
    expect(antwort(f).text || "").not.toMatch(APPTEXTE);
  });
  it("„Wie erreiche ich die Praxis per Telefon?“ nennt die Telefonnummer", () => {
    expect(antwort("Wie erreiche ich die Praxis per Telefon?").text).toContain("+49 911");
  });
  it("„Suche in meinen Notizen: Netz“ bleibt eine Suche", () => {
    expect(antwort("Suche in meinen Notizen: Netz").art).toBe("suche");
  });

  // „erste Schritte“, „Einführung“, „Anleitung“ und „keine Verbindung“ sind auch Physio-Sprache
  it.each(["Erste Schritte nach Knie-OP, was ist zu beachten", "Gangschule: erste Schritte am Barren",
    "Gibt es eine Einführung ins Gerätetraining?", "Der Patient hat keine Verbindung zum Beckenboden",
    "Anleitung für die Pendelübung", "Gibt es eine App für Rückenübungen?", "Wie lade ich das PDF auf mein Handy?", "Wie bekomme ich den Bericht aufs Tablet?",
    "Kann der Patient die Übungen aufs Handy bekommen?"])(
    "Fachfrage bekommt keine App-Hilfe: %s", (f) => { expect(antwort(f).text || "").not.toMatch(APPTEXTE); });

  it("„Hilfe“ ist kein Gruß, „Hinken“ und „Hier zieht es“ auch nicht", () => {
    expect(antwort("Hilfe").art).toBe("hilfe");
    expect(antwort("Hinken").art).not.toBe("hallo");
    expect(antwort("Hier zieht es").art).not.toBe("hallo");
  });
  it.each(["Hi", "Hi!", "hallo Puls", "Moin", "Guten Morgen"])("Gruß: %s", (f) => { expect(antwort(f).art).toBe("hallo"); });
});
