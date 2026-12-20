// Das gemeinsame Brain der Praxis (v2.8): Ablage in Supabase und Abruf für Puls.
//   BRAIN_SPEICHER = "supabase"        → Tabellen brain_… (supabase/migrations/20261214_v28_brain.sql); so läuft es live
//   BRAIN_SPEICHER = "arbeitsspeicher" → dieselben Regeln im Arbeitsspeicher (lokal, Tests, Vorab-Version) mit dem Seed
//   ohne Schalter                      → keine Routen /api/brain… (404), das Brain bleibt auf dem Gerät
// Zugriff nur hier im Worker (geheimer Schlüssel, RLS an, keine Rechte für Browser-Schlüssel). Logs: nie Inhalte.
// Wer schreiben darf: alle mit dem Zugangscode (wie bei den Notizen) – mit Versionsverlauf, Papierkorb und rev-Prüfung.
import { BRAIN_ARTEN, BRAIN_GRENZEN, BRAIN_STATUS, BrainFehler, brainAlles, brainKontextPruefen } from "./brain.js";

export const GESPEICHERTE_ARTEN = ["praxiswissen", "regel", "persona", "frage", "vorlage"];
export const KANTEN_ARTEN = ["verweis", "gehoert_zu", "notiz_von", "bericht_zu"];
export const LUECKEN_STATUS = ["offen", "eingetragen", "verworfen"];
export const SPEICHER_GRENZEN = {
  titelMin: 2, titelMax: 120, inhaltMax: 20_000, tagsMax: 12, tagMax: 30, quelleMax: 80, versionen: 20,
  frageMax: 300, grundMax: 40, liste: 1000, ids: 500, metaZeichen: 60_000, papierkorbTage: 30,
};

/** Brain-Routen (nur mit BRAIN_SPEICHER) – Muster und erlaubte Methoden wie ROUTEN in app.js. */
export const BRAIN_ROUTEN = [
  [/^\/api\/brain$/, "GET"],
  [/^\/api\/brain\/knoten\/[^/]+$/, "PUT, DELETE"],
  [/^\/api\/brain\/knoten\/[^/]+\/verlauf$/, "GET"],
  [/^\/api\/brain\/kanten$/, "PUT, DELETE"],
  [/^\/api\/brain\/luecken$/, "PUT, DELETE"],
  [/^\/api\/brain\/nutzung$/, "POST"],
  [/^\/api\/brain\/meta\/[^/]+$/, "PUT"],
];
export const istBrainPfad = (pfad) => pfad === "/api/brain" || pfad.startsWith("/api/brain/");

const ID = /^[A-Za-z0-9_-]{1,80}$/;
const KNOTEN_ID = /^[A-Za-z0-9_-]{4,40}$/;
const META = /^[A-Za-z0-9_.-]{1,60}$/;
const TAG = /^[a-z0-9äöüß-]{1,30}$/;
const SEED = /^[A-Za-z0-9_-]{1,80}$/;
const HTML = /<\/?[a-z][^>]*>|<!--|javascript:/i;
const STEUER = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const TITEL_INDEX = "brain_nodes_titel_eindeutig";

const istObjekt = (x) => Boolean(x) && typeof x === "object" && !Array.isArray(x);
const liste = (x) => (Array.isArray(x) ? x : []);
const ms = (iso) => (iso ? new Date(iso).getTime() || 0 : 0);
const iso = (zahl, ersatz = null) => (Number.isFinite(zahl) && zahl > 0 ? new Date(zahl).toISOString() : ersatz);
const ungueltig = (was) => new BrainFehler(400, `Ungültiger Brain-Eintrag (${was}).`);

function text(wert, was, max, { min = 0, zeile = false } = {}) {
  if (typeof wert !== "string") throw ungueltig(was);
  const t = (zeile ? wert.replace(/\s+/g, " ") : wert.replace(/\r\n?/g, "\n")).trim();
  if (STEUER.test(t) || (zeile && /\n/.test(t))) throw ungueltig(was);
  if (t.length > max) throw new BrainFehler(413, `Brain-Eintrag zu lang (${was}: höchstens ${max} Zeichen).`);
  if (t.length < min) throw ungueltig(was);
  return t;
}
function kennung(wert, muster = ID, was = "Kennung") {
  if (typeof wert !== "string" || !muster.test(wert)) throw ungueltig(was);
  return wert;
}
function zeit(wert, was) {
  if (wert === undefined || wert === null) return 0;
  if (!Number.isFinite(wert) || wert < 0) throw ungueltig(was);
  return Math.floor(wert);
}

