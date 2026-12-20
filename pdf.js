/* Puls – PDFs (jsPDF, im Browser – nichts verlässt dafür das Gerät): Behandlungsnotiz und Bericht.
   Kopf: PhysioWorks, Art, Testversion · Infobox (Kürzel, Datum …) · Abschnitte · „Bitte prüfen“ ·
   Fuß auf jeder Seite: „Testversion – Testdaten“, Seitenzahl. Läuft auch in Node (worker/test/oberflaeche.test.js). */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === "object" && module.exports) module.exports = modul;
  else wurzel.PulsPdf = modul;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ABSCHNITTE = [["befund", "Befund"], ["massnahmen", "Maßnahmen"], ["verlauf", "Verlauf"], ["hausaufgaben", "Hausaufgaben"]];
  // v2.5: erledigte Prüfpunkte im PDF kennzeichnen (dieselbe Logik wie in der App)
  const NL = typeof module === "object" && module.exports ? require("./notizlogik.js") : globalThis.PulsNotizLogik;
  const MARKE = typeof module === "object" && module.exports ? require("./marke.js") : globalThis.PulsMarke; // v2.6: Name an einer Stelle
  const FUSS = "Testversion – Testdaten";
  const SEITE = { b: 210, h: 297, rand: 20, oben: 20, unten: 297 - 26 };
  // v2.3: PhysioWorks-Farben wie in style.css (Abschnitt 1) – Streifen Cyan → #3391F0 → #1A6FD0, Pill und Datum in
  // Akzent-Text #15569F auf #E4EFFC, Grautöne blaugrau; Schrift bleibt Helvetica (in jedem PDF-Leser vorhanden)
  const FARBE = {
    tinte: [27, 30, 33], text2: [59, 72, 88], text3: [74, 88, 106], linie: [223, 231, 242], flaeche: [237, 244, 250],
    akzent: [26, 111, 208], ton: [51, 145, 240], hell: [72, 168, 242], blass: [98, 207, 244], akzentHell: [228, 239, 252], akzentTief: [21, 86, 159],
    warn: [138, 74, 0], warnHell: [255, 243, 224], markierung: [255, 226, 179],
  };
  const ZEILE = 5.2; // mm je Textzeile bei 10.5 pt

  // Standard-Schriften im PDF kennen nur Westeuropäisch (WinAnsi) – Zeichen außerhalb umschreiben
  const ERSATZ = { "→": "->", "←": "<-", "↑": "hoch", "↓": "runter", "≤": "<=", "≥": ">=", "≈": "~", "‑": "-", "−": "-", "✓": "ok", " ": " ", " ": " " };
  function text(t) {
    return String(t ?? "")
      .replace(/[→←↑↓≤≥≈‑−✓  ]/g, (c) => ERSATZ[c])
      .replace(/[^\x20-\x7e -ÿ–—‘’‚“”„•…€\n]/g, "");
  }

  const zwei = (n) => String(n).padStart(2, "0");
  const datum = (d) => `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`;
  const uhrzeit = (d) => `${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
  const tag = (d) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
  const kurzKuerzel = (k) => String(k || "Notiz").replace(/[^A-Za-z0-9-]/g, "");

  function dateiname(n) {
    return `PhysioWorks_${kurzKuerzel(n.kuerzel)}_${tag(new Date(n.erstellt_am))}.pdf`;
  }
  function berichtDateiname(b) {
    return `PhysioWorks_${b.art === "zusammenfassung" ? "Zusammenfassung" : b.format >= 2 ? "Therapiebericht" : "Bericht"}_${kurzKuerzel(b.kuerzel)}_${tag(new Date(b.erstellt_am))}.pdf`;
  }

  /** Gemeinsames Gerüst: Kopf, Infobox, Überschriften, Stichpunkte, Fuß. */
  function dokument({ jsPDF, art, laufkopf, kompakt = false }) {
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    // Nacht 20.12.2026: der Therapiebericht (Format 3) setzt etwas dichter – damit er für die Ärztin auf eine Seite passt
    const M = kompakt
      ? { zeile: 4.75, punkt: 10, nachPunkt: 1.1, titel: 11, titelPlatz: 10, titelLinie: 2.1, titelNach: 4.9, kopfNach: 15 }
      : { zeile: ZEILE, punkt: 10.5, nachPunkt: 1.5, titel: 12, titelPlatz: 12, titelLinie: 2.4, titelNach: 5.8, kopfNach: 20 };
    const { b: B, rand: R } = SEITE;
    const BREITE = B - 2 * R;
    const z = { y: SEITE.oben };

    const farbe = (f) => doc.setTextColor(f[0], f[1], f[2]);
    const fuellung = (f) => doc.setFillColor(f[0], f[1], f[2]);
    const strich = (f, w) => { doc.setDrawColor(f[0], f[1], f[2]); doc.setLineWidth(w); };
    const schrift = (stil, groesse) => { doc.setFont("helvetica", stil); doc.setFontSize(groesse); };

    function streifen() { // feiner Farbverlauf oben (wie in der App)
      const teile = [FARBE.blass, FARBE.hell, FARBE.ton, FARBE.akzent];
      const w = B / teile.length;
      teile.forEach((f, i) => { fuellung(f); doc.rect(i * w, 0, w + 0.2, 2.2, "F"); });
    }
    function seitenkopf() { // ab Seite 2: kurze Kopfzeile
      streifen();
      schrift("normal", 8.5);
      farbe(FARBE.text3);
      doc.text(text(laufkopf), R, 13);
      strich(FARBE.linie, 0.3);
      doc.line(R, 15.5, B - R, 15.5);
      z.y = 25;
    }
    function platz(bedarf) {
      if (z.y + bedarf <= SEITE.unten) return;
      const { fontStyle } = doc.getFont(); // Schrift merken: der Seitenkopf setzt eine kleinere
      const groesse = doc.getFontSize();
      doc.addPage();
      seitenkopf();
      schrift(fontStyle, groesse);
    }

    function kopf() {
      streifen();
      let y = z.y;
      schrift("bold", 21);
      farbe(FARBE.tinte);
      doc.text("PhysioWorks", R, y + 6);
      schrift("normal", 11);
      farbe(FARBE.text2);
      doc.text(text(art), R, y + 12.5);
      schrift("bold", 7.5);
      const marke = "TESTVERSION";
      const mb = doc.getTextWidth(marke) + 7;
      fuellung(FARBE.akzentHell);
      doc.roundedRect(B - R - mb, y + 1.2, mb, 6.4, 3.2, 3.2, "F");
      farbe(FARBE.akzentTief);
      doc.text(marke, B - R - mb / 2, y + 5.5, { align: "center" });
      z.y = y + M.kopfNach;
    }

    /** Infobox mit Spalten [titel, wert, breite]; zweite = [titel, wert] als volle Zeile darunter (eine Box statt zwei). */
    function infobox(spalten, { zweite = null } = {}) {
      schrift("bold", 11);
      const werte = spalten.map(([, wert, breite]) => doc.splitTextToSize(text(wert), breite - 7));
      const zweiteWert = zweite ? doc.splitTextToSize(text(zweite[1]), BREITE - 12) : [];
      const ersteH = 13 + Math.max(...werte.map((w) => w.length)) * 4.8;
      const boxH = ersteH + (zweite ? 9.5 + zweiteWert.length * 4.8 : 0);
      fuellung(FARBE.flaeche);
      doc.roundedRect(R, z.y, BREITE, boxH, 3.5, 3.5, "F");
      if (zweite) {
        strich(FARBE.linie, 0.3);
        doc.line(R + 6, z.y + ersteH - 1.5, R + BREITE - 6, z.y + ersteH - 1.5);
        schrift("bold", 7);
        farbe(FARBE.text3);
        doc.text(text(zweite[0].toUpperCase()), R + 6, z.y + ersteH + 4);
        schrift("bold", 11);
        farbe(FARBE.tinte);
        doc.text(zweiteWert, R + 6, z.y + ersteH + 9.5);
      }
      let x = R + 6;
      spalten.forEach(([titel, , breite], i) => {
        schrift("bold", 7);
        farbe(FARBE.text3);
        doc.text(text(titel.toUpperCase()), x, z.y + 6.5);
        schrift("bold", 11);
        farbe(FARBE.tinte);
        doc.text(werte[i], x, z.y + 12);
        x += breite;
      });
      z.y += boxH + 4;
    }

    function hinweis(zeile) {
      schrift("normal", 8.5);
      farbe(FARBE.text3);
      // v2.6: lange Hinweise umbrechen (der Hinweis des Therapieberichts lief rechts über den Rand)
      for (const teil of doc.splitTextToSize(text(zeile), BREITE)) { doc.text(teil, R, z.y + 1); z.y += 4.2; }
      z.y += 0.8;
    }

    // eine Textzeile mit markiertem „(unklar)“
    function zeileSchreiben(zeile, x0) {
      let ab = 0;
      let i;
      fuellung(FARBE.markierung);
      while ((i = zeile.indexOf("(unklar)", ab)) >= 0) {
        const vor = doc.getTextWidth(zeile.slice(0, i));
        const w = doc.getTextWidth("(unklar)");
        doc.roundedRect(x0 + vor - 0.4, z.y - 3.8, w + 1, 5, 1.2, 1.2, "F");
        ab = i + 8;
      }
      doc.text(zeile, x0, z.y);
    }

    function punkte(liste, { punktFarbe = FARBE.ton, hintergrund = null, einzug = 0 } = {}) {
      const x0 = R + einzug;
      for (const roh of liste) {
        // v2.10: Punkt als Text oder { text, kursiv } (Angaben des Patienten)
        const p = typeof roh === "string" ? roh : roh.text;
        schrift(roh && roh.kursiv ? "italic" : "normal", M.punkt);
        const zeilen = doc.splitTextToSize(text(p), BREITE - 8 - einzug);
        zeilen.forEach((zeile, j) => {
          platz(M.zeile);
          if (hintergrund) { fuellung(hintergrund); doc.rect(R, z.y - 4.1 * (M.zeile / ZEILE), BREITE, M.zeile + 0.3, "F"); }
          if (j === 0) {
            fuellung(punktFarbe);
            doc.circle(x0 + 2.3, z.y - 1.3, 0.8, "F");
          }
          farbe(roh && roh.farbe ? roh.farbe : FARBE.tinte);
          zeileSchreiben(zeile, x0 + 6);
          z.y += M.zeile;
        });
        z.y += M.nachPunkt;
      }
    }

    /** Kurze Stichpunkte in zwei Spalten (z. B. Maßnahmen); passt einer nicht in eine halbe Zeile: normal untereinander. */
    function punkteZweiSpaltig(liste, opt = {}) {
      const halb = (BREITE - 4) / 2;
      schrift("normal", M.punkt);
      const passt = liste.length >= 4 && liste.every((x) => {
        schrift(x && x.kursiv ? "italic" : "normal", M.punkt);
        return doc.getTextWidth(text(typeof x === "string" ? x : x.text)) <= halb - 8;
      });
      if (!passt) { punkte(liste, opt); return; }
      const reihen = Math.ceil(liste.length / 2);
      for (let i = 0; i < reihen; i++) {
        platz(M.zeile);
        [liste[i], liste[i + reihen]].forEach((x, spalte) => {
          if (x === undefined) return;
          const x0 = R + spalte * (halb + 4);
          fuellung(FARBE.ton);
          doc.circle(x0 + 2.3, z.y - 1.3, 0.8, "F");
          schrift(x && x.kursiv ? "italic" : "normal", M.punkt);
          farbe(FARBE.tinte);
          doc.text(text(typeof x === "string" ? x : x.text), x0 + 6, z.y);
        });
        z.y += M.zeile + M.nachPunkt;
      }
    }

    /** Neue Seite mit kurzer Kopfzeile (z. B. für einen Anhang). */
    function neueSeite() {
      doc.addPage();
      seitenkopf();
    }

    function ueberschrift(titel, { f = FARBE.tinte, ersteZeilen = 1 } = {}) {
      platz(M.titelPlatz + ersteZeilen * M.zeile); // Überschrift nie allein unten auf der Seite
      schrift("bold", M.titel);
      farbe(f);
      doc.text(text(titel), R, z.y);
      z.y += M.titelLinie;
      strich(FARBE.linie, 0.3);
      doc.line(R, z.y, B - R, z.y);
      z.y += M.titelNach;
    }

    function leer(textLeer = "– nichts notiert –") {
      schrift("italic", 10);
      farbe(FARBE.text3);
      doc.text(textLeer, R + 6, z.y);
      z.y += M.zeile + (kompakt ? 2 : 3);
    }

    function erstePunktZeilen(liste) {
      schrift("normal", 10.5);
      return liste.length ? Math.min(2, doc.splitTextToSize(text(liste[0]), BREITE - 8).length) : 1;
    }

    function fuss(titel) {
      const seiten = doc.getNumberOfPages();
      for (let i = 1; i <= seiten; i++) {
        doc.setPage(i);
        strich(FARBE.linie, 0.3);
        doc.line(R, SEITE.h - 18, B - R, SEITE.h - 18);
        schrift("bold", 8.5);
        farbe(FARBE.warn);
        doc.text(FUSS, R, SEITE.h - 12);
        const fw = doc.getTextWidth(FUSS);
        schrift("normal", 8.5);
        farbe(FARBE.text3);
        doc.text(`·  KI-Entwurf, fachlich zu prüfen  ·  erstellt mit ${MARKE.NAME}`, R + fw + 1.5, SEITE.h - 12);
        doc.text(`Seite ${i} von ${seiten}`, B - R, SEITE.h - 12, { align: "right" });
      }
      doc.setProperties({ title: text(titel), subject: FUSS, creator: `${MARKE.NAME} (PhysioWorks)` });
    }

    return { doc, z, M, kopf, infobox, hinweis, punkte, punkteZweiSpaltig, neueSeite, ueberschrift, leer, erstePunktZeilen, fuss, platz, schrift, farbe, fuellung, strich, BREITE, R };
  }

  /** Behandlungsnotiz als PDF – gibt das jsPDF-Dokument zurück (speichern macht der Aufrufer). */
  function erstellen(n, { jsPDF }) {
    const erstellt = new Date(n.erstellt_am);
    const s = n.strukturiert || {};
    const d = dokument({ jsPDF, art: "Behandlungsnotiz", laufkopf: `PhysioWorks · Behandlungsnotiz · ${n.kuerzel} · ${datum(erstellt)}` });
    d.kopf();
    d.infobox([
      ["Patient (Kürzel)", n.kuerzel || "–", 34],
      ["Beschreibung", n.pseudonym || "–", 70],
      ["Datum", datum(erstellt), 33],
      ["Uhrzeit", `${uhrzeit(erstellt)} Uhr`, 33],
    ]);
    if (n.geaendert_am) {
      const g = new Date(n.geaendert_am);
      d.hinweis(`Zuletzt bearbeitet: ${datum(g)}, ${uhrzeit(g)} Uhr`);
    }
    d.z.y += 5;
    for (const [key, titel] of ABSCHNITTE) {
      const liste = Array.isArray(s[key]) ? s[key] : [];
      d.ueberschrift(titel, { ersteZeilen: d.erstePunktZeilen(liste) });
      if (!liste.length) { d.leer(); continue; }
      d.punkte(liste);
      d.z.y += 3;
    }
    const unklar = Array.isArray(s.unklar) ? s.unklar : [];
    if (unklar.length) {
      const st = NL ? NL.status(s) : { punkte: unklar.map((punkt) => ({ punkt, erledigt: false })), erledigt: 0, gesamt: unklar.length };
      d.ueberschrift(`Bitte prüfen (unklare Stellen)${st.erledigt ? ` – ${st.erledigt} von ${st.gesamt} erledigt` : ""}`, { f: FARBE.warn });
      d.punkte(st.punkte.map((p) => (p.erledigt ? `${p.punkt} – erledigt` : p.punkt)), { punktFarbe: FARBE.warn, hintergrund: FARBE.warnHell });
    }
    d.fuss(`Behandlungsnotiz ${n.kuerzel} ${tag(erstellt)}`);
    return d.doc;
  }

  /**
   * v2.6 Therapiebericht – ein Format für alle Krankheitsbilder: Kopf mit Patient, Diagnose und Rezeptdatum aus dem Rezept,
   * feste Abschnitte, jeder Punkt mit seinen Quellen (S = Sitzung); am Ende die zitierten Sitzungen mit Datum.
   */
  function berichtV2(b, { jsPDF }) {
    const erstellt = new Date(b.erstellt_am);
    const von = new Date(b.von);
    const bis = new Date(b.bis);
    const titel = b.titel || "Therapiebericht";
    const v = b.verordnung || null;
    const iso = (x) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? `${x.slice(8, 10)}.${x.slice(5, 7)}.${x.slice(0, 4)}` : "");
    const d = dokument({ jsPDF, art: titel, laufkopf: `PhysioWorks · ${titel} · ${b.kuerzel} · ${datum(erstellt)}` });
    d.kopf();
    d.infobox([
      ["Patient", b.patient ? b.patient.name : b.kuerzel || "–", 62],
      ["Geburtsdatum", b.patient && b.patient.geburtsdatum ? iso(b.patient.geburtsdatum) : "–", 34],
      ["Zeitraum", datum(von) === datum(bis) ? datum(von) : `${datum(von)} – ${datum(bis)}`, 50],
      ["Sitzungen", String(b.anzahl || 0), 24],
    ]);
    d.infobox([
      ["Diagnose laut Rezept", v && v.diagnose ? `${v.diagnose}${v.icd10 && v.icd10.length ? ` (${v.icd10.join(", ")})` : ""}` : "fehlt – bitte Rezept ergänzen", 84],
      ["Rezeptdatum", v && v.rezeptdatum ? iso(v.rezeptdatum) : "fehlt", 32],
      ["Verordnet", v ? [v.heilmittel, v.anzahl ? `${v.anzahl} Einh.` : ""].filter(Boolean).join(", ") || "–" : "–", 54],
    ]);
    d.hinweis(`Erstellt am ${datum(erstellt)}, ${uhrzeit(erstellt)} Uhr – nur aus den gespeicherten Notizen (Kürzel ${b.kuerzel}); ${MARKE.NAME} ergänzt keine eigenen Diagnosen oder Empfehlungen.`);
    d.z.y += 5;
    const zitiert = new Map();
    for (const a of b.abschnitte || []) {
      const liste = a.punkte.map((pt) => { for (const q of pt.quellen) zitiert.set(q.nr, q.datum); return pt.quellen.length ? `${pt.text} [${pt.quellen.map((q) => `S${q.nr}`).join(", ")}]` : pt.text; });
      const warn = a.id === "offen";
      if (warn && !liste.length) continue;
      d.ueberschrift(a.titel, { ersteZeilen: d.erstePunktZeilen(liste), ...(warn ? { f: FARBE.warn } : {}) });
      if (!liste.length) { d.leer(); continue; }
      d.punkte(liste, warn ? { punktFarbe: FARBE.warn, hintergrund: FARBE.warnHell } : {});
      d.z.y += 3;
    }
    if (zitiert.size) {
      const quellen = [...zitiert.entries()].sort((x, y) => x[0] - y[0]).map(([nr, dt]) => `S${nr} = ${datum(new Date(dt))}`).join("   ");
      d.ueberschrift("Quellen (S = Sitzung, älteste zuerst)");
      d.punkte([quellen]);
    }
    d.fuss(`${titel} ${b.kuerzel} ${tag(erstellt)}`);
    return d.doc;
  }

  /**
   * v2.10 Therapiebericht (Format 3) – lesbar in 30 Sekunden: Kopf mit Praxis, Berichtsdatum und Patient, die Rezepte mit
   * ihren Sitzungen, Messwerte als Beginn → Ende (mit kleiner Linie, wenn die Zwischenwerte etwas sagen), Patientenangaben
   * kursiv in Anführungszeichen. Quellen nicht im Text: am Ende unter „Belege“ (klein), damit alles nachprüfbar bleibt.
   */
  function berichtV3(b, { jsPDF }) {
    const PL = typeof module === "object" && module.exports ? require("./praxislogik.js") : globalThis.PulsPraxisLogik;
    const erstellt = new Date(b.erstellt_am);
    const titel = b.titel || "Therapiebericht";
    const v = b.verordnung || null;
    const iso = (x) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? `${x.slice(8, 10)}.${x.slice(5, 7)}.${x.slice(0, 4)}` : "");
    const d = dokument({ jsPDF, art: titel, laufkopf: `PhysioWorks · ${titel} · ${b.kuerzel} · ${datum(erstellt)}`, kompakt: true });
    const { doc, R, BREITE } = d;
    d.kopf();
    // Nacht 20.12.2026 (Sicht der Ärztin): Patient und Diagnose in EINER Box – was sie zuerst sucht, steht oben beisammen
    d.infobox([
      ["Patient", b.patient ? b.patient.name : b.kuerzel || "–", 62],
      ["Geburtsdatum", b.patient && b.patient.geburtsdatum ? iso(b.patient.geburtsdatum) : "–", 34],
      ["Berichtsdatum", datum(erstellt), 36],
      [b.therapeut ? "Therapeut/in" : "Kürzel", b.therapeut || b.kuerzel || "–", 38],
    ], { zweite: ["Diagnose laut Rezept", v && v.diagnose ? `${v.diagnose}${v.icd10 && v.icd10.length ? ` (${v.icd10.join(", ")})` : ""}` : "fehlt – bitte Rezept ergänzen"] });
    // Behandlung: Rezepte mit ihren Sitzungen (abrechnungsrelevant)
    d.z.y += 3;
    d.ueberschrift(`Behandlung · ${b.anzahl === 1 ? "1 Sitzung" : `${b.anzahl} Sitzungen`}, ${datum(new Date(b.von))} – ${datum(new Date(b.bis))}`, { ersteZeilen: 2 });
    const zeilen = (b.rezepte || []).map((r) => ({
      links: r.rezeptdatum ? `Rezept vom ${iso(r.rezeptdatum)}` : "Rezept ohne Datum",
      mitte: [r.heilmittel, r.anzahl ? `${r.anzahl} Einheiten` : "", r.frequenz].filter(Boolean).join(" · ") || "–",
      rechts: r.sitzungen.length ? `Sitzungen ${PL.bereiche(r.sitzungen)}${r.anzahl ? ` (${r.sitzungen.length} von ${r.anzahl})` : ""}` : "noch keine Sitzung",
      warn: false,
    }));
    if ((b.ohne_rezept || []).length) zeilen.push({ links: "Ohne Rezept", mitte: "keinem Rezept zuzuordnen – bitte prüfen", rechts: `Sitzungen ${PL.bereiche(b.ohne_rezept)}`, warn: true });
    if (!zeilen.length) d.leer("– kein Rezept gespeichert –");
    for (const z of zeilen) {
      d.platz(8);
      if (z.warn) { d.fuellung(FARBE.warnHell); doc.roundedRect(R, d.z.y - 4.6, BREITE, 7, 1.5, 1.5, "F"); }
      d.schrift("bold", 10); d.farbe(z.warn ? FARBE.warn : FARBE.tinte);
      doc.text(text(z.links), R + 2, d.z.y);
      d.schrift("normal", 9.5); d.farbe(z.warn ? FARBE.warn : FARBE.text2);
      doc.text(doc.splitTextToSize(text(z.mitte), 70)[0], R + 42, d.z.y);
      d.schrift("bold", 10); d.farbe(z.warn ? FARBE.warn : FARBE.tinte);
      doc.text(text(z.rechts), R + BREITE - 2, d.z.y, { align: "right" });
      d.z.y += 6.8;
    }
    d.z.y += 2.5;
    const zitiert = PL.belegeListe(b);
    for (const a of b.abschnitte || []) {
      const warn = a.id === "offen";
      // fehlt die Empfehlung, sagt das der Abschnitt „Empfehlung“ selbst (orange) – nicht noch einmal unter „Offene Punkte“
      const punkteHier = warn ? a.punkte.filter((pt) => pt.art !== "empfehlung") : a.punkte;
      if (warn && !punkteHier.length) continue;
      const liste = punkteHier.map((pt) => (pt.patient ? { text: `„${pt.text}“`, kursiv: true } : pt.text));
      const mess = a.id === "verlauf" ? b.messwerte || [] : [];
      d.ueberschrift(a.titel, { ersteZeilen: mess.length ? 2 : d.erstePunktZeilen(liste.map((x) => (typeof x === "string" ? x : x.text))), ...(warn ? { f: FARBE.warn } : {}) });
      for (const m of mess) { // Messwerte: Name links, Beginn → Ende rechts, davor die Linie der Zwischenwerte
        d.platz(7);
        d.schrift("normal", 10); d.farbe(FARBE.text2);
        doc.text(text(m.name), R + 2, d.z.y);
        const rechts = R + BREITE - 2;
        d.schrift("bold", 10); d.farbe(FARBE.tinte);
        let x = rechts;
        if (m.werte.length > 1) {
          const ende = text(PL.wertMitEinheit(m.ende, m.einheit));
          doc.text(ende, x, d.z.y, { align: "right" });
          x -= doc.getTextWidth(ende) + 2.5;
          d.strich(FARBE.text3, 0.35); // Pfeil →
          doc.line(x - 5, d.z.y - 1.3, x, d.z.y - 1.3);
          doc.line(x - 1.4, d.z.y - 2.4, x, d.z.y - 1.3);
          doc.line(x - 1.4, d.z.y - 0.2, x, d.z.y - 1.3);
          x -= 7.5;
          d.schrift("normal", 10); d.farbe(FARBE.text2);
          const beginn = text(PL.wertMitEinheit(m.beginn, m.einheit));
          doc.text(beginn, x, d.z.y, { align: "right" });
          x -= doc.getTextWidth(beginn);
        } else {
          const t = text(`${PL.wertMitEinheit(m.beginn, m.einheit)} (einmal gemessen)`);
          doc.text(t, x, d.z.y, { align: "right" });
          x -= doc.getTextWidth(t);
        }
        const zahlen = m.werte.map((w) => w.zahl);
        const w = 30, x0 = R + 78; // feste Spalte – alle Linien untereinander; reicht der Platz nicht, keine Linie
        if (m.linie && zahlen.every((z) => z !== null) && x0 + w + 6 <= x) {
          const h = 4.2, y0 = d.z.y - 3.5;
          const min = Math.min(...zahlen), max = Math.max(...zahlen);
          const pkt = zahlen.map((z, i) => [x0 + (i / Math.max(1, zahlen.length - 1)) * w, max === min ? y0 + h / 2 : y0 + h - ((z - min) / (max - min)) * h]);
          d.strich(FARBE.ton, 0.4);
          for (let i = 1; i < pkt.length; i++) doc.line(pkt[i - 1][0], pkt[i - 1][1], pkt[i][0], pkt[i][1]);
          d.fuellung(FARBE.ton); doc.circle(pkt[pkt.length - 1][0], pkt[pkt.length - 1][1], 0.6, "F");
        }
        d.strich(FARBE.linie, 0.2);
        doc.line(R, d.z.y + 2.1, R + BREITE, d.z.y + 2.1);
        d.z.y += 6;
      }
      if (mess.length) d.z.y += 1.5;
      if (!liste.length) {
        if (a.id === "empfehlung") d.punkte([{ text: "Keine Empfehlung diktiert – bitte vor dem Versand ergänzen (Weiterbehandlung, Abschluss oder neues Rezept).", farbe: FARBE.warn }], { punktFarbe: FARBE.warn, hintergrund: FARBE.warnHell });
        else if (!mess.length) d.leer();
        d.z.y += 1.5;
        continue;
      }
      if (a.id === "massnahmen") d.punkteZweiSpaltig(liste);
      else d.punkte(liste, warn ? { punktFarbe: FARBE.warn, hintergrund: FARBE.warnHell } : {});
      d.z.y += 2;
    }
    const patientAngaben = (b.abschnitte || []).some((a) => a.punkte.some((p) => p.patient));
    d.hinweis(`${patientAngaben ? "Kursiv in Anführungszeichen = Angabe des Patienten. " : ""}KI-Entwurf von ${MARKE.NAME} – nur aus den gespeicherten Notizen (${b.kuerzel}), ohne eigene Diagnosen oder Empfehlungen. Bitte vor dem Versand fachlich prüfen.`);
    if (zitiert.length) { // klein und gruppiert – für Rückfragen, nicht zum Lesen; eigene Seite: der Bericht endet auf Seite 1
      d.neueSeite();
      d.schrift("bold", 9.5); d.farbe(FARBE.text3);
      doc.text("Anhang · Belege – aus welcher Sitzung jede Angabe stammt (S = Sitzung, älteste zuerst)", R, d.z.y);
      d.z.y += 2;
      d.strich(FARBE.linie, 0.3); doc.line(R, d.z.y, R + BREITE, d.z.y);
      d.z.y += 4.5;
      let gruppe = "";
      for (const x of zitiert) {
        if (x.abschnitt !== gruppe) {
          gruppe = x.abschnitt;
          d.platz(8); d.schrift("bold", 8); d.farbe(FARBE.text3);
          doc.text(text(gruppe), R, d.z.y); d.z.y += 3.8;
        }
        const z = doc.splitTextToSize(text(`${x.text.length > 70 ? `${x.text.slice(0, 69)}…` : x.text}: ${PL.quellenText(x.quellen)}`), BREITE - 4);
        d.schrift("normal", 8); d.farbe(FARBE.text3);
        for (const t of z) { d.platz(4); doc.text(t, R + 3, d.z.y); d.z.y += 3.6; }
      }
    }
    d.fuss(`${titel} ${b.kuerzel} ${tag(erstellt)}`);
    return d.doc;
  }

  /** Bericht (Verlauf oder Zusammenfassung) aus den Notizen eines Test-Patienten. */
  function berichtErstellen(b, { jsPDF }) {
    if (b.format === 3) return berichtV3(b, { jsPDF }); // v2.10
    if (b.format === 2) return berichtV2(b, { jsPDF }); // v2.6
    const titel = b.art === "zusammenfassung" ? "Zusammenfassung" : "Verlaufsbericht";
    const erstellt = new Date(b.erstellt_am);
    const von = new Date(b.von);
    const bis = new Date(b.bis);
    const d = dokument({ jsPDF, art: titel, laufkopf: `PhysioWorks · ${titel} · ${b.kuerzel} · ${datum(erstellt)}` });
    d.kopf();
    d.infobox([
      ["Patient (Kürzel)", b.kuerzel || "–", 32],
      ["Beschreibung", b.pseudonym || "–", 54],
      ["Zeitraum", datum(von) === datum(bis) ? datum(von) : `${datum(von)} – ${datum(bis)}`, 60],
      ["Notizen", String(b.anzahl || 0), 24],
    ]);
    d.hinweis(`Erstellt am ${datum(erstellt)}, ${uhrzeit(erstellt)} Uhr – nur aus den gespeicherten Notizen; ${MARKE.NAME} ergänzt keine eigenen Diagnosen oder Empfehlungen.`);
    d.z.y += 5;

    const zusammenfassung = Array.isArray(b.zusammenfassung) ? b.zusammenfassung : [];
    d.ueberschrift("Zusammenfassung", { ersteZeilen: d.erstePunktZeilen(zusammenfassung) });
    if (zusammenfassung.length) { d.punkte(zusammenfassung); d.z.y += 3; } else d.leer();

    const verlauf = Array.isArray(b.verlauf) ? b.verlauf : [];
    if (b.art !== "zusammenfassung") {
      d.ueberschrift("Verlauf", { ersteZeilen: 2 });
      if (!verlauf.length) d.leer();
      for (const v of verlauf) {
        d.platz(ZEILE * 2 + 4);
        d.schrift("bold", 10);
        d.farbe(FARBE.akzentTief);
        const dt = new Date(v.datum);
        d.doc.text(`${datum(dt)} · ${uhrzeit(dt)} Uhr`, d.R, d.z.y);
        d.z.y += ZEILE;
        d.punkte(v.punkte || [], { einzug: 2 });
        d.z.y += 2;
      }
      d.z.y += 2;
    }

    const aufgaben = Array.isArray(b.hausaufgaben) ? b.hausaufgaben : [];
    d.ueberschrift("Aktuelle Hausaufgaben", { ersteZeilen: d.erstePunktZeilen(aufgaben) });
    if (aufgaben.length) { d.punkte(aufgaben); d.z.y += 3; } else d.leer();

    const offen = Array.isArray(b.offen) ? b.offen : [];
    if (offen.length) {
      d.ueberschrift("Offene Punkte", { f: FARBE.warn });
      d.punkte(offen, { punktFarbe: FARBE.warn, hintergrund: FARBE.warnHell });
    }
    d.fuss(`${titel} ${b.kuerzel} ${tag(erstellt)}`);
    return d.doc;
  }

  return { erstellen, berichtErstellen, dateiname, berichtDateiname, text, FUSS };
});
