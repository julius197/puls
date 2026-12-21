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

  /**
   * Kernzeile einer Sitzung: Zeilen mit Messwerten oder Schlüsselwörtern, der übrige Verlauf (v2.11 – was sich geändert hat,
   * darf nicht fehlen: „Ausstrahlung ins Bein nicht mehr vorhanden“), dazu die erste Maßnahme – höchstens max Zeichen.
   * v2.11: neu = Maßnahmen, die in dieser Sitzung zum ersten Mal vorkommen („neu: …“). Ohne sie sah die KI eine zweite
   * Maßnahme erst in der nächsten vollständigen Sitzung und nannte einen falschen Beginn (TP-04: S21 statt S17).
   */
  function kernzeile(s, max, neu = []) {
    const wichtige = [...liste(s.befund), ...liste(s.verlauf)].filter((z) => WICHTIG.test(z));
    const erste = liste(s.massnahmen).slice(0, 1).filter((z) => !neu.includes(z));
    const teile = [...wichtige, ...liste(s.verlauf).filter((z) => !WICHTIG.test(z)), ...neu.map((z) => `neu: ${z}`), ...erste, ...liste(s.hausaufgaben).slice(0, 1)];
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
    const bekannt = new Set(); // Maßnahmen aus früheren Sitzungen
    const bloecke = notizen.map((notiz, i) => {
      const s = notiz.strukturiert || {};
      const neu = liste(s.massnahmen).filter((z) => !bekannt.has(z.toLowerCase()));
      for (const z of neu) bekannt.add(z.toLowerCase());
      return { i, notiz, s, neu: neu.slice(0, 3), art: istVoll(i) ? "voll" : "kern" };
    });
    const bauen = (kernMax) => bloecke.map((b) => {
      if (b.art === "voll") return `${kopf(b.i, b.notiz)}\n${vollText(b.s, offenePunkte(b.s))}\n</sitzung>`;
      if (b.art === "datum") return `<sitzung nr="${b.i + 1}" datum="${datumKurz(b.notiz.erstellt_am)}" nur-datum="ja"/>`;
      return `${kopf(b.i, b.notiz)} ${kernzeile(b.s, kernMax, b.neu)}</sitzung>`;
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

  // Hinweise an die KI in den Werkzeug-Ergebnissen (Worker und Demo gleich). v2.11: ohne sie hielt Claude die Kurzfassung für
  // alles und sagte „nirgends gespeichert“, obwohl es im Diktat steht. Neutral formuliert – kein Geschlecht vorgeben.
  const OHNE_DIKTAT = "Das ist die Kurzfassung ohne Diktat. Wortlaut und Personenmerkmale stehen im Diktat – das liest notiz_lesen.";
  const verlaufHinweis = (v) => `Sitzung 1 ist die älteste. ${v.voll} vollständig, ${v.kern} als Kernzeile${v.nurDatum ? `, ${v.nurDatum} nur mit Datum` : ""}. Kernzeilen nennen nicht alle Maßnahmen; „neu: …“ = in dieser Sitzung zum ersten Mal (Markierung der App, nicht zitieren). ids[nr-1] ist die id für notiz_lesen. ${OHNE_DIKTAT}`;

  // ------------------------------------------------------------------
  // (5) Einheitlicher Bericht
  // ------------------------------------------------------------------
  // v2.10 (Julius, 17.12.2026): Format 3 – für eine Ärztin, die 30 Sekunden draufschaut. Kopf mit Praxis, Berichtsdatum und
  // allen Rezepten samt ihren Sitzungen (abrechnungsrelevant), Messwerte als Beginn → Ende, Patientenangaben ohne „Pat.:“,
  // Empfehlung nur, wenn diktiert, Quellen nicht im Text (Belege getrennt). Format 2 (v2.6–v2.9) zeigt die App weiter an.
  //
  // ABSCHNITTE ÄNDERN: Reihenfolge und Überschriften stehen nur hier. Jeder Eintrag: [id, Überschrift]. Die id verbindet
  // den Abschnitt mit dem Feld der Bericht-KI (worker/src/chat.js: BERICHT_SCHEMA) – eine neue id braucht dort ein Feld.
  // Was die App selbst rechnet (Rezepte, Messwerte, offene Punkte), hängt an „verlauf“ bzw. „offen“.
  const BERICHT_ABSCHNITTE = [
    ["ausgangsbefund", "Befund bei Behandlungsbeginn"],
    ["massnahmen", "Durchgeführte Therapie"],
    ["verlauf", "Therapieverlauf"],
    ["aktueller_stand", "Befund zum Berichtszeitpunkt"],
    ["empfehlung", "Empfehlung"], // Nacht 20.12.2026: direkt nach dem Befund – das fragt die Ärztin als Nächstes
    ["hausaufgaben", "Eigenübungen"],
    ["offen", "Offene Punkte"],
  ];
  const BERICHT_TITEL = "Therapiebericht";
  /** Praxis im Kopf (später aus den Praxis-Einstellungen). */
  const PRAXIS_KOPF = { name: "PhysioWorks", zusatz: "Physiotherapie · Nürnberg" };
  const OHNE_EMPFEHLUNG = "Keine Empfehlung diktiert (Weiterbehandlung, Abschluss oder neues Rezept) – bitte vor dem Versand ergänzen.";

  /** Verordnung für Kopf und KI: nur, was gebraucht wird; ohne Rezept null. */
  function verordnungKurz(v) {
    if (!v) return null;
    return { rezeptdatum: v.rezeptdatum || "", diagnose: glatt(v.diagnose), icd10: Array.isArray(v.icd10) ? v.icd10 : [], heilmittel: glatt(v.heilmittel), anzahl: v.anzahl ?? null, frequenz: glatt(v.frequenz), arzt: glatt(v.arzt), therapiebericht: v.therapiebericht ?? null, dringlich: v.dringlich === true };
  }

  /** [1,2,3,5,7,8] → "1–3, 5, 7–8" */
  function bereiche(nummern) {
    const l = [...new Set(nummern)].filter(Number.isInteger).sort((a, b) => a - b);
    const teile = [];
    for (let i = 0; i < l.length; i++) {
      let j = i;
      while (j + 1 < l.length && l[j + 1] === l[j] + 1) j++;
      teile.push(j > i ? `${l[i]}–${l[j]}` : String(l[i]));
      i = j;
    }
    return teile.join(", ");
  }

  /**
   * Welche Sitzung gehört zu welchem Rezept? Abrechnungsrelevant – deshalb im Code, nie von der KI. Sitzungen (alt → neu)
   * werden der Reihe nach dem ältesten Rezept zugeordnet, das am Tag der Sitzung schon ausgestellt ist und noch Einheiten
   * frei hat (ohne Anzahl: unbegrenzt). Was übrig bleibt, gehört zu keinem Rezept – das zeigt der Bericht als offenen Punkt.
   * Rezepte ohne Datum bekommen keine Sitzungen (das Datum fehlt ohnehin als Pflichtfeld).
   */
  function sitzungenZuRezepten(notizen, verordnungen = []) {
    const rezepte = (Array.isArray(verordnungen) ? verordnungen : []).filter(Boolean)
      .map((v, i) => ({ v: verordnungKurz(v), i, sitzungen: [] }))
      .sort((a, b) => (a.v.rezeptdatum || "9999").localeCompare(b.v.rezeptdatum || "9999") || a.i - b.i);
    const ohneRezept = [];
    notizen.forEach((n, i) => {
      const tag = heuteIso(Date.parse(n.erstellt_am));
      const r = rezepte.find((x) => x.v.rezeptdatum && x.v.rezeptdatum <= tag && (!Number.isInteger(x.v.anzahl) || x.sitzungen.length < x.v.anzahl));
      if (r) r.sitzungen.push(i + 1); else ohneRezept.push(i + 1);
    });
    const datumVon = (nr) => notizen[nr - 1].erstellt_am;
    return {
      rezepte: rezepte.map(({ v, sitzungen }) => {
        const erste = sitzungen.length ? heuteIso(Date.parse(datumVon(sitzungen[0]))) : "";
        const frist = v.dringlich ? 14 : 28;
        return {
          ...v, sitzungen, von: sitzungen.length ? datumVon(sitzungen[0]) : null, bis: sitzungen.length ? datumVon(sitzungen[sitzungen.length - 1]) : null,
          // Behandlungsbeginn später als 28 (dringlich 14) Tage nach dem Rezeptdatum: die Kasse zahlt sonst nicht
          spaeterBeginn: Boolean(erste && v.rezeptdatum && istoTag(erste) - istoTag(v.rezeptdatum) > frist) ? frist : 0,
        };
      }),
      ohneRezept,
    };
  }

  // ---------- Messwerte ----------
  const zahlAus = (s) => { const m = /-?\d+(?:[.,]\d+)?/.exec(String(s || "")); return m ? Number(m[0].replace(",", ".")) : null; };
  const zahlenIn = (s) => (String(s || "").match(/\d+(?:[.,]\d+)?/g) || []).map((x) => x.replace(",", "."));
  /** Volltext einer Sitzung (alle Abschnitte) – zum Nachprüfen, ob ein Wert wirklich dort steht. */
  function sitzungText(n) {
    const s = (n && n.strukturiert) || {};
    return [...Object.values(s).flatMap((x) => (Array.isArray(x) ? x : typeof x === "string" ? [x] : [])), n && n.rohtext ? String(n.rohtext) : ""].map((x) => (typeof x === "string" ? x : x && x.punkt ? x.punkt : "")).join(" \n ");
  }

  /**
   * Messwerte der KI (oder der Demo) prüfen: Jeder Wert gehört zu GENAU einer Sitzung, die es gibt, und seine Zahl muss in
   * dieser Sitzung stehen – sonst fällt er weg (gezählt in `verworfen`). Je Sitzung höchstens ein Wert pro Messgröße.
   * Ergebnis je Messgröße: { name, einheit, werte: [{ nr, datum, wert, zahl }], beginn, ende, aussage }.
   */
  function messwerteBauen(roh, notizen) {
    const texte = notizen.map(sitzungText);
    let verworfen = 0;
    const liste = [];
    for (const m of Array.isArray(roh) ? roh : []) {
      const name = glatt(m && m.name).slice(0, 60);
      if (!name || liste.some((x) => x.name.toLowerCase() === name.toLowerCase())) continue;
      const einheit = glatt(m && m.einheit).slice(0, 12);
      const proSitzung = new Map();
      for (const w of Array.isArray(m && m.werte) ? m.werte : []) {
        const nr = w && w.sitzung;
        const wert = glatt(w && w.wert).replace(/^pat\.?:\s*/i, "").slice(0, 80);
        if (!Number.isInteger(nr) || nr < 1 || nr > notizen.length || !wert || proSitzung.has(nr)) { verworfen++; continue; }
        const zahlen = zahlenIn(wert);
        // nachprüfbar: jede Zahl des Werts steht in der Notiz dieser Sitzung (sonst falsch zugeordnet oder erfunden)
        const text = texte[nr - 1].replace(/(\d),(\d)/g, "$1.$2");
        if (zahlen.some((z) => !new RegExp(`(^|[^\\d.])${z.replace(".", "\\.")}(?![\\d])`).test(text))) { verworfen++; continue; }
        proSitzung.set(nr, { nr, datum: notizen[nr - 1].erstellt_am, wert, zahl: zahlAus(wert) });
      }
      const werte = [...proSitzung.values()].sort((a, b) => a.nr - b.nr);
      if (!werte.length) continue;
      const zahlen = werte.map((w) => w.zahl).filter((z) => z !== null);
      // Zwischenwerte sagen nur etwas, wenn es mindestens 3 Zahlen gibt und sie nicht gerade durchlaufen (Linie im PDF/der Karte)
      const aussage = zahlen.length >= 3 && werte.every((w) => w.zahl !== null);
      liste.push({ name, einheit, werte, beginn: werte[0], ende: werte[werte.length - 1], linie: aussage });
      if (liste.length >= 8) break;
    }
    return { messwerte: liste, verworfen };
  }

  /** Demo/ohne KI: übliche Messgrößen aus den Notizen lesen (NRS/VAS, FBA, Lasègue, Bewegungsausmaß in Grad). */
  const MESS_MUSTER = [
    { name: "Schmerz (NRS)", einheit: "", re: /\b(?:NRS|VAS)\s*:?\s*(\d+(?:[.,]\d+)?)/i, wert: (m) => m[1] },
    { name: "Finger-Boden-Abstand", einheit: "cm", re: /\bFBA\s*:?\s*(\d+(?:[.,]\d+)?)\s*cm/i, wert: (m) => m[1] },
    { name: "Lasègue", einheit: "", re: /Las[eè]gue\s+(?:(links|rechts|li\.?|re\.?|bds\.?)\s+)?(positiv|negativ|pos\.?|neg\.?)\s*(?:bei\s*)?(\d+)\s*°?/i, wert: (m) => `${/^p/i.test(m[2]) ? "positiv" : "negativ"} bei ${m[3]}°`, name2: (m) => `Lasègue${m[1] ? ` ${m[1].replace(/\.$/, "")}` : ""}` },
    { name: "Flexion", einheit: "°", re: /\bFlexion(?:\s+[A-Za-zäöüÄÖÜß]+){0,2}\s+(?:bis\s+)?(\d+)\s*(?:°|Grad)/i, wert: (m) => m[1] },
  ];
  function demoMesswerte(notizen) {
    const gruppen = new Map();
    notizen.forEach((n, i) => {
      const s = n.strukturiert || {};
      const zeilen = [...liste(s.befund), ...liste(s.verlauf)];
      for (const mu of MESS_MUSTER) {
        for (const z of zeilen) {
          const m = mu.re.exec(z);
          if (!m) continue;
          const name = mu.name2 ? mu.name2(m) : mu.name;
          if (!gruppen.has(name)) gruppen.set(name, { name, einheit: mu.einheit, werte: [] });
          const g = gruppen.get(name);
          if (!g.werte.some((w) => w.sitzung === i + 1)) g.werte.push({ sitzung: i + 1, wert: mu.wert(m) + (/\(unklar\)/.test(z) ? " (unklar)" : "") });
          break;
        }
      }
    });
    return [...gruppen.values()];
  }

  // ---------- Punkte ----------
  const PAT = /^(?:pat(?:ient(?:in)?)?\.?|lt\.?\s*pat\.?)\s*:\s*/i;
  const woerterAus = (t) => (glatt(t).replace(/\(unklar\)/gi, " ").toLowerCase().match(/[\p{L}\d]+/gu) || []);
  const VERNEINUNG = /^(?:kein(?:e|en|er|em|es)?|nicht|nie|ohne|weder)$/;
  const PAT_ZEILE = /^(?:lt\.?\s*)?pat(?:ient(?:in)?)?(?![\p{L}])\.?\s*:?\s*/iu;
  /**
   * v2.11: Steht der Text so in einer „Pat.: …“-Zeile dieser Sitzungen? Nur dann darf er als Zitat („…“) im Bericht stehen.
   * Verglichen wird Wort für Wort und am Stück; ein weggelassenes „kein“/„nicht“ direkt daneben zählt als Abweichung.
   * Mehrere Angaben, mit Strichpunkt getrennt, werden einzeln geprüft.
   */
  function istPatientenZitat(text, sitzungen) {
    const zeilen = sitzungen.flatMap((n) => ABSCHNITT_TITEL.flatMap(([k]) => liste(((n && n.strukturiert) || {})[k])))
      .filter((z) => PAT_ZEILE.test(z)).map((z) => woerterAus(z.replace(PAT_ZEILE, "")));
    const teile = String(text).split(";").map(woerterAus).filter((t) => t.length);
    return teile.length > 0 && teile.every((t) => zeilen.some((z) => {
      for (let i = 0; i + t.length <= z.length; i++) {
        if (t.every((w, j) => z[i + j] === w) && ![z[i - 1], z[i - 2], z[i + t.length], z[i + t.length + 1]].some((w) => w && VERNEINUNG.test(w))) return true;
      }
      return false;
    }));
  }

  /**
   * KI-Punkt → { text, quellen, patient }: „Pat.: …“ wird zur Patientenangabe (ohne Präfix, anders dargestellt) – aber nur,
   * wenn es wörtlich so in einer Beleg-Notiz steht (istPatientenZitat). Zusammenfassungen der KI bleiben normaler Text.
   */
  function punktBauen(x, quelle, notizen) {
    let text = glatt(typeof x === "string" ? x : x && x.text).replace(/^[-–•*]\s*/, "").replace(/\s*\[(?:S\d+(?:\s*[,–-]\s*S?\d+)*)\]\s*$/i, "");
    let patient = Boolean(x && x.angabe_patient === true);
    if (PAT.test(text)) { text = text.replace(PAT, ""); patient = true; }
    text = text.replace(/;\s*pat\.?:\s*/gi, "; ");
    const quellen = [...new Set((x && Array.isArray(x.quellen) ? x.quellen : []).filter(Number.isInteger))].map(quelle).filter(Boolean).sort((a, b) => a.nr - b.nr);
    if (patient) patient = istPatientenZitat(text, quellen.map((q) => notizen[q.nr - 1]));
    return { text: text.slice(0, 400), quellen, patient };
  }

  // v2.11: „3. Behandlung“, „Sitzung 4“ oder „Erstbefund“ allein ist kein Befund
  const NUR_ZAEHLUNG = /^(?:\d+\.?\s*(?:behandlung|sitzung|termin|einheit)|(?:behandlung|sitzung|termin|einheit)\s*(?:nr\.?\s*)?\d+|erst(?:befund|behandlung|termin))\.?$/i;
  // Pläne für den nächsten Termin sind weder Befund noch Verlauf
  const PLANUNG = /(?:^|[^\p{L}])nächste[nrms]?\s+(?:termin|mal|sitzung|behandlung|einheit)(?![\p{L}])/iu;
  const BEFUND_FELDER = ["ausgangsbefund", "verlauf", "aktueller_stand"];
  /** Erste Sitzung mit einem Befund – bis dahin reicht „Behandlungsbeginn“ (meist Sitzung 1). */
  function beginnSitzung(notizen) {
    const i = notizen.findIndex((n) => liste(((n && n.strukturiert) || {}).befund).some((z) => !NUR_ZAEHLUNG.test(z) && !/^diagnose\b/i.test(z)));
    return i < 0 ? 1 : i + 1;
  }
  /** Welcher Teil der tragenden Wörter (ab 3 Zeichen) eines Punkts steht in dieser Sitzung? 0 bis 1; gebeugte Formen zählen. */
  function anteilIn(text, n) {
    const da = woerterAus(sitzungText(n));
    const w = woerterAus(text).filter((x) => x.length >= 3 && !/^(?:und|oder|der|die|das|den|dem|des|mit|bei|beim|bis|ins|vom|zum|zur|von|aus|auf|für|nach|noch|etwas)$/.test(x));
    if (!w.length) return 0;
    return w.filter((x) => da.some((y) => y === x || (x.length >= 6 && y.slice(0, x.length - 2) === x.slice(0, -2)))).length / w.length;
  }
  /**
   * v2.11: Belege eines „Befunds bei Behandlungsbeginn“ nachprüfen: Nennt die KI (auch) den Beginn, der Inhalt steht aber klar
   * in einer späteren Sitzung, gilt die spätere. Sonst bleiben nur die Belege vom Beginn stehen.
   */
  function beginnBelege(p, beginn, notizen, quelle) {
    const frueh = p.quellen.filter((q) => q.nr <= beginn);
    if (p.quellen.length && !frueh.length) return p;
    const amBeginn = Math.max(...notizen.slice(0, beginn).map((n) => anteilIn(p.text, n)));
    if (amBeginn < 0.5) {
      const spaeter = notizen.findIndex((n, i) => i >= beginn && anteilIn(p.text, n) >= 0.75);
      if (spaeter >= 0) return { ...p, quellen: [quelle(spaeter + 1)] };
    }
    return { ...p, quellen: frueh };
  }
  /**
   * v2.11: Eigenübungen wörtlich aus der letzten Notiz, die welche nennt – gleiche Notizen, gleicher Bericht. Verweist die
   * Notiz nur auf früher („weiter wie besprochen“), löst das die KI auf (null).
   */
  function letzteHausaufgaben(notizen, quelle) {
    const je = notizen.map((n) => liste(((n && n.strukturiert) || {}).hausaufgaben));
    const letzte = je.map((l) => l.length > 0).lastIndexOf(true);
    if (letzte < 0) return [];
    if (je[letzte].some((z) => /\bweiter\b|\bwie (?:besprochen|bisher|gehabt|zuvor|letztes)|unverändert|fortsetzen|fortführen/i.test(z))) return null;
    return je[letzte].slice(0, 12).map((text) => ({ text: text.slice(0, 400), patient: false, quellen: je.flatMap((l, i) => (l.some((z) => z.toLowerCase() === text.toLowerCase()) ? [quelle(i + 1)] : [])) }));
  }

  /**
   * v2.11: In welchen Abschnitt gehört der Punkt wirklich? "" = weglassen. Der Code entscheidet nach den Belegen, nicht die
   * KI: Pläne → Offene Punkte; ein „Befund bei Behandlungsbeginn“, der nur aus späteren Sitzungen stammt, wandert in den
   * Befund zum Berichtszeitpunkt (letzte Sitzung) oder in den Therapieverlauf.
   */
  function abschnittFuer(id, p, beginn, anzahl) {
    if (!BEFUND_FELDER.includes(id)) return id;
    if (NUR_ZAEHLUNG.test(p.text)) return "";
    if (PLANUNG.test(p.text)) return "offen";
    if (id === "ausgangsbefund" && p.quellen.length && p.quellen[0].nr > beginn) return p.quellen[p.quellen.length - 1].nr === anzahl ? "aktueller_stand" : "verlauf";
    return id;
  }

  /**
   * Antwort der Bericht-KI (oder der Demo) in den einheitlichen Bericht umformen. Daten, Patient, Rezepte, Sitzungen je
   * Rezept und Quellen kommen aus dem Code – die KI liefert nur Texte mit Sitzungsnummern; ungültige Nummern fallen weg.
   * verordnungen = alle Rezepte des Patienten (neueste zuerst wie in der Akte); verordnung = das aktuelle (Kopf).
   * Felder für ältere Oberflächen (bis v2.5): zusammenfassung, verlauf, hausaufgaben, offen als einfache Listen.
   */
  function berichtBauen({ patient, verordnung = null, verordnungen = null, notizen, inhalt, erstellt, verdichtung = null, therapeut = "", offenePunkte = (s) => liste(s.unklar) }) {
    const d = inhalt && typeof inhalt === "object" ? inhalt : {};
    const quelle = (nr) => (Number.isInteger(nr) && nr >= 1 && nr <= notizen.length ? { nr, notiz_id: notizen[nr - 1].id, datum: notizen[nr - 1].erstellt_am } : null);
    const alleRezepte = Array.isArray(verordnungen) ? verordnungen : verordnung ? [verordnung] : [];
    const zuordnung = sitzungenZuRezepten(notizen, alleRezepte);
    const { messwerte, verworfen } = messwerteBauen(d.messwerte, notizen);
    const abschnitte = BERICHT_ABSCHNITTE.map(([id, titel]) => ({ id, titel, punkte: [] }));
    const beginn = beginnSitzung(notizen);
    // erst die Punkte, die dort bleiben, dann die umsortierten – so stehen verschobene hinten und verdrängen nichts
    const verschoben = [];
    const dazu = (ziel, p) => { if (ziel && ziel.punkte.length < 12 && !ziel.punkte.some((y) => y.text.toLowerCase() === p.text.toLowerCase())) ziel.punkte.push(p); };
    for (const a of abschnitte) {
      for (const x of Array.isArray(d[a.id]) ? d[a.id] : []) {
        let p = punktBauen(x, quelle, notizen);
        if (!p.text) continue;
        if (a.id === "ausgangsbefund") p = beginnBelege(p, beginn, notizen, quelle);
        const ziel = abschnittFuer(a.id, p, beginn, notizen.length);
        if (ziel === a.id) dazu(a, p); else if (ziel) verschoben.push([ziel, p]);
      }
    }
    for (const [ziel, p] of verschoben) dazu(abschnitte.find((a) => a.id === ziel), p);
    // Belege der Maßnahmen: Steht der Punkt (oder jeder Teil vor/nach dem Strichpunkt) wörtlich in Notizen, zählen alle diese
    // Sitzungen – in Kernzeilen sieht die KI Wiederholungen nicht und nannte zu wenige
    const massnahmenJe = notizen.map((n) => liste(((n && n.strukturiert) || {}).massnahmen).map((z) => z.toLowerCase()));
    for (const p of abschnitte.find((a) => a.id === "massnahmen").punkte) {
      const teile = p.text.toLowerCase().split(/\s*;\s*/).filter(Boolean);
      if (!teile.every((t) => massnahmenJe.some((l) => l.includes(t)))) continue;
      p.quellen = massnahmenJe.flatMap((l, i) => (teile.some((t) => l.includes(t)) ? [quelle(i + 1)] : []));
    }
    const uebungen = letzteHausaufgaben(notizen, quelle);
    if (uebungen) abschnitte.find((a) => a.id === "hausaufgaben").punkte = uebungen;
    const abschnitt = (id) => abschnitte.find((a) => a.id === id) || { punkte: [] };
    // offene Punkte, die der Code sieht (nie erfunden, immer nachprüfbar)
    const offen = abschnitt("offen");
    // jeder noch offene Prüfpunkt aus den Notizen steht im Bericht – auch wenn die KI ihn vergisst
    notizen.forEach((n, i) => {
      if (offen.punkte.some((p) => p.quellen.some((q) => q.nr === i + 1))) return;
      for (const text of offenePunkte((n && n.strukturiert) || {})) if (!offen.punkte.some((p) => anteilIn(text, { strukturiert: { p: [p.text] } }) >= 0.5)) dazu(offen, { text: text.slice(0, 400), quellen: [quelle(i + 1)], patient: false });
    });
    const vorne = [];
    if (zuordnung.ohneRezept.length) {
      const nrs = zuordnung.ohneRezept;
      vorne.push({ text: `${nrs.length === 1 ? "Sitzung" : "Sitzungen"} ${bereiche(nrs)} (${datumKurz(notizen[nrs[0] - 1].erstellt_am)}${nrs.length > 1 ? `–${datumKurz(notizen[nrs[nrs.length - 1] - 1].erstellt_am)}` : ""}) ${alleRezepte.length ? "keinem Rezept zuzuordnen" : "ohne gespeichertes Rezept"} – bitte prüfen (abrechnungsrelevant).`, quellen: nrs.slice(0, 1).map(quelle).filter(Boolean), patient: false, art: "rezept" });
    }
    for (const r of zuordnung.rezepte) {
      if (r.spaeterBeginn) vorne.push({ text: `Rezept vom ${datumDeutsch(r.rezeptdatum)}: Behandlungsbeginn mehr als ${r.spaeterBeginn} Tage nach dem Rezeptdatum – bitte prüfen (abrechnungsrelevant).`, quellen: [quelle(r.sitzungen[0])].filter(Boolean), patient: false, art: "rezept" });
    }
    const empfehlung = abschnitt("empfehlung");
    if (!empfehlung.punkte.length && BERICHT_ABSCHNITTE.some(([id]) => id === "empfehlung")) vorne.push({ text: OHNE_EMPFEHLUNG, quellen: [], patient: false, art: "empfehlung" });
    if (verworfen) vorne.push({ text: `${verworfen === 1 ? "Ein Messwert passte" : `${verworfen} Messwerte passten`} zu keiner Sitzung und ${verworfen === 1 ? "steht" : "stehen"} deshalb nicht im Bericht – bei Bedarf in den Notizen nachsehen.`, quellen: [], patient: false, art: "messwert" });
    offen.punkte = [...vorne, ...offen.punkte].slice(0, 14);
    const texte = (id) => abschnitt(id).punkte.map((p) => p.text);
    const v = verordnungKurz(verordnung || alleRezepte[0] || null);
    return {
      art: "bericht",
      format: 3,
      titel: BERICHT_TITEL,
      kuerzel: patient.kuerzel,
      pseudonym: patient.pseudonym || "",
      patient: hatStammdaten(patient) ? { name: [glatt(patient.vorname), glatt(patient.nachname)].filter(Boolean).join(" "), geburtsdatum: patient.geburtsdatum || "" } : null,
      praxis: { ...PRAXIS_KOPF },
      therapeut: glatt(therapeut).slice(0, 80),
      verordnung: v,
      rezepte: zuordnung.rezepte,
      ohne_rezept: zuordnung.ohneRezept,
      messwerte,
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
    // Diagnose steht im Kopf (aus dem Rezept), „Erstbefund“ allein sagt nichts – beides nicht als Punkt wiederholen;
    // Messwerte stehen in der Tabelle (Beginn → Ende) und nicht noch einmal als Punkt
    const messwerte = demoMesswerte(notizen);
    const istMess = (z) => MESS_MUSTER.some((m) => m.re.test(z));
    const ohne = (z) => !/^diagnose\b/i.test(z) && !/^erstbefund$/i.test(z);
    const s = notizen.map((n) => { const x = n.strukturiert || {}; return { ...x, befund: liste(x.befund).filter(ohne), verlauf: liste(x.verlauf).filter(ohne) }; });
    const nr = (i) => i + 1;
    // reine Messwert-Zeilen („FBA 40 cm“) stehen in der Tabelle; Zeilen mit mehr Inhalt bleiben
    const nurMesswert = (z) => MESS_MUSTER.some((m) => m.re.test(z) && z.replace(m.re, "").replace(/\b(links|rechts)\b|[,;:.\s]/gi, "").length < 4);
    const ausgangsbefund = liste(s[0] && s[0].befund).filter((z) => !nurMesswert(z)).slice(0, 4).map((text) => ({ text, quellen: [1] }));
    const verlauf = [];
    // Verlauf: was sich zwischendurch geändert hat (ohne erste und letzte Sitzung – die stehen in Befund und Stand)
    s.forEach((x, i) => { if (i > 0 && i < s.length - 1) for (const z of liste(x.verlauf)) if (!istMess(z) && verlauf.length < 6) verlauf.push({ text: z, quellen: [nr(i)] }); });
    const massnahmen = [];
    const bekannt = new Map();
    s.forEach((x, i) => { for (const m of liste(x.massnahmen)) { const k = m.toLowerCase(); if (!bekannt.has(k)) { bekannt.set(k, { text: m, quellen: [] }); massnahmen.push(bekannt.get(k)); } bekannt.get(k).quellen.push(nr(i)); } });
    const letzte = s.length - 1;
    const aktueller_stand = [...liste(s[letzte] && s[letzte].befund), ...liste(s[letzte] && s[letzte].verlauf)].filter((z) => !istMess(z)).slice(0, 4).map((text) => ({ text, quellen: [nr(letzte)] }));
    const mitAufgaben = [...s.keys()].reverse().find((i) => liste(s[i].hausaufgaben).length);
    const hausaufgaben = mitAufgaben === undefined ? [] : liste(s[mitAufgaben].hausaufgaben).map((text) => ({ text, quellen: [nr(mitAufgaben)] }));
    // Empfehlung nur, wenn eine Notiz sie ausdrücklich enthält – nie erfunden
    const empfehlung = [];
    s.forEach((x, i) => { for (const z of [...liste(x.verlauf), ...liste(x.befund), ...liste(x.massnahmen)]) if (/empfehl|weiterbehandl|folgerezept|neues rezept|abschluss der behandlung|behandlung abgeschlossen/i.test(z) && empfehlung.length < 3) empfehlung.push({ text: z, quellen: [nr(i)] }); });
    const offen = [];
    s.forEach((x, i) => { for (const p of offenePunkte(x)) if (offen.length < 6) offen.push({ text: p, quellen: [nr(i)] }); });
    return { ausgangsbefund, messwerte, verlauf, massnahmen: massnahmen.slice(0, 8), aktueller_stand, hausaufgaben, empfehlung, offen };
  }

  // ---------- Text (Kopieren) ----------
  // v2.11: auch vor „(unklar)“ – „negativ bei 70 (unklar)“ mit ° wird „negativ bei 70° (unklar)“
  const wertMitEinheit = (w, einheit) => (einheit ? String(w.wert).replace(/(\d)(\s*\(unklar\))?$/i, (_, z, unklar) => `${z}${einheit === "°" ? "°" : ` ${einheit}`}${unklar || ""}`) : String(w.wert));
  /** „Schmerz (NRS): 7 → 2“ – Beginn und Ende einer Messgröße in einer Zeile. */
  function messwertZeile(m) {
    const b = wertMitEinheit(m.beginn, m.einheit);
    if (m.werte.length === 1) return `${m.name}: ${b} (S${m.beginn.nr})`;
    return `${m.name}: ${b} → ${wertMitEinheit(m.ende, m.einheit)}`;
  }
  /** Belege: woher jeder Punkt stammt (Sitzung und Datum) – für Rückfragen, nicht im Fließtext. */
  function belegeListe(b) {
    const zeilen = [];
    for (const a of b.abschnitte || []) {
      // Punkte, die die App selbst berechnet (art: Rezept, Empfehlung, Messwert), brauchen keinen Beleg
      a.punkte.forEach((p) => { if (p.quellen.length && !p.art) zeilen.push({ abschnitt: a.titel, text: p.text, quellen: p.quellen }); });
    }
    for (const m of b.messwerte || []) zeilen.push({ abschnitt: "Messwerte", text: m.name, quellen: m.werte.map((w) => ({ nr: w.nr, datum: w.datum, notiz_id: "" })) });
    return zeilen;
  }
  /** Quellen kurz: aufeinanderfolgende Sitzungen als Bereich – „S1–S8 (17.10.–03.11.), S12 (13.11.)“. */
  function quellenText(quellen) {
    const l = [...quellen].sort((x, y) => x.nr - y.nr);
    const teile = [];
    for (let i = 0; i < l.length; i++) {
      let j = i;
      while (j + 1 < l.length && l[j + 1].nr === l[j].nr + 1) j++;
      const t = (q) => datumKurz(q.datum).slice(0, 6);
      teile.push(j > i ? `S${l[i].nr}–S${l[j].nr} (${t(l[i])}–${t(l[j])})` : `S${l[i].nr} (${t(l[i])})`);
      i = j;
    }
    return teile.join(", ");
  }
  /**
   * Punkte eines Abschnitts, wie sie angezeigt werden (Karte, PDF, Text): Fehlt die Empfehlung, sagt das der Abschnitt
   * „Empfehlung“ selbst – nicht noch einmal unter „Offene Punkte“.
   */
  const punkteZumZeigen = (a) => (a.id === "offen" ? a.punkte.filter((p) => p.art !== "empfehlung") : a.punkte);
  /**
   * v2.11: Text für einen leeren Abschnitt. Gibt es am Beginn bzw. zuletzt Messwerte, wäre „Nichts notiert“ falsch – sie stehen
   * nur an anderer Stelle (Therapieverlauf).
   */
  function leerText(b, a) {
    const nr = a.id === "ausgangsbefund" ? 1 : a.id === "aktueller_stand" ? b.anzahl : 0;
    const gemessen = nr && (b.messwerte || []).some((m) => m.werte.some((w) => w.nr === nr));
    return gemessen ? "Messwerte siehe Therapieverlauf, sonst nichts notiert" : "Nichts notiert";
  }
  const punktText = (p) => (p.patient ? `„${p.text}“ (Angabe Patient)` : p.text);

  function berichtAlsTextV3(b) {
    const v = b.verordnung;
    const zeilen = [`${b.titel || BERICHT_TITEL} · ${b.kuerzel || ""}`];
    zeilen.push(`${(b.praxis && b.praxis.name) || PRAXIS_KOPF.name}${b.therapeut ? ` · Therapeut/in: ${b.therapeut}` : ""} · Berichtsdatum ${datumKurz(b.erstellt_am)}`);
    if (b.patient) zeilen.push(`Patient: ${b.patient.name}${b.patient.geburtsdatum ? `, geb. ${datumDeutsch(b.patient.geburtsdatum)}` : ""}`);
    zeilen.push(v && v.diagnose ? `Diagnose laut Rezept: ${v.diagnose}${v.icd10 && v.icd10.length ? ` (${v.icd10.join(", ")})` : ""}` : "Diagnose laut Rezept: fehlt");
    zeilen.push(`Behandlung: ${b.anzahl === 1 ? "1 Sitzung" : `${b.anzahl} Sitzungen`}, ${datumKurz(b.von)}–${datumKurz(b.bis)}`);
    for (const r of b.rezepte || []) zeilen.push(`- Rezept vom ${r.rezeptdatum ? datumDeutsch(r.rezeptdatum) : "?"}: ${[r.heilmittel, r.anzahl ? `${r.anzahl} Einheiten` : "", r.frequenz].filter(Boolean).join(", ") || "–"} · ${r.sitzungen.length ? `Sitzungen ${bereiche(r.sitzungen)}${r.anzahl ? ` (${r.sitzungen.length} von ${r.anzahl})` : ""}` : "noch keine Sitzung"}`);
    if ((b.ohne_rezept || []).length) zeilen.push(`- ohne Rezept: Sitzungen ${bereiche(b.ohne_rezept)}`);
    for (const a of b.abschnitte || []) {
      const punkte = punkteZumZeigen(a);
      if (a.id === "offen" && !punkte.length) continue;
      zeilen.push("", a.titel);
      if (a.id === "verlauf" && (b.messwerte || []).length) for (const m of b.messwerte) zeilen.push(`- ${messwertZeile(m)}`);
      if (!punkte.length && !(a.id === "verlauf" && (b.messwerte || []).length)) zeilen.push(a.id === "empfehlung" ? `- ${OHNE_EMPFEHLUNG}` : `- ${leerText(b, a)}`);
      for (const p of punkte) zeilen.push(`- ${punktText(p)}`);
    }
    const belege = belegeListe(b);
    if (belege.length) {
      zeilen.push("", "Belege (S = Sitzung, älteste zuerst)");
      for (const x of belege) zeilen.push(`- ${x.abschnitt}: ${x.text.slice(0, 60)}${x.text.length > 60 ? "…" : ""} – ${quellenText(x.quellen)}`);
    }
    zeilen.push("", "Testversion – Testdaten · KI-Entwurf, fachlich zu prüfen");
    return zeilen.join("\n");
  }

  /** Format 2 (v2.6–v2.9) – Berichte in alten Gesprächen. */
  function berichtAlsTextV2(b) {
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
  /** Bericht als Text (Kopieren) – ein Format für alle Krankheitsbilder. */
  function berichtAlsText(b) { return b && b.format === 3 ? berichtAlsTextV3(b) : berichtAlsTextV2(b || {}); }

  return {
    STAMMFELDER, PFLICHT, REZEPT_FELDER, BERICHT_ABSCHNITTE, BERICHT_TITEL,
    heuteIso, datumLesen, datumDeutsch, telefonPruefen, stammdatenPruefen, pflichtfelderFehlen, adresseVollstaendig,
    hatStammdaten, anzeigeName, kennung, adresseText, kuerzelVorschlag,
    rezeptdatumPruefen, rezeptNormalisieren, verordnungPruefen, rezeptAuswerten,
    schluessel, abstand, datumAehnlich, zuordnen,
    kernzeile, verlaufVerdichten, OHNE_DIKTAT, verlaufHinweis,
    verordnungKurz, berichtBauen, demoBerichtInhalt, berichtAlsText, datumKurz,
    PRAXIS_KOPF, OHNE_EMPFEHLUNG, bereiche, quellenText, sitzungenZuRezepten, messwerteBauen, demoMesswerte, messwertZeile, belegeListe, istPatientenZitat, punkteZumZeigen, leerText, punktText, wertMitEinheit,
  };
});
