// v2.11-Prototyp (Nacht 20.12.2026): eigene Zugänge pro Person, „angemeldet als …“, „geändert von …“.
import { describe, expect, it } from "vitest";
import { CODE, ENV, neueApp } from "./hilfen.js";
import { arbeitsspeicherBrain } from "../src/brain_abruf.js";
import { arbeitsspeicherZugaenge, codeErzeugen, codeNormal, codePruefwert, nameSauber } from "../src/zugaenge.js";

const ENV_Z = { ...ENV, PULS_ZUGAENGE: "an" };
function mitZugaengen(extra = {}) {
  const zugaenge = arbeitsspeicherZugaenge();
  const brainSpeicher = arbeitsspeicherBrain({});
  const a = neueApp({ zugaenge, brainSpeicher, ...extra });
  const rufe = (pfad, o = {}) => a.rufe(pfad, { env: ENV_Z, ...o });
  const json = async (pfad, o) => { const r = await rufe(pfad, o); return { status: r.status, d: r.status === 204 ? null : await r.json() }; };
  return { ...a, rufe, json, zugaenge, brainSpeicher };
}
/** Ersteinrichtung: Philipp (Inhaber) mit dem gemeinsamen Code anlegen, dann Anna (Team) mit Philipps Code. */
async function team(json) {
  const p = await json("/api/zugaenge", { methode: "POST", body: { name: "Philipp", rolle: "team" } });
  const a = await json("/api/zugaenge", { methode: "POST", body: { name: "Anna", rolle: "team" }, code: p.d.code });
  return { philipp: p.d, anna: a.d };
}
const kn = (id, extra = {}) => ({ id, art: "praxiswissen", titel: `Prüfung ${id}`, inhalt: "a", tags: [], status: "bestaetigt", quelle: "", erstellt: Date.now(), geaendert: Date.now(), geschuetzt: false, geloescht: 0, ...extra });

describe("Codes", () => {
  it("8 Ziffern, ohne führende Null; Leerzeichen und Striche beim Eintippen egal", () => {
    for (let i = 0; i < 200; i++) expect(codeErzeugen()).toMatch(/^[1-9][0-9]{7}$/);
    expect(codeNormal("4829 1307")).toBe("48291307");
    expect(codeNormal("4829-1307")).toBe("48291307");
    expect(codeNormal("4829 130")).toBe("");
    expect(codeNormal("test")).toBe("");
  });
  it("Prüfwert hängt am Geheimnis; ohne Geheimnis kein Prüfwert", async () => {
    const a = await codePruefwert("48291307", "g1");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await codePruefwert("48291307", "g1")).toBe(a);
    expect(await codePruefwert("48291307", "g2")).not.toBe(a);
    await expect(codePruefwert("48291307", "")).rejects.toThrow(/Geheimnis/);
  });
  it("Namen: 2–40 Zeichen, eine Zeile, keine spitzen Klammern", () => {
    expect(nameSauber("  Anna   Muster ")).toBe("Anna Muster");
    expect(() => nameSauber("A")).toThrow(/kurz/);
    expect(() => nameSauber("x".repeat(41))).toThrow(/lang/);
    expect(() => nameSauber("<b>Anna</b>")).toThrow(/</);
    expect(() => nameSauber(5)).toThrow(/Namen/);
  });
});

describe("Schalter aus (wie live)", () => {
  it("ohne Zugänge: keine Routen, keine neuen Felder, ein 8-stelliger Code ist nur ein falscher Code", async () => {
    const { rufe, speicher } = neueApp();
    expect((await rufe("/api/ich")).status).toBe(404);
    expect((await rufe("/api/zugaenge")).status).toBe(404);
    expect(await (await rufe("/api/pruefen")).json()).toEqual({ ok: true });
    expect((await rufe("/api/patienten", { code: "48291307" })).status).toBe(401);
    const s = await (await rufe("/api/status", { code: null })).json();
    expect(s.funktionen).not.toContain("zugaenge");
    const p = await speicher.neuerPatient({ kuerzel: "TP-01", pseudonym: "" });
    const n = await (await rufe("/api/notizen", { methode: "POST", body: { patient_id: p.id, rohtext: "Knie", strukturiert: { befund: ["x"] } } })).json();
    expect(n.notiz).not.toHaveProperty("erstellt_von");
  });
});

