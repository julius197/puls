// v2.10 (17.12.2026) – Julius' Funde aus dem eigenen Test:
//   (1) „Von Hand eintragen“ landete als Nachricht bei Puls, und Puls kannte die eigene Funktion nicht
//   (2) Therapiebericht TP-04: FBA mit 9 Werten, aber nur 8 Quellen; 24 Sitzungen ab 17.10. unter EINEM Rezept vom 20.11.
//       über 10 Einheiten; Quellen-Kürzel im Text, „Pat.:“-Präfixe, „Aktueller Stand“ wiederholt den Verlauf, keine Empfehlung
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { CHAT_PROMPT, BERICHT_PROMPT, BERICHT_SCHEMA, berichtEingabe } from "../src/chat.js";
import { BRAIN_PROMPT } from "../src/chat.js";
import { FAEHIGKEITEN } from "../src/faehigkeiten.js";

const require = createRequire(import.meta.url);
const P = require("../../praxislogik.js");
const DEMO = require("../../demo.js");

const TAG = 86400000;
const JETZT = Date.parse("2026-12-14T12:00:00Z");

/** TP-04 wie live (Seed vom 14.12.): 24 Sitzungen ab 17.10., Rezepte vom 13.10. (MT, 10) und 20.11. (KG, 10). */
function tp04() {
  const d = DEMO.startDaten(JETZT);
  const patient = d.patienten.find((p) => p.kuerzel === "TP-04");
  const notizen = d.notizen.filter((n) => n.patient_id === patient.id).sort((a, b) => a.erstellt_am.localeCompare(b.erstellt_am));
  const verordnungen = d.verordnungen.filter((v) => v.patient_id === patient.id).sort((a, b) => b.rezeptdatum.localeCompare(a.rezeptdatum));
  return { patient, notizen, verordnungen };
}

describe("Sitzungen je Rezept (abrechnungsrelevant)", () => {
  it("TP-04: 24 Sitzungen, zwei Rezepte – 1–10 zum ersten, 15–24 zum zweiten, 11–14 zu keinem", () => {
    const { notizen, verordnungen } = tp04();
    expect(notizen).toHaveLength(24);
    const z = P.sitzungenZuRezepten(notizen, verordnungen);
    expect(z.rezepte.map((r) => [r.rezeptdatum, P.bereiche(r.sitzungen)])).toEqual([["2026-10-13", "1–10"], ["2026-11-20", "15–24"]]);
    expect(z.ohneRezept).toEqual([11, 12, 13, 14]);
  });

  it("älteres Rezept mit freien Einheiten wird zuerst aufgebraucht, ohne Datum gibt es keine Sitzungen", () => {
    const n = (tag) => ({ id: `n${tag}`, erstellt_am: new Date(Date.UTC(2026, 10, tag, 9)).toISOString() });
    const notizen = [n(2), n(4), n(6), n(8), n(10)];
    const z = P.sitzungenZuRezepten(notizen, [
      { rezeptdatum: "2026-11-05", anzahl: 6, diagnose: "neu" },
      { rezeptdatum: "2026-11-01", anzahl: 3, diagnose: "alt" },
      { rezeptdatum: "", anzahl: 10, diagnose: "ohne Datum" },
    ]);
    expect(z.rezepte.map((r) => [r.diagnose, r.sitzungen])).toEqual([["alt", [1, 2, 3]], ["neu", [4, 5]], ["ohne Datum", []]]);
    expect(z.ohneRezept).toEqual([]);
  });

  it("später Behandlungsbeginn (über 28 Tage, dringlich 14) wird markiert", () => {
    const notizen = [{ id: "a", erstellt_am: "2026-12-10T09:00:00Z" }];
    expect(P.sitzungenZuRezepten(notizen, [{ rezeptdatum: "2026-11-01", anzahl: 6 }]).rezepte[0].spaeterBeginn).toBe(28);
    expect(P.sitzungenZuRezepten(notizen, [{ rezeptdatum: "2026-11-20", anzahl: 6, dringlich: true }]).rezepte[0].spaeterBeginn).toBe(14);
    expect(P.sitzungenZuRezepten(notizen, [{ rezeptdatum: "2026-11-20", anzahl: 6 }]).rezepte[0].spaeterBeginn).toBe(0);
  });
});

