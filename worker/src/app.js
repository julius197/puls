// Puls-API: Zugangsschutz, CORS, Rate-Limit, Eingabeprüfung, Routen.
// Abhängigkeiten werden hereingereicht (testbar, lokal ohne Konten).
// Logs: nie Inhalte, Schlüssel, Codes oder IP-Adressen – höchstens die Art eines Fehlers.
import { GRENZEN, erstelleBegrenzer } from "./begrenzer.js";
import { MAX_ROHTEXT, NL, istLeer, kuerzelPruefen, normalisieren, pseudonymPruefen, suchtext, suchwoerter } from "./notiz.js";
import { SpeicherFehler, istUuid } from "./speicher.js";
import { StrukturFehler } from "./strukturierung.js";
import { ChatFehler, MAX_NACHRICHTEN, MAX_ZEICHEN_NACHRICHT, MAX_ZEICHEN_VERLAUF, erstelleWerkzeuge, kiFehler } from "./chat.js";
import { BrainFehler, brainAktionPruefen, brainKontextPruefen, brainPatientenBezug, brainPatientenHinweis, brainVorschlagInhalt } from "./brain.js";
import { BRAIN_ROUTEN, brainRoute, istBrainPfad } from "./brain_abruf.js";
import MARKE from "../../marke.js"; // v2.6: Name der Assistenz nur in marke.js
import PRAXIS from "../../praxislogik.js"; // v2.6: Stammdaten, Pflichtfelder, Rezept, Zuordnung (dieselbe Datei wie Oberfläche/Demo)
import { MAX_REZEPT_BYTES, RezeptFehler, rezeptAuswerten, rezeptBildPruefen } from "./rezept.js";
import { ZugangFehler, codeNormal, codePruefwert, zugaengeRoute, zugangGeheimnis } from "./zugaenge.js"; // v2.11-Prototyp (aus)

export const VERSION = "2.12.0"; // v2.12: Puls als App, Notizen genau einmal speichern (id vom Gerät), Modell je Aufgabe (modelle.js). v2.11: Berichte nachgeprüft (Zitate, Beginn, Pläne), Diktat lesen vor „steht nirgends“. v2.10.1: Bericht auf einer Seite (Empfehlung direkt nach dem Befund), eigene Zugänge vorbereitet (Schalter aus). v2.10: Bericht Format 3 (Rezepte mit Sitzungen, Messwerte, Empfehlung), Bedienung „Von Hand eintragen“. v2.8: gemeinsames Brain der Praxis (Supabase). v2.7: neuer Name Puls (läuft auf dem bisherigen Worker, siehe ALT_CODE). v2.6: Stammdaten, Rezept per Foto, Befunde, einheitlicher Bericht mit Verlauf (vorher 2.1.0-brain = Worker zu v2.5)
// v2.7-Livegang (14.12.2026): Puls läuft auf dem bestehenden Worker weiter – dessen Secrets bleiben, Julius trägt nichts neu
// ein. Der Zugangscode heißt künftig PULS_ZUGANGSCODE; bis er gesetzt ist, gilt der bisherige technische Secret-Name als
// Rückfall (Philipp bleibt angemeldet). Ebenso nimmt der Worker die bisherige Kopfzeile an, damit eine noch offene alte
// Oberfläche während des Umschaltens nicht als Fehlversuch zählt. Beides ist nie sichtbar.
const ALT_CODE = "GABI_ZUGANGSCODE";
const ALT_KOPF = "X-Gabi-Zugang";
/** Der gültige Zugangscode: neuer Secret-Name zuerst, sonst der bisherige. */
export function zugangscode(env) {
  return String(env.PULS_ZUGANGSCODE || env[ALT_CODE] || "");
}
export const MAX_AUDIO_BASE64 = 14_000_000; // ≈ 10 MB WAV ≈ 5 Minuten bei 16 kHz mono
const MIN_AUDIO_BASE64 = 200;
const MAX_JSON = 300_000;
const MAX_SUCHE = 200;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_REZEPT_JSON = Math.ceil((MAX_REZEPT_BYTES * 4) / 3) + 4096; // Base64 eines 5-MB-Fotos + Hülle
export const MAX_DOKUMENT_BYTES = 10_000_000; // Befunde/MRT-Berichte: PDF oder Foto bis 10 MB
export const DOKUMENT_TYPEN = { "application/pdf": "%PDF", "image/jpeg": "\xff\xd8", "image/png": "\x89PNG" };
export const DOKUMENT_ARTEN = ["befund", "mrt", "arztbrief", "rezept", "sonstiges"];
const ROUTEN = [
  [/^\/api\/status$/, "GET"],
  [/^\/api\/pruefen$/, "GET"],
  [/^\/api\/transkribieren$/, "POST"],
  [/^\/api\/strukturieren$/, "POST"],
  [/^\/api\/chat$/, "POST"],
  [/^\/api\/patienten$/, "GET, POST"],
  [/^\/api\/notizen$/, "GET, POST"],
  [/^\/api\/notizen\/[^/]+$/, "GET, PATCH, DELETE"],
  // v2.6
  [/^\/api\/patienten\/[^/]+$/, "GET, PATCH"],
  [/^\/api\/patienten\/[^/]+\/verordnungen$/, "POST"],
  [/^\/api\/verordnungen\/[^/]+$/, "DELETE"],
  [/^\/api\/patienten\/[^/]+\/dokumente$/, "POST"],
  [/^\/api\/dokumente\/[^/]+$/, "GET, DELETE"],
  [/^\/api\/rezept\/lesen$/, "POST"],
];
// v2.11-Prototyp: eigene Zugänge – nur, wenn der Worker sie hat (PULS_ZUGAENGE = "an"); sonst 404 wie jeder unbekannte Pfad
const ZUGANG_ROUTEN = [
  [/^\/api\/ich$/, "GET"],
  [/^\/api\/zugaenge$/, "GET, POST"],
  [/^\/api\/zugaenge\/[^/]+$/, "PATCH"],
];
const SICHERHEIT = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};

class HttpFehler extends Error {
  constructor(status, meldung, headers = {}) {
    super(meldung);
    this.status = status;
    this.headers = headers;
  }
}

function erlaubteOrigins(env) {
  return String(env.ERLAUBTE_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean);
}