/** Knoten aus der Oberfläche prüfen (Formen: BRAIN-BAUPLAN.md §2.1). Abgeleitete Knoten werden nie gespeichert. */
export function knotenPruefen(k) {
  if (!istObjekt(k)) throw ungueltig("Form");
  if (k.abgeleitet) throw new BrainFehler(400, "Test-Patienten, Notizen und Berichte werden nicht im Brain gespeichert.");
  const titel = text(k.titel, "Titel", SPEICHER_GRENZEN.titelMax, { min: SPEICHER_GRENZEN.titelMin, zeile: true });
  if (/[[\]|]/.test(titel)) throw new BrainFehler(400, "Im Titel sind [ ] und | nicht erlaubt.");
  const inhalt = k.inhalt === undefined || k.inhalt === null ? "" : text(k.inhalt, "Inhalt", SPEICHER_GRENZEN.inhaltMax);
  if (HTML.test(inhalt) || HTML.test(titel)) throw new BrainFehler(400, "HTML ist im Brain nicht erlaubt.");
  const tags = k.tags === undefined || k.tags === null ? [] : k.tags;
  if (!Array.isArray(tags) || tags.length > SPEICHER_GRENZEN.tagsMax || tags.some((t) => typeof t !== "string" || !TAG.test(t))) throw ungueltig("Tags");
  if (!GESPEICHERTE_ARTEN.includes(k.art)) throw ungueltig("Art");
  if (!BRAIN_STATUS.includes(k.status)) throw ungueltig("Status");
  const sauber = {
    id: kennung(k.id, KNOTEN_ID),
    art: k.art,
    titel,
    inhalt,
    tags: [...new Set(tags)],
    status: k.status,
    quelle: k.quelle === undefined || k.quelle === null ? "" : text(k.quelle, "Quelle", SPEICHER_GRENZEN.quelleMax, { zeile: true }),
    erstellt: zeit(k.erstellt, "erstellt"),
    geaendert: zeit(k.geaendert, "geaendert"),
    geschuetzt: k.geschuetzt === true,
    geloescht: zeit(k.geloescht, "geloescht"),
    rev: Number.isInteger(k.rev) && k.rev > 0 ? k.rev : 0,
  };
  if (k.seed !== undefined && k.seed !== null && k.seed !== "") sauber.seed = kennung(k.seed, SEED, "Seed");
  return sauber;
}

/** Stand für den Verlauf prüfen (der Stand VOR einer Änderung); die Nummer vergibt der Speicher. */
export function versionPruefen(v) {
  if (!istObjekt(v)) throw ungueltig("Verlauf");
  if (v.art !== undefined && !GESPEICHERTE_ARTEN.includes(v.art)) throw ungueltig("Verlauf");
  if (v.status !== undefined && !BRAIN_STATUS.includes(v.status)) throw ungueltig("Verlauf");
  const tags = v.tags === undefined || v.tags === null ? [] : v.tags;
  if (!Array.isArray(tags) || tags.length > SPEICHER_GRENZEN.tagsMax || tags.some((t) => typeof t !== "string" || t.length > SPEICHER_GRENZEN.tagMax)) throw ungueltig("Verlauf");
  return {
    zeit: zeit(v.zeit, "Verlauf") || Date.now(),
    grund: v.grund === undefined || v.grund === null ? "" : text(v.grund, "Verlauf", SPEICHER_GRENZEN.grundMax, { zeile: true }),
    art: v.art || "praxiswissen",
    titel: text(v.titel === undefined || v.titel === null ? "" : v.titel, "Verlauf", SPEICHER_GRENZEN.titelMax, { zeile: true }),
    inhalt: text(v.inhalt === undefined || v.inhalt === null ? "" : v.inhalt, "Verlauf", SPEICHER_GRENZEN.inhaltMax),
    tags,
    status: v.status || "entwurf",
    quelle: v.quelle === undefined || v.quelle === null ? "" : text(v.quelle, "Verlauf", SPEICHER_GRENZEN.quelleMax, { zeile: true }),
  };
}

