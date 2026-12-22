// v2.7 – Der Name ist „Puls“ (Philipp, 09.12.2026), der alte Platzhalter-Name soll nirgends mehr sichtbar sein.
// Geprüft wird: (1) marke.js trägt den Namen, (2) die KI-Anweisungen und Werkzeug-Beschreibungen sagen „Puls“ und nie den
// alten Namen, (3) keine Datei, die GitHub Pages ausliefert, und keine Worker-Quelle enthält den alten Namen – außer der
// echten Praxismanagerin „Gabi Diem“ (Praxiswissen) und wenigen technischen Stellen, die nie sichtbar sind (umzug.js:
// Absender-Adresse des Umzugs; seit dem Livegang 14.12.: Adresse des bestehenden Workers in config.js/CSP, bisheriger
// Secret-Name und Kopfzeile als Rückfall in worker/src/app.js), (4) Texte, die Oberfläche/Demo/PDF/Worker zusammensetzen, nehmen den Namen aus marke.js.
// Der Browser-Teil (sichtbare Texte in allen Ansichten, Worker-Bundle) steht in tests/namenswaechter.mjs.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { BERICHT_PROMPT, BRAIN_PROMPT, CHAT_PROMPT, WERKZEUGE, WERKZEUGE_MIT_BRAIN } from "../src/chat.js";
import { BRAIN_VORSCHLAG_PROMPT, BRAIN_WERKZEUGE } from "../src/brain.js";
import { REZEPT_PROMPT, REZEPT_SCHEMA } from "../src/rezept.js";
import { SYSTEM_PROMPT, NOTIZ_SCHEMA } from "../src/notiz.js";
import { WHISPER_PROMPT } from "../src/transkription.js";
import { KERNREGELN, KERNREGELN_HINWEIS } from "../src/kernregeln.js";
import { FAEHIGKEITEN, STUFEN_TEXT } from "../src/faehigkeiten.js";

const require = createRequire(import.meta.url);
const MARKE = require("../../marke.js");
const WURZEL = new URL("../../", import.meta.url);
const lies = (pfad) => readFileSync(new URL(pfad, WURZEL), "utf8");

/** Alter Name in jeder Schreibweise; „Gabi Diem“ (echte Praxismanagerin) ist erlaubt. */
const ALT = /gabi/gi;
const ERLAUBT = [/Gabi Diem/g];
/** Adresse des bestehenden Workers (technisch, nie sichtbar) – nur in config.js und der CSP von index.html erlaubt. */
const WORKER_ADRESSE = /https:\/\/gabi-api\.julius-422\.workers\.dev/g;
function alteStellen(text, extra = []) {
  let t = String(text);
  for (const e of [...ERLAUBT, ...extra]) t = t.replace(e, "");
  return [...t.matchAll(ALT)].map((m) => t.slice(Math.max(0, m.index - 30), m.index + 30));
}

/** Alle Dateien unter einem Ordner (relativ), ohne das, was nie ins Repo kommt (.gitignore) – läuft auch ohne git. */
const NIE = new Set(["node_modules", ".git", ".dist", ".wrangler", ".DS_Store"]);
function dateienUnter(ordner) {
  return readdirSync(new URL(ordner, WURZEL), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => `${e.parentPath || e.path}/${e.name}`.slice(new URL(ordner, WURZEL).pathname.length).replace(/^\/+/, ""))
    .filter((d) => !d.split("/").some((teil) => NIE.has(teil)) && !/\.log$|^\.env|\.dev\.vars/.test(d));
}
/** Dateien, die GitHub Pages ausliefert: alle Dateien im Repo außer denen unter `exclude` in _config.yml. */
function ausgelieferteDateien() {
  const ausschluss = [...lies("_config.yml").matchAll(/^\s+-\s+(.+)$/gm)].map((m) => m[1].trim());
  return dateienUnter("./").filter((d) => !ausschluss.some((a) => d === a || d.startsWith(`${a}/`)) && !d.startsWith(".") && !d.startsWith("_"));
}
const TEXT = /\.(html|js|css|svg|json|txt|md|xml|webmanifest)$/;

/** Grobe Liste der String-Literale einer JS-Datei (ohne Kommentare). */
function texte(datei) {
  const s = lies(datei);
  const ohneKommentare = s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
  return [...ohneKommentare.matchAll(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g)].map((m) => m[0]);
}