function corsHeaders(origin, env) {
  const h = { Vary: "Origin" };
  if (origin && erlaubteOrigins(env).includes(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"; // PUT brauchen die Brain-Routen (v2.8)
    h["Access-Control-Allow-Headers"] = `Content-Type, X-Puls-Zugang, ${ALT_KOPF}, X-Datei-Name`; // v2.6: Dateiname beim Hochladen von Befunden
    h["Access-Control-Max-Age"] = "86400";
  }
  return h;
}

function json(daten, status = 200, extra = {}) {
  return new Response(JSON.stringify(daten), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...extra },
  });
}

async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

/** Vergleich in konstanter Zeit (über die Hashes, damit die Länge nichts verrät). */
async function codeStimmt(ist, soll) {
  const [a, b] = await Promise.all([sha256(ist), sha256(soll)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const zuViele = (warteS, text = "Zu viele Anfragen.") =>
  new HttpFehler(429, `${text} Bitte in ${warteS >= 90 ? `${Math.ceil(warteS / 60)} Minuten` : warteS === 1 ? "1 Sekunde" : `${warteS} Sekunden`} noch einmal versuchen.`, { "Retry-After": String(warteS) });

function laengePruefen(request, max, meldung) {
  const laenge = Number(request.headers.get("Content-Length") || 0);
  if (laenge > max) throw new HttpFehler(413, meldung);
}

function typPruefen(request, erwartet, meldung) {
  const typ = (request.headers.get("Content-Type") || "").toLowerCase();
  if (!typ.startsWith(erwartet)) throw new HttpFehler(415, meldung);
}

async function jsonLesen(request, max = MAX_JSON) {
  typPruefen(request, "application/json", "Bitte als JSON senden.");
  laengePruefen(request, max, "Anfrage zu groß.");
  const text = await request.text();
  if (text.length > max) throw new HttpFehler(413, "Anfrage zu groß.");
  try {
    const daten = JSON.parse(text || "{}");
    if (!daten || typeof daten !== "object" || Array.isArray(daten)) throw new Error();
    return daten;
  } catch {
    throw new HttpFehler(400, "Ungültige Anfrage.");
  }
}

function textFeld(wert, name) {
  if (wert === undefined || wert === null) return "";
  if (typeof wert !== "string") throw new HttpFehler(400, `Ungültige Angabe: ${name}.`);
  return wert;
}

function objektFeld(wert, name) {
  if (wert === undefined || wert === null) return {};
  if (typeof wert !== "object" || Array.isArray(wert)) throw new HttpFehler(400, `Ungültige Angabe: ${name}.`);
  return wert;
}

function rohtextPruefen(roh) {
  const t = textFeld(roh, "rohtext").replace(/\r\n?/g, "\n").trim();
  if (t.length > MAX_ROHTEXT) throw new HttpFehler(413, "Transkript zu lang.");
  return t;
}

/** Prüfung aus brain.js ausführen – ihre Fehler werden zu HTTP-Fehlern (400/413 mit deutschem Satz). */
function brainGeprueft(pruefung) {
  try {
    return pruefung();
  } catch (e) {
    if (e instanceof BrainFehler) throw new HttpFehler(e.status, e.message);
    throw e;
  }
}

/**
 * Gesprächsanfrage prüfen: { nachrichten: [{ rolle: "nutzer" | "puls", text }], aktion?: { typ, patient_id, art },
 * brainKontext?: { … } }.
 * Ergebnis: Verlauf im Format der Anthropic-API (abwechselnd, beginnt und endet mit der Nutzerin); brain = geprüfter
 * Brain-Kontext (nur bei freien Fragen, sonst null); Aktion „brain_antwort“ (Brain-Interview) kommt ohne Test-Patient.
 */
export function chatAnfrage(daten) {
  const liste = daten.nachrichten;
  if (!Array.isArray(liste) || !liste.length) throw new HttpFehler(400, "Keine Nachricht.");
  if (liste.length > MAX_NACHRICHTEN) throw new HttpFehler(413, "Das Gespräch ist zu lang. Bitte ein neues Gespräch beginnen.");
  const verlauf = [];
  let gesamt = 0;
  let letzteNachricht = ""; // die letzte einzelne Nachricht der Nutzerin (nicht zusammengefasst)
  for (const n of liste) {
    if (!n || typeof n !== "object" || Array.isArray(n) || !["nutzer", "puls"].includes(n.rolle)) throw new HttpFehler(400, "Ungültige Nachricht.");
    const text = textFeld(n.text, "text").replace(/\r\n?/g, "\n").trim();
    if (text.length > MAX_ZEICHEN_NACHRICHT) throw new HttpFehler(413, "Nachricht zu lang.");
    gesamt += text.length;
    if (!text) continue;
    const role = n.rolle === "nutzer" ? "user" : "assistant";
    if (role === "user") letzteNachricht = text;
    if (!verlauf.length && role === "assistant") continue; // Begrüßung o. Ä. vor der ersten Frage
    const letzte = verlauf[verlauf.length - 1];
    if (letzte && letzte.role === role) letzte.content += `\n\n${text}`;
    else verlauf.push({ role, content: text });
  }
  if (gesamt > MAX_ZEICHEN_VERLAUF) throw new HttpFehler(413, "Das Gespräch ist zu lang. Bitte ein neues Gespräch beginnen.");
  if (!verlauf.length || verlauf[verlauf.length - 1].role !== "user") throw new HttpFehler(400, "Die letzte Nachricht fehlt.");
  let aktion = null;
  const brainAntwort = Boolean(daten.aktion) && typeof daten.aktion === "object" && !Array.isArray(daten.aktion) && daten.aktion.typ === "brain_antwort";
  if (brainAntwort) {
    aktion = brainGeprueft(() => brainAktionPruefen(daten.aktion));
  } else if (daten.aktion !== undefined && daten.aktion !== null) {
    const a = daten.aktion;
    if (typeof a !== "object" || Array.isArray(a) || !["diktat", "bericht"].includes(a.typ)) throw new HttpFehler(400, "Ungültige Aktion.");
    if (!istUuid(a.patient_id)) throw new HttpFehler(400, "Bitte einen Test-Patienten wählen.");
    // v2.6: ein Berichtsformat („bericht“); „verlauf“/„zusammenfassung“ der Oberfläche bis v2.5 ergeben denselben Bericht
    if (a.typ === "bericht" && !["bericht", "verlauf", "zusammenfassung"].includes(a.art)) throw new HttpFehler(400, "Ungültige Berichtsart.");
    // Diktat ausdrücklich mitgeschickt: nur dieser Text wird zur Notiz (nie der zusammengefasste Verlauf)
    const text = a.typ === "diktat" ? textFeld(a.text, "text").replace(/\r\n?/g, "\n").trim() : "";
    if (text.length > MAX_ROHTEXT) throw new HttpFehler(413, "Diktat zu lang.");
    aktion = { typ: a.typ, patient_id: a.patient_id, art: a.art, text };
  }
  // Brain-Kontext nur bei freien Fragen – feste Abläufe (Diktat, Bericht, Interview) brauchen ihn nicht
  const brain = !aktion && daten.brainKontext !== undefined && daten.brainKontext !== null ? brainGeprueft(() => brainKontextPruefen(daten.brainKontext)) : null;
  return { verlauf, letzte: letzteNachricht || verlauf[verlauf.length - 1].content, aktion, brain };
}

/** Antwort als NDJSON-Strom: jede Zeile ein Ereignis ({ t: "text" | "status" | … }). Endet mit „fertig“ oder „fehler“. */
function ndjsonAntwort(arbeit) {
  const { readable, writable } = new TransformStream();
  const schreiber = writable.getWriter();
  const kodierer = new TextEncoder();
  const abbruch = new AbortController();
  let offen = true;
  let puls = null;
  const senden = (ereignis) => {
    if (!offen) return;
    schreiber.write(kodierer.encode(`${JSON.stringify(ereignis)}\n`)).catch(() => {
      offen = false;
      abbruch.abort(); // Gegenseite ist weg – KI-Anfrage nicht weiterlaufen lassen
    });
  };
  (async () => {
    // Lebenszeichen alle 15 s, damit lange Werkzeuge (z. B. Bericht) die Verbindung nicht einschlafen lassen
    puls = setInterval(() => senden({ t: "puls" }), 15_000);
    try {
      await arbeit(senden, abbruch.signal);
      senden({ t: "fertig" });
    } catch (e) {
      const f = kiFehler(e);
      if (f instanceof ChatFehler || f instanceof StrukturFehler || f instanceof HttpFehler) senden({ t: "fehler", text: f.message });
      else {
        console.log(`Chat: ${e?.name || "Error"}`); // keine Inhalte loggen
        senden({ t: "fehler", text: "Da ist etwas schiefgegangen. Bitte noch einmal versuchen." });
      }
    } finally {
      clearInterval(puls);
      offen = false;
      schreiber.close().catch(() => {});
    }
  })();
  return new Response(readable, { status: 200, headers: { "Content-Type": "application/x-ndjson; charset=utf-8" } });
}

/** Aufnahme prüfen: Base64 einer WAV-Datei (das schickt die Oberfläche immer). */
function audioPruefen(b64) {
  if (b64.length > MAX_AUDIO_BASE64) throw new HttpFehler(413, "Aufnahme zu lang (höchstens 5 Minuten am Stück).");
  // Sparsam prüfen (CPU-Zeit im Worker): Länge, Anfang und Ende – Whisper lehnt Unsinn in der Mitte ohnehin ab
  const stichprobe = b64.length > 8192 ? b64.slice(0, 4096) + b64.slice(-4096) : b64;
  if (b64.length < MIN_AUDIO_BASE64 || b64.length % 4 !== 0 || !BASE64.test(stichprobe)) throw new HttpFehler(400, "Keine gültige Aufnahme.");
  let kopf = "";
  try { kopf = atob(b64.slice(0, 16)); } catch { kopf = ""; }
  if (kopf.slice(0, 4) !== "RIFF" || kopf.slice(8, 12) !== "WAVE") throw new HttpFehler(400, "Keine gültige Aufnahme (WAV erwartet).");
}

/** v2.6: Text zur Bericht-Karte – gleich wie in der Demo (demo.js berichtText). */
export function berichtText(kuerzel, anzahl, fehlt = []) {
  const hinweis = fehlt.length ? ` Im Kopf fehlt noch: ${fehlt.join(" und ")} – bitte das Rezept in der Akte ergänzen.` : "";
  return `Hier ist der Therapiebericht für **${kuerzel}** aus ${anzahl === 1 ? "einer Sitzung" : `${anzahl} Sitzungen`}. Du kannst ihn als PDF speichern.${hinweis}`;
}

/** v2.6 Stammdaten aus einer Anfrage: gesäubert und geprüft (ungültige Angaben → 400 mit deutschem Satz). */
function stammdatenAus(daten) {
  const roh = {};
  for (const f of PRAXIS.STAMMFELDER) roh[f] = daten[f] === undefined || daten[f] === null ? "" : textFeld(daten[f], f);
  const { werte, fehler } = PRAXIS.stammdatenPruefen(roh);
  if (fehler.length) throw new HttpFehler(400, fehler[0].text);
  return werte;
}
/** Für den Speicher: leeres Geburtsdatum als null (Spalte vom Typ date). */
const stammFuerSpeicher = (s) => ({ ...s, geburtsdatum: s.geburtsdatum || null });
/** v2.6 Rezept (Verordnung) aus einer Anfrage: Diagnose und Rezeptdatum sind Pflicht. */
function verordnungAus(roh) {
  const daten = objektFeld(roh, "verordnung");
  const { verordnung, fehler } = PRAXIS.verordnungPruefen(daten);
  if (fehler.length) throw new HttpFehler(400, fehler.map((f) => f.text).join(" "));
  return { ...verordnung, rezeptdatum: verordnung.rezeptdatum || null };
}

// Brain (alles optional): brainVorschlagen = Vorschlag aus einer Interview-Antwort ({ knoten, antwort }) → { inhalt } ·
// brainSpeicher = gemeinsame Ablage (Supabase) für die Routen /api/brain… · brainAbruf = ({ frage, verlauf }) → geprüfter
// Kontext aus dem gemeinsamen Brain (bei jeder Frage). Ohne sie verhält sich die API wie ohne Brain.
export function erstelleApp({ speicher, transkribieren, strukturieren, chatten = null, berichten = null, rezeptLesen = null, brainVorschlagen = null, brainAbruf = null, brainSpeicher = null, zugaenge = null, jetzt = () => new Date(), begrenzer = erstelleBegrenzer(), grenzen = GRENZEN }) {
  const zugaengeAn = Boolean(zugaenge); // v2.11-Prototyp: eigene Zugänge pro Person (live aus)
  function begrenzen(schluessel, grenze) {
    const r = begrenzer.treffer(schluessel, grenze);
    if (!r.erlaubt) throw zuViele(r.warteS);
  }

  async function zugangPruefen(request, env, ip) {
    const soll = zugangscode(env);
    if (!soll) throw new HttpFehler(503, "Zugangscode ist auf dem Server nicht eingerichtet.");
    const gesperrt = begrenzer.gesperrt(`fehl:${ip}`, grenzen.fehlversuch);
    if (gesperrt) throw zuViele(gesperrt, "Zu viele falsche Zugangscodes.");
    const ist = request.headers.get("X-Puls-Zugang") || request.headers.get(ALT_KOPF) || "";
    const falsch = async (meldung = "Zugangscode falsch.") => {
      begrenzer.treffer(`fehl:${ip}`, grenzen.fehlversuch);
      await new Promise((r) => setTimeout(r, 400)); // Raten bremsen
      return new HttpFehler(401, meldung);
    };
    if (ist.length > 500) throw await falsch();
    if (await codeStimmt(ist, soll)) {
      // v2.11: Julius kann den gemeinsamen Code abschalten (PULS_GEMEINSAMER_CODE = "aus") – wirksam erst, wenn es einen
      // Inhaber-Zugang gibt, damit sich niemand aussperrt
      if (zugaengeAn && env.PULS_GEMEINSAMER_CODE === "aus" && (await zugaenge.liste()).some((z) => z.rolle === "inhaber" && !z.gesperrt_am)) {
        throw new HttpFehler(401, "Der gemeinsame Code gilt nicht mehr. Bitte mit dem eigenen Code anmelden.");
      }
      return { art: "gemeinsam" };
    }
    const eigener = zugaengeAn ? codeNormal(ist) : "";
    if (eigener) {
      const z = await zugaenge.perPruefwert(await codePruefwert(eigener, zugangGeheimnis(env, soll)));
      if (z && !z.gesperrt_am) return { art: "person", id: z.id, name: z.name, rolle: z.rolle };
      if (z) throw await falsch("Dieser Zugang ist gesperrt. Bitte beim Inhaber melden.");
    }
    throw await falsch();
  }

  async function route(request, env, ip) {
    const url = new URL(request.url);
    const pfad = url.pathname.replace(/\/+$/, "") || "/";
    const m = request.method;

    if (pfad === "/api/status" && m === "GET") {
      begrenzen(`status:${ip}`, grenzen.status);
      const datenbank = typeof speicher.bereit === "function" ? speicher.bereit() : true;
      return json({
        ok: true,
        name: MARKE.NAME,
        version: VERSION,
        // bereit = Zugangscode und Datenbank eingerichtet; sonst lokal Demo-Modus, auf der echten Adresse eine Hinweisseite
        bereit: Boolean(zugangscode(env)) && datenbank,
        // „brain“: dieser Server versteht brainKontext in /api/chat (Quellen, Lücken, Vorschläge)
        funktionen: ["notizen", "chat", "bericht", "brain", "stammdaten", "rezept", "dokumente", "verlauf", "einmalig", ...(zugaengeAn ? ["zugaenge"] : [])],
        brain: { speicher: brainSpeicher ? "server" : "geraet" }, // „server“: ein gemeinsames Brain für alle mit dem Code
        eingerichtet: {
          zugang: Boolean(zugangscode(env)),
          anthropic: Boolean(env.ANTHROPIC_API_KEY),
          supabase: Boolean(env.SUPABASE_URL && env.SUPABASE_SECRET_KEY),
          spracherkennung: Boolean(env.AI),
        },
      });
    }
    if (!pfad.startsWith("/api/")) throw new HttpFehler(404, "Nicht gefunden.");
    // Gemeinsames Brain: Routen nur mit Ablage – sonst 404 wie jeder unbekannte Pfad (vor der Zugangsprüfung)
    const brainAn = Boolean(brainSpeicher);
    const bekannt = ROUTEN.find(([muster]) => muster.test(pfad)) || (brainAn ? BRAIN_ROUTEN.find(([muster]) => muster.test(pfad)) : null) || (zugaengeAn ? ZUGANG_ROUTEN.find(([muster]) => muster.test(pfad)) : null);
    if (!bekannt) throw new HttpFehler(404, "Nicht gefunden.");
    if (!bekannt[1].split(", ").includes(m)) throw new HttpFehler(405, "Methode nicht erlaubt.", { Allow: bekannt[1] });

    const wer = await zugangPruefen(request, env, ip);
    begrenzen(`api:${ip}`, grenzen.api);
    // v2.11: wer hat es geändert – nur mit eigenen Zugängen (sonst schreibt der Worker die neuen Spalten nie)
    const von = zugaengeAn ? (wer.art === "person" ? wer.name : null) : undefined;

    if (pfad === "/api/pruefen") {
      if (wer.art === "person") await zugaenge.angemeldet(wer.id, jetzt().toISOString()).catch(() => {}); // nur eine Anzeige
      return json({ ok: true, ...(zugaengeAn ? { person: wer.art === "person" ? { name: wer.name, rolle: wer.rolle } : null } : {}) });
    }

    if (zugaengeAn && (pfad === "/api/ich" || pfad.startsWith("/api/zugaenge"))) {
      const daten = m === "GET" ? {} : await jsonLesen(request);
      if (m !== "GET") begrenzen(`zugaenge:${ip}`, grenzen.strukturieren); // anlegen / neuer Code: nicht beliebig oft
      try {
        const r = await zugaengeRoute(zugaenge, { pfad, methode: m, daten, wer, geheimnis: zugangGeheimnis(env, zugangscode(env)), jetzt, gemeinsamAn: env.PULS_GEMEINSAMER_CODE !== "aus" });
        return json(r.daten, r.status);
      } catch (e) {
        if (e instanceof ZugangFehler) throw new HttpFehler(e.status, e.message);
        throw e;
      }
    }

    if (istBrainPfad(pfad)) {
      const daten = m === "GET" || (m === "DELETE" && pfad.startsWith("/api/brain/knoten/")) ? {} : await jsonLesen(request, MAX_JSON);
      // Nichts über einzelne Test-Patienten ins gemeinsame Brain – auch nicht, wenn eine Oberfläche die Prüfung übergeht
      const texte = m !== "PUT" ? [] : pfad.startsWith("/api/brain/knoten/") ? [daten.knoten] : pfad === "/api/brain/luecken" && Array.isArray(daten.luecken) ? daten.luecken : [];
      const zuPruefen = texte.filter((x) => x && typeof x === "object").map((x) => [x.titel, x.inhalt, x.frage].filter((t) => typeof t === "string").join("\n")).join("\n\n");
      if (zuPruefen) {
        const patient = brainPatientenBezug(zuPruefen, await speicher.patienten());
        if (patient) throw new HttpFehler(422, `Das nennt ${patient} aus der Patientenliste. Ins Brain kommt nur, was für die ganze Praxis gilt – so etwas gehört in eine Notiz.`);
      }
      const r = await brainRoute(brainSpeicher, { pfad, methode: m, daten, von });
      return r.status === 204 ? new Response(null, { status: 204 }) : json(r.daten, r.status);
    }

    if (pfad === "/api/transkribieren") {
      typPruefen(request, "text/plain", "Aufnahme bitte als Text (Base64) senden.");
      laengePruefen(request, MAX_AUDIO_BASE64 + 1024, "Aufnahme zu lang (höchstens 5 Minuten am Stück).");
      begrenzen(`transkribieren:${ip}`, grenzen.transkribieren);
      const b64 = (await request.text()).trim();
      audioPruefen(b64);
      let text;
      try {
        text = await transkribieren(b64);
      } catch (e) {
        console.log(`Spracherkennung: ${e?.name || "Error"}`);
        throw new HttpFehler(502, "Spracherkennung gerade nicht erreichbar. Bitte nochmal versuchen.");
      }
      return json({ text: String(text || "") });
    }

    if (pfad === "/api/strukturieren") {
      const { rohtext } = await jsonLesen(request);
      const t = rohtextPruefen(rohtext);
      if (!t) throw new HttpFehler(400, "Kein Text zum Strukturieren.");
      begrenzen(`strukturieren:${ip}`, grenzen.strukturieren);
      return json({ strukturiert: await strukturieren(t) });
    }

    if (pfad === "/api/chat") {
      const anfrage = chatAnfrage(await jsonLesen(request));
      begrenzen(`chat:${ip}`, grenzen.chat);
      // Teure KI-Werkzeuge (Entwurf, Bericht) zählen im selben Limit wie /api/strukturieren
      const teuerErlaubt = () => begrenzer.treffer(`strukturieren:${ip}`, grenzen.strukturieren).erlaubt;
      if (anfrage.aktion && anfrage.aktion.typ === "brain_antwort") {
        // Brain-Interview: aus der Antwort einen Vorschlag für den Eintrag formulieren – als Karte, gespeichert wird nur
        // in der Oberfläche nach „Übernehmen“. Zählt wie ein Entwurf im KI-Limit.
        if (!brainVorschlagen) throw new HttpFehler(503, "Vorschläge fürs Brain sind auf dem Server noch nicht eingerichtet (KI-Schlüssel fehlt).");
        const { knoten, antwort } = anfrage.aktion;
        return ndjsonAntwort(async (senden) => {
          // Nichts über einzelne Test-Patienten ins Brain: Nennt die Antwort (oder der Vorschlag daraus) ein Kürzel aus der
          // Patientenliste, entsteht keine Karte – und die Antwort geht gar nicht erst an die Vorschlags-KI.
          const patienten = await speicher.patienten();
          const patient = brainPatientenBezug(antwort, patienten);
          if (patient) { senden({ t: "text", d: brainPatientenHinweis(patient) }); return; }
          if (!teuerErlaubt()) throw new StrukturFehler("Gerade zu viele KI-Anfragen. Bitte kurz warten und noch einmal versuchen.");
          senden({ t: "status", text: "Formuliere den Eintrag …" });
          const inhalt = brainVorschlagInhalt(await brainVorschlagen({ knoten, antwort }));
          if (!inhalt) {
            senden({ t: "text", d: "Daraus kann ich noch keinen Eintrag machen. Sag es mir bitte etwas genauer – oder tipp auf „Überspringen“." });
            return;
          }
          const imVorschlag = brainPatientenBezug(inhalt, patienten);
          if (imVorschlag) { senden({ t: "text", d: brainPatientenHinweis(imVorschlag) }); return; }
          senden({ t: "brain_vorschlag", vorschlag: { typ: "aendern", id: knoten.id, titel: knoten.titel, inhalt, grund: "interview" } });
          senden({ t: "text", d: "So würde ich es ins Brain schreiben. Passt das? Dann tipp auf „Übernehmen“." });
        });
      }
      // Brain: Der Server holt es selbst, bei jeder Frage frisch (gemeinsames Brain). Klappt das nicht, gilt der Kontext aus der
      // Oberfläche, falls sie einen mitschickt – sonst antwortet Puls aus dem eingebauten Wissen.
      let brain = anfrage.brain;
      if (!anfrage.aktion && brainAbruf) {
        try { brain = await brainAbruf({ frage: anfrage.letzte, verlauf: anfrage.verlauf }); } catch (e) { console.log(`brain-abruf -> ${e?.status || e?.name || "Fehler"}`); }
      }
      const werkzeuge = erstelleWerkzeuge({ speicher, strukturieren, berichten, jetzt, teuerErlaubt, brain });
      const kontext = { letzte: anfrage.letzte };
      if (anfrage.aktion) {
        // Feste Abläufe aus den Schnellaktionen: ohne Umweg über das Gespräch, schnell und vorhersehbar
        const patient = await speicher.patient(anfrage.aktion.patient_id);
        if (!patient) throw new HttpFehler(404, "Test-Patient nicht gefunden.");
        return ndjsonAntwort(async (senden) => {
          if (anfrage.aktion.typ === "diktat") {
            const r = await werkzeuge.ausfuehren("notiz_entwurf_erstellen", { kuerzel: patient.kuerzel }, { letzte: anfrage.aktion.text || anfrage.letzte, senden });
            if (r.fehler && r.technisch) throw new ChatFehler(r.meldung);
            if (r.fehler) { senden({ t: "text", d: r.meldung }); return; } // fachlicher Hinweis: normale Antwort
            const n = r.ergebnis.unklar.length;
            senden({ t: "text", d: `Hier ist dein Entwurf für **${patient.kuerzel}**. Prüf ihn kurz – gespeichert wird erst, wenn du auf „Speichern“ tippst.${n ? ` ${n === 1 ? "Schau dir bitte den Punkt unter „Bitte prüfen“ an." : `Schau dir bitte die ${n} Punkte unter „Bitte prüfen“ an.`}` : ""}` });
            return;
          }
          const r = await werkzeuge.ausfuehren("bericht_erstellen", { kuerzel: patient.kuerzel }, { ...kontext, senden });
          if (r.fehler && r.technisch) throw new ChatFehler(r.meldung);
          if (r.fehler) { senden({ t: "text", d: r.meldung }); return; }
          senden({ t: "text", d: berichtText(patient.kuerzel, r.ergebnis.sitzungen, r.ergebnis.fehlt || []) });
        });
      }
      if (!chatten) throw new HttpFehler(503, `${MARKE.NAME} ist auf dem Server noch nicht eingerichtet (KI-Schlüssel fehlt).`);
      return ndjsonAntwort((senden, signal) => chatten({ verlauf: anfrage.verlauf, werkzeuge, kontext, senden, signal, jetzt: jetzt(), brain }));
    }

    if (pfad === "/api/patienten" && m === "GET") return json({ patienten: await speicher.patienten() });

    if (pfad === "/api/patienten" && m === "POST") {
      // v2.6: mit Stammdaten (Vorname, Nachname, Geburtsdatum, Adresse, Telefon) – das Kürzel entsteht dann aus den
      // Initialen (MM-01 …), wenn keins mitkommt. pflicht: true (Anlage über das Rezept) verlangt alle Pflichtfelder;
      // verordnung legt das Rezept gleich mit an. Ohne Stammdaten wie bisher: Test-Patient mit Kürzel + Beschreibung.
      const daten = await jsonLesen(request);
      const stamm = stammdatenAus(daten);
      const mitStamm = PRAXIS.hatStammdaten(stamm);
      const p = pseudonymPruefen(textFeld(daten.pseudonym, "pseudonym"));
      if (p.fehler) throw new HttpFehler(400, p.fehler);
      const verordnung = daten.verordnung !== undefined && daten.verordnung !== null ? verordnungAus(daten.verordnung) : null;
      if (daten.pflicht === true) {
        const fehlt = PRAXIS.pflichtfelderFehlen({ patient: stamm, verordnung: verordnung || {} });
        if (fehlt.length) throw new HttpFehler(400, `Es fehlen noch Pflichtfelder: ${fehlt.join(", ")}.`);
      }
      const roh = textFeld(daten.kuerzel, "kuerzel");
      let kuerzel;
      if (roh || !mitStamm) {
        const k = kuerzelPruefen(roh);
        if (k.fehler) throw new HttpFehler(400, k.fehler);
        kuerzel = k.kuerzel;
      }
      for (let versuch = 0; ; versuch++) {
        const k = kuerzel || PRAXIS.kuerzelVorschlag(stamm.vorname, stamm.nachname, (await speicher.patienten()).map((x) => x.kuerzel));
        try {
          const patient = await speicher.neuerPatient({ kuerzel: k, pseudonym: p.pseudonym, ...(mitStamm ? stammFuerSpeicher(stamm) : {}) });
          if (verordnung) await speicher.neueVerordnung({ patient_id: patient.id, ...verordnung, quelle: daten.quelle === "foto" ? "foto" : "hand" });
          return json({ patient: verordnung ? await speicher.patient(patient.id) : patient }, 201);
        } catch (e) {
          if (e instanceof SpeicherFehler && e.status === 409) {
            if (!kuerzel && versuch < 3) continue; // automatisches Kürzel war eben vergeben (zwei Tabs): nächstes nehmen
            throw new HttpFehler(409, `Kürzel ${k} gibt es schon.`);
          }
          throw e;
        }
      }
    }

    if (pfad === "/api/rezept/lesen") {
      // v2.6 Rezept per Foto: lesen (KI), säubern, Pflichtfelder prüfen, Zuordnung vorschlagen – gespeichert wird nichts
      const daten = await jsonLesen(request, MAX_REZEPT_JSON);
      const typ = textFeld(daten.typ, "typ");
      const bild = textFeld(daten.bild, "bild");
      try { rezeptBildPruefen(bild, typ); } catch (e) { if (e instanceof RezeptFehler) throw new HttpFehler(400, e.message); throw e; }
      if (!rezeptLesen) throw new HttpFehler(503, "Rezept-Lesen ist auf dem Server noch nicht eingerichtet (KI-Schlüssel fehlt).");
      begrenzen(`strukturieren:${ip}`, grenzen.strukturieren); // zählt wie jeder KI-Aufruf
      const beispiel = typeof daten.beispiel === "string" ? daten.beispiel.slice(0, 40) : ""; // nur die Demo liest das
      let roh;
      try { roh = await rezeptLesen({ bild, typ, beispiel }); } catch (e) { if (e instanceof RezeptFehler) throw new HttpFehler(422, e.message); throw e; }
      return json({ ...rezeptAuswerten({ roh, patienten: await speicher.patienten(), jetzt: jetzt() }), ...(roh && roh.demo ? { demo: true } : {}) });
    }

    let treffer = pfad.match(/^\/api\/patienten\/([^/]+)(\/verordnungen|\/dokumente)?$/);
    if (treffer) {
      const [, pid, unter] = treffer;
      if (!istUuid(pid)) throw new HttpFehler(400, "Ungültiger Patient.");
      const patient = await speicher.patient(pid);
      if (!patient) throw new HttpFehler(404, "Patient nicht gefunden.");
      if (!unter && m === "GET") {
        const [verordnungen, dokumente] = await Promise.all([speicher.verordnungen(pid), speicher.dokumente(pid)]);
        return json({ patient, verordnungen, dokumente, fehlt: PRAXIS.pflichtfelderFehlen({ patient, verordnung: verordnungen[0] || null }) });
      }
      if (!unter && m === "PATCH") {
        const daten = await jsonLesen(request);
        const aenderung = {};
        if (PRAXIS.STAMMFELDER.some((f) => f in daten)) Object.assign(aenderung, stammFuerSpeicher(stammdatenAus({ ...patient, ...daten })));
        if ("pseudonym" in daten) {
          const ps = pseudonymPruefen(textFeld(daten.pseudonym, "pseudonym"));
          if (ps.fehler) throw new HttpFehler(400, ps.fehler);
          aenderung.pseudonym = ps.pseudonym;
        }
        if (!Object.keys(aenderung).length) throw new HttpFehler(400, "Keine Änderung.");
        return json({ patient: await speicher.patientAendern(pid, aenderung) });
      }
      if (unter === "/verordnungen") {
        const daten = await jsonLesen(request);
        const v = verordnungAus(daten);
        const verordnung = await speicher.neueVerordnung({ patient_id: pid, ...v, quelle: daten.quelle === "foto" ? "foto" : "hand" });
        return json({ verordnung, patient: await speicher.patient(pid) }, 201);
      }
      // POST /api/patienten/:id/dokumente – Befund, MRT-Bericht, Arztbrief als PDF oder Foto (Rohdaten im Körper)
      const typ = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
      if (!DOKUMENT_TYPEN[typ]) throw new HttpFehler(415, "Bitte eine PDF-Datei oder ein Foto (JPEG, PNG) hochladen.");
      laengePruefen(request, MAX_DOKUMENT_BYTES, "Die Datei ist zu groß (höchstens 10 MB).");
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (!bytes.length) throw new HttpFehler(400, "Die Datei ist leer.");
      if (bytes.length > MAX_DOKUMENT_BYTES) throw new HttpFehler(413, "Die Datei ist zu groß (höchstens 10 MB).");
      const kopf = String.fromCharCode(...bytes.slice(0, 4));
      if (!kopf.startsWith(DOKUMENT_TYPEN[typ])) throw new HttpFehler(400, "Die Datei passt nicht zu ihrem Typ.");
      const art = DOKUMENT_ARTEN.includes(url.searchParams.get("art")) ? url.searchParams.get("art") : "befund";
      const titel = String(url.searchParams.get("titel") || "").replace(/\s+/g, " ").trim().slice(0, 120) || "Befund";
      const datum = PRAXIS.datumLesen(url.searchParams.get("datum") || "");
      if (datum === null) throw new HttpFehler(400, "Datum bitte als TT.MM.JJJJ.");
      let dateiname = "";
      try { dateiname = decodeURIComponent(request.headers.get("X-Datei-Name") || ""); } catch { dateiname = ""; }
      dateiname = dateiname.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 120);
      begrenzen(`hochladen:${ip}`, grenzen.hochladen);
      const dokument = await speicher.neuesDokument({ patient_id: pid, titel, art, datum: datum || null, dateiname, typ, groesse: bytes.length }, bytes);
      return json({ dokument }, 201);
    }

    treffer = pfad.match(/^\/api\/verordnungen\/([^/]+)$/);
    if (treffer) {
      if (!istUuid(treffer[1])) throw new HttpFehler(400, "Ungültiges Rezept.");
      if (!(await speicher.verordnungLoeschen(treffer[1]))) throw new HttpFehler(404, "Rezept nicht gefunden.");
      return new Response(null, { status: 204 });
    }

    treffer = pfad.match(/^\/api\/dokumente\/([^/]+)$/);
    if (treffer) {
      const did = treffer[1];
      if (!istUuid(did)) throw new HttpFehler(400, "Ungültiges Dokument.");
      if (m === "DELETE") {
        if (!(await speicher.dokumentLoeschen(did))) throw new HttpFehler(404, "Dokument nicht gefunden.");
        return new Response(null, { status: 204 });
      }
      const datei = await speicher.dokumentDatei(did);
      if (!datei || !datei.bytes) throw new HttpFehler(404, "Dokument nicht gefunden.");
      const name = (datei.meta.dateiname || `${datei.meta.titel || "Dokument"}`).replace(/["\r\n]/g, "");
      return new Response(datei.bytes, { status: 200, headers: { "Content-Type": datei.meta.typ, "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(name)}`, "Content-Length": String(datei.bytes.length) } });
    }

    if (pfad === "/api/notizen" && m === "GET") {
      const patientId = url.searchParams.get("patient_id") || "";
      if (patientId && !istUuid(patientId)) throw new HttpFehler(400, "Ungültiger Patient.");
      const q = url.searchParams.get("q") || "";
      if (q.length > MAX_SUCHE) throw new HttpFehler(400, "Suchbegriff zu lang.");
      return json({ notizen: await speicher.notizen({ patientId: patientId || null, woerter: suchwoerter(q) }) });
    }

    if (pfad === "/api/notizen" && m === "POST") {
      const daten = await jsonLesen(request);
      if (!istUuid(daten.patient_id)) throw new HttpFehler(400, "Bitte einen Test-Patienten wählen.");
      const patient = await speicher.patient(daten.patient_id);
      if (!patient) throw new HttpFehler(404, "Test-Patient nicht gefunden.");
      const rohtext = rohtextPruefen(daten.rohtext);
      // v2.5: jede noch markierte „(unklar)“-Stelle gleich ihrem Prüfpunkt zuordnen (sonst wäre „im Text korrigiert“
      // später nicht erkennbar) – die Oberfläche schickt die Zuordnung aus dem Entwurf meist schon mit
      const strukturiert = normalisieren(NL.mitStellen(normalisieren(objektFeld(daten.strukturiert, "strukturiert"))));
      if (istLeer(strukturiert) && !rohtext) throw new HttpFehler(400, "Die Notiz ist leer.");
      // v2.12 „genau einmal“: Die Oberfläche gibt der Notiz eine feste ID. Kam sie schon an und nur die Antwort ging verloren
      // (Funkloch), legt ein zweiter Versuch keine zweite Notiz an. Ohne ID (ältere Oberfläche) wie bisher.
      const wunschId = daten.id === undefined ? "" : daten.id;
      if (wunschId !== "" && !istUuid(wunschId)) throw new HttpFehler(400, "Ungültige Notiz.");
      const inhalt = { rohtext, strukturiert, suchtext: suchtext(patient.kuerzel, patient.pseudonym, rohtext, strukturiert) };
      try {
        const notiz = await speicher.neueNotiz({ ...(wunschId ? { id: wunschId } : {}), patient_id: patient.id, ...inhalt, ...(von !== undefined ? { erstellt_von: von } : {}) });
        return json({ notiz }, 201);
      } catch (e) {
        const da = wunschId && e instanceof SpeicherFehler && e.status === 409 ? await speicher.notiz(wunschId) : null;
        if (!da) throw e;
        // Häkchen bei „Bitte prüfen“ setzen kein geaendert_am – hat inzwischen jemand eins gesetzt, bleibt es
        const gespeichert = normalisieren(da.strukturiert);
        const beides = NL.mitGespeichertenHaken(normalisieren, strukturiert, gespeichert);
        if (da.patient_id === patient.id && da.rohtext === rohtext && JSON.stringify(gespeichert) === JSON.stringify(beides)) return json({ notiz: da, schonDa: true });
        // derselbe Entwurf, vor dem zweiten Versuch noch korrigiert – solange die Notiz seitdem niemand angefasst hat
        if (da.patient_id !== patient.id || da.geaendert_am) throw new HttpFehler(409, "Diese Notiz ist schon gespeichert und wurde inzwischen geändert. Bitte im Notizordner nachsehen.");
        const notiz = await speicher.notizAendern(wunschId, { ...inhalt, strukturiert: beides });
        if (!notiz) throw e;
        return json({ notiz, schonDa: true });
      }
    }

    const id = pfad.split("/").pop();
    if (!istUuid(id)) throw new HttpFehler(400, "Ungültige Notiz.");
    if (m === "GET") {
      const notiz = await speicher.notiz(id);
      if (!notiz) throw new HttpFehler(404, "Notiz nicht gefunden.");
      return json({ notiz });
    }
    if (m === "PATCH") {
      const daten = await jsonLesen(request);
      const alt = await speicher.notiz(id);
      if (!alt) throw new HttpFehler(404, "Notiz nicht gefunden.");
      // v2.5 „Bitte prüfen“: nur ein Häkchen setzen oder entfernen – auf dem gespeicherten Stand, damit zwei Tabs sich
      // nicht gegenseitig Häkchen überschreiben. Der Inhalt bleibt, „bearbeitet“ ändert sich nicht.
      if ("pruefpunkt" in daten) {
        const pp = objektFeld(daten.pruefpunkt, "pruefpunkt");
        if (typeof pp.punkt !== "string" || !pp.punkt || pp.punkt.length > 600 || typeof pp.erledigt !== "boolean") throw new HttpFehler(400, "Ungültige Angabe: pruefpunkt.");
        const jetzt = NL.mitStellen(normalisieren(alt.strukturiert));
        if (!jetzt.unklar.includes(pp.punkt)) throw new HttpFehler(409, "Diesen Prüfpunkt gibt es in der Notiz nicht mehr – bitte neu laden.");
        const notiz = await speicher.notizAendern(id, { strukturiert: normalisieren(NL.setzen(jetzt, pp.punkt, pp.erledigt)) });
        if (!notiz) throw new HttpFehler(404, "Notiz nicht gefunden.");
        return json({ notiz });
      }
      const rohtext = "rohtext" in daten ? rohtextPruefen(daten.rohtext) : alt.rohtext;
      let strukturiert = "strukturiert" in daten ? normalisieren(objektFeld(daten.strukturiert, "strukturiert")) : normalisieren(alt.strukturiert);
      if ("strukturiert" in daten) {
        // Häkchen dreiseitig zusammenführen (zwei Tabs): was dieser Tab geändert hat (gegenüber pruefung_basis), gilt –
        // sonst das Gespeicherte. Ohne pruefung_basis (ältere Oberfläche) bleiben die gespeicherten Häkchen. Die Stellen
        // im Text kommen aus dem alten Stand: so erkennt die Prüfliste, was mit dieser Änderung korrigiert wurde.
        const server = NL.mitStellen(normalisieren(alt.strukturiert));
        const roh = objektFeld(daten.strukturiert, "strukturiert");
        const basis = Array.isArray(daten.pruefung_basis) ? { pruefung: daten.pruefung_basis } : "pruefung" in roh ? { pruefung: [] } : server;
        const lokal = "pruefung" in roh || Array.isArray(daten.pruefung_basis) ? strukturiert : { ...strukturiert, pruefung: server.pruefung };
        const pruefung = NL.zusammenfuehren({ basis, lokal, server });
        strukturiert = normalisieren({ ...strukturiert, pruefung });
      }
      if (istLeer(strukturiert) && !rohtext) throw new HttpFehler(400, "Die Notiz ist leer.");
      const notiz = await speicher.notizAendern(id, {
        rohtext,
        strukturiert,
        suchtext: suchtext(alt.kuerzel, alt.pseudonym, rohtext, strukturiert),
        geaendert_am: new Date().toISOString(),
        ...(von !== undefined ? { geaendert_von: von } : {}),
      });
      return json({ notiz });
    }
    // DELETE
    if (!(await speicher.notizLoeschen(id))) throw new HttpFehler(404, "Notiz nicht gefunden.");
    return new Response(null, { status: 204 });
  }

  return async function handle(request, env) {
    const origin = request.headers.get("Origin");
    const cors = corsHeaders(origin, env);
    const ip = request.headers.get("CF-Connecting-IP") || "unbekannt";
    let antwort;
    if (origin && !cors["Access-Control-Allow-Origin"]) {
      antwort = json({ fehler: "Herkunft nicht erlaubt." }, 403); // nur puls.automatilabs.de (und localhost zum Testen)
    } else if (request.method === "OPTIONS") {
      antwort = new Response(null, { status: 204 });
    } else {
      try {
        antwort = await route(request, env, ip);
      } catch (e) {
        if (e instanceof HttpFehler) {
          antwort = json({ fehler: e.message }, e.status, e.headers);
        } else if (e instanceof SpeicherFehler || e instanceof BrainFehler) {
          antwort = json({ fehler: e.message }, e.status);
        } else if (e instanceof StrukturFehler || e instanceof ChatFehler) {
          antwort = json({ fehler: e.message }, 502);
        } else {
          console.log(`Fehler: ${e?.name || "Error"}`); // keine Inhalte, keine Schlüssel loggen
          antwort = json({ fehler: "Interner Fehler. Bitte noch einmal versuchen." }, 500);
        }
      }
    }
    for (const [k, v] of Object.entries({ ...SICHERHEIT, ...cors })) antwort.headers.set(k, v);
    return antwort;
  };
}
