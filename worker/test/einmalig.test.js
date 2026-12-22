// v2.12 „genau einmal“: feste Notiz-ID vom Gerät (Worker und Demo gleich) und was in Gesprächen aufs Netz wartet
// (gespraeche.js, kern.js). Nur erfundene Testdaten.
import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ENV, neueApp } from "./hilfen.js";
import { erstelleApp } from "../src/app.js";
import { supabaseSpeicher } from "../src/speicher.js";

const require = createRequire(import.meta.url);
const DEMO = require("../../demo.js");
const G = require("../../gespraeche.js");
const K = require("../../kern.js");

afterEach(() => vi.unstubAllGlobals());

const ID = "11111111-2222-4333-8444-555555555555";
const INHALT = { befund: ["Flexion Knie rechts bis 90°"], massnahmen: ["MT 20 min"] };
const ANDERS = { befund: ["Flexion Knie rechts bis 95°"], massnahmen: ["MT 20 min"] };
const ROH = "Knie rechts, Flexion bis 90 Grad";

/** Beide Server hinter derselben Schnittstelle: rufe → { status, daten }. */
const SERVER = {
  Worker: async () => {
    const { rufe } = neueApp();
    const ruf = async (pfad, methode = "GET", body) => { const r = await rufe(pfad, { methode, body }); return { status: r.status, daten: r.status === 204 ? null : await r.json() }; };
    const patient = async (kuerzel) => (await ruf("/api/patienten", "POST", { kuerzel, pseudonym: "Testfall (fiktiv)" })).daten.patient.id;
    const eins = await patient("TP-01");
    const zwei = await patient("TP-02");
    return { ruf, eins, zwei, neu: 201, anzahl: async () => (await ruf("/api/notizen")).daten.notizen.length };
  },
  Demo: async () => {
    const api = DEMO.erstelleApi({ ablage: DEMO.speicherAblage(), verzoegerung: false });
    const ruf = async (pfad, methode = "GET", body) => {
      // die Demo kennt keine Statuscodes bei Erfolg – neu oder schon da sagt „schonDa“
      try { const daten = await api.anfrage(pfad, { methode, body }); return { status: daten && daten.schonDa ? 200 : methode === "POST" ? 201 : 200, daten }; }
      catch (e) { return { status: e.status, daten: { fehler: e.message } }; }
    };
    const { patienten } = await api.anfrage("/api/patienten");
    const vorher = (await api.anfrage("/api/notizen")).notizen.length;
    return { ruf, eins: patienten[0].id, zwei: patienten[1].id, anzahl: async () => (await api.anfrage("/api/notizen")).notizen.length - vorher };
  },
};

