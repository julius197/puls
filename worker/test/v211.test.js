// v2.11 (21.12.2026) – Funde F1–F5 aus dem Test mit echtem Claude (20.12.) und die doppelte Zeile in der Bericht-Karte.
// Die Texte der KI sind hier die, die Claude im Test wirklich geliefert hat.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { BERICHT_PROMPT, BRAIN_PROMPT, CHAT_PROMPT, WERKZEUGE, erstelleWerkzeuge } from "../src/chat.js";

const require = createRequire(import.meta.url);
const P = require("../../praxislogik.js");
const DEMO = require("../../demo.js");
const JETZT = Date.parse("2026-12-14T12:00:00Z");

function akte(kuerzel) {
  const d = DEMO.startDaten(JETZT);
  const patient = d.patienten.find((p) => p.kuerzel === kuerzel);
  const notizen = d.notizen.filter((n) => n.patient_id === patient.id).sort((a, b) => a.erstellt_am.localeCompare(b.erstellt_am));
  const verordnungen = d.verordnungen.filter((v) => v.patient_id === patient.id).sort((a, b) => b.rezeptdatum.localeCompare(a.rezeptdatum));
  return { patient, notizen, verordnungen };
}
const pt = (text, quellen, angabe_patient = false) => ({ text, quellen, angabe_patient });
function bericht(kuerzel, inhalt) {
  const { patient, notizen, verordnungen } = akte(kuerzel);
  const b = P.berichtBauen({ patient, verordnung: verordnungen[0] || null, verordnungen, notizen, inhalt, erstellt: JETZT });
  return { b, punkte: (id) => b.abschnitte.find((a) => a.id === id).punkte, texte: (id) => b.abschnitte.find((a) => a.id === id).punkte.map((p) => p.text) };
}

/** Eigene Sitzungen aus lauter Abschnitten. */
const sitzung = (i, s) => ({ id: `n${i}`, erstellt_am: new Date(Date.UTC(2026, 10, 1 + i, 9)).toISOString(), strukturiert: { befund: [], massnahmen: [], verlauf: [], hausaufgaben: [], unklar: [], ...s } });

describe("F1: Anführungszeichen nur für wörtlich notierte Patientenangaben", () => {
  it("Zusammenfassungen von Claude verlieren die Anführungszeichen, der Text bleibt", () => {
    for (const [k, text, q] of [
      ["TP-02", "Schmerz bei Überkopfarbeit rückläufig", [1, 2]],
      ["TP-05", "Schmerz beim Treppensteigen rückläufig", [1, 2]],
      ["TP-05", "Treppensteigen weiterhin schmerzhaft, geringere Intensität", [2]],
      ["TP-04", "Schmerz LWS schrittweise rückläufig", [1, 8, 16, 24]],
    ]) expect(bericht(k, { verlauf: [pt(text, q, true)] }).punkte("verlauf")[0], text).toMatchObject({ text, patient: false });
  });

  it("wörtliche Angaben bleiben Zitate – auch gekürzt am Stück, mit „Pat.:“ davor oder zwei mit Strichpunkt", () => {
    for (const [k, text, q] of [
      ["TP-04", "Büroarbeit ganztags möglich", [24]],
      ["TP-04", "Pat.: wieder 30 min Gehen ohne Schmerz", [20]],
      ["TP-04", "Schmerz LWS mit Ausstrahlung ins linke Bein", [1]],
      ["TP-02", "Schmerz bei Überkopfarbeit", [1]],
      ["TP-04", "wieder 30 min Gehen ohne Schmerz; Büroarbeit ganztags möglich", [20, 24]],
    ]) expect(bericht(k, { verlauf: [pt(text, q, true)] }).punkte("verlauf")[0].patient, text).toBe(true);
  });

  it("falsche Belegsitzung, ohne Beleg, Befund der Therapeutin oder weggelassenes „keine“ → kein Zitat", () => {
    for (const [k, text, q] of [
      ["TP-04", "Büroarbeit ganztags möglich", [3]],
      ["TP-04", "Büroarbeit ganztags möglich", []],
      ["TP-04", "Ausstrahlung ins Bein nicht mehr vorhanden", [12]], // steht nicht als „Pat.:“ da
      ["TP-03", "Ausstrahlung ins Bein", [1]], // notiert ist „keine Ausstrahlung ins Bein“
    ]) expect(bericht(k, { verlauf: [pt(text, q, true)] }).punkte("verlauf")[0].patient, text).toBe(false);
  });

  it("die Demo behält ihre Zitate (Texte direkt aus den Notizen)", () => {
    const { notizen } = akte("TP-04");
    const { b } = bericht("TP-04", DEMO.demoBerichtInhalt({ notizen }));
    expect(b.abschnitte.flatMap((a) => a.punkte).filter((p) => p.patient).length).toBeGreaterThanOrEqual(2);
  });
});