describe("marke.js – der Name ist Puls", () => {
  it("der Name steht genau einmal als Wert in marke.js, das runde Zeichen ist „P“", () => {
    expect(lies("marke.js").match(/const NAME = "[^"]+";/g)).toEqual(['const NAME = "Puls";']);
    expect(MARKE.NAME).toBe("Puls");
    expect(MARKE.ZEICHEN).toBe("P");
    expect(Object.isFrozen(MARKE)).toBe(true);
  });

  it("die feste Seite (index.html) heißt Puls: Titel, Beschreibung, Wortmarke, Gruß, Eingabe, Zeichen „P“", () => {
    const html = lies("index.html");
    expect(html).toMatch(/<title>Puls – PhysioWorks \(Testversion\)<\/title>/);
    expect(html).toMatch(/<meta name="description" content="Puls – /);
    expect(html).toMatch(/<span class="marke-wort">Puls<span class="marke-punkt">/);
    expect(html).toMatch(/Hallo, ich bin Puls<span class="akzent">/);
    expect(html).toMatch(/placeholder="Frag Puls oder diktiere …"/);
    expect(html).toMatch(/<div class="zugang-zeichen" aria-hidden="true">P<\/div>/);
    expect(alteStellen(html, [WORKER_ADRESSE])).toEqual([]); // Worker-Adresse steht nur technisch in der CSP
  });
});

describe("KI-Anweisungen und Werkzeuge: „Puls“, nie der alte Name", () => {
  it("Gesprächs- und Brain-Prompt beginnen mit „Du bist Puls“", () => {
    expect(CHAT_PROMPT.startsWith(`Du bist ${MARKE.NAME}, die digitale Assistenz`)).toBe(true);
    expect(BRAIN_PROMPT.startsWith(`Du bist ${MARKE.NAME}, die digitale Assistenz`)).toBe(true);
  });

  it("kein Prompt, kein Schema, keine Werkzeug-Beschreibung nennt den alten Name (nur „Gabi Diem“ im Praxiswissen)", () => {
    const alles = {
      CHAT_PROMPT, BRAIN_PROMPT, BERICHT_PROMPT, REZEPT_PROMPT, SYSTEM_PROMPT, BRAIN_VORSCHLAG_PROMPT, WHISPER_PROMPT,
      WERKZEUGE: JSON.stringify(WERKZEUGE), WERKZEUGE_MIT_BRAIN: JSON.stringify(WERKZEUGE_MIT_BRAIN), BRAIN_WERKZEUGE: JSON.stringify(BRAIN_WERKZEUGE),
      REZEPT_SCHEMA: JSON.stringify(REZEPT_SCHEMA), NOTIZ_SCHEMA: JSON.stringify(NOTIZ_SCHEMA),
      KERNREGELN: JSON.stringify(KERNREGELN), KERNREGELN_HINWEIS, FAEHIGKEITEN: JSON.stringify(FAEHIGKEITEN), STUFEN_TEXT: JSON.stringify(STUFEN_TEXT),
    };
    for (const [name, text] of Object.entries(alles)) expect(alteStellen(text), name).toEqual([]);
    expect(CHAT_PROMPT).toContain("Gabi Diem"); // die echte Praxismanagerin bleibt im Praxiswissen
  });

  it("Kernregeln, Hinweis und Fähigkeiten-Register sprechen von Puls", () => {
    expect(KERNREGELN.some((r) => r.text.startsWith(`${MARKE.NAME} antwortet auf Deutsch`))).toBe(true);
    expect(KERNREGELN_HINWEIS).toContain(`im Code von ${MARKE.NAME}`);
    expect(STUFEN_TEXT.lesen).toBe("Puls liest nur.");
  });
});

describe("kein alter Name in ausgelieferten Dateien und Worker-Quellen", () => {
  it("jede Datei, die GitHub Pages ausliefert (Text), ist frei davon – Ausnahmen: Absender in umzug.js, Worker-Adresse", () => {
    const dateien = ausgelieferteDateien().filter((d) => TEXT.test(d));
    expect(dateien).toContain("index.html");
    expect(dateien).toContain("umzug.html");
    expect(dateien.some((d) => d.startsWith("weiterleitung/"))).toBe(false); // gehört zur alten Adresse, nicht hierher
    for (const d of dateien) {
      const extra = d === "umzug.js" ? [/var ALTE_ADRESSE = "https:\/\/gabi\.automatilabs\.de";/] : (["config.js", "index.html"].includes(d) ? [WORKER_ADRESSE] : []);
      expect(alteStellen(lies(d), extra), d).toEqual([]);
    }
    // jede Ausnahme ist genau eine Stelle
    expect(lies("umzug.js").match(ALT)).toHaveLength(1);
    expect(lies("config.js").match(ALT)).toHaveLength(1);
    expect(lies("index.html").match(ALT)).toHaveLength(1);
  });

  it("Dateinamen und Bilder: kein ausgeliefertes Dateiname mit dem alten Namen, Icon zeigt kein „G“ mehr", () => {
    for (const d of ausgelieferteDateien()) expect(alteStellen(d), d).toEqual([]);
    expect(lies("assets/favicon.svg")).toContain('d="M21.5 47V18H33A10 10 0 0 1 33 38H21.5"'); // „P“
  });

  it("Worker-Quellen und Paket: frei vom alten Namen (Ausnahme: „Gabi Diem“ im Praxiswissen)", () => {
    const quellen = [...dateienUnter("worker/src").map((d) => `src/${d}`), ...dateienUnter("worker/dev").map((d) => `dev/${d}`), "package.json"];
    expect(quellen.length).toBeGreaterThan(20);
    const rueckfall = [/const ALT_CODE = "GABI_ZUGANGSCODE";/, /const ALT_KOPF = "X-Gabi-Zugang";/];
    for (const d of quellen) expect(alteStellen(readFileSync(new URL(`../${d}`, import.meta.url), "utf8"), d === "src/app.js" ? rueckfall : []), d).toEqual([]);
    expect(lies("worker/src/app.js").match(ALT)).toHaveLength(2); // nur die zwei Rückfall-Namen
    expect(JSON.parse(lies("worker/package.json")).name).toBe("puls-api");
  });

  it("wrangler.toml: bestehender Worker (Secrets bleiben), neue Adresse zuerst, alte Adresse als erlaubte Herkunft", () => {
    const toml = lies("worker/wrangler.toml");
    expect(toml).toMatch(/^name = "gabi-api"$/m);
    const origins = /^ERLAUBTE_ORIGINS = "([^"]+)"$/m.exec(toml)[1].split(",");
    expect(origins[0]).toBe("https://puls.automatilabs.de");
    expect(origins).toContain("https://gabi.automatilabs.de");
    expect(alteStellen(toml, [/https:\/\/gabi\.automatilabs\.de/g, /^name = "gabi-api"$/m])).toEqual([]);
    expect(toml).toMatch(/^BRAIN_SPEICHER = "supabase"$/m); // v2.8: gemeinsames Brain
    expect(lies("CNAME").trim()).toBe("puls.automatilabs.de");
    expect(lies("config.js")).toContain('apiUrl: "https://gabi-api.julius-422.workers.dev"');
    expect(lies("index.html")).toContain("connect-src 'self' https://gabi-api.julius-422.workers.dev;");
  });
});

