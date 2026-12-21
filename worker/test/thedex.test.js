// Nacht 20.12.2026 – THEDEX-Austausch mit THEORG (Prototyp, Schalter `thedex` aus).
// Grundlage: THEDEX-Entwicklerinformation 2.1 (SOVDWAER, 15.01.2015). Testdateien sind selbst gebaut, nur erfundene Personen;
// sie haben die Eigenheiten der Beispiele aus der Spec (CTelephon statt CTelephone, CSex=F, Leerzeichen nach „=“).
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const T = require("../../thedex.js");
const P = require("../../praxislogik.js");

const JETZT = Date.parse("2026-12-20T21:30:00Z");
const ansi = (text) => T.kodieren(text.replace(/\n/g, "\r\n"), "ANSI");

const KOPF = (typ, cp = "ANSI") => `[Thedex]
ThedexVersionNumber=2.1
[Sender]
SenderIdentification=THEORG
SenderVerification=0000
SenderDescription=THEORG Praxis-Management (Testdatei)
SenderSoftwareVersionInformation=11.58
SenderLanIdentification=THEORG
[Message]
MessageType=${typ}
MessageCountryInformation=049
MessageCodePageInformation=${cp}
MessageDate=18122026
MessageTime=09:52
`;
const CLIENT = `[Client]
CSenderInternalIdentification=4711
CExternalIdentification=
CTitle=
CLastName=Testmüller
CFirstName=Jörg
CBirthday=03041961
CSex=F
CStreet=Übungsweg 7
CZip=10115
CTown=Teststadt
CTelephon=030 1234567
UserDefined=2
UserDefined1= Rückenschule
UserDefined2=
`;

const PATIENTEN = [
  { id: "a", kuerzel: "JT-01", vorname: "Jörg", nachname: "Testmüller", geburtsdatum: "1961-04-03", strasse: "Übungsweg 7", plz: "10115", ort: "Teststadt", telefon: "030 1234567" },
  { id: "b", kuerzel: "MM-01", vorname: "Michael", nachname: "Mustermann", geburtsdatum: "1970-01-01", strasse: "Hauptstr. 1", plz: "20095", ort: "Hamburg", telefon: "040 111111" },
  { id: "c", kuerzel: "MM-02", vorname: "Michael", nachname: "Mustermann", geburtsdatum: "1970-01-01", strasse: "Bergweg 2", plz: "80331", ort: "München", telefon: "089 222222" },
];

