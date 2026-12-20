// v2.11 (Prototyp, Nacht 20.12.2026, live aus): eigene Zugänge pro Person.
// Jede Person hat einen eigenen Code (8 Ziffern), den Puls einmal anzeigt und nie speichert – gespeichert wird nur ein
// Prüfwert (HMAC-SHA-256 mit einem Geheimnis, das nur der Worker kennt). Der Code kommt wie der gemeinsame Code in der
// Kopfzeile X-Puls-Zugang; der Worker erkennt daran, wer es ist („angemeldet als …“, „geändert von …“).
// Der Inhaber (Rolle „inhaber“) legt Zugänge an, sperrt sie und gibt neue Codes aus. Solange es keinen Inhaber gibt,
// darf das der gemeinsame Code (Ersteinrichtung) – danach nicht mehr.
// Ein Speicher mit derselben Schnittstelle gibt es für Supabase und für den Arbeitsspeicher (Tests, lokal).

export const ZUGANG_ROLLEN = ["inhaber", "team"];
export const ROLLEN_TEXT = { inhaber: "Inhaber", team: "Team" };
export const MAX_ZUGAENGE = 50;
export const CODE_STELLEN = 8;
const NAME_MIN = 2;
const NAME_MAX = 40;
const ZUGANG_SPALTEN = "id,name,rolle,erstellt_am,erstellt_von,gesperrt_am,letzte_anmeldung";
const NAME_INDEX = "zugaenge_name_eindeutig";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ZugangFehler extends Error {
  constructor(status, meldung) {
    super(meldung);
    this.status = status;
  }
}

/** Das Geheimnis für die Prüfwerte: eigenes Secret, sonst der gemeinsame Zugangscode (siehe Nachtbericht). */
export function zugangGeheimnis(env, gemeinsamerCode) {
  return String(env.PULS_ZUGANG_GEHEIMNIS || gemeinsamerCode || "");
}

/** Eingabe → nur Ziffern (Leerzeichen und Striche, wie man den Code abschreibt, fallen weg); sonst "". */
export function codeNormal(eingabe) {
  const s = String(eingabe || "").replace(/[\s\u00a0-]/g, "");
  return new RegExp(`^[0-9]{${CODE_STELLEN}}$`).test(s) ? s : "";
}

/** Neuer Code: 8 zufällige Ziffern (crypto), ohne führende Null, damit er beim Abschreiben nicht schrumpft. */
export function codeErzeugen() {
  const zahl = new Uint32Array(1);
  let wert;
  do {
    crypto.getRandomValues(zahl);
    wert = zahl[0];
  } while (wert >= 4_290_000_000); // gleich verteilt über 90 000 000 Werte
  return String(10_000_000 + (wert % 90_000_000));
}

/** Zum Ansehen: „4829 1307“. */
export const codeAnzeige = (code) => `${code.slice(0, 4)} ${code.slice(4)}`;

