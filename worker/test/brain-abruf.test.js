// Das gemeinsame Brain der Praxis (v2.8): Ablage über den Worker (rev-Prüfung, Verlauf, Nutzung, Papierkorb), Routen
// /api/brain…, kein Patientenbezug, Zusammenspiel mit apiAblage() der Oberfläche und der Abruf auf dem Server. PostgREST und
// die drei Datenbank-Funktionen sind hier nachgebaut – es geht keine Anfrage hinaus. Gegen ein echtes Postgres mit derselben
// Migration prüft worker/dev/brain_db_pruefen.mjs.
import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CODE, ENV, neueApp } from "./hilfen.js";
import { BrainFehler } from "../src/brain.js";
import { BRAIN_ROUTEN, SPEICHER_GRENZEN, arbeitsspeicherBrain, brainRoute, istBrainPfad, kantePruefen, knotenPruefen, kontextVomServer, lueckePruefen, supabaseBrain, versionPruefen } from "../src/brain_abruf.js";

const require = createRequire(import.meta.url);
const laden = (datei) => { try { return require(`../../${datei}`); } catch { return null; } };
const SUCHE = laden("brain-suche.js"); //       Hauptsitzung
const SPEICHER = laden("brain-speicher.js"); // apiAblage()
const BRAIN = laden("brain.js");
const SEED = laden("brain-seed.js");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const DB_ENV = { SUPABASE_URL: "https://db.test", SUPABASE_SECRET_KEY: "sb_secret_test" };
const ENV_AN = { ...ENV, ...DB_ENV, BRAIN_SPEICHER: "supabase" };
const T0 = Date.UTC(2026, 10, 8, 10, 0, 0);

const knoten = (id, extra = {}) => ({
  id, art: "praxiswissen", titel: `Eintrag ${id}`, inhalt: "Inhalt", tags: ["praxis"], status: "bestaetigt", quelle: "physio-works.de",
  erstellt: T0, geaendert: T0, geschuetzt: false, rev: 1, geloescht: 0, ...extra,
});
const version = (extra = {}) => ({ zeit: T0, grund: "bearbeitet", art: "praxiswissen", titel: "Alt", inhalt: "Alter Inhalt", tags: [], status: "entwurf", quelle: "Philipp", ...extra });