describe("Messwerte: ein Wert ↔ eine Sitzung", () => {
  it("FBA mit 9 Werten behält alle 9 Sitzungen (v2.9 schnitt Quellen bei 8 ab)", () => {
    const { notizen } = tp04();
    const fba = notizen.map((n, i) => ({ nr: i + 1, z: (n.strukturiert.befund || []).find((x) => /^FBA/.test(x)) })).filter((x) => x.z);
    expect(fba).toHaveLength(9);
    const { messwerte, verworfen } = P.messwerteBauen([{ name: "Finger-Boden-Abstand", einheit: "cm", werte: fba.map((x) => ({ sitzung: x.nr, wert: x.z.replace(/\D/g, "") })) }], notizen);
    expect(verworfen).toBe(0);
    expect(messwerte[0].werte.map((w) => w.nr)).toEqual(fba.map((x) => x.nr));
    expect([messwerte[0].beginn.wert, messwerte[0].ende.wert]).toEqual(["40", "10"]);
    expect(P.messwertZeile(messwerte[0])).toBe("Finger-Boden-Abstand: 40 cm → 10 cm");
  });

  it("falsch zugeordnete Werte (Zahl steht nicht in der Sitzung), unbekannte Sitzungen und Doppelte fallen weg – gezählt", () => {
    const { notizen } = tp04();
    const { messwerte, verworfen } = P.messwerteBauen([{ name: "FBA", einheit: "cm", werte: [
      { sitzung: 1, wert: "40" }, { sitzung: 2, wert: "38" } /* S2 hat keinen FBA */, { sitzung: 99, wert: "10" }, { sitzung: 1, wert: "40" }, { sitzung: 3, wert: "37" },
    ] }], notizen);
    expect(messwerte[0].werte.map((w) => [w.nr, w.wert])).toEqual([[1, "40"], [3, "37"]]);
    expect(verworfen).toBe(3);
  });

  it("die Demo liest NRS, FBA und Lasègue aus den Notizen – Lasègue mit „(unklar)“", () => {
    const { notizen } = tp04();
    const roh = P.demoMesswerte(notizen);
    const { messwerte } = P.messwerteBauen(roh, notizen);
    expect(messwerte.map(P.messwertZeile)).toEqual([
      "Schmerz (NRS): 7 → 2",
      "Finger-Boden-Abstand: 40 cm → 10 cm",
      "Lasègue links: positiv bei 45° → negativ bei 70° (unklar)",
    ]);
  });
});