export function kantePruefen(k) {
  if (!istObjekt(k)) throw ungueltig("Verbindung");
  if (!KANTEN_ARTEN.includes(k.art)) throw ungueltig("Verbindung");
  return { id: kennung(k.id, ID, "Verbindung"), von: kennung(k.von, ID, "Verbindung"), nach: kennung(k.nach, ID, "Verbindung"), art: k.art };
}

export function lueckePruefen(l) {
  if (!istObjekt(l)) throw ungueltig("Wissenslücke");
  if (l.status !== undefined && !LUECKEN_STATUS.includes(l.status)) throw ungueltig("Wissenslücke");
  if (l.anzahl !== undefined && (!Number.isInteger(l.anzahl) || l.anzahl < 1 || l.anzahl > BRAIN_GRENZEN.zahl)) throw ungueltig("Wissenslücke");
  return {
    id: kennung(l.id, ID, "Wissenslücke"),
    frage: text(l.frage, "Wissenslücke", SPEICHER_GRENZEN.frageMax, { min: 1, zeile: true }),
    schluessel: text(l.schluessel === undefined || l.schluessel === null ? "" : l.schluessel, "Wissenslücke", SPEICHER_GRENZEN.frageMax, { zeile: true }),
    erstmals: zeit(l.erstmals, "Wissenslücke") || Date.now(),
    zuletzt: zeit(l.zuletzt, "Wissenslücke") || Date.now(),
    anzahl: l.anzahl || 1,
    status: l.status || "offen",
    knoten: l.knoten ? kennung(l.knoten, ID, "Wissenslücke") : "",
  };
}

function idsPruefen(ids) {
  if (!Array.isArray(ids) || ids.length > SPEICHER_GRENZEN.ids) throw ungueltig("Kennungen");
  return [...new Set(ids.map((id) => kennung(id)))];
}
function metaSchluessel(s) {
  if (typeof s !== "string" || !META.test(s) || s === "__proto__") throw new BrainFehler(400, "Ungültiger Schlüssel für die Brain-Einstellungen.");
  return s;
}
function metaWert(wert) {
  if (wert !== undefined && JSON.stringify(wert).length > SPEICHER_GRENZEN.metaZeichen) throw new BrainFehler(413, "Brain-Einstellung zu groß.");
  return wert;
}