describe("F2: „Befund bei Behandlungsbeginn“ nur aus dem Beginn", () => {
  it("TP-03: ISG aus Sitzung 2 (der letzten) wandert zum Befund zum Berichtszeitpunkt, der Beleg bleibt", () => {
    const r = bericht("TP-03", { ausgangsbefund: [pt("Muskulärer Hartspann paravertebral lumbal", [1]), pt("ISG links oder rechts (unklar) etwas blockiert", [2])] });
    expect(r.texte("ausgangsbefund")).toEqual(["Muskulärer Hartspann paravertebral lumbal"]);
    expect(r.punkte("aktueller_stand")[0]).toMatchObject({ text: "ISG links oder rechts (unklar) etwas blockiert", quellen: [{ nr: 2 }] });
  });

  it("aus einer mittleren Sitzung → Therapieverlauf, hinter den eigenen Punkten und nie doppelt", () => {
    const r = bericht("TP-04", { ausgangsbefund: [pt("Ausstrahlung ins Bein nicht mehr vorhanden", [12]), pt("Gangbild sicher", [14])], verlauf: [pt("Gehstrecke länger", [20]), pt("Gangbild sicher", [14])] });
    expect(r.texte("ausgangsbefund")).toEqual([]);
    expect(r.texte("verlauf")).toEqual(["Gehstrecke länger", "Gangbild sicher", "Ausstrahlung ins Bein nicht mehr vorhanden"]);
  });

  it("falscher Beleg: Claude nennt S1, der Inhalt steht aber nur in S2 → Beleg berichtigt und verschoben; gemischte Belege werden gekürzt", () => {
    const r = bericht("TP-03", { ausgangsbefund: [pt("ISG links oder rechts (unklar) etwas blockiert", [1]), pt("Muskulärer Hartspann lumbal", [1, 2])] });
    expect(r.punkte("aktueller_stand")[0]).toMatchObject({ text: "ISG links oder rechts (unklar) etwas blockiert", quellen: [{ nr: 2 }] });
    expect(r.punkte("ausgangsbefund")).toMatchObject([{ text: "Muskulärer Hartspann lumbal", quellen: [{ nr: 1 }] }]);
    expect(r.punkte("ausgangsbefund")[0].quellen).toHaveLength(1);
  });

  it("steht der erste Befund erst in Sitzung 2, bleibt er am Beginn; Punkte ohne Beleg bleiben auch", () => {
    const notizen = [sitzung(0, { befund: ["Erstbefund"], massnahmen: ["Aufklärung"] }), sitzung(1, { befund: ["Schwellung Knie rechts"] }), sitzung(2, { befund: ["Schwellung weg"] })];
    const b = P.berichtBauen({ patient: { kuerzel: "X" }, notizen, erstellt: JETZT, inhalt: { ausgangsbefund: [pt("Schwellung Knie rechts", [2]), pt("ohne Beleg", []), pt("Schwellung weg", [3])] } });
    expect(b.abschnitte.find((a) => a.id === "ausgangsbefund").punkte.map((p) => p.text)).toEqual(["Schwellung Knie rechts", "ohne Beleg"]);
  });
});

describe("F3: Zählungen und Pläne sind kein Befund", () => {
  it("„3. Behandlung“, „Sitzung 4“, „Erstbefund“ fallen weg – echte Befunde mit Zahlen nicht", () => {
    const r = bericht("TP-01", { ausgangsbefund: [pt("3. Behandlung", [1]), pt("Erstbefund", [1]), pt("Sitzung 4", [1]), pt("Leichte Schwellung medialer Gelenkspalt", [1]), pt("Nach 3. Behandlung schmerzfrei", [1])] });
    expect(r.texte("ausgangsbefund")).toEqual(["Leichte Schwellung medialer Gelenkspalt", "Nach 3. Behandlung schmerzfrei"]);
  });

  it("TP-02: Plan für den nächsten Termin → Offene Punkte; Hausaufgaben „bis zum nächsten Termin“ bleiben", () => {
    const plan = "Kraft Rotatorenmanschette für nächsten Termin zur Testung vorgesehen";
    const r = bericht("TP-02", { aktueller_stand: [pt("Abduktion bis 130°", [2]), pt(plan, [2])], hausaufgaben: [pt("Pendeln täglich bis zum nächsten Termin", [2])] });
    expect(r.texte("aktueller_stand")).toEqual(["Abduktion bis 130°"]);
    expect(r.texte("offen")).toContain(plan);
    expect(r.texte("hausaufgaben")).toEqual(["Pendeln täglich bis zum nächsten Termin"]);
  });

  it("Regeln stehen auch im Bericht-Prompt", () => {
    expect(BERICHT_PROMPT).toContain("wörtlich und am Stück");
    expect(BERICHT_PROMPT).toContain("nur aus der ersten Sitzung mit Befund");
    expect(BERICHT_PROMPT).toContain("was für den nächsten Termin geplant ist");
    expect(BERICHT_PROMPT).toContain("„3. Behandlung“");
  });
});

