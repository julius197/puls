// App-Hülle (v2.12) ohne Browser: sw.js passt zum Stand der Dateien, die Liste ist vollständig und enthält nichts Internes,
// Pages liefert sie aus, sw.js verhält sich in einer nachgebauten Umgebung richtig, huelle.js, Manifest und Startbilder.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { huellenNamen, swText } from "../dev/huelle_erzeugen.mjs";

const require = createRequire(import.meta.url);
const HUELLE_JS = require("../../huelle.js");
const WURZEL = new URL("../../", import.meta.url);
const bytes = (datei) => readFileSync(new URL(datei, WURZEL));
const lies = (datei) => bytes(datei).toString("utf8");
const da = (datei) => existsSync(new URL(datei, WURZEL));

const SW = lies("sw.js");
const APP = lies("app.js");
const HTML = lies("index.html");
const VERSION = APP.match(/const VERSION = "([^"]+)"/)[1];
/** Die Liste, wie sie wirklich in sw.js steht (nicht neu gerechnet). */
const HUELLE = vm.runInNewContext(`(${SW.match(/const HUELLE = (\{[\s\S]*?\n\});/)[1].replace(/,\n\}$/, "\n}")})`);
const NAMEN = Object.keys(HUELLE);
const ohneAbfrage = (name) => name.split("?")[0];
const AUSGESCHLOSSEN = [...lies("_config.yml").matchAll(/^\s+-\s+(\S+)\s*$/gm)].map((m) => m[1]);
const ausgeschlossen = (datei) => AUSGESCHLOSSEN.some((a) => datei === a || datei.startsWith(`${a}/`));
const attribute = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const LINKS = [...HTML.matchAll(/<link\b[^>]*>/g)].map((m) => attribute(m[0]));
const STARTBILDER = LINKS.filter((l) => l.rel === "apple-touch-startup-image");