describe.each(Object.entries(SERVER))("%s: POST /api/notizen mit fester ID", (name, neu) => {
  async function start() {
    const s = await neu();
    const speichern = (extra = {}) => s.ruf("/api/notizen", "POST", { id: ID, patient_id: s.eins, rohtext: ROH, strukturiert: INHALT, ...extra });
    const lesen = async () => (await s.ruf(`/api/notizen/${ID}`)).daten.notiz;
    return { ...s, speichern, lesen };
  }

  it("neu → 201 unter genau dieser ID", async () => {
    const s = await start();
    const r = await s.speichern();
    expect(r.status).toBe(201);
    expect(r.daten.notiz.id).toBe(ID);
    expect(r.daten.schonDa).toBeUndefined();
    expect(await s.anzahl()).toBe(1);
  });

  it("noch einmal dasselbe → 200 mit schonDa, nur EINE Notiz", async () => {
    const s = await start();
    const erste = (await s.speichern()).daten.notiz;
    const r = await s.speichern();
    expect(r.status).toBe(200);
    expect(r.daten.schonDa).toBe(true);
    expect(r.daten.notiz).toMatchObject({ id: ID, rohtext: ROH, erstellt_am: erste.erstellt_am });
    expect(await s.anzahl()).toBe(1);
  });

  it("gleicher Patient, inzwischen korrigierter Entwurf, Notiz nie geändert → aktualisiert, eine Notiz", async () => {
    const s = await start();
    await s.speichern();
    const r = await s.speichern({ strukturiert: ANDERS, rohtext: "Knie rechts, Flexion bis 95 Grad" });
    expect(r.status).toBe(200);
    expect(r.daten.schonDa).toBe(true);
    const n = await s.lesen();
    expect(n.strukturiert.befund).toEqual(ANDERS.befund);
    expect(n.rohtext).toBe("Knie rechts, Flexion bis 95 Grad");
    expect(await s.anzahl()).toBe(1);
    // die Suche findet den neuen Stand
    expect((await s.ruf(`/api/notizen?patient_id=${s.eins}&q=95`)).daten.notizen.map((x) => x.id)).toContain(ID);
  });

  it("inzwischen in der Notiz geändert → 409 mit Klartext, die Änderung bleibt; derselbe Stand noch einmal → 200", async () => {
    const s = await start();
    await s.speichern();
    expect((await s.ruf(`/api/notizen/${ID}`, "PATCH", { strukturiert: ANDERS })).status).toBe(200);
    const r = await s.speichern();
    expect(r.status).toBe(409);
    expect(r.daten.fehler).toBe("Diese Notiz ist schon gespeichert und wurde inzwischen geändert. Bitte im Notizordner nachsehen.");
    expect((await s.lesen()).strukturiert.befund).toEqual(ANDERS.befund);
    expect((await s.speichern({ strukturiert: ANDERS })).status).toBe(200);
    expect(await s.anzahl()).toBe(1);
  });

  it("dieselbe ID bei anderem Patienten → 409, auch bei gleichem Inhalt", async () => {
    const s = await start();
    await s.speichern();
    const r = await s.speichern({ patient_id: s.zwei });
    expect(r.status).toBe(409);
    expect(r.daten.fehler).toMatch(/schon gespeichert/);
    expect((await s.lesen()).patient_id).toBe(s.eins);
    expect(await s.anzahl()).toBe(1);
  });

  it("ohne ID wie bisher: zweimal senden gibt zwei Notizen", async () => {
    const s = await start();
    const a = await s.speichern({ id: undefined });
    const b = await s.speichern({ id: undefined });
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.daten.notiz.id).not.toBe(b.daten.notiz.id);
    expect(await s.anzahl()).toBe(2);
  });

  it("zwei gleichzeitige Anfragen mit derselben ID → genau eine Notiz", async () => {
    const s = await start();
    const antworten = await Promise.all([s.speichern(), s.speichern()]);
    expect(antworten.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(antworten.every((r) => r.daten.notiz.id === ID)).toBe(true);
    expect(await s.anzahl()).toBe(1);
  });

  // Fund der Nacht 21.12.2026: Die Demo prüfte die Form der ID nicht und legte die Notiz unter „keine-uuid“ an
  it("ungültige ID → 400, nichts gespeichert", async () => {
    const s = await start();
    for (const id of ["keine-uuid", 42, `${ID}x`]) {
      const r = await s.speichern({ id });
      expect(r.status, String(id)).toBe(400);
    }
    expect(await s.anzahl()).toBe(0);
  });

  // Fund der Nacht 21.12.2026: Ein Häkchen setzt kein geaendert_am. Ein verspäteter zweiter Versuch galt darum als „nie
  // geändert“ und überschrieb die Notiz mit dem Entwurf – das Häkchen war weg.
  it("in der Notiz abgehakt, dann derselbe Entwurf noch einmal → das Häkchen bleibt", async () => {
    const s = await start();
    const punkt = "Seite unklar";
    const entwurf = { ...INHALT, unklar: [punkt] };
    await s.speichern({ strukturiert: entwurf });
    expect((await s.ruf(`/api/notizen/${ID}`, "PATCH", { pruefpunkt: { punkt, erledigt: true } })).status).toBe(200);
    expect((await s.lesen()).strukturiert.pruefung?.[0]?.erledigt).toBe(true);
    await s.speichern({ strukturiert: entwurf });
    expect((await s.lesen()).strukturiert.pruefung?.[0]?.erledigt).toBe(true);
  });
});

describe("Worker: Status und Datenbank", () => {
  it("/api/status nennt „einmalig“", async () => {
    const { rufe } = neueApp();
    const d = await (await rufe("/api/status", { code: null })).json();
    expect(d.funktionen).toContain("einmalig");
  });

  it("ID null ist ungültig (400)", async () => {
    const { rufe } = neueApp();
    const p = (await (await rufe("/api/patienten", { methode: "POST", body: { kuerzel: "TP-01", pseudonym: "Testfall (fiktiv)" } })).json()).patient;
    expect((await rufe("/api/notizen", { methode: "POST", body: { id: null, patient_id: p.id, rohtext: ROH, strukturiert: INHALT } })).status).toBe(400);
  });

  it("Datenbank meldet 409: vorhandene Zeile lesen (Schlüssel in anderer Reihenfolge zählt als gleich), nichts überschreiben", async () => {
    const PID = "99999999-2222-4333-8444-555555555555";
    const aufrufe = [];
    const zeile = { id: ID, patient_id: PID, rohtext: ROH, strukturiert: { unklar: [], hausaufgaben: [], verlauf: [], massnahmen: INHALT.massnahmen, befund: INHALT.befund }, erstellt_am: "2026-12-22T08:00:00Z", geaendert_am: null };
    vi.stubGlobal("fetch", async (url, opts = {}) => {
      const methode = opts.method || "GET";
      aufrufe.push({ methode, url: String(url), body: opts.body && JSON.parse(opts.body) });
      if (methode === "POST") return new Response("{}", { status: 409 });
      const daten = String(url).includes("/notes?") ? [zeile] : [{ id: PID, kuerzel: "TP-01", pseudonym: "Testfall (fiktiv)" }];
      return new Response(JSON.stringify(daten), { status: 200 });
    });
    const env = { ...ENV, SUPABASE_URL: "https://db.test", SUPABASE_SECRET_KEY: "sb_secret_test" };
    const app = erstelleApp({ speicher: supabaseSpeicher(env), transkribieren: vi.fn(), strukturieren: vi.fn() });
    const r = await app(new Request("https://api.test/api/notizen", { method: "POST", headers: { "X-Puls-Zugang": ENV.PULS_ZUGANGSCODE, "Content-Type": "application/json" }, body: JSON.stringify({ id: ID, patient_id: PID, rohtext: ROH, strukturiert: INHALT }) }), env);
    expect(r.status).toBe(200);
    expect((await r.json()).schonDa).toBe(true);
    expect(aufrufe.find((a) => a.methode === "POST").body.id).toBe(ID);
    expect(aufrufe.some((a) => a.methode === "PATCH")).toBe(false);
  });
});

