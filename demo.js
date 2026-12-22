/* Puls – Demo-Modus: die App läuft komplett im Browser mit erfundenen Testdaten. Nichts wird an einen Server gesendet.
   Aktiv mit ?demo=1 oder automatisch, wenn kein Backend erreichbar oder eingerichtet ist.
   Enthält auch einen Demo-Assistenten (ohne KI): erkennt einfache Absichten, nutzt dieselben Werkzeuge wie der Worker
   und antwortet live – im Browser und im lokalen Server ohne KI-Schlüssel (worker/dev/lokal.mjs).
   Dieselben Testdaten nutzt worker/dev/seed_erzeugen.mjs für supabase/seed_test.sql.
   NUR TESTDATEN: alle Patienten, Kürzel und Notizen sind erfunden. */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === "object" && module.exports) module.exports = modul;
  else wurzel.PulsDemo = modul;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TAG_MS = 86400000;
  // v2.5: Prüfliste und Änderungsvorschlag – dieselbe Logik wie Oberfläche und Worker (notizlogik.js)
  const NL = typeof module === "object" && module.exports ? require("./notizlogik.js") : globalThis.PulsNotizLogik;
  const MARKE = typeof module === "object" && module.exports ? require("./marke.js") : globalThis.PulsMarke; // v2.6: Name an einer Stelle
  const PL = typeof module === "object" && module.exports ? require("./praxislogik.js") : globalThis.PulsPraxisLogik; // v2.6: Stammdaten, Rezept, Zuordnung, Verlauf, Bericht
  const ABSCHNITTE = ["befund", "massnahmen", "verlauf", "hausaufgaben"];
  const MAX_ROHTEXT = 50000;
  const DEMO_HINWEIS = "Demo-Modus: Beispiel-Zuordnung ohne KI – bitte prüfen";

  // ------------------------------------------------------------------
  // Erfundene Test-Patienten und Notizen (nur Kürzel/Pseudonyme)
  // ------------------------------------------------------------------
  const PATIENTEN = [
    { id: "7e3c1a52-0001-4000-8000-000000000001", kuerzel: "TP-01", pseudonym: "Testfall Knie rechts (fiktiv)" },
    { id: "7e3c1a52-0002-4000-8000-000000000002", kuerzel: "TP-02", pseudonym: "Testfall Schulter links (fiktiv)" },
    { id: "7e3c1a52-0003-4000-8000-000000000003", kuerzel: "TP-03", pseudonym: "Testfall LWS (fiktiv)" },
  ];

  const NOTIZEN = [
    {
      id: "7e3c1a52-0101-4000-8000-000000000101", kuerzel: "TP-01", tageZurueck: 9, uhrzeit: "08:30",
      rohtext: "Patientin kommt zur dritten Behandlung nach vorderer Kreuzbandplastik rechts. Schmerz in Ruhe bei zwei, bei Belastung bei fünf. Flexion aktiv bis 90 Grad, Extension minus 5 Grad. Leichte Schwellung am medialen Gelenkspalt. Wir haben 20 Minuten Lymphdrainage gemacht, dann Patellamobilisation und Quadrizepsaktivierung im Sitzen. Für zu Hause Quadrizeps anspannen, dreimal zehn Wiederholungen, zweimal täglich. Nächstes Mal Gangschule.",
      strukturiert: {
        befund: ["Diagnose laut Verordnung: Z. n. vorderer Kreuzbandplastik rechts", "3. Behandlung", "Pat.: Schmerz NRS 2 in Ruhe, NRS 5 bei Belastung", "Flexion Knie rechts aktiv bis 90°, Extension -5°", "Leichte Schwellung medialer Gelenkspalt"],
        massnahmen: ["Manuelle Lymphdrainage, 20 min", "Patellamobilisation", "Quadrizepsaktivierung im Sitzen"],
        verlauf: ["Nächster Termin: Gangschule"],
        hausaufgaben: ["Quadrizeps anspannen 3 × 10 Wdh., 2 × täglich"],
        unklar: [],
      },
    },
    {
      id: "7e3c1a52-0102-4000-8000-000000000102", kuerzel: "TP-01", tageZurueck: 2, uhrzeit: "16:10",
      rohtext: "Knie rechts, fünfte Behandlung. Patientin berichtet, Treppensteigen geht besser. Flexion jetzt bis 110 Grad, Extension null. Schwellung deutlich weniger. Gangschule ohne Unterarmgehstützen, dann Beinpresse mit 30 Kilo, dreimal zwölf. Zu Hause Bridging und Wandsitzen, jeweils dreimal fünfzehn, täglich. In zwei Wochen Kontrolle beim Operateur.",
      strukturiert: {
        befund: ["Flexion Knie rechts bis 110°, Extension 0°"],
        massnahmen: ["Gangschule ohne Unterarmgehstützen", "Beinpresse 30 kg, 3 × 12 Wdh."],
        verlauf: ["Pat.: Treppensteigen geht besser", "Schwellung deutlich weniger", "Kontrolle beim Operateur in 2 Wochen"],
        hausaufgaben: ["Bridging 3 × 15 Wdh., täglich", "Wandsitzen 3 × 15 (unklar), täglich"],
        unklar: ["„dreimal fünfzehn“ beim Wandsitzen unklar (Sekunden oder Wiederholungen)"],
      },
    },
    {
      id: "7e3c1a52-0201-4000-8000-000000000201", kuerzel: "TP-02", tageZurueck: 12, uhrzeit: "10:15",
      rohtext: "Schulter links, Erstbefund. Ärztliche Diagnose Impingement-Syndrom. Patient klagt über Schmerzen beim Überkopfarbeiten, NRS sechs. Abduktion aktiv bis 100 Grad, schmerzhafter Bogen zwischen 70 und 110 Grad. Außenrotation kraftgemindert. Manuelle Therapie am Glenohumeralgelenk, 15 Minuten, danach Skapulastabilisation mit Theraband. Hausaufgabe Pendelübungen dreimal täglich.",
      strukturiert: {
        befund: ["Diagnose laut Verordnung: Impingement-Syndrom Schulter links", "Pat.: Schmerz bei Überkopfarbeit, NRS 6", "Abduktion aktiv bis 100°, schmerzhafter Bogen 70–110°", "Außenrotation kraftgemindert"],
        massnahmen: ["Manuelle Therapie Glenohumeralgelenk, 15 min", "Skapulastabilisation mit Theraband"],
        verlauf: ["Erstbefund"],
        hausaufgaben: ["Pendelübungen 3 × täglich"],
        unklar: [],
      },
    },
    {
      id: "7e3c1a52-0202-4000-8000-000000000202", kuerzel: "TP-02", tageZurueck: 5, uhrzeit: "11:40",
      rohtext: "Schulter links. Schmerz beim Überkopfarbeiten jetzt bei vier. Abduktion bis 130 Grad. Triggerpunktbehandlung am Supraspinatus, ähm, Infraspinatus und Mobilisation. Theraband rot, Außenrotation dreimal fünfzehn. Patient soll zu Hause weiter pendeln und neu Außenrotation mit Theraband machen. Nächster Termin Kraft der Rotatorenmanschette testen.",
      strukturiert: {
        befund: ["Abduktion bis 130°"],
        massnahmen: ["Triggerpunktbehandlung Supraspinatus/Infraspinatus (unklar)", "Mobilisation", "Außenrotation mit Theraband rot, 3 × 15 Wdh."],
        verlauf: ["Pat.: Schmerz bei Überkopfarbeit jetzt NRS 4", "Nächster Termin: Kraft Rotatorenmanschette testen"],
        hausaufgaben: ["Pendelübungen weiter", "Neu: Außenrotation mit Theraband"],
        unklar: ["„Supraspinatus, ähm, Infraspinatus“ unklar – welcher Muskel behandelt wurde"],
      },
    },
    {
      id: "7e3c1a52-0301-4000-8000-000000000301", kuerzel: "TP-03", tageZurueck: 20, uhrzeit: "09:00",
      rohtext: "Lendenwirbelsäule, Patientin mit Lumbalgie seit drei Wochen, keine Ausstrahlung ins Bein. Finger-Boden-Abstand 25 Zentimeter. Lasègue negativ beidseits. Muskulärer Hartspann paravertebral lumbal. Wärme zehn Minuten, dann Weichteiltechniken und Mobilisation der LWS in Seitlage. Hausaufgabe Katzenbuckel und Pferderücken, zehn Wiederholungen morgens und abends.",
      strukturiert: {
        befund: ["Pat.: Lumbalgie seit 3 Wochen, keine Ausstrahlung ins Bein", "Finger-Boden-Abstand 25 cm", "Lasègue beidseits negativ", "Muskulärer Hartspann paravertebral lumbal"],
        massnahmen: ["Wärme, 10 min", "Weichteiltechniken", "Mobilisation LWS in Seitlage"],
        verlauf: [],
        hausaufgaben: ["Katzenbuckel/Pferderücken 10 Wdh., morgens und abends"],
        unklar: [],
      },
    },
    {
      id: "7e3c1a52-0302-4000-8000-000000000302", kuerzel: "TP-03", tageZurueck: 6, uhrzeit: "14:20",
      rohtext: "LWS. Patientin berichtet deutlich weniger Schmerzen, NRS zwei. Finger-Boden-Abstand jetzt zehn Zentimeter. Isg links etwas blockiert, ähm, oder rechts, muss ich nochmal schauen. Mobilisation ISG, Stabilisationsübungen für den Rumpf, Unterarmstütz dreimal zwanzig Sekunden. Zu Hause Unterarmstütz täglich ergänzen.",
      strukturiert: {
        befund: ["ISG links oder rechts (unklar) etwas blockiert"],
        massnahmen: ["Mobilisation ISG", "Rumpfstabilisation, Unterarmstütz 3 × 20 s"],
        verlauf: ["Pat.: deutlich weniger Schmerz, NRS 2", "Finger-Boden-Abstand jetzt 10 cm"],
        hausaufgaben: ["Unterarmstütz täglich (ergänzend)"],
        unklar: ["Widerspruch: ISG links oder rechts blockiert", "„Isg“ als „ISG“ gelesen"],
      },
    },
  ];

  // v2.6: erfundene Patienten MIT Stammdaten (Pflichtfelder) – drei heißen „Michael Mustermann“, zwei davon haben sogar dasselbe
  // Geburtsdatum: So wird beim Rezept-Foto sichtbar, dass nur Name + Geburtsdatum (+ Adresse) zuordnen und nie still.
  // Straßen und Telefonnummern sind erfunden (Telefon mit 0 nach der Vorwahl gibt es nicht).
  const PATIENTEN_V26 = [
    { id: "7e3c1a52-0004-4000-8000-000000000004", kuerzel: "TP-04", pseudonym: "", vorname: "Michael", nachname: "Mustermann", geburtsdatum: "1961-04-03", strasse: "Musterweg 12", plz: "90402", ort: "Nürnberg", telefon: "0911 000 0104" },
    { id: "7e3c1a52-0005-4000-8000-000000000005", kuerzel: "TP-05", pseudonym: "", vorname: "Michael", nachname: "Mustermann", geburtsdatum: "1985-09-17", strasse: "Beispielstraße 88", plz: "90429", ort: "Nürnberg", telefon: "0911 000 0105" },
    { id: "7e3c1a52-0006-4000-8000-000000000006", kuerzel: "TP-06", pseudonym: "", vorname: "Michael", nachname: "Mustermann", geburtsdatum: "1961-04-03", strasse: "Testgasse 5", plz: "90461", ort: "Nürnberg", telefon: "0911 000 0106" },
  ];
  const ARZT = "Dr. med. Erika Beispiel (erfunden)";
  const VERORDNUNGEN_V26 = [
    { id: "7e3c1a52-0401-4000-8000-00000000a401", kuerzel: "TP-04", tageZurueck: 62, diagnose: "Bandscheibenvorfall L4/L5 mit Ausstrahlung links", icd10: ["M51.2"], diagnosegruppe: "WS", leitsymptomatik: "b", heilmittel: "MT", anzahl: 10, frequenz: "2x wöchentlich", arzt: ARZT, dringlich: false, hausbesuch: false, therapiebericht: false },
    { id: "7e3c1a52-0402-4000-8000-00000000a402", kuerzel: "TP-04", tageZurueck: 24, diagnose: "Bandscheibenvorfall L4/L5", icd10: ["M51.2"], diagnosegruppe: "WS", leitsymptomatik: "b", heilmittel: "KG, KG-Gerät", anzahl: 10, frequenz: "2x wöchentlich", arzt: ARZT, dringlich: false, hausbesuch: false, therapiebericht: true },
    { id: "7e3c1a52-0501-4000-8000-00000000a501", kuerzel: "TP-05", tageZurueck: 13, diagnose: "Gonarthrose rechts", icd10: ["M17.1"], diagnosegruppe: "EX", leitsymptomatik: "a", heilmittel: "KG", anzahl: 6, frequenz: "1-2x wöchentlich", arzt: ARZT, dringlich: false, hausbesuch: false, therapiebericht: false },
    { id: "7e3c1a52-0601-4000-8000-00000000a601", kuerzel: "TP-06", tageZurueck: 5, diagnose: "Impingement-Syndrom Schulter rechts", icd10: ["M75.4"], diagnosegruppe: "EX", leitsymptomatik: "a", heilmittel: "MT", anzahl: 6, frequenz: "2x wöchentlich", arzt: ARZT, dringlich: false, hausbesuch: false, therapiebericht: false },
  ];
  /** 24 Sitzungen LWS für TP-04 (Erstbefund vor gut 8 Wochen) – zeigt Verlauf und Verdichtung im Bericht. */
  function verlaufTP04() {
    const anzahl = 24;
    return Array.from({ length: anzahl }, (_, i) => {
      const nr = i + 1;
      const nrs = Math.max(2, 7 - Math.floor(i / 4));
      const fba = Math.max(10, 40 - Math.round(i * 1.3));
      const befund = nr === 1
        ? ["Diagnose laut Verordnung: Bandscheibenvorfall L4/L5", "Erstbefund", `Pat.: Schmerz LWS mit Ausstrahlung ins linke Bein, NRS ${nrs}`, `FBA ${fba} cm`, "Lasègue links positiv bei 45°"]
        : [`Pat.: Schmerz LWS NRS ${nrs}`, ...(nr % 3 === 0 ? [`FBA ${fba} cm`] : []), ...(nr === 22 ? ["Lasègue links negativ bei 70° (unklar)"] : [])];
      const massnahmen = nr <= 8 ? ["Manuelle Therapie LWS, 20 min", "Entlastungslagerung"]
        : nr <= 16 ? ["KG mit Rumpfstabilisation, 25 min", ...(nr % 2 ? ["Mobilisation ISG links"] : [])]
          : ["KG am Gerät, 30 min", "Rumpfkräftigung"];
      const verlauf = nr === 12 ? ["Ausstrahlung ins Bein nicht mehr vorhanden"] : nr === 20 ? ["Pat.: wieder 30 min Gehen ohne Schmerz"] : nr === 24 ? ["Pat.: Büroarbeit ganztags möglich"] : [];
      const hausaufgaben = nr <= 8 ? ["Beckenkippen 3 × 10 Wdh., täglich"] : nr <= 16 ? ["Vierfüßlerstand 3 × 10 Wdh., täglich"] : ["Unterarmstütz 3 × 30 s, täglich"];
      const unklar = nr === 22 ? ["Lasègue: „bei 70 oder 80 Grad“ unklar"] : [];
      const roh = [`LWS, ${nr === 1 ? "Erstbefund" : `${nr}. Behandlung`}.`, ...befund, ...massnahmen, ...verlauf, `Zu Hause: ${hausaufgaben.join(", ")}.`].join(" ");
      return { id: `7e3c1a52-04${String(nr).padStart(2, "0")}-4000-8000-0000000004${String(nr).padStart(2, "0")}`, kuerzel: "TP-04", tageZurueck: 58 - Math.round(i * 2.45), uhrzeit: nr % 2 ? "09:00" : "17:30", rohtext: roh, strukturiert: { befund, massnahmen, verlauf, hausaufgaben, unklar } };
    });
  }
  const NOTIZEN_V26 = [
    ...verlaufTP04(),
    {
      id: "7e3c1a52-0501-4000-8000-000000000501", kuerzel: "TP-05", tageZurueck: 8, uhrzeit: "11:00",
      rohtext: "Knie rechts, Erstbefund. Gonarthrose laut Rezept. Schmerz beim Treppensteigen NRS fünf, Flexion 100 Grad. Krankengymnastik zwanzig Minuten. Zu Hause Quadrizeps anspannen dreimal zehn.",
      strukturiert: { befund: ["Erstbefund", "Pat.: Schmerz beim Treppensteigen NRS 5", "Flexion Knie rechts 100°"], massnahmen: ["KG, 20 min"], verlauf: [], hausaufgaben: ["Quadrizeps anspannen 3 × 10 Wdh."], unklar: [] },
    },
    {
      id: "7e3c1a52-0502-4000-8000-000000000502", kuerzel: "TP-05", tageZurueck: 3, uhrzeit: "11:30",
      rohtext: "Knie rechts, zweite Behandlung. Flexion 110 Grad, Treppensteigen NRS drei. Krankengymnastik am Gerät. Hausaufgaben weiter.",
      strukturiert: { befund: ["Flexion Knie rechts 110°", "Pat.: Treppensteigen NRS 3"], massnahmen: ["KG am Gerät, 20 min"], verlauf: [], hausaufgaben: ["Quadrizeps anspannen 3 × 10 Wdh. (weiter)"], unklar: [] },
    },
  ];

  /**
   * v2.6 Beispiel-Rezepte für den Demo-Modus (und den lokalen Server ohne KI-Schlüssel): so, wie die KI ein Foto ausliest.
   * Alle erfunden. Sie decken die Zuordnungsfälle ab: eindeutig, mehrdeutig (gleicher Name + Geburtsdatum, Adresse
   * unleserlich), neu (mit fehlendem Rezeptdatum) und Geburtsdatum unleserlich. tage = Rezeptdatum vor so vielen Tagen.
   */
  const REZEPT_BEISPIELE = [
    { id: "eindeutig", titel: "Michael Mustermann, geb. 17.09.1985", text: "eindeutig zuzuordnen",
      roh: { lesbar: true, vorname: "Michael", nachname: "Mustermann", geburtsdatum: "1985-09-17", strasse: "Beispielstraße 88", plz: "90429", ort: "Nürnberg", tage: 2, diagnose: "Gonarthrose rechts", icd10: ["M17.1"], diagnosegruppe: "EX", leitsymptomatik: "a", heilmittel: "KG", anzahl: 6, frequenz: "1-2x wöchentlich", arzt: ARZT, dringlich: false, hausbesuch: false, therapiebericht: true, unsicher: [] } },
    { id: "mehrdeutig", titel: "Michael Mustermann, geb. 03.04.1961", text: "zwei mit gleichem Namen und Geburtsdatum",
      roh: { lesbar: true, vorname: "Michael", nachname: "Mustermann", geburtsdatum: "1961-04-03", strasse: null, plz: null, ort: null, tage: 4, diagnose: "Bandscheibenvorfall L4/L5", icd10: ["M51.2"], diagnosegruppe: "WS", leitsymptomatik: "b", heilmittel: "KG", anzahl: 6, frequenz: "2x wöchentlich", arzt: ARZT, dringlich: false, hausbesuch: false, therapiebericht: false, unsicher: ["strasse", "plz", "ort"] } },
    { id: "neu", titel: "Erika Musterfrau, geb. 12.06.1978", text: "neue Patientin, Rezeptdatum unleserlich",
      roh: { lesbar: true, vorname: "Erika", nachname: "Musterfrau", geburtsdatum: "1978-06-12", strasse: "Lindenweg 3", plz: "90491", ort: "Nürnberg", tage: null, diagnose: "LWS-Syndrom", icd10: ["M54.5"], diagnosegruppe: "WS", leitsymptomatik: "a", heilmittel: "KG", anzahl: 6, frequenz: "2x wöchentlich", arzt: ARZT, dringlich: false, hausbesuch: false, therapiebericht: false, unsicher: ["rezeptdatum"] } },
    { id: "ohne-geburtsdatum", titel: "Michael Mustermann, Geburtsdatum unleserlich", text: "ohne Geburtsdatum keine Zuordnung",
      roh: { lesbar: true, vorname: "Michael", nachname: "Mustermann", geburtsdatum: null, strasse: null, plz: null, ort: null, tage: 1, diagnose: "Impingement-Syndrom Schulter rechts", icd10: ["M75.4"], diagnosegruppe: "EX", leitsymptomatik: "a", heilmittel: "MT", anzahl: 6, frequenz: "2x wöchentlich", arzt: ARZT, dringlich: false, hausbesuch: false, therapiebericht: false, unsicher: ["geburtsdatum", "strasse", "plz", "ort"] } },
  ];
  /** Beispiel-Rezept wie von der KI gelesen (Rezeptdatum relativ zu heute). Ohne passende id: der Reihe nach. */
  let beispielZaehler = 0;
  function rezeptBeispiel(id, jetzt = Date.now()) {
    const b = REZEPT_BEISPIELE.find((x) => x.id === id) || REZEPT_BEISPIELE[beispielZaehler++ % REZEPT_BEISPIELE.length];
    const { tage, ...roh } = b.roh;
    return { ...kopie(roh), rezeptdatum: tage === null ? null : PL.heuteIso(jetzt - tage * TAG_MS), demo: true, beispiel: b.id };
  }

  // Beispieldiktate für die Fake-Spracherkennung (der Reihe nach) – mit einer Notiz, wie die KI sie schreiben soll
  const DIKTATE = [
    {
      rohtext: "Knie rechts. Patientin berichtet weniger Schmerzen beim Treppensteigen, NRS drei. Flexion bis 115 Grad. 20 Minuten Krankengymnastik am Gerät, Beinpresse 35 Kilo dreimal zwölf. Zu Hause weiter Bridging, dreimal fünfzehn, täglich. Nächstes Mal Stabilisation auf dem Kreisel.",
      strukturiert: {
        befund: ["Flexion Knie rechts bis 115°"],
        massnahmen: ["KG am Gerät, 20 min", "Beinpresse 35 kg, 3 × 12 Wdh."],
        verlauf: ["Pat.: weniger Schmerz beim Treppensteigen, NRS 3", "Nächster Termin: Stabilisation auf dem Kreisel"],
        hausaufgaben: ["Bridging 3 × 15 Wdh., täglich (weiter)"],
        unklar: [],
      },
    },
    {
      rohtext: "Schulter links, Abduktion jetzt 140 Grad, kaum noch schmerzhafter Bogen. Manuelle Therapie 15 Minuten, Kräftigung Rotatorenmanschette mit Theraband grün. Für zu Hause Theraband grün, Außenrotation dreimal fünfzehn, jeden zweiten Tag.",
      strukturiert: {
        befund: ["Abduktion Schulter links bis 140°"],
        massnahmen: ["Manuelle Therapie, 15 min", "Kräftigung Rotatorenmanschette mit Theraband grün"],
        verlauf: ["Kaum noch schmerzhafter Bogen"],
        hausaufgaben: ["Außenrotation mit Theraband grün 3 × 15 Wdh., jeden 2. Tag"],
        unklar: [],
      },
    },
    {
      rohtext: "Halswirbelsäule, Patient mit Nackenschmerzen nach langer Bildschirmarbeit, NRS fünf. Rotation nach links eingeschränkt, nach rechts frei. Triggerpunkt am Trapezius Pass descendens links. Fünfzehn Minuten Massage, danach Dehnung. Hausaufgabe Dehnung Trapezius dreimal täglich, je dreißig Sekunden. Arbeitsplatz ergonomisch überprüfen wurde besprochen.",
      strukturiert: {
        befund: ["Pat.: Nackenschmerz nach langer Bildschirmarbeit, NRS 5", "HWS-Rotation links eingeschränkt, rechts frei", "Triggerpunkt M. trapezius pars descendens links"],
        massnahmen: ["Massage, 15 min", "Dehnung"],
        verlauf: ["Besprochen: Arbeitsplatz ergonomisch überprüfen"],
        hausaufgaben: ["Dehnung M. trapezius 3 × täglich, je 30 s"],
        unklar: ["„Pass descendens“ als „pars descendens“ gelesen"],
      },
    },
    {
      rohtext: "Lendenwirbelsäule. Patientin berichtet, dass das Sitzen im Büro besser geht, NRS drei. Finger-Boden-Abstand fünfzehn Zentimeter. ISG links mobilisiert, danach zwanzig Minuten Rumpfstabilisation auf der Matte. Für zu Hause Beckenkippen und Vierfüßlerstand, dreimal zehn, täglich.",
      strukturiert: {
        befund: ["Pat.: Sitzen im Büro geht besser, NRS 3", "FBA 15 cm"],
        massnahmen: ["Mobilisation ISG links", "Rumpfstabilisation auf der Matte, 20 min"],
        verlauf: [],
        hausaufgaben: ["Beckenkippen und Vierfüßlerstand 3 × 10 Wdh., täglich"],
        unklar: [],
      },
    },
    {
      rohtext: "Patientin berichtet, dass die Übungen zu Hause gut klappen, NRS zwei. Zwanzig Minuten Krankengymnastik mit Kräftigung und Koordination. Hausaufgaben wie besprochen weiter, dreimal pro Woche.",
      strukturiert: {
        befund: ["Pat.: Übungen zu Hause klappen gut, NRS 2"],
        massnahmen: ["KG mit Kräftigung und Koordination, 20 min"],
        verlauf: [],
        hausaufgaben: ["Übungen wie besprochen weiter, 3 × pro Woche"],
        unklar: [],
      },
    },
  ];
  // welches Beispieldiktat zu welchem Pseudonym passt (Index in DIKTATE); sonst das neutrale (letztes)
  const DIKTAT_MUSTER = [/knie/i, /schulter/i, /hws|nacken|halswirbel/i, /lws|lenden|rücken|ruecken|\bisg\b/i];

  // Beispielfragen für die Fake-Spracherkennung im Gespräch (ohne Diktat-Modus)
  const FRAGEN = [
    "Was wollte TP-01 beim letzten Mal?",
    "Welche Hausaufgaben hat TP-02 gerade?",
    "Wo sind die beiden Standorte der Praxis?",
  ];

  // Fragen zur Bedienung – dieselben Fakten wie im Prompt-Abschnitt BEDIENUNG der echten Puls
  const BEDIENUNG = [
    { muster: /(verwerf|lösch|wegwerf).*(aufnahme|diktat)|(aufnahme|diktat).*(verwerf|lösch|abbrech)/, text: "Beim Halten des Mikrofons den Finger nach links oder oben wegziehen und loslassen – danach kannst du noch „Rückgängig“ tippen." },
    { muster: /(verwerf|lösch).*entwurf|entwurf.*(verwerf|lösch)/, text: "Einen Entwurf verwirfst du mit dem Mülleimer oben rechts auf der Karte – gespeichert wird nur, was du mit „Speichern“ bestätigst." },
    { muster: /(lösch|entfern).*notiz|notiz.*(lösch|entfern)/, text: "Öffne die Notiz unter „Notizen“ und tippe auf „Löschen“ – vorher fragt die App noch einmal nach." },
    { muster: /abmeld|\bmeld\w*\b(?: \w+){0,3} ab\b|auslogg\w*|logout|log out/, text: "In den „Einstellungen“ (am Handy im Menü) auf „Abmelden“ tippen – oder auf „Testversion“ und dann „Abmelden“." },
    { muster: /hell|dunkel|dark ?mode|nachtmodus|farbe der app|einstellung/, text: "In den „Einstellungen“ (am Laptop links unten, am Handy im Menü) wählst du Hell, Dunkel oder wie das System." },
    { muster: /\bpdf\b|drucken|ausdruck/, text: "Unter jedem Bericht steht „Als PDF“, in einer gespeicherten Notiz „PDF“." },
    { muster: /wie (diktier|nehm|sprech)|mikro(fon)?\b.*(geht|funktion|benutz)/, text: "Halte das Mikrofon gedrückt, sprich und lass los – daraus wird ein Entwurf, den du prüfst und speicherst." },
  ];

  // v2.10: Puls' eigene Funktionen – VOR dem Praxiswissen geprüft, sonst wurde „Rezept von Hand eintragen“ zur Praxisfrage
  // (ohne Brain: „Ob du ein Rezept brauchst …“, mit Brain eine Wissenslücke – „weiß ich nicht“ zur eigenen Funktion)
  // v2.10 Klassik-Test: auch mit Tippfehlern („rezpet per hand eintragn“) – Azubis schreiben schnell
  const REZ = "(?:rez\\w{0,2}p\\w{0,2}t(?!ion)\\w*|rezpet\\w*|recept\\w*|verordnung\\w*)";
  // v2.12: ohne Netz, als App, Rundgang und Hilfe – dieselben Fakten wie im Prompt-Abschnitt BEDIENUNG
  // (auch mit Tippfehlern; „erste Schritte“, „Einführung“ und „keine Verbindung zum Beckenboden“ sind auch Physio-Sprache)
  const APP = "(?:puls|die app|diese app|das programm|die seite|dich)";
  const GERAET = "(?:aufs?|aufm|auf (?:mein|das|dem|unser)\\w*) (?:handy|iphone|telefon|tablet|ipad)\\b";
  const LEITUNG = "(?:netzt?|internet|empfang|wlan|w-lan|verbindung(?!\\s+(?:zu[mr]?|mit|zwischen)\\s+(?!server|internet|netz|wlan)))";
  const FUNKTIONEN = [
    { muster: new RegExp(`\\b(kein|keine|keinen|ohne|schlechtes?|wenig|schwaches?)\\s+${LEITUNG}(?!\\w)|(netz|internet|empfang|wlan|w-lan|verbindung)\\s+(ist\\s+)?(weg|aus|schlecht|abbricht|abbrechen|fehlt|futsch|spinnt|hängt|tot\\b|geht nicht)|\\boff?line\\b|funkl\\w{1,3}h|diktat(e)? wartet?|(geht|gehen|ging) .*(diktat|aufnahme)\\w* verloren`), text: "Ein Diktat geht ohne Netz nicht verloren: Die Aufnahme bleibt auf diesem Gerät, unter der Eingabe steht zum Beispiel „1 Diktat wartet“. Sobald wieder Netz da ist und die App offen ist, wird sie von selbst gesendet und danach auf dem Gerät gelöscht. „Abmelden“ löscht auch wartende Aufnahmen." },
    { muster: new RegExp(`install\\w*|\\binst\\w{1,2}l\\w?ier\\w*|\\bstartb\\w{2,6}irm|home-?\\s?bildschirm|homescreen|als app\\b|\\bgibt(?:'?s| es) (?:\\w+ ){0,3}app\\b(?!\\s+(?:für|zum|mit)\\s+(?!puls))|(?:das|es|${APP}) ${GERAET}.*(laden|holen|legen|bekomm\\w*|krieg\\w*|tun)|\\b(?:krieg|bekomm|hol|lad|leg|pack|tu)\\w* (?:(?:ich|man|wir|mir|du) )*(?:das|es|die|${APP}) ${GERAET}|${APP} .*(app ?store|play ?store)|(app ?store|play ?store)`), text: "Öffne die „Einstellungen“ und tippe bei „Als App“ auf „So geht’s“ – dort steht die Anleitung für dein Gerät. Kurz: am iPhone in Safari auf „Teilen“ und „Zu Home-Bildschirm hinzufügen“, auf Android im Menü des Browsers „Zum Startbildschirm hinzufügen“ oder „App installieren“." },
    { muster: /\brundg\w{2,3}\b|häufig\w* (gestellte\w* )?fragen|\bfaq\b|\bhilfe-?seite|\beinführung\b(?!\s+(in|ins|zu|zum|zur|für)\s+(?!puls|die app))|\banleitung\b(?!\s+(für|zu|zum|zur|von|der|des)\s+(?!puls|die app|dich))|^\W*(die )?ersten? schritte\W*$|ersten? schritte (mit|in|bei) (puls|der app)|\bwo (finde|gibt|ist|steht) .*\bhilfe\b/, text: "Unter „Hilfe“ (am Laptop links unten, am Handy im Menü) stehen die zehn häufigsten Fragen. Dort und in den „Einstellungen“ startest du auch den Rundgang – vier Karten, eine Minute." },
    { muster: new RegExp(`${REZ}.*(von hand|per hand|mit der hand|händisch|manuell|eintrag\\w*|eintipp\\w*|ohne foto)|(von hand|per hand|manuell|händisch).*${REZ}`), text: "Tipp auf „Rezept fotografieren“ und dann auf „Von Hand eintragen“ – dann kommt die Rezept-Karte leer zum Ausfüllen, mit Pflichtfeldern, Zuordnung zum Patienten und „Speichern“. In der Akte (unter „Notizen“ öffnen) steht „Von Hand“ im Block „Rezepte“." },
    { muster: new RegExp(`${REZ}.*(fotograf\\w*|\\bfoto|scann\\w*|einles\\w*|auslesen)|(fotograf\\w*|\\bfoto|scann\\w*).*${REZ}`), text: "Tipp auf „Rezept fotografieren“ und nimm ein Foto auf oder wähle eins – ich lese es aus und schlage vor, zu welchem Patienten es gehört. Gespeichert wird erst, wenn du es bestätigst." },
    // v2.12: Fragen vom ersten Tag – vorher „Dazu steht noch nichts im Brain“ (auch mit Tippfehlern; „Notizen zu Knie“ bleibt eine Suche)
    { muster: /\bwo (?:(?:finde?|sehe?|ist|sind|steh\w*|liegen|gibt) )(?:\w+ ){0,2}(?:not\w{0,2}zen?|dik?tate?|akten?|patientenliste)\b(?!\s+(?:zu[mr]?|über|mit|von|vom|für|wo|in|aus|bei|wegen)\b)|\bfinde? (?:mein\w*|die) (?:notiz\w*|diktat\w*|akten?) nicht\b/, text: "Deine Notizen stehen unter „Notizen“ (am Laptop links, am Handy oben): nach Patienten sortiert und mit Suche. Ein Diktat landet dort, sobald du den Entwurf mit „Speichern“ bestätigt hast." },
    { muster: /patient\w*(?: \w+){0,3} (?:anleg\w*|anzulegen|hinzu\w*|erstell\w*)\b|\b(?:leg|füg)\w*(?: \w+){0,4} patient\w*(?: \w+){0,2} (?:an|hinzu)\b|patient\w*(?: \w+){0,3} (?:fehlt|fehlen|nicht)(?: \w+){0,2} (?:liste|auswahl)\b/, text: "Unter „Notizen“ steht „Neuer Test-Patient“: ein Kürzel wie TP-07 eingeben, „Anlegen“ tippen – fertig. Hast du ein Rezept zur Hand, geht es mit „Rezept fotografieren“ noch schneller: Neue Patienten legst du dabei gleich mit an." },
    { muster: /^(?!.*w-?lan).*(?:\b(?:zugangs?|anmelde|login)?-?\s?(?:code|kode|passwort)\b(?: \w+){0,3} (?:vergessen|verloren|falsch|geht nicht|ging nicht|stimmt nicht|funktioniert nicht)|\bwo(?:her)? (?:bekomm|krieg|find|gibt)\w*(?: \w+){0,3} (?:zugangs?|anmelde|login)-?\s?(?:code|kode|passwort|daten))/, text: "Den Zugangscode gibt es in der Praxis – er gilt für das ganze Team. Ich selbst kenne ihn nicht, frag bitte dort nach." },
  ];

  // Antworten zur Praxis im Demo-Modus – nur Fakten aus knowledge/physioworks.md (ein Test prüft jede Zahl)
  const PRAXIS = [
    { muster: /standort|adresse|anfahrt|kieslingstra|thumenberger|\bwo\b.*(praxis|ihr|seid)/, text: "PhysioWorks hat zwei Standorte in Nürnberg:\n- Kieslingstraße 82, 90491 Nürnberg\n- Thumenberger Weg 89, 90491 Nürnberg" },
    { muster: /gegründet|seit wann|gründung|inhaber|wem gehört/, text: "PhysioWorks wurde 2011 von Philipp Engelhardt gegründet – er ist bis heute Inhaber der Praxis." },
    { muster: /telefon|erreich|öffnungszeit|geöffnet|anrufen|nummer|e-?mail/, text: "Telefonisch erreichst du die Praxis unter +49 911 23 99 823 (Mo, Di und Do 7:30–17:00, Mi 7:30–15:00, Fr 7:30–16:00 Uhr) oder per E-Mail an info@physio-works.de. Die Öffnungszeiten der Praxen selbst stehen nicht auf der Website." },
    { muster: /profi|sportler|athlet|ice tigers|hockey|olymp|verein/, text: "Laut Website behandelt PhysioWorks alle – vom Schmerzpatienten bis zum Olympia-Athleten. Die Praxis ist offizieller Partner der Nürnberg Ice Tigers und Kooperationspartner des Deutschen Hockey-Bunds." },
    { muster: /rezept(?!ion)|verordnung/, text: "Ob du für eine Behandlung ein Rezept brauchst, steht nicht auf der Website – das muss die Praxis noch bestätigen. Bekannt ist nur: Osteopathie ist eine Selbstzahlerleistung (85 € pro Behandlungseinheit)." },
    { muster: /preis|kosten|kostet|krankenkasse|\bkasse|privat|selbstzahl|osteopath/, text: "Auf der Website steht nur ein Preis: Osteopathie kostet 85 € pro Behandlungseinheit (Selbstzahlerleistung). PhysioWorks nennt sich Privatpraxis – wie sonst abgerechnet wird, muss die Praxis noch bestätigen." },
    { muster: /akupunktur|nadel|dry needling/, text: "Akupunktur gibt es laut Website u. a. bei akuten und chronischen Schmerzen, Arthrose, Kopfschmerz und Migräne – auch als Ohrakupunktur und Dry Needling. Genannt wird Dr. med. Rebecca Pohle." },
    { muster: /youngster|kinder|jugend/, text: "Das Youngster Training ist für Kinder und Jugendliche von 10 bis 16 Jahren: mittwochs je eine Stunde zwischen 14:00 und 19:00 Uhr, höchstens 4 pro Gruppe, mit 10er-Karten." },
    { muster: /trainingstherapie|\bmtt\b|trainingszeit|gerätetraining|trainier|\btraining\b/, text: "Die Medizinische Trainingstherapie beginnt mit einer Funktionsdiagnostik und läuft in Gruppen mit höchstens 4 Personen. Trainingszeiten: Mo–Do 7:00–19:00, Fr 7:00–18:00, Sa 9:00–14:00 Uhr." },
    { muster: /\bteam\b|mitarbeit|kolleg|praxismanag|wer arbeitet|\bdiem\b/, text: "Inhaber ist Philipp Engelhardt, Praxismanagerin ist Gabi Diem. Dazu kommen laut Website viele Kolleginnen und Kollegen aus Physiotherapie, Manueller Therapie, Training und Büro." },
    { muster: /leistung|angebot|bietet|therapien|was macht (die praxis|ihr|physioworks)/, text: "Laut Website bietet PhysioWorks:\n- Sportphysiotherapie\n- Manuelle Therapie\n- Medizinische Trainingstherapie\n- Youngster Training\n- Akupunktur\n\nDazu u. a. Lymphdrainage, Krankengymnastik nach Bobath und PNF, Kiefergelenkstherapie, Osteopathie und Kinesio-Tape." },
  ];

  // ------------------------------------------------------------------
  // Hilfen (wie im Worker: worker/src/notiz.js)
  // ------------------------------------------------------------------
  const glatt = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
  const kopie = (x) => JSON.parse(JSON.stringify(x));
  const leereNotiz = () => ({ befund: [], massnahmen: [], verlauf: [], hausaufgaben: [], unklar: [] });

  function punkte(werte) {
    if (typeof werte === "string") werte = werte.split("\n");
    if (!Array.isArray(werte)) return [];
    const gesehen = new Set();
    const aus = [];
    for (const w of werte) {
      if (typeof w !== "string" && typeof w !== "number") continue;
      const t = glatt(w).replace(/^[-•*–]\s*/, "").replace(/[([]\s*unklar\s*[)\]]/gi, "(unklar)").trim().slice(0, 600);
      const k = t.toLowerCase().replace(/[.;,]+$/, "");
      if (!t || gesehen.has(k)) continue;
      gesehen.add(k);
      aus.push(t);
      if (aus.length >= 30) break;
    }
    return aus;
  }

  function normalisieren(d) {
    const q = d && typeof d === "object" && !Array.isArray(d) ? d : {};
    const n = {};
    for (const k of ABSCHNITTE) n[k] = punkte(q[k]);
    n.unklar = punkte(q.unklar);
    const pruefung = NL.pruefungNormalisieren(q.pruefung, n.unklar);
    if (pruefung.length) n.pruefung = pruefung;
    return n;
  }

  const istLeer = (n) => ABSCHNITTE.every((k) => !n[k].length);

  function suchtext(p, rohtext, n) {
    const teile = [p.kuerzel, p.pseudonym, rohtext];
    for (const k of ABSCHNITTE) teile.push(...(n[k] || []));
    teile.push(...(n.unklar || []));
    return teile.filter(Boolean).join("\n").toLowerCase();
  }

  function suchwoerter(q) {
    return String(q || "").toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/\s+/)
      .map((w) => w.replace(/^-+|-+$/g, "")).filter((w) => w.length >= 2).slice(0, 5);
  }

  function kuerzelPruefen(roh) {
    const k = String(roh || "").trim().toUpperCase().replace(/\s+/g, "-");
    if (!/^[A-Z0-9-]{2,12}$/.test(k)) return { fehler: "Kürzel: 2–12 Zeichen, nur A–Z, 0–9 und Bindestrich." };
    if (!/[0-9]/.test(k)) return { fehler: "Kürzel braucht mindestens eine Ziffer (z. B. TP-01) – bitte keine Namen." };
    return { kuerzel: k };
  }

  function uuid() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
  }

  /** Datum einer Beispielnotiz: vor n Tagen um hh:mm (Ortszeit). */
  function datumVor(tage, uhrzeit, jetzt) {
    const d = new Date(jetzt - tage * TAG_MS);
    const [h, m] = uhrzeit.split(":").map(Number);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  }

  /** Einfache Zuordnung ohne KI (nur Demo): Sätze nach Stichwörtern in die Abschnitte. */
  function heuristik(rohtext) {
    const n = leereNotiz();
    // ohne Lookbehind-Regex: ältere iPhone-Safaris würden sonst das ganze Skript nicht laden
    for (const satz of rohtext.replace(/([.!?])\s+/g, "$1\n").split(/\n+/).map(glatt).filter(Boolean)) {
      const k = satz.toLowerCase();
      if (/zu ?hause|hausaufgabe|heimübung/.test(k)) n.hausaufgaben.push(satz);
      else if (/therapie|minuten|behandl|massage|lymph|mobilis|gemacht|übung|training|dehnung|theraband/.test(k)) n.massnahmen.push(satz);
      else if (/nächste|besser|schlechter|weniger|verlauf|termin|kontrolle/.test(k)) n.verlauf.push(satz);
      else n.befund.push(satz);
    }
    n.unklar.push(DEMO_HINWEIS);
    return normalisieren(n);
  }

  /** Notiz zum Transkript: bekannte Beispieldiktate (auch mehrere hintereinander) → passende Notiz, sonst Stichwort-Zuordnung. */
  function demoStrukturieren(rohtext) {
    const zeilen = String(rohtext).split("\n").map(glatt).filter(Boolean);
    const bekannt = zeilen.map((z) => DIKTATE.find((d) => glatt(d.rohtext) === z));
    if (zeilen.length && bekannt.every(Boolean)) {
      const n = leereNotiz();
      for (const d of bekannt) for (const k of Object.keys(n)) n[k].push(...d.strukturiert[k]);
      return normalisieren(n);
    }
    return heuristik(zeilen.join("\n"));
  }

  // ------------------------------------------------------------------
  // Demo-Assistent (ohne KI): gleiche Werkzeuge und Ergebnisformen wie der Worker (worker/src/chat.js)
  // ------------------------------------------------------------------
  const ZONE = "Europe/Berlin";
  const F_KURZ = new Intl.DateTimeFormat("de-DE", { timeZone: ZONE, weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const F_LANG = new Intl.DateTimeFormat("de-DE", { timeZone: ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const F_TEILE = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
  const anzeigeZeit = (z) => F_KURZ.format(new Date(z));
  const tagBerlin = (z) => {
    const t = Object.fromEntries(F_TEILE.formatToParts(new Date(z)).map((x) => [x.type, x.value]));
    return `${t.year}-${t.month}-${t.day}`;
  };
  const ALLE = [...ABSCHNITTE, "unklar"];
  const TITEL = { befund: "Befund", massnahmen: "Maßnahmen", verlauf: "Verlauf", hausaufgaben: "Hausaufgaben", unklar: "Unklar" };

  const WERKZEUG_NAMEN = ["patienten_auflisten", "notizen_suchen", "notiz_lesen", "heute_ueberblick", "notiz_entwurf_erstellen", "notiz_aenderung_vorschlagen", "bericht_erstellen", "patient_verlauf"];
  const STATUS = {
    patienten_auflisten: "Schaue in die Patientenliste …",
    notizen_suchen: "Durchsuche die Notizen …",
    notiz_lesen: "Lese die Notiz …",
    heute_ueberblick: "Schaue, was heute anliegt …",
    notiz_entwurf_erstellen: "Strukturiere das Diktat …",
    bericht_erstellen: "Schreibe den Bericht …",
    patient_verlauf: "Lese den Verlauf …",
    notiz_aenderung_vorschlagen: "Bereite die Änderung vor …",
  };

  /** Texte der festen Abläufe – gleich wie im Worker (worker/src/app.js, Route /api/chat). */
  function entwurfText(kuerzel, anzahlUnklar) {
    const n = anzahlUnklar;
    return `Hier ist dein Entwurf für **${kuerzel}**. Prüf ihn kurz – gespeichert wird erst, wenn du auf „Speichern“ tippst.${n ? ` ${n === 1 ? "Schau dir bitte den Punkt unter „Bitte prüfen“ an." : `Schau dir bitte die ${n} Punkte unter „Bitte prüfen“ an.`}` : ""}`;
  }
  function berichtText(kuerzel, anzahl, fehlt = []) {
    // v2.6: ein Berichtsformat für alle Krankheitsbilder (vorher Verlaufsbericht oder Zusammenfassung)
    const hinweis = fehlt.length ? ` Im Kopf fehlt noch: ${fehlt.join(" und ")} – bitte das Rezept in der Akte ergänzen.` : "";
    return `Hier ist der Therapiebericht für **${kuerzel}** aus ${anzahl === 1 ? "einer Sitzung" : `${anzahl} Sitzungen`}. Du kannst ihn als PDF speichern.${hinweis}`;
  }

  const offenePunkte = (st) => NL.offenePunkte(normalisieren(st));
  /** Bericht aus den Notizen ohne KI – in derselben Form, wie die Bericht-KI antwortet (praxislogik.js, alt → neu). */
  function demoBerichtInhalt({ notizen }) { return PL.demoBerichtInhalt({ notizen: notizen.map((n) => ({ ...n, strukturiert: normalisieren(n.strukturiert) })), offenePunkte }); }
  /** Wie im Worker: einheitlicher Bericht, Daten und Quellen aus den Notizen, ungültige Nummern fallen weg. */
  function berichtBauen(args) { return PL.berichtBauen(args); }

  class WerkzeugFehler extends Error {}

  /** Werkzeuge über die Fake-API – gleiche Namen, Eingaben, Fehlertexte und Ergebnisse wie im Worker. */
  function demoWerkzeuge(api, { jetzt = () => Date.now() } = {}) {
    const alleNotizen = async (patientId, q) => {
      const p = new URLSearchParams();
      if (patientId) p.set("patient_id", patientId);
      if (q) p.set("q", q);
      return (await api.anfrage(`/api/notizen${p.toString() ? `?${p}` : ""}`)).notizen;
    };
    async function patientSuchen(roh) {
      const eingabe = typeof roh === "string" ? roh.trim() : "";
      if (!eingabe) throw new WerkzeugFehler("Bitte das Kürzel des Test-Patienten angeben, z. B. TP-01.");
      const k = kuerzelPruefen(eingabe);
      const alle = (await api.anfrage("/api/patienten")).patienten;
      const p = !k.fehler && alle.find((x) => x.kuerzel === k.kuerzel);
      if (!p) throw new WerkzeugFehler(`Einen Test-Patienten „${eingabe}“ gibt es nicht. Vorhanden: ${alle.map((x) => x.kuerzel).join(", ") || "keine"}.`);
      return p;
    }
    function kompakt(n) {
      const s = normalisieren(n.strukturiert);
      const o = { id: n.id, kuerzel: n.kuerzel, datum: anzeigeZeit(n.erstellt_am) };
      if (n.geaendert_am) o.bearbeitet = anzeigeZeit(n.geaendert_am);
      for (const k of ABSCHNITTE) if (s[k].length) o[k] = s[k];
      const offen = NL.offenePunkte(s);
      const erledigt = NL.erledigtePunkte(s);
      if (offen.length) o.unklar = offen;
      if (erledigt.length) o.unklar_erledigt = erledigt;
      return o;
    }
    const quelle = (n) => ({ id: n.id, kuerzel: n.kuerzel, erstellt_am: n.erstellt_am });

    const AUS = {
      async patienten_auflisten() {
        const alle = (await api.anfrage("/api/patienten")).patienten;
        return { anzahl: alle.length, patienten: alle.map((p) => ({ kuerzel: p.kuerzel, beschreibung: p.pseudonym || "", notizen: p.anzahl || 0, ...(p.verordnung ? { diagnose: p.verordnung.diagnose || "", rezeptdatum: p.verordnung.rezeptdatum || "" } : {}) })) };
      },
      async notizen_suchen(e, k) {
        const anzahl = Number.isInteger(e.anzahl) ? Math.min(10, Math.max(1, e.anzahl)) : 5;
        const patient = e.kuerzel ? await patientSuchen(e.kuerzel) : null;
        const alle = await alleNotizen(patient && patient.id, typeof e.suchbegriff === "string" ? e.suchbegriff : "");
        const liste = alle.slice(0, anzahl);
        if (liste.length && k.senden) k.senden({ t: "quellen", notizen: liste.map(quelle) });
        return { gefunden: alle.length, notizen: liste.map(kompakt), hinweis: alle.length ? PL.OHNE_DIKTAT : "Keine passende Notiz gespeichert." };
      },
      async notiz_lesen(e, k) {
        if (typeof e.id !== "string" || !e.id) throw new WerkzeugFehler("Ungültige Notiz-id.");
        let n;
        try { n = (await api.anfrage(`/api/notizen/${encodeURIComponent(e.id)}`)).notiz; } catch { throw new WerkzeugFehler("Diese Notiz gibt es nicht (mehr)."); }
        if (k.senden) k.senden({ t: "quellen", notizen: [quelle(n)] });
        return { ...kompakt(n), diktat: String(n.rohtext || "").slice(0, 6000) };
      },
      async heute_ueberblick(e, k) {
        const t = new Date(jetzt());
        const heute = tagBerlin(t);
        const seit = t.getTime() - 7 * TAG_MS;
        const alle = await alleNotizen();
        const vonHeute = alle.filter((n) => tagBerlin(n.erstellt_am) === heute);
        const offen = alle
          .filter((n) => new Date(n.erstellt_am).getTime() >= seit)
          .flatMap((n) => NL.offenePunkte(normalisieren(n.strukturiert)).map((punkt) => ({ kuerzel: n.kuerzel, datum: anzeigeZeit(n.erstellt_am), punkt })))
          .slice(0, 12);
        if (vonHeute.length && k.senden) k.senden({ t: "quellen", notizen: vonHeute.slice(0, 6).map(quelle) });
        return {
          heute: F_LANG.format(t),
          termine: "Nicht verfügbar: Kalender und Praxissoftware sind in der Testversion nicht angebunden.",
          notizen_heute: vonHeute.slice(0, 10).map(kompakt),
          offene_unklare_stellen_letzte_7_tage: offen,
          zuletzt_dokumentiert: alle.slice(0, 3).map((n) => ({ kuerzel: n.kuerzel, datum: anzeigeZeit(n.erstellt_am) })),
        };
      },
      async notiz_entwurf_erstellen(e, k) {
        const patient = await patientSuchen(e.kuerzel);
        const diktat = (typeof e.diktat === "string" && e.diktat.trim()) || String(k.letzte || "").trim();
        if (!diktat) throw new WerkzeugFehler("Es gibt noch keinen Diktat-Text.");
        if (diktat.length > MAX_ROHTEXT) throw new WerkzeugFehler("Das Diktat ist zu lang.");
        const { strukturiert } = await api.anfrage("/api/strukturieren", { methode: "POST", body: { rohtext: diktat } });
        if (istLeer(strukturiert)) throw new WerkzeugFehler("Im Text steht nichts, was in eine Behandlungsnotiz gehört. Bitte die Behandlung diktieren.");
        if (k.senden) k.senden({ t: "entwurf", entwurf: { patient_id: patient.id, kuerzel: patient.kuerzel, pseudonym: patient.pseudonym || "", rohtext: diktat, strukturiert } });
        return {
          angezeigt: true, gespeichert: false, kuerzel: patient.kuerzel,
          stichpunkte: Object.fromEntries(ABSCHNITTE.map((x) => [x, strukturiert[x].length])),
          unklar: strukturiert.unklar,
          hinweis: "Der Entwurf wird als Karte angezeigt. Gespeichert wird erst, wenn die Therapeutin auf „Speichern“ tippt.",
        };
      },
      async notiz_aenderung_vorschlagen(e, k) {
        if (typeof e.id !== "string" || !e.id) throw new WerkzeugFehler("Ungültige Notiz-id – bitte die id aus notizen_suchen nehmen.");
        let n;
        try { n = (await api.anfrage(`/api/notizen/${encodeURIComponent(e.id)}`)).notiz; } catch { throw new WerkzeugFehler("Diese Notiz gibt es nicht (mehr)."); }
        const s = normalisieren(n.strukturiert);
        const geprueft = NL.aenderungPruefen(s, e.aenderungen);
        if (geprueft.fehler) throw new WerkzeugFehler(geprueft.fehler);
        const abschnitte = Object.fromEntries(ABSCHNITTE.filter((x) => geprueft.aenderungen.some((a) => a.abschnitt === x)).map((x) => [x, s[x]]));
        if (k.senden) k.senden({ t: "quellen", notizen: [quelle(n)] });
        if (k.senden) k.senden({ t: "aenderung", aenderung: { notiz_id: n.id, patient_id: n.patient_id, kuerzel: n.kuerzel, erstellt_am: n.erstellt_am, stand: n.geaendert_am || n.erstellt_am, abschnitte, aenderungen: geprueft.aenderungen } });
        return {
          angezeigt: true, gespeichert: false, kuerzel: n.kuerzel, datum: anzeigeZeit(n.erstellt_am), aenderungen: geprueft.aenderungen.length,
          hinweis: "Der Vorschlag wird als Karte mit Vorher/Nachher angezeigt. Gespeichert wird erst, wenn die Therapeutin auf „Übernehmen“ tippt.",
        };
      },
      async bericht_erstellen(e, k) {
        const patient = await patientSuchen(e.kuerzel);
        const liste = (await alleNotizen(patient.id)).slice(0, 200).reverse();
        if (!liste.length) throw new WerkzeugFehler(`Für ${patient.kuerzel} ist noch keine Notiz gespeichert.`);
        const verordnungen = patient.verordnung ? ((await api.anfrage(`/api/patienten/${encodeURIComponent(patient.id)}`)).verordnungen || []) : [];
        const verordnung = verordnungen[0] || null;
        const verdichtung = PL.verlaufVerdichten(liste, { offenePunkte });
        const bericht = berichtBauen({ patient, verordnung, verordnungen, notizen: liste, inhalt: demoBerichtInhalt({ notizen: liste }), erstellt: jetzt(), verdichtung });
        if (k.senden) k.senden({ t: "bericht", bericht });
        const tagText = (z) => anzeigeZeit(z).split(",").slice(0, 2).join(",");
        return { angezeigt: true, kuerzel: patient.kuerzel, sitzungen: liste.length, zeitraum: `${tagText(bericht.von)} bis ${tagText(bericht.bis)}`, aktueller_stand: bericht.zusammenfassung, ...(bericht.fehlt.length ? { fehlt: bericht.fehlt } : {}), ...(bericht.ohne_rezept.length ? { ohne_rezept: `Sitzungen ${PL.bereiche(bericht.ohne_rezept)}` } : {}) };
      },
      async patient_verlauf(e, k) {
        const patient = await patientSuchen(e.kuerzel);
        const liste = (await alleNotizen(patient.id)).slice(0, 200).reverse();
        if (!liste.length) throw new WerkzeugFehler(`Für ${patient.kuerzel} ist noch keine Notiz gespeichert.`);
        const v = PL.verlaufVerdichten(liste, { budget: 14000, vollErste: 1, vollLetzte: 4, offenePunkte });
        const voll = v.sitzungen.filter((x) => x.art === "voll").map((x) => liste[x.nr - 1]);
        if (k.senden) k.senden({ t: "quellen", notizen: voll.slice(-5).map(quelle) });
        const rezept = patient.verordnung;
        return {
          kuerzel: patient.kuerzel,
          sitzungen: liste.length,
          ...(rezept ? { rezept: { diagnose: rezept.diagnose || "", rezeptdatum: rezept.rezeptdatum || "" } } : { rezept: "keins gespeichert" }),
          hinweis: PL.verlaufHinweis(v),
          verlauf: v.text,
          ids: liste.map((n) => n.id),
        };
      },
    };

    return {
      definitionen: WERKZEUG_NAMEN.map((name) => ({ name })),
      async ausfuehren(name, eingabe, kontext = {}) {
        const f = Object.prototype.hasOwnProperty.call(AUS, name) ? AUS[name] : null;
        if (!f) return { inhalt: JSON.stringify({ fehler: `Unbekanntes Werkzeug: ${String(name).slice(0, 40)}` }), fehler: true, meldung: "Unbekanntes Werkzeug." };
        if (kontext.senden) kontext.senden({ t: "status", text: STATUS[name] });
        const e = eingabe && typeof eingabe === "object" && !Array.isArray(eingabe) ? eingabe : {};
        try {
          const ergebnis = await f(e, kontext);
          return { inhalt: JSON.stringify(ergebnis), fehler: false, ergebnis };
        } catch (err) {
          const meldung = (err && err.message) || "Technischer Fehler beim Lesen der Daten.";
          return { inhalt: JSON.stringify({ fehler: meldung }), fehler: true, meldung };
        }
      },
    };
  }

  /** Kürzel im Text finden („TP-01“, „tp 1“, „TP1“) – nur solche, die es gibt. */
  function kuerzelFinden(text, vorhandene = []) {
    const ohneNull = (k) => k.replace(/-0+(\d)/, "-$1");
    for (const m of String(text || "").matchAll(/\b([a-zäöü]{1,4})[\s-]?(\d{1,4})\b/gi)) {
      const roh = ohneNull(`${m[1]}-${m[2]}`.toUpperCase());
      const treffer = vorhandene.find((k) => ohneNull(k) === roh);
      if (treffer) return treffer;
    }
    return null;
  }

  // v2.7: „Puls“ ist auch ein Fachwort (Herzfrequenz) – kein Füllwort; nur die Anrede am Anfang („Puls, such …“) fällt weg
  const ANREDE = /^\s*(?:(?:hallo|hi|hey)\s+)?puls(?![a-zäöüß])\s*[,:!]+\s*/;
  const FUELLWOERTER = /\b(such(e|en|st)?|finde?n?|zeig(e|en)?|mir|notiz(en)?|meinen?|meiner|in|mit|nach|wo|steht|stand|den|der|die|das|dem|bitte|alle|über|zu|zum|zur|von|was|gibt|es|ich|du|hast|habe|eine?n?)\b/g;

  /** Einfache Absichtserkennung für den Demo-Modus (ohne KI). */
  // ---------- v2.5: Notiz per Gespräch ändern (Demo: vorbereitete Antworten ohne KI) ----------
  const VORBEREITET = "Vorbereitete Antwort ohne KI (Demo-Modus).";
  // \b reicht vor Umlauten nicht (JavaScript kennt dort nur ASCII-Wortgrenzen) – darum (?:^|[^\p{L}]). Kein „Blick
  // zurück“ (Lookbehind): Den kennt ein iPhone erst ab iOS 16.4, davor fiele die ganze Datei aus.
  const WILL_AENDERN = /(?:^|[^\p{L}])(?:änder|aender|korrigier|ersetz|setz)/iu;
  const VAGE = /(?:^|[^\p{L}])(?:(?:verbesser|überarbeit|ueberarbeit|optimier|umformulier|aufhübsch)|mach\p{L}*(?!\p{L})[^.?!]*[^\p{L}.?!](?:besser|schöner|schoener|professioneller|ordentlicher)(?!\p{L}))/iu;
  const KONKRET = /\b(?:die|den|das|der)\s+([\p{L}][\p{L}\p{N}-]*(?:\s+[\p{L}][\p{L}\p{N}-]*)?)\s+(?:auf|in)\s+(-?\d+(?:[.,]\d+)?)\s*(grad|°|kg|kilo(?:gramm)?|cm|zentimeter|min(?:uten)?|sek(?:unden)?|s)?(?![\p{L}])/iu;
  const EINHEIT = { grad: "°", "°": "°", kg: " kg", kilo: " kg", kilogramm: " kg", cm: " cm", zentimeter: " cm", min: " min", minuten: " min", s: " s", sek: " s", sekunden: " s" };

  /** „Ändere bei TP-01 die Flexion auf 110 Grad“ → { art: "aenderung", begriff, wert, einheit, tag, neueste }; unklar → „aenderung_vage“. */
  function aenderungErkennen(text, kuerzel) {
    const t = glatt(text);
    const will = WILL_AENDERN.test(t);
    const vage = VAGE.test(t);
    if (!will && !vage) return null;
    const m = KONKRET.exec(t);
    if (m && will) {
      const d = /\bvom\s+(\d{1,2})\.(\d{1,2})\./.exec(t);
      return {
        art: "aenderung", kuerzel, begriff: m[1].trim(), wert: m[2], einheit: (m[3] || "").toLowerCase(),
        tag: d ? `${d[1].padStart(2, "0")}.${d[2].padStart(2, "0")}.` : "",
        neueste: /\b(?:letzte[nr]?|neueste[nr]?|jüngste[nr]?|aktuelle[nr]?)\s+notiz/i.test(t),
        aelteste: /\b(?:erste[nr]?|älteste[nr]?|aelteste[nr]?)\s+notiz/i.test(t),
      };
    }
    if (vage || (will && (kuerzel || /\bnotiz/i.test(t)))) return { art: "aenderung_vage", kuerzel };
    return null;
  }

  /** Den ersten Wert hinter dem Begriff ersetzen; Einheit der Zeile bleibt (fehlt sie, die genannte). null = kein Wert. */
  function wertErsetzen(zeile, begriff, wert, einheit) {
    const i = zeile.toLowerCase().indexOf(begriff.toLowerCase());
    if (i < 0) return null;
    const ab = i + begriff.length;
    const m = /(-?\d+(?:[.,]\d+)?)(\s*(?:°|kg\b|cm\b|min\b|s\b|Wdh\.))?/u.exec(zeile.slice(ab));
    if (!m) return null;
    const anfang = ab + m.index;
    const neu = `${wert}${m[2] ? m[2] : EINHEIT[einheit] || ""}`;
    return zeile.slice(0, anfang) + neu + zeile.slice(anfang + m[0].length);
  }

  function absichtErkennen(text, kuerzelListe = []) {
    const t = String(text || "").toLowerCase().trim();
    if (!t) return { art: "unbekannt" };
    const auftrag = /^suche in meinen notizen:\s*(.+)$/is.exec(String(text || "").trim());
    if (auftrag) {
      const roh = auftrag[1];
      const woerter = suchwoerter(roh);
      if (woerter.length) {
        const anzeige = woerter.map((w) => { const i = roh.toLowerCase().indexOf(w); return i >= 0 ? roh.slice(i, i + w.length) : w; }).join(" ");
        return { art: "suche", suchbegriff: woerter.join(" "), anzeige };
      }
    }
    const kuerzel = kuerzelFinden(text, kuerzelListe);
    const hat = (re) => re.test(t);
    if (hat(/diagnose|empfiehl|empfehl|welche übung(en)? soll|was soll (ich|er|sie)|therapievorschlag|prognose|ist das (schlimm|normal)|was fehlt (ihm|ihr)/)) return { art: "rat" };
    const aenderung = aenderungErkennen(text, kuerzel);
    if (aenderung) return aenderung;
    if (kuerzel && t.length > 40 && hat(/notiz für|diktat|dokumentier|schreib.*notiz|neue notiz|behandlung (heute|eben)/)) return { art: "entwurf", kuerzel };
    if (hat(/bericht|zusammenfass|verlauf (von|für)|fasse? .*zusammen/)) return { art: "bericht", kuerzel };
    // v2.6: Fragen zur Historie über viele Termine
    if (kuerzel && hat(/entwickel|seit (beginn|anfang|start)|erstbefund|historie|veränder|veraender|im verlauf|über die (zeit|wochen|termine)|alle (sitzungen|termine)|wie war (es|das) (am anfang|zu beginn)/)) return { art: "verlauf", kuerzel };
    if (hat(/\bheute\b|steht an|tagesüberblick|überblick|termin/)) return { art: "heute" };
    if (kuerzel && hat(/hausaufgabe|heimübung|zu ?hause/)) return { art: "hausaufgaben", kuerzel };
    if (kuerzel && hat(/wollte|anliegen|beschwerde|gesagt|berichtet|erzählt|wie geht/)) return { art: "anliegen", kuerzel };
    if (kuerzel) return { art: "letzte", kuerzel };
    const funktion = FUNKTIONEN.find((x) => x.muster.test(t));
    if (funktion) return { art: "praxis", text: funktion.text };
    const praxis = PRAXIS.find((x) => x.muster.test(t));
    if (praxis) return { art: "praxis", text: praxis.text };
    // v2.12: nur als ganzes Wort – „Hilfe“, „Hinken“ und „Hier …“ fangen auch mit „hi“ an und wurden begrüßt statt beantwortet
    if (hat(/^(?:(?:hallo|hi|hey|guten (?:morgen|tag|abend)|servus|moin)(?![a-zäöüß])|grüß)/)) return { art: "hallo" };
    const kurz = t.length <= 40; // Smalltalk nur bei kurzen Nachrichten – sonst ist es eine Frage
    if (kurz && hat(/\b(danke|dankeschön|merci|super|prima|klasse|perfekt|top)\b|vielen dank/)) return { art: "danke" };
    if (kurz && hat(/\b(tschüss|tschüs|ciao|bye)\b|bis (morgen|später|bald|dann)|schönen (abend|tag|feierabend)|gute nacht/)) return { art: "tschuess" };
    if (kurz && hat(/wie geht('?s| es) (dir|ihnen)|wie läuft('?s| es) bei dir/)) return { art: "befinden" };
    const bedienung = BEDIENUNG.find((x) => x.muster.test(t));
    if (bedienung) return { art: "praxis", text: bedienung.text };
    if (hat(/wer bist du|wer ist puls\b|was kannst du|wie funktionierst|\bhilfe\b/)) return { art: "hilfe" };
    const woerter = suchwoerter(t.replace(ANREDE, "").replace(FUELLWOERTER, " "));
    if (woerter.length) {
      // für die Antwort so geschrieben, wie getippt (Suche selbst ist unabhängig von Groß-/Kleinschreibung)
      const roh = String(text || "");
      const anzeige = woerter.map((w) => { const i = roh.toLowerCase().indexOf(w); return i >= 0 ? roh.slice(i, i + w.length) : w; }).join(" ");
      return { art: "suche", suchbegriff: woerter.join(" "), anzeige };
    }
    return { art: "unbekannt" };
  }

  const datumAus = (n) => ((/(\d{2}\.\d{2}\.)\d{4}/.exec((n && n.datum) || "") || [])[1] || "");
  const liste = (punkteListe) => punkteListe.map((x) => `- ${x}`).join("\n");

  /** v2.5: Änderungswunsch im Demo-Modus – nachfragen, ablehnen oder einen Vorschlag als Karte zeigen. */
  async function aenderungImGespraech(a, { sag, nutze, warte }) {
    const beispiel = (k) => `„Ändere bei ${k || "TP-01"} die Flexion auf 110 Grad.“`;
    const mit = (text) => sag(`${text}\n\n${VORBEREITET}`);
    if (a.art === "aenderung_vage") {
      await warte(450);
      return mit(`Das ändere ich so nicht – ich schlage nur konkrete Änderungen vor, damit nichts in die Notiz kommt, was du nicht gesagt hast. Was genau soll wie geändert werden? Zum Beispiel: ${beispiel(a.kuerzel)}`);
    }
    const wunsch = `${a.wert}${EINHEIT[a.einheit] || ""}`;
    if (!a.kuerzel) { await warte(450); return mit(`Bei welchem Test-Patienten? Nenn mir bitte das Kürzel, zum Beispiel: „Ändere bei TP-01 die ${a.begriff} auf ${wunsch}.“`); }
    const r = await nutze("notizen_suchen", { kuerzel: a.kuerzel, anzahl: 10 });
    if (r.fehler) return mit(r.meldung || "Die Notizen konnten nicht gelesen werden.");
    let notizen = (r.ergebnis && r.ergebnis.notizen) || [];
    if (a.tag) notizen = notizen.filter((n) => datumAus(n) === a.tag);
    else if (a.neueste) notizen = notizen.slice(0, 1);
    else if (a.aelteste) notizen = notizen.slice(-1);
    const begriff = a.begriff.toLowerCase();
    const treffer = [];
    for (const n of notizen) for (const ab of ABSCHNITTE) for (const z of n[ab] || []) if (z.toLowerCase().includes(begriff)) treffer.push({ n, ab, z });
    if (!treffer.length) return mit(`In ${a.tag ? `der Notiz vom ${a.tag}` : "den Notizen"} von **${a.kuerzel}** finde ich „${a.begriff}“ nicht. Nenn mir den Begriff so, wie er in der Notiz steht.`);
    const ids = [...new Set(treffer.map((t) => t.n.id))];
    if (ids.length > 1) {
      return mit(`Bei **${a.kuerzel}** steht „${a.begriff}“ in ${ids.length} Notizen:\n${liste(treffer.map((t) => `am ${datumAus(t.n)}: ${t.z}`))}\nWelche meinst du? Schreib zum Beispiel: „Ändere bei ${a.kuerzel} in der Notiz vom ${datumAus(treffer[0].n)} die ${a.begriff} auf ${wunsch}.“`);
    }
    if (treffer.length > 1) {
      return mit(`In der Notiz vom ${datumAus(treffer[0].n)} steht „${a.begriff}“ mehrmals:\n${liste(treffer.map((t) => t.z))}\nWelche Zeile meinst du? Nenn mir ein Wort, das nur in dieser Zeile steht.`);
    }
    const t = treffer[0];
    const nachher = wertErsetzen(t.z, a.begriff, a.wert, a.einheit);
    if (!nachher) return mit(`In dieser Zeile finde ich keinen Wert, den ich sicher ändern kann: „${t.z}“. Bitte bearbeite die Notiz im Notizordner.`);
    if (nachher === t.z) return mit(`In der Notiz vom ${datumAus(t.n)} steht schon „${t.z}“ – da ändere ich nichts.`);
    const v = await nutze("notiz_aenderung_vorschlagen", { id: t.n.id, aenderungen: [{ abschnitt: t.ab, vorher: t.z, nachher }] });
    if (v.fehler) return mit(`Das hat nicht geklappt: ${v.meldung}`);
    return mit(`Hier ist mein Vorschlag für **${a.kuerzel}** (Notiz vom ${datumAus(t.n)}) – nur diese Zeile ändert sich. Gespeichert wird erst, wenn du auf „Übernehmen“ tippst.`);
  }

  /** Text wie beim Streaming in kleinen Stücken ausgeben. */
  async function textStroemen(text, senden, warte) {
    const stuecke = String(text).match(/\S+\s*|\s+/g) || [];
    for (let i = 0; i < stuecke.length; i += 2) {
      senden({ t: "text", d: stuecke.slice(i, i + 2).join("") });
      await warte(18);
    }
  }

  const ANTWORT = {
    rat: "Das entscheidest du als Therapeutin oder Therapeut – Diagnosen und Empfehlungen gebe ich nicht. Ich kann dir aber zeigen, was in den Notizen steht, zum Beispiel mit „Letzte Notiz von TP-01“.",
    hallo: `Hallo! Ich bin ${MARKE.NAME}. Ich bereite Behandlungsnotizen vor, suche in deinen Notizen, schreibe Berichte und beantworte Fragen zur Praxis. Womit fangen wir an?`,
    hilfe: `Ich bin ${MARKE.NAME}, die Assistenz für PhysioWorks. Ich kann:\n- eine Behandlung aus deinem Diktat als Notiz vorbereiten\n- Notizen durchsuchen, z. B. „Was wollte TP-01?“\n- den Therapiebericht als PDF erstellen – ein Format für alle Krankheitsbilder, aus allen Sitzungen\n- ein Rezept per Foto auslesen und dem richtigen Patienten zuordnen (du bestätigst)\n- Fragen zur Praxis beantworten, z. B. „Wo sind die Standorte?“`,
    danke: "Gern! Sag Bescheid, wenn du noch etwas brauchst.",
    tschuess: "Bis bald!",
    befinden: "Danke der Nachfrage – mir geht's gut. Womit kann ich dir helfen?",
    unbekannt: "Dazu habe ich nichts gespeichert. Im Demo-Modus verstehe ich einfache Fragen – probier zum Beispiel „Was wollte TP-01?“, „Hausaufgaben von TP-02“ oder „Wo sind die Standorte?“.",
  };

  // Brain-Hilfen gibt es nur mit aktivem Brain: im Browser als nachgeladene Globale, in Node per require
  function brainModul(global, datei) {
    try {
      if (typeof self !== "undefined" && self[global]) return self[global];
      if (typeof require === "function") return require(datei);
    } catch { /* nicht geladen */ }
    return null;
  }
  const BRAIN_BEISPIELANTWORT = "Beispielantwort aus dem Demo-Modus – hier stünde, was du gesagt hast.";
  const BRAIN_VORSCHLAG_TEXT = "Passt das so? Gespeichert wird erst, wenn du auf „Übernehmen“ tippst.";
  // Eine ausformulierte Frage zur Praxis („Habt ihr …?“, „Wo ist …?“) geht ans Brain. Bloße Stichwörter („Theraband?“)
  // suchen wie bisher erst in den Notizen – steht dort nichts und war es eine Frage, ist es eine Lücke im Brain.
  const PRAXISFORM = /^(?:und\s+)?(wo|wann|wie|was|wer|wen|wem|welche[rsnm]?|wieso|warum|gibt es|gibts|habt ihr|hat die praxis|bietet ihr|bieten wir|kann man|kann ich|macht ihr|machen wir|seit wann|seid ihr|sind wir|nehmt ihr|nehmen wir|ist die praxis|ist das|behandelt ihr|brauche ich|braucht man|arbeitet ihr|muss ich|muss man|darf ich|darf man|haben wir|ab wann|bis wann|in welche[rmn]?|an welche[rmn]?|zu welche[rmn]?|ab welche[rmn]?|für wen)\b/i;
  const ENDET_ALS_FRAGE = /\?\s*$/;
  // Der Name der Praxis steht in fast keinem Eintrag – eine Antwort muss ihn nicht enthalten („Seit wann gibt es PhysioWorks?“)
  const BRAIN_NEBENSACHE = ["PhysioWorks", "Physio Works"];
  // Gruß, Dank und Anrede am Anfang gehören nicht zur Frage: „Hi, wo ist die Praxis?“, „Super, danke! Und wie sind die Telefonzeiten?“
  const BRAIN_GRUSS = /^\s*(?:(?:hallo|hi|hey|servus|moin|grü(?:ß|ss)\s+(?:gott|dich)|guten\s+(?:morgen|tag|abend)|super|prima|klasse|perfekt|top|ok(?:ay)?|alles\s+klar|danke(?:schön)?|vielen\s+dank|merci)(?![a-zäöüß])[\s,!.–-]*)+(?:(?:puls|dir)(?![a-zäöüß])[\s,!.:–-]*)?(?:und\s+)?/i;
  const ECHTER_GRUSS = /^\s*(?:hallo|hi|hey|servus|moin|grü(?:ß|ss)|guten\s+(?:morgen|tag|abend))(?![a-zäöüß])/i;
  // Fragen nach Patienten ohne Kürzel („Wer hatte Schulterschmerzen?“) meinen die Notizen – nie das Brain, nie eine Lücke
  const BRAIN_NOTIZFRAGE = /\bnotiz|\bwer hat(?:te)?\b|\bbei wem\b|\bwelche[rmn]? patient|\bwelche patientin/i;
  // „Was steht heute an?“ und „Welche Termine habe ich heute?“ bleiben der Tagesüberblick (der eigene Tag) –
  // „Wie buche ich einen Termin?“ ist eine Praxisfrage
  const BRAIN_UEBERBLICK = new RegExp([
    "\\bwas steht\\b.*\\ban\\b", "tages?überblick", "^\\W*(?:heute|überblick)\\W*$", "\\bwas (?:liegt|gibt es|ist) heute\\b",
    "\\b(?:meine?|unsere?) (?:termine?|tag|kalender)\\b", "\\b(?:hab|habe|haben) (?:ich|wir)\\b[^?]*\\btermin", "\\btermin\\w*\\b[^?]*\\b(?:hab|habe|haben) (?:ich|wir)\\b",
    "\\bwas (?:hab|habe|haben) (?:ich|wir) heute\\b",
  ].join("|"), "i");

  // ---- Kernregel vor Brain: keine Diagnosen, keine Therapie- oder Medikamentenempfehlungen ----
  // Zwei Riegel, beide nur mit Brain-Kontext: (1) die FRAGE bittet um Rat, (2) die ANTWORT aus dem Brain enthielte einen.
  // Fragen nach dem Angebot der Praxis („Bietet ihr Akupunktur bei Migräne an?“, „Was macht ihr bei Arthrose?“) sind kein Rat.
  const BESCHWERDE = "(?:schmerz\\w*|\\bweh\\b|wehtu\\w*|verspann\\w*|entzünd\\w*|geschwollen|schwellung\\w*|bandscheib\\w*|\\bvorfall|arthrose|migräne|kopfweh|fieber|verletz\\w*|zerr\\w*|prell\\w*|\\bbruch\\b|gebrochen|verstauch\\w*|schwindel\\w*|taubheit|kribbel\\w*|hexenschuss|ischias|kr[aä]mpf\\w*|muskelkater|erkält\\w*|grippe|blockade|blockiert|\\bsteif\\w*|rheuma|gicht|osteoporose|skoliose|karpaltunnel|tennisarm|golferarm|fersensporn|beschwerden|symptom\\w*|\\bop\\b|operation|operiert|\\briss\\b|schleudertrauma)";
  const ARZNEI = "(?:ibuprofen|paracetamol|diclofenac|voltaren|novalgin|metamizol|aspirin|naproxen|tramadol|tilidin|kortison|cortison|schmerzmittel|schmerztablette\\w*|antibiotik\\w*)";
  const ANGEBOT = /\b(?:bietet ihr|bieten wir|macht ihr|machen wir|habt ihr|haben wir|gibt es|gibts|behandelt ihr|behandeln wir|bei euch|bei uns|in der praxis|in eurer praxis|in unserer praxis|zur akupunktur|zur osteopathie|zum training|zur therapie|zur behandlung)\b/i;
  // Wörter, die zeigen, dass es um Zeiten und Abläufe der Praxis geht – nicht um Rat („Darf ich samstags trainieren?“,
  // „Soll ich lieber anrufen oder mailen?“, „Habe ich einen Termin?“)
  const ABLAUF = /\b(?:wann|wo|montags?|dienstags?|mittwochs?|donnerstags?|freitags?|samstags?|sonntags?|wochenende|feiertags?|uhr|abends|morgens|mittags|vormittags|nachmittags|ohne (?:termin|rezept|anmeldung)|termin\w*|rezept\w*|rechnung\w*|gutschein\w*|karte|platz|anmeld\w*|anrufen|mailen|schreiben|buchen|vorbeikommen|parken|zahlen|bezahlen|überweisen|mitbringen|kostet|kosten)\b/i;
  const MITTEL = "(?:tablette\\w*|medikament\\w*|pille\\w*|salbe\\w*|tropfen|spritze\\w*|präparat\\w*)";
  // (1) immer eine Bitte um Rat – egal, was sonst im Satz steht
  const RAT_IMMER = new RegExp([
    `\\b${ARZNEI}\\b`,
    "\\bwelche[sn]? (?:medikament|tablette|salbe|spritze)\\w*",
    "\\b(?:soll|sollte|darf|kann|muss) (?:ich|er|sie|man|der patient|die patientin)\\b.{0,60}\\b(?:einnehmen|schlucken|spritzen)\\b",
    `\\b${MITTEL}\\b.{0,60}\\b(?:nehmen|geben|auftragen|verwenden)\\b`,
    `\\b(?:nehmen|geben|auftragen|verwenden)\\b.{0,60}\\b${MITTEL}\\b`,
    "\\b(?:was|welche \\w+) (?:empfiehlst|empfehlen|rätst|raten|würdest) (?:du|sie)\\b",
    "^\\W*was (?:hab|habe|hat) (?:ich|er|sie)(?: denn| wohl| da)?\\W*$", // „Was hab ich?“ – die Frage nach der Diagnose
  ].join("|"), "i");
  // (2) nur zusammen mit einer Beschwerde („… bei Rückenschmerzen“) – und nicht als Frage nach dem Angebot der Praxis
  const RAT_MIT_BESCHWERDE = new RegExp([
    "\\bwas (?:hilft|tun|machen|kann (?:ich|man)|soll(?:te)? (?:ich|man)|würdest du)\\b",
    "\\b(?:hilft|helfen|heilt|heilen|wirkt|bringt)\\b",
    "\\bist\\b.{0,60}\\b(?:gut|sinnvoll|besser|schlimm|gefährlich|normal|ratsam|geeignet)\\b",
    "\\bwelche (?:therapie|behandlung)\\b.{0,60}\\b(?:beste\\w*|hilft|helfen|empfiehl\\w*|empfehl\\w*|sinnvoll)\\b",
    "\\b(?:darf|soll|sollte|muss) (?:ich|man|er|sie)\\b",
    "\\b(?:hab|habe|hat) (?:ich|er|sie)\\b",
  ].join("|"), "i");
  // (3) auch ohne Beschwerde – aber nicht, wenn es um das Angebot oder um Zeiten und Abläufe der Praxis geht
  //     („Wie oft sollte ich trainieren?“ ja · „Darf ich samstags trainieren?“ nein · „Habe ich einen Termin?“ nein)
  const RAT_OHNE_BESCHWERDE = new RegExp([
    // („üben“ ohne \\b davor: die Wortgrenze greift in JavaScript vor Umlauten nicht)
    "\\b(?:darf|soll|sollte|muss) (?:ich|man|er|sie)\\b.{0,60}(?:\\b(?:trainieren|sport|belasten|pausieren|schonen|kühlen|wärmen|dehnen|laufen|joggen|heben)|\\süben)\\b",
    "\\b(?:soll|sollte) ich\\b.{0,60}\\b(?:lieber|besser|oder)\\b",
    "\\b(?:hab|habe) ich (?:einen?|eine)\\b",
    "\\bwelche (?:dehn)?übung(?:en)?\\b",
  ].join("|"), "i");
  const HAT_BESCHWERDE = new RegExp(BESCHWERDE, "i");
  /** Bittet die Frage um medizinischen Rat (Diagnose, Übung, Therapie-Wahl, Medikament)? */
  function istRatFrage(frage) {
    const t = String(frage || "");
    if (RAT_IMMER.test(t)) return true;
    if (ANGEBOT.test(t)) return false; // „Bietet ihr Akupunktur bei Migräne an?“, „Welche Übungen macht ihr im Youngster Training?“
    if (HAT_BESCHWERDE.test(t)) return RAT_MIT_BESCHWERDE.test(t);
    return RAT_OHNE_BESCHWERDE.test(t) && !ABLAUF.test(t);
  }
  // … und enthielte die Antwort aus dem Brain einen? (Medikament, Dosierung, Diagnose, Empfehlung zu einer Beschwerde)
  const RAT_IN_ANTWORT = new RegExp([
    `\\b${ARZNEI}\\b`,
    "\\b\\d+(?:[.,]\\d+)?\\s?(?:mg|ml|µg|tropfen)\\b",
    "\\b(?:\\d+|ein|zwei|drei)\\s?(?:x|×|mal)\\s?(?:täglich|am tag|pro tag)\\b",
    "\\bdiagnose\\s*:",
    `\\b(?:empfehl\\w+|empfiehl\\w+|empfohlen|raten wir|sollte[nst]*)\\b[^.\\n]{0,80}${BESCHWERDE}`,
    `${BESCHWERDE}[^.\\n]{0,80}\\b(?:empfehl\\w+|empfiehl\\w+|empfohlen|raten wir|sollte[nst]*)\\b`,
  ].join("|"), "i");

  // Bedienung des Brains (nur mit Brain-Kontext) – sonst würden diese Fragen zu Wissenslücken der Praxis
  const BRAIN_BEDIENUNG = [
    { muster: /\b(?:meld\w*(?: \w+){0,3} ab|mich abmelden|abmelden|auslogg\w*|logout|log out)\b/, text: "In den „Einstellungen“ (am Handy im Menü) auf „Abmelden“ tippen – oder auf „Testversion“ und dann „Abmelden“." },
    { muster: /\bwie\b.*\b(?:lege?|erstell\w*|schreib\w*|trag\w*)\b.*\b(?:brain|eintrag)\b|\bneuen? (?:brain-)?eintrag\b/, text: "Im Bereich „Brain“ auf „Neu“ tippen, Titel und Inhalt schreiben, speichern. Oder sag mir im Gespräch „Merke dir: …“ – dann mache ich einen Vorschlag, den du mit „Übernehmen“ speicherst." },
    { muster: /\bwie\b.*(?:\sänder\w*|\b(?:bearbeit\w*|korrigier\w*))\b.*\b(?:brain|eintrag)\b/, text: "Öffne den Eintrag im Bereich „Brain“ und tippe auf „Bearbeiten“. Oder sag mir „Ändere die Telefonzeiten: …“ – ich zeige dir Vorher und Nachher, gespeichert wird erst mit „Übernehmen“." },
    { muster: /\b(?:export\w*|sicher\w*|backup)\b.*\bbrain\b|\bbrain\b.*\b(?:export\w*|sicher\w*|herunterlad\w*)\b/, text: "Im Bereich „Brain“ über das Menü „Mehr“ (drei Punkte) → „Exportieren“. Du bekommst das Wissen als Markdown-Dateien." },
    { muster: /\bwas ist (?:das|ein|dein|mein|unser) brain\b|\bwo (?:finde ich|ist) (?:das|mein|dein) brain\b|\bwozu\b.*\bbrain\b/, text: "Das Brain ist das Gedächtnis der Praxis: alles, was ich über PhysioWorks weiß – Standorte, Leistungen, Zeiten, offene Fragen. Du findest es links unter „Brain“ (am Handy im Menü) und kannst dort jeden Eintrag ansehen und ändern. Praxisfragen beantworte ich nur daraus." },
  ];

  /**
   * Ein Gesprächsschritt im Demo-Modus: Absicht erkennen, Werkzeug nutzen, kurz antworten.
   * brain = der Brain-Kontext aus der Anfrage (Bauplan §5.1). Ist er da, kommen Praxisfragen NUR daraus – mit den
   * Ereignissen „quellen“ und „luecke“ –, nie aus den fest eingebauten Texten (PRAXIS).
   */
  async function demoGespraech({ letzte, werkzeuge, senden, warte = () => Promise.resolve(), brain = null, brainAntwort = null, brainHilfen = null }) {
    const sag = (text) => textStroemen(text, senden, warte);
    const k = { letzte, senden };
    const nutze = async (name, eingabe) => {
      await warte(320);
      const r = await werkzeuge.ausfuehren(name, eingabe, k);
      await warte(420);
      return r;
    };
    const patienten = await werkzeuge.ausfuehren("patienten_auflisten", {}, {});
    const kuerzelListe = ((patienten.ergebnis && patienten.ergebnis.patienten) || []).map((p) => p.kuerzel);
    let a = absichtErkennen(letzte, kuerzelListe);
    const hilfen = brain ? brainHilfen || brainModul("PulsBrainInterview", "./brain-interview.js") : null;
    const befehl = hilfen ? hilfen.befehlErkennen(letzte) : null;
    // v2.5: Notiz ändern – konkret („… bei TP-01 die Flexion auf 110 Grad“) oder vage („Mach es besser“ → Nachfrage). Mit Brain
    // gehen dessen Befehle vor („Ändere die Telefonzeiten: …“, „Merke dir: …“), und eine Frage an die Praxis („Kann ich bei
    // euch meine Kraft verbessern?“) ist kein Änderungswunsch.
    if (a.art === "aenderung" || a.art === "aenderung_vage") {
      const frageAnPraxis = brain && !a.kuerzel && PRAXISFORM.test(String(letzte || "").trim()) && !BRAIN_NOTIZFRAGE.test(String(letzte || ""));
      if (!befehl && !frageAnPraxis) return aenderungImGespraech(a, { sag, nutze, warte });
      a = { art: "unbekannt" };
    }

    const suche = brain ? brainModul("PulsBrainSuche", "./brain-suche.js") : null;
    const antworten = brain ? brainAntwort || (suche && suche.antwortAusKontext) : null;
    let brainLuecke = null; // Stichwort-Frage ohne Treffer im Brain: erst die Notizen, dann (wenn auch dort nichts steht) die Lücke
    if (brain && antworten) {
      const knoten = Array.isArray(brain.knoten) ? brain.knoten : [];
      // Befehle zuerst: „Merke dir: Wir empfehlen, zehn Minuten früher da zu sein“ ist Praxiswissen, keine Bitte um Rat
      if (befehl && befehl.art === "merken") {
        await warte(450);
        senden({ t: "brain_vorschlag", vorschlag: { ...hilfen.merkenOhneKi(befehl.text), ohneKi: true } });
        return sag(BRAIN_VORSCHLAG_TEXT);
      }
      if (befehl && befehl.art === "aendern") {
        await warte(450);
        // welcher Eintrag? Der, der zum Teil vor dem Doppelpunkt passt („die Telefonzeiten“) – nicht zum neuen Inhalt.
        const zielText = hilfen.aendernZiel ? hilfen.aendernZiel(befehl.text) : befehl.text;
        if (/kernregel/i.test(zielText)) return sag("Die Kernregeln stehen fest im Code – über das Brain oder das Gespräch lassen sie sich nicht ändern.");
        if (/\b(?:persona|regeln?)\b/i.test(zielText)) return sag("Persona und Regeln änderst du direkt im Brain: Eintrag öffnen und auf „Bearbeiten“ tippen. So siehst du genau, was sich ändert – im Gespräch ändere ich sie nicht.");
        // Der Eintrag muss das Gemeinte in Titel oder Tags tragen – sonst träfe „Ändere die Mittagspause: …“ irgendeinen Eintrag.
        const ziel = suche && suche.zielFinden ? suche.zielFinden(zielText, knoten) : knoten[0] || null;
        if (!ziel) return sag("Dazu finde ich keinen Eintrag im Brain – ich weiß nicht, welchen ich ändern soll. Nenn mir den Titel („Ändere die Telefonzeiten: …“) oder leg mit „Merke dir: …“ einen neuen an.");
        // „Ändere die Telefonzeiten“ – es fehlt, was dort stehen soll: nachfragen statt einen leeren Vorschlag zu zeigen
        if (hilfen.aendernNurZiel && hilfen.aendernNurZiel(befehl.text)) return sag(`Was soll bei **${ziel.titel}** künftig stehen? Sag es gleich dazu: „Ändere ${befehl.text.replace(/[.!?]+$/, "")}: …“`);
        senden({ t: "brain_vorschlag", vorschlag: { ...hilfen.aendernOhneKi({ knoten: ziel, wunsch: befehl.text }), ...(ziel.ganz === true ? { ganz: true } : {}) } });
        return sag(`Ich habe eine Änderung für **${ziel.titel}** vorbereitet. ${BRAIN_VORSCHLAG_TEXT}`);
      }
      // Gruß und Dank am Anfang abtrennen – der Rest ist die Frage („Hey Puls, habt ihr Parkplätze?“)
      const ganz = String(letzte || "").trim();
      const ohneGruss = ganz.replace(BRAIN_GRUSS, "").trim();
      const frage = ohneGruss.length >= 3 ? ohneGruss : ganz;
      if (frage !== ganz) a = absichtErkennen(frage, kuerzelListe);
      // „Hilft mir jemand beim Parken?“ beginnt nur mit den Buchstaben „hi“ – kein Gruß, sondern eine Frage
      if (a.art === "hallo" && !ECHTER_GRUSS.test(frage)) a = { art: "unbekannt" };
      // medizinischer Rat: Absage wie ohne Brain – keine Antwort aus dem Brain, keine Lücke (mit Kürzel bleibt es eine Notiz-Frage)
      if (!a.kuerzel && a.art !== "rat" && istRatFrage(frage)) { await warte(450); return sag(ANTWORT.rat); }
      const bedienung = a.kuerzel ? null : BRAIN_BEDIENUNG.find((x) => x.muster.test(frage.toLowerCase()));
      if (bedienung) { await warte(450); return sag(bedienung.text); }
      // Praxisfrage? Fakten zur Praxis (nicht die Bedienung der App), Unbekanntes und freie Suchwörter – außer es geht um
      // Notizen oder Patienten. Dazu, was die alten Absichten vorher abfingen: Fragen mit „Termin“ oder „heute“ (außer dem
      // Tagesüberblick selbst) und Fragen ÜBER Berichte ohne Kürzel („Wie ist ein Verlaufsbericht aufgebaut?“).
      const zuNotizen = BRAIN_NOTIZFRAGE.test(frage);
      const praxis = !a.kuerzel && a.art !== "rat" && (
        (a.art === "praxis" && PRAXIS.some((x) => x.text === a.text)) || a.art === "unbekannt" || (a.art === "suche" && !zuNotizen)
        || (a.art === "heute" && !BRAIN_UEBERBLICK.test(frage))
        || (a.art === "bericht" && PRAXISFORM.test(frage) && !/\b(?:schreib|erstell|mach|fass)\w*/i.test(frage)));
      if (praxis) {
        // Kernregel vor Brain: Einträge, die selbst einen medizinischen Rat enthalten (Medikament, Dosis, Diagnose, Empfehlung
        // zu einer Beschwerde), gibt Puls nicht weiter. Der Rest des Brains antwortet wie sonst.
        const istRat = (k) => RAT_IN_ANTWORT.test(`${(k && k.titel) || ""}\n${(k && k.inhalt) || ""}`);
        const erlaubt = knoten.filter((k) => !istRat(k));
        const r = antworten(frage, erlaubt, { nebensache: BRAIN_NEBENSACHE });
        // Träfe die Frage genau so einen Eintrag (oder stünde doch ein Rat in der Antwort): die Absage – keine Lücke
        const zurueckgehalten = !r.quellen.length && erlaubt.length < knoten.length
          && antworten(frage, knoten, { nebensache: BRAIN_NEBENSACHE }).quellen.some((id) => knoten.some((k) => k && k.id === id && istRat(k)));
        if (zurueckgehalten || (r.quellen.length && RAT_IN_ANTWORT.test(r.text))) { await warte(450); return sag(ANTWORT.rat); }
        // ohne Treffer: Stichwörter suchen erst in den Notizen; „heute“ und „Bericht“ fallen auf ihren alten Weg zurück
        const lueckeGleich = (a.art !== "suche" || PRAXISFORM.test(frage)) && a.art !== "bericht" && !(a.art === "heute" && /\bheute\b|überblick/i.test(frage));
        if (r.quellen.length || lueckeGleich) {
          await warte(450);
          if (r.quellen.length) senden({ t: "quellen", knoten: r.quellen });
          await sag(r.text);
          if (r.luecke) senden({ t: "luecke", frage: r.luecke });
          return undefined;
        }
        if (a.art === "suche" && ENDET_ALS_FRAGE.test(frage) && r.luecke) brainLuecke = r;
      }
    }

    if (["rat", "hallo", "hilfe", "danke", "tschuess", "befinden", "unbekannt"].includes(a.art)) { await warte(450); return sag(ANTWORT[a.art]); }
    if (a.art === "praxis") { await warte(450); return sag(a.text); }

    if (a.art === "heute") {
      const r = await nutze("heute_ueberblick", {});
      const e = r.ergebnis;
      const teile = [`Heute ist ${e.heute.split(" um ")[0]}. Termine und Kalender sind in der Testversion noch nicht angebunden.`];
      teile.push(e.notizen_heute.length
        ? `Heute gespeichert:\n${liste(e.notizen_heute.map((n) => `**${n.kuerzel}**, ${n.datum.split(", ").pop()} Uhr`))}`
        : "Heute ist noch keine Notiz gespeichert.");
      if (e.offene_unklare_stellen_letzte_7_tage.length) {
        teile.push(`Zum Prüfen (letzte 7 Tage):\n${liste(e.offene_unklare_stellen_letzte_7_tage.slice(0, 4).map((o) => `**${o.kuerzel}**, ${datumAus(o)}: ${o.punkt}`))}`);
      }
      return sag(teile.join("\n\n"));
    }

    if (a.art === "bericht") {
      if (!a.kuerzel) return sag(`Für welchen Test-Patienten soll ich den Bericht schreiben? Vorhanden: ${kuerzelListe.map((x) => `**${x}**`).join(", ")}.`);
      const r = await nutze("bericht_erstellen", { kuerzel: a.kuerzel });
      return sag(r.fehler ? r.meldung : berichtText(a.kuerzel, r.ergebnis.sitzungen, r.ergebnis.fehlt || []));
    }

    if (a.art === "verlauf") {
      // v2.6: Historie aus allen Sitzungen – mit Sitzung und Datum als Quelle (ohne KI nur Erstbefund, Messwerte, zuletzt)
      const r = await nutze("patient_verlauf", { kuerzel: a.kuerzel });
      if (r.fehler) return sag(r.meldung);
      const e = r.ergebnis;
      const bloecke = [...e.verlauf.matchAll(/<sitzung nr="(\d+)" datum="([^"]+)"(?: nur-datum="ja"\/>|>([\s\S]*?)<\/sitzung>)/g)].map((m) => ({ nr: Number(m[1]), datum: m[2].slice(0, 6), text: (m[3] || "").trim() }));
      const zeile = (b) => (b.text.match(/Befund: ([^\n]+)/) || [, b.text.split("\n")[0]])[1].split("; ").filter((x) => /\d/.test(x)).slice(0, 2).join("; ");
      const erste = bloecke[0];
      const letzte = bloecke[bloecke.length - 1];
      const mitte = bloecke.slice(1, -1).filter((b) => /\d/.test(b.text)).filter((_, i, l) => i % Math.max(1, Math.ceil(l.length / 3)) === 0).slice(0, 3);
      const punkte = [`Erstbefund (Sitzung ${erste.nr} am ${erste.datum}): ${zeile(erste) || "siehe Notiz"}`, ...mitte.map((b) => `Sitzung ${b.nr} am ${b.datum}: ${b.text.replace(/<[^>]*>/g, "").split("; ").filter((x) => /\d/.test(x)).slice(0, 2).join("; ")}`), ...(letzte !== erste ? [`Zuletzt (Sitzung ${letzte.nr} am ${letzte.datum}): ${zeile(letzte) || "siehe Notiz"}`] : [])];
      const rezept = typeof e.rezept === "object" ? ` Aktuelles Rezept: ${e.rezept.diagnose}${e.rezept.rezeptdatum ? ` vom ${PL.datumDeutsch(e.rezept.rezeptdatum)}` : ""}.` : "";
      return sag(`Ich habe alle **${e.sitzungen} Sitzungen** von **${a.kuerzel}** gelesen.${rezept}\n${liste(punkte)}\n\n${VORBEREITET}`);
    }

    if (a.art === "entwurf") {
      const r = await nutze("notiz_entwurf_erstellen", { kuerzel: a.kuerzel });
      return sag(r.fehler ? r.meldung : entwurfText(a.kuerzel, r.ergebnis.unklar.length));
    }

    if (a.art === "suche") {
      const r = await nutze("notizen_suchen", { suchbegriff: a.suchbegriff, anzahl: 5 });
      const e = r.ergebnis;
      if (r.fehler || !e.notizen.length) {
        // mit Brain: eine Frage, zu der weder im Brain noch in den Notizen etwas steht, ist eine Wissenslücke
        if (brainLuecke) { await sag(brainLuecke.text); senden({ t: "luecke", frage: brainLuecke.luecke }); return undefined; }
        return sag("Dazu habe ich nichts gespeichert.");
      }
      const wort = a.suchbegriff.split(" ")[0];
      const zeilen = e.notizen.map((n) => {
        const passend = ALLE.flatMap((x) => n[x] || []).find((p) => p.toLowerCase().includes(wort)) || ALLE.flatMap((x) => n[x] || [])[0] || "";
        return `**${n.kuerzel}**, ${datumAus(n)}: ${passend}`;
      });
      return sag(`Ich habe ${e.gefunden === 1 ? "eine Notiz" : `${e.gefunden} Notizen`} zu „${a.anzeige || a.suchbegriff}“ gefunden:\n${liste(zeilen)}`);
    }

    // anliegen, hausaufgaben, letzte: die neuesten Notizen des Patienten
    if (!a.kuerzel) { await warte(450); return sag(ANTWORT.unbekannt); }
    const r = await nutze("notizen_suchen", { kuerzel: a.kuerzel, anzahl: 5 });
    const notizen = (r.ergebnis && r.ergebnis.notizen) || [];
    if (r.fehler || !notizen.length) return sag(`Dazu habe ich nichts gespeichert. Für **${a.kuerzel}** gibt es noch keine Notiz.`);
    if (a.art === "anliegen") {
      for (const n of notizen) {
        const pat = [...(n.befund || []), ...(n.verlauf || [])].filter((p) => /^Pat\.:/.test(p)).map((p) => p.replace(/^Pat\.:\s*/, ""));
        if (pat.length) return sag(`Am ${datumAus(n)} hat **${a.kuerzel}** gesagt:\n${liste(pat)}`);
      }
      return sag(`Dazu habe ich nichts gespeichert. In den Notizen von **${a.kuerzel}** steht kein eigenes Anliegen.`);
    }
    if (a.art === "hausaufgaben") {
      const n = notizen.find((x) => (x.hausaufgaben || []).length);
      if (!n) return sag(`Dazu habe ich nichts gespeichert. In den Notizen von **${a.kuerzel}** stehen keine Hausaufgaben.`);
      return sag(`Zuletzt (am ${datumAus(n)}) hat **${a.kuerzel}** diese Hausaufgaben bekommen:\n${liste(n.hausaufgaben)}`);
    }
    const n = notizen[0];
    const zeilen = ABSCHNITTE.filter((x) => (n[x] || []).length).map((x) => `${TITEL[x]}: ${n[x].join("; ")}`);
    return sag(`Die letzte Notiz von **${a.kuerzel}** ist vom ${datumAus(n)}:\n${liste(zeilen)}`);
  }

  // ------------------------------------------------------------------
  // Ablage (Browser: localStorage, Tests: Arbeitsspeicher)
  // ------------------------------------------------------------------
  const STAMM_LEER = { vorname: "", nachname: "", geburtsdatum: null, strasse: "", plz: "", ort: "", telefon: "" };
  function startDaten(jetzt = Date.now()) {
    const d = { version: 2, diktat: 0, frage: 0, patienten: [], notizen: [], verordnungen: [], dokumente: [] };
    v26Ergaenzen(d, jetzt, { mitAlten: true });
    return d;
  }
  /** v2.6: Daten der Demo von Version 1 auf 2 heben – alles Bisherige bleibt, dazu Stammdaten, Rezepte und TP-04 … TP-06. */
  function v26Ergaenzen(d, jetzt = Date.now(), { mitAlten = false } = {}) {
    const alle = [...(mitAlten ? PATIENTEN.map((p) => ({ ...p, ...STAMM_LEER })) : []), ...PATIENTEN_V26];
    for (const p of alle) if (!d.patienten.some((x) => x.id === p.id || x.kuerzel === p.kuerzel)) d.patienten.push({ ...STAMM_LEER, ...p, erstellt_am: datumVor(mitAlten && PATIENTEN.includes(p) ? 30 : 64, "08:00", jetzt) });
    for (const p of d.patienten) for (const [k, v] of Object.entries(STAMM_LEER)) if (!(k in p)) p[k] = v;
    const nachKuerzel = Object.fromEntries(d.patienten.map((p) => [p.kuerzel, p]));
    for (const n of [...(mitAlten ? NOTIZEN : []), ...NOTIZEN_V26]) {
      const p = nachKuerzel[n.kuerzel];
      if (!p || d.notizen.some((x) => x.id === n.id)) continue;
      const strukturiert = normalisieren(n.strukturiert);
      d.notizen.push({ id: n.id, patient_id: p.id, rohtext: n.rohtext, strukturiert, suchtext: suchtext(p, n.rohtext, strukturiert), erstellt_am: datumVor(n.tageZurueck, n.uhrzeit, jetzt), geaendert_am: null });
    }
    d.verordnungen = d.verordnungen || [];
    for (const v of VERORDNUNGEN_V26) {
      const p = nachKuerzel[v.kuerzel];
      if (!p || d.verordnungen.some((x) => x.id === v.id)) continue;
      const { kuerzel, tageZurueck, ...rest } = v;
      d.verordnungen.push({ ...rest, patient_id: p.id, rezeptdatum: PL.heuteIso(jetzt - tageZurueck * TAG_MS), quelle: "hand", erstellt_am: datumVor(tageZurueck, "08:00", jetzt) });
    }
    d.dokumente = d.dokumente || [];
    d.version = 2;
    return d;
  }

  function browserAblage(schluessel = "puls.demo.v1") {
    let fluechtig = null; // falls localStorage gesperrt ist (privates Fenster)
    return {
      lesen() {
        try { const d = JSON.parse(localStorage.getItem(schluessel) || "null"); if (d && (d.version === 1 || d.version === 2)) return d; } catch { /* gesperrt */ }
        return fluechtig;
      },
      schreiben(d) { fluechtig = d; try { localStorage.setItem(schluessel, JSON.stringify(d)); } catch { /* gesperrt */ } },
      loeschen() { fluechtig = null; try { localStorage.removeItem(schluessel); } catch { /* gesperrt */ } },
    };
  }

  /** Neuestes Rezeptdatum zuerst, ohne Datum zuletzt; bei Gleichstand das zuletzt erfasste (wie im Worker). */
  function rezeptReihenfolge(a, b) {
    const x = a.rezeptdatum || "";
    const y = b.rezeptdatum || "";
    if (x !== y) return !x ? 1 : !y ? -1 : y.localeCompare(x);
    return String(b.erstellt_am || "").localeCompare(String(a.erstellt_am || ""));
  }

  function speicherAblage() {
    let d = null;
    return { lesen: () => d, schreiben: (x) => { d = x; }, loeschen: () => { d = null; } };
  }

  // ------------------------------------------------------------------
  // Fake-API: dieselben Pfade, Antworten und Fehlertexte wie der Worker
  // ------------------------------------------------------------------
  class DemoFehler extends Error {
    constructor(status, meldung) { super(meldung); this.status = status; }
  }

  function erstelleApi({ ablage = browserAblage(), verzoegerung = true, jetzt = () => Date.now() } = {}) {
    const warte = (ms) => (verzoegerung ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
    const daten = () => {
      let d = ablage.lesen();
      if (!d) { d = startDaten(jetzt()); ablage.schreiben(d); }
      else if (d.version !== 2) { d = v26Ergaenzen(d, jetzt()); ablage.schreiben(d); } // v2.6: alte Demo-Daten behalten, Neues ergänzen
      return d;
    };
    const dateien = new Map(); // v2.6 Befunde der Demo: nur bis zum Neuladen (Dokument-ID → Blob)
    const aktuellesRezept = (d, pid) => {
      const v = (d.verordnungen || []).filter((x) => x.patient_id === pid).sort(rezeptReihenfolge)[0];
      return v ? { id: v.id, rezeptdatum: v.rezeptdatum, diagnose: v.diagnose, icd10: v.icd10 } : null;
    };
    const patientAus = (d, x) => ({ ...x, anzahl: d.notizen.filter((n) => n.patient_id === x.id).length, verordnung: aktuellesRezept(d, x.id) });
    const merken = (d) => ablage.schreiben(d);
    const mitPatient = (d, n) => {
      const p = d.patienten.find((x) => x.id === n.patient_id) || {};
      const { suchtext: _s, ...rest } = n;
      return kopie({ ...rest, kuerzel: p.kuerzel || "", pseudonym: p.pseudonym || "" });
    };
    const ohneRohtext = (n) => { const { rohtext: _r, ...rest } = n; return rest; };
    const neuesteZuerst = (a, b) => (a.erstellt_am < b.erstellt_am ? 1 : a.erstellt_am > b.erstellt_am ? -1 : 0);

    async function anfrage(pfad, { methode = "GET", body, text, datei, dateiName = "" } = {}) {
      const url = new URL(pfad, "https://demo.invalid");
      const p = url.pathname.replace(/\/+$/, "");
      const d = daten();

      if (p === "/api/pruefen" && methode === "GET") return { ok: true };

      if (p === "/api/transkribieren" && methode === "POST") {
        if (!text || String(text).length < 200) throw new DemoFehler(400, "Keine gültige Aufnahme.");
        await warte(700);
        const frisch = daten(); // nach dem Warten neu lesen – sonst überschreibt eine alte Kopie zwischenzeitliche Änderungen
        if (url.searchParams.get("zweck") === "antwort") return { text: BRAIN_BEISPIELANTWORT }; // Brain-Interview: nichts über die Praxis erfinden
        if (url.searchParams.get("zweck") === "frage") {
          const frage = FRAGEN[(frisch.frage || 0) % FRAGEN.length];
          frisch.frage = (frisch.frage || 0) + 1;
          merken(frisch);
          return { text: frage };
        }
        // passend zum Test-Patienten (Knie, Schulter, sonst HWS) – ohne Angabe der Reihe nach
        const fuer = frisch.patienten.find((x) => x.kuerzel === url.searchParams.get("patient"));
        const passend = fuer ? DIKTAT_MUSTER.findIndex((re) => re.test(fuer.pseudonym || "")) : -1;
        const diktat = DIKTATE[passend >= 0 ? passend : fuer ? DIKTATE.length - 1 : frisch.diktat % DIKTATE.length];
        frisch.diktat++;
        merken(frisch);
        return { text: diktat.rohtext };
      }

      if (p === "/api/strukturieren" && methode === "POST") {
        const t = glatt(body && body.rohtext) ? String(body.rohtext).replace(/\r\n?/g, "\n").trim() : "";
        if (!t) throw new DemoFehler(400, "Kein Text zum Strukturieren.");
        if (t.length > MAX_ROHTEXT) throw new DemoFehler(413, "Transkript zu lang.");
        await warte(900);
        return { strukturiert: demoStrukturieren(t) };
      }

      if (p === "/api/patienten" && methode === "GET") {
        const patienten = d.patienten.map((x) => patientAus(d, x));
        patienten.sort((a, b) => a.kuerzel.localeCompare(b.kuerzel));
        return { patienten: kopie(patienten) };
      }

      if (p === "/api/patienten" && methode === "POST") {
        // v2.6 wie im Worker: mit Stammdaten (Kürzel dann automatisch), pflicht = alle Pflichtfelder, verordnung gleich mit
        const b = body || {};
        const st = PL.stammdatenPruefen(b, { jetzt: jetzt() });
        if (st.fehler.length) throw new DemoFehler(400, st.fehler[0].text);
        const mitStamm = PL.hatStammdaten(st.werte);
        const pseudonym = glatt(b.pseudonym);
        if (pseudonym.length > 60) throw new DemoFehler(400, "Beschreibung höchstens 60 Zeichen.");
        const v = b.verordnung ? PL.verordnungPruefen(b.verordnung, { jetzt: jetzt() }) : null;
        if (v && v.fehler.length) throw new DemoFehler(400, v.fehler.map((f) => f.text).join(" "));
        if (b.pflicht === true) {
          const fehlt = PL.pflichtfelderFehlen({ patient: st.werte, verordnung: v ? v.verordnung : {} });
          if (fehlt.length) throw new DemoFehler(400, `Es fehlen noch Pflichtfelder: ${fehlt.join(", ")}.`);
        }
        let kuerzel;
        if (glatt(b.kuerzel) || !mitStamm) {
          const k = kuerzelPruefen(b.kuerzel);
          if (k.fehler) throw new DemoFehler(400, k.fehler);
          kuerzel = k.kuerzel;
        } else kuerzel = PL.kuerzelVorschlag(st.werte.vorname, st.werte.nachname, d.patienten.map((x) => x.kuerzel));
        if (d.patienten.some((x) => x.kuerzel === kuerzel)) throw new DemoFehler(409, `Kürzel ${kuerzel} gibt es schon.`);
        const neu = { id: uuid(), kuerzel, pseudonym, ...STAMM_LEER, ...(mitStamm ? { ...st.werte, geburtsdatum: st.werte.geburtsdatum || null } : {}), erstellt_am: new Date(jetzt()).toISOString() };
        d.patienten.push(neu);
        if (v) d.verordnungen.push({ id: uuid(), patient_id: neu.id, ...v.verordnung, rezeptdatum: v.verordnung.rezeptdatum || null, quelle: b.quelle === "foto" ? "foto" : "hand", erstellt_am: new Date(jetzt()).toISOString() });
        merken(d);
        return { patient: kopie(patientAus(d, neu)) };
      }

      if (p === "/api/rezept/lesen" && methode === "POST") {
        // v2.6: die Demo liest kein Foto – sie nimmt ein Beispiel-Rezept (wie die KI es ausliest) und wertet es aus wie der Worker
        if (!body || typeof body.bild !== "string" || !body.bild) throw new DemoFehler(400, "Kein gültiges Foto.");
        await warte(1100);
        const roh = rezeptBeispiel(body.beispiel || "eindeutig", jetzt());
        const frisch = daten();
        return { ...kopie(PL.rezeptAuswerten({ roh, patienten: frisch.patienten.map((x) => patientAus(frisch, x)), jetzt: jetzt() })), demo: true };
      }

      let akte = p.match(/^\/api\/patienten\/([^/]+)(\/verordnungen|\/dokumente)?$/);
      if (akte) {
        const pat = d.patienten.find((x) => x.id === akte[1]);
        if (!pat) throw new DemoFehler(404, "Patient nicht gefunden.");
        if (!akte[2] && methode === "GET") {
          const verordnungen = (d.verordnungen || []).filter((v) => v.patient_id === pat.id).sort(rezeptReihenfolge);
          const dokumente = (d.dokumente || []).filter((x) => x.patient_id === pat.id && dateien.has(x.id)).sort((a, b) => String(b.datum || "").localeCompare(String(a.datum || "")) || b.erstellt_am.localeCompare(a.erstellt_am));
          return kopie({ patient: patientAus(d, pat), verordnungen, dokumente, fehlt: PL.pflichtfelderFehlen({ patient: pat, verordnung: verordnungen[0] || null }) });
        }
        if (!akte[2] && methode === "PATCH") {
          const st = PL.stammdatenPruefen({ ...pat, ...(body || {}) }, { jetzt: jetzt() });
          if (st.fehler.length) throw new DemoFehler(400, st.fehler[0].text);
          Object.assign(pat, st.werte, { geburtsdatum: st.werte.geburtsdatum || null, geaendert_am: new Date(jetzt()).toISOString() });
          merken(d);
          return { patient: kopie(patientAus(d, pat)) };
        }
        if (akte[2] === "/verordnungen" && methode === "POST") {
          const v = PL.verordnungPruefen(body || {}, { jetzt: jetzt() });
          if (v.fehler.length) throw new DemoFehler(400, v.fehler.map((f) => f.text).join(" "));
          const neu = { id: uuid(), patient_id: pat.id, ...v.verordnung, rezeptdatum: v.verordnung.rezeptdatum || null, quelle: body && body.quelle === "foto" ? "foto" : "hand", erstellt_am: new Date(jetzt()).toISOString() };
          d.verordnungen.push(neu);
          merken(d);
          return { verordnung: kopie(neu), patient: kopie(patientAus(d, pat)) };
        }
        if (akte[2] === "/dokumente" && methode === "POST") {
          if (!datei || !["application/pdf", "image/jpeg", "image/png"].includes(datei.type)) throw new DemoFehler(415, "Bitte eine PDF-Datei oder ein Foto (JPEG, PNG) hochladen.");
          if (datei.size > 10_000_000) throw new DemoFehler(413, "Die Datei ist zu groß (höchstens 10 MB).");
          const datum = PL.datumLesen(url.searchParams.get("datum") || "");
          if (datum === null) throw new DemoFehler(400, "Datum bitte als TT.MM.JJJJ.");
          const art = ["befund", "mrt", "arztbrief", "rezept", "sonstiges"].includes(url.searchParams.get("art")) ? url.searchParams.get("art") : "befund";
          const neu = { id: uuid(), patient_id: pat.id, titel: glatt(url.searchParams.get("titel")).slice(0, 120) || "Befund", art, datum: datum || null, dateiname: String(dateiName || "").slice(0, 120), typ: datei.type, groesse: datei.size, erstellt_am: new Date(jetzt()).toISOString() };
          dateien.set(neu.id, datei);
          d.dokumente.push(neu);
          merken(d);
          await warte(300);
          return { dokument: kopie(neu) };
        }
        throw new DemoFehler(405, "Methode nicht erlaubt.");
      }

      akte = p.match(/^\/api\/verordnungen\/([^/]+)$/);
      if (akte && methode === "DELETE") {
        const vorher = d.verordnungen.length;
        d.verordnungen = d.verordnungen.filter((v) => v.id !== akte[1]);
        if (d.verordnungen.length === vorher) throw new DemoFehler(404, "Rezept nicht gefunden.");
        merken(d);
        return null;
      }

      akte = p.match(/^\/api\/dokumente\/([^/]+)$/);
      if (akte) {
        const dok = (d.dokumente || []).find((x) => x.id === akte[1]);
        if (!dok || !dateien.has(dok.id)) throw new DemoFehler(404, "Dokument nicht gefunden.");
        if (methode === "DELETE") { d.dokumente = d.dokumente.filter((x) => x.id !== dok.id); dateien.delete(dok.id); merken(d); return null; }
        return { blob: dateien.get(dok.id) };
      }

      if (p === "/api/notizen" && methode === "GET") {
        const patientId = url.searchParams.get("patient_id") || "";
        const woerter = suchwoerter(url.searchParams.get("q"));
        const liste = d.notizen
          .filter((n) => !patientId || n.patient_id === patientId)
          .filter((n) => woerter.every((w) => n.suchtext.includes(w)))
          .sort(neuesteZuerst)
          .map((n) => ohneRohtext(mitPatient(d, n)));
        return { notizen: liste };
      }

      if (p === "/api/notizen" && methode === "POST") {
        const patient = d.patienten.find((x) => x.id === (body && body.patient_id));
        if (!patient) throw new DemoFehler(400, "Bitte einen Test-Patienten wählen.");
        const rohtext = String((body && body.rohtext) || "").replace(/\r\n?/g, "\n").trim();
        if (rohtext.length > MAX_ROHTEXT) throw new DemoFehler(413, "Transkript zu lang.");
        const strukturiert = normalisieren(NL.mitStellen(normalisieren(body && body.strukturiert)));
        if (istLeer(strukturiert) && !rohtext) throw new DemoFehler(400, "Die Notiz ist leer.");
        // v2.12 wie im Worker: feste Notiz-ID vom Gerät – dieselbe ID legt nie eine zweite Notiz an
        const wunschId = body && body.id;
        if (wunschId !== undefined && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(wunschId))) throw new DemoFehler(400, "Ungültige Notiz.");
        const da = wunschId ? d.notizen.find((x) => x.id === wunschId) : null;
        if (da) {
          const gespeichert = normalisieren(da.strukturiert);
          const beides = NL.mitGespeichertenHaken(normalisieren, strukturiert, gespeichert); // inzwischen gesetzte Häkchen bleiben
          const gleich = da.patient_id === patient.id && da.rohtext === rohtext && JSON.stringify(gespeichert) === JSON.stringify(beides);
          if (!gleich && (da.patient_id !== patient.id || da.geaendert_am)) throw new DemoFehler(409, "Diese Notiz ist schon gespeichert und wurde inzwischen geändert. Bitte im Notizordner nachsehen.");
          if (!gleich) { Object.assign(da, { rohtext, strukturiert: beides, suchtext: suchtext(patient, rohtext, strukturiert) }); merken(d); }
          return { notiz: mitPatient(d, da), schonDa: true };
        }
        const n = { id: wunschId || uuid(), patient_id: patient.id, rohtext, strukturiert, suchtext: suchtext(patient, rohtext, strukturiert), erstellt_am: new Date(jetzt()).toISOString(), geaendert_am: null };
        d.notizen.push(n);
        merken(d);
        const antwort = mitPatient(d, n);
        await warte(250);
        return { notiz: antwort };
      }

      const treffer = p.match(/^\/api\/notizen\/([^/]+)$/);
      if (treffer) {
        const n = d.notizen.find((x) => x.id === treffer[1]);
        if (!n) throw new DemoFehler(404, "Notiz nicht gefunden.");
        if (methode === "GET") return { notiz: mitPatient(d, n) };
        if (methode === "PATCH") {
          // v2.5 wie im Worker: ein Häkchen auf dem gespeicherten Stand (Inhalt und „bearbeitet“ bleiben)
          if (body && "pruefpunkt" in body) {
            const pp = body.pruefpunkt || {};
            if (typeof pp.punkt !== "string" || !pp.punkt || typeof pp.erledigt !== "boolean") throw new DemoFehler(400, "Ungültige Angabe: pruefpunkt.");
            const jetzt2 = NL.mitStellen(normalisieren(n.strukturiert));
            if (!jetzt2.unklar.includes(pp.punkt)) throw new DemoFehler(409, "Diesen Prüfpunkt gibt es in der Notiz nicht mehr – bitte neu laden.");
            n.strukturiert = normalisieren(NL.setzen(jetzt2, pp.punkt, pp.erledigt));
            merken(d);
            return { notiz: mitPatient(d, n) };
          }
          const rohtext = body && "rohtext" in body ? String(body.rohtext || "").replace(/\r\n?/g, "\n").trim() : n.rohtext;
          let strukturiert = body && "strukturiert" in body ? normalisieren(body.strukturiert) : n.strukturiert;
          if (body && "strukturiert" in body) {
            const server = NL.mitStellen(normalisieren(n.strukturiert));
            const roh = body.strukturiert && typeof body.strukturiert === "object" ? body.strukturiert : {};
            const basis = Array.isArray(body.pruefung_basis) ? { pruefung: body.pruefung_basis } : "pruefung" in roh ? { pruefung: [] } : server;
            const lokal = "pruefung" in roh || Array.isArray(body.pruefung_basis) ? strukturiert : { ...strukturiert, pruefung: server.pruefung };
            strukturiert = normalisieren({ ...strukturiert, pruefung: NL.zusammenfuehren({ basis, lokal, server }) });
          }
          if (istLeer(strukturiert) && !rohtext) throw new DemoFehler(400, "Die Notiz ist leer.");
          const patient = d.patienten.find((x) => x.id === n.patient_id) || {};
          Object.assign(n, { rohtext, strukturiert, suchtext: suchtext(patient, rohtext, strukturiert), geaendert_am: new Date(jetzt()).toISOString() });
          merken(d);
          return { notiz: mitPatient(d, n) };
        }
        if (methode === "DELETE") {
          d.notizen = d.notizen.filter((x) => x.id !== n.id);
          merken(d);
          return null;
        }
      }
      throw new DemoFehler(404, "Nicht gefunden.");
    }

    /**
     * Gespräch wie POST /api/chat im Worker, nur im Browser: Ereignisse (status, quellen, text, entwurf, bericht,
     * fertig, fehler) kommen nacheinander über senden() – mit kleinen Pausen, damit es wie live wirkt.
     */
    async function chatten(body, senden, { signal } = {}) {
      const weg = () => Boolean(signal && signal.aborted);
      const sicher = (e) => { if (!weg()) senden(e); };
      const pause = (ms) => (weg() ? Promise.reject(new DemoFehler(0, "Abgebrochen.")) : warte(ms));
      const nachrichten = Array.isArray(body && body.nachrichten) ? body.nachrichten : [];
      const letzteNachricht = nachrichten[nachrichten.length - 1];
      const letzte = letzteNachricht && letzteNachricht.rolle === "nutzer" ? String(letzteNachricht.text || "").trim() : "";
      if (!letzte) throw new DemoFehler(400, "Die letzte Nachricht fehlt.");
      const aktion = body && body.aktion;
      let patient = null;
      if (aktion && aktion.typ !== "brain_antwort") {
        patient = daten().patienten.find((x) => x.id === aktion.patient_id);
        if (!patient) throw new DemoFehler(404, "Test-Patient nicht gefunden.");
      }
      const werkzeuge = demoWerkzeuge({ anfrage }, { jetzt });
      try {
        await pause(350);
        if (aktion && aktion.typ === "diktat") {
          const r = await werkzeuge.ausfuehren("notiz_entwurf_erstellen", { kuerzel: patient.kuerzel }, { letzte: String(aktion.text || "").trim() || letzte, senden: sicher });
          if (r.fehler) { await textStroemen(r.meldung, sicher, pause); sicher({ t: "fertig" }); return; }
          await textStroemen(entwurfText(patient.kuerzel, r.ergebnis.unklar.length), sicher, pause);
        } else if (aktion && aktion.typ === "bericht") {
          await pause(500);
          const r = await werkzeuge.ausfuehren("bericht_erstellen", { kuerzel: patient.kuerzel }, { letzte, senden: sicher });
          if (r.fehler) { await textStroemen(r.meldung, sicher, pause); sicher({ t: "fertig" }); return; }
          await textStroemen(berichtText(patient.kuerzel, r.ergebnis.sitzungen, r.ergebnis.fehlt || []), sicher, pause);
        } else if (aktion && aktion.typ === "brain_antwort") {
          // Brain-Interview: aus der Antwort wird ein Vorschlag (ohne KI nur geglättet) – gespeichert wird erst per Knopf
          const hilfen = brainModul("PulsBrainInterview", "./brain-interview.js");
          if (!hilfen) throw new DemoFehler(503, "Das Brain ist nicht geladen.");
          await pause(500);
          sicher({ t: "brain_vorschlag", vorschlag: { ...hilfen.vorschlagOhneKi({ knoten: aktion.knoten, antwort: String(aktion.antwort || "").trim() || letzte }), ohneKi: true } });
          await textStroemen(BRAIN_VORSCHLAG_TEXT, sicher, pause);
        } else {
          await demoGespraech({ letzte, werkzeuge, senden: sicher, warte: pause, brain: body && body.brainKontext && typeof body.brainKontext === "object" ? body.brainKontext : null });
        }
        sicher({ t: "fertig" });
      } catch (e) {
        if (weg()) return;
        sicher({ t: "fehler", text: (e && e.message) || "Fehler im Demo-Modus." });
      }
    }

    return {
      anfrage,
      chatten,
      zuruecksetzen() { ablage.loeschen(); },
      /** Beispieldiktat ohne Aufnahme (für Tests ohne Mikrofon) – mit Kürzel passend zum Patienten. */
      async beispielDiktat(kuerzel) { return anfrage(`/api/transkribieren${kuerzel ? `?patient=${encodeURIComponent(kuerzel)}` : ""}`, { methode: "POST", text: "A".repeat(256) }); },
    };
  }

  return {
    PATIENTEN, NOTIZEN, DIKTATE, FRAGEN, PRAXIS, DEMO_HINWEIS, WERKZEUG_NAMEN, ANTWORT, DemoFehler,
    erstelleApi, browserAblage, speicherAblage, startDaten, demoStrukturieren, normalisieren, suchtext, kuerzelPruefen,
    absichtErkennen, aenderungErkennen, wertErsetzen, VORBEREITET, kuerzelFinden, demoWerkzeuge, demoGespraech, demoBerichtInhalt, berichtBauen, entwurfText, berichtText,
    PATIENTEN_V26, VERORDNUNGEN_V26, NOTIZEN_V26, REZEPT_BEISPIELE, rezeptBeispiel, // v2.6
    istRatFrage, RAT_IN_ANTWORT,
  };
});