// ---------- Zeilen der Datenbank ↔ Formen der Oberfläche ----------
const heute = (zahl) => iso(Number.isFinite(zahl) && zahl > 0 ? Math.min(zahl, Date.now()) : 0, new Date().toISOString());
function knotenZuZeile(k) {
  return {
    id: k.id, art: k.art, titel: k.titel, inhalt: k.inhalt, tags: k.tags, status: k.status, quelle: k.quelle,
    erstellt_am: heute(k.erstellt), geaendert_am: heute(k.geaendert),
    geschuetzt: k.geschuetzt, geloescht_am: k.geloescht ? heute(k.geloescht) : null, seed: k.seed || null,
  };
}
function knotenAusZeile(z) {
  const k = {
    id: z.id, art: z.art, titel: z.titel, inhalt: z.inhalt || "", tags: liste(z.tags), status: z.status, quelle: z.quelle || "",
    erstellt: ms(z.erstellt_am), geaendert: ms(z.geaendert_am), geschuetzt: z.geschuetzt === true, rev: Number(z.rev) || 0, geloescht: ms(z.geloescht_am),
  };
  if (z.seed) k.seed = z.seed;
  // v2.11-Prototyp: wer es angelegt und zuletzt geändert hat (Spalten erst nach Migration 20261220_v211_zugaenge.sql)
  if (z.erstellt_von) k.erstelltVon = z.erstellt_von;
  if (z.geaendert_von) k.geaendertVon = z.geaendert_von;
  return k;
}
const nutzungAusZeile = (z) => ({ id: z.id, anzahl: Number(z.nutzung_anzahl) || 0, zuletzt: ms(z.nutzung_zuletzt) });
const versionZuZeile = (v) => ({ zeit: heute(v.zeit), grund: v.grund, art: v.art, titel: v.titel, inhalt: v.inhalt, tags: v.tags, status: v.status, quelle: v.quelle });
const versionAusZeile = (z) => ({ nr: Number(z.nr) || 0, zeit: ms(z.zeit), grund: z.grund || "", art: z.art, titel: z.titel || "", inhalt: z.inhalt || "", tags: liste(z.tags), status: z.status, quelle: z.quelle || "", ...(z.von ? { von: z.von } : {}) });
const lueckeZuZeile = (l) => ({ id: l.id, frage: l.frage, schluessel: l.schluessel, erstmals: iso(l.erstmals), zuletzt: iso(l.zuletzt), anzahl: l.anzahl, status: l.status, knoten: l.knoten || null });
const lueckeAusZeile = (z) => ({ id: z.id, frage: z.frage, schluessel: z.schluessel || "", erstmals: ms(z.erstmals), zuletzt: ms(z.zuletzt), anzahl: Number(z.anzahl) || 1, status: z.status || "offen", knoten: z.knoten || "" });
const kanteAusZeile = (z) => ({ id: z.id, von: z.von, nach: z.nach, art: z.art, auto: false });

/**
 * Brain-Ablage in Supabase (PostgREST) – dieselben Regeln wie die Ablage im Browser (brain-speicher.js):
 * rev prüfen und hochzählen, Verlauf anhängen (höchstens 20), Nutzung zählen.
 */