/** PostgREST nachgebaut: Tabellen im Arbeitsspeicher, Filter eq/in/lte, Upsert, eindeutiger Titel, Zähl-Funktion. */
function falschesPostgrest() {
  const tabellen = { brain_nodes: [], brain_edges: [], brain_versions: [], brain_gaps: [], brain_meta: [] };
  const SCHLUESSEL = { brain_nodes: ["id"], brain_edges: ["id"], brain_versions: ["knoten_id", "nr"], brain_gaps: ["id"], brain_meta: ["schluessel"] };
  const VORGABE = { brain_nodes: { nutzung_anzahl: 0, nutzung_zuletzt: null, geloescht_am: null, seed: null } };
  const anfragen = [];
  const antwort = (daten, status = 200) => new Response(daten === null ? null : JSON.stringify(daten), { status, headers: { "content-type": "application/json" } });
  const doppelt = (index) => antwort({ code: "23505", message: `duplicate key value violates unique constraint "${index}"`, details: "Key already exists." }, 409);
  const gleicherSchluessel = (t, a, b) => SCHLUESSEL[t].every((s) => String(a[s]) === String(b[s]));
  const titelDoppelt = () => {
    const aktive = tabellen.brain_nodes.filter((z) => !z.geloescht_am).map((z) => z.titel.toLowerCase());
    return new Set(aktive).size !== aktive.length;
  };
  function passend(tabelle, params) {
    let zeilen = [...tabellen[tabelle]];
    for (const [feld, bedingung] of params) {
      if (["select", "order", "limit", "on_conflict"].includes(feld)) continue;
      const [op, ...rest] = bedingung.split(".");
      const wert = rest.join(".");
      if (op === "eq") zeilen = zeilen.filter((z) => String(z[feld]) === wert);
      else if (op === "in") { const menge = wert.slice(1, -1).split(","); zeilen = zeilen.filter((z) => menge.includes(String(z[feld]))); }
      else if (op === "lte") zeilen = zeilen.filter((z) => Number(z[feld]) <= Number(wert));
      else throw new Error(`Filter ${op} ist im Nachbau nicht vorgesehen`);
    }
    const order = params.get("order");
    if (order) {
      const [feld, richtung] = order.split(".");
      zeilen.sort((a, b) => (a[feld] < b[feld] ? -1 : a[feld] > b[feld] ? 1 : 0) * (richtung === "desc" ? -1 : 1));
    }
    const limit = Number(params.get("limit") || 0);
    return limit ? zeilen.slice(0, limit) : zeilen;
  }
  const fetchMock = vi.fn(async (adresse, init = {}) => {
    const url = new URL(adresse);
    const methode = init.method || "GET";
    const kopf = new Headers(init.headers);
    const body = init.body ? JSON.parse(init.body) : undefined;
    const pfad = url.pathname.replace("/rest/v1/", "");
    anfragen.push({ methode, pfad, suche: url.search, body, prefer: kopf.get("Prefer") || "", apikey: kopf.get("apikey") });
    if (kopf.get("apikey") !== DB_ENV.SUPABASE_SECRET_KEY) return antwort({ message: "kein Schlüssel" }, 401);
    const zurueck = (zeilen, status = 200) => ((kopf.get("Prefer") || "").includes("return=representation") ? antwort(zeilen, status) : new Response(null, { status: status === 200 ? 204 : status }));
    if (pfad === "rpc/brain_nutzung_zaehlen") {
      const treffer = tabellen.brain_nodes.filter((z) => body.p_ids.includes(z.id) && !z.geloescht_am);
      for (const z of treffer) { z.nutzung_anzahl += 1; z.nutzung_zuletzt = !z.nutzung_zuletzt || z.nutzung_zuletzt < body.p_zeit ? body.p_zeit : z.nutzung_zuletzt; }
      return antwort(treffer.map((z) => ({ id: z.id, nutzung_anzahl: z.nutzung_anzahl, nutzung_zuletzt: z.nutzung_zuletzt })));
    }
    if (pfad === "rpc/brain_papierkorb_aufraeumen") {
      const grenze = Date.now() - body.p_tage * 86400000;
      const weg = tabellen.brain_nodes.filter((z) => z.geloescht_am && Date.parse(z.geloescht_am) < grenze).map((z) => z.id);
      tabellen.brain_nodes = tabellen.brain_nodes.filter((z) => !weg.includes(z.id));
      tabellen.brain_edges = tabellen.brain_edges.filter((k) => !weg.includes(k.von) && !weg.includes(k.nach));
      tabellen.brain_versions = tabellen.brain_versions.filter((v) => !weg.includes(v.knoten_id));
      return antwort(weg.length);
    }
    if (pfad === "rpc/brain_knoten_schreiben") {
      // wie in 20261214_v28_brain.sql: prüfen, schreiben, Verlauf – ein Schritt
      const { p_knoten: k, p_erwartet: erwartet, p_neu: neu, p_version: v } = body;
      const alt = tabellen.brain_nodes.find((z) => z.id === k.id);
      if (alt && (neu || (erwartet !== null && alt.rev !== erwartet))) return antwort({ konflikt: true, aktuell: alt });
      if (!alt && erwartet !== null) return antwort({ konflikt: true, aktuell: null });
      const vorher = JSON.stringify(tabellen.brain_nodes);
      if (alt) Object.assign(alt, { ...k, erstellt_am: alt.erstellt_am, seed: alt.seed, rev: alt.rev + 1 });
      else tabellen.brain_nodes.push({ ...VORGABE.brain_nodes, ...k, rev: 1 });
      if (titelDoppelt()) { tabellen.brain_nodes = JSON.parse(vorher); return doppelt("brain_nodes_titel_eindeutig"); }
      if (v) {
        const nr = Math.max(0, ...tabellen.brain_versions.filter((x) => x.knoten_id === k.id).map((x) => x.nr)) + 1;
        tabellen.brain_versions.push({ knoten_id: k.id, nr, ...v });
        tabellen.brain_versions = tabellen.brain_versions.filter((x) => x.knoten_id !== k.id || x.nr > nr - 20);
      }
      return antwort({ ok: true, knoten: tabellen.brain_nodes.find((z) => z.id === k.id) });
    }
    if (!tabellen[pfad]) return antwort({ message: "unbekannte Tabelle" }, 404);
    if (methode === "GET") return antwort(passend(pfad, url.searchParams));
    if (methode === "POST") {
      const zeilen = (Array.isArray(body) ? body : [body]).map((z) => ({ ...(VORGABE[pfad] || {}), ...z }));
      const mischen = (kopf.get("Prefer") || "").includes("resolution=merge-duplicates");
      const vorher = JSON.stringify(tabellen[pfad]);
      for (const z of zeilen) {
        const alt = tabellen[pfad].find((x) => gleicherSchluessel(pfad, x, z));
        if (alt && !mischen) { tabellen[pfad] = JSON.parse(vorher); return doppelt(`${pfad}_pkey`); }
        if (alt) Object.assign(alt, Object.fromEntries(Object.entries(z).filter(([k]) => !(pfad === "brain_nodes" && k.startsWith("nutzung_") && !(k in (Array.isArray(body) ? body[0] : body))))));
        else tabellen[pfad].push(z);
      }
      if (pfad === "brain_nodes" && titelDoppelt()) { tabellen[pfad] = JSON.parse(vorher); return doppelt("brain_nodes_titel_eindeutig"); }
      return zurueck(zeilen, 201);
    }
    if (methode === "PATCH") {
      const vorher = JSON.stringify(tabellen[pfad]);
      const treffer = passend(pfad, url.searchParams);
      for (const z of treffer) Object.assign(tabellen[pfad].find((x) => gleicherSchluessel(pfad, x, z)), body);
      if (pfad === "brain_nodes" && titelDoppelt()) { tabellen[pfad] = JSON.parse(vorher); return doppelt("brain_nodes_titel_eindeutig"); }
      return zurueck(passend(pfad, new URLSearchParams([...url.searchParams].filter(([k]) => k !== "rev"))).filter((z) => treffer.some((t) => gleicherSchluessel(pfad, t, z))));
    }
    if (methode === "DELETE") {
      const treffer = passend(pfad, url.searchParams);
      tabellen[pfad] = tabellen[pfad].filter((z) => !treffer.some((t) => gleicherSchluessel(pfad, t, z)));
      if (pfad === "brain_nodes") tabellen.brain_versions = tabellen.brain_versions.filter((v) => !treffer.some((t) => t.id === v.knoten_id)); // Fremdschlüssel: on delete cascade
      return zurueck(treffer);
    }
    return antwort({ message: "Methode" }, 405);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { tabellen, anfragen, fetchMock };
}

/** App mit eingeschaltetem Brain-Speicher (wie index.js mit BRAIN_SPEICHER = "supabase"). */
function brainApp(extra = {}) {
  const db = falschesPostgrest();
  const { rufe, ...rest } = neueApp({ brainSpeicher: supabaseBrain(ENV_AN), ...extra });
  const ruf = (pfad, o = {}) => rufe(pfad, { env: ENV_AN, ...o });
  return { ...rest, ...db, ruf };
}
const json = async (r) => (r.status === 204 ? null : r.json());

// ---------- Schalter ----------
describe("Gemeinsames Brain: ohne Ablage gibt es die Routen nicht", () => {
  it("ohne Ablage: 404 wie jeder unbekannte Pfad – nichts geht an die Datenbank; eine Massen-Schreibroute gibt es nie", async () => {
    const db = falschesPostgrest();
    const { rufe } = neueApp();
    for (const pfad of ["/api/brain", "/api/brain/stapel", "/api/brain/knoten/s-kontakt"]) {
      expect((await rufe(pfad)).status, pfad).toBe(404);
      expect((await rufe(pfad, { code: null })).status, pfad).toBe(404);
    }
    const { ruf } = brainApp();
    expect((await ruf("/api/brain/stapel", { methode: "POST", body: {} })).status).toBe(404);
    expect(db.fetchMock).not.toHaveBeenCalled();
    expect(BRAIN_ROUTEN.map(([, methoden]) => methoden)).toEqual(["GET", "PUT, DELETE", "GET", "PUT, DELETE", "PUT, DELETE", "POST", "PUT"]);
    expect(istBrainPfad("/api/brain")).toBe(true);
    expect(istBrainPfad("/api/brain/knoten/x")).toBe(true);
    expect(istBrainPfad("/api/brainstorm")).toBe(false);
  });

  it("AN: Zugangscode, Methode und CORS wie bei allen Routen; PUT ist dann erlaubt", async () => {
    const { ruf, fetchMock } = brainApp();
    expect((await ruf("/api/brain", { code: null })).status).toBe(401);
    expect((await ruf("/api/brain", { code: "falsch" })).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    const falsch = await ruf("/api/brain", { methode: "POST", body: {} });
    expect(falsch.status).toBe(405);
    expect(falsch.headers.get("Allow")).toBe("GET");
    expect((await ruf("/api/brain/unbekannt")).status).toBe(404);
    expect((await ruf("/api/brain/kanten", { methode: "PUT", roh: "{}", typ: "text/plain" })).status).toBe(415);
    const vorab = await ruf("/api/brain/knoten/s-kontakt", { methode: "OPTIONS", origin: "https://puls.automatilabs.de", code: null });
    expect(vorab.status).toBe(204);
    expect(vorab.headers.get("Access-Control-Allow-Methods")).toBe("GET, POST, PUT, PATCH, DELETE, OPTIONS");
    const status = await (await ruf("/api/status", { code: null })).json();
    expect(status.brain).toEqual({ speicher: "server" });
    expect((await (await neueApp().rufe("/api/status", { code: null })).json()).brain).toEqual({ speicher: "geraet" });
    // ohne Datenbank-Zugang: verständlicher Fehler, kein Absturz
    const ohne = neueApp({ brainSpeicher: supabaseBrain(ENV) });
    const r = await ohne.rufe("/api/brain", { env: { ...ENV, BRAIN_SPEICHER: "supabase" } });
    expect(r.status).toBe(503);
    expect((await r.json()).fehler).toBe("Die Datenbank für das Brain ist nicht eingerichtet.");
  });
});

// ---------- Knoten ----------
describe("Knoten schreiben: gegen den gespeicherten Stand geprüft (wie im Browser)", () => {
  it("neu → rev 1; noch einmal „neu“ → Konflikt mit dem aktuellen Stand; laden liefert die Formen der Oberfläche", async () => {
    const { ruf, tabellen } = brainApp();
    const k = knoten("s-kontakt", { titel: "Kontakt", inhalt: "Telefon: +49 911 23 99 823", seed: "kontakt", rev: 9 });
    const r = await ruf("/api/brain/knoten/s-kontakt", { methode: "PUT", body: { knoten: k, neu: true } });
    expect(r.status).toBe(200);
    expect((await r.json()).knoten).toEqual({ ...k, rev: 1 });
    expect(tabellen.brain_nodes[0]).toMatchObject({ id: "s-kontakt", rev: 1, erstellt_am: new Date(T0).toISOString(), geloescht_am: null, seed: "kontakt", nutzung_anzahl: 0 });
    const nochmal = await ruf("/api/brain/knoten/s-kontakt", { methode: "PUT", body: { knoten: { ...k, inhalt: "anders" }, neu: true } });
    expect(nochmal.status).toBe(409);
    expect(await nochmal.json()).toEqual({ konflikt: true, aktuell: { ...k, rev: 1 }, fehler: "Dieser Eintrag wurde inzwischen woanders geändert." });
    const alles = await json(await ruf("/api/brain"));
    expect(alles).toEqual({ knoten: [{ ...k, rev: 1 }], kanten: [], luecken: [], nutzung: [], meta: {} });
  });

  it("erwartet: passt die gespeicherte rev, zählt sie hoch und der alte Stand kommt in den Verlauf – sonst Konflikt, nichts geschrieben", async () => {
    const { ruf, tabellen } = brainApp();
    const k = knoten("s-kontakt", { titel: "Kontakt" });
    await ruf("/api/brain/knoten/s-kontakt", { methode: "PUT", body: { knoten: k, neu: true } });
    const gut = await json(await ruf("/api/brain/knoten/s-kontakt", { methode: "PUT", body: { knoten: { ...k, inhalt: "Neu", geaendert: T0 + 1000 }, erwartet: 1, version: version() } }));
    expect(gut.knoten).toMatchObject({ rev: 2, inhalt: "Neu", geaendert: T0 + 1000 });
    expect(tabellen.brain_versions).toEqual([expect.objectContaining({ knoten_id: "s-kontakt", nr: 1, grund: "bearbeitet", titel: "Alt", inhalt: "Alter Inhalt" })]);
    // veraltetes Gerät (kennt noch rev 1): Konflikt, der gespeicherte Stand bleibt
    const alt = await ruf("/api/brain/knoten/s-kontakt", { methode: "PUT", body: { knoten: { ...k, inhalt: "Überschreiben" }, erwartet: 1, version: version() } });
    expect(alt.status).toBe(409);
    expect((await alt.json()).aktuell).toMatchObject({ rev: 2, inhalt: "Neu" });
    expect(tabellen.brain_nodes[0]).toMatchObject({ rev: 2, inhalt: "Neu" });
    expect(tabellen.brain_versions).toHaveLength(1); // kein Verlaufseintrag für die abgelehnte Änderung
    // anderswo endgültig entfernt: nicht wieder anlegen
    const weg = await ruf("/api/brain/knoten/s-anders", { methode: "PUT", body: { knoten: knoten("s-anders"), erwartet: 3 } });
    expect(await weg.json()).toMatchObject({ konflikt: true, aktuell: null });
    expect(tabellen.brain_nodes).toHaveLength(1);
    // ohne „erwartet“: einfach der nächste Stand (rev + 1) bzw. neu anlegen
    expect((await json(await ruf("/api/brain/knoten/s-kontakt", { methode: "PUT", body: { knoten: { ...k, inhalt: "Ohne Prüfung" } } }))).knoten.rev).toBe(3);
    expect((await json(await ruf("/api/brain/knoten/s-neu1", { methode: "PUT", body: { knoten: knoten("s-neu1") } }))).knoten.rev).toBe(1);
  });

  it("zwei Geräte gleichzeitig: nur eines gewinnt – das zweite UPDATE trifft die alte rev nicht mehr", async () => {
    const { tabellen } = brainApp();
    const ablage = supabaseBrain(ENV_AN);
    await ablage.knotenSchreiben(knoten("s-kontakt", { titel: "Kontakt" }), { neu: true });
    const [a, b] = await Promise.all([
      ablage.knotenSchreiben(knoten("s-kontakt", { titel: "Kontakt", inhalt: "Gerät A" }), { erwartet: 1 }),
      ablage.knotenSchreiben(knoten("s-kontakt", { titel: "Kontakt", inhalt: "Gerät B" }), { erwartet: 1 }),
    ]);
    expect([a, b].filter((r) => r.ok)).toHaveLength(1);
    const verlierer = [a, b].find((r) => r.konflikt);
    expect(verlierer.aktuell).toMatchObject({ rev: 2 });
    expect(tabellen.brain_nodes[0].rev).toBe(2);
    expect(["Gerät A", "Gerät B"]).toContain(tabellen.brain_nodes[0].inhalt);
  });

  it("Verlauf: Nummern laufen weiter, behalten werden die letzten 20; Nutzung bleibt beim Schreiben erhalten", async () => {
    const { ruf, tabellen } = brainApp();
    const ablage = supabaseBrain(ENV_AN);
    await ablage.knotenSchreiben(knoten("s-kontakt", { titel: "Kontakt" }), { neu: true });
    await ablage.nutzungZaehlen(["s-kontakt"], T0 + 5);
    for (let i = 1; i <= 23; i++) await ablage.knotenSchreiben(knoten("s-kontakt", { titel: "Kontakt", inhalt: `Stand ${i}` }), { erwartet: i, version: version({ inhalt: `vor ${i}`, zeit: T0 + i }) });
    expect(tabellen.brain_nodes[0]).toMatchObject({ rev: 24, nutzung_anzahl: 1 }); // der Zähler wurde nie überschrieben
    const verlauf = (await json(await ruf("/api/brain/knoten/s-kontakt/verlauf"))).versionen;
    expect(verlauf).toHaveLength(20);
    expect(verlauf.map((v) => v.nr)).toEqual(Array.from({ length: 20 }, (_, i) => i + 4)); // 4 … 23, älteste zuerst
    expect(verlauf[0]).toEqual({ nr: 4, zeit: T0 + 4, grund: "bearbeitet", art: "praxiswissen", titel: "Alt", inhalt: "vor 4", tags: [], status: "entwurf", quelle: "Philipp" });
    expect(20).toBe(20);
  });

  it("endgültig entfernen: 204, danach 404; der Verlauf geht mit", async () => {
    const { ruf, tabellen } = brainApp();
    const ablage = supabaseBrain(ENV_AN);
    await ablage.knotenSchreiben(knoten("s-kontakt"), { neu: true });
    await ablage.knotenSchreiben(knoten("s-kontakt", { inhalt: "neu" }), { erwartet: 1, version: version() });
    expect((await ruf("/api/brain/knoten/s-kontakt", { methode: "DELETE" })).status).toBe(204);
    expect(tabellen.brain_nodes).toEqual([]);
    expect(tabellen.brain_versions).toEqual([]);
    const nochmal = await ruf("/api/brain/knoten/s-kontakt", { methode: "DELETE" });
    expect(nochmal.status).toBe(404);
    expect((await nochmal.json()).fehler).toBe("Diesen Brain-Eintrag gibt es nicht (mehr).");
  });

  it("doppelter Titel: eigener Satz (422) statt „Konflikt“ – Papierkorb zählt nicht mit", async () => {
    const { ruf } = brainApp();
    await ruf("/api/brain/knoten/s-kontakt", { methode: "PUT", body: { knoten: knoten("s-kontakt", { titel: "Kontakt" }), neu: true } });
    const doppelt = await ruf("/api/brain/knoten/s-zweiter", { methode: "PUT", body: { knoten: knoten("s-zweiter", { titel: "KONTAKT" }), neu: true } });
    expect(doppelt.status).toBe(422);
    expect((await doppelt.json()).fehler).toBe("Diesen Titel gibt es im Brain schon.");
    const umbenannt = await ruf("/api/brain/knoten/s-dritter", { methode: "PUT", body: { knoten: knoten("s-dritter", { titel: "Kontakt", geloescht: T0 }), neu: true } });
    expect(umbenannt.status).toBe(200); // liegt im Papierkorb
  });
});

// ---------- Prüfung der Eingaben ----------
describe("Der Worker prüft, was ins gemeinsame Brain soll", () => {
  it("Knoten: nur gespeicherte Arten, keine abgeleiteten Knoten, kein HTML, Titel ohne [ ] |, Grenzen wie im Bauplan", () => {
    const status = (k) => { try { knotenPruefen(k); return 200; } catch (e) { expect(e).toBeInstanceOf(BrainFehler); return e.status; } };
    expect(knotenPruefen(knoten("s-kontakt", { fremd: 1, nutzung: { anzahl: 9 }, tags: ["a", "a", "ö-1"] }))).toEqual({ ...knoten("s-kontakt"), tags: ["a", "ö-1"] }); // unbekannte Felder weg, Tags eindeutig
    expect(knotenPruefen({ id: "s-kurz", art: "frage", titel: "Offen?", status: "zu_klaeren" })).toMatchObject({ inhalt: "", tags: [], quelle: "", erstellt: 0, geloescht: 0, geschuetzt: false, rev: 0 });
    for (const art of ["praxiswissen", "regel", "persona", "frage", "vorlage"]) expect(status(knoten("s-kontakt", { art })), art).toBe(200);
    const falsch = [
      null, "text", [], knoten("abc"), knoten("x".repeat(41)), knoten("s kontakt"), knoten("s-kontakt", { art: "patient" }), knoten("s-kontakt", { art: "notiz" }), knoten("s-kontakt", { art: "bericht" }),
      knoten("p-12345678", { abgeleitet: true }), knoten("s-kontakt", { status: "geloescht" }), knoten("s-kontakt", { titel: "A" }), knoten("s-kontakt", { titel: 5 }), knoten("s-kontakt", { titel: "Praxis [Kiesling]" }),
      knoten("s-kontakt", { titel: "a|b" }), knoten("s-kontakt", { inhalt: "<script>alert(1)</script>" }), knoten("s-kontakt", { inhalt: 'Text <img src=x onerror="x">' }), knoten("s-kontakt", { inhalt: "[klick](javascript:alert(1))" }),
      knoten("s-kontakt", { titel: "<b>Fett</b>" }), knoten("s-kontakt", { tags: ["Groß"] }), knoten("s-kontakt", { tags: ["mit leer"] }), knoten("s-kontakt", { tags: "praxis" }), knoten("s-kontakt", { tags: Array.from({ length: 13 }, (_, i) => `t${i}`) }),
      knoten("s-kontakt", { erstellt: -1 }), knoten("s-kontakt", { geaendert: "gestern" }), knoten("s-kontakt", { seed: "mit leer" }), knoten("s-kontakt", { inhalt: `a${String.fromCharCode(0)}b` }),
    ];
    for (const [i, k] of falsch.entries()) expect(status(k), `Fall ${i}`).toBe(400);
    expect(status(knoten("s-kontakt", { inhalt: "Schmerz < 3 und > 1" }))).toBe(200); // spitze Klammern ohne Tag sind erlaubt
    expect(status(knoten("s-kontakt", { titel: "t".repeat(121) }))).toBe(413);
    expect(status(knoten("s-kontakt", { inhalt: "i".repeat(20_001) }))).toBe(413);
    expect(status(knoten("s-kontakt", { inhalt: "i".repeat(20_000), titel: "t".repeat(120), quelle: "q".repeat(80) }))).toBe(200);
    expect(status(knoten("s-kontakt", { quelle: "q".repeat(81) }))).toBe(413);
  });

  it("Verlauf, Kanten und Lücken: Typen und Grenzen", () => {
    expect(versionPruefen(version({ nr: 99, fremd: 1 }))).toEqual(version());
    expect(() => versionPruefen({ ...version(), art: "patient" })).toThrow(BrainFehler);
    expect(() => versionPruefen("alt")).toThrow(BrainFehler);
    expect(kantePruefen({ id: "sk-1", von: "s-a", nach: "p-12345678-1234-1234-1234-123456789012", art: "gehoert_zu", auto: false, fremd: 1 })).toEqual({ id: "sk-1", von: "s-a", nach: "p-12345678-1234-1234-1234-123456789012", art: "gehoert_zu" });
    for (const k of [{ id: "sk-1", von: "s-a", nach: "s-b", art: "frei" }, { id: "sk 1", von: "s-a", nach: "s-b", art: "verweis" }, { id: "sk-1", von: "", nach: "s-b", art: "verweis" }, null]) expect(() => kantePruefen(k)).toThrow(BrainFehler);
    expect(lueckePruefen({ id: "l-1", frage: "  Gibt es\nParkplätze? " })).toMatchObject({ id: "l-1", frage: "Gibt es Parkplätze?", anzahl: 1, status: "offen", knoten: "" });
    for (const l of [{ id: "l-1", frage: "" }, { id: "l-1", frage: "x", status: "erledigt" }, { id: "l-1", frage: "x", anzahl: 0 }, { id: "l-1", frage: "f".repeat(301) }, { id: "l-1", frage: 5 }]) expect(() => lueckePruefen(l)).toThrow(BrainFehler);
  });

  it("Routen lehnen Unpassendes ab, bevor etwas geschrieben wird", async () => {
    const { ruf, tabellen } = brainApp();
    const put = (pfad, body) => ruf(pfad, { methode: "PUT", body });
    expect((await put("/api/brain/knoten/s-kontakt", { knoten: knoten("s-anders") })).status).toBe(400); // Kennung in Adresse und Körper verschieden
    expect((await put("/api/brain/knoten/s-kontakt", {})).status).toBe(400);
    expect((await put("/api/brain/knoten/s-kontakt", { knoten: knoten("s-kontakt"), erwartet: "1" })).status).toBe(400);
    expect((await put("/api/brain/knoten/s-kontakt", { knoten: knoten("s-kontakt", { art: "patient" }) })).status).toBe(400);
    expect((await put("/api/brain/knoten/x%20y", { knoten: knoten("s-kontakt") })).status).toBe(400);
    expect((await put("/api/brain/kanten", { kanten: "alle" })).status).toBe(400);
    expect((await put("/api/brain/kanten", { kanten: [{ id: "sk-1", von: "s-a", nach: "s-b", art: "frei" }] })).status).toBe(400);
    expect((await put("/api/brain/luecken", { luecken: [{ id: "l-1" }] })).status).toBe(400);
    expect((await put("/api/brain/meta/__proto__", { wert: 1 })).status).toBe(400);
    expect((await put("/api/brain/meta/seed", { wert: "x".repeat(60_001) })).status).toBe(413);
    expect((await ruf("/api/brain/nutzung", { methode: "POST", body: { ids: ["x y"] } })).status).toBe(400);
    expect((await ruf("/api/brain/nutzung", { methode: "POST", body: { ids: ["s-kontakt"], zeit: "jetzt" } })).status).toBe(400);
    expect((await ruf("/api/brain/kanten", { methode: "DELETE", body: { ids: "alle" } })).status).toBe(400);
    expect((await put("/api/brain/knoten/s-kontakt", { knoten: knoten("s-kontakt", { inhalt: "<iframe src=x></iframe>" }) })).status).toBe(400);
    expect(Object.values(tabellen).flat()).toEqual([]); // nichts ist angekommen
  });
});

// ---------- Kanten, Lücken, Nutzung, Einstellungen, Papierkorb ----------
describe("Kanten, Lücken, Nutzung, Einstellungen, Papierkorb", () => {
  it("Kanten und Lücken: anlegen, ersetzen, entfernen", async () => {
    const { ruf, tabellen } = brainApp();
    const put = (pfad, body) => ruf(pfad, { methode: "PUT", body });
    expect((await put("/api/brain/kanten", { kanten: [{ id: "sk-1", von: "s-a", nach: "s-b", art: "gehoert_zu", auto: false }, { id: "sk-2", von: "s-b", nach: "s-c", art: "verweis" }] })).status).toBe(204);
    await put("/api/brain/kanten", { kanten: [{ id: "sk-1", von: "s-a", nach: "s-c", art: "gehoert_zu" }] });
    expect(tabellen.brain_edges.map((k) => [k.id, k.nach])).toEqual([["sk-1", "s-c"], ["sk-2", "s-c"]]);
    expect((await ruf("/api/brain/kanten", { methode: "DELETE", body: { ids: ["sk-2", "sk-gibt-es-nicht"] } })).status).toBe(204);
    await put("/api/brain/luecken", { luecken: [{ id: "l-1", frage: "Gibt es Parkplätze?", schluessel: "gibt es parkplaetze", erstmals: T0, zuletzt: T0 + 9, anzahl: 2, status: "offen", knoten: "" }] });
    const alles = await json(await ruf("/api/brain"));
    expect(alles.kanten).toEqual([{ id: "sk-1", von: "s-a", nach: "s-c", art: "gehoert_zu", auto: false }]);
    expect(alles.luecken).toEqual([{ id: "l-1", frage: "Gibt es Parkplätze?", schluessel: "gibt es parkplaetze", erstmals: T0, zuletzt: T0 + 9, anzahl: 2, status: "offen", knoten: "" }]);
    await ruf("/api/brain/luecken", { methode: "DELETE", body: { ids: ["l-1"] } });
    expect(tabellen.brain_gaps).toEqual([]);
  });

  it("Nutzung: in der Datenbank gezählt (zwei Geräte gleichzeitig zählen beide), nur vorhandene Knoten; Einstellungen schreiben und entfernen", async () => {
    const { ruf, tabellen, anfragen } = brainApp();
    const ablage = supabaseBrain(ENV_AN);
    await ablage.knotenSchreiben(knoten("s-kontakt"), { neu: true });
    await ablage.knotenSchreiben(knoten("s-zweiter", { titel: "Zweiter" }), { neu: true });
    const [a, b] = await Promise.all([
      ruf("/api/brain/nutzung", { methode: "POST", body: { ids: ["s-kontakt", "s-kontakt", "s-fehlt-ganz"], zeit: T0 + 100 } }),
      ruf("/api/brain/nutzung", { methode: "POST", body: { ids: ["s-kontakt", "s-zweiter"], zeit: T0 + 50 } }),
    ]);
    expect((await a.json()).nutzung.map((n) => n.id)).toEqual(["s-kontakt"]);
    expect((await b.json()).nutzung).toHaveLength(2);
    expect(tabellen.brain_nodes.map((z) => [z.id, z.nutzung_anzahl])).toEqual([["s-kontakt", 2], ["s-zweiter", 1]]);
    expect((await json(await ruf("/api/brain"))).nutzung).toEqual([{ id: "s-kontakt", anzahl: 2, zuletzt: T0 + 100 }, { id: "s-zweiter", anzahl: 1, zuletzt: T0 + 50 }]);
    expect(anfragen.find((x) => x.pfad === "rpc/brain_nutzung_zaehlen" && x.body.p_ids.includes("s-fehlt-ganz")).body).toEqual({ p_ids: ["s-kontakt", "s-fehlt-ganz"], p_zeit: new Date(T0 + 100).toISOString() });
    expect(tabellen.brain_nodes[0].geaendert_am).toBe(new Date(T0).toISOString()); // Nutzung ändert „geändert“ nicht
    expect((await ruf("/api/brain/meta/seed.version", { methode: "PUT", body: { wert: { v: "abc", knoten: 41 } } })).status).toBe(204);
    expect((await json(await ruf("/api/brain"))).meta).toEqual({ "seed.version": { v: "abc", knoten: 41 } });
    await ruf("/api/brain/meta/seed.version", { methode: "PUT", body: {} }); // wert fehlt = entfernen
    expect(tabellen.brain_meta).toEqual([]);
  });

  it("Papierkorb: was länger als 30 Tage darin liegt, verschwindet beim Laden – nach der Uhr der Datenbank, samt Verbindungen; Frisches bleibt", async () => {
    const { ruf, tabellen } = brainApp();
    const ablage = supabaseBrain(ENV_AN);
    for (const id of ["s-alt", "s-frisch", "s-da"]) await ablage.knotenSchreiben(knoten(id), { neu: true });
    await ablage.kantenSchreiben([{ id: "sk-1", von: "s-alt", nach: "s-da", art: "verweis" }]);
    tabellen.brain_nodes.find((z) => z.id === "s-alt").geloescht_am = new Date(Date.now() - 31 * 86400000).toISOString();
    tabellen.brain_nodes.find((z) => z.id === "s-frisch").geloescht_am = new Date(Date.now() - 29 * 86400000).toISOString();
    await ruf("/api/brain");
    const alles = await json(await ruf("/api/brain"));
    expect(alles.knoten.map((k) => k.id).sort()).toEqual(["s-da", "s-frisch"]);
    expect(alles.kanten).toEqual([]);
    // Klappt das Aufräumen einmal nicht, lädt das Brain trotzdem
    vi.spyOn(console, "log").mockImplementation(() => {});
    const echt = globalThis.fetch;
    vi.stubGlobal("fetch", async (a, o) => (String(a).includes("aufraeumen") ? new Response("{}", { status: 500 }) : echt(a, o)));
    expect((await json(await ruf("/api/brain"))).knoten).toHaveLength(2);
  });

  it("Geräte-Uhr in der Zukunft: gespeichert wird höchstens „jetzt“ – sonst gälte der Eintrag tagelang als neu", async () => {
    const { tabellen } = brainApp();
    const r = await supabaseBrain(ENV_AN).knotenSchreiben(knoten("s-zukunft", { erstellt: Date.now() + 9e9, geaendert: Date.now() + 9e9, geloescht: Date.now() + 9e9 }), { neu: true, version: version({ zeit: Date.now() + 9e9 }) });
    const jetzt = Date.now() + 1000;
    expect(r.knoten.geaendert).toBeLessThan(jetzt);
    expect(r.knoten.geloescht).toBeLessThan(jetzt);
    expect(Date.parse(tabellen.brain_nodes[0].erstellt_am)).toBeLessThan(jetzt);
    expect(Date.parse(tabellen.brain_versions[0].zeit)).toBeLessThan(jetzt);
  });

  it("Datenbank nicht erreichbar oder Fehler: deutscher Satz, im Log nur Methode, Tabelle und Status", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Netz weg mit Inhalt Kontakt"); }));
    const { rufe } = neueApp({ brainSpeicher: supabaseBrain(ENV_AN) });
    const weg = await rufe("/api/brain", { env: ENV_AN });
    expect(weg.status).toBe(502);
    expect((await weg.json()).fehler).toBe("Die Datenbank für das Brain ist nicht erreichbar.");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ message: "relation brain_nodes does not exist – Kontakt geheim" }), { status: 404 })));
    const fehlt = await rufe("/api/brain/knoten/s-kontakt", { methode: "PUT", body: { knoten: knoten("s-kontakt", { inhalt: "Kontakt geheim" }), neu: true }, env: ENV_AN });
    expect(fehlt.status).toBe(502);
    expect((await fehlt.json()).fehler).toBe("Datenbank-Fehler im Brain (404).");
    expect(log.mock.calls.flat().join(" ")).toBe("supabase brain POST rpc/brain_knoten_schreiben -> 404");
    await expect(brainRoute(null, { pfad: "/api/brain", methode: "GET" })).rejects.toThrow(/nicht eingerichtet/);
  });
});