describe("THEDEX lesen (Spec 2.4/2.5)", () => {
  it("ClientNew: Stammdaten, Umlaute aus ANSI, Eigenheiten der Spec-Beispiele", () => {
    const n = T.nachrichtLesen(ansi(KOPF("ClientNew") + CLIENT), { dateiname: "00000001.TDX" });
    expect(n.ok).toBe(true);
    expect(n.typ).toBe("ClientNew");
    expect(n.zeichensatz).toBe("ANSI");
    expect(n.datum).toBe("2026-12-18");
    expect(n.zeit).toBe("09:52");
    expect(n.sender.id).toBe("THEORG");
    expect(n.person).toMatchObject({ vorname: "Jörg", nachname: "Testmüller", geburtsdatum: "1961-04-03", strasse: "Übungsweg 7", plz: "10115", ort: "Teststadt", telefon: "030 1234567", geschlecht: "w", theorgNr: "4711" });
    expect(n.person.zusatz).toEqual(["Rückenschule"]);
    expect(n.verordnung).toBe(null); // THEDEX kennt keine Rezeptdaten
    expect(T.wasTun(n)).toBe("karte");
  });

  it("Groß-/Kleinschreibung der Abschnitte und Schlüssel ist egal (Spec)", () => {
    const n = T.nachrichtLesen(ansi((KOPF("clientnew") + CLIENT).replace(/^\[(\w+)\]/gm, (_, a) => `[${a.toUpperCase()}]`).replace(/^CLastName/m, "clastname")));
    expect(n.ok).toBe(true);
    expect(n.typ).toBe("ClientNew");
    expect(n.person.nachname).toBe("Testmüller");
  });

  it("OEM (Codepage 850): Umlaute richtig", () => {
    const text = (KOPF("ClientNew", "OEM") + CLIENT).replace(/\n/g, "\r\n");
    const n = T.nachrichtLesen(T.kodieren(text, "OEM"));
    expect(n.zeichensatz).toBe("OEM");
    expect(n.person.nachname).toBe("Testmüller");
    expect(n.person.strasse).toBe("Übungsweg 7");
    // dieselben Bytes als ANSI gelesen wären falsch – der Zeichensatz kommt wirklich aus der Datei
    expect(T.dekodieren(T.kodieren("ü", "OEM"), "ANSI")).not.toBe("ü");
  });

  it("UTF-8 (selbst gebaute Datei): gelesen, aber mit Hinweis", () => {
    const n = T.nachrichtLesen(new TextEncoder().encode(KOPF("ClientNew") + CLIENT));
    expect(n.ok).toBe(true);
    expect(n.person.vorname).toBe("Jörg");
    expect(n.hinweise.join(" ")).toMatch(/UTF-8/);
  });

  it("ClientChange: bisher + neu, Änderungen einzeln", () => {
    const neu = CLIENT.replace("[Client]", "[ClientNewData]").replace("Übungsweg 7", "Marktplatz 17").replace("10115", "10117").replace("030 1234567", "030 7654321");
    const n = T.nachrichtLesen(ansi(KOPF("ClientChange") + CLIENT + neu));
    expect(n.ok).toBe(true);
    expect(n.aenderungen.map((a) => a.feld)).toEqual(["strasse", "plz", "telefon"]);
    expect(n.aenderungen[0]).toMatchObject({ alt: "Übungsweg 7", neu: "Marktplatz 17" });
    expect(T.rezeptRoh(n).strasse).toBe("Marktplatz 17"); // Formular zeigt den neuen Stand
  });

  it("ClientDelete und ClientReport werden nie still übernommen", () => {
    expect(T.wasTun(T.nachrichtLesen(ansi(KOPF("ClientDelete") + CLIENT)))).toBe("loeschen");
    const r = T.nachrichtLesen(ansi(`${KOPF("ClientReport") + CLIENT}[ReportData]\nReportDate=18122026\nReportTime=09:17\nReportDescription=Messung\nReportType=BMP\nReportFile=00010001.bmp\n`));
    expect(T.wasTun(r)).toBe("hinweis");
    expect(r.bericht).toMatchObject({ typ: "BMP", datei: "00010001.bmp", datum: "2026-12-18" });
  });

  it("Fehler: keine THEDEX-Datei, binär, leer, fehlende Pflichtabschnitte, falsches Datum, nur Nummer", () => {
    expect(T.nachrichtLesen(ansi("Hallo Welt")).ok).toBe(false);
    expect(T.nachrichtLesen(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0, 1, 2])).fehler[0]).toMatch(/keine THEDEX-Datei/);
    expect(T.nachrichtLesen(new Uint8Array([])).fehler[0]).toMatch(/leer/);
    expect(T.nachrichtLesen(ansi(KOPF("ClientNew"))).fehler[0]).toMatch(/\[Client\]/);
    expect(T.nachrichtLesen(ansi(KOPF("ClientNew") + CLIENT.replace("03041961", "31021961"))).fehler[0]).toMatch(/Geburtsdatum/);
    expect(T.nachrichtLesen(ansi(KOPF("Kaffee") + CLIENT)).fehler[0]).toMatch(/Nachrichtentyp/);
    const nurNummer = "[Client]\nCExternalIdentification=51-781451-78\n";
    expect(T.nachrichtLesen(ansi(KOPF("ClientNew") + nurNummer)).fehler[0]).toMatch(/nur eine Nummer/);
    expect(T.nachrichtLesen(new Uint8Array(T.MAX_BYTES + 1).fill(0x41)).fehler[0]).toMatch(/zu groß/);
  });

  it("Hinweise: falsche Endung, neuere Version, kaputte Zeilen, doppelter Abschnitt", () => {
    const n = T.nachrichtLesen(ansi(KOPF("ClientNew").replace("2.1", "3.0") + CLIENT + "Unsinn ohne Gleich\n[Client]\nCLastName=Anders\n"), { dateiname: "x.txt" });
    expect(n.ok).toBe(true);
    expect(n.person.nachname).toBe("Testmüller"); // der erste [Client] gilt
    const h = n.hinweise.join(" | ");
    expect(h).toMatch(/\.TDX/);
    expect(h).toMatch(/3\.0 ist neuer/);
    expect(h).toMatch(/übersprungen/);
    expect(h).toMatch(/doppelt/);
  });

  it("Annahme [PULS]: Rezeptdaten; [Cybex]: nur Diagnose und Arzt (Spec 3.2)", () => {
    const puls = "[PULS]\nPrescriptionDate=10122026\nDiagnosis=Lumbalgie\nICD10=M54.5\nRemedy=KG\nUnits=6\nFrequency=2x/Woche\nPhysician=Dr. Test\nUrgent=0\nTherapyReport=1\n";
    const n = T.nachrichtLesen(ansi(KOPF("ClientNew") + CLIENT + puls));
    expect(n.verordnung.quelle).toBe("PULS");
    expect(n.verordnung.werte).toMatchObject({ rezeptdatum: "2026-12-10", diagnose: "Lumbalgie", heilmittel: "KG", anzahl: "6", dringlich: false, therapiebericht: true });
    const c = T.nachrichtLesen(ansi(`${KOPF("ClientNew") + CLIENT}[Cybex]\nDiagnosis=Kreuzbandruptur\nReferphys=Dr. med. Test\n`));
    expect(c.verordnung).toMatchObject({ quelle: "Cybex", werte: { diagnose: "Kreuzbandruptur", arzt: "Dr. med. Test" } });
  });
});