describe("Eigene Zugänge", () => {
  it("Ersteinrichtung: gemeinsamer Code legt genau den ersten Zugang an – immer als Inhaber; dann nicht mehr", async () => {
    const { json } = mitZugaengen();
    let ich = await json("/api/ich");
    expect(ich.d).toMatchObject({ person: null, darfVerwalten: true, ersteinrichtung: true, gemeinsamAn: true, anzahl: 0 });
    const p = await json("/api/zugaenge", { methode: "POST", body: { name: "Philipp", rolle: "team" } });
    expect(p.status).toBe(201);
    expect(p.d.zugang).toMatchObject({ name: "Philipp", rolle: "inhaber", gesperrt: false });
    expect(p.d.code).toMatch(/^[1-9][0-9]{3} [0-9]{4}$/);
    expect(JSON.stringify(p.d.zugang)).not.toMatch(/pruefwert/);
    ich = await json("/api/ich");
    expect(ich.d).toMatchObject({ person: null, darfVerwalten: false, ersteinrichtung: false });
    const nochmal = await json("/api/zugaenge", { methode: "POST", body: { name: "Bernd", rolle: "team" } });
    expect(nochmal.status).toBe(403);
    expect(nochmal.d.fehler).toMatch(/eigenen Code/);
  });
  it("angemeldet als …: der eigene Code meldet die Person an, auch mit Leerzeichen; letzte Anmeldung wird gemerkt", async () => {
    const { json, zugaenge } = mitZugaengen();
    const { philipp, anna } = await team(json);
    expect(anna.zugang).toMatchObject({ name: "Anna", rolle: "team" });
    const pr = await json("/api/pruefen", { code: anna.code });
    expect(pr.d).toEqual({ ok: true, person: { name: "Anna", rolle: "team" } });
    expect((await json("/api/ich", { code: anna.code.replace(" ", "") })).d.person).toMatchObject({ name: "Anna", rolle: "team" });
    expect((await json("/api/ich", { code: philipp.code })).d).toMatchObject({ person: { name: "Philipp", rolle: "inhaber" }, darfVerwalten: true });
    expect((await zugaenge.liste()).find((z) => z.name === "Anna").letzte_anmeldung).toBeTruthy();
    expect((await json("/api/pruefen")).d).toEqual({ ok: true, person: null }); // gemeinsamer Code gilt weiter
  });
  it("Team darf nichts verwalten; Inhaber sieht die Liste ohne Codes", async () => {
    const { json } = mitZugaengen();
    const { philipp, anna } = await team(json);
    expect((await json("/api/zugaenge", { code: anna.code })).status).toBe(403);
    expect((await json(`/api/zugaenge/${philipp.zugang.id}`, { methode: "PATCH", body: { gesperrt: true }, code: anna.code })).status).toBe(403);
    const l = await json("/api/zugaenge", { code: philipp.code });
    expect(l.d.zugaenge.map((z) => `${z.name}:${z.rolle}`)).toEqual(["Philipp:inhaber", "Anna:team"]);
    expect(JSON.stringify(l.d)).not.toMatch(/pruefwert|[0-9]{4} [0-9]{4}/);
  });
  it("sperren: der Code gilt sofort nicht mehr (zählt als Fehlversuch); entsperren: gilt wieder", async () => {
    const { json } = mitZugaengen();
    const { philipp, anna } = await team(json);
    const s = await json(`/api/zugaenge/${anna.zugang.id}`, { methode: "PATCH", body: { gesperrt: true }, code: philipp.code });
    expect(s.d.zugang.gesperrt).toBe(true);
    const r = await json("/api/patienten", { code: anna.code });
    expect(r.status).toBe(401);
    expect(r.d.fehler).toMatch(/gesperrt/);
    await json(`/api/zugaenge/${anna.zugang.id}`, { methode: "PATCH", body: { gesperrt: false }, code: philipp.code });
    expect((await json("/api/patienten", { code: anna.code })).status).toBe(200);
  });
  it("neuer Code: der alte gilt nicht mehr, der neue schon; gesperrt erst entsperren", async () => {
    const { json } = mitZugaengen();
    const { philipp, anna } = await team(json);
    const n = await json(`/api/zugaenge/${anna.zugang.id}`, { methode: "PATCH", body: { neuerCode: true }, code: philipp.code });
    expect(n.d.code).not.toBe(anna.code);
    expect((await json("/api/patienten", { code: anna.code })).status).toBe(401);
    expect((await json("/api/patienten", { code: n.d.code })).status).toBe(200);
    await json(`/api/zugaenge/${anna.zugang.id}`, { methode: "PATCH", body: { gesperrt: true }, code: philipp.code });
    expect((await json(`/api/zugaenge/${anna.zugang.id}`, { methode: "PATCH", body: { neuerCode: true }, code: philipp.code })).status).toBe(409);
  });
  it("niemand sperrt sich aus: nicht sich selbst, nicht den letzten Inhaber, der letzte Inhaber bleibt Inhaber", async () => {
    const { json } = mitZugaengen();
    const { philipp, anna } = await team(json);
    const selbst = await json(`/api/zugaenge/${philipp.zugang.id}`, { methode: "PATCH", body: { gesperrt: true }, code: philipp.code });
    expect(selbst.status).toBe(409);
    expect((await json(`/api/zugaenge/${philipp.zugang.id}`, { methode: "PATCH", body: { rolle: "team" }, code: philipp.code })).status).toBe(409);
    // Anna wird Inhaberin – dann darf sie Philipp sperren, aber nicht sich selbst als letzte
    expect((await json(`/api/zugaenge/${anna.zugang.id}`, { methode: "PATCH", body: { rolle: "inhaber" }, code: philipp.code })).d.zugang.rolle).toBe("inhaber");
    expect((await json(`/api/zugaenge/${philipp.zugang.id}`, { methode: "PATCH", body: { gesperrt: true }, code: anna.code })).status).toBe(200);
    expect((await json(`/api/zugaenge/${anna.zugang.id}`, { methode: "PATCH", body: { rolle: "team" }, code: anna.code })).status).toBe(409);
  });
  it("Namen sind eindeutig (ohne Groß/klein), Unsinn wird abgelehnt", async () => {
    const { json } = mitZugaengen();
    const { philipp } = await team(json);
    expect((await json("/api/zugaenge", { methode: "POST", body: { name: "anna", rolle: "team" }, code: philipp.code })).status).toBe(409);
    expect((await json("/api/zugaenge", { methode: "POST", body: { name: "Bernd", rolle: "chef" }, code: philipp.code })).status).toBe(400);
    expect((await json("/api/zugaenge", { methode: "POST", body: { name: "B", rolle: "team" }, code: philipp.code })).status).toBe(400);
    expect((await json("/api/zugaenge/kaputt", { methode: "PATCH", body: { gesperrt: true }, code: philipp.code })).status).toBe(400);
    expect((await json("/api/zugaenge/00000000-0000-4000-8000-000000000000", { methode: "PATCH", body: { gesperrt: true }, code: philipp.code })).status).toBe(404);
    expect((await json(`/api/zugaenge/${philipp.zugang.id}`, { methode: "PATCH", body: {}, code: philipp.code })).status).toBe(400);
  });
  it("gemeinsamer Code abschaltbar – aber erst, wenn es einen Inhaber gibt", async () => {
    const { json } = mitZugaengen();
    const env = { ...ENV_Z, PULS_GEMEINSAMER_CODE: "aus" };
    expect((await json("/api/patienten", { env })).status).toBe(200); // noch kein Inhaber: der Code gilt
    const { philipp } = await team(json);
    const r = await json("/api/patienten", { env });
    expect(r.status).toBe(401);
    expect(r.d.fehler).toMatch(/eigenen Code/);
    expect((await json("/api/patienten", { env, code: philipp.code })).status).toBe(200);
    expect((await json("/api/ich", { env, code: philipp.code })).d.gemeinsamAn).toBe(false);
  });
  it("Raten wird gebremst: 20 falsche 8-stellige Codes sperren die Adresse", async () => {
    const { json } = mitZugaengen();
    const { anna } = await team(json);
    for (let i = 0; i < 20; i++) await json("/api/pruefen", { code: String(10000000 + i), ip: "1.2.3.4" });
    expect((await json("/api/pruefen", { code: anna.code, ip: "1.2.3.4" })).status).toBe(429);
    expect((await json("/api/pruefen", { code: anna.code, ip: "5.6.7.8" })).status).toBe(200);
  }, 20000);
});