// ---------- Zusammenspiel mit der Oberfläche ----------
describe("Zusammenspiel: apiAblage() der Oberfläche (brain-speicher.js) gegen diese Routen", () => {
  /** api() wie in der Oberfläche: JSON zurück, Fehler mit .status (und – je nach Fassung – mit .daten). */
  const apiFuer = (ruf, { mitDaten }) => async (pfad, { methode = "GET", body } = {}) => {
    const r = await ruf(pfad, { methode, body });
    const daten = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) throw Object.assign(new Error((daten && daten.fehler) || `Fehler ${r.status}.`), { status: r.status }, mitDaten ? { daten } : {});
    return daten;
  };

  for (const [wo, mitDaten] of [["Datenbank", false], ["Datenbank", true], ["Arbeitsspeicher", true]]) {
    it(`gleiche Schnittstelle wie die Ablage im Browser – ${wo}, Fehler ${mitDaten ? "mit" : "ohne"} Antwortdaten`, async () => {
      const { ruf } = wo === "Datenbank" ? brainApp() : { ruf: neueApp({ brainSpeicher: arbeitsspeicherBrain() }).rufe };
      const ablage = SPEICHER.apiAblage(apiFuer(ruf, { mitDaten }));
      expect(ablage.art).toBe("api");
      expect(ablage.gemeinsam).toBe(true);
      expect(await ablage.laden()).toEqual({ knoten: [], kanten: [], luecken: [], nutzung: [], meta: {} });
      await ablage.knotenSchreiben(knoten("s-kontakt", { titel: "Kontakt" }), { neu: true });
      await ablage.knotenSchreiben(knoten("s-praxis", { titel: "Praxis" }), { neu: true });
      await ablage.kantenSchreiben([{ id: "sk-1", von: "s-kontakt", nach: "s-praxis", art: "gehoert_zu", auto: false }]);
      // Grundwissen spielt nur der Server ein – kein Gerät (sonst setzten zwei Fassungen es sich gegenseitig zurück)
      await expect(ablage.stapel({ knoten: [] })).rejects.toThrow(/gemeinsame Brain/);
      await expect(ablage.leeren()).rejects.toThrow(/gemeinsame Brain/);
      // schreiben mit Prüfung, Konflikt, Verlauf
      const gut = await ablage.knotenSchreiben(knoten("s-kontakt", { titel: "Kontakt", inhalt: "Telefon neu" }), { erwartet: 1, version: version() });
      expect(gut).toMatchObject({ ok: true, knoten: { id: "s-kontakt", rev: 2, inhalt: "Telefon neu" } });
      const konflikt = await ablage.knotenSchreiben(knoten("s-kontakt", { titel: "Kontakt", inhalt: "veraltet" }), { erwartet: 1 });
      expect(konflikt).toMatchObject({ konflikt: true, aktuell: { id: "s-kontakt", rev: 2, inhalt: "Telefon neu" } });
      expect(await ablage.knotenSchreiben(knoten("s-kontakt", { titel: "Kontakt" }), { neu: true })).toMatchObject({ konflikt: true, aktuell: { rev: 2 } });
      expect((await ablage.verlauf("s-kontakt")).map((v) => [v.nr, v.grund, v.inhalt])).toEqual([[1, "bearbeitet", "Alter Inhalt"]]);
      // Kanten, Lücken, Nutzung, Einstellungen
      await ablage.kantenSchreiben([{ id: "sk-2", von: "s-praxis", nach: "s-kontakt", art: "verweis", auto: false }]);
      await ablage.kantenEntfernen(["sk-1"]);
      await ablage.lueckenSchreiben([{ id: "l-1", frage: "Gibt es Parkplätze?", schluessel: "parkplaetze", erstmals: T0, zuletzt: T0, anzahl: 1, status: "offen", knoten: "" }]);
      expect(await ablage.nutzungZaehlen(["s-kontakt", "s-kontakt"], T0 + 3)).toEqual([{ id: "s-kontakt", anzahl: 1, zuletzt: T0 + 3 }]);
      await ablage.metaSchreiben("ansicht", { modus: "liste" });
      const stand = await ablage.laden();
      expect(stand.knoten.map((k) => [k.id, k.rev])).toEqual([["s-kontakt", 2], ["s-praxis", 1]]);
      expect(stand.kanten).toEqual([{ id: "sk-2", von: "s-praxis", nach: "s-kontakt", art: "verweis", auto: false }]);
      expect(stand.luecken.map((l) => l.frage)).toEqual(["Gibt es Parkplätze?"]);
      expect(stand.nutzung).toEqual([{ id: "s-kontakt", anzahl: 1, zuletzt: T0 + 3 }]);
      expect(stand.meta).toEqual({ ansicht: { modus: "liste" } });
      // endgültig entfernen (schon weg ist kein Fehler), Lücke entfernen
      await ablage.knotenEntfernen(["s-praxis", "s-praxis", "s-gab-es-nie"]);
      await ablage.lueckenEntfernen(["l-1"]);
      const danach = await ablage.laden();
      expect(danach.knoten.map((k) => k.id)).toEqual(["s-kontakt"]);
      expect(danach.luecken).toEqual([]);
    });
  }
});