describe("Schwankung: gleiche Notizen, gleicher Bericht – was fest ist, rechnet der Code", () => {
  it("Eigenübungen kommen wörtlich aus der letzten Notiz, egal was die KI schreibt", () => {
    const a = bericht("TP-04", { hausaufgaben: [pt("Unterarmstütz täglich", [24])] }).punkte("hausaufgaben");
    expect(a).toEqual(bericht("TP-04", {}).punkte("hausaufgaben"));
    expect(a.map((p) => p.text)).toEqual(["Unterarmstütz 3 × 30 s, täglich"]);
    expect(a[0].quellen.map((q) => q.nr)).toEqual([17, 18, 19, 20, 21, 22, 23, 24]);
  });

  it("„weiter wie besprochen“ löst weiter die KI auf", () => {
    const notizen = [sitzung(0, { befund: ["a"], hausaufgaben: ["Bridging 3 × 15"] }), sitzung(1, { hausaufgaben: ["Weiter wie besprochen"] })];
    const b = P.berichtBauen({ patient: { kuerzel: "X" }, notizen, erstellt: JETZT, inhalt: { hausaufgaben: [pt("Bridging 3 × 15", [1, 2])] } });
    expect(b.abschnitte.find((x) => x.id === "hausaufgaben").punkte.map((p) => p.text)).toEqual(["Bridging 3 × 15"]);
  });

  it("Belege wörtlicher Maßnahmen sind vollständig – auch aus Sitzungen, die die KI nur als Kernzeile sah", () => {
    const p = bericht("TP-04", { massnahmen: [pt("Mobilisation ISG links", [9]), pt("Manuelle Therapie LWS, 20 min; Entlastungslagerung", [1, 2]), pt("Rumpfübungen am Gerät", [17])] }).punkte("massnahmen");
    expect(p.map((x) => x.quellen.map((q) => q.nr))).toEqual([[9, 11, 13, 15], [1, 2, 3, 4, 5, 6, 7, 8], [17]]);
  });

  it("ein offener Prüfpunkt steht auch im Bericht, wenn die KI ihn vergisst – sonst nicht doppelt", () => {
    expect(bericht("TP-04", {}).texte("offen").filter((t) => /Lasègue/.test(t))).toHaveLength(1);
    expect(bericht("TP-04", { offen: [pt("Lasègue links negativ bei 70° (unklar)", [22])] }).texte("offen").filter((t) => /Lasègue/.test(t))).toHaveLength(1);
  });
});

describe("Bedienung: „Von Hand“ in der Akte", () => {
  it("liegt im Block „Rezepte“", () => { for (const p of [CHAT_PROMPT, BRAIN_PROMPT]) expect(p.replace(/\s+/g, " ")).toContain("In der Akte (unter „Notizen“ öffnen, Block „Rezepte“)"); });
});

describe("F4: Puls sagt nicht „nirgends gespeichert“, ohne das Diktat gelesen zu haben", () => {
  it("Werkzeuge sagen selbst, dass das Diktat fehlt; notiz_lesen liefert es", async () => {
    const { patient, notizen } = akte("TP-03");
    const alt = notizen.map((n) => ({ ...n, kuerzel: "TP-03" }));
    const speicher = { patienten: async () => [patient], notizen: async () => [...alt].reverse(), notiz: async (id) => alt.find((n) => n.id === id) || null };
    const w = erstelleWerkzeuge({ speicher, strukturieren: async () => ({}) });
    const suche = await w.ausfuehren("notizen_suchen", { kuerzel: "TP-03" });
    expect(suche.ergebnis.hinweis).toBe(P.OHNE_DIKTAT);
    expect(suche.inhalt).not.toContain("Patientin");
    expect((await w.ausfuehren("patient_verlauf", { kuerzel: "TP-03" })).ergebnis.hinweis).toContain(P.OHNE_DIKTAT);
    expect((await w.ausfuehren("notiz_lesen", { id: suche.ergebnis.notizen[0].id })).ergebnis.diktat).toContain("Patientin");
  });

  it("Regel im Gespräch, mit und ohne Brain – ohne selbst ein Geschlecht zu nennen", () => {
    for (const p of [CHAT_PROMPT, BRAIN_PROMPT]) expect(p.replace(/\s+/g, " ")).toContain("Dass etwas nirgends steht, sagst du nur, wenn du auch die Diktate gelesen hast.");
    expect(WERKZEUGE.find((x) => x.name === "notizen_suchen").description).toContain("ohne das Diktat");
    expect(P.OHNE_DIKTAT).not.toMatch(/Patient/);
  });
});

