/* Puls – Praxis-Logik (v2.6): reine Funktionen ohne Browser-Abhängigkeit, dieselbe Datei für Oberfläche, Demo und Worker
   (wie notizlogik.js). Aus dem Feedback-Call mit Philipp (PhysioWorks, 09.12.2026):
   (1) Stammdaten und Pflichtfelder der Patientenanlage: Vorname, Nachname, Adresse, Geburtsdatum, Diagnose,
       Rezeptdatum, Telefonnummer. Das Rezeptdatum entscheidet über die Abrechnung (sonst zahlt die Kasse nicht).
   (2) Rezept (Heilmittelverordnung): gelesene Felder säubern und prüfen – Rezeptdatum nicht in der Zukunft, Hinweis bei
       mehr als 28 Tagen (dringlich: 14 Tagen) bis zum ersten Termin.
   (3) Sichere Zuordnung Rezept → Patient: 17 Patienten heißen „Michael Mustermann“. Zugeordnet wird NUR über Name +
       Geburtsdatum (+ Adresse); nie still. Das Ergebnis ist immer ein Vorschlag, den ein Mensch bestätigt.
   (4) Patientenhistorie für Berichte und Fragen: 20 bis 100 Sitzungen pro Patient, ohne Token-Explosion. Die ersten und
       die letzten Sitzungen gehen vollständig mit, die mittleren als Kernzeile (Messwerte, erste Maßnahme) – jede mit
       Sitzungsnummer und Datum, damit der Bericht seine Quellen nennen kann.
   (5) Ein einheitlicher Bericht für alle Krankheitsbilder: feste Abschnitte, jeder Punkt mit Quellen (Sitzungen). */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === "object" && module.exports) module.exports = modul;
  else wurzel.PulsPraxisLogik = modul;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ZONE = "Europe/Berlin";
  const TAG_MS = 86400000;
  const glatt = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : typeof v === "number" ? String(v) : "");

  // ------------------------------------------------------------------
  // (1) Stammdaten
  // ------------------------------------------------------------------
  const STAMMFELDER = ["vorname", "nachname", "geburtsdatum", "strasse", "plz", "ort", "telefon"];
  const MAX = { vorname: 60, nachname: 60, strasse: 80, plz: 10, ort: 60, telefon: 30, diagnose: 300, arzt: 120, heilmittel: 120, frequenz: 60, leitsymptomatik: 200, diagnosegruppe: 12 };
  /** Pflichtfelder in Anzeige-Reihenfolge (Philipp, 09.12.2026). „adresse“ = Straße, PLZ und Ort. */
  const PFLICHT = [
    ["vorname", "Vorname"], ["nachname", "Nachname"], ["adresse", "Adresse"], ["geburtsdatum", "Geburtsdatum"],
    ["diagnose", "Diagnose"], ["rezeptdatum", "Rezeptdatum"], ["telefon", "Telefonnummer"],
  ];

  /** Heute als JJJJ-MM-TT in Berlin. */
  function heuteIso(jetzt = Date.now()) {
    const t = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(jetzt));
    const w = Object.fromEntries(t.map((x) => [x.type, x.value]));
    return `${w.year}-${w.month}-${w.day}`;
  }
  const istoTag = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / TAG_MS;

  /**
   * Datum lesen: „03.04.1961“, „3.4.61“, „1961-04-03“ → „1961-04-03“. Ungültig → null, leer → "".
   * Zweistellige Jahre: art „geburt“ → 19xx, wenn sonst in der Zukunft; sonst 20xx.
   */
  function datumLesen(roh, { art = "", jetzt = Date.now() } = {}) {
    const s = glatt(roh);
    if (!s) return "";
    let j; let m; let t;
    let x = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (x) [, j, m, t] = x;
    else if ((x = s.match(/^(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{2}|\d{4})$/))) [, t, m, j] = x;
    else return null;
    let jahr = Number(j);
    if (String(j).length === 2) {
      const heute = Number(heuteIso(jetzt).slice(0, 4));
      jahr = 2000 + jahr;
      if (art === "geburt" && jahr > heute) jahr -= 100;
    }
    const monat = Number(m);
    const tag = Number(t);
    if (monat < 1 || monat > 12 || tag < 1 || tag > 31) return null;
    const d = new Date(Date.UTC(jahr, monat - 1, tag));
    if (d.getUTCMonth() !== monat - 1 || d.getUTCDate() !== tag) return null; // 31.02. o. Ä.
    return `${String(jahr).padStart(4, "0")}-${String(monat).padStart(2, "0")}-${String(tag).padStart(2, "0")}`;
  }
  /** „1961-04-03“ → „03.04.1961“ */
  const datumDeutsch = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "");

  /** Telefon: Ziffern, Leerzeichen, + / - ( ) – mindestens 6 Ziffern. */
  function telefonPruefen(s) {
    const t = glatt(s);
    if (!t) return { wert: "", fehler: "" };
    if (!/^[+\d][\d\s/()-]*$/.test(t) || t.replace(/\D/g, "").length < 6) return { wert: t, fehler: "Telefonnummer bitte nur mit Ziffern (mindestens 6)." };
    return { wert: t, fehler: "" };
  }

  /**
   * Stammdaten säubern und prüfen. Ergebnis: { werte, fehler: [{ feld, text }] } – fehlende Felder sind KEIN Fehler
   * (das sagt pflichtfelderFehlen), nur ungültige.
   */
  function stammdatenPruefen(roh, { jetzt = Date.now() } = {}) {
    const r = roh && typeof roh === "object" ? roh : {};
    const werte = {};
    const fehler = [];
    for (const f of ["vorname", "nachname", "strasse", "ort"]) {
      const v = glatt(r[f]);
      if (v.length > MAX[f]) fehler.push({ feld: f, text: `${f === "strasse" ? "Straße" : f[0].toUpperCase() + f.slice(1)}: höchstens ${MAX[f]} Zeichen.` });
      if (/[<>{}\\]/.test(v)) fehler.push({ feld: f, text: "Bitte keine Sonderzeichen wie < > { }." });
      werte[f] = v.slice(0, MAX[f]);
    }
    const plz = glatt(r.plz).replace(/\s/g, "");
    if (plz && !/^\d{5}$/.test(plz)) fehler.push({ feld: "plz", text: "Postleitzahl: 5 Ziffern." });
    werte.plz = plz.slice(0, MAX.plz);
    const tel = telefonPruefen(r.telefon);
    if (tel.fehler) fehler.push({ feld: "telefon", text: tel.fehler });
    werte.telefon = tel.wert.slice(0, MAX.telefon);
    const geb = datumLesen(r.geburtsdatum, { art: "geburt", jetzt });
    if (geb === null) fehler.push({ feld: "geburtsdatum", text: "Geburtsdatum bitte als TT.MM.JJJJ." });
    else if (geb) {
      const heute = heuteIso(jetzt);
      if (geb > heute) fehler.push({ feld: "geburtsdatum", text: "Das Geburtsdatum liegt in der Zukunft." });
      else if (Number(heute.slice(0, 4)) - Number(geb.slice(0, 4)) > 120) fehler.push({ feld: "geburtsdatum", text: "Das Geburtsdatum ist unplausibel (über 120 Jahre)." });
    }
    werte.geburtsdatum = geb || "";
    return { werte, fehler };
  }

  const adresseVollstaendig = (p) => Boolean(glatt(p && p.strasse) && glatt(p && p.plz) && glatt(p && p.ort));
  const hatStammdaten = (p) => Boolean(p && (glatt(p.vorname) || glatt(p.nachname)));

  /**
   * Welche Pflichtfelder fehlen? patient = Stammdaten, verordnung = das (aktuelle) Rezept. Ergebnis: Liste der
   * Bezeichnungen in Anzeige-Reihenfolge, z. B. ["Telefonnummer", "Rezeptdatum"].
   */
  function pflichtfelderFehlen({ patient = {}, verordnung = null } = {}) {
    const p = patient || {};
    const v = verordnung || {};
    const da = {
      vorname: glatt(p.vorname), nachname: glatt(p.nachname), adresse: adresseVollstaendig(p), geburtsdatum: glatt(p.geburtsdatum),
      diagnose: glatt(v.diagnose), rezeptdatum: glatt(v.rezeptdatum), telefon: glatt(p.telefon),
    };
    return PFLICHT.filter(([k]) => !da[k]).map(([, titel]) => titel);
  }

  /** „Mustermann, Michael“ – ohne Stammdaten das Kürzel. */
  function anzeigeName(p) {
    if (!p) return "";
    const n = [glatt(p.nachname), glatt(p.vorname)].filter(Boolean).join(", ");
    return n || glatt(p.kuerzel);
  }
  /** „Michael Mustermann · geb. 03.04.1961“ – für Auswahlkarten (bei 17 gleichen Namen unverzichtbar). */
  function kennung(p) {
    if (!hatStammdaten(p)) return glatt(p && p.pseudonym) || glatt(p && p.kuerzel);
    const name = [glatt(p.vorname), glatt(p.nachname)].filter(Boolean).join(" ");
    return p.geburtsdatum ? `${name} · geb. ${datumDeutsch(p.geburtsdatum)}` : name;
  }
  const adresseText = (p) => (adresseVollstaendig(p) ? `${glatt(p.strasse)}, ${glatt(p.plz)} ${glatt(p.ort)}` : [glatt(p && p.strasse), [glatt(p && p.plz), glatt(p && p.ort)].filter(Boolean).join(" ")].filter(Boolean).join(", "));

  /** Kürzel aus den Initialen + laufender Nummer: „MM-01“, „MM-02“ … (Schreibweise wie kuerzelPruefen: A–Z, 0–9, -). */
  function kuerzelVorschlag(vorname, nachname, vorhandene = []) {
    const buchstabe = (s) => (schluessel(s).replace(/[^a-z]/g, "")[0] || "x").toUpperCase();
    const basis = `${buchstabe(vorname)}${buchstabe(nachname)}`;
    const belegt = new Set(vorhandene.map((k) => String(k).toUpperCase()));
    for (let i = 1; i < 10000; i++) {
      const k = `${basis}-${String(i).padStart(2, "0")}`;
      if (!belegt.has(k)) return k;
    }
    return `${basis}-${Date.now() % 100000}`;
  }

  // ------------------------------------------------------------------
  // (2) Rezept (Heilmittelverordnung)
  // ------------------------------------------------------------------
  const REZEPT_FELDER = ["vorname", "nachname", "geburtsdatum", "strasse", "plz", "ort", "rezeptdatum", "diagnose", "icd10", "diagnosegruppe", "leitsymptomatik", "heilmittel", "anzahl", "frequenz", "arzt", "dringlich", "hausbesuch", "therapiebericht"];
  const ICD = /^[A-TV-Z]\d{2}(?:\.\d{1,2})?[GVZA]?[RLB]?$/i;

  /** Frist laut Heilmittel-Richtlinie: erster Termin spätestens 28 Tage nach Ausstellung (dringlich: 14). */
  function rezeptdatumPruefen(iso, { dringlich = false, jetzt = Date.now() } = {}) {
    if (!iso) return { fehler: "", hinweis: "" };
    const heute = heuteIso(jetzt);
    if (iso > heute) return { fehler: "Das Rezeptdatum liegt in der Zukunft – bitte prüfen.", hinweis: "" };
    const tage = Math.round(istoTag(heute) - istoTag(iso));
    const frist = dringlich ? 14 : 28;
    if (tage > frist) return { fehler: "", hinweis: `Das Rezept ist ${tage} Tage alt. Die erste Behandlung muss innerhalb von ${frist} Tagen nach Ausstellung liegen – bitte prüfen, ob es noch gilt.` };
    return { fehler: "", hinweis: "" };
  }

  /**
   * Gelesenes Rezept (KI oder Hand) säubern: Texte kürzen, Datumsangaben in JJJJ-MM-TT, ICD-Codes prüfen, Zahlen und
   * Ja/Nein. Unbekannte Felder fallen weg. Ergebnis: { rezept, unsicher, fehler: [{feld,text}], hinweise: [] }.
   */
  function rezeptNormalisieren(roh, { jetzt = Date.now() } = {}) {
    const r = roh && typeof roh === "object" ? roh : {};
    const { werte, fehler } = stammdatenPruefen({ ...r, telefon: "" }, { jetzt });
    const rezept = { vorname: werte.vorname, nachname: werte.nachname, geburtsdatum: werte.geburtsdatum, strasse: werte.strasse, plz: werte.plz, ort: werte.ort };
    const rd = datumLesen(r.rezeptdatum, { jetzt });
    if (rd === null) fehler.push({ feld: "rezeptdatum", text: "Rezeptdatum bitte als TT.MM.JJJJ." });
    rezept.rezeptdatum = rd || "";
    for (const f of ["diagnose", "diagnosegruppe", "leitsymptomatik", "heilmittel", "frequenz", "arzt"]) rezept[f] = glatt(r[f]).slice(0, MAX[f]);
    const codes = (Array.isArray(r.icd10) ? r.icd10 : glatt(r.icd10).split(/[\s,;]+/)).map((c) => glatt(c).toUpperCase().replace(/\s/g, "")).filter(Boolean);
    rezept.icd10 = [...new Set(codes.filter((c) => ICD.test(c)))].slice(0, 4);
    const anzahl = Number.parseInt(glatt(r.anzahl), 10);
    rezept.anzahl = Number.isInteger(anzahl) && anzahl > 0 && anzahl < 100 ? anzahl : null;
    for (const f of ["dringlich", "hausbesuch", "therapiebericht"]) rezept[f] = r[f] === true ? true : r[f] === false ? false : null;
    const unsicher = (Array.isArray(r.unsicher) ? r.unsicher : []).map(glatt).filter((f) => REZEPT_FELDER.includes(f));
    const hinweise = [];
    const pr = rezeptdatumPruefen(rezept.rezeptdatum, { dringlich: rezept.dringlich === true, jetzt });
    if (pr.fehler) fehler.push({ feld: "rezeptdatum", text: pr.fehler });
    if (pr.hinweis) hinweise.push(pr.hinweis);
    return { rezept, unsicher: [...new Set(unsicher)], fehler, hinweise };
  }

  /** Verordnung zum Speichern prüfen: Diagnose und Rezeptdatum sind Pflicht. */
  function verordnungPruefen(roh, { jetzt = Date.now() } = {}) {
    const { rezept, fehler } = rezeptNormalisieren(roh, { jetzt });
    const v = { rezeptdatum: rezept.rezeptdatum, diagnose: rezept.diagnose, icd10: rezept.icd10, diagnosegruppe: rezept.diagnosegruppe, leitsymptomatik: rezept.leitsymptomatik, heilmittel: rezept.heilmittel, anzahl: rezept.anzahl, frequenz: rezept.frequenz, arzt: rezept.arzt, dringlich: rezept.dringlich, hausbesuch: rezept.hausbesuch, therapiebericht: rezept.therapiebericht };
    const eigene = fehler.filter((f) => ["rezeptdatum"].includes(f.feld));
    if (!v.diagnose) eigene.push({ feld: "diagnose", text: "Diagnose fehlt." });
    if (!v.rezeptdatum && !eigene.some((f) => f.feld === "rezeptdatum")) eigene.push({ feld: "rezeptdatum", text: "Rezeptdatum fehlt – ohne Rezeptdatum zahlt die Krankenkasse nicht." });
    return { verordnung: v, fehler: eigene };
  }

  // ------------------------------------------------------------------
  // (3) Sichere Zuordnung Rezept → Patient
  // ------------------------------------------------------------------
  /** Vergleichsschlüssel: klein, Umlaute ausgeschrieben, ohne Akzente, Titel und Satzzeichen. */
  function schluessel(s) {
    return glatt(s).toLowerCase()
      .replace(/\b(?:dr|prof|med|dipl|ing)\.?\s*/g, "")
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  }
  const strasseSchluessel = (s) => schluessel(s).replace(/\bstr(?:asse|\.)?\b/g, "str").replace(/strasse\b/g, "str").replace(/\s+/g, "");
  function abstand(a, b) {
    if (a === b) return 0;
    const z = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let vor = z[0];
      z[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const t = z[j];
        z[j] = Math.min(z[j] + 1, z[j - 1] + 1, vor + (a[i - 1] === b[j - 1] ? 0 : 1));
        vor = t;
      }
    }
    return z[b.length];
  }
  const nameGleich = (a, b) => schluessel(a.vorname) === schluessel(b.vorname) && schluessel(a.nachname) === schluessel(b.nachname) && Boolean(schluessel(a.nachname));
  // Straße + PLZ reichen zum Vergleich (der Ort folgt aus der PLZ); fehlt eins davon auf einer Seite: unbekannt (null)
  const strasseUndPlz = (x) => Boolean(glatt(x && x.strasse) && glatt(x && x.plz));
  const adresseGleich = (a, b) => (strasseUndPlz(a) && strasseUndPlz(b) ? strasseSchluessel(a.strasse) === strasseSchluessel(b.strasse) && glatt(a.plz) === glatt(b.plz) : null);
  /** Tag und Monat vertauscht oder eine Ziffer anders (Lesefehler 03.04. ↔ 30.04. ↔ 04.03.). */
  function datumAehnlich(a, b) {
    if (!a || !b || a === b) return false;
    if (a.slice(0, 4) === b.slice(0, 4) && a.slice(5, 7) === b.slice(8, 10) && a.slice(8, 10) === b.slice(5, 7)) return true;
    let anders = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) anders++;
    return anders === 1 || (a.slice(0, 7) === b.slice(0, 7) && [...a.slice(8)].reverse().join("") === b.slice(8));
  }

  /**
   * Rezept einem Patienten zuordnen – NUR als Vorschlag. art:
   *  "eindeutig"          – genau ein Patient mit gleichem Namen UND Geburtsdatum (und keine abweichende Adresse);
   *                         bei mehreren dieser Art entscheidet die Adresse, wenn sie genau einen trifft
   *  "pruefen"            – genau einer mit Name + Geburtsdatum, aber die Adresse weicht ab (umgezogen? andere Person?)
   *  "mehrdeutig"         – mehrere mit Name + Geburtsdatum, die Adresse hilft nicht
   *  "neu"                – niemand mit Name + Geburtsdatum (namensgleiche/ähnliche werden trotzdem gezeigt)
   *  "geburtsdatum_fehlt" – ohne Geburtsdatum keine Zuordnung (alle Namensgleichen zur Auswahl)
   *  "name_fehlt"         – ohne Vor- und Nachnamen keine Zuordnung
   * kandidaten: [{ id, grund, adresse: true|false|null }] – grund: "name_geburtsdatum" | "name" | "aehnlich".
   */
  function zuordnen(rezept, patienten = []) {
    const r = rezept || {};
    const mitDaten = patienten.filter(hatStammdaten);
    const namensgleiche = mitDaten.filter((p) => nameGleich(p, r));
    const kandidat = (p, grund) => ({ id: p.id, grund, adresse: adresseGleich(p, r) });
    if (!schluessel(r.vorname) || !schluessel(r.nachname)) {
      return { art: "name_fehlt", kandidaten: [], namensgleiche: 0, hinweis: "Vor- und Nachname fehlen oder sind unleserlich – bitte eintragen. Ohne Namen ordne ich nichts zu." };
    }
    if (!r.geburtsdatum) {
      return {
        art: "geburtsdatum_fehlt", kandidaten: namensgleiche.map((p) => kandidat(p, "name")), namensgleiche: namensgleiche.length,
        hinweis: namensgleiche.length
          ? `Das Geburtsdatum fehlt. ${namensgleiche.length === 1 ? "Ein Patient heißt" : `${namensgleiche.length} Patienten heißen`} so – ohne Geburtsdatum ordne ich nicht zu. Bitte Geburtsdatum eintragen oder selbst auswählen.`
          : "Das Geburtsdatum fehlt – bitte eintragen. Ohne Geburtsdatum ordne ich nicht zu.",
      };
    }
    const genau = namensgleiche.filter((p) => p.geburtsdatum === r.geburtsdatum);
    if (genau.length === 1) {
      const a = adresseGleich(genau[0], r);
      if (a === false) return { art: "pruefen", kandidaten: [kandidat(genau[0], "name_geburtsdatum")], namensgleiche: namensgleiche.length, hinweis: "Name und Geburtsdatum passen, aber die Adresse auf dem Rezept ist eine andere. Umgezogen – oder eine andere Person? Bitte prüfen." };
      return { art: "eindeutig", kandidaten: [kandidat(genau[0], "name_geburtsdatum")], namensgleiche: namensgleiche.length, hinweis: namensgleiche.length > 1 ? `${namensgleiche.length} Patienten heißen so – nur einer hat dieses Geburtsdatum.` : "Name und Geburtsdatum passen." };
    }
    if (genau.length > 1) {
      const perAdresse = genau.filter((p) => adresseGleich(p, r) === true);
      if (perAdresse.length === 1) {
        return { art: "eindeutig", kandidaten: [kandidat(perAdresse[0], "name_geburtsdatum")], namensgleiche: namensgleiche.length, hinweis: `${genau.length} Patienten haben denselben Namen und dasselbe Geburtsdatum – die Adresse passt nur bei einem.` };
      }
      return { art: "mehrdeutig", kandidaten: genau.map((p) => kandidat(p, "name_geburtsdatum")), namensgleiche: namensgleiche.length, hinweis: `${genau.length} Patienten haben denselben Namen und dasselbe Geburtsdatum. Bitte selbst auswählen – ich ordne das nicht allein zu.` };
    }
    // niemand mit Name + Geburtsdatum: Ähnliche zeigen (Lesefehler im Namen oder Datum), Namensgleiche zählen
    const nn = schluessel(r.nachname);
    const vn = schluessel(r.vorname);
    const aehnlich = mitDaten.filter((p) => {
      if (nameGleich(p, r)) return datumAehnlich(p.geburtsdatum, r.geburtsdatum);
      if (p.geburtsdatum !== r.geburtsdatum) return false;
      return abstand(schluessel(p.nachname), nn) <= 2 && abstand(schluessel(p.vorname), vn) <= 2;
    });
    return {
      art: "neu", kandidaten: aehnlich.map((p) => kandidat(p, "aehnlich")), namensgleiche: namensgleiche.length,
      hinweis: namensgleiche.length
        ? `${namensgleiche.length === 1 ? "Ein Patient heißt" : `${namensgleiche.length} Patienten heißen`} so, aber keiner hat dieses Geburtsdatum.${aehnlich.length ? " Ähnliche Einträge stehen unten – vielleicht ein Lesefehler?" : ""} Sonst bitte neu anlegen.`
        : aehnlich.length ? "Kein Patient mit diesem Namen – unten stehen ähnliche Einträge (Lesefehler?). Sonst bitte neu anlegen." : "Diesen Patienten gibt es noch nicht – bitte neu anlegen.",
    };
  }

  /**
   * Gelesenes Rezept auswerten: säubern, prüfen, Pflichtfelder und Zuordnung zu den gespeicherten Patienten.
   * Ergebnis für die Oberfläche (Karte „Rezept gelesen“): { lesbar, rezept, unsicher, fehler, hinweise, fehlt,
   * zuordnung: { art, hinweis, namensgleiche, kandidaten: [{ id, kuerzel, name, geburtsdatum, adresse, grund, adresseGleich }] },
   * kuerzel }. Personendaten anderer Patienten gehen nur an die angemeldete Oberfläche, nie an die KI.
   */
  function rezeptAuswerten({ roh, patienten = [], jetzt = Date.now() }) {
    const ms = new Date(jetzt).getTime();
    const lesbar = !(roh && roh.lesbar === false);
    const { rezept, unsicher, fehler, hinweise } = rezeptNormalisieren(roh, { jetzt: ms });
    const z = zuordnen(rezept, patienten);
    const nachId = new Map(patienten.map((p) => [p.id, p]));
    const kandidaten = z.kandidaten.map((k) => {
      const p = nachId.get(k.id);
      return { id: p.id, kuerzel: p.kuerzel, name: [p.vorname, p.nachname].filter(Boolean).join(" "), geburtsdatum: p.geburtsdatum || "", adresse: adresseText(p), telefon: Boolean(p.telefon), anzahl: p.anzahl ?? 0, grund: k.grund, adresseGleich: k.adresse };
    });
    return {
      lesbar,
      rezept,
      unsicher,
      fehler,
      hinweise,
      fehlt: pflichtfelderFehlen({ patient: rezept, verordnung: rezept }),
      zuordnung: { art: lesbar ? z.art : "unlesbar", hinweis: lesbar ? z.hinweis : "Auf dem Foto kann ich kein Rezept lesen. Bitte noch einmal fotografieren – gerade, scharf und ohne Schatten.", namensgleiche: z.namensgleiche, kandidaten: lesbar ? kandidaten : [] },
      kuerzel: kuerzelVorschlag(rezept.vorname, rezept.nachname, patienten.map((p) => p.kuerzel)),
    };
  }

  // ------------------------------------------------------------------
  // (4) Patientenhistorie verdichten
  // ------------------------------------------------------------------
  const ABSCHNITT_TITEL = [["befund", "Befund"], ["massnahmen", "Maßnahmen"], ["verlauf", "Verlauf"], ["hausaufgaben", "Hausaufgaben"]];
  const liste = (x) => (Array.isArray(x) ? x.map(glatt).filter(Boolean) : []);
  const ohneTags = (t) => String(t).replace(/<\/?\s*(?:notizen|notiz|sitzung|verlauf|verordnung)\b[^>]*>/gi, "");
  const DATUM_KURZ = new Intl.DateTimeFormat("de-DE", { timeZone: ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
  const datumKurz = (zeit) => DATUM_KURZ.format(new Date(zeit));
  const WICHTIG = /\d|diagnose|erstbefund|op\b|operation|kontrolle|arzt|röntgen|mrt|schmerz|schwellung|nrs|vas/i;

  /** Kernzeile einer Sitzung: Zeilen mit Messwerten oder Schlüsselwörtern, dazu die erste Maßnahme – höchstens max Zeichen. */
  function kernzeile(s, max) {
    const wichtige = [...liste(s.befund), ...liste(s.verlauf)].filter((z) => WICHTIG.test(z));
    const teile = [...wichtige, ...liste(s.massnahmen).slice(0, 1), ...liste(s.hausaufgaben).slice(0, 1)];
    let text = "";
    for (const t of teile.map(ohneTags)) {
      const neu = text ? `${text}; ${t}` : t;
      if (neu.length > max) { if (!text) text = `${t.slice(0, Math.max(0, max - 1))}…`; break; }
      text = neu;
    }
    return text || "(keine Kernpunkte)";
  }
  function vollText(s, offen) {
    const zeilen = ABSCHNITT_TITEL.filter(([k]) => liste(s[k]).length).map(([k, titel]) => `${titel}: ${liste(s[k]).map(ohneTags).join("; ")}`);
    if (offen.length) zeilen.push(`Unklar: ${offen.map(ohneTags).join("; ")}`);
    return zeilen.join("\n") || "(leer)";
  }

  /**
   * Notizen eines Patienten (alt → neu, mit strukturiert und erstellt_am) zu einem Text für die KI verdichten.
   * Die ersten vollErste und die letzten vollLetzte Sitzungen gehen vollständig mit, die übrigen als Kernzeile. Passt
   * das nicht ins budget (Zeichen), werden die Kernzeilen kürzer; reicht auch das nicht, stehen die ältesten mittleren
   * Sitzungen nur noch mit Datum da (die Zahl steht im Ergebnis). offenePunkte(s) liefert die offenen Prüfpunkte.
   * Ergebnis: { text, sitzungen: [{ nr, id, datum, art: "voll"|"kern"|"datum" }], voll, kern, nurDatum }.
   */
  function verlaufVerdichten(notizen, { budget = 24000, vollErste = 2, vollLetzte = 8, offenePunkte = (s) => liste(s.unklar) } = {}) {
    const n = notizen.length;
    const istVoll = (i) => i < vollErste || i >= n - vollLetzte;
    const kopf = (i, notiz) => `<sitzung nr="${i + 1}" datum="${datumKurz(notiz.erstellt_am)}">`;
    const bloecke = notizen.map((notiz, i) => ({ i, notiz, s: notiz.strukturiert || {}, art: istVoll(i) ? "voll" : "kern" }));
    const bauen = (kernMax) => bloecke.map((b) => {
      if (b.art === "voll") return `${kopf(b.i, b.notiz)}\n${vollText(b.s, offenePunkte(b.s))}\n</sitzung>`;
      if (b.art === "datum") return `<sitzung nr="${b.i + 1}" datum="${datumKurz(b.notiz.erstellt_am)}" nur-datum="ja"/>`;
      return `${kopf(b.i, b.notiz)} ${kernzeile(b.s, kernMax)}</sitzung>`;
    }).join("\n");
    let text = "";
    for (const kernMax of [220, 140, 90]) {
      text = bauen(kernMax);
      if (text.length <= budget) break;
    }
    // reicht es immer noch nicht: älteste mittlere Sitzungen nur mit Datum, notfalls auch volle (außer der ersten und letzten)
    const mittlere = bloecke.filter((b) => b.art === "kern");
    for (const b of mittlere) { if (text.length <= budget) break; b.art = "datum"; text = bauen(90); }
    const volleMitte = bloecke.filter((b) => b.art === "voll" && b.i !== 0 && b.i !== n - 1);
    for (const b of volleMitte) { if (text.length <= budget) break; b.art = "kern"; text = bauen(90); }
    const sitzungen = bloecke.map((b) => ({ nr: b.i + 1, id: b.notiz.id, datum: b.notiz.erstellt_am, art: b.art }));
    return {
      text,
      sitzungen,
      voll: sitzungen.filter((s) => s.art === "voll").length,
      kern: sitzungen.filter((s) => s.art === "kern").length,
      nurDatum: sitzungen.filter((s) => s.art === "datum").length,
    };
  }

  // ------------------------------------------------------------------
  // (5) Einheitlicher Bericht
  // ------------------------------------------------------------------
  /** Feste Abschnitte – gleich für jedes Krankheitsbild (Philipp: ein Format statt eines je Krankheitsbild). */
  const BERICHT_ABSCHNITTE = [
    ["ausgangsbefund", "Ausgangsbefund"],
    ["verlauf", "Behandlungsverlauf"],
    ["massnahmen", "Durchgeführte Maßnahmen"],
    ["aktueller_stand", "Aktueller Stand"],
    ["hausaufgaben", "Eigenübungen und Hausaufgaben"],
    ["offen", "Offene Punkte"],
  ];
  const BERICHT_TITEL = "Therapiebericht";

  /** Verordnung für Kopf und KI: nur, was gebraucht wird; ohne Rezept null. */
  function verordnungKurz(v) {
    if (!v) return null;
    return { rezeptdatum: v.rezeptdatum || "", diagnose: glatt(v.diagnose), icd10: Array.isArray(v.icd10) ? v.icd10 : [], heilmittel: glatt(v.heilmittel), anzahl: v.anzahl ?? null, frequenz: glatt(v.frequenz), arzt: glatt(v.arzt), therapiebericht: v.therapiebericht ?? null };
  }

  /**
   * Antwort der Bericht-KI (oder der Demo) in den einheitlichen Bericht umformen. Daten, Patient, Rezept und Quellen
   * kommen aus dem Code – die KI liefert nur Texte mit Sitzungsnummern; ungültige Nummern fallen weg.
   * Felder für ältere Oberflächen (bis v2.5): zusammenfassung, verlauf, hausaufgaben, offen als einfache Listen.
   */
  function berichtBauen({ patient, verordnung = null, notizen, inhalt, erstellt, verdichtung = null }) {
    const d = inhalt && typeof inhalt === "object" ? inhalt : {};
    const quelle = (nr) => (Number.isInteger(nr) && nr >= 1 && nr <= notizen.length ? { nr, notiz_id: notizen[nr - 1].id, datum: notizen[nr - 1].erstellt_am } : null);
    const abschnitte = BERICHT_ABSCHNITTE.map(([id, titel]) => {
      const punkte = [];
      const gesehen = new Set();
      for (const x of Array.isArray(d[id]) ? d[id] : []) {
        const text = glatt(typeof x === "string" ? x : x && x.text).replace(/^[-–•*]\s*/, "");
        if (!text || gesehen.has(text)) continue;
        gesehen.add(text);
        const quellen = [...new Set((x && Array.isArray(x.quellen) ? x.quellen : []).filter(Number.isInteger))].map(quelle).filter(Boolean).sort((a, b) => a.nr - b.nr).slice(0, 8);
        punkte.push({ text: text.slice(0, 400), quellen });
        if (punkte.length >= 12) break;
      }
      return { id, titel, punkte };
    });
    const texte = (id) => abschnitte.find((a) => a.id === id).punkte.map((p) => p.text);
    const v = verordnungKurz(verordnung);
    return {
      art: "bericht",
      format: 2,
      titel: BERICHT_TITEL,
      kuerzel: patient.kuerzel,
      pseudonym: patient.pseudonym || "",
      patient: hatStammdaten(patient) ? { name: [glatt(patient.vorname), glatt(patient.nachname)].filter(Boolean).join(" "), geburtsdatum: patient.geburtsdatum || "" } : null,
      verordnung: v,
      fehlt: pflichtfelderFehlen({ patient, verordnung: v }).filter((f) => ["Diagnose", "Rezeptdatum"].includes(f)),
      erstellt_am: new Date(erstellt).toISOString(),
      von: notizen[0].erstellt_am,
      bis: notizen[notizen.length - 1].erstellt_am,
      anzahl: notizen.length,
      verdichtung: verdichtung ? { voll: verdichtung.voll, kern: verdichtung.kern, nurDatum: verdichtung.nurDatum } : null,
      abschnitte,
      // für Oberflächen bis v2.5 (Übergang, bis die Seite neu geladen ist)
      zusammenfassung: texte("aktueller_stand").slice(0, 8),
      verlauf: [],
      hausaufgaben: texte("hausaufgaben").slice(0, 10),
      offen: texte("offen").slice(0, 10),
    };
  }

  /** Bericht ohne KI (Demo, lokal ohne Schlüssel): dieselbe Form wie die Antwort der Bericht-KI, nur aus den Notizen. */
  function demoBerichtInhalt({ notizen, offenePunkte = (s) => liste(s.unklar) }) {
    // Diagnose steht im Kopf (aus dem Rezept), „Erstbefund“ allein sagt nichts – beides nicht als Punkt wiederholen
    const ohne = (z) => !/^diagnose\b/i.test(z) && !/^erstbefund$/i.test(z);
    const s = notizen.map((n) => { const x = n.strukturiert || {}; return { ...x, befund: liste(x.befund).filter(ohne), verlauf: liste(x.verlauf).filter(ohne) }; });
    const nr = (i) => i + 1;
    const ausgangsbefund = liste(s[0] && s[0].befund).slice(0, 4).map((text) => ({ text, quellen: [1] }));
    const messwerte = [];
    s.forEach((x, i) => { for (const z of [...liste(x.befund), ...liste(x.verlauf)]) if (/\d/.test(z) && messwerte.length < 30) messwerte.push({ text: z, quellen: [nr(i)] }); });
    const verlauf = messwerte.length > 6 ? [...messwerte.slice(0, 2), ...messwerte.slice(-4)] : messwerte;
    const massnahmen = [];
    const bekannt = new Map();
    s.forEach((x, i) => { for (const m of liste(x.massnahmen)) { const k = m.toLowerCase(); if (!bekannt.has(k)) { bekannt.set(k, { text: m, quellen: [] }); massnahmen.push(bekannt.get(k)); } const e = bekannt.get(k); if (e.quellen.length < 4) e.quellen.push(nr(i)); } });
    const letzte = s.length - 1;
    const aktueller_stand = [...liste(s[letzte] && s[letzte].befund), ...liste(s[letzte] && s[letzte].verlauf)].slice(0, 4).map((text) => ({ text, quellen: [nr(letzte)] }));
    const mitAufgaben = [...s.keys()].reverse().find((i) => liste(s[i].hausaufgaben).length);
    const hausaufgaben = mitAufgaben === undefined ? [] : liste(s[mitAufgaben].hausaufgaben).map((text) => ({ text, quellen: [nr(mitAufgaben)] }));
    const offen = [];
    s.forEach((x, i) => { for (const p of offenePunkte(x)) if (offen.length < 6) offen.push({ text: p, quellen: [nr(i)] }); });
    return { ausgangsbefund, verlauf, massnahmen: massnahmen.slice(0, 8), aktueller_stand, hausaufgaben, offen };
  }

  /** Bericht als Text (Kopieren) – ein Format für alle Krankheitsbilder. */
  function berichtAlsText(b) {
    const zeilen = [`${b.titel || BERICHT_TITEL} · ${b.kuerzel || ""}`];
    if (b.patient) zeilen.push(`${b.patient.name}${b.patient.geburtsdatum ? `, geb. ${datumDeutsch(b.patient.geburtsdatum)}` : ""}`);
    const v = b.verordnung;
    zeilen.push(v && v.diagnose ? `Diagnose laut Rezept: ${v.diagnose}${v.icd10 && v.icd10.length ? ` (${v.icd10.join(", ")})` : ""}` : "Diagnose laut Rezept: fehlt");
    zeilen.push(v && v.rezeptdatum ? `Rezeptdatum: ${datumDeutsch(v.rezeptdatum)}${v.arzt ? ` · verordnet von ${v.arzt}` : ""}` : "Rezeptdatum: fehlt");
    if (v && (v.heilmittel || v.anzahl)) zeilen.push(`Verordnet: ${[v.heilmittel, v.anzahl ? `${v.anzahl} Einheiten` : "", v.frequenz].filter(Boolean).join(", ")}`);
    zeilen.push(`${b.anzahl === 1 ? "1 Sitzung" : `${b.anzahl} Sitzungen`} · ${datumKurz(b.von)}–${datumKurz(b.bis)}`);
    for (const a of b.abschnitte || []) {
      zeilen.push("", a.titel);
      if (!a.punkte.length) zeilen.push("- nichts notiert");
      for (const p of a.punkte) zeilen.push(`- ${p.text}${p.quellen.length ? ` [${p.quellen.map((q) => `S${q.nr}`).join(", ")}]` : ""}`);
    }
    zeilen.push("", "Quellen: S = Sitzung (Nummer in zeitlicher Reihenfolge).", "Testversion – Testdaten · KI-Entwurf, fachlich zu prüfen");
    return zeilen.join("\n");
  }

  return {
    STAMMFELDER, PFLICHT, REZEPT_FELDER, BERICHT_ABSCHNITTE, BERICHT_TITEL,
    heuteIso, datumLesen, datumDeutsch, telefonPruefen, stammdatenPruefen, pflichtfelderFehlen, adresseVollstaendig,
    hatStammdaten, anzeigeName, kennung, adresseText, kuerzelVorschlag,
    rezeptdatumPruefen, rezeptNormalisieren, verordnungPruefen, rezeptAuswerten,
    schluessel, abstand, datumAehnlich, zuordnen,
    kernzeile, verlaufVerdichten,
    verordnungKurz, berichtBauen, demoBerichtInhalt, berichtAlsText, datumKurz,
  };
});
