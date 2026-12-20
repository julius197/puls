/* Puls – THEDEX-Austausch mit THEORG (Prototyp, Nacht 20.12.2026; hinter dem Schalter `thedex` in config.js, aus).
   Grundlage: „THEDEX – Informationen für Entwickler“, Version 2.1, Stand 15.01.2015 (SOVDWAER GmbH, öffentlich auf
   sovdwaer.de). Was dort steht, ist hier mit „Spec“ markiert; alles andere ist eine ANNAHME und mit „Annahme“ markiert
   (Liste: THEDEX-ERKLAERUNG.md).
   - Spec: Eine Nachricht = eine Textdatei mit Endung .TDX, Abschnitte in [eckigen Klammern], darunter Schlüssel=Wert, Groß-
     und Kleinschreibung egal. Pflicht-Abschnitte [THEDEX] [Sender] [Message] [Client]. Datum TTMMJJJJ, Uhrzeit SS:MM,
     Dezimalpunkt. Dateinamen 8+3. Zeichensatz ANSI (Windows) oder OEM (DOS), steht in MessageCodePageInformation.
   - Spec: Nachrichtentypen ClientNew, ClientChange ([Client] = bisher, [ClientNewData] = neu), ClientInfo, ClientDelete,
     ClientReport ([ReportData] mit Anhang-Datei), ClientCheckInOut.
   - Spec: THEDEX überträgt KEINE Rezeptdaten. Diagnose und Arzt gibt es nur im bilateralen Abschnitt [Cybex].
     Annahme: Rezeptdaten kämen in einem eigenen bilateralen Abschnitt [PULS] (müsste SOVDWAER vergeben und THEORG schreiben).
   Reine Funktionen ohne Browser-Abhängigkeit (wie praxislogik.js): dieselbe Datei für Oberfläche und Unit-Tests. */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === "object" && module.exports) module.exports = modul;
  else wurzel.PulsThedex = modul;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION_SPEC = "2.1";
  const MAX_BYTES = 256 * 1024; // Annahme: eine Nachricht ist klein (Stammdaten) – größer ist keine THEDEX-Nachricht
  const TYPEN = ["ClientNew", "ClientChange", "ClientInfo", "ClientDelete", "ClientReport", "ClientCheckInOut"];
  const PFLICHT_ABSCHNITTE = ["thedex", "sender", "message", "client"];
  const glatt = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : typeof v === "number" ? String(v) : "");

  // ------------------------------------------------------------------
  // Zeichensätze: ANSI = Windows-1252, OEM = Codepage 850 (Annahme: „OEM“ in Westeuropa = 850, nicht 437)
  // ------------------------------------------------------------------
  const CP1252_80 = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008DŽ\u008F\u0090‘’“”•–—˜™š›œ\u009DžŸ";
  const CP850_80 = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00AD±‗¾¶§÷¸°¨·¹³²■\u00A0";
  const OBEN = {
    ANSI: Array.from({ length: 128 }, (_, i) => (i < 32 ? CP1252_80[i] : String.fromCharCode(0x80 + i))),
    OEM: Array.from(CP850_80),
  };
  const RUECK = Object.fromEntries(Object.entries(OBEN).map(([cp, tab]) => [cp, new Map(tab.map((z, i) => [z, 0x80 + i]))]));
  /** Ersatz für Zeichen, die es im alten Zeichensatz nicht gibt (sonst „?“). */
  const ERSATZ = { "→": "->", "←": "<-", "≥": ">=", "≤": "<=", "≈": "~", "✓": "ok", "•": "-", "…": "...", "‑": "-", "\u2009": " ", "\u202F": " " };

  function dekodieren(bytes, cp = "ANSI") {
    const tab = OBEN[cp] || OBEN.ANSI;
    let s = "";
    for (const b of bytes) s += b < 0x80 ? String.fromCharCode(b) : tab[b - 0x80];
    return s;
  }
  function kodieren(text, cp = "ANSI") {
    const rueck = RUECK[cp] || RUECK.ANSI;
    const aus = [];
    for (const z0 of String(text).normalize("NFC")) {
      const zeichen = rueck.has(z0) || z0.charCodeAt(0) < 0x80 ? z0 : ERSATZ[z0] ?? (z0 === "–" || z0 === "—" ? "-" : "?");
      for (const z of zeichen) {
        const c = z.charCodeAt(0);
        aus.push(c < 0x80 ? c : rueck.get(z) ?? 0x3f);
      }
    }
    return Uint8Array.from(aus);
  }
  /** Gültiges UTF-8 mit Mehrbyte-Zeichen? (Annahme: kommt bei selbst gebauten Testdateien vor, nicht aus THEORG.) */
  function istUtf8(bytes) {
    let mehr = false;
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b < 0x80) continue;
      const n = b >= 0xf0 && b < 0xf5 ? 3 : b >= 0xe0 ? 2 : b >= 0xc2 && b < 0xe0 ? 1 : -1;
      if (n < 0 || i + n > bytes.length - 1) return false;
      for (let j = 1; j <= n; j++) if ((bytes[i + j] & 0xc0) !== 0x80) return false;
      i += n;
      mehr = true;
    }
    return mehr;
  }
  function utf8(bytes) {
    if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8").decode(bytes);
    return Buffer.from(bytes).toString("utf8"); // Node ohne TextDecoder (alt)
  }

  // ------------------------------------------------------------------
  // Lesen
  // ------------------------------------------------------------------
  /** INI-Text → { abschnitte: Map(name klein → { name, werte: Map(schluessel klein → wert) }), hinweise } */
  function iniLesen(text) {
    const abschnitte = new Map();
    const hinweise = [];
    let jetzt = null;
    let ohne = 0;
    String(text).replace(/^\uFEFF/, "").split(/\r\n|\r|\n/).forEach((roh) => {
      const zeile = roh.trim();
      if (!zeile || zeile.startsWith(";")) return; // Annahme: „;“ = Kommentar wie in Windows-INI
      const kopf = /^\[([^\]]{1,40})\]$/.exec(zeile);
      if (kopf) {
        const name = kopf[1].trim();
        const k = name.toLowerCase();
        if (abschnitte.has(k)) { hinweise.push(`Abschnitt [${name}] steht doppelt – der erste gilt.`); jetzt = { name, werte: new Map(), doppelt: true }; return; }
        jetzt = { name, werte: new Map() };
        abschnitte.set(k, jetzt);
        return;
      }
      const gleich = zeile.indexOf("=");
      if (!jetzt || gleich < 1) { ohne++; return; }
      const schluessel = zeile.slice(0, gleich).trim().toLowerCase();
      if (!jetzt.werte.has(schluessel)) jetzt.werte.set(schluessel, zeile.slice(gleich + 1).trim());
    });
    if (ohne) hinweise.push(`${ohne === 1 ? "Eine Zeile passt" : `${ohne} Zeilen passen`} nicht ins THEDEX-Format und ${ohne === 1 ? "wurde" : "wurden"} übersprungen.`);
    return { abschnitte, hinweise };
  }

  /** Spec: Datum „TTMMJJJJ“ → „JJJJ-MM-TT“. Annahme: „TT.MM.JJJJ“ wird geduldet (mit Hinweis). Leer → "", ungültig → null. */
  function datumAusThedex(s) {
    const t = glatt(s);
    if (!t) return "";
    const m = /^(\d{2})\.?(\d{2})\.?(\d{4})$/.exec(t);
    if (!m) return null;
    const [, tag, monat, jahr] = m;
    const d = new Date(Date.UTC(Number(jahr), Number(monat) - 1, Number(tag)));
    if (d.getUTCFullYear() !== Number(jahr) || d.getUTCMonth() !== Number(monat) - 1 || d.getUTCDate() !== Number(tag)) return null;
    return `${jahr}-${monat}-${tag}`;
  }
  const datumNachThedex = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? `${iso.slice(8, 10)}${iso.slice(5, 7)}${iso.slice(0, 4)}` : "");

  /** [Client] bzw. [ClientNewData] → Puls-Felder (Spec-Schlüssel; „CTelephon“ steht so in den Beispielen der Spec). */
  function personAus(abschnitt) {
    if (!abschnitt) return null;
    const w = (k) => glatt(abschnitt.werte.get(k.toLowerCase()) || "");
    const geb = datumAusThedex(w("CBirthday"));
    const geschlecht = { W: "w", F: "w", M: "m" }[w("CSex").toUpperCase()] || ""; // Spec: W/M – das Beispiel nutzt „F“
    const ud = Number.parseInt(w("UserDefined"), 10);
    const zusatz = Number.isInteger(ud) && ud > 0 ? Array.from({ length: Math.min(ud, 20) }, (_, i) => w(`UserDefined${i + 1}`)).filter(Boolean) : [];
    return {
      vorname: w("CFirstName"), nachname: w("CLastName"), titel: w("CTitle"), geburtsdatum: geb || "", geburtsdatumUngueltig: geb === null ? w("CBirthday") : "",
      geschlecht, strasse: w("CStreet"), plz: w("CZip"), ort: w("CTown"),
      telefon: w("CTelephone") || w("CTelephon"), mobil: w("CellularPhone"), email: w("eMail"),
      theorgNr: w("CSenderInternalIdentification"), externeId: w("CExternalIdentification"),
      kasseIk: w("InsuranceID"), versichertenNr: w("InsuranceClientID"), status: w("InsuranceStatus"), zusatz,
    };
  }

  /** Annahme: Rezeptdaten im bilateralen Abschnitt [PULS]; sonst das, was [Cybex] laut Spec hat (Diagnose, Arzt). */
  function verordnungAus(abschnitte) {
    const p = abschnitte.get("puls");
    if (p) {
      const w = (k) => glatt(p.werte.get(k.toLowerCase()) || "");
      const ja = (k) => (/^(1|j|ja|true|y|yes)$/i.test(w(k)) ? true : /^(0|n|nein|false|no)$/i.test(w(k)) ? false : null);
      const rd = datumAusThedex(w("PrescriptionDate"));
      return {
        quelle: "PULS",
        werte: { rezeptdatum: rd || "", diagnose: w("Diagnosis"), icd10: w("ICD10"), diagnosegruppe: w("DiagnosisGroup"), leitsymptomatik: w("LeadingSymptoms"), heilmittel: w("Remedy"), anzahl: w("Units"), frequenz: w("Frequency"), arzt: w("Physician"), dringlich: ja("Urgent"), hausbesuch: ja("HomeVisit"), therapiebericht: ja("TherapyReport") },
        ungueltig: rd === null ? ["rezeptdatum"] : [],
      };
    }
    const c = abschnitte.get("cybex");
    if (c && (c.werte.get("diagnosis") || c.werte.get("referphys"))) {
      return { quelle: "Cybex", werte: { diagnose: glatt(c.werte.get("diagnosis") || ""), arzt: glatt(c.werte.get("referphys") || "") }, ungueltig: [] };
    }
    return null;
  }

  /**
   * Eine THEDEX-Datei lesen. bytes = Uint8Array (oder Text). Ergebnis:
   * { ok, fehler: [Satz], hinweise: [Satz], typ, version, zeichensatz, sender: { id, beschreibung, version },
   *   datum (ISO), zeit, person, neu (nur ClientChange), aenderungen [{ feld, titel, alt, neu }], verordnung, bericht }
   * ok = false heißt: nichts übernehmen (die Oberfläche zeigt den ersten Fehler).
   */
  function nachrichtLesen(eingabe, { dateiname = "" } = {}) {
    const fehler = [];
    const hinweise = [];
    let text;
    let zeichensatz = "ANSI";
    if (typeof eingabe === "string") text = eingabe;
    else {
      const bytes = eingabe instanceof Uint8Array ? eingabe : new Uint8Array(eingabe || []);
      if (!bytes.length) return { ok: false, fehler: ["Die Datei ist leer."], hinweise };
      if (bytes.length > MAX_BYTES) return { ok: false, fehler: ["Die Datei ist zu groß für eine THEDEX-Nachricht."], hinweise };
      if (bytes.includes(0)) return { ok: false, fehler: ["Das ist keine THEDEX-Datei (keine Textdatei)."], hinweise };
      // Zeichensatz steht in der Datei selbst – erst nur ASCII lesen, um ihn zu finden
      const vorab = /messagecodepageinformation\s*=\s*([a-z]+)/i.exec(dekodieren(bytes, "ANSI"));
      zeichensatz = vorab && vorab[1].toUpperCase() === "OEM" ? "OEM" : "ANSI";
      if (istUtf8(bytes)) {
        text = utf8(bytes);
        zeichensatz = "UTF-8";
        hinweise.push("Die Datei ist UTF-8 – THEDEX erwartet ANSI oder OEM. Umlaute bitte prüfen.");
      } else text = dekodieren(bytes, zeichensatz);
    }
    if (dateiname && !/\.tdx$/i.test(dateiname)) hinweise.push(`„${dateiname}“ endet nicht auf .TDX – THEDEX-Nachrichten tun das.`);
    const { abschnitte, hinweise: iniHinweise } = iniLesen(text);
    hinweise.push(...iniHinweise);
    const fehlend = PFLICHT_ABSCHNITTE.filter((a) => !abschnitte.has(a));
    if (fehlend.length === PFLICHT_ABSCHNITTE.length) return { ok: false, fehler: ["Das ist keine THEDEX-Datei (es fehlen [THEDEX], [Sender], [Message] und [Client])."], hinweise };
    if (fehlend.length) fehler.push(`In der Datei fehlt ${fehlend.map((a) => `[${a === "thedex" ? "THEDEX" : a[0].toUpperCase() + a.slice(1)}]`).join(" und ")} – das verlangt THEDEX.`);
    const wert = (a, k) => glatt((abschnitte.get(a) && abschnitte.get(a).werte.get(k.toLowerCase())) || "");
    const version = wert("thedex", "ThedexVersionNumber");
    if (version && !/^\d+\.\d+$/.test(version)) hinweise.push(`Unbekannte THEDEX-Version „${version}“.`);
    else if (version && Number(version) > Number(VERSION_SPEC)) hinweise.push(`THEDEX-Version ${version} ist neuer als die bekannte ${VERSION_SPEC} – Felder können fehlen oder neu sein.`);
    const typRoh = wert("message", "MessageType");
    const typ = TYPEN.find((t) => t.toLowerCase() === typRoh.toLowerCase()) || "";
    if (!typ) fehler.push(typRoh ? `Unbekannter Nachrichtentyp „${typRoh}“.` : "Der Nachrichtentyp (MessageType) fehlt.");
    const datumRoh = wert("message", "MessageDate");
    const datum = datumAusThedex(datumRoh);
    if (datum === null) hinweise.push(`Datum der Nachricht „${datumRoh}“ ist kein TTMMJJJJ.`);
    const person = personAus(abschnitte.get("client"));
    if (person) {
      if (person.geburtsdatumUngueltig) fehler.push(`Geburtsdatum „${person.geburtsdatumUngueltig}“ ist kein gültiges Datum (THEDEX: TTMMJJJJ).`);
      else if (!person.vorname || !person.nachname || !person.geburtsdatum) {
        fehler.push(person.externeId && !person.nachname
          ? "Die Person hat nur eine Nummer, keinen Namen und kein Geburtsdatum – ohne die wird nichts zugeordnet."
          : "Vorname, Nachname und Geburtsdatum müssen in der Datei stehen – ohne sie wird nichts zugeordnet.");
      }
    }
    let neu = null;
    const aenderungen = [];
    if (typ === "ClientChange") {
      neu = personAus(abschnitte.get("clientnewdata"));
      if (!neu) hinweise.push("ClientChange ohne [ClientNewData] – es gibt nichts zu ändern.");
      else if (person) {
        for (const [feld, titel] of [["vorname", "Vorname"], ["nachname", "Nachname"], ["geburtsdatum", "Geburtsdatum"], ["strasse", "Straße"], ["plz", "PLZ"], ["ort", "Ort"], ["telefon", "Telefon"]]) {
          const a = person[feld] || (feld === "telefon" ? person.mobil : "");
          const n = neu[feld] || (feld === "telefon" ? neu.mobil : "");
          if (n && n !== a) aenderungen.push({ feld, titel, alt: a, neu: n });
        }
      }
    }
    const verordnung = verordnungAus(abschnitte);
    if (verordnung && verordnung.ungueltig.length) hinweise.push("Das Rezeptdatum in [PULS] ist kein TTMMJJJJ.");
    let bericht = null;
    if (abschnitte.has("reportdata")) {
      bericht = { datum: datumAusThedex(wert("reportdata", "ReportDate")) || "", beschreibung: wert("reportdata", "ReportDescription"), therapeut: wert("reportdata", "ReportTherapist"), typ: wert("reportdata", "ReportType").toUpperCase(), datei: wert("reportdata", "ReportFile") };
    }
    return {
      ok: !fehler.length,
      fehler,
      hinweise,
      typ,
      version,
      zeichensatz,
      sender: { id: wert("sender", "SenderIdentification"), beschreibung: wert("sender", "SenderDescription"), version: wert("sender", "SenderSoftwareVersionInformation") },
      datum: datum || "",
      zeit: /^\d{2}:\d{2}$/.test(wert("message", "MessageTime")) ? wert("message", "MessageTime") : "",
      person,
      neu,
      aenderungen,
      verordnung,
      bericht,
    };
  }

  /**
   * Was macht Puls mit dieser Nachricht? (für die Karte) – nie still:
   * - ClientNew/ClientInfo/ClientChange → Karte mit Feldern und Zuordnung wie beim Rezept-Foto
   * - ClientDelete → nur ein Hinweis: Puls löscht nie, weil eine andere Software es meldet
   * - ClientReport/ClientCheckInOut → nur ein Hinweis (Prototyp: Anhänge und Check-ins übernimmt Puls nicht)
   */
  function wasTun(n) {
    if (!n || !n.ok) return "fehler";
    if (["ClientNew", "ClientInfo", "ClientChange"].includes(n.typ)) return "karte";
    if (n.typ === "ClientDelete") return "loeschen";
    return "hinweis";
  }

  /** Nachricht → Rohwerte für praxislogik.rezeptAuswerten (dieselbe Prüfung und Zuordnung wie beim Foto). */
  function rezeptRoh(n) {
    const p = (n.typ === "ClientChange" && n.neu) ? n.neu : n.person || {};
    const v = (n.verordnung && n.verordnung.werte) || {};
    return { vorname: p.vorname, nachname: p.nachname, geburtsdatum: p.geburtsdatum, strasse: p.strasse, plz: p.plz, ort: p.ort, ...v };
  }
  const TYP_TEXT = { ClientNew: "neue Person", ClientInfo: "Personendaten", ClientChange: "geänderte Personendaten", ClientDelete: "Person gelöscht", ClientReport: "Bericht", ClientCheckInOut: "Check-in/-out" };

  // ------------------------------------------------------------------
  // Schreiben (Export an THEORG)
  // ------------------------------------------------------------------
  /** Uhrzeit und Datum in Berlin: { datum: TTMMJJJJ, zeit: SS:MM } */
  function berlin(jetzt) {
    const t = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(jetzt));
    const w = Object.fromEntries(t.map((x) => [x.type, x.value]));
    return { datum: `${w.day}${w.month}${w.year}`, zeit: `${w.hour}:${w.minute}`, iso: `${w.year}-${w.month}-${w.day}` };
  }
  /** Ein Wert in einer Zeile: keine Zeilenumbrüche, kein „[“ am Anfang (sonst läse es sich wie ein Abschnitt). */
  const zeilenWert = (v) => glatt(String(v ?? "")).replace(/^\[/, "(");
  /** Provider-Kennung (Spec: höchstens 8 Zeichen, = Ordnername). */
  const providerKennung = (name) => (glatt(name).toUpperCase().normalize("NFD").replace(/[^A-Z0-9]/g, "").slice(0, 8) || "PULS");
  /** Spec: Dateinamen 8+3 und nie doppelt – Annahme: „P“ + 7 Zeichen aus Zeit und Zähler (36er-System). */
  function dateiStamm(jetzt, zaehler = 0) {
    const s = (Math.floor(new Date(jetzt).getTime() / 1000) * 37 + (zaehler % 37)).toString(36).toUpperCase();
    return `P${s.slice(-7).padStart(7, "0")}`;
  }

  /**
   * Nachricht schreiben. abschnitte = [[Name, [[Schlüssel, Wert], …]], …]. Zeilenende CRLF (Annahme: Windows-INI).
   */
  function iniSchreiben(abschnitte) {
    return `${abschnitte.map(([name, werte]) => [`[${name}]`, ...werte.map(([k, v]) => `${k}=${zeilenWert(v)}`)].join("\r\n")).join("\r\n")}\r\n`;
  }
  function kopfAbschnitte({ typ, sender, jetzt }) {
    const z = berlin(jetzt);
    const id = providerKennung(sender && sender.id);
    return [
      ["THEDEX", [["ThedexVersionNumber", VERSION_SPEC]]],
      ["Sender", [
        ["SenderIdentification", id],
        ["SenderVerification", (sender && sender.pruefnummer) || "0000"], // Annahme: vergibt SOVDWAER (kostenlos) – „0000“ ist ein Platzhalter
        ["SenderDescription", (sender && sender.beschreibung) || id],
        ["SenderSoftwareVersionInformation", (sender && sender.version) || ""],
        ["SenderLanIdentification", id],
      ]],
      ["Message", [["MessageType", typ], ["MessageCountryInformation", "049"], ["MessageCodePageInformation", "ANSI"], ["MessageDate", z.datum], ["MessageTime", z.zeit]]],
    ];
  }
  /** [Client] aus einem Puls-Patienten. CSenderInternalIdentification = Kürzel (Spec: THEORG wertet es beim Einlesen nicht aus). */
  function clientAbschnitt(p) {
    return ["Client", [
      ["CSenderInternalIdentification", p.kuerzel || ""], ["CExternalIdentification", ""], ["CTitle", ""],
      ["CLastName", p.nachname || ""], ["CFirstName", p.vorname || ""], ["CBirthday", datumNachThedex(p.geburtsdatum)], ["CSex", ""],
      ["CStreet", p.strasse || ""], ["CZip", p.plz || ""], ["CTown", p.ort || ""], ["CTelephone", p.telefon || ""],
    ]];
  }

  /** Kann dieser Patient nach THEORG? Spec: Vorname, Nachname und Geburtsdatum sind Pflicht (oder eine gemeinsame Nummer). */
  function exportFehlt(p) {
    const fehlt = [];
    if (!glatt(p && p.vorname)) fehlt.push("Vorname");
    if (!glatt(p && p.nachname)) fehlt.push("Nachname");
    if (!/^\d{4}-\d{2}-\d{2}$/.test((p && p.geburtsdatum) || "")) fehlt.push("Geburtsdatum");
    return fehlt;
  }

  /**
   * ClientReport mit Anhang (Spec 2.5 [ReportData]). anhang = { bytes, typ: "PDF"|"TXT" }, beschreibung = Titel in THEORG.
   * Ergebnis: { tdx: { name, bytes }, anhang: { name, bytes }, stamm }
   */
  function berichtNachricht({ patient, anhang, beschreibung, therapeut = "", sender, jetzt = Date.now(), zaehler = 0 }) {
    const fehlt = exportFehlt(patient);
    if (fehlt.length) throw new Error(`Für THEORG fehlt noch: ${fehlt.join(", ")} – bitte in der Akte ergänzen.`);
    const stamm = dateiStamm(jetzt, zaehler);
    const endung = anhang.typ === "TXT" ? "TXT" : "PDF";
    const z = berlin(jetzt);
    const text = iniSchreiben([
      ...kopfAbschnitte({ typ: "ClientReport", sender, jetzt }),
      clientAbschnitt(patient),
      ["ReportData", [["ReportDate", z.datum], ["ReportTime", z.zeit], ["ReportDescription", String(beschreibung || "").slice(0, 120)], ["ReportTherapist", therapeut], ["ReportType", endung], ["ReportFile", `${stamm}.${endung}`]]],
    ]);
    return { stamm, tdx: { name: `${stamm}.TDX`, bytes: kodieren(text, "ANSI") }, anhang: { name: `${stamm}.${endung}`, bytes: anhang.bytes } };
  }

  const ABSCHNITTE = [["befund", "Befund"], ["massnahmen", "Maßnahmen"], ["verlauf", "Verlauf"], ["hausaufgaben", "Hausaufgaben"]];
  /**
   * Sitzungsdokumentation als Text (Anhang TXT, ANSI, CRLF). notizen = zeitlich aufsteigend wie im Bericht (Sitzung 1 = älteste).
   * Offene „Bitte prüfen“-Punkte stehen dabei – THEORG soll nichts Ungeprüftes als geprüft sehen.
   */
  function sitzungenText({ patient, notizen, praxis = "", jetzt = Date.now(), datumText = (iso) => iso }) {
    const z = berlin(jetzt);
    const zeilen = [
      `Sitzungsdokumentation ${[patient.vorname, patient.nachname].filter(Boolean).join(" ")} (geb. ${datumText(patient.geburtsdatum)})`,
      `${praxis ? `${praxis} · ` : ""}${notizen.length === 1 ? "1 Sitzung" : `${notizen.length} Sitzungen`} · erstellt am ${z.datum.slice(0, 2)}.${z.datum.slice(2, 4)}.${z.datum.slice(4)} ${z.zeit}`,
      "",
    ];
    notizen.forEach((n, i) => {
      const s = n.strukturiert || {};
      zeilen.push(`Sitzung ${i + 1} · ${datumText(n.erstellt_am)}`);
      for (const [k, titel] of ABSCHNITTE) {
        const punkte = (Array.isArray(s[k]) ? s[k] : []).map(glatt).filter(Boolean);
        if (punkte.length) zeilen.push(`  ${titel}:`, ...punkte.map((p) => `  - ${p}`));
      }
      const offen = (Array.isArray(s.pruefung) ? s.pruefung.filter((x) => x && !x.erledigt).map((x) => x.punkt) : Array.isArray(s.unklar) ? s.unklar : []).map(glatt).filter(Boolean);
      if (offen.length) zeilen.push("  Noch zu prüfen:", ...offen.map((p) => `  - ${p}`));
      zeilen.push("");
    });
    zeilen.push("Testversion – nur Testdaten. KI-gestützte Dokumentation, von der Therapeutin/dem Therapeuten geprüft.");
    return zeilen.join("\r\n");
  }

  // ------------------------------------------------------------------
  // ZIP (ohne Kompression) – damit TDX und Anhang als ein Download kommen
  // ------------------------------------------------------------------
  const CRC_TAB = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC_TAB[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  /** dateien = [{ name (ASCII), bytes }] → Uint8Array (ZIP, „stored“). */
  function zip(dateien, jetzt = Date.now()) {
    const d = new Date(jetzt);
    const dosZeit = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dosDatum = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const teile = [];
    const zentral = [];
    let pos = 0;
    const u16 = (v) => [v & 0xff, (v >>> 8) & 0xff];
    const u32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
    for (const f of dateien) {
      const name = Uint8Array.from(Array.from(f.name, (z) => z.charCodeAt(0) & 0x7f));
      const crc = crc32(f.bytes);
      const lokal = Uint8Array.from([...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(dosZeit), ...u16(dosDatum), ...u32(crc), ...u32(f.bytes.length), ...u32(f.bytes.length), ...u16(name.length), ...u16(0)]);
      teile.push(lokal, name, f.bytes);
      zentral.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(dosZeit), ...u16(dosDatum), ...u32(crc), ...u32(f.bytes.length), ...u32(f.bytes.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(pos)]), name);
      pos += lokal.length + name.length + f.bytes.length;
    }
    const groesse = zentral.reduce((s, x) => s + x.length, 0);
    const ende = Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(dateien.length), ...u16(dateien.length), ...u32(groesse), ...u32(pos), ...u16(0)]);
    const alle = [...teile, ...zentral, ende];
    const aus = new Uint8Array(alle.reduce((s, x) => s + x.length, 0));
    let o = 0;
    for (const x of alle) { aus.set(x, o); o += x.length; }
    return aus;
  }

  /** Beipackzettel im ZIP (Annahme: Anhang zuerst ablegen, dann die .TDX – sonst sucht THEORG die Datei vielleicht vergeblich). */
  function liesMich({ provider = "THEORG", name = "der Behandlungsnotiz-App" } = {}) {
    return kodieren([
      `THEDEX-Paket aus ${name} (Prototyp, nur Testdaten)`,
      "",
      `1. Die Anhang-Datei (.PDF oder .TXT) in den Empfangsordner von THEORG legen, z. B. G:\\THEDEX\\${provider}\\`,
      "2. Danach die .TDX-Datei in denselben Ordner legen.",
      "THEORG liest die Nachricht, legt den Bericht beim Patienten ab und löscht die .TDX (THEDEX-Regel).",
      "",
      "Ob THEORG den Bericht in die E-Akte übernimmt, hängt vom THEORG-Modul und der Einstellung ab – siehe THEDEX-ERKLAERUNG.md.",
    ].join("\r\n"), "ANSI");
  }

  /** Testdatei mit erfundenen Personen (nur für Demo und Tests). */
  function beispielDatei({ typ = "ClientNew", person, neu = null, verordnung = null, jetzt = Date.now(), sender = { id: "THEORG", beschreibung: "Theorg Praxis-Management (Testdatei)", version: "11.58" } }) {
    const abschnitte = [...kopfAbschnitte({ typ, sender, jetzt }), clientAbschnitt(person)];
    if (neu) abschnitte.push(["ClientNewData", clientAbschnitt(neu)[1]]);
    if (verordnung) {
      abschnitte.push(["PULS", [
        ["PrescriptionDate", datumNachThedex(verordnung.rezeptdatum)], ["Diagnosis", verordnung.diagnose || ""], ["ICD10", (verordnung.icd10 || []).join(",")],
        ["Remedy", verordnung.heilmittel || ""], ["Units", verordnung.anzahl || ""], ["Frequency", verordnung.frequenz || ""], ["Physician", verordnung.arzt || ""],
        ["Urgent", verordnung.dringlich ? "1" : "0"], ["TherapyReport", verordnung.therapiebericht ? "1" : "0"],
      ]]);
    }
    return kodieren(iniSchreiben(abschnitte), "ANSI");
  }

  return {
    VERSION_SPEC, TYPEN, TYP_TEXT, MAX_BYTES,
    dekodieren, kodieren, iniLesen, iniSchreiben, datumAusThedex, datumNachThedex,
    nachrichtLesen, wasTun, rezeptRoh, exportFehlt, providerKennung, dateiStamm,
    berichtNachricht, sitzungenText, zip, crc32, liesMich, beispielDatei, berlin,
  };
});