// ------------------------------------------------------------------
// Gespräche: was noch aufs Netz wartet
// ------------------------------------------------------------------
const nutzer = (id, text, extra = {}) => ({ id, rolle: "nutzer", text, ...extra });
const puls = (id, extra = {}) => ({ id, rolle: "puls", text: "", karten: [], ...extra });
const DIKTAT = { nachrichten: [{ rolle: "nutzer", text: ROH }], aktion: { typ: "diktat" } };
const FRAGE = { nachrichten: [{ rolle: "nutzer", text: "Was steht heute an?" }] };
const entwurf = (extra = {}) => ({ id: "k1", typ: "entwurf", kuerzel: "TP-01", strukturiert: INHALT, ...extra });

describe("antwortWartet und speichernWartet", () => {
  it.each([
    ["am Netz gescheitert (nachsenden)", puls("a", { nachsenden: true, body: FRAGE }), true],
    ["Diktat noch unterwegs", puls("a", { unterwegs: "seite", body: DIKTAT }), true],
    ["Diktat unterwegs, Entwurf schon da", puls("a", { unterwegs: "seite", body: DIKTAT, karten: [entwurf()] }), false],
    ["getippte Frage unterwegs", puls("a", { unterwegs: "seite", body: FRAGE }), false],
    ["getippte Frage mit vorläufigem Netzfehler", puls("a", { unterwegs: "seite", nachsenden: true, body: FRAGE }), false],
    ["fertige Antwort", puls("a", { text: "Gern." }), false],
    ["gescheitert, nur von Hand", puls("a", { fehler: true, body: FRAGE }), false],
    ["Nutzernachricht", nutzer("a", "x", { nachsenden: true }), false],
    ["nichts", null, false],
  ])("antwortWartet: %s", (_name, n, soll) => {
    expect(G.antwortWartet(n)).toBe(soll);
    expect(G.antwortenOffen([n])).toBe(soll ? 1 : 0);
  });

  it.each([
    ["Speichern steht aus", entwurf({ speichernWartet: true }), true],
    ["nie zum Speichern geschickt", entwurf(), false],
    ["inzwischen gespeichert", entwurf({ speichernWartet: true, gespeichert: "n1" }), false],
    ["verworfen", entwurf({ speichernWartet: true, verworfen: true }), false],
    ["andere Karte", { typ: "bericht", speichernWartet: true }, false],
  ])("speichernWartet: %s", (_name, k, soll) => {
    expect(G.speichernWartet(k)).toBe(soll);
    expect(G.speichernOffen([puls("a", { karten: [k] })])).toBe(soll ? 1 : 0);
  });

  it("ohne Liste: null offen", () => {
    expect([G.antwortenOffen(undefined), G.speichernOffen(null)]).toEqual([0, 0]);
  });
});