describe("Bericht Format 3 – lesbar in 30 Sekunden", () => {
  const bauen = (inhalt) => {
    const { patient, notizen, verordnungen } = tp04();
    return P.berichtBauen({ patient, verordnung: verordnungen[0], verordnungen, notizen, inhalt, erstellt: JETZT });
  };

  it("TP-04 (Demo-Inhalt): Kopf mit Praxis und Berichtsdatum, Rezepte mit ihren Sitzungen, keine Kürzel im Text, kein „Pat.:“", () => {
    const { notizen } = tp04();
    const b = bauen(DEMO.demoBerichtInhalt({ notizen }));
    expect(b).toMatchObject({ format: 3, anzahl: 24, praxis: { name: "PhysioWorks" }, ohne_rezept: [11, 12, 13, 14] });
    const text = P.berichtAlsText(b);
    const rumpf = text.split("\nBelege")[0];
    expect(rumpf).not.toMatch(/\[S\d|\bS\d+\b/); // Quellen nur unter „Belege“
    expect(text).not.toMatch(/Pat\.:/);
    expect(rumpf).toContain("Berichtsdatum 14.12.2026");
    expect(rumpf).toMatch(/Rezept vom 13\.10\.2026: MT, 10 Einheiten.*Sitzungen 1–10 \(10 von 10\)/);
    expect(rumpf).toMatch(/Rezept vom 20\.11\.2026: KG, KG-Gerät, 10 Einheiten.*Sitzungen 15–24 \(10 von 10\)/);
    expect(rumpf).toContain("Sitzungen 11–14");
    expect(rumpf).toContain("keinem Rezept zuzuordnen");
    expect(rumpf).toContain("Finger-Boden-Abstand: 40 cm → 10 cm");
    expect(rumpf).toContain(P.OHNE_EMPFEHLUNG);
    // Abschnitte in der festgelegten Reihenfolge
    const titel = P.BERICHT_ABSCHNITTE.map(([, t]) => t);
    const pos = titel.map((t) => rumpf.indexOf(`\n${t}\n`));
    expect(pos.every((x) => x > 0)).toBe(true);
    expect([...pos].sort((x, y) => x - y)).toEqual(pos);
    // Aktueller Stand wiederholt den Verlauf nicht
    const a = (id) => b.abschnitte.find((x) => x.id === id).punkte.map((p) => p.text);
    expect(a("aktueller_stand").filter((t) => a("verlauf").includes(t))).toEqual([]);
  });

  it("„Pat.:“ wird zur Patientenangabe, angehängte [S1, S3] und doppelte Punkte fallen weg, Quellen ohne Obergrenze 8", () => {
    const b = bauen({ verlauf: [{ text: "Pat.: Büroarbeit ganztags möglich [S24]", quellen: [24], angabe_patient: false }, { text: "Ausstrahlung weg", quellen: [1, 3, 6, 9, 12, 15, 18, 21, 24], angabe_patient: false }] });
    const v = b.abschnitte.find((x) => x.id === "verlauf").punkte;
    expect(v[0]).toMatchObject({ text: "Büroarbeit ganztags möglich", patient: true });
    expect(v[1].quellen).toHaveLength(9);
    expect(P.punktText(v[0])).toBe("„Büroarbeit ganztags möglich“ (Angabe Patient)");
  });

  it("Empfehlung nur aus dem Diktat: fehlt sie, steht sie als offener Punkt – sonst nicht", () => {
    const ohne = bauen({});
    expect(ohne.abschnitte.find((x) => x.id === "offen").punkte.map((p) => p.text)).toContain(P.OHNE_EMPFEHLUNG);
    const mit = bauen({ empfehlung: [{ text: "Weiterbehandlung mit Folgerezept KG", quellen: [24], angabe_patient: false }] });
    expect(mit.abschnitte.find((x) => x.id === "offen").punkte.map((p) => p.text)).not.toContain(P.OHNE_EMPFEHLUNG);
    expect(mit.abschnitte.find((x) => x.id === "empfehlung").punkte[0].text).toBe("Weiterbehandlung mit Folgerezept KG");
  });

  it("alte Berichte (Format 2) werden weiter als Text ausgegeben", () => {
    const alt = { format: 2, titel: "Therapiebericht", kuerzel: "TP-01", anzahl: 1, von: "2026-11-01T10:00:00Z", bis: "2026-11-01T10:00:00Z", verordnung: null, abschnitte: [{ id: "verlauf", titel: "Behandlungsverlauf", punkte: [{ text: "x", quellen: [{ nr: 1, datum: "2026-11-01T10:00:00Z" }] }] }] };
    expect(P.berichtAlsText(alt)).toContain("- x [S1]");
  });

  it("Bericht-KI: Schema verlangt Messwerte, Empfehlung und Patientenangabe; die Eingabe nennt alle Rezepte mit Sitzungen", () => {
    expect(BERICHT_SCHEMA.required).toEqual(expect.arrayContaining(["messwerte", "empfehlung"]));
    expect(BERICHT_SCHEMA.properties.verlauf.items.required).toContain("angabe_patient");
    expect(BERICHT_PROMPT).toContain("eine Sitzung je Wert");
    expect(BERICHT_PROMPT).toContain("Nie selbst eine Empfehlung ableiten");
    const { notizen, verordnungen } = tp04();
    const ein = berichtEingabe({ verdichtung: P.verlaufVerdichten(notizen), verordnungen, notizen, kuerzel: "TP-04" });
    expect(ein).toContain("Rezeptdatum: 13.10.2026; Heilmittel: MT; 10 Einheiten; Sitzungen 1–10");
    expect(ein).toContain("Rezeptdatum: 20.11.2026; Heilmittel: KG, KG-Gerät; 10 Einheiten; Therapiebericht angefordert; Sitzungen 15–24");
    expect(ein).toContain("ohne Rezept: Sitzungen 11–14");
  });
});

describe("Puls kennt die eigenen Funktionen", () => {
  it("BEDIENUNG nennt „Von Hand eintragen“ – im Gespräch und im Brain-Modus; Bedienfragen sind dort keine Lücke", () => {
    for (const p of [CHAT_PROMPT, BRAIN_PROMPT]) {
      expect(p).toContain("„Von Hand eintragen“");
      expect(p).toContain("„Einstellungen“");
    }
    expect(BRAIN_PROMPT).toContain("beantwortest du aus BEDIENUNG – nie als Lücke");
  });

  it("Fähigkeiten-Register: Rezept auch von Hand", () => {
    const r = FAEHIGKEITEN.find((f) => f.id === "rezept-foto");
    expect(r.name).toBe("Rezept fotografieren oder von Hand eintragen");
    expect(r.beschreibung).toContain("Von Hand eintragen");
  });

  it("Demo: „Rezept von Hand eintragen“ ist eine Bedienfrage, keine Praxisfrage – mit und ohne Brain", () => {
    for (const t of ["Rezept von Hand eintragen", "Wie trage ich ein Rezept von Hand ein?", "kann ich das rezept manuell eintippen"]) {
      expect(DEMO.absichtErkennen(t, []).text, t).toMatch(/„Von Hand eintragen“/);
    }
    expect(DEMO.absichtErkennen("Brauche ich ein Rezept für Osteopathie?", []).text).toMatch(/Selbstzahler/);
  });
});

describe("v2.10 PDF (Format 3): Arzt liest in 30 Sekunden", () => {
  const PDF = require("../../pdf.js");
  const { jsPDF } = require("../../vendor/jspdf.umd.min.js");
  const seitenText = (doc, seite) => [...doc.internal.pages[seite].join("\n").matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)]
    .map((m) => m[1].replace(/\\([()\\])/g, "$1").replace(/\x96/g, "–").replace(/\x95/g, "•")).join("\n");

  it("Kopf, Rezepte mit Sitzungen, ohne Rezept, Messwerte, keine Quellen im Fließtext; Belege nur im Anhang", () => {
    const { patient, notizen, verordnungen } = tp04();
    const b = P.berichtBauen({ patient, verordnung: verordnungen[0], verordnungen, notizen, inhalt: DEMO.demoBerichtInhalt({ notizen }), erstellt: JETZT });
    const doc = PDF.berichtErstellen(b, { jsPDF });
    const seiten = doc.getNumberOfPages();
    const alles = Array.from({ length: seiten }, (_, i) => seitenText(doc, i + 1)).join("\n");
    for (const teil of ["PhysioWorks", "Therapiebericht", "Berichtsdatum", "Michael Mustermann", "Bandscheibenvorfall L4/L5", "Sitzungen 1–10", "Sitzungen 15–24", "Ohne Rezept", "Sitzungen 11–14", "Befund bei Behandlungsbeginn", "Therapieverlauf", "Finger-Boden-Abstand", "Empfehlung", "Offene Punkte", "Testversion – Testdaten"]) {
      expect(alles.toLowerCase()).toContain(teil.toLowerCase()); // Kopf-Beschriftungen stehen in Großbuchstaben
    }
    expect(alles).not.toMatch(/Pat\.:/);
    expect(alles).not.toMatch(/\[S\d/);
    // Belege stehen erst im Anhang, nach den offenen Punkten
    const anhang = alles.indexOf("Belege");
    expect(anhang).toBeGreaterThan(alles.indexOf("Offene Punkte"));
    expect(PDF.berichtDateiname(b)).toMatch(/^PhysioWorks_Therapiebericht_TP-04_\d{4}-\d\d-\d\d\.pdf$/);
  });

  it("Nacht 20.12.: der Bericht selbst passt auf Seite 1 – Belege als Anhang ab Seite 2; fehlende Empfehlung steht nur einmal", () => {
    const { patient, notizen, verordnungen } = tp04();
    const b = P.berichtBauen({ patient, verordnung: verordnungen[0], verordnungen, notizen, inhalt: DEMO.demoBerichtInhalt({ notizen }), erstellt: JETZT });
    const doc = PDF.berichtErstellen(b, { jsPDF });
    const eins = seitenText(doc, 1);
    for (const [, titel] of P.BERICHT_ABSCHNITTE) expect(eins, titel).toContain(titel);
    expect(eins).toContain("Bitte vor dem Versand fachlich prüfen");
    expect(eins).not.toContain("Belege");
    expect(doc.getNumberOfPages()).toBe(2);
    expect(seitenText(doc, 2)).toMatch(/^PhysioWorks · Therapiebericht · TP-04[\s\S]*Anhang · Belege/);
    expect(eins.match(/Keine Empfehlung diktiert/g)).toHaveLength(1);
    // die Reihenfolge im PDF folgt BERICHT_ABSCHNITTE
    const pos = P.BERICHT_ABSCHNITTE.map(([, t]) => eins.indexOf(`\n${t}`));
    expect([...pos].sort((x, y) => x - y)).toEqual(pos);
  });

  it("Nacht 20.12.: ohne Belege eine einzige Seite; sehr langer Bericht läuft sauber auf Seite 2 weiter", () => {
    const { patient, notizen, verordnungen } = tp04();
    // v2.11: Eigenübungen und offene Prüfpunkte kommen (mit Beleg) aus den Notizen – hier Notizen ohne beides
    const ohne = notizen.map((n) => ({ ...n, strukturiert: { ...n.strukturiert, hausaufgaben: [], unklar: [] } }));
    const kurz = P.berichtBauen({ patient, verordnung: verordnungen[0], verordnungen, notizen: ohne, inhalt: { massnahmen: ["KG"] }, erstellt: JETZT });
    expect(PDF.berichtErstellen(kurz, { jsPDF }).getNumberOfPages()).toBe(1);
    const viel = {};
    for (const [id] of P.BERICHT_ABSCHNITTE) viel[id] = Array.from({ length: 12 }, (_, i) => ({ text: `${id} Punkt ${i + 1} mit etwas längerem Text, damit die Zeile bricht und der Platz knapp wird`, quellen: [1] }));
    const lang = P.berichtBauen({ patient, verordnung: verordnungen[0], verordnungen, notizen: ohne.map((n) => ({ ...n, strukturiert: { ...n.strukturiert, hausaufgaben: Array.from({ length: 12 }, (_, i) => `hausaufgaben Punkt ${i + 1}`) } })), inhalt: viel, erstellt: JETZT });
    const doc = PDF.berichtErstellen(lang, { jsPDF });
    const alles = Array.from({ length: doc.getNumberOfPages() }, (_, i) => seitenText(doc, i + 1)).join("\n");
    expect(doc.getNumberOfPages()).toBeGreaterThan(2);
    for (const [id] of P.BERICHT_ABSCHNITTE) expect(alles).toContain(`${id} Punkt 12`);
    expect(alles.indexOf("Anhang · Belege")).toBeGreaterThan(alles.indexOf("offen Punkt 12"));
  });
});

describe("v2.10 Klassik-Test: Demo-Assistent versteht schnelle Schreibweisen", () => {
  it("Tippfehler und Umgangssprache → Funktion statt Brain-Lücke; „Rezeption“ ist kein Rezept", () => {
    for (const t of ["rezpet per hand eintragn??", "wie trag ich n rezept von hand ein", "rezept per hand"]) {
      expect(DEMO.absichtErkennen(t, []).text, t).toMatch(/„Von Hand eintragen“/);
    }
    for (const t of ["wie meld ich mich ab", "wo kann ich mich abmelden", "ausloggen"]) {
      expect(DEMO.absichtErkennen(t, []).text, t).toMatch(/„Abmelden“/);
    }
    expect((DEMO.absichtErkennen("wer sitzt heute an der rezeption", []) || {}).text || "").not.toMatch(/Rezept/);
  });
});