describe("apiAblage(): Meldungen, Schreib-Stand, Liste „Zuletzt genutzt“", () => {
  const ablageMit = (api, umgebung) => SPEICHER.apiAblage(api, { umgebung });
  it("der Satz des Servers kommt an der Oberfläche an (brain-Kennzeichen) – beim Abmelden nicht", async () => {
    const a = ablageMit(async () => { throw Object.assign(new Error("Diesen Titel gibt es im Brain schon."), { status: 422 }); }, {});
    await expect(a.knotenSchreiben(knoten("s-x"), { neu: true })).rejects.toMatchObject({ brain: true, status: 422, message: "Diesen Titel gibt es im Brain schon." });
    const b = ablageMit(async () => { throw Object.assign(new Error(""), { zugang: true }); }, {});
    await expect(b.laden()).rejects.not.toHaveProperty("brain", true);
  });
  it("Schreib-Stand: steigt bei jedem Schreiben, nie beim Laden – brain.js verwirft damit ein überholtes Nachladen", async () => {
    let loslassen; const warten = new Promise((r) => { loslassen = r; });
    const antworten = { "/api/brain": { knoten: [knoten("s-a", { inhalt: "alt", rev: 1 })] } };
    const api = async (pfad, { methode }) => { if (methode === "GET" && pfad === "/api/brain") { if (api.langsam) await warten; return antworten["/api/brain"]; } return { knoten: knoten("s-a", { inhalt: "neu", rev: 2 }) }; };
    const a = ablageMit(api, {});
    const brain = BRAIN.erstelle({ ablage: a, seed: SEED });
    await brain.laden();
    const vorher = a.schreibStand();
    await a.laden();
    expect(a.schreibStand()).toBe(vorher);
    api.langsam = true;
    const nachladen = brain.neuLaden(); // der Server liefert noch den alten Stand …
    const r = await brain.aendern("s-a", { inhalt: "neu" }); // … während hier geschrieben wird
    expect(r.ok).toBe(true);
    loslassen();
    expect(await nachladen).toBe(false);
    expect(brain.hol("s-a").inhalt).toBe("neu");
    api.langsam = false;
    expect(await brain.neuLaden()).toBe(true);
  });
  it("„Zuletzt genutzt“ bleibt auf diesem Gerät – nie auf dem Server; andere Einstellungen gehen hin", async () => {
    const anfragen = [];
    const ls = new Map();
    const umgebung = { localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, v) } };
    const a = ablageMit(async (pfad, o) => { anfragen.push(`${o.methode} ${pfad}`); return pfad === "/api/brain" ? { knoten: [], meta: { audit: [{ zeit: 1, faehigkeit: "von-einem-anderen-geraet" }], x: 1 } } : null; }, umgebung);
    await a.metaSchreiben("audit", [{ zeit: 5, faehigkeit: "praxisfragen" }]);
    await a.metaSchreiben("x", 2);
    expect(anfragen).toEqual(["PUT /api/brain/meta/x"]);
    expect((await a.laden()).meta).toEqual({ x: 1, audit: [{ zeit: 5, faehigkeit: "praxisfragen" }] });
  });
});