describe("vorbereiten nach dem Neuladen", () => {
  it("abgerissene Diktat-Antwort wird nachgeholt und merkt sich die Seite", () => {
    const [, p] = G.vorbereiten([nutzer("n", ROH), puls("p", { unterwegs: "seite-alt", body: DIKTAT })]);
    expect(p).toMatchObject({ nachsenden: true, unterbrochenVon: "seite-alt", fehler: true, wiederholbar: true });
    expect(p.unterwegs).toBeUndefined();
    expect(p.fehlerText).toMatch(/unterbrochen/);
    expect(G.antwortWartet(p)).toBe(true); // wartet auch nach dem Aufbereiten weiter
  });

  it("älterer Stand ohne Seitenkennung: nachholen, ohne „unterbrochenVon“", () => {
    const [p] = G.vorbereiten([puls("p", { unterwegs: true, body: DIKTAT })]);
    expect(p.nachsenden).toBe(true);
    expect(p).not.toHaveProperty("unterbrochenVon");
  });

  it("eine getippte Frage bleibt „unterbrochen“ – nur von Hand", () => {
    for (const extra of [{}, { nachsenden: true }]) {
      const [p] = G.vorbereiten([puls("p", { unterwegs: "seite-alt", body: FRAGE, ...extra })]);
      expect(p).toMatchObject({ fehler: true, wiederholbar: true });
      expect(p).not.toHaveProperty("nachsenden");
      expect(p).not.toHaveProperty("unterbrochenVon");
      expect(p).not.toHaveProperty("unterwegs");
    }
  });

  it("Diktat mit schon angekommenem Entwurf wird nicht noch einmal geholt", () => {
    const [p] = G.vorbereiten([puls("p", { unterwegs: "seite-alt", body: DIKTAT, karten: [entwurf()] })]);
    expect(p).not.toHaveProperty("nachsenden");
    expect(p.fehler).toBe(true);
  });

  it("Stand eines anderen Tabs bleibt unberührt", () => {
    const [p] = G.vorbereiten([puls("p", { unterwegs: "seite-alt", body: DIKTAT })], { fremd: true });
    expect(p.unterwegs).toBe("seite-alt");
    expect(p).not.toHaveProperty("nachsenden");
  });
});

describe("Limit und Liste", () => {
  const g = (id, geaendert, extra = {}) => ({ id, geaendert, entwuerfe: 0, ...extra });
  it("überzählig wird nie ein Gespräch, in dem noch etwas wartet – auch wenn es das älteste ist", () => {
    const liste = [g("antwort", 1, { antwortenOffen: 1 }), g("speichern", 2, { speichernOffen: 2, entwuerfe: 2 }), g("aufnahme", 3), g("alt", 4), g("neu", 5)];
    expect(G.ueberzaehlige(liste, { max: 4, behalten: new Set(["aufnahme"]) })).toEqual(["alt"]);
    expect(G.ueberzaehlige(liste, { max: 1, behalten: new Set(["aufnahme"]) })).toEqual(["alt", "neu"]); // lieber über dem Limit
    expect(G.ueberzaehlige(liste, { max: 4 })).toEqual(["aufnahme"]);
  });

  it("meta zählt Wartendes nur, wenn es welches gibt", () => {
    const leer = G.meta({ id: "g", nachrichten: [nutzer("n", "Hallo"), puls("p", { text: "Hallo!" })] });
    expect(leer).not.toHaveProperty("antwortenOffen");
    expect(leer).not.toHaveProperty("speichernOffen");
    const voll = G.meta({ id: "g", nachrichten: [puls("a", { nachsenden: true }), puls("b", { unterwegs: "s", body: DIKTAT }), puls("c", { karten: [entwurf({ speichernWartet: true })] })] });
    expect(voll).toMatchObject({ antwortenOffen: 2, speichernOffen: 1, entwuerfe: 1 });
  });

  it("die Zähler überstehen die Ablage, „speichert“ nicht", () => {
    const [n] = G.bereinigen([puls("p", { nachsenden: true, laeuft: true, karten: [entwurf({ speichernWartet: true, speichert: true })] })]);
    expect(n.nachsenden).toBe(true);
    expect(n.karten[0]).toMatchObject({ speichernWartet: true });
    expect(n.karten[0]).not.toHaveProperty("speichert");
  });
});

describe("Verlauf für den Server: gerade laufende Antwort", () => {
  const vorher = [nutzer("1", "Hallo"), puls("2", { text: "Hallo!" })];
  const danach = [nutzer("5", "Was steht an?")];

  it("geht samt ihrer Frage nicht mit – auch nicht als halbe oder leere Antwort", () => {
    for (const text of ["", "Ich schrei"]) {
      const v = K.verlaufFuerServer([...vorher, nutzer("3", ROH), puls("4", { laeuft: true, text }), ...danach]);
      expect(v.map((n) => n.text)).toEqual(["Hallo", "Hallo!", "Was steht an?"]);
    }
  });

  it("ist der Entwurf schon da, gehört der Wortwechsel dazu", () => {
    const v = K.verlaufFuerServer([...vorher, nutzer("3", ROH), puls("4", { laeuft: true, karten: [entwurf()] }), ...danach]);
    expect(v.map((n) => n.rolle)).toEqual(["nutzer", "puls", "nutzer", "puls", "nutzer"]);
    expect(v[3].text).toContain("Notiz-Entwurf für TP-01");
  });
});
