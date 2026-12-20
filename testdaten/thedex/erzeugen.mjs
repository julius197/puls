// Erzeugt die THEDEX-Testdateien in diesem Ordner – nur erfundene Personen (Nacht 20.12.2026).
// Aufruf: node testdaten/thedex/erzeugen.mjs
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const T = createRequire(import.meta.url)("../../thedex.js");
const ORDNER = new URL(".", import.meta.url);
const JETZT = Date.parse("2026-12-20T09:00:00Z");
const tp05 = { vorname: "Michael", nachname: "Mustermann", geburtsdatum: "1985-09-17", strasse: "Beispielstraße 88", plz: "90429", ort: "Nürnberg", telefon: "0911 000 0105" };
const erika = { vorname: "Erika", nachname: "Beispiel", geburtsdatum: "1978-06-12", strasse: "Lindenweg 3", plz: "90491", ort: "Nürnberg", telefon: "0911 000 0300" };
const dateien = {
  "NEU00001.TDX": T.beispielDatei({ person: erika, jetzt: JETZT }),
  "REZ00001.TDX": T.beispielDatei({ person: erika, verordnung: { rezeptdatum: "2026-12-17", diagnose: "LWS-Syndrom", icd10: ["M54.5"], heilmittel: "KG", anzahl: 6, frequenz: "2x wöchentlich", arzt: "Dr. med. Erfunden" }, jetzt: JETZT }),
  "BEK00001.TDX": T.beispielDatei({ person: tp05, jetzt: JETZT }),
  "UMZ00001.TDX": T.beispielDatei({ typ: "ClientChange", person: tp05, neu: { ...tp05, strasse: "Marktplatz 17", plz: "90403", telefon: "0911 000 0199" }, jetzt: JETZT }),
  "DOP00001.TDX": T.beispielDatei({ person: { ...tp05, geburtsdatum: "1961-04-03", strasse: "Fremdweg 1", plz: "90411" }, jetzt: JETZT }),
  "DEL00001.TDX": T.beispielDatei({ typ: "ClientDelete", person: tp05, jetzt: JETZT }),
  "OEM00001.TDX": T.kodieren(T.dekodieren(T.beispielDatei({ person: { ...erika, vorname: "Jörg", nachname: "Übermüller", strasse: "Ölweg 3" }, jetzt: JETZT })).replace("MessageCodePageInformation=ANSI", "MessageCodePageInformation=OEM"), "OEM"),
  "KAPUTT01.TDX": T.kodieren("Das ist keine THEDEX-Nachricht.\r\n"),
};
for (const [name, bytes] of Object.entries(dateien)) await writeFile(new URL(name, ORDNER), bytes);
console.log(`${Object.keys(dateien).length} Dateien geschrieben.`);