describe("Name an einer Stelle für zusammengesetzte Texte", () => {
  // technische Namen (Kopfzeile, globale Module wie window.PulsKern) zählen nicht
  const festerName = (t) => /\bPuls\b/.test(t.replace(/X-Puls-Zugang|\bPuls[A-Z]\w*/g, ""));
  it("kein String in Oberfläche, Demo und PDF schreibt „Puls“ fest hin (dort gilt MARKE.NAME)", () => {
    for (const datei of ["app.js", "demo.js", "pdf.js", "kern.js", "gespraeche.js", "aufnahme.js", "notizlogik.js", "praxislogik.js", "warteschlange.js", "huelle.js", "einfuehrung.js"]) {
      expect(texte(datei).filter(festerName), datei).toEqual([]);
    }
  });

  it("kein String im Worker (KI-Anweisungen, Fehlermeldungen) schreibt „Puls“ fest hin", () => {
    for (const datei of ["worker/src/chat.js", "worker/src/app.js", "worker/src/strukturierung.js", "worker/src/notiz.js", "worker/src/brain.js", "worker/src/rezept.js"]) {
      let liste;
      try { liste = texte(datei); } catch (e) { if (e.code === "ENOENT") continue; throw e; }
      expect(liste.filter(festerName), datei).toEqual([]);
    }
  });
});

describe("„Puls“ ist auch ein Fachwort (Herzfrequenz) – nur die Anrede fällt aus Suchen", () => {
  const S = require("../../brain-suche.js");
  const DEMO = require("../../demo.js");
  it("Brain-Suche: „Puls“ bleibt Suchwort, „Puls, …“ und „Hey Puls, …“ am Anfang sind nur Anrede", () => {
    expect(S.frageWoerter("Wie messt ihr den Puls?").such).toContain("puls");
    expect(S.frageWoerter("Puls, habt ihr am Samstag auf?").such).toEqual(["samstag", "oeffnungszeit"]);
    expect(S.frageWoerter("Hey Puls, habt ihr am Samstag auf?").such).toEqual(["samstag", "oeffnungszeit"]);
  });
  it("Demo-Notizsuche: „Such Puls“ sucht nach Puls, „Puls, such Flexion“ nach Flexion", () => {
    expect(DEMO.absichtErkennen("Such Puls", ["TP-01"])).toMatchObject({ art: "suche", suchbegriff: "puls" });
    expect(DEMO.absichtErkennen("Puls, such Flexion", ["TP-01"])).toMatchObject({ art: "suche", suchbegriff: "flexion" });
    expect(DEMO.absichtErkennen("Wer ist Puls?", ["TP-01"])).toEqual({ art: "hilfe" });
  });
});
