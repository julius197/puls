// v2.6 – Name der Assistenz an EINER Stelle (marke.js). Philipp (09.12.2026): „Gabi“ ist ein Platzhalter und wird
// ersetzt. Geprüft wird: (1) marke.js setzt den Namen richtig ein (auch mit einem anderen Namen, „Gabi Diem“ – die echte
// Praxismanagerin im Praxiswissen – bleibt), (2) kein sichtbarer Text in Oberfläche, Demo, PDF oder Worker schreibt den
// Namen fest hin (Schutz gegen Rückfälle), (3) die KI-Anweisungen nehmen den Namen aus marke.js.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { CHAT_PROMPT } from "../src/chat.js";
import { KERNREGELN, KERNREGELN_HINWEIS } from "../src/kernregeln.js";

const require = createRequire(import.meta.url);
const MARKE = require("../../marke.js");
const QUELLE = readFileSync(new URL("../../marke.js", import.meta.url), "utf8");

/** marke.js mit anderem Namen laden – genau die eine Zeile geändert, wie beim echten Umbenennen. */
function mitNamen(name) {
  const quelle = QUELLE.replace(/const NAME = "Gabi";/, `const NAME = ${JSON.stringify(name)};`);
  expect(quelle).not.toBe(QUELLE);
  const modul = { exports: {} };
  new Function("module", "globalThis", quelle)(modul, {}); // eslint-disable-line no-new-func
  return modul.exports;
}

/** Grobe Liste der String-Literale einer JS-Datei (ohne Kommentare) – reicht für den Rückfall-Schutz. */
function texte(datei) {
  const s = readFileSync(new URL(datei, import.meta.url), "utf8");
  const ohneKommentare = s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
  return [...ohneKommentare.matchAll(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g)].map((m) => m[0]);
}
const ERLAUBT = /X-Gabi-Zugang|Gabi Diem|window\.Gabi\w*|\bGabi[A-Z]\w+/g; // technische Namen und die echte Praxismanagerin
/** Steht nach dem Entfernen der erlaubten Stellen noch „Gabi“ im Text? */
const festerName = (t) => /\bGabis?\b/.test(t.replace(ERLAUBT, ""));

describe("marke.js – Name an einer Stelle", () => {
  it("der Name steht genau einmal als Wert in marke.js", () => {
    expect(QUELLE.match(/const NAME = "[^"]+";/g)).toHaveLength(1);
    expect(MARKE.NAME).toBe("Gabi");
    expect(MARKE.GENITIV).toBe("Gabis");
  });

  it("einsetzen: bei „Gabi“ unverändert, mit anderem Namen ersetzt – „Gabi Diem“ bleibt", () => {
    const t = "Hallo, ich bin Gabi. Gabis Antwort. Praxismanagerin ist Gabi Diem.";
    expect(MARKE.einsetzen(t)).toBe(t);
    const nora = mitNamen("Nora");
    expect(nora.NAME).toBe("Nora");
    expect(nora.einsetzen(t)).toBe("Hallo, ich bin Nora. Noras Antwort. Praxismanagerin ist Gabi Diem.");
    expect(mitNamen("Max").einsetzen("Gabis Notiz")).toBe("Max’ Notiz");
  });

  it("kein sichtbarer Text in Oberfläche, Demo und PDF schreibt den Namen fest hin", () => {
    for (const datei of ["../../app.js", "../../demo.js", "../../pdf.js", "../../kern.js", "../../gespraeche.js", "../../aufnahme.js", "../../notizlogik.js"]) {
      const fest = texte(datei).filter(festerName);
      expect(fest, datei).toEqual([]);
    }
  });

  it("kein Text im Worker schreibt den Namen fest hin (KI-Anweisungen, Fehlermeldungen)", () => {
    for (const datei of ["../src/chat.js", "../src/app.js", "../src/strukturierung.js", "../src/notiz.js", "../src/brain.js", "../src/rezept.js", "../src/verlauf.js", "../src/dokumente.js"]) {
      let liste;
      try { liste = texte(datei); } catch (e) { if (e.code === "ENOENT") continue; throw e; }
      const fest = liste.filter(festerName);
      expect(fest, datei).toEqual([]);
    }
  });

  it("der Gesprächs-Prompt und die Kernregeln nehmen den Namen aus marke.js", () => {
    expect(CHAT_PROMPT.startsWith(`Du bist ${MARKE.NAME}, die digitale Assistenz`)).toBe(true);
    expect(KERNREGELN.some((r) => r.text.startsWith(`${MARKE.NAME} antwortet auf Deutsch`))).toBe(true);
    expect(KERNREGELN_HINWEIS).toContain(`im Code von ${MARKE.NAME}`);
  });
});