describe("Ältere Handys", () => {
  // Ein iPhone vor iOS 16.4 (iPhone 7, das erste SE) kennt keinen „Blick zurück“ in Ausdrücken. Steht irgendwo einer, liest es
  // die ganze Datei nicht – bis v2.11 fielen dort die Demo und die Fragen des Brains still aus.
  it("kein ausgeliefertes Skript enthält etwas, woran ein älteres iPhone schon beim Lesen scheitert", () => {
    const skripte = NAMEN.map(ohneAbfrage).filter((n) => n.endsWith(".js"));
    expect(skripte.length).toBeGreaterThan(12);
    for (const n of [...skripte, "sw.js"]) expect(lies(n), n).not.toMatch(/\(\?<[=!]/);
  });
});

describe("sw.js ist aktuell", () => {
  it("Liste und Prüfsummen passen zu den Dateien", () => {
    expect(swText({}) === SW, "sw.js passt nicht zum Stand der Dateien: cd worker && node dev/huelle_erzeugen.mjs").toBe(true);
  });
  it("VERSION in sw.js = VERSION in app.js", () => {
    expect(SW.match(/const VERSION = "([^"]+)"/)[1], "cd worker && node dev/huelle_erzeugen.mjs").toBe(VERSION);
  });
  it("jede Prüfsumme stimmt mit den Bytes der Datei überein (auch Schriften, binär)", () => {
    for (const [name, summe] of Object.entries(HUELLE)) {
      expect(createHash("sha256").update(bytes(ohneAbfrage(name))).digest("base64"), name).toBe(summe);
    }
  });
});

describe("Hülle: vollständig und nichts Internes", () => {
  it("jedes Skript und jeder eigene <link> aus index.html steht in der Liste (außer Manifest, Zeichen, Startbilder)", () => {
    const skripte = [...HTML.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
    const links = LINKS.filter((l) => !["manifest", "apple-touch-icon", "apple-touch-startup-image"].includes(l.rel)).map((l) => l.href);
    const eigene = [...skripte, ...links].filter((a) => !/^(https?:)?\/\//.test(a));
    expect(skripte.length).toBeGreaterThan(5);
    for (const a of eigene) expect(NAMEN, a).toContain(a);
  });
  it("was app.js nachlädt (Brain-Dateien, jsPDF), steht in der Liste", () => {
    const brain = [...APP.match(/const BRAIN_DATEIEN = \[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(brain.length).toBeGreaterThan(5);
    for (const d of brain) expect(NAMEN, d).toContain(`${d}?v=${VERSION}`);
    const pdf = APP.match(/"(vendor\/jspdf[^"]+)"/)[1];
    expect(NAMEN).toContain(pdf);
  });
  it("auch die übrigen festen Dateinamen in app.js und brain-ansicht.js sind erfasst", () => {
    // Fängt einen neuen Nachlade-Weg, den der Erzeuger noch nicht kennt
    const erfasst = new Set(NAMEN.map(ohneAbfrage));
    for (const datei of ["app.js", "brain-ansicht.js"]) {
      for (const [, ziel] of lies(datei).matchAll(/["'`]((?:assets\/|vendor\/)?[\w.-]+\.(?:js|css|woff2))(?:\?[^"'`]*)?["'`]/g)) {
        if (ziel === "thedex.js" && !/\bthedex:\s*true\b/.test(lies("config.js"))) continue;
        expect([...erfasst], `${datei} lädt ${ziel}`).toContain(ziel);
      }
    }
  });
  it("Schriften und Bilder aus style.css und brain.css stehen in der Liste", () => {
    let zahl = 0;
    for (const datei of ["style.css", "brain.css"]) {
      for (const [, ziel] of lies(datei).matchAll(/url\(\s*["']?(?!data:|#)([^"')]+)["']?\s*\)/g)) { zahl++; expect(NAMEN, `${datei}: ${ziel}`).toContain(ziel); }
    }
    expect(zahl).toBeGreaterThanOrEqual(2);
  });
  it("jede Datei der Liste passt auf eine enge Erlaubt-Liste", () => {
    const v = VERSION.replaceAll(".", "\\.");
    const erlaubt = [
      /^index\.html$/,
      new RegExp(`^(darstellung|config|marke|kern|notizlogik|praxislogik|pdf|demo|aufnahme|gespraeche|warteschlange|huelle|einfuehrung|app|thedex)\\.js\\?v=${v}$`),
      new RegExp(`^brain(-[a-z]+)?\\.(js|css)\\?v=${v}$`),
      new RegExp(`^style\\.css\\?v=${v}$`),
      /^assets\/favicon\.svg$/,
      /^assets\/fonts\/[a-z0-9-]+\.woff2$/,
      /^vendor\/jspdf\.umd\.min\.js\?v=[\d.]+$/,
    ];
    for (const n of NAMEN) expect(erlaubt.some((r) => r.test(n)), n).toBe(true);
  });
  it("nie Markdown, Worker, Supabase, Tests, Screenshots, API – und thedex.js nur mit Schalter", () => {
    for (const n of NAMEN) expect(n).not.toMatch(/\.md(\?|$)|(^|\/)(worker|supabase|tests|screenshots|api|knowledge|testdaten|testrezepte)\//i);
    const thedex = /\bthedex:\s*true\b/.test(lies("config.js"));
    expect(NAMEN.some((n) => n.startsWith("thedex.js"))).toBe(thedex);
  });
  it("Schalter: ohne Brain keine Brain-Dateien, mit THEDEX auch thedex.js", () => {
    const mit = (config) => huellenNamen((d) => (d === "config.js" ? config : lies(d))).namen;
    expect(mit("window.PULS_CONFIG = { brain: false, thedex: false };").filter((n) => /^(brain|thedex)/.test(n))).toEqual([]);
    expect(mit("window.PULS_CONFIG = { brain: true, thedex: true };")).toContain(`thedex.js?v=${VERSION}`);
  });
});

describe("Auslieferung der Hülle (Ergänzung zu brain.test.js)", () => {
  const icons = JSON.parse(lies("manifest.webmanifest")).icons.map((i) => i.src);
  const neue = ["sw.js", "huelle.js", "manifest.webmanifest", "assets/apple-touch-icon.png", ...icons, ...STARTBILDER.map((l) => l.href)];
  it("nichts, was die App als Hülle braucht, ist in _config.yml ausgeschlossen – und alles ist da", () => {
    for (const d of [...neue, ...NAMEN.map(ohneAbfrage)]) {
      expect(ausgeschlossen(d), `${d} ist ausgeschlossen`).toBe(false);
      expect(da(d), `${d} fehlt`).toBe(true);
    }
  });
  it("im Wurzelordner ist alles entweder App oder ausgeschlossen", () => {
    // Jekyll lässt Punkt- und Unterstrich-Dateien von selbst weg
    const eintraege = readdirSync(WURZEL, { withFileTypes: true }).filter((e) => !/^[._]/.test(e.name) && e.name !== "node_modules");
    const appOrdner = new Set(["assets", "vendor"]);
    const appDateien = new Set([...NAMEN.map(ohneAbfrage), "sw.js", "manifest.webmanifest", "CNAME", "umzug.html", "umzug.js", "thedex.js"]);
    for (const e of eintraege) {
      if (ausgeschlossen(e.name)) continue;
      expect((e.isDirectory() ? appOrdner : appDateien).has(e.name), `${e.name}: nicht Teil der App, fehlt unter exclude in _config.yml`).toBe(true);
    }
  });
});

// ==========================================================================
// sw.js in einer nachgebauten Umgebung

const BASIS = "https://puls.test/";
const DATEIEN = new Map(NAMEN.map((n) => [new URL(n, BASIS).href, bytes(ohneAbfrage(n))]));

/** Speicher wie im Browser: keys() in Reihenfolge des Anlegens, match() liefert jedes Mal eine frische Antwort. */
function speicherBauen() {
  const alle = new Map();
  const url = (a) => (typeof a === "string" ? a : a.url);
  const einer = (eintraege) => ({
    async match(a) { const e = eintraege.get(url(a)); return e ? new Response(e.body, { headers: e.kopf }) : undefined; },
    async put(a, antwort) { eintraege.set(url(a), { body: Buffer.from(await antwort.arrayBuffer()), kopf: Object.fromEntries(antwort.headers) }); },
  });
  return {
    alle,
    async open(name) { if (!alle.has(name)) alle.set(name, new Map()); return einer(alle.get(name)); },
    async keys() { return [...alle.keys()]; },
    async delete(name) { return alle.delete(name); },
  };
}

/** sw.js laden. netz(url, cache) → Bytes | null (404). */
function swBauen({ netz = (u) => DATEIEN.get(u) || null, caches = speicherBauen(), text = SW } = {}) {
  const horcher = {};
  const protokoll = { geholt: [], skipWaiting: 0, claim: 0, post: [] };
  const fetch = async (ziel, opts = {}) => {
    const url = typeof ziel === "string" ? ziel : ziel.url;
    protokoll.geholt.push({ url, cache: opts.cache });
    const b = netz(url, opts.cache);
    return b ? new Response(b, { headers: { "Content-Type": "text/test", "X-Fremd": "1" } }) : new Response("weg", { status: 404 });
  };
  const self = {
    location: { href: `${BASIS}sw.js` },
    addEventListener: (art, f) => { horcher[art] = f; },
    skipWaiting: async () => { protokoll.skipWaiting++; },
    clients: {
      claim: async () => { protokoll.claim++; },
      matchAll: async () => [{ postMessage: (d) => protokoll.post.push(d) }],
    },
  };
  const welt = vm.createContext({ self, caches, fetch, crypto, URL, Response, btoa });
  vm.runInContext(text, welt);
  const { VERSION: version, KENNUNG: kennung, SPEICHER: speicher } = vm.runInContext("({ VERSION, KENNUNG, SPEICHER })", welt);
  const ausloesen = async (art) => {
    let warten = Promise.resolve();
    horcher[art]({ waitUntil: (p) => { warten = p; } });
    await warten;
  };
  /** fetch-Ereignis: liefert die Antwort – oder undefined, wenn respondWith nie gerufen wurde. */
  const anfrage = async (pfad, { method = "GET", mode = "cors" } = {}) => {
    let antwort;
    horcher.fetch({ request: { method, mode, url: new URL(pfad, BASIS).href }, respondWith: (p) => { expect(antwort).toBeUndefined(); antwort = p; } });
    return antwort === undefined ? undefined : await antwort;
  };
  return { caches, protokoll, horcher, ausloesen, anfrage, version, kennung, speicher };
}
const text = async (antwort) => Buffer.from(await antwort.arrayBuffer()).toString("utf8");

describe("sw.js: einrichten", () => {
  it("holt jede Datei, prüft SHA-256, speichert genau die Liste und ruft skipWaiting", async () => {
    const sw = swBauen();
    await sw.ausloesen("install");
    expect([...sw.caches.alle.keys()]).toEqual([sw.speicher]);
    const inhalt = sw.caches.alle.get(sw.speicher);
    expect([...inhalt.keys()].sort()).toEqual([...DATEIEN.keys()].sort());
    for (const [u, e] of inhalt) {
      expect(e.body.equals(DATEIEN.get(u)), u).toBe(true);
      expect(e.kopf["x-fremd"], "fremde Kopfzeilen bleiben draußen").toBeUndefined();
    }
    expect(sw.protokoll.geholt).toHaveLength(NAMEN.length);
    expect(sw.protokoll.geholt.every((g) => g.cache === "no-cache")).toBe(true);
    expect(sw.protokoll.skipWaiting).toBe(1);
  });
  it("Kennung = Version + Kurzform der Summen: eine geänderte Datei ergibt eine neue Fassung", () => {
    const anders = swText({ ersatz: { "kern.js": `${lies("kern.js")}\n// geändert` } });
    const a = swBauen(), b = swBauen({ text: anders });
    expect(a.kennung.startsWith(`${VERSION}-`)).toBe(true);
    expect(b.version).toBe(a.version);
    expect(b.kennung).not.toBe(a.kennung);
  });
  const APPJS = new URL(`app.js?v=${VERSION}`, BASIS).href;
  it("falscher Inhalt (alter Zwischenspeicher): zweiter Versuch mit cache „reload“", async () => {
    const sw = swBauen({ netz: (u, cache) => (u === APPJS && cache !== "reload" ? Buffer.from("alt") : DATEIEN.get(u)) });
    await sw.ausloesen("install");
    expect(sw.protokoll.geholt.filter((g) => g.url === APPJS).map((g) => g.cache)).toEqual(["no-cache", "reload"]);
    expect(sw.caches.alle.get(sw.speicher).get(APPJS).body.equals(DATEIEN.get(APPJS))).toBe(true);
    expect(sw.protokoll.skipWaiting).toBe(1);
  });
  for (const [was, netz] of [["bleibt falsch", () => Buffer.from("alt")], ["fehlt (404)", () => null]]) {
    it(`eine Datei ${was}: Einrichten scheitert, kein halber Speicher bleibt`, async () => {
      const sw = swBauen({ netz: (u) => (u === APPJS ? netz() : DATEIEN.get(u)) });
      await sw.caches.open("puls-huelle-vorher");
      await expect(sw.ausloesen("install")).rejects.toThrow(/passt nicht zur Fassung/);
      // die laufenden anderen Holer dürfen nichts in einen neuen Speicher nachschieben
      await new Promise((r) => setTimeout(r, 50));
      expect([...sw.caches.alle.keys()]).toEqual(["puls-huelle-vorher"]);
      expect(sw.protokoll.skipWaiting).toBe(0);
    });
  }
});

/** Eine ältere, vollständige Fassung im Speicher (die Seite selbst liegt darin). */
const vollAnlegen = async (caches, name) => { await (await caches.open(name)).put(`${BASIS}index.html`, new Response(name)); };

describe("sw.js: einrichten – Seite zuletzt, laufende Fassung unangetastet", () => {
  it("index.html kommt als Letztes in den Speicher: liegt sie darin, ist die Fassung vollständig", async () => {
    const sw = swBauen();
    await sw.ausloesen("install");
    expect([...sw.caches.alle.get(sw.speicher).keys()].at(-1)).toBe(`${BASIS}index.html`);
    expect(sw.protokoll.geholt.at(-1).url).toBe(`${BASIS}index.html`);
  });
  it("nur sw.js selbst geändert: die schon vollständige Fassung bleibt, auch wenn das Netz gerade nichts liefert", async () => {
    const vorher = swBauen();
    await vorher.ausloesen("install");
    const sw = swBauen({ text: SW.replace('"use strict";', '"use strict"; // anderer Code, gleiche Hülle'), netz: () => null, caches: vorher.caches });
    expect(sw.speicher).toBe(vorher.speicher);
    await sw.ausloesen("install");
    expect(sw.protokoll.geholt).toEqual([]);
    expect(sw.caches.alle.get(sw.speicher).size).toBe(NAMEN.length);
    expect(sw.protokoll.skipWaiting).toBe(1);
  });
  it("Einrichten mittendrin abgewürgt: das nächste Mal holt nur, was fehlt", async () => {
    const sw = swBauen();
    const halb = await sw.caches.open(sw.speicher);
    const erste = [...DATEIEN].filter(([u]) => !u.endsWith("/index.html")).slice(0, 5);
    for (const [u, b] of erste) await halb.put(u, new Response(b));
    await sw.ausloesen("install");
    expect(sw.protokoll.geholt).toHaveLength(NAMEN.length - 5);
    expect(sw.caches.alle.get(sw.speicher).size).toBe(NAMEN.length);
  });
});

describe("sw.js: aktivieren", () => {
  it("behält die eigene und genau die vorige Fassung, lässt Fremdes in Ruhe, claim + Nachricht", async () => {
    const sw = swBauen();
    await vollAnlegen(sw.caches, "puls-huelle-1");
    await sw.caches.open("fremd");
    for (const k of ["puls-huelle-2", "puls-huelle-3", sw.speicher]) await vollAnlegen(sw.caches, k);
    await sw.ausloesen("activate");
    expect([...sw.caches.alle.keys()]).toEqual(["fremd", "puls-huelle-3", sw.speicher]);
    expect(sw.protokoll.claim).toBe(1);
    expect(sw.protokoll.post).toEqual([{ art: "huelle", version: VERSION, kennung: sw.kennung }]);
  });
  it("ein halber Speicher (Einrichten abgewürgt) gilt nie als „vorige Fassung“: er geht, die echte vorige bleibt", async () => {
    const sw = swBauen();
    await vollAnlegen(sw.caches, "puls-huelle-1");
    await (await sw.caches.open("puls-huelle-halb")).put(`${BASIS}kern.js?v=9`, new Response("x"));
    await vollAnlegen(sw.caches, sw.speicher);
    await sw.ausloesen("activate");
    expect([...sw.caches.alle.keys()]).toEqual(["puls-huelle-1", sw.speicher]);
  });
  it("Nachricht „uebernehmen“ ruft skipWaiting noch einmal (nie auf „wartet“ sitzen bleiben)", () => {
    const sw = swBauen();
    sw.horcher.message({ data: { art: "uebernehmen" }, source: { postMessage: () => { throw new Error("keine Antwort nötig"); } } });
    expect(sw.protokoll.skipWaiting).toBe(1);
  });
  it("Erstinstallation: nichts zu löschen", async () => {
    const sw = swBauen();
    await sw.caches.open(sw.speicher);
    await sw.ausloesen("activate");
    expect([...sw.caches.alle.keys()]).toEqual([sw.speicher]);
  });
  it("Nachricht „huelle?“ wird beantwortet, andere nicht", () => {
    const sw = swBauen();
    const post = [];
    const source = { postMessage: (d) => post.push(d) };
    for (const data of [null, { art: "etwas" }]) sw.horcher.message({ data, source });
    sw.horcher.message({ data: { art: "huelle?" }, source: null });
    expect(post).toEqual([]);
    sw.horcher.message({ data: { art: "huelle?" }, source });
    expect(post).toEqual([{ art: "huelle", version: VERSION, kennung: sw.kennung }]);
  });
});

describe("sw.js: fetch", () => {
  const eingerichtet = async () => {
    const sw = swBauen();
    // vorige Fassung mit eigenem Inhalt
    const alt = await sw.caches.open("puls-huelle-alt");
    await alt.put(`${BASIS}app.js?v=1.0.0`, new Response("app alt"));
    await sw.ausloesen("install");
    sw.protokoll.geholt.length = 0;
    return sw;
  };
  it("POST, fremde Herkunft, /api/, /sw.js, /umzug.html, Unbekanntes: respondWith wird nie gerufen", async () => {
    const sw = await eingerichtet();
    const faelle = [
      [`app.js?v=${VERSION}`, { method: "POST" }],
      ["https://gabi-api.julius-422.workers.dev/api/notizen", {}],
      [`https://fremd.test/app.js?v=${VERSION}`, {}],
      ["api/notizen", {}], ["api/status", {}], ["api/notizen?v=1", {}], ["api/notizen", { mode: "navigate" }],
      ["sw.js", {}], ["sw.js", { mode: "navigate" }],
      ["index.html", {}], // „Was ist im Netz?“ (huelle.js)
      ["umzug.html", { mode: "navigate" }], ["umzug.html", {}], ["umzug.js?v=1", {}],
      ["manifest.webmanifest", {}], ["assets/icon-192.png", {}], ["gibtsnicht.js", {}], ["app.js", {}], ["README.md", {}],
    ];
    for (const [pfad, wie] of faelle) expect(await sw.anfrage(pfad, wie), `${wie.method || "GET"} ${pfad}`).toBeUndefined();
    expect(sw.protokoll.geholt).toEqual([]);
  });
  it("Navigation auf / und /index.html (auch ?demo=1) kommt aus dem Speicher", async () => {
    const sw = await eingerichtet();
    for (const pfad of ["", "index.html", "?demo=1", "index.html?demo=1"]) {
      expect(await text(await sw.anfrage(pfad, { mode: "navigate" })), pfad || "/").toBe(HTML);
    }
    expect(sw.protokoll.geholt).toEqual([]);
  });
  it("Dateien der eigenen Fassung kommen aus dem Speicher", async () => {
    const sw = await eingerichtet();
    for (const n of NAMEN.filter((x) => x !== "index.html")) {
      const a = await sw.anfrage(n);
      expect(Buffer.from(await a.arrayBuffer()).equals(bytes(ohneAbfrage(n))), n).toBe(true);
    }
    expect(sw.protokoll.geholt).toEqual([]);
  });
  it("?v= der vorigen Fassung kommt aus dem vorigen Speicher", async () => {
    const sw = await eingerichtet();
    expect(await text(await sw.anfrage("app.js?v=1.0.0"))).toBe("app alt");
    expect(sw.protokoll.geholt).toEqual([]);
  });
  it("?v= einer unbekannten Fassung kommt aus dem Netz, ohne etwas zu speichern", async () => {
    const sw = await eingerichtet();
    const vorher = [...sw.caches.alle].map(([k, v]) => [k, [...v.keys()]]);
    const a = await sw.anfrage("app.js?v=9.9.9");
    expect(a.status).toBe(404); // das Netz dieser Probe kennt sie nicht
    expect(sw.protokoll.geholt.map((g) => g.url)).toEqual([`${BASIS}app.js?v=9.9.9`]);
    expect([...sw.caches.alle].map(([k, v]) => [k, [...v.keys()]])).toEqual(vorher);
  });
  it("Speicher gesperrt: wie ohne Service Worker aus dem Netz", async () => {
    const kaputt = { open: async () => { throw new Error("gesperrt"); }, keys: async () => [], delete: async () => false };
    const sw = swBauen({ caches: kaputt });
    expect(await text(await sw.anfrage(`app.js?v=${VERSION}`))).toBe(APP);
    expect(sw.protokoll.geholt).toHaveLength(1);
  });
});

// ==========================================================================
describe("huelle.js: versionAus, abgleich, darfNeuLaden", () => {
  const { versionAus, abgleich, darfNeuLaden } = HUELLE_JS;
  it("versionAus liest ?v= am App-Skript", () => {
    expect(versionAus(HTML)).toBe(VERSION);
    expect(versionAus('<script src="app.js?v=3.0.0-rc_1"></script>')).toBe("3.0.0-rc_1");
    for (const leer of ["", null, undefined, "<html></html>", '<script src="webapp.js?v=1"></script>', "app.js"]) expect(versionAus(leer)).toBe("");
  });
  const jetzt = 1_000_000_000;
  const MIN = 60_000;
  const a = (x) => abgleich({ netz: "2", eigen: "1", jetzt, ...x });
  it("abgleich: nichts ohne Netzversion; gleiche Version → Merker weg", () => {
    expect(a({ netz: "" })).toBe("nichts");
    expect(a({ netz: "1" })).toBe("vergessen");
    expect(a({ netz: "1", ohneSw: true })).toBe("vergessen");
  });
  it("abgleich: bringt der Service Worker die neue Fassung, wird nie verworfen – aber gemerkt, seit wann (sonst liefe die Geduld nie ab)", () => {
    expect(a({ bringt: true })).toBe("merken");
    expect(a({ bringt: true, seit: { version: "3", zeit: 0 } })).toBe("merken");
    expect(a({ bringt: true, seit: { version: "2", zeit: 0 } })).toBe("nichts");
    expect(a({ bringt: true, ohneSw: true, seit: { version: "2", zeit: 0 } })).toBe("nichts");
  });
  it("abgleich: ohne sw.js sofort verwerfen", () => expect(a({ ohneSw: true })).toBe("verwerfen"));
  it("abgleich: 20 Minuten Geduld je Version", () => {
    expect(a({})).toBe("merken");
    expect(a({ seit: { version: "2", zeit: jetzt - 19 * MIN } })).toBe("nichts"); // schon gemerkt, der erste Zeitpunkt zählt
    expect(a({ seit: { version: "2", zeit: jetzt - 20 * MIN } })).toBe("nichts");
    expect(a({ seit: { version: "2", zeit: jetzt - 20 * MIN - 1 } })).toBe("verwerfen");
    expect(a({ seit: { version: "3", zeit: jetzt - 60 * MIN } })).toBe("merken");
  });
  const d = (x) => darfNeuLaden({ ruhig: true, versteckt: false, versteckteSeit: 0, zurueckNach: 0, bedient: jetzt, jetzt, ...x });
  it("darfNeuLaden: nie, solange etwas läuft", () => {
    expect(d({ ruhig: false, versteckt: true, versteckteSeit: jetzt - 99 * MIN, zurueckNach: 99 * MIN, bedient: 0 })).toBe(false);
  });
  it("darfNeuLaden: im Hintergrund erst nach einer Minute", () => {
    expect(d({ versteckt: true, versteckteSeit: jetzt - MIN + 1 })).toBe(false);
    expect(d({ versteckt: true, versteckteSeit: jetzt - MIN })).toBe(true);
    expect(d({ versteckt: true, versteckteSeit: 0, bedient: 0 })).toBe(false);
  });
  it("darfNeuLaden: sichtbar nur beim Zurückkommen nach einer Minute oder nach fünf ohne Bedienung", () => {
    expect(d({})).toBe(false);
    expect(d({ zurueckNach: MIN - 1 })).toBe(false);
    expect(d({ zurueckNach: MIN })).toBe(true);
    expect(d({ bedient: jetzt - 5 * MIN + 1 })).toBe(false);
    expect(d({ bedient: jetzt - 5 * MIN })).toBe(true);
  });
});

describe("huelle.js: geraet", () => {
  const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
  const AND = "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko)";
  const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)";
  const FAELLE = [
    ["iPhone Safari", `${IOS} Version/18.1 Mobile/15E148 Safari/604.1`, 5, "iphone", false, "safari", false],
    ["iPhone Chrome", `${IOS} CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1`, 5, "iphone", false, "chrome", false],
    ["iPhone Firefox", `${IOS} FxiOS/133.0 Mobile/15E148 Safari/605.1.15`, 5, "iphone", false, "firefox", false],
    ["iPad als „Macintosh“", `${MAC} Version/18.1 Safari/605.1.15`, 5, "iphone", true, "safari", false],
    ["Android Chrome", `${AND} Chrome/131.0.0.0 Mobile Safari/537.36`, 5, "android", false, "chrome", false],
    ["Android Samsung", `${AND} SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36`, 5, "android", false, "samsung", false],
    ["WhatsApp (iPhone)", `${IOS} Mobile/15E148 WhatsApp/24.25.80`, 5, "iphone", false, "safari", true],
    ["WhatsApp (Android-Fenster)", `Mozilla/5.0 (Linux; Android 14; SM-S918B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36`, 5, "android", false, "chrome", true],
    ["Instagram (iPhone)", `${IOS} Mobile/15E148 Instagram 361.0.0.35.82 (iPhone16,2)`, 5, "iphone", false, "safari", true],
    ["Instagram (Android)", `${AND} Chrome/131.0 Mobile Safari/537.36 Instagram 361.0.0.46.88 Android`, 5, "android", false, "chrome", true],
    ["Mac Safari", `${MAC} Version/18.1 Safari/605.1.15`, 0, "computer", false, "safari", false],
    ["Mac Chrome", `${MAC} Chrome/131.0.0.0 Safari/537.36`, 0, "computer", false, "chrome", false],
    ["Windows Edge", `${WIN} Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0`, 0, "computer", false, "edge", false],
    ["Windows Chrome mit Berührung", `${WIN} Chrome/131.0.0.0 Safari/537.36`, 10, "computer", false, "chrome", false],
    ["Windows Firefox", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0", 0, "computer", false, "firefox", false],
  ];
  for (const [name, ua, beruehrung, art, ipad, browser, inApp] of FAELLE) {
    it(name, () => expect(HUELLE_JS.geraet({ ua, beruehrung })).toEqual({ art, ipad, browser, inApp }));
  }
  it("ohne Angaben: Computer", () => expect(HUELLE_JS.geraet()).toMatchObject({ art: "computer", inApp: false }));
});

// ==========================================================================
/** Echte Maße aus dem PNG-Kopf (IHDR). */
function pngMasse(datei) {
  const b = bytes(datei);
  expect(b.subarray(0, 8).toString("hex"), `${datei} ist kein PNG`).toBe("89504e470d0a1a0a");
  expect(b.toString("ascii", 12, 16)).toBe("IHDR");
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

describe("Manifest, index.html, Startbilder", () => {
  const m = JSON.parse(lies("manifest.webmanifest"));
  it("Name, id/start_url/scope, eigenes Fenster, Farben", () => {
    expect([m.id, m.start_url, m.scope, m.display]).toEqual(["/", "/", "/", "standalone"]);
    expect(m.short_name).toBe("Puls");
    expect(m.name).toMatch(/^Puls\b/);
    for (const f of [m.theme_color, m.background_color]) expect(f).toMatch(/^#[0-9a-f]{6}$/i);
    expect(HTML).toContain(`<meta name="theme-color" content="${m.theme_color}" media="(prefers-color-scheme: light)">`);
  });
  it("jedes Zeichen existiert und hat die angegebenen Maße; maskable in 192 und 512", () => {
    for (const i of [...m.icons, ...m.shortcuts.flatMap((s) => s.icons)]) {
      expect(da(i.src), i.src).toBe(true);
      if (i.type !== "image/png") continue;
      expect(pngMasse(i.src).join("x"), i.src).toBe(i.sizes);
    }
    for (const zweck of ["any", "maskable"]) {
      for (const g of ["192x192", "512x512"]) expect(m.icons.filter((i) => i.purpose === zweck && i.sizes === g), `${zweck} ${g}`).toHaveLength(1);
    }
    expect(pngMasse("assets/apple-touch-icon.png")).toEqual([180, 180]);
  });
  it("index.html: Manifest, apple-touch-icon, viewport-fit=cover", () => {
    expect(LINKS.find((l) => l.rel === "manifest")?.href).toBe("manifest.webmanifest");
    expect(LINKS.find((l) => l.rel === "apple-touch-icon")?.href).toBe("assets/apple-touch-icon.png");
    expect(HTML).toMatch(/<meta name="viewport" content="[^"]*viewport-fit=cover/);
  });
  it("CSP erlaubt manifest-src und worker-src 'self', weiter ohne 'unsafe-inline'", () => {
    const csp = HTML.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
    const regeln = Object.fromEntries(csp.split(";").map((r) => r.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
    expect(regeln["manifest-src"]).toEqual(["'self'"]);
    expect(regeln["worker-src"]).toEqual(["'self'"]);
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
  });
  it("Startbilder: Datei da, Maße = Gerät × Pixeldichte, Hell/Dunkel passt, keine Angabe doppelt", () => {
    expect(STARTBILDER.length).toBeGreaterThan(20);
    for (const { href, media } of STARTBILDER) {
      const zahl = (re) => Number(media.match(re)[1]);
      const b = zahl(/\(device-width: (\d+)px\)/), h = zahl(/\(device-height: (\d+)px\)/), r = zahl(/device-pixel-ratio: (\d+)\)/);
      const quer = /orientation: landscape/.test(media);
      expect(da(href), href).toBe(true);
      // device-width/height bleiben bei iOS auch quer die Maße im Hochformat
      expect(pngMasse(href), `${href} – ${media}`).toEqual(quer ? [h * r, b * r] : [b * r, h * r]);
      expect(href.endsWith(/color-scheme: dark/.test(media) ? "-dunkel.png" : "-hell.png"), href).toBe(true);
    }
    const angaben = STARTBILDER.map((l) => l.media);
    expect(new Set(angaben).size).toBe(angaben.length);
  });
});