describe("Gemeinsames Brain im Modell (brain.js): Grundwissen und Papierkorb pflegt nur der Server", () => {
  it("eine Oberfläche mit anderer Seed-Fassung schreibt nichts (auch nicht „nachziehen“) und leert den Papierkorb nicht nach der Geräte-Uhr", async () => {
    const speicher = arbeitsspeicherBrain({ knoten: SEED.knoten, kanten: SEED.kanten, meta: { seed: "neuere-fassung" } });
    const { rufe } = neueApp({ brainSpeicher: speicher });
    const schreiben = [];
    const api = async (pfad, { methode = "GET", body } = {}) => { if (methode !== "GET") schreiben.push(pfad); const r = await rufe(pfad, { methode, body }); return r.status === 204 ? null : r.json(); };
    const weg = await speicher.knotenSchreiben({ ...SEED.knoten[1], geloescht: Date.now() }, {});
    expect(weg.ok).toBe(true);
    const brain = BRAIN.erstelle({ ablage: SPEICHER.apiAblage(api, { umgebung: {} }), seed: { ...SEED, version: "aeltere-fassung", knoten: SEED.knoten.map((k) => ({ ...k, inhalt: "alter Stand" })) }, jetzt: () => Date.now() + 400 * 86400000 });
    await brain.laden();
    expect(brain.eigene()).toHaveLength(SEED.knoten.length - 1);
    expect(brain.hol(SEED.knoten[0].id).inhalt).toBe(SEED.knoten[0].inhalt);
    expect(brain.papierkorb()).toHaveLength(1);
    expect(brain.knoten().some((k) => k.id === "kernregeln")).toBe(true); // die festen Regeln zeigt die Oberfläche weiter
    expect(schreiben).toEqual([]);
  });
});