describe("THEDEX → dieselbe Zuordnung wie beim Rezept-Foto (nie still)", () => {
  const auswerten = (text) => P.rezeptAuswerten({ roh: T.rezeptRoh(T.nachrichtLesen(ansi(text))), patienten: PATIENTEN, jetzt: JETZT });
  it("eindeutig: Name + Geburtsdatum + Adresse passen", () => {
    expect(auswerten(KOPF("ClientNew") + CLIENT).zuordnung.art).toBe("eindeutig");
  });
  it("Umzug (ClientChange): Name + Geburtsdatum passen, Adresse weicht ab → prüfen", () => {
    const neu = CLIENT.replace("[Client]", "[ClientNewData]").replace("Übungsweg 7", "Marktplatz 17");
    expect(auswerten(KOPF("ClientChange") + CLIENT + neu).zuordnung.art).toBe("pruefen");
  });
  it("zwei Michael Mustermann mit gleichem Geburtsdatum, Adresse fremd → mehrdeutig", () => {
    const mm = CLIENT.replace("Testmüller", "Mustermann").replace("Jörg", "Michael").replace("03041961", "01011970");
    expect(auswerten(KOPF("ClientNew") + mm).zuordnung.art).toBe("mehrdeutig");
  });
  it("Tippfehler im Namen → neu mit ähnlichem Vorschlag, nichts zugeordnet", () => {
    const z = auswerten(KOPF("ClientNew") + CLIENT.replace("Testmüller", "Testmuler")).zuordnung;
    expect(z.art).toBe("neu");
    expect(z.kandidaten.map((k) => k.id)).toEqual(["a"]);
  });
  it("Pflichtfelder: ohne [PULS] fehlen Diagnose und Rezeptdatum", () => {
    expect(auswerten(KOPF("ClientNew") + CLIENT).fehlt).toEqual(expect.arrayContaining(["Diagnose", "Rezeptdatum"]));
  });
});