export function supabaseBrain(env) {
  const url = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const schluessel = env.SUPABASE_SECRET_KEY || "";
  const basis = `${url}/rest/v1`;

  async function anfrage(pfad, { methode = "GET", body, prefer } = {}) {
    if (!url || !schluessel) throw new BrainFehler(503, "Die Datenbank für das Brain ist nicht eingerichtet.");
    const headers = { apikey: schluessel, Accept: "application/json" };
    if (schluessel.startsWith("eyJ")) headers.Authorization = `Bearer ${schluessel}`; // alter service_role-Schlüssel (JWT)
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (prefer) headers.Prefer = prefer;
    let antwort;
    try {
      antwort = await fetch(`${basis}/${pfad}`, { method: methode, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new BrainFehler(502, "Die Datenbank für das Brain ist nicht erreichbar.");
    }
    if (antwort.status === 409) {
      // doppelter Titel (eindeutiger Index) oder Kennung schon vergeben – unterscheiden, ohne Inhalte zu loggen
      const d = await antwort.json().catch(() => null);
      const titel = d && `${d.message || ""} ${d.details || ""}`.includes(TITEL_INDEX);
      throw Object.assign(new BrainFehler(titel ? 422 : 409, titel ? "Diesen Titel gibt es im Brain schon." : "Eintrag existiert schon."), { doppelt: !titel });
    }
    if (!antwort.ok) {
      console.log(`supabase brain ${methode} ${pfad.split("?")[0]} -> ${antwort.status}`); // keine Inhalte loggen
      throw new BrainFehler(502, `Datenbank-Fehler im Brain (${antwort.status}).`);
    }
    if (antwort.status === 204) return null;
    const roh = await antwort.text();
    return roh ? JSON.parse(roh) : null;
  }

  const hochladen = (tabelle, zeilen, konflikt = "id") =>
    (zeilen.length ? anfrage(`${tabelle}?on_conflict=${konflikt}`, { methode: "POST", body: zeilen, prefer: "resolution=merge-duplicates,return=minimal" }) : null);
  const entfernen = (tabelle, ids) => (ids.length ? anfrage(`${tabelle}?id=in.(${ids.join(",")})`, { methode: "DELETE", prefer: "return=minimal" }) : null);

  return {
    bereit: () => Boolean(url && schluessel),

    /** Alles außer dem Verlauf; knoten enthält auch den Papierkorb (was dort über 30 Tage liegt, räumt die Datenbank dabei auf). */
    async laden() {
      const [knoten, kanten, luecken, meta] = await Promise.all([
        anfrage("brain_nodes?select=*&order=id.asc&limit=5000"),
        anfrage("brain_edges?select=id,von,nach,art&order=id.asc&limit=20000"),
        anfrage("brain_gaps?select=*&order=zuletzt.desc&limit=2000"),
        anfrage("brain_meta?select=schluessel,wert"),
        anfrage("rpc/brain_papierkorb_aufraeumen", { methode: "POST", body: { p_tage: SPEICHER_GRENZEN.papierkorbTage } }).catch(() => null), // klappt beim nächsten Laden
      ]);
      return {
        knoten: liste(knoten).map(knotenAusZeile),
        kanten: liste(kanten).map(kanteAusZeile),
        luecken: liste(luecken).map(lueckeAusZeile),
        nutzung: liste(knoten).filter((z) => Number(z.nutzung_anzahl) > 0).map(nutzungAusZeile),
        meta: Object.fromEntries(liste(meta).map((m) => [m.schluessel, m.wert])),
      };
    },

    /**
     * Knoten schreiben, gegen den gespeicherten Stand geprüft (wie im Browser): neu → darf nicht existieren · erwartet → die
     * gespeicherte rev muss passen · sonst rev + 1. Konflikt: { konflikt: true, aktuell }. version = Stand vor der Änderung.
     * Prüfen, Schreiben und Verlauf laufen in der Datenbank in EINEM Schritt (Funktion brain_knoten_schreiben).
     */
    async knotenSchreiben(knoten, { erwartet, version = null, neu = false, von } = {}) {
      const k = knotenPruefen(knoten);
      const v = version ? versionPruefen(version) : null;
      const zeile = knotenZuZeile(k);
      if (von !== undefined) zeile.geaendert_von = von; // nur mit eigenen Zugängen (v2.11); null = gemeinsamer Code
      const r = await anfrage("rpc/brain_knoten_schreiben", {
        methode: "POST",
        body: { p_knoten: zeile, p_erwartet: erwartet === undefined || erwartet === null ? null : Number(erwartet), p_neu: neu === true, p_version: v ? versionZuZeile(v) : null },
      });
      if (r && r.konflikt) return { konflikt: true, aktuell: r.aktuell ? knotenAusZeile(r.aktuell) : null };
      if (!r || !r.knoten) throw new BrainFehler(502, "Das Brain hat nicht geantwortet. Bitte noch einmal versuchen.");
      return { ok: true, knoten: knotenAusZeile(r.knoten) };
    },

    /** Endgültig entfernen (Verlauf hängt per Fremdschlüssel daran). Ergebnis: gab es ihn? */
    async knotenEntfernen(id) {
      const weg = await anfrage(`brain_nodes?id=eq.${kennung(id, KNOTEN_ID)}`, { methode: "DELETE", prefer: "return=representation" });
      return Array.isArray(weg) && weg.length > 0;
    },

    async verlauf(id) {
      const zeilen = await anfrage(`brain_versions?select=*&knoten_id=eq.${kennung(id, KNOTEN_ID)}&order=nr.asc&limit=${SPEICHER_GRENZEN.versionen}`);
      return liste(zeilen).map(versionAusZeile);
    },

    async kantenSchreiben(kanten) { await hochladen("brain_edges", liste(kanten).map(kantePruefen)); },
    async kantenEntfernen(ids) { await entfernen("brain_edges", idsPruefen(ids)); },
    async lueckenSchreiben(luecken) { await hochladen("brain_gaps", liste(luecken).map(lueckePruefen).map(lueckeZuZeile)); },
    async lueckenEntfernen(ids) { await entfernen("brain_gaps", idsPruefen(ids)); },

    /** „Von Puls verwendet“: anzahl + 1 in der Datenbank (ein UPDATE – zwei Geräte gleichzeitig zählen beide). */
    async nutzungZaehlen(ids, wann) {
      const eindeutig = idsPruefen(liste(ids));
      if (!eindeutig.length) return [];
      const zeilen = await anfrage("rpc/brain_nutzung_zaehlen", { methode: "POST", body: { p_ids: eindeutig, p_zeit: iso(wann, new Date().toISOString()) } });
      return liste(zeilen).map(nutzungAusZeile);
    },

    /** Einstellung schreiben (wert undefined = entfernen). */
    async metaSchreiben(s, wert) {
      const name = metaSchluessel(s);
      if (metaWert(wert) === undefined) await anfrage(`brain_meta?schluessel=eq.${name}`, { methode: "DELETE", prefer: "return=minimal" });
      else await hochladen("brain_meta", [{ schluessel: name, wert }], "schluessel");
    },
  };
}

/**
 * Brain-Routen ausführen (app.js hat Zugang, Rate-Limit, Methode und JSON schon geprüft).
 * Ergebnis: { status, daten } – Fehler als BrainFehler.
 */
export async function brainRoute(brainSpeicher, { pfad, methode, daten = {}, von }) {
  if (!brainSpeicher) throw new BrainFehler(503, "Die Datenbank für das Brain ist nicht eingerichtet.");
  const teile = pfad.split("/").slice(3).map((t) => { try { return decodeURIComponent(t); } catch { return ""; } }); // nach /api/brain
  if (!teile.length) return { status: 200, daten: await brainSpeicher.laden() };

  if (teile[0] === "knoten" && teile.length === 2) {
    const id = kennung(teile[1], KNOTEN_ID);
    if (methode === "DELETE") {
      if (!(await brainSpeicher.knotenEntfernen(id))) throw new BrainFehler(404, "Diesen Brain-Eintrag gibt es nicht (mehr).");
      return { status: 204, daten: null };
    }
    if (!istObjekt(daten.knoten) || daten.knoten.id !== id) throw ungueltig("Kennung");
    if (daten.erwartet !== undefined && daten.erwartet !== null && (!Number.isInteger(daten.erwartet) || daten.erwartet < 0)) throw ungueltig("Stand");
    const r = await brainSpeicher.knotenSchreiben(daten.knoten, { erwartet: daten.erwartet, version: daten.version || null, neu: daten.neu === true, von });
    if (r.konflikt) return { status: 409, daten: { konflikt: true, aktuell: r.aktuell, fehler: "Dieser Eintrag wurde inzwischen woanders geändert." } };
    return { status: 200, daten: { knoten: r.knoten } };
  }
  if (teile[0] === "knoten" && teile.length === 3 && teile[2] === "verlauf") return { status: 200, daten: { versionen: await brainSpeicher.verlauf(kennung(teile[1], KNOTEN_ID)) } };
  if (teile[0] === "kanten" || teile[0] === "luecken") {
    const schreiben = teile[0] === "kanten" ? "kantenSchreiben" : "lueckenSchreiben";
    const weg = teile[0] === "kanten" ? "kantenEntfernen" : "lueckenEntfernen";
    if (methode === "DELETE") await brainSpeicher[weg](daten.ids);
    else {
      if (!Array.isArray(daten[teile[0]]) || daten[teile[0]].length > SPEICHER_GRENZEN.liste) throw ungueltig("Liste");
      await brainSpeicher[schreiben](daten[teile[0]]);
    }
    return { status: 204, daten: null };
  }
  if (teile[0] === "nutzung") {
    if (daten.zeit !== undefined && daten.zeit !== null && (!Number.isFinite(daten.zeit) || daten.zeit < 0)) throw ungueltig("Zeit");
    return { status: 200, daten: { nutzung: await brainSpeicher.nutzungZaehlen(daten.ids, daten.zeit) } };
  }
  if (teile[0] === "meta" && teile.length === 2) {
    await brainSpeicher.metaSchreiben(teile[1], daten.wert);
    return { status: 204, daten: null };
  }
  throw new BrainFehler(404, "Nicht gefunden.");
}

/**
 * Dieselben Regeln im Arbeitsspeicher: lokaler Server, Tests und die Vorab-Version ohne Datenbank. start = { knoten, kanten,
 * meta } (Formen der Oberfläche, z. B. aus brain-seed.js).
 */
export function arbeitsspeicherBrain(start = {}, { jetzt = () => Date.now() } = {}) {
  const t0 = jetzt();
  const z = { knoten: new Map(), kanten: new Map(), luecken: new Map(), nutzung: new Map(), versionen: new Map(), meta: new Map(Object.entries(istObjekt(start.meta) ? start.meta : {})) };
  for (const k of liste(start.knoten)) { const s = knotenPruefen(k); z.knoten.set(s.id, { ...s, erstellt: s.erstellt || t0, geaendert: s.geaendert || t0, rev: 1 }); }
  for (const k of liste(start.kanten)) { const s = kantePruefen(k); z.kanten.set(s.id, s); }
  const kopie = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const nichtZukunft = (t) => Math.min(t || jetzt(), jetzt());
  const doppelterTitel = (k) => [...z.knoten.values()].some((x) => x.id !== k.id && !x.geloescht && x.titel.toLowerCase() === k.titel.toLowerCase());
  return {
    bereit: () => true,
    async laden() {
      const grenze = jetzt() - SPEICHER_GRENZEN.papierkorbTage * 24 * 3600 * 1000;
      for (const k of [...z.knoten.values()]) {
        if (!k.geloescht || k.geloescht >= grenze) continue;
        z.knoten.delete(k.id); z.versionen.delete(k.id); z.nutzung.delete(k.id);
        for (const e of [...z.kanten.values()]) if (e.von === k.id || e.nach === k.id) z.kanten.delete(e.id);
      }
      return kopie({ knoten: [...z.knoten.values()], kanten: [...z.kanten.values()].map((k) => ({ ...k, auto: false })), luecken: [...z.luecken.values()].sort((a, b) => b.zuletzt - a.zuletzt), nutzung: [...z.nutzung.values()], meta: Object.fromEntries(z.meta) });
    },
    async knotenSchreiben(knoten, { erwartet, version = null, neu = false, von } = {}) {
      const k = knotenPruefen(knoten);
      const v = version ? versionPruefen(version) : null;
      const alt = z.knoten.get(k.id) || null;
      if (alt && (neu || (erwartet !== undefined && erwartet !== null && alt.rev !== Number(erwartet)))) return { konflikt: true, aktuell: kopie(alt) };
      if (!alt && erwartet !== undefined && erwartet !== null) return { konflikt: true, aktuell: null };
      if (!k.geloescht && doppelterTitel(k)) throw new BrainFehler(422, "Diesen Titel gibt es im Brain schon.");
      const fertig = { ...k, erstellt: alt ? alt.erstellt : nichtZukunft(k.erstellt), geaendert: nichtZukunft(k.geaendert), geloescht: k.geloescht ? nichtZukunft(k.geloescht) : 0, rev: alt ? alt.rev + 1 : 1 };
      if (alt && alt.seed) fertig.seed = alt.seed;
      // v2.11: „geändert von“ wie in der Datenbank-Funktion (ohne eigene Zugänge bleibt alles wie bisher)
      if (von !== undefined) {
        if (alt ? alt.erstelltVon : von) fertig.erstelltVon = alt ? alt.erstelltVon : von;
        if (von) fertig.geaendertVon = von;
      } else {
        if (alt && alt.erstelltVon) fertig.erstelltVon = alt.erstelltVon;
      }
      z.knoten.set(k.id, fertig);
      if (v) {
        const bisher = z.versionen.get(k.id) || [];
        const nr = (bisher.length ? bisher[bisher.length - 1].nr : 0) + 1;
        z.versionen.set(k.id, [...bisher, { nr, ...v, zeit: nichtZukunft(v.zeit), ...(alt && alt.geaendertVon ? { von: alt.geaendertVon } : {}) }].slice(-SPEICHER_GRENZEN.versionen));
      }
      return { ok: true, knoten: kopie(fertig) };
    },
    async knotenEntfernen(id) { z.versionen.delete(id); z.nutzung.delete(id); return z.knoten.delete(kennung(id, KNOTEN_ID)); },
    async verlauf(id) { return kopie(z.versionen.get(kennung(id, KNOTEN_ID)) || []); },
    async kantenSchreiben(kanten) { for (const k of liste(kanten).map(kantePruefen)) z.kanten.set(k.id, k); },
    async kantenEntfernen(ids) { for (const id of idsPruefen(ids)) z.kanten.delete(id); },
    async lueckenSchreiben(luecken) { for (const l of liste(luecken).map(lueckePruefen)) z.luecken.set(l.id, l); },
    async lueckenEntfernen(ids) { for (const id of idsPruefen(ids)) z.luecken.delete(id); },
    async nutzungZaehlen(ids, wann) {
      const aktiv = idsPruefen(liste(ids)).filter((id) => z.knoten.has(id) && !z.knoten.get(id).geloescht);
      for (const id of aktiv) { const n = z.nutzung.get(id) || { id, anzahl: 0, zuletzt: 0 }; z.nutzung.set(id, { id, anzahl: n.anzahl + 1, zuletzt: Math.max(n.zuletzt, nichtZukunft(wann)) }); }
      return kopie(aktiv.map((id) => z.nutzung.get(id)));
    },
    async metaSchreiben(s, wert) { const name = metaSchluessel(s); if (metaWert(wert) === undefined) z.meta.delete(name); else z.meta.set(name, kopie(wert)); },
  };
}

/**
 * Kontext für eine Frage auf dem Server holen – bei jeder Frage frisch aus der Datenbank: Was am Handy eben ins Brain kam, weiß
 * Puls am Laptop sofort. alles (so läuft es live): Claude bekommt das ganze Brain (brain.js: brainAlles). Sonst (Assistent ohne
 * KI auf dem lokalen Server) nur die passenden Einträge wie im Browser. Persona, Regeln und Zahlen kommen aus demselben Code
 * wie im Browser (brain.js); eine kurze Folgefrage sucht mit der vorigen mit.
 */
export async function kontextVomServer({ brainSpeicher, BRAIN, SUCHE, frage, verlauf = [], alles = false }) {
  if (!brainSpeicher || !BRAIN || !SUCHE) throw new BrainFehler(503, "Der Abruf aus dem Brain ist auf dem Server nicht eingerichtet.");
  const daten = await brainSpeicher.laden();
  const nichts = async () => {};
  const brain = BRAIN.erstelle({ ablage: { art: "server", laden: async () => daten, knotenEntfernen: nichts, kantenEntfernen: nichts, metaSchreiben: nichts, verlauf: async () => [] }, seed: null });
  await brain.laden();
  const fragen = liste(verlauf).filter((m) => m && m.role === "user" && typeof m.content === "string");
  const vorige = fragen.length > 1 ? fragen[fragen.length - 2].content.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  const kurz = vorige && SUCHE.frageWoerter(frage).such.length <= 1;
  const gesucht = kurz ? `${vorige} ${frage}` : frage;
  if (!alles) {
    // Ohne KI: die passendsten Einträge. ganz = ungekürzt dabei – nur solche darf ein Änderungsvorschlag ersetzen (brain-gespraech.js)
    const kontext = brain.kontextFuer(gesucht);
    const voll = new Map(brain.eigene().map((k) => [k.id, String(k.inhalt || "").trim()]));
    const ganz = new Set(liste(kontext && kontext.knoten).filter((k) => voll.get(k.id) === String(k.inhalt || "").trim()).map((k) => k.id));
    const geprueft = brainKontextPruefen(kontext);
    return { ...geprueft, knoten: geprueft.knoten.map((k) => (ganz.has(k.id) ? { ...k, ganz: true } : k)) };
  }
  const auswahl = (knoten) => SUCHE.kontextWaehlen({ frage: gesucht, knoten, kanten: brain.kanten(), maxKnoten: 60, maxZeichen: BRAIN_GRENZEN.alles }).map((k) => k.id);
  return brainAlles({ knoten: brain.eigene().filter((k) => BRAIN_ARTEN.includes(k.art)), persona: brain.personaText(), regeln: brain.regelTexte(), stand: brain.gesundheit(), auswahl, luecken: brain.luecken().map((l) => l.frage) });
}
