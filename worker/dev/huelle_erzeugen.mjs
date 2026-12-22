// v2.12 – trägt Version und Prüfsummen der App-Hülle in sw.js ein. Nach JEDER Änderung an einer ausgelieferten App-Datei:
//   cd worker && node dev/huelle_erzeugen.mjs
// Welche Dateien zur Hülle gehören, steht nirgends doppelt: gelesen aus index.html (Skripte, Stile, Zeichen), app.js
// (Brain-Dateien, PDF-Baustein), style.css (Schriften) und config.js (Schalter: ohne Brain keine Brain-Dateien, ohne THEDEX
// keine thedex.js). Der Test worker/test/huelle.test.js ist rot, solange sw.js nicht zum Stand der Dateien passt.
// Der lokale Server (dev/lokal.mjs) rechnet die Summen bei jeder Anfrage frisch – beim Entwickeln ist nichts zu tun.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const WURZEL = new URL("../../", import.meta.url);
export const SW_DATEI = fileURLToPath(new URL("sw.js", WURZEL));
const ANFANG = "// ▼ erzeugt";
const ENDE = "// ▲ erzeugt";

const schalter = (config, name) => new RegExp(`\\b${name}:\\s*true\\b`).test(config);

/** Alle Adressen der Hülle (mit ?v=), so wie die Seite sie anfragt. lies(datei) → Inhalt als Text. */
export function huellenNamen(lies) {
  const seite = lies("index.html");
  const app = lies("app.js");
  const config = lies("config.js");
  const version = (app.match(/const VERSION = "([^"]+)"/) || [])[1];
  if (!version) throw new Error("VERSION fehlt in app.js");
  const namen = new Set(["index.html"]);
  for (const [, a] of seite.matchAll(/<script src="([^"]+)"/g)) namen.add(a);
  for (const [, a] of seite.matchAll(/<link rel="(?:stylesheet|icon|preload)" href="([^"]+)"/g)) namen.add(a);
  for (const [, a] of lies("style.css").matchAll(/url\("(assets\/[^"]+)"\)/g)) namen.add(a);
  if (schalter(config, "brain")) {
    const liste = (app.match(/const BRAIN_DATEIEN = \[([^\]]+)\]/) || [])[1];
    if (!liste) throw new Error("BRAIN_DATEIEN fehlt in app.js");
    for (const [, d] of liste.matchAll(/"([^"]+)"/g)) namen.add(`${d}?v=${version}`);
  }
  if (schalter(config, "thedex")) namen.add(`thedex.js?v=${version}`);
  const pdf = app.match(/"(vendor\/jspdf[^"]+)"/);
  if (!pdf) throw new Error("PDF-Baustein fehlt in app.js");
  namen.add(pdf[1]);
  return { version, namen: [...namen] };
}

/** sw.js mit frisch gerechnetem Block. ersatz: { "config.js": "…" } für Dateien, die anders ausgeliefert werden (lokal). */
export function swText({ ersatz = {} } = {}) {
  const roh = (datei) => (datei in ersatz ? Buffer.from(ersatz[datei], "utf8") : readFileSync(new URL(datei, WURZEL)));
  const { version, namen } = huellenNamen((d) => roh(d).toString("utf8"));
  const zeilen = namen.map((n) => `  ${JSON.stringify(n)}: "${createHash("sha256").update(roh(n.split("?")[0])).digest("base64")}",`);
  const block = `${ANFANG}\nconst VERSION = ${JSON.stringify(version)};\nconst HUELLE = {\n${zeilen.join("\n")}\n};\n${ENDE}`;
  const alt = readFileSync(SW_DATEI, "utf8");
  const a = alt.indexOf(ANFANG);
  const e = alt.indexOf(ENDE);
  if (a < 0 || e < a) throw new Error("Marken fehlen in sw.js");
  return alt.slice(0, a) + block + alt.slice(e + ENDE.length);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const neu = swText();
  const anders = neu !== readFileSync(SW_DATEI, "utf8");
  if (anders) writeFileSync(SW_DATEI, neu);
  console.log(anders ? "sw.js neu geschrieben." : "sw.js passt schon.");
}
