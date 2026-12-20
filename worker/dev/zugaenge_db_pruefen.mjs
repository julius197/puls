// v2.11-Prototyp (Nacht 20.12.2026): prüft die Migration 20261220_v211_zugaenge.sql und ihren Rückweg gegen ein ECHTES
// Postgres mit PostgREST – in einem Wegwerf-Container, nie gegen die echte Datenbank.
//   node dev/zugaenge_db_pruefen.mjs     (braucht Docker; legt puls-zug-db/-rest an und löscht beide danach)
// Ablauf: Stand v2.10 einspielen (schema, v26, v28) → Migration zweimal → eigene Zugänge, „geändert von“ und die
// unveränderte v2.10 gegen dieselbe Datenbank → Rechte der Browser-Schlüssel → Rückweg zweimal → wieder Stand v2.10
// (Funktion zeichengleich, v2.10 läuft) → Migration noch einmal einspielbar.
import { execFileSync, spawnSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { supabaseBrain } from "../src/brain_abruf.js";
import { supabaseSpeicher } from "../src/speicher.js";
import { codePruefwert, supabaseZugaenge } from "../src/zugaenge.js";
import { erstelleApp } from "../src/app.js";
import { normalisieren } from "../src/notiz.js";

const PG = process.env.PULS_PG_IMAGE || "public.ecr.aws/supabase/postgres:17.12.0.006";
const REST = process.env.PULS_REST_IMAGE || "public.ecr.aws/supabase/postgrest:v16.5";
const DB = "puls-zug-db"; const API = "puls-zug-rest"; const NETZ = "puls-zug-netz";
const lies = (p) => readFileSync(new URL(`../../supabase/${p}`, import.meta.url), "utf8");
const SCHEMA = lies("schema.sql");
const V26 = lies("migrations/20261209_v26_stammdaten_rezepte_befunde.sql");
const V28 = lies("migrations/20261214_v28_brain.sql");
const MIGRATION = lies("migrations/20261220_v211_zugaenge.sql");
const RUECKWEG = lies("rueckweg/20261220_v211_zugaenge.sql");
const docker = (...a) => execFileSync("docker", a, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const sql = (text, rolle = "postgres") => { const r = spawnSync("docker", ["exec", "-i", DB, "psql", "-X", "-v", "ON_ERROR_STOP=1", "-U", rolle, "-d", "postgres", "-At"], { input: text, encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr.split("\n").slice(0, 4).join(" ")); return r.stdout.trim(); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
let gut = 0; const rot = [];
const pruefe = (ok, t) => { if (ok) gut++; else rot.push(t); console.log(`${ok ? "✓" : "✗"} ${t}`); };
const aufraeumen = () => { for (const c of [API, DB]) spawnSync("docker", ["rm", "-f", c]); spawnSync("docker", ["network", "rm", NETZ]); };
const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
const jwt = (rolle, geheim) => { const k = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role: rolle, exp: 4102444800 })}`; return `${k}.${createHmac("sha256", geheim).update(k).digest("base64url")}`; };
const FUNKTION = "select pg_get_functiondef('public.brain_knoten_schreiben(jsonb,integer,boolean,jsonb)'::regprocedure)";
const spalten = (tabelle) => sql(`select string_agg(column_name, ',' order by column_name) from information_schema.columns where table_schema='public' and table_name='${tabelle}'`);
const kn = (id, extra = {}) => ({ id, art: "praxiswissen", titel: `Prüfung ${id}`, inhalt: "a", tags: [], status: "bestaetigt", quelle: "", erstellt: Date.now(), geaendert: Date.now(), geschuetzt: false, geloescht: 0, ...extra });

aufraeumen();
const geheim = randomBytes(32).toString("hex"); const pass = randomBytes(12).toString("hex");
const code = `t-${randomBytes(6).toString("hex")}`; // gemeinsamer Code nur für diesen Lauf
let proxy = null;
try {
  docker("network", "create", NETZ);
  docker("run", "-d", "--name", DB, "--network", NETZ, "-e", `POSTGRES_PASSWORD=${pass}`, PG);
  for (let i = 0; ; i++) { if (spawnSync("docker", ["exec", DB, "psql", "-U", "postgres", "-c", "select 1"]).status === 0) break; if (i > 90) throw new Error("Postgres startet nicht"); await warte(1000); }
  await warte(2500); // die Einrichtung des Abbilds startet die Datenbank einmal neu
  for (let i = 0; ; i++) { if (spawnSync("docker", ["exec", DB, "psql", "-U", "postgres", "-c", "select 1"]).status === 0) break; if (i > 60) throw new Error("Postgres startet nicht"); await warte(1000); }
  sql(`alter role authenticator with login password '${pass}';`, "supabase_admin");
  console.log(`Postgres ${sql("show server_version")} · PostgREST ${REST.split(":").pop()}`);

  // Stand v2.10 (wie live): schema + v26 + v28. Storage gibt es im Abbild nicht – für den Bucket-Eintrag reicht eine Tabelle.
  sql("create schema if not exists storage; create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]); grant usage on schema storage to postgres; grant all on storage.buckets to postgres;", "supabase_admin");
  sql(SCHEMA); sql(V26); sql(V28);
  const vorher = { funktion: sql(FUNKTION), notes: spalten("notes"), nodes: spalten("brain_nodes"), versions: spalten("brain_versions") };
  pruefe(!vorher.notes.includes("_von") && vorher.funktion.includes("brain_knoten_schreiben"), "Stand v2.10 eingespielt (schema, v26, v28)");

  sql(MIGRATION); sql(MIGRATION);
  pruefe(["erstellt_von", "geaendert_von"].every((x) => spalten("notes").split(",").includes(x) && spalten("brain_nodes").split(",").includes(x)) && spalten("brain_nodes").includes("geaendert_von") && spalten("brain_versions").includes("von") && sql("select count(*) from pg_tables where tablename='zugaenge'") === "1", "Migration läuft – auch ein zweites Mal (idempotent): Tabelle zugaenge, Spalten erstellt_von/geaendert_von/von");
  pruefe(sql("select relrowsecurity from pg_class where relname='zugaenge'") === "t", "zugaenge: Zeilenschutz (RLS) an");

  docker("run", "-d", "--name", API, "--network", NETZ, "-p", "127.0.0.1:0:3000", "-e", `PGRST_DB_URI=postgres://authenticator:${pass}@${DB}:5432/postgres`, "-e", "PGRST_DB_SCHEMAS=public", "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${geheim}`, REST);
  const port = docker("port", API, "3000").split("\n")[0].split(":").pop();
  proxy = createServer(async (req, res) => {
    const teile = []; for await (const t of req) teile.push(t);
    const h = { ...req.headers }; delete h.host; delete h["content-length"]; delete h.connection;
    let r = null;
    try { r = await fetch(`http://127.0.0.1:${port}${req.url.replace(/^\/rest\/v1/, "")}`, { method: req.method, headers: h, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(teile) }); } catch { res.writeHead(503); res.end(); return; }
    res.writeHead(r.status, Object.fromEntries([...r.headers].filter(([k]) => !["transfer-encoding", "content-encoding", "connection"].includes(k)))); res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((ok) => proxy.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${proxy.address().port}`;
  const dienst = jwt("service_role", geheim);
  const envAn = { SUPABASE_URL: url, SUPABASE_SECRET_KEY: dienst, PULS_ZUGAENGE: "an", PULS_ZUGANGSCODE: code, ERLAUBTE_ORIGINS: "https://puls.automatilabs.de", AI: {} };
  const envAus = { ...envAn, PULS_ZUGAENGE: undefined };
  const zug = supabaseZugaenge(envAn);
  for (let i = 0; ; i++) { try { await zug.liste(); break; } catch (e) { if (i > 40) throw e; await warte(500); } }
  sql("notify pgrst, 'reload schema'"); await warte(800);

  // ── Speicher der Zugänge direkt ──
  const pw1 = await codePruefwert("48291307", "geheim-test"); const pw2 = await codePruefwert("11112222", "geheim-test");
  const a = await zug.anlegen({ name: "Prüf Anna", rolle: "team", code_pruefwert: pw1 });
  pruefe(a && a.id && a.name === "Prüf Anna" && !("code_pruefwert" in a), "anlegen: Zeile zurück, ohne Prüfwert");
  let f = null; try { await zug.anlegen({ name: "prüf anna ", rolle: "team", code_pruefwert: pw2 }); } catch (e) { f = e; }
  pruefe(f && f.status === 409 && !f.codeDoppelt, `gleicher Name (andere Schreibweise) → abgelehnt: „${f?.message}“`);
  f = null; try { await zug.anlegen({ name: "Prüf Bernd", rolle: "team", code_pruefwert: pw1 }); } catch (e) { f = e; }
  pruefe(f && f.codeDoppelt === true, "gleicher Prüfwert → als „Code doppelt“ erkannt (der Worker würfelt neu)");
  f = null; try { await zug.anlegen({ name: "Prüf Chef", rolle: "chef", code_pruefwert: pw2 }); } catch (e) { f = e; }
  pruefe(f && f.status === 502, "unbekannte Rolle → von der Datenbank abgelehnt");
  f = null; try { await zug.anlegen({ name: "<b>x</b>", rolle: "team", code_pruefwert: pw2 }); } catch (e) { f = e; }
  pruefe(f && f.status === 502, "Name mit spitzen Klammern → von der Datenbank abgelehnt");
  pruefe((await zug.perPruefwert(pw1))?.name === "Prüf Anna" && (await zug.perPruefwert(pw2)) === null && (await zug.perPruefwert("kaputt")) === null, "per Prüfwert finden (unbekannt → nichts)");
  const g = await zug.aendern(a.id, { gesperrt_am: new Date().toISOString() });
  pruefe(g.gesperrt_am, "sperren gespeichert");
  await zug.angemeldet(a.id, new Date().toISOString());
  pruefe((await zug.liste()).find((x) => x.id === a.id).letzte_anmeldung, "letzte Anmeldung gespeichert");
  const weg = await fetch(`${url}/rest/v1/zugaenge?id=eq.${a.id}`, { method: "DELETE", headers: { apikey: dienst, Authorization: `Bearer ${dienst}` } });
  pruefe(weg.status === 401 || weg.status === 403 || weg.status === 405, `Zugänge löschen geht nicht einmal mit dem geheimen Schlüssel (${weg.status}) – gesperrt wird, gelöscht nie`);
  sql(`update zugaenge set name = 'Alt Anna' where id = '${a.id}'`); // Platz für den Durchlauf unten

  // ── ganze App gegen diese Datenbank (Schalter an) ──
  const app = erstelleApp({ speicher: supabaseSpeicher(envAn), transkribieren: async () => "", strukturieren: async () => normalisieren({}), brainSpeicher: supabaseBrain(envAn), zugaenge: zug });
  const rufe = async (pfad, { methode = "GET", body, c = code, env = envAn } = {}) => {
    const r = await app(new Request(`https://api.test${pfad}`, { method: methode, headers: { "X-Puls-Zugang": c, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }), env);
    return { status: r.status, d: r.status === 204 ? null : await r.json() };
  };
  const p = await rufe("/api/zugaenge", { methode: "POST", body: { name: "Philipp", rolle: "team" } });
  const an = await rufe("/api/zugaenge", { methode: "POST", body: { name: "Anna", rolle: "team" }, c: p.d.code });
  pruefe(p.status === 201 && p.d.zugang.rolle === "inhaber" && an.status === 201 && an.d.zugang.rolle === "team", "App: Inhaber per gemeinsamem Code, dann Anna mit Philipps Code");
  pruefe((await rufe("/api/ich", { c: an.d.code })).d.person?.name === "Anna", "App: Annas Code meldet Anna an");
  const pat = await rufe("/api/patienten");
  const pid = pat.d.patienten[0].id;
  const n = await rufe("/api/notizen", { methode: "POST", body: { patient_id: pid, rohtext: "Knie", strukturiert: { befund: ["x"] } }, c: an.d.code });
  const n2 = await rufe(`/api/notizen/${n.d.notiz.id}`, { methode: "PATCH", body: { strukturiert: { befund: ["y"] } }, c: p.d.code });
  pruefe(n.d.notiz.erstellt_von === "Anna" && n2.d.notiz.erstellt_von === "Anna" && n2.d.notiz.geaendert_von === "Philipp", "App: Notiz erfasst von Anna, geändert von Philipp – in der Datenbank");
  const b1 = await rufe("/api/brain/knoten/kzugdb1", { methode: "PUT", body: { knoten: kn("kzugdb1"), neu: true }, c: an.d.code });
  const b2 = await rufe("/api/brain/knoten/kzugdb1", { methode: "PUT", body: { knoten: { ...kn("kzugdb1", { inhalt: "b" }), geaendertVon: "Erfunden" }, erwartet: 1, version: { zeit: Date.now(), grund: "bearbeitet", ...kn("kzugdb1") } }, c: p.d.code });
  const v = await rufe("/api/brain/knoten/kzugdb1/verlauf");
  pruefe(b1.d.knoten?.erstelltVon === "Anna" && b2.d.knoten?.geaendertVon === "Philipp" && b2.d.knoten?.erstelltVon === "Anna", `App: Brain-Eintrag angelegt von Anna, geändert von Philipp (${b1.status}/${b2.status})`);
  pruefe(v.d.versionen?.length === 1 && v.d.versionen[0].von === "Anna" && v.d.versionen[0].inhalt === "a", "App: frühere Fassung im Verlauf nennt Anna – im selben Schritt geschrieben");
  const b3 = await rufe("/api/brain/knoten/kzugdb1", { methode: "PUT", body: { knoten: kn("kzugdb1", { inhalt: "c" }), erwartet: 2 } });
  pruefe(b3.d.knoten && !b3.d.knoten.geaendertVon && b3.d.knoten.erstelltVon === "Anna", "App: gemeinsamer Code ändert → „geändert von“ leer, „angelegt von“ bleibt");
  await rufe(`/api/zugaenge/${an.d.zugang.id}`, { methode: "PATCH", body: { gesperrt: true }, c: p.d.code });
  pruefe((await rufe("/api/patienten", { c: an.d.code })).status === 401, "App: gesperrter Zugang kommt nicht mehr rein");

  // ── v2.10 (Schalter aus) gegen die migrierte Datenbank: merkt nichts ──
  const alt = erstelleApp({ speicher: supabaseSpeicher(envAus), transkribieren: async () => "", strukturieren: async () => normalisieren({}), brainSpeicher: supabaseBrain(envAus) });
  const rufeAlt = async (pfad, o = {}) => { const r = await alt(new Request(`https://api.test${pfad}`, { method: o.methode || "GET", headers: { "X-Puls-Zugang": code, ...(o.body ? { "Content-Type": "application/json" } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined }), envAus); return { status: r.status, d: r.status === 204 ? null : await r.json() }; };
  const na = await rufeAlt("/api/notizen", { methode: "POST", body: { patient_id: pid, rohtext: "Schulter", strukturiert: { befund: ["z"] } } });
  const la = await rufeAlt(`/api/notizen?patient_id=${pid}`);
  const ba = await rufeAlt("/api/brain/knoten/kzugdb2", { methode: "PUT", body: { knoten: kn("kzugdb2"), neu: true } });
  pruefe(na.status === 201 && !("erstellt_von" in na.d.notiz) && la.d.notizen.length === 2 && ba.status === 200, "v2.10 (Schalter aus) läuft gegen die migrierte Datenbank unverändert (Notiz, Liste, Brain)");
  pruefe((await rufeAlt("/api/ich")).status === 404, "v2.10: keine Zugangs-Routen");

  // ── Rechte: Browser-Schlüssel kommen nicht an die Zugänge ──
  for (const rolle of ["anon", "authenticated"]) {
    const k = jwt(rolle, geheim); const hin = async (pfad, opt = {}) => (await fetch(`${url}/rest/v1/${pfad}`, { ...opt, headers: { apikey: k, Authorization: `Bearer ${k}`, "Content-Type": "application/json" } })).status;
    const stati = [await hin("zugaenge?select=id,code_pruefwert"), await hin("zugaenge", { method: "POST", body: JSON.stringify({ name: "Eindringling", rolle: "inhaber", code_pruefwert: "0".repeat(64) }) }), await hin("rpc/brain_knoten_schreiben", { method: "POST", body: JSON.stringify({ p_knoten: kn("khack1", { geaendert_von: "x" }) }) })];
    pruefe(stati.every((x) => x === 401 || x === 403 || x === 404), `Rolle ${rolle}: kein Zugriff auf Zugänge und Schreib-Funktion (${stati.join(", ")})`);
  }

  // ── Rückweg ──
  sql(RUECKWEG); sql(RUECKWEG);
  pruefe(sql("select count(*) from pg_tables where tablename='zugaenge'") === "0" && spalten("notes") === vorher.notes && spalten("brain_nodes") === vorher.nodes && spalten("brain_versions") === vorher.versions, "Rückweg (zweimal): Tabelle und Spalten weg, genau der Stand von v2.10");
  pruefe(sql(FUNKTION) === vorher.funktion, "Rückweg: Schreib-Funktion zeichengleich mit v2.10");
  sql("notify pgrst, 'reload schema'"); await warte(800);
  const nb = await rufeAlt("/api/notizen", { methode: "POST", body: { patient_id: pid, rohtext: "Hüfte", strukturiert: { befund: ["w"] } } });
  const bb = await rufeAlt("/api/brain/knoten/kzugdb1", { methode: "PUT", body: { knoten: kn("kzugdb1", { inhalt: "d" }), erwartet: 3, version: { zeit: Date.now(), grund: "bearbeitet", ...kn("kzugdb1", { inhalt: "c" }) } } });
  pruefe(nb.status === 201 && bb.status === 200 && (await rufeAlt(`/api/notizen?patient_id=${pid}`)).d.notizen.length === 3, "nach dem Rückweg: v2.10 läuft, Notizen und Brain-Einträge sind noch da");
  sql(MIGRATION);
  pruefe(spalten("notes").includes("geaendert_von") && sql("select count(*) from zugaenge") === "0", "nach dem Rückweg wieder frisch einspielbar");
} catch (e) {
  rot.push(`abgebrochen: ${e.message}`); console.log(`✗ abgebrochen: ${e.message}`);
} finally {
  if (proxy) proxy.close();
  aufraeumen();
}
console.log(`\n${gut} von ${gut + rot.length} grün`);
process.exit(rot.length ? 1 : 0);