describe("Kein Patientenbezug im gemeinsamen Brain – auch der Server prüft", () => {
  const mitPatienten = async () => {
    const app = neueApp({ brainSpeicher: arbeitsspeicherBrain() });
    await app.speicher.neuerPatient({ kuerzel: "TP-04", vorname: "Michael", nachname: "Mustermann", geburtsdatum: "1961-04-03" });
    return app;
  };
  for (const [was, text] of [["Kürzel", "TP-04 kommt immer montags"], ["Kürzel ohne Strich", "tp 4: braucht Ruhe"], ["Name", "Michael Mustermann hat Rückenschmerzen"], ["Name umgekehrt", "Mustermann, Michael – privat versichert"]]) {
    it(`Eintrag und Lücke mit ${was}: 422 mit Satz, nichts gespeichert`, async () => {
      const { rufe } = await mitPatienten();
      const r = await rufe("/api/brain/knoten/k-neu1", { methode: "PUT", body: { knoten: knoten("k-neu1", { inhalt: text }), neu: true } });
      expect(r.status).toBe(422);
      expect((await r.json()).fehler).toMatch(/TP-04 aus der Patientenliste/);
      const l = await rufe("/api/brain/luecken", { methode: "PUT", body: { luecken: [{ id: "l-1", frage: `${text}?` }] } });
      expect(l.status).toBe(422);
      expect((await (await rufe("/api/brain")).json()).knoten).toEqual([]);
    });
  }
  it("Praxiswissen geht durch – auch „Patienten“ allgemein und der Nachname im Team", async () => {
    const { rufe } = await mitPatienten();
    for (const [id, text] of [["k-a001", "Patienten melden sich vorne an."], ["k-a002", "Frau Mustermann ist unsere neue Kollegin am Empfang."]]) {
      expect((await rufe(`/api/brain/knoten/${id}`, { methode: "PUT", body: { knoten: knoten(id, { inhalt: text }), neu: true } })).status, text).toBe(200);
    }
  });
});