describe("F5: Beginn einer Maßnahme in verdichteten Sitzungen", () => {
  it("TP-04: Rumpfkräftigung steht als „neu“ in Sitzung 17 und nur dort", () => {
    const v = P.verlaufVerdichten(akte("TP-04").notizen, { budget: 14000, vollErste: 1, vollLetzte: 4 });
    const zeile = (nr) => new RegExp(`<sitzung nr="${nr}"[^>]*>([^<]*)`).exec(v.text)[1];
    expect(zeile(17)).toContain("neu: Rumpfkräftigung");
    expect(v.text.match(/neu: Rumpfkräftigung/g)).toHaveLength(1);
    expect(zeile(9)).toMatch(/neu: KG mit Rumpfstabilisation.*neu: Mobilisation ISG links/);
    expect(zeile(10)).not.toContain("neu:");
    expect(zeile(17)).toContain("NRS"); // Messwerte zuerst
  });
});

describe("Beim Gegenlesen der echten Berichte (21.12.) gefunden", () => {
  it("Kernzeile lässt keinen Verlauf weg: „Ausstrahlung ins Bein nicht mehr vorhanden“ (S12) kommt bei der KI an", () => {
    expect(P.verlaufVerdichten(akte("TP-04").notizen).text).toMatch(/<sitzung nr="12"[^>]*>[^<]*Ausstrahlung ins Bein nicht mehr vorhanden/);
  });

  it("Einheit steht auch vor „(unklar)“, nie doppelt", () => {
    const f = (wert, einheit) => P.wertMitEinheit({ wert }, einheit);
    expect([f("negativ bei 70 (unklar)", "°"), f("negativ bei 70° (unklar)", "°"), f("40", "cm"), f("aktiv bis 90", "°"), f("negativ", "°"), f("7", "")])
      .toEqual(["negativ bei 70° (unklar)", "negativ bei 70° (unklar)", "40 cm", "aktiv bis 90°", "negativ", "7"]);
  });

  it("leerer Befund: gibt es dort Messwerte, steht nicht „Nichts notiert“ da", () => {
    const { b } = bericht("TP-05", { messwerte: [{ name: "Flexion Knie rechts", einheit: "°", werte: [{ sitzung: 2, wert: "110" }] }] });
    const leer = (id) => P.leerText(b, b.abschnitte.find((a) => a.id === id));
    expect([leer("aktueller_stand"), leer("ausgangsbefund"), leer("massnahmen")]).toEqual(["Messwerte siehe Therapieverlauf, sonst nichts notiert", "Nichts notiert", "Nichts notiert"]);
    expect(P.berichtAlsText(b)).toContain("\nBefund zum Berichtszeitpunkt\n- Messwerte siehe Therapieverlauf");
  });

  it("Bericht-Prompt: Messwerte nicht noch einmal in Worten", () => { expect(BERICHT_PROMPT).toContain("auch nicht in Worten"); });
});

describe("„Keine Empfehlung diktiert“ steht nur einmal", () => {
  it("im kopierten Text einmal, unter „Empfehlung“; die Daten behalten den offenen Punkt", () => {
    const { b, texte } = bericht("TP-04", {});
    const text = P.berichtAlsText(b);
    expect(text.match(/Keine Empfehlung diktiert/g)).toHaveLength(1);
    expect(text).toContain(`\nEmpfehlung\n- ${P.OHNE_EMPFEHLUNG}`);
    expect(texte("offen")).toContain(P.OHNE_EMPFEHLUNG);
  });

  it("war das der einzige offene Punkt, entfällt „Offene Punkte“ ganz", () => {
    const b = P.berichtBauen({ patient: { kuerzel: "X" }, verordnungen: [{ rezeptdatum: "2026-11-01", anzahl: 6, diagnose: "x" }], notizen: [sitzung(1, { befund: ["a"] })], erstellt: JETZT, inhalt: {} });
    expect(P.berichtAlsText(b)).not.toContain("Offene Punkte");
  });
});
