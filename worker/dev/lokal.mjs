// Lokaler Modus ohne Konten: Oberfläche + dieselbe API-Logik wie im Worker, Daten nur im Arbeitsspeicher.
//   npm run lokal                     → http://localhost:8788 (Zugangscode: test)
// Optional:
//   ANTHROPIC_API_KEY=…               → echte Strukturierung und echtes Gespräch mit Claude (sonst Demo-Assistent ohne KI)
//   PULS_WHISPER_CMD="python3 dev/whisper_lokal.py"  → echte Spracherkennung lokal (sonst Demo-Text)
//   PULS_AUDIO_ABLAGE=/pfad           → letzte Aufnahme dort als WAV ablegen (zum Prüfen)
//   Das gemeinsame Brain läuft wie live mit (Grundwissen aus brain-seed.js, im Arbeitsspeicher). PULS_BRAIN=0 schaltet es aus,
//   PULS_BRAIN_SPEICHER=geraet lässt es auf dem Gerät (Stand vor v2.8, für ältere Tests).
//   PULS_THEDEX=1                     → Prototyp THEORG-Austausch (THEDEX-Dateien lesen und schreiben) – live aus
//   PULS_ZUGAENGE=1                   → Prototyp eigene Zugänge pro Person (eigener Code, „geändert von …“) – live aus.
//                                       Start ohne Zugänge: mit „test“ anmelden, Einstellungen → Zugänge → Inhaber anlegen.
//   PULS_GEMEINSAMER_CODE=aus         → (mit Zugängen) „test“ gilt nicht mehr, sobald es einen Inhaber gibt
//   PULS_WLAN=1                       → auch vom Handy im selben WLAN erreichbar (die Adresse steht beim Start da). Ohne https
//                                       geben Handys dort weder Mikrofon noch Service Worker frei: ansehen ja, diktieren nein.
//                                       Ein KI-Schlüssel gilt dabei nicht (Demo-Assistent), sonst zahlte Puls für jeden im Netz.
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { execFile } from "node:child_process";
import { networkInterfaces, tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { erstelleApp } from "../src/app.js";
import { arbeitsspeicher } from "../src/speicher.js";
import { AUFGABEN, modellFuer } from "../src/modelle.js";
import { claudeStrukturierung } from "../src/strukturierung.js";
import { claudeBericht, claudeChat } from "../src/chat.js";
import { claudeRezeptLeser } from "../src/rezept.js";
import { claudeBrainVorschlag } from "../src/brain_vorschlag.js";
import { arbeitsspeicherBrain, kontextVomServer } from "../src/brain_abruf.js";
import { arbeitsspeicherZugaenge } from "../src/zugaenge.js";
import { WHISPER_PROMPT, bereinigen } from "../src/transkription.js";
import { normalisieren } from "../src/notiz.js";
import { appDatei } from "./app_dateien.mjs";
import { swText } from "./huelle_erzeugen.mjs";

const WURZEL = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const require = createRequire(import.meta.url);
const DEMO = require("../../demo.js"); // Demo-Assistent für den Betrieb ohne KI-Schlüssel
const PORT = Number(process.env.PORT || 8788);
const BRAIN = process.env.PULS_BRAIN !== "0"; // wie live: an
const BRAIN_SERVER = BRAIN && process.env.PULS_BRAIN_SPEICHER !== "geraet"; // gemeinsames Brain auf dem (lokalen) Server
// Prototypen der Nacht 20.12.2026 (live aus): THEORG-Austausch über THEDEX und eigene Zugänge pro Person
const THEDEX = process.env.PULS_THEDEX === "1";
const ZUGAENGE = process.env.PULS_ZUGAENGE === "1";

/** Brain-Bausteine aus dem Wurzelordner erst beim ersten Gebrauch laden – mit verständlicher Meldung, falls einer fehlt. */
const brainDatei = {};
function brainBaustein(datei) {
  if (!brainDatei[datei]) {
    try {
      brainDatei[datei] = require(`../../${datei}`);
    } catch (e) {
      console.log(`Brain: ${datei} fehlt oder lässt sich nicht laden (${e?.code || e?.name || "Fehler"}).`);
      throw new Error("Das Brain ist in dieser lokalen Fassung nicht vollständig – bitte den Stand prüfen.");
    }
  }
  return brainDatei[datei];
}
const WLAN = process.env.PULS_WLAN === "1" ? Object.values(networkInterfaces()).flat().filter((n) => n && n.family === "IPv4" && !n.internal).map((n) => `http://${n.address}:${PORT}`) : [];
const ENV = {
  PULS_ZUGANGSCODE: process.env.PULS_ZUGANGSCODE || "test",
  ERLAUBTE_ORIGINS: [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`, ...WLAN].join(","),
  ANTHROPIC_API_KEY: WLAN.length ? "" : process.env.ANTHROPIC_API_KEY || "", // im WLAN nie: Sonst löste jeder im selben Netz Kosten aus
  ANTHROPIC_MODELL: process.env.ANTHROPIC_MODELL || "",
  ...Object.fromEntries(Object.values(AUFGABEN).flatMap((a) => [a.zeile, a.aufwand]).map((n) => [n, process.env[n] || ""])), // Modell und Aufwand je Aufgabe (src/modelle.js)
  AI: { lokal: true },
  ...(ZUGAENGE ? { PULS_ZUGAENGE: "an" } : {}),
  ...(process.env.PULS_GEMEINSAMER_CODE ? { PULS_GEMEINSAMER_CODE: process.env.PULS_GEMEINSAMER_CODE } : {}),
};

async function transkribieren(b64) {
  const wav = Buffer.from(b64, "base64");
  if (process.env.PULS_AUDIO_ABLAGE) await writeFile(join(process.env.PULS_AUDIO_ABLAGE, "letzte-aufnahme.wav"), wav);
  if (!process.env.PULS_WHISPER_CMD) {
    return `[Demo ohne Spracherkennung, ${(wav.length / 32000).toFixed(1)} s] Schulter rechts, Flexion bis 120 Grad. Schmerz am Anfang 6, am Ende 3. 20 Minuten manuelle Therapie. Zu Hause Pendelübungen dreimal täglich. Nächstes Mal Kraft testen.`;
  }
  const ordner = await mkdtemp(join(tmpdir(), "puls-"));
  const datei = join(ordner, "aufnahme.wav");
  try {
    await writeFile(datei, wav);
    const [cmd, ...args] = process.env.PULS_WHISPER_CMD.split(" ");
    const ausgabe = await new Promise((ok, fehler) =>
      execFile(cmd, [...args, datei, WHISPER_PROMPT], { cwd: join(WURZEL, "worker"), maxBuffer: 4e6, env: { ...process.env, HF_HUB_OFFLINE: "1" } }, (e, out) => (e ? fehler(e) : ok(out))),
    );
    return bereinigen(JSON.parse(ausgabe.trim().split("\n").pop()));
  } finally {
    await rm(ordner, { recursive: true, force: true });
  }
}

// Einfache Demo-Zuordnung (nur lokal, ohne KI) – damit der Ablauf ohne Schlüssel testbar ist
async function demoStrukturieren(rohtext) {
  const n = { befund: [], massnahmen: [], verlauf: [], hausaufgaben: [], unklar: ["Demo-Modus: ohne KI zugeordnet"] };
  for (const satz of rohtext.replace(/\[[^\]]*\]/g, "").split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean)) {
    const k = satz.toLowerCase();
    if (/zu hause|hausaufgabe|übung.*(täglich|tag)/.test(k)) n.hausaufgaben.push(satz);
    else if (/therapie|minuten|behandelt|massage|lymph|mobilis|gemacht/.test(k)) n.massnahmen.push(satz);
    else if (/nächste|besser|schlechter|verlauf|termin|seit/.test(k)) n.verlauf.push(satz);
    else n.befund.push(satz);
  }
  return normalisieren(n);
}

let brainSpeicher = null;
if (BRAIN_SERVER) {
  const seed = brainBaustein("brain-seed.js");
  brainSpeicher = arbeitsspeicherBrain({ knoten: seed.knoten, kanten: seed.kanten, meta: { seed: seed.version } });
}
const speicher = arbeitsspeicher();
await speicher.neuerPatient({ kuerzel: "TP-01", pseudonym: "Testfall Knie rechts (fiktiv)" });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const app = erstelleApp({
  speicher,
  transkribieren,
  strukturieren: ENV.ANTHROPIC_API_KEY ? claudeStrukturierung(ENV) : demoStrukturieren,
  // Ohne Schlüssel: Demo-Assistent (einfache Absichten), aber mit den echten Werkzeugen und dem echten NDJSON-Strom.
  // Schickt die Oberfläche brainKontext mit (Brain AN), antwortet er bei Praxisfragen nur aus diesen Einträgen.
  chatten: ENV.ANTHROPIC_API_KEY ? claudeChat(ENV) : ({ kontext, werkzeuge, senden, brain }) => DEMO.demoGespraech({
    letzte: kontext.letzte, werkzeuge, senden, warte: pause,
    ...(brain ? { brain, brainAntwort: brainBaustein("brain-suche.js").antwortAusKontext } : {}),
  }),
  berichten: ENV.ANTHROPIC_API_KEY ? claudeBericht(ENV) : async ({ notizen }) => DEMO.demoBerichtInhalt({ notizen }),
  // v2.6 Rezept per Foto: ohne Schlüssel liest der lokale Server kein Bild, sondern nimmt der Reihe nach die Beispiel-Rezepte
  // der Demo (eindeutig, mehrdeutig, neu, ohne Geburtsdatum) – PULS_REZEPT_BEISPIEL=<id> legt eins fest
  rezeptLesen: ENV.ANTHROPIC_API_KEY ? claudeRezeptLeser(ENV) : async () => DEMO.rezeptBeispiel(process.env.PULS_REZEPT_BEISPIEL || undefined),
  // Brain-Interview: mit Schlüssel formuliert Claude den Vorschlag, ohne Schlüssel die einfache Fassung ohne KI
  brainSpeicher,
  zugaenge: ZUGAENGE ? arbeitsspeicherZugaenge() : null, // eigene Zugänge (Prototyp): leer – der erste ist der des Inhabers
  brainAbruf: brainSpeicher ? ({ frage, verlauf }) => kontextVomServer({ brainSpeicher, BRAIN: brainBaustein("brain.js"), SUCHE: brainBaustein("brain-suche.js"), frage, verlauf, alles: Boolean(ENV.ANTHROPIC_API_KEY) }) : null,
  brainVorschlagen: ENV.ANTHROPIC_API_KEY ? claudeBrainVorschlag(ENV) : async ({ knoten, antwort }) => brainBaustein("brain-interview.js").vorschlagOhneKi({ knoten, antwort }),
});

const TYPEN = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2", ".md": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json" };
const CONFIG_JS = `window.PULS_CONFIG = { apiUrl: ""${BRAIN ? ", brain: true" : ""}${THEDEX ? ", thedex: true" : ""}${ZUGAENGE ? ", zugaenge: true" : ""} }; // lokaler Modus${BRAIN ? ", Brain AN" : ""}${THEDEX ? ", THEDEX AN" : ""}${ZUGAENGE ? ", Zugänge AN" : ""}\n`;

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      const teile = [];
      for await (const t of req) teile.push(t);
      const body = ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : Buffer.concat(teile);
      const anfrage = new Request(url, { method: req.method, headers: req.headers, body });
      const antwort = await app(anfrage, ENV);
      res.writeHead(antwort.status, Object.fromEntries(antwort.headers));
      if (antwort.body) {
        // Strom (z. B. /api/chat) Stück für Stück weiterreichen – so wie der Worker es tut
        const leser = antwort.body.getReader();
        res.on("close", () => leser.cancel().catch(() => {}));
        for (;;) {
          const { done, value } = await leser.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
      }
      res.end();
      console.log(`${req.method} ${url.pathname} -> ${antwort.status}`);
      return;
    }
    if (url.pathname === "/config.js") {
      res.writeHead(200, { "Content-Type": TYPEN[".js"], "Cache-Control": "no-store" });
      res.end(CONFIG_JS);
      return;
    }
    if (url.pathname === "/sw.js") {
      // App-Hülle: Prüfsummen frisch gerechnet – beim Entwickeln passt sie immer, und config.js ist hier eine andere
      res.writeHead(200, { "Content-Type": TYPEN[".js"], "Cache-Control": "no-store" });
      res.end(swText({ ersatz: { "config.js": CONFIG_JS } }));
      return;
    }
    const datei = appDatei(url.pathname);
    if (!datei) throw Object.assign(new Error(), { code: "ENOENT" });
    const inhalt = await readFile(join(WURZEL, datei));
    res.writeHead(200, { "Content-Type": TYPEN[extname(datei)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(inhalt);
  } catch (e) {
    res.writeHead(e.code === "ENOENT" ? 404 : 500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(e.code === "ENOENT" ? "Nicht gefunden" : "Fehler");
    if (e.code !== "ENOENT") console.log(`Fehler: ${e.name}`);
  }
}).listen(PORT, WLAN.length ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(`Puls lokal: http://localhost:${PORT}  (Zugangscode: ${ENV.PULS_ZUGANGSCODE === "test" ? "test" : "aus PULS_ZUGANGSCODE"})`);
  for (const a of WLAN) console.log(`Am Handy im selben WLAN: ${a}  (ohne https: ansehen und tippen ja, Mikrofon und Start ohne Netz nein)`);
  console.log(`Spracherkennung: ${process.env.PULS_WHISPER_CMD ? "lokal (Whisper)" : "Demo-Text"} · Strukturierung und Gespräch: ${ENV.ANTHROPIC_API_KEY ? `Claude (${Object.keys(AUFGABEN).map((a) => `${a}: ${modellFuer(ENV, a).modell}`).join(", ")})` : "Demo-Assistent ohne KI"}`);
  console.log(BRAIN ? `Brain: AN (${BRAIN_SERVER ? "gemeinsam, im Arbeitsspeicher dieses Servers" : "auf dem Gerät"}) · Demo: http://localhost:${PORT}/?demo=1#/brain` : "Brain: AUS");
});