describe("geändert von …", () => {
  it("Notizen: erfasst von / geändert von; gemeinsamer Code setzt „geändert von“ zurück (leer)", async () => {
    const { json, speicher } = mitZugaengen();
    const { anna, philipp } = await team(json);
    const p = await speicher.neuerPatient({ kuerzel: "TP-01", pseudonym: "" });
    const n = await json("/api/notizen", { methode: "POST", body: { patient_id: p.id, rohtext: "Knie", strukturiert: { befund: ["x"] } }, code: anna.code });
    expect(n.d.notiz).toMatchObject({ erstellt_von: "Anna" });
    const g = await json(`/api/notizen/${n.d.notiz.id}`, { methode: "PATCH", body: { strukturiert: { befund: ["y"] } }, code: philipp.code });
    expect(g.d.notiz).toMatchObject({ erstellt_von: "Anna", geaendert_von: "Philipp" });
    const h = await json(`/api/notizen/${n.d.notiz.id}`, { methode: "PATCH", body: { strukturiert: { befund: ["z"] } } });
    expect(h.d.notiz).toMatchObject({ erstellt_von: "Anna", geaendert_von: null });
  });
  it("Brain: angelegt/geändert von; die frühere Fassung im Verlauf nennt, wer sie geschrieben hat", async () => {
    const { json } = mitZugaengen();
    const { anna, philipp } = await team(json);
    const a = await json("/api/brain/knoten/kzug1", { methode: "PUT", body: { knoten: kn("kzug1"), neu: true }, code: anna.code });
    expect(a.status, JSON.stringify(a.d)).toBe(200);
    expect(a.d.knoten).toMatchObject({ erstelltVon: "Anna", geaendertVon: "Anna" });
    const b = await json("/api/brain/knoten/kzug1", { methode: "PUT", body: { knoten: { ...kn("kzug1", { inhalt: "b" }), geaendertVon: "Erfunden" }, erwartet: 1, version: { zeit: Date.now(), grund: "bearbeitet", ...kn("kzug1") } }, code: philipp.code });
    expect(b.d.knoten).toMatchObject({ erstelltVon: "Anna", geaendertVon: "Philipp", inhalt: "b" }); // die Oberfläche bestimmt es nie
    const v = await json("/api/brain/knoten/kzug1/verlauf", { code: philipp.code });
    expect(v.d.versionen).toEqual([expect.objectContaining({ nr: 1, inhalt: "a", von: "Anna" })]);
    const c = await json("/api/brain/knoten/kzug1", { methode: "PUT", body: { knoten: kn("kzug1", { inhalt: "c" }), erwartet: 2 } });
    expect(c.d.knoten.geaendertVon).toBeUndefined();
    expect(c.d.knoten.erstelltVon).toBe("Anna");
  });
  it("ohne Zugänge schreibt das Brain wie bisher (kein „von“)", async () => {
    const brainSpeicher = arbeitsspeicherBrain({});
    const { rufe } = neueApp({ brainSpeicher });
    const r = await (await rufe("/api/brain/knoten/kzug2", { methode: "PUT", body: { knoten: kn("kzug2"), neu: true } })).json();
    expect(r.knoten).not.toHaveProperty("geaendertVon");
    expect(r.knoten).not.toHaveProperty("erstelltVon");
    expect(CODE).toBeTruthy();
  });
});