/** Prüfwert eines (normalisierten) Codes. */
export async function codePruefwert(code, geheimnis) {
  if (!geheimnis) throw new ZugangFehler(503, "Für eigene Zugänge fehlt auf dem Server das Geheimnis.");
  const schluessel = await crypto.subtle.importKey("raw", new TextEncoder().encode(`puls-zugang:${geheimnis}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", schluessel, new TextEncoder().encode(code)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Name prüfen: 2–40 Zeichen, eine Zeile, keine spitzen Klammern. */
export function nameSauber(name) {
  if (typeof name !== "string") throw new ZugangFehler(400, "Bitte einen Namen eingeben.");
  const n = name.normalize("NFC").replace(/\s+/g, " ").trim();
  if (n.length < NAME_MIN) throw new ZugangFehler(400, "Der Name ist zu kurz (mindestens 2 Zeichen).");
  if (n.length > NAME_MAX) throw new ZugangFehler(400, `Der Name ist zu lang (höchstens ${NAME_MAX} Zeichen).`);
  if (/[<>\p{Cc}]/u.test(n)) throw new ZugangFehler(400, "Im Namen sind < und > nicht erlaubt.");
  return n;
}

export function rolleSauber(rolle) {
  if (!ZUGANG_ROLLEN.includes(rolle)) throw new ZugangFehler(400, "Bitte „Inhaber“ oder „Team“ wählen.");
  return rolle;
}

/** Was die Oberfläche über einen Zugang erfährt (nie den Prüfwert). */
export function zugangOeffentlich(z) {
  return {
    id: z.id,
    name: z.name,
    rolle: z.rolle,
    gesperrt: Boolean(z.gesperrt_am),
    gesperrt_am: z.gesperrt_am || null,
    erstellt_am: z.erstellt_am || null,
    erstellt_von: z.erstellt_von || null,
    letzte_anmeldung: z.letzte_anmeldung || null,
  };
}

const aktiveInhaber = (liste) => liste.filter((z) => z.rolle === "inhaber" && !z.gesperrt_am);

/**
 * Routen /api/ich und /api/zugaenge… (nur wenn eigene Zugänge an sind). wer = { art: "gemeinsam" } | { art: "person", … }.
 * Ergebnis: { status, daten }.
 */
export async function zugaengeRoute(zugaenge, { pfad, methode, daten = {}, wer, geheimnis, jetzt = () => new Date(), gemeinsamAn = true }) {
  const liste = await zugaenge.liste();
  const ersteinrichtung = aktiveInhaber(liste).length === 0;
  const darfVerwalten = wer.art === "person" ? wer.rolle === "inhaber" : ersteinrichtung;

  if (pfad === "/api/ich") {
    return {
      status: 200,
      daten: {
        person: wer.art === "person" ? { id: wer.id, name: wer.name, rolle: wer.rolle } : null,
        darfVerwalten,
        ersteinrichtung,
        gemeinsamAn,
        anzahl: liste.filter((z) => !z.gesperrt_am).length,
      },
    };
  }
  if (!darfVerwalten) {
    throw new ZugangFehler(403, wer.art === "person" ? "Zugänge verwaltet nur der Inhaber." : "Zugänge verwaltet nur der Inhaber – bitte mit dem eigenen Code anmelden.");
  }
  const von = wer.art === "person" ? wer.name : null;

  if (pfad === "/api/zugaenge" && methode === "GET") {
    return { status: 200, daten: { zugaenge: liste.map(zugangOeffentlich).sort((a, b) => Number(a.gesperrt) - Number(b.gesperrt) || (a.rolle === b.rolle ? a.name.localeCompare(b.name, "de") : a.rolle === "inhaber" ? -1 : 1)) } };
  }
  if (pfad === "/api/zugaenge" && methode === "POST") {
    const name = nameSauber(daten.name);
    // Ersteinrichtung: der erste Zugang ist der des Inhabers – sonst könnte sich niemand mehr um die Zugänge kümmern
    const rolle = ersteinrichtung && wer.art !== "person" ? "inhaber" : rolleSauber(daten.rolle);
    if (liste.length >= MAX_ZUGAENGE) throw new ZugangFehler(409, `Mehr als ${MAX_ZUGAENGE} Zugänge gehen im Prototyp nicht.`);
    if (liste.some((z) => z.name.toLowerCase() === name.toLowerCase())) throw new ZugangFehler(409, `„${name}“ hat schon einen Zugang. Bitte einen anderen Namen nehmen (z. B. mit Anfangsbuchstaben des Nachnamens).`);
    const { code, zugang } = await mitNeuemCode((pruefwert) => zugaenge.anlegen({ name, rolle, code_pruefwert: pruefwert, erstellt_von: von }), geheimnis);
    return { status: 201, daten: { zugang: zugangOeffentlich(zugang), code: codeAnzeige(code) } };
  }

  const id = pfad.split("/").pop();
  if (!UUID.test(id)) throw new ZugangFehler(400, "Ungültiger Zugang.");
  const alt = liste.find((z) => z.id === id);
  if (!alt) throw new ZugangFehler(404, "Diesen Zugang gibt es nicht.");
  const istSelbst = wer.art === "person" && wer.id === id;

  if (daten.neuerCode === true) {
    if (alt.gesperrt_am) throw new ZugangFehler(409, "Der Zugang ist gesperrt. Erst entsperren, dann einen neuen Code ausgeben.");
    const { code, zugang } = await mitNeuemCode((pruefwert) => zugaenge.aendern(id, { code_pruefwert: pruefwert }), geheimnis);
    return { status: 200, daten: { zugang: zugangOeffentlich(zugang), code: codeAnzeige(code) } };
  }
  if (typeof daten.gesperrt === "boolean") {
    if (daten.gesperrt && istSelbst) throw new ZugangFehler(409, "Den eigenen Zugang kannst du nicht sperren.");
    if (daten.gesperrt && alt.rolle === "inhaber" && !alt.gesperrt_am && aktiveInhaber(liste).length <= 1) {
      throw new ZugangFehler(409, "Das ist der letzte Inhaber-Zugang. Leg erst einen zweiten an – sonst kann niemand mehr Zugänge verwalten.");
    }
    const zugang = await zugaenge.aendern(id, { gesperrt_am: daten.gesperrt ? (alt.gesperrt_am || jetzt().toISOString()) : null });
    return { status: 200, daten: { zugang: zugangOeffentlich(zugang) } };
  }
  if (typeof daten.rolle === "string") {
    const rolle = rolleSauber(daten.rolle);
    if (rolle === "team" && alt.rolle === "inhaber" && !alt.gesperrt_am && aktiveInhaber(liste).length <= 1) {
      throw new ZugangFehler(409, "Das ist der letzte Inhaber-Zugang – er bleibt Inhaber.");
    }
    const zugang = await zugaenge.aendern(id, { rolle });
    return { status: 200, daten: { zugang: zugangOeffentlich(zugang) } };
  }
  throw new ZugangFehler(400, "Was soll sich am Zugang ändern?");
}

/** Code erzeugen und speichern; kollidiert der Prüfwert (sehr selten), mit einem neuen Code noch einmal. */
async function mitNeuemCode(speichern, geheimnis) {
  for (let versuch = 0; versuch < 5; versuch++) {
    const code = codeErzeugen();
    try {
      const zugang = await speichern(await codePruefwert(code, geheimnis));
      if (!zugang) throw new ZugangFehler(404, "Diesen Zugang gibt es nicht.");
      return { code, zugang };
    } catch (e) {
      if (!(e && e.codeDoppelt)) throw e;
    }
  }
  throw new ZugangFehler(503, "Gerade lässt sich kein neuer Code erzeugen. Bitte noch einmal versuchen.");
}

const kopie = (x) => (x ? JSON.parse(JSON.stringify(x)) : x);

/** Zugänge im Arbeitsspeicher (Tests, lokaler Server). */
export function arbeitsspeicherZugaenge() {
  const z = new Map();
  const doppelt = (feld, wert, ohne) => [...z.values()].some((x) => x.id !== ohne && (feld === "name" ? x.name.toLowerCase() === wert.toLowerCase() : x[feld] === wert));
  return {
    async liste() { return [...z.values()].map(({ code_pruefwert, ...rest }) => kopie(rest)); },
    async perPruefwert(pruefwert) { const x = [...z.values()].find((y) => y.code_pruefwert === pruefwert); if (!x) return null; const { code_pruefwert, ...rest } = x; return kopie(rest); },
    async anlegen({ name, rolle, code_pruefwert, erstellt_von = null }) {
      if (doppelt("name", name)) throw new ZugangFehler(409, `„${name}“ hat schon einen Zugang.`);
      if (doppelt("code_pruefwert", code_pruefwert)) throw Object.assign(new ZugangFehler(409, "Code doppelt."), { codeDoppelt: true });
      const x = { id: crypto.randomUUID(), name, rolle, code_pruefwert, erstellt_am: new Date().toISOString(), erstellt_von, gesperrt_am: null, letzte_anmeldung: null };
      z.set(x.id, x);
      const { code_pruefwert: _, ...rest } = x;
      return kopie(rest);
    },
    async aendern(id, felder) {
      const x = z.get(id);
      if (!x) return null;
      if (felder.code_pruefwert && doppelt("code_pruefwert", felder.code_pruefwert, id)) throw Object.assign(new ZugangFehler(409, "Code doppelt."), { codeDoppelt: true });
      Object.assign(x, felder);
      const { code_pruefwert, ...rest } = x;
      return kopie(rest);
    },
    async angemeldet(id, zeit) { const x = z.get(id); if (x) x.letzte_anmeldung = zeit; },
  };
}

/** Zugänge in Supabase (Tabelle zugaenge, Migration 20261220_v211_zugaenge.sql) – nur mit dem geheimen Schlüssel. */
export function supabaseZugaenge(env) {
  const url = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const schluessel = env.SUPABASE_SECRET_KEY || "";
  const basis = `${url}/rest/v1`;
  async function anfrage(pfad, { methode = "GET", body, prefer } = {}) {
    if (!url || !schluessel) throw new ZugangFehler(503, "Die Datenbank für die Zugänge ist nicht eingerichtet.");
    const headers = { apikey: schluessel, Accept: "application/json" };
    if (schluessel.startsWith("eyJ")) headers.Authorization = `Bearer ${schluessel}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (prefer) headers.Prefer = prefer;
    let antwort;
    try {
      antwort = await fetch(`${basis}/${pfad}`, { method: methode, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ZugangFehler(502, "Die Datenbank für die Zugänge ist nicht erreichbar.");
    }
    if (antwort.status === 409) {
      const d = await antwort.json().catch(() => null);
      const name = d && `${d.message || ""} ${d.details || ""}`.includes(NAME_INDEX);
      throw Object.assign(new ZugangFehler(409, name ? "Diesen Namen gibt es bei den Zugängen schon." : "Code doppelt."), { codeDoppelt: !name });
    }
    if (!antwort.ok) {
      console.log(`supabase zugaenge ${methode} -> ${antwort.status}`); // keine Inhalte loggen
      throw new ZugangFehler(502, `Datenbank-Fehler bei den Zugängen (${antwort.status}).`);
    }
    if (antwort.status === 204) return null;
    const roh = await antwort.text();
    return roh ? JSON.parse(roh) : null;
  }
  return {
    async liste() { return (await anfrage(`zugaenge?select=${ZUGANG_SPALTEN}&order=erstellt_am.asc`)) || []; },
    async perPruefwert(pruefwert) {
      if (!/^[0-9a-f]{64}$/.test(pruefwert)) return null;
      const zeilen = await anfrage(`zugaenge?select=${ZUGANG_SPALTEN}&code_pruefwert=eq.${pruefwert}`);
      return (zeilen && zeilen[0]) || null;
    },
    async anlegen({ name, rolle, code_pruefwert, erstellt_von = null }) {
      const zeilen = await anfrage(`zugaenge?select=${ZUGANG_SPALTEN}`, { methode: "POST", body: { name, rolle, code_pruefwert, erstellt_von }, prefer: "return=representation" });
      return zeilen[0];
    },
    async aendern(id, felder) {
      if (!UUID.test(id)) return null;
      const zeilen = await anfrage(`zugaenge?select=${ZUGANG_SPALTEN}&id=eq.${id}`, { methode: "PATCH", body: felder, prefer: "return=representation" });
      return (zeilen && zeilen[0]) || null;
    },
    async angemeldet(id, zeit) {
      if (!UUID.test(id)) return;
      await anfrage(`zugaenge?id=eq.${id}`, { methode: "PATCH", body: { letzte_anmeldung: zeit }, prefer: "return=minimal" });
    },
  };
}