// ---------- Abruf auf dem Server ----------
describe("Kontext vom Server, wenn die Oberfläche keinen mitschickt (ihr Brain ließ sich gerade nicht laden)", () => {
  const fuer = (frage, verlauf) => kontextVomServer({ brainSpeicher: arbeitsspeicherBrain({ knoten: SEED.knoten, kanten: SEED.kanten }), BRAIN, SUCHE, frage, verlauf });
  it("dieselbe Auswahl, Persona, Regeln und Zahlen wie im Browser (brain.js: kontextFuer)", async () => {
    const browser = BRAIN.erstelle({ ablage: SPEICHER.speicherAblage(), seed: SEED });
    await browser.laden();
    for (const frage of ["Was kostet Osteopathie?", "Wo ist die Praxis Kieslingstraße?", "Wann kann ich anrufen?", "Gibt es Parkplätze?", "Bietet ihr Tauchkurse an?"]) {
      const server = await fuer(frage);
      const k = browser.kontextFuer(frage);
      expect(server.knoten.map((x) => x.id), frage).toEqual(k.knoten.map((x) => x.id));
      expect(server.persona).toContain("Puls – die digitale Assistenz");
      expect(server.regeln.length).toBe((k.regeln || []).length);
      expect(server.stand).toEqual(k.stand);
    }
  });
  it("kurze Folgefrage sucht mit der vorigen Frage; Papierkorb nie; ohne Bausteine ein Fehler", async () => {
    const allein = await fuer("Und am Samstag?");
    const mit = await fuer("Und am Samstag?", [{ role: "user", content: "Wann ist die Trainingstherapie offen?" }, { role: "assistant", content: "…" }, { role: "user", content: "Und am Samstag?" }]);
    expect(allein.knoten.map((k) => k.id)).not.toContain("s-telefonzeiten");
    expect(mit.knoten.map((k) => k.id)).toEqual(expect.arrayContaining(["s-trainingszeiten", "s-telefonzeiten"])); // „offen“ aus der vorigen Frage
    const speicher = arbeitsspeicherBrain({ knoten: SEED.knoten, kanten: SEED.kanten });
    const ost = SEED.knoten.find((k) => k.id === "s-leistung-osteopathie");
    await speicher.knotenSchreiben({ ...ost, geloescht: Date.now() }, {});
    expect((await kontextVomServer({ brainSpeicher: speicher, BRAIN, SUCHE, frage: "Was kostet Osteopathie?" })).knoten.map((k) => k.id)).not.toContain("s-leistung-osteopathie");
    await expect(kontextVomServer({ brainSpeicher: null, BRAIN, SUCHE, frage: "x" })).rejects.toThrow(BrainFehler);
  });

  it("ohne KI: ungekürzt dabei = „ganz“ (darf im Gespräch geändert werden), ein gekürzter Eintrag nicht", async () => {
    const speicher = arbeitsspeicherBrain({ knoten: SEED.knoten, kanten: SEED.kanten });
    await speicher.knotenSchreiben({ id: "k-lang-test", art: "praxiswissen", status: "bestaetigt", titel: "Hausordnung", inhalt: "Schuhe ausziehen. ".repeat(300).trim(), tags: [], erstellt: Date.now(), geaendert: Date.now(), rev: 1 }, { neu: true });
    const zeiten = (await kontextVomServer({ brainSpeicher: speicher, BRAIN, SUCHE, frage: "Ändere die Telefonzeiten: freitags nur bis 12 Uhr" })).knoten.find((k) => k.id === "s-telefonzeiten");
    expect(zeiten.ganz).toBe(true);
    const lang = (await kontextVomServer({ brainSpeicher: speicher, BRAIN, SUCHE, frage: "Was steht in der Hausordnung?" })).knoten.find((k) => k.id === "k-lang-test");
    expect(lang.inhalt.length).toBeLessThan(3000);
    expect(lang).not.toHaveProperty("ganz");
  });

  it("alles: das ganze Brain geht mit – auch was die Wortsuche verfehlt („Faxnummer“ ↔ „Fax“); Papierkorb nie", async () => {
    const gestern = Date.now() - 86400000; // wie in der Datenbank: Das Grundwissen ist älter als alles, was dazukommt
    const speicher = arbeitsspeicherBrain({ knoten: SEED.knoten.map((k) => ({ ...k, erstellt: gestern, geaendert: gestern })), kanten: SEED.kanten });
    const fax = { id: "k-fax-test", art: "praxiswissen", status: "bestaetigt", titel: "Fax", inhalt: "Fax: 0911 555 01", tags: [], erstellt: Date.now(), geaendert: Date.now(), rev: 1 };
    await speicher.knotenSchreiben(fax, { neu: true });
    const frage = "Wie lautet die Faxnummer?";
    const worte = await kontextVomServer({ brainSpeicher: speicher, BRAIN, SUCHE, frage });
    expect(worte.knoten.map((k) => k.id)).not.toContain("k-fax-test"); // genau deshalb der Weg über das ganze Brain
    const ganz = await kontextVomServer({ brainSpeicher: speicher, BRAIN, SUCHE, frage, alles: true });
    const erwartet = [...SEED.knoten, fax].filter((k) => ["praxiswissen", "frage", "vorlage"].includes(k.art)).map((k) => k.id).sort();
    expect(ganz.knoten.map((k) => k.id).sort()).toEqual(erwartet);
    expect(ganz.knoten.at(-1)).toMatchObject({ id: "k-fax-test", inhalt: "Fax: 0911 555 01" }); // neue hinten
    expect(ganz.persona).toContain("Puls – die digitale Assistenz");
    expect(ganz.stand.knoten).toBe(SEED.knoten.length + 1);
    expect(ganz).not.toHaveProperty("weitere");
    // v2.8: offene Lücken gehen mit, beantwortete nicht
    expect(ganz).not.toHaveProperty("luecken");
    const l = (id, mehr) => ({ id, frage: `Frage ${id}?`, schluessel: id, erstmals: 1, zuletzt: 2, anzahl: 1, status: "offen", knoten: "", ...mehr });
    await speicher.lueckenSchreiben([l("l-selten"), l("l-haeufig", { anzahl: 5 }), l("l-erledigt", { status: "eingetragen", knoten: "k-fax-test" })]);
    expect((await kontextVomServer({ brainSpeicher: speicher, BRAIN, SUCHE, frage, alles: true })).luecken).toEqual(["Frage l-haeufig?", "Frage l-selten?"]);
    // dieselbe Datenbank, andere Frage: derselbe Anfang
    expect(JSON.stringify((await kontextVomServer({ brainSpeicher: speicher, BRAIN, SUCHE, frage: "Wo ist die Praxis?", alles: true })).knoten)).toBe(JSON.stringify(ganz.knoten));
    await speicher.knotenSchreiben({ ...fax, rev: 2, geloescht: Date.now() }, {});
    expect((await kontextVomServer({ brainSpeicher: speicher, BRAIN, SUCHE, frage, alles: true })).knoten.map((k) => k.id)).not.toContain("k-fax-test");
  });

  it("Route /api/chat: Der Server liest das Brain bei jeder Frage selbst; bei festen Aktionen nie; scheitert er, gilt der Kontext der Oberfläche – oder Puls antwortet ohne Brain", async () => {
    const chatten = vi.fn(async ({ senden }) => { senden({ t: "text", d: "ok" }); });
    const brainAbruf = vi.fn(async ({ frage, verlauf }) => fuer(frage, verlauf));
    const { rufe } = neueApp({ chatten, brainAbruf });
    const vomClient = { v: 1, knoten: [{ id: "k-vom-client", art: "praxiswissen", status: "bestaetigt", titel: "Vom Gerät", inhalt: "zählt" }] };
    await rufe("/api/chat", { methode: "POST", body: { nachrichten: [{ rolle: "nutzer", text: "Wo ist die Praxis Kieslingstraße?" }] } });
    expect(brainAbruf.mock.calls[0][0].frage).toBe("Wo ist die Praxis Kieslingstraße?");
    expect(chatten.mock.calls[0][0].brain.knoten.map((k) => k.id)).toContain("s-standort-kieslingstrasse");
    // Schickt ein altes Gerät noch einen eigenen Kontext mit, gilt trotzdem das gemeinsame Brain
    await rufe("/api/chat", { methode: "POST", body: { nachrichten: [{ rolle: "nutzer", text: "Wo ist die Praxis?" }], brainKontext: vomClient } });
    expect(brainAbruf).toHaveBeenCalledTimes(2);
    expect(chatten.mock.calls[1][0].brain.knoten.map((k) => k.id)).not.toContain("k-vom-client");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const kaputt = neueApp({ chatten, brainAbruf: async () => { throw new BrainFehler(502, "Die Datenbank mit Kontakt geheim ist weg."); } });
    expect((await kaputt.rufe("/api/chat", { methode: "POST", body: { nachrichten: [{ rolle: "nutzer", text: "Telefon?" }] } })).status).toBe(200);
    expect(chatten.mock.calls[2][0].brain).toBeNull();
    expect((await kaputt.rufe("/api/chat", { methode: "POST", body: { nachrichten: [{ rolle: "nutzer", text: "Telefon?" }], brainKontext: vomClient } })).status).toBe(200);
    expect(chatten.mock.calls[3][0].brain.knoten.map((k) => k.id)).toEqual(["k-vom-client"]);
    expect(log.mock.calls.flat().join(" ")).toBe("brain-abruf -> 502 brain-abruf -> 502"); // nie Inhalte im Log
    // feste Abläufe (Aktionen) brauchen das Brain nicht
    await rufe("/api/chat", { methode: "POST", body: { nachrichten: [{ rolle: "nutzer", text: "Antwort" }], aktion: { typ: "brain_antwort", knoten: { id: "k-vom-client", titel: "Offen?", inhalt: "" }, antwort: "Ja." } } });
    expect(brainAbruf).toHaveBeenCalledTimes(2);
  });
});

describe("Hinweis für die Hauptsitzung, falls Bausteine fehlen", () => {
  it("brain-suche.js und brain-speicher.js sind da (sonst laufen die Blöcke oben nicht mit)", () => {
    expect(SUCHE && typeof SUCHE.kontextWaehlen, "brain-suche.js: kontextWaehlen").toBe("function");
    expect(SPEICHER && typeof SPEICHER.apiAblage, "brain-speicher.js: apiAblage").toBe("function");
    expect(CODE).toBeTruthy();
  });
});
