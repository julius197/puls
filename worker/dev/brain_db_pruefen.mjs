// Prüft die Brain-Ablage (src/brain_abruf.js) gegen ein ECHTES Postgres mit PostgREST – in einem Wegwerf-Container, nie gegen
// die echte Datenbank. Läuft die Migration und den Seed zweimal (idempotent), dann rev-Prüfung, Verlauf, Gleichzeitigkeit,
// doppelte Titel, Papierkorb, Rechte der Browser-Schlüssel und den Rückweg.
//   node dev/brain_db_pruefen.mjs          (braucht Docker; legt puls-brain-db und puls-brain-rest an und löscht beide danach)
//   Abbilder: PULS_PG_IMAGE, PULS_REST_IMAGE (Vorgabe: die von Supabase)
import { execFileSync, spawnSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { supabaseBrain } from "../src/brain_abruf.js";

const require = createRequire(import.meta.url);
const SEED = require("../../brain-seed.js");
const PG = process.env.PULS_PG_IMAGE || "public.ecr.aws/supabase/postgres:17.12.0.006";
const REST = process.env.PULS_REST_IMAGE || "public.ecr.aws/supabase/postgrest:v16.5";
const DB = "puls-brain-db"; const API = "puls-brain-rest"; const NETZ = "puls-brain-netz";
const MIGRATION = readFileSync(new URL("../../supabase/migrations/20261214_v28_brain.sql", import.meta.url), "utf8");
const SEED_SQL = readFileSync(new URL("../../supabase/seed_v28_brain.sql", import.meta.url), "utf8");
const docker = (...a) => execFileSync("docker", a, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const sql = (text, rolle = "postgres") => { const r = spawnSync("docker", ["exec", "-i", DB, "psql", "-X", "-v", "ON_ERROR_STOP=1", "-U", rolle, "-d", "postgres", "-At"], { input: text, encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr.split("\n").slice(0, 4).join(" ")); return r.stdout.trim(); };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
let gut = 0; const rot = [];
const pruefe = (ok, t) => { if (ok) gut++; else rot.push(t); console.log(`${ok ? "✓" : "✗"} ${t}`); };
const aufraeumen = () => { for (const c of [API, DB]) spawnSync("docker", ["rm", "-f", c]); spawnSync("docker", ["network", "rm", NETZ]); };
const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
const jwt = (rolle, geheim) => { const k = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role: rolle, exp: 4102444800 })}`; return `${k}.${createHmac("sha256", geheim).update(k).digest("base64url")}`; };

aufraeumen();
const geheim = randomBytes(32).toString("hex"); const pass = randomBytes(12).toString("hex");
let proxy = null;
try {
  docker("network", "create", NETZ);
  docker("run", "-d", "--name", DB, "--network", NETZ, "-e", `POSTGRES_PASSWORD=${pass}`, PG);
  for (let i = 0; ; i++) { if (spawnSync("docker", ["exec", DB, "psql", "-U", "postgres", "-c", "select 1"]).status === 0) break; if (i > 90) throw new Error("Postgres startet nicht"); await warte(1000); }
  await warte(2500); // die Einrichtung des Abbilds startet die Datenbank einmal neu
  for (let i = 0; ; i++) { if (spawnSync("docker", ["exec", DB, "psql", "-U", "postgres", "-c", "select 1"]).status === 0) break; if (i > 60) throw new Error("Postgres startet nicht"); await warte(1000); }
  sql(`alter role authenticator with login password '${pass}';`, "supabase_admin");
  console.log(`Postgres ${sql("show server_version")} · PostgREST ${REST.split(":").pop()}`);
  sql(MIGRATION); sql(MIGRATION); pruefe(true, "Migration läuft – auch ein zweites Mal (idempotent)");
  sql(SEED_SQL); const n1 = sql("select count(*) from brain_nodes"); sql(SEED_SQL); const n2 = sql("select count(*) from brain_nodes");
  pruefe(n1 === String(SEED.knoten.length) && n1 === n2, `Seed: ${n1} Einträge, zweimal ausgeführt ohne Doppelte`);
  docker("run", "-d", "--name", API, "--network", NETZ, "-p", "127.0.0.1:0:3000", "-e", `PGRST_DB_URI=postgres://authenticator:${pass}@${DB}:5432/postgres`, "-e", "PGRST_DB_SCHEMAS=public", "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${geheim}`, REST);
  const port = docker("port", API, "3000").split("\n")[0].split(":").pop();
  // Supabase stellt PostgREST unter /rest/v1 bereit – hier übernimmt das ein kleiner Weiterleiter
  proxy = createServer(async (req, res) => {
    const teile = []; for await (const t of req) teile.push(t);
    const h = { ...req.headers }; delete h.host; delete h["content-length"]; delete h.connection;
    let r = null;
    try { r = await fetch(`http://127.0.0.1:${port}${req.url.replace(/^\/rest\/v1/, "")}`, { method: req.method, headers: h, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(teile) }); } catch { res.writeHead(503); res.end(); return; } // startet noch
    res.writeHead(r.status, Object.fromEntries([...r.headers].filter(([k]) => !["transfer-encoding", "content-encoding", "connection"].includes(k)))); res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((ok) => proxy.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${proxy.address().port}`;
  const brain = supabaseBrain({ SUPABASE_URL: url, SUPABASE_SECRET_KEY: jwt("service_role", geheim) });
  for (let i = 0; ; i++) { try { await brain.laden(); break; } catch (e) { if (i > 40) throw e; await warte(500); } }

  const d = await brain.laden();
  pruefe(d.knoten.length === SEED.knoten.length && d.kanten.length === SEED.kanten.length && d.meta.seed === SEED.version, `Laden: ${d.knoten.length} Einträge, ${d.kanten.length} Verbindungen, Seed-Stand ${d.meta.seed}`);
  const s = SEED.knoten.find((k) => /\n/.test(k.inhalt)); const g = d.knoten.find((k) => k.id === s.id);
  pruefe(g && g.inhalt === s.inhalt && JSON.stringify(g.tags) === JSON.stringify(s.tags) && g.titel === s.titel && g.seed === s.seed, "Inhalt, Zeilenumbrüche, Tags und Seed-Kennung zeichengleich mit brain-seed.js");
  const kn = (id, extra = {}) => ({ id, art: "praxiswissen", titel: `Prüfung ${id}`, inhalt: "a", tags: ["test"], status: "bestaetigt", quelle: "Test", erstellt: Date.now(), geaendert: Date.now(), geschuetzt: false, geloescht: 0, ...extra });
  let r = await brain.knotenSchreiben(kn("kpruef1"), { neu: true });
  pruefe(r.ok && r.knoten.rev === 1, "neu angelegt mit rev 1");
  r = await brain.knotenSchreiben(kn("kpruef1"), { neu: true }); pruefe(r.konflikt && r.aktuell.rev === 1, "noch einmal „neu“ → Konflikt mit aktuellem Stand");
  r = await brain.knotenSchreiben(kn("kpruef1", { inhalt: "b" }), { erwartet: 1, version: { zeit: Date.now(), grund: "bearbeitet", ...kn("kpruef1") } });
  pruefe(r.ok && r.knoten.rev === 2 && r.knoten.inhalt === "b", "geändert auf rev 2");
  r = await brain.knotenSchreiben(kn("kpruef1", { inhalt: "c" }), { erwartet: 1 }); pruefe(r.konflikt && r.aktuell.inhalt === "b", "veralteter Stand → Konflikt, nichts überschrieben");
  let v = await brain.verlauf("kpruef1"); pruefe(v.length === 1 && v[0].inhalt === "a" && v[0].nr === 1, "Verlauf: der alte Stand liegt in Fassung 1");
  const parallel = await Promise.all(Array.from({ length: 12 }, (_, i) => brain.knotenSchreiben(kn("kpruef1", { inhalt: `p${i}` }), { erwartet: 2, version: { zeit: Date.now(), grund: "bearbeitet", ...kn("kpruef1", { inhalt: "b" }) } })));
  pruefe(parallel.filter((x) => x.ok).length === 1 && parallel.filter((x) => x.konflikt).length === 11, "12 Geräte schreiben gleichzeitig: genau eines gewinnt, 11 bekommen den aktuellen Stand");
  v = await brain.verlauf("kpruef1"); pruefe(v.length === 2, "dabei genau eine neue Fassung im Verlauf (Eintrag und Verlauf in einem Schritt)");
  let rev = 3; for (let i = 0; i < 25; i++) { const x = await brain.knotenSchreiben(kn("kpruef1", { inhalt: `v${i}` }), { erwartet: rev, version: { zeit: Date.now(), grund: "bearbeitet", ...kn("kpruef1", { inhalt: `v${i - 1}` }) } }); rev = x.knoten.rev; }
  v = await brain.verlauf("kpruef1"); pruefe(v.length === 20 && v[19].nr === 27 && v[0].nr === 8, `Verlauf begrenzt auf 20 Fassungen (Nummern ${v[0].nr}–${v[19].nr})`);
  let fehler = null; try { await brain.knotenSchreiben(kn("kpruef2", { titel: "PRÜFUNG KPRUEF1" }), { neu: true }); } catch (e) { fehler = e; }
  pruefe(fehler && fehler.status === 422 && /Titel gibt es/.test(fehler.message), `doppelter Titel (auch andere Schreibweise): „${fehler?.message}“`);
  const anlegen2 = await Promise.all(Array.from({ length: 6 }, () => brain.knotenSchreiben(kn("kpruef3"), { neu: true })));
  pruefe(anlegen2.filter((x) => x.ok).length === 1 && anlegen2.filter((x) => x.konflikt).length === 5, "gleiche Kennung sechsmal gleichzeitig angelegt: einmal, sonst Konflikt");
  r = await brain.knotenSchreiben(kn("kpruef4", { geaendert: Date.now() + 9e9, erstellt: Date.now() + 9e9 }), { neu: true }); pruefe(r.knoten.geaendert <= Date.now() + 2000 && r.knoten.erstellt <= Date.now() + 2000, "Geräte-Uhr in der Zukunft: gespeichert wird höchstens „jetzt“");
  r = await brain.knotenSchreiben(kn("kpruef9"), { erwartet: 3 }); pruefe(r.konflikt && r.aktuell === null, "erwarteter Stand, aber den Eintrag gibt es nicht mehr: nicht wieder angelegt");
  await brain.kantenSchreiben([{ id: "epruef", von: "kpruef1", nach: "kpruef3", art: "verweis" }]);
  await brain.lueckenSchreiben([{ id: "lpruef", frage: "Gibt es Parkplätze?", schluessel: "gibt es parkplatze", anzahl: 2 }]);
  const nz = await Promise.all([brain.nutzungZaehlen(["kpruef1", "kpruef3"], Date.now()), brain.nutzungZaehlen(["kpruef1"], Date.now())]);
  let d2 = await brain.laden();
  pruefe(d2.nutzung.find((n) => n.id === "kpruef1").anzahl === 2 && d2.luecken.length === 1 && d2.kanten.some((k) => k.id === "epruef") && nz[0].length === 2, "Verbindung, Lücke und Nutzung gespeichert – zwei Zählungen gleichzeitig zählen beide");
  // Papierkorb: frisch bleibt, über 30 Tage (Datenbank-Uhr) ist weg – samt Verbindung
  r = await brain.knotenSchreiben(kn("kpruef1", { geloescht: Date.now() }), { erwartet: rev }); pruefe(r.ok && r.knoten.geloescht > 0, "in den Papierkorb gelegt");
  await brain.laden(); await brain.laden(); d2 = await brain.laden(); pruefe(d2.knoten.some((k) => k.id === "kpruef1"), "Papierkorb: frisch Gelöschtes bleibt");
  sql("update brain_nodes set geloescht_am = now() - interval '31 days' where id = 'kpruef1'");
  await brain.laden(); d2 = await brain.laden(); pruefe(!d2.knoten.some((k) => k.id === "kpruef1") && !d2.kanten.some((k) => k.id === "epruef") && sql("select count(*) from brain_versions where knoten_id='kpruef1'") === "0", "Papierkorb: nach 30 Tagen weg, samt Verbindung und Verlauf");
  pruefe(await brain.knotenEntfernen("kpruef3") === true && await brain.knotenEntfernen("kpruef3") === false, "endgültig entfernen: einmal ja, dann gibt es ihn nicht mehr");
  await brain.metaSchreiben("test.x", { a: 1 }); pruefe((await brain.laden()).meta["test.x"].a === 1, "Einstellung geschrieben"); await brain.metaSchreiben("test.x", undefined); pruefe(!("test.x" in (await brain.laden()).meta), "Einstellung entfernt");
  // Rechte: Browser-Schlüssel kommen nirgends ran
  for (const rolle of ["anon", "authenticated"]) {
    const k = jwt(rolle, geheim); const hin = async (pfad, opt = {}) => (await fetch(`${url}/rest/v1/${pfad}`, { ...opt, headers: { apikey: k, Authorization: `Bearer ${k}`, "Content-Type": "application/json" } })).status;
    const stati = [await hin("brain_nodes?select=id"), await hin("brain_gaps?select=id"), await hin("brain_meta?select=wert"), await hin("rpc/brain_knoten_schreiben", { method: "POST", body: JSON.stringify({ p_knoten: kn("khack") }) }), await hin("rpc/brain_nutzung_zaehlen", { method: "POST", body: JSON.stringify({ p_ids: ["s-praxis"] }) }), await hin("rpc/brain_papierkorb_aufraeumen", { method: "POST", body: "{}" })];
    pruefe(stati.every((x) => x === 401 || x === 403 || x === 404), `Rolle ${rolle}: kein Zugriff auf Tabellen und Funktionen (${stati.join(", ")})`);
  }
  // Seed noch einmal: überschreibt nichts, was die Praxis geändert hat
  await brain.knotenSchreiben({ ...d.knoten.find((k) => k.id === "s-kontakt"), inhalt: "von Philipp geändert" }, {});
  sql(SEED_SQL); pruefe((await brain.laden()).knoten.find((k) => k.id === "s-kontakt").inhalt === "von Philipp geändert", "Seed noch einmal: Änderungen der Praxis bleiben");
  // Rückweg aus der Migrationsdatei
  const rueck = MIGRATION.slice(MIGRATION.indexOf("-- RÜCKWEG")).split("\n").filter((z) => /^--   drop /.test(z)).map((z) => z.replace(/^--\s+/, "")).join("\n");
  sql(rueck); sql(rueck); pruefe(sql("select count(*) from pg_tables where tablename like 'brain_%'") === "0" && sql("select count(*) from pg_proc where proname like 'brain_%'") === "0", "Rückweg: alles weg, zweimal ausführbar");
  sql(MIGRATION); sql(SEED_SQL); pruefe(sql("select count(*) from brain_nodes") === String(SEED.knoten.length), "nach dem Rückweg wieder frisch einspielbar");
} catch (e) {
  rot.push(`abgebrochen: ${e.message}`); console.log(`✗ abgebrochen: ${e.message}`);
} finally {
  if (proxy) proxy.close();
  aufraeumen();
}
console.log(`\n${gut} von ${gut + rot.length} grün`);
process.exit(rot.length ? 1 : 0);