describe("THEDEX schreiben (Export an THEORG)", () => {
  const patient = PATIENTEN[0];
  it("ClientReport mit PDF-Anhang: 8+3-Namen, ANSI, CRLF, liest sich zurück", () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
    const r = T.berichtNachricht({ patient, anhang: { bytes: pdf, typ: "PDF" }, beschreibung: "Therapiebericht – Knie", therapeut: "Tina Test", sender: { id: "Puls", beschreibung: "Puls Behandlungsnotizen", version: "2.10.0" }, jetzt: JETZT });
    expect(r.tdx.name).toMatch(/^[A-Z0-9]{8}\.TDX$/);
    expect(r.anhang.name).toBe(`${r.stamm}.PDF`);
    const text = T.dekodieren(r.tdx.bytes, "ANSI");
    expect(text).toContain("\r\n");
    expect(text).not.toMatch(/[^\r]\n/);
    expect(text).toContain("SenderIdentification=PULS");
    expect(text).toContain("MessageDate=20122026");
    expect(text).toContain("MessageTime=22:30"); // Berlin
    expect(text).toContain(`ReportFile=${r.stamm}.PDF`);
    expect(text).toContain("ReportDescription=Therapiebericht – Knie"); // Gedankenstrich gibt es in Windows-1252
    const zurueck = T.nachrichtLesen(r.tdx.bytes, { dateiname: r.tdx.name });
    expect(zurueck.ok).toBe(true);
    expect(zurueck.typ).toBe("ClientReport");
    expect(zurueck.person).toMatchObject({ vorname: "Jörg", nachname: "Testmüller", geburtsdatum: "1961-04-03", theorgNr: "JT-01" });
    expect(zurueck.bericht).toMatchObject({ typ: "PDF", therapeut: "Tina Test", datei: `${r.stamm}.PDF` });
  });
  it("ohne Geburtsdatum kein Export (Spec: Name + Geburtsdatum sind Pflicht)", () => {
    expect(() => T.berichtNachricht({ patient: { ...patient, geburtsdatum: "" }, anhang: { bytes: new Uint8Array(1), typ: "PDF" }, jetzt: JETZT })).toThrow(/Geburtsdatum/);
  });
  it("Werte ohne Zeilenumbruch und ohne „[“ am Anfang (sonst neuer Abschnitt)", () => {
    const r = T.berichtNachricht({ patient: { ...patient, strasse: "[Client]\nCLastName=Böse" }, anhang: { bytes: new Uint8Array(1), typ: "PDF" }, jetzt: JETZT });
    const zurueck = T.nachrichtLesen(r.tdx.bytes);
    expect(zurueck.person.nachname).toBe("Testmüller");
    expect(zurueck.hinweise.join(" ")).not.toMatch(/doppelt/);
  });
  it("Dateinamen nie doppelt (Zähler, Zeit)", () => {
    const namen = new Set(Array.from({ length: 30 }, (_, i) => T.dateiStamm(JETZT, i)));
    expect(namen.size).toBe(30);
    expect(T.dateiStamm(JETZT, 0)).not.toBe(T.dateiStamm(JETZT + 1000, 0));
    for (const n of namen) expect(n).toMatch(/^P[0-9A-Z]{7}$/);
  });
  it("Zeichen außerhalb von Windows-1252 werden ersetzt, nicht verschluckt", () => {
    expect(T.dekodieren(T.kodieren("Flexion → 110° ≥ gut 😀"), "ANSI")).toBe("Flexion -> 110° >= gut ?");
  });
  it("Sitzungsdokumentation: alle Sitzungen, offene Prüfpunkte, CRLF", () => {
    const notizen = [
      { erstellt_am: "2026-12-01T08:00:00Z", strukturiert: { befund: ["Flexion 90°"], massnahmen: ["MT"], verlauf: [], hausaufgaben: [], pruefung: [{ punkt: "Dosierung (unklar)", erledigt: false }, { punkt: "Seite", erledigt: true }] } },
      { erstellt_am: "2026-12-08T08:00:00Z", strukturiert: { befund: ["Flexion 110°"], massnahmen: ["KG"], verlauf: ["besser"], hausaufgaben: ["Bridging"] } },
    ];
    const t = T.sitzungenText({ patient, notizen, praxis: "PhysioWorks", jetzt: JETZT, datumText: (x) => x.slice(0, 10) });
    expect(t).toContain("Sitzung 1 · 2026-12-01");
    expect(t).toContain("Sitzung 2 · 2026-12-08");
    expect(t).toContain("Noch zu prüfen:\r\n  - Dosierung (unklar)");
    expect(t).not.toContain("- Seite");
    expect(t.split("\r\n").length).toBeGreaterThan(10);
  });
  it("ZIP: gültige Struktur und CRC", () => {
    const dateien = [{ name: "A.TXT", bytes: T.kodieren("Hallo") }, { name: "B.PDF", bytes: new Uint8Array([1, 2, 3]) }];
    const z = T.zip(dateien, JETZT);
    const dv = new DataView(z.buffer);
    expect(dv.getUint32(0, true)).toBe(0x04034b50);
    expect(dv.getUint32(14, true)).toBe(T.crc32(dateien[0].bytes));
    expect(T.crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926); // Prüfwert CRC-32
    const ende = z.length - 22;
    expect(dv.getUint32(ende, true)).toBe(0x06054b50);
    expect(dv.getUint16(ende + 10, true)).toBe(2);
  });
  it("Testdatei-Erzeuger: liest sich wie eine echte, mit [PULS]", () => {
    const b = T.beispielDatei({ person: patient, verordnung: { rezeptdatum: "2026-12-10", diagnose: "Lumbalgie", icd10: ["M54.5"], heilmittel: "KG", anzahl: 6 }, jetzt: JETZT });
    const n = T.nachrichtLesen(b, { dateiname: "TEST0001.TDX" });
    expect(n.ok).toBe(true);
    expect(n.hinweise).toEqual([]);
    expect(n.verordnung.werte.icd10).toBe("M54.5");
    const a = P.rezeptAuswerten({ roh: T.rezeptRoh(n), patienten: PATIENTEN, jetzt: JETZT });
    expect(a.rezept.icd10).toEqual(["M54.5"]);
    expect(a.fehlt).toEqual(["Telefonnummer"]); // das Foto-Format kennt kein Telefon – die Karte trägt es aus der Datei ein
    expect(n.person.telefon).toBe("030 1234567");
  });
});
