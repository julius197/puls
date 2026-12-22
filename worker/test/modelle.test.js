// v2.12 – Modell je Aufgabe (src/modelle.js): eine Stelle zum Einstellen, das bisherige Modell als Netz darunter, neue
// Stopp-Gründe. Alle Antworten sind nachgebaut – kein Test ruft die echte API auf.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import PRAXIS from "../../praxislogik.js";
import { AUFGABEN, BISHERIGES_MODELL, FALLBACK_BETA, MAX_ANTWORT, modellAbgelehnt, modellFuer } from "../src/modelle.js";
import { BRAIN_VORSCHLAG_SCHEMA, BRAIN_WERKZEUGE } from "../src/brain.js";
import { claudeBrainVorschlag } from "../src/brain_vorschlag.js";
import { BERICHT_SCHEMA, WERKZEUGE, claudeBericht, claudeChat, erstelleWerkzeuge } from "../src/chat.js";
import { NOTIZ_SCHEMA, normalisieren } from "../src/notiz.js";
import { REZEPT_SCHEMA, claudeRezeptLeser } from "../src/rezept.js";
import { arbeitsspeicher } from "../src/speicher.js";
import { claudeStrukturierung } from "../src/strukturierung.js";

const WORKER = join(dirname(fileURLToPath(import.meta.url)), "..");
const TOML = readFileSync(join(WORKER, "wrangler.toml"), "utf8");
const zeilen = (re) => Object.fromEntries([...TOML.matchAll(re)].map((m) => [m[1], m[2]]));
const LIVE = zeilen(/^([A-Z_]+) = "([^"]*)"$/gm); // was der Worker beim Ausspielen bekommt
// Mit und ohne # davor: Wer umstellt, bekommt genau einen roten Test („live alles beim Alten“) – die übrigen prüfen weiter beide Fassungen
const VORSCHLAG = zeilen(/^#?(MODELL_[A-Z]+) = "([^"]*)"$/gm);
const BISHER = Object.fromEntries(Object.entries(LIVE).filter(([k]) => !k.startsWith("MODELL_")));
const OPUS = "claude-opus-5-6";
const SONNET = "claude-sonnet-5-6";
const GEHEIM = "Schulter rechts, Flexion 120 Grad"; // Testdiktat – darf in keinem Log stehen

const json = (inhalt, status = 200) => new Response(JSON.stringify(inhalt), { status, headers: { "content-type": "application/json", "request-id": "req_7", "x-should-retry": "false" } });
const antwort = (stop_reason, ...texte) => json({ id: "m", type: "message", role: "assistant", model: "egal", stop_reason, content: texte.map((t) => (typeof t === "string" ? { type: "text", text: t } : t)), usage: { input_tokens: 1, output_tokens: 1 } });
const absage = (status, type = "invalid_request_error") => json({ type: "error", error: { type, message: `${GEHEIM} – Data retention` } }, status);
const FALLBACK = { type: "fallback", from: { model: SONNET }, to: { model: "claude-sonnet-5-5" }, trigger: { type: "refusal", category: "bio" } };

/** Strom der API nachbauen; `abriss` beendet ihn mit einem Fehler-Ereignis statt sauber. */
function strom(bloecke, stop, { abriss = false } = {}) {
  const ev = [{ type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "egal", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }];
  bloecke.forEach((b, index) => {
    const start = b.type === "text" ? { type: "text", text: "" } : b.type === "tool_use" ? { ...b, input: {} } : b.type === "thinking" ? { type: "thinking", thinking: "", signature: "" } : b;
    ev.push({ type: "content_block_start", index, content_block: start });
    if (b.type === "text") ev.push({ type: "content_block_delta", index, delta: { type: "text_delta", text: b.text } });
    if (b.type === "tool_use") ev.push({ type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
    if (b.type === "thinking") ev.push({ type: "content_block_delta", index, delta: { type: "signature_delta", signature: b.signature } });
    ev.push({ type: "content_block_stop", index });
  });
  if (abriss) ev.push({ type: "error", error: { type: "invalid_request_error", message: "Abriss" } });
  else ev.push({ type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 1 } }, { type: "message_stop" });
  return new Response(ev.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), { status: 200, headers: { "content-type": "text/event-stream" } });
}

/** fetch durch eine feste Folge von Antworten ersetzen; `koerper(i)` = i-te Anfrage an die API. */
function api(...folge) {
  const mock = vi.fn();
  folge.forEach((a) => mock.mockResolvedValueOnce(a));
  mock.mockImplementation(async () => { throw new Error("eine Anfrage zu viel"); });
  vi.stubGlobal("fetch", mock);
  return { mock, koerper: (i) => JSON.parse(mock.mock.calls[i][1].body), kopf: (i) => new Headers(mock.mock.calls[i][1].headers) };
}
const logs = () => { const l = vi.spyOn(console, "log").mockImplementation(() => {}); return () => l.mock.calls.map((c) => String(c[0])); };
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const NOTIZ = { befund: [GEHEIM], massnahmen: [], verlauf: [], hausaufgaben: [], unklar: [] };
const BERICHT = { ausgangsbefund: [{ text: "Flexion 90°", quellen: [1], angabe_patient: false }] };
const SITZUNG = { id: "11111111-1111-4111-8111-111111111111", erstellt_am: "2026-11-03T09:30:00.000Z", strukturiert: normalisieren(NOTIZ), rohtext: "x" };
// Aufgabe → [Einstellung, Aufruf wie im Worker, gute Antwort, was daraus wird, Schema]
const NACH_SCHEMA = {
  notiz: { ruf: (env) => claudeStrukturierung(env)(GEHEIM), gut: NOTIZ, ergebnis: normalisieren(NOTIZ), schema: NOTIZ_SCHEMA, aufwandAlt: "low" },
  rezept: { ruf: (env) => claudeRezeptLeser(env)({ bild: "QUJD", typ: "image/jpeg" }), gut: { diagnose: GEHEIM }, ergebnis: { diagnose: GEHEIM }, schema: REZEPT_SCHEMA, aufwandAlt: "medium" },
  bericht: { ruf: (env) => claudeBericht(env)({ patient: { kuerzel: "TP-01" }, verdichtung: PRAXIS.verlaufVerdichten([SITZUNG]), verordnung: null }), gut: BERICHT, ergebnis: BERICHT, schema: BERICHT_SCHEMA, aufwandAlt: "medium" },
  brain: { ruf: (env) => claudeBrainVorschlag(env)({ knoten: { id: "k", titel: "Parken", inhalt: "" }, antwort: GEHEIM }), gut: { inhalt: "Parken im Hof." }, ergebnis: { inhalt: "Parken im Hof." }, schema: BRAIN_VORSCHLAG_SCHEMA, aufwandAlt: "low" },
};
const KI = { ...BISHER, ANTHROPIC_API_KEY: "sk-test" };
const NEU = { ...KI, ...VORSCHLAG }; // so sähe es nach der Freigabe aus

describe("Einstellung: eine Stelle, live alles beim Alten", () => {
  it("mit der wrangler.toml von heute läuft jede Aufgabe auf dem bisherigen Modell mit dem bisherigen Aufwand", () => {
    expect(BISHERIGES_MODELL).toBe("claude-opus-5-5");
    expect(LIVE.ANTHROPIC_MODELL).toBe(BISHERIGES_MODELL);
    expect(Object.keys(LIVE).filter((k) => k.startsWith("MODELL_"))).toEqual([]);
    for (const env of [LIVE, {}]) {
      expect(Object.fromEntries(Object.keys(AUFGABEN).map((a) => [a, modellFuer(env, a)]))).toEqual({
        gespraech: { modell: BISHERIGES_MODELL, aufwand: "low", rueckfall: null },
        brain: { modell: BISHERIGES_MODELL, aufwand: "low", rueckfall: null },
        notiz: { modell: BISHERIGES_MODELL, aufwand: "low", rueckfall: null },
        rezept: { modell: BISHERIGES_MODELL, aufwand: "medium", rueckfall: null },
        bericht: { modell: BISHERIGES_MODELL, aufwand: "medium", rueckfall: null },
      });
    }
  });

  it("der Vorschlag ist vollständig und gültig; darunter bleibt das bisherige Modell", () => {
    expect(Object.keys(VORSCHLAG).sort()).toEqual(Object.values(AUFGABEN).map((a) => a.zeile).sort());
    const wahl = Object.fromEntries(Object.keys(AUFGABEN).map((a) => [a, modellFuer({ ...BISHER, ...VORSCHLAG }, a)]));
    expect(Object.fromEntries(Object.entries(wahl).map(([a, w]) => [a, `${w.modell}:${w.aufwand}`]))).toEqual({
      gespraech: `${SONNET}:medium`, brain: `${SONNET}:medium`, notiz: `${OPUS}:medium`, rezept: `${OPUS}:medium`, bericht: `${OPUS}:medium`,
    });
    expect(Object.fromEntries(Object.entries(wahl).map(([a, w]) => [a, `${w.rueckfall.modell}:${w.rueckfall.aufwand}`]))).toEqual({
      gespraech: "claude-opus-5-5:low", brain: "claude-opus-5-5:low", notiz: "claude-opus-5-5:low", rezept: "claude-opus-5-5:medium", bericht: "claude-opus-5-5:medium",
    });
  });

  it("eine Aufgabe lässt sich allein umstellen; ein Tippfehler gilt nicht und steht im Log", () => {
    const l = logs();
    expect(modellFuer({ ...BISHER, MODELL_REZEPT: ` ${OPUS}:high ` }, "rezept")).toMatchObject({ modell: OPUS, aufwand: "high" });
    expect(modellFuer({ ...BISHER, MODELL_REZEPT: `${OPUS}:high` }, "bericht").modell).toBe(BISHERIGES_MODELL);
    expect(l()).toEqual([]);
    for (const falsch of [OPUS, `${OPUS}:mittel`, "opus:low", `${OPUS}:medium;`, `${OPUS} medium`]) {
      expect(modellFuer({ ...BISHER, MODELL_NOTIZ: falsch }, "notiz"), falsch).toEqual({ modell: BISHERIGES_MODELL, aufwand: "low", rueckfall: null });
    }
    expect(l()).toHaveLength(5);
    expect(l()[0]).toBe('Einstellung MODELL_NOTIZ nicht verstanden (Form: "modell:aufwand") – sie gilt nicht.');
    expect(modellFuer({ ANTHROPIC_EFFORT: "lwo", ANTHROPIC_EFFORT_BERICHT: "high" }, "notiz").aufwand).toBe("low");
    expect(modellFuer({ ANTHROPIC_EFFORT: "lwo", ANTHROPIC_EFFORT_BERICHT: "high" }, "bericht").aufwand).toBe("high");
    expect(() => modellFuer({}, "gibtsnicht")).toThrow(/Unbekannte Aufgabe/);
  });

  it("nirgends sonst im Worker steht ein Modellname", () => {
    const dateien = [...readdirSync(join(WORKER, "src")).map((d) => join("src", d)), join("dev", "lokal.mjs")];
    expect(dateien.length).toBeGreaterThan(10);
    expect(dateien.filter((d) => /claude-(?:opus|sonnet|haiku|fable)-\d/.test(readFileSync(join(WORKER, d), "utf8")))).toEqual([join("src", "modelle.js")]);
  });
});

describe.each(Object.keys(NACH_SCHEMA))("Antwort nach Schema: %s", (name) => {
  const { ruf, gut, ergebnis, schema, aufwandAlt } = NACH_SCHEMA[name];
  const neu = modellFuer(NEU, name);

  it("fragt das eingestellte Modell – mit Aufwand, Schema und Ersatzmodell, ohne alles, was neue Modelle ablehnen", async () => {
    const a = api(antwort("end_turn", JSON.stringify(gut)));
    expect(await ruf(NEU)).toEqual(ergebnis);
    const k = a.koerper(0);
    expect(k).toMatchObject({ model: neu.modell, max_tokens: MAX_ANTWORT, fallbacks: "default", output_config: { effort: neu.aufwand, format: { type: "json_schema", schema } } });
    expect(a.kopf(0).get("anthropic-beta")).toContain(FALLBACK_BETA);
    for (const feld of ["thinking", "temperature", "top_p", "top_k", "tool_choice", "output_format"]) expect(k).not.toHaveProperty(feld);
    expect(k.messages.at(-1).role).toBe("user"); // keine vorgeschriebene Antwort (400 auf neuen Modellen)
  });

  it("im Log steht, welches Modell geantwortet hat – nur bei einem neuen, und nie ein Inhalt", async () => {
    const l = logs();
    api(antwort("end_turn", JSON.stringify(gut)), antwort("end_turn", JSON.stringify(gut)));
    await ruf(NEU);
    expect(l()).toEqual([`Modell für ${name}: egal hat geantwortet.`]); // „egal“ nennt sich die nachgebaute Antwort
    await ruf(KI);
    expect(l()).toHaveLength(1);
  });

  it.each([[400, "invalid_request_error"], [403, "permission_error"], [404, "not_found_error"]])("API nimmt das neue Modell nicht an (%i): Das bisherige antwortet, im Log kein Inhalt", async (status, type) => {
    const l = logs();
    const a = api(absage(status, type), antwort("end_turn", JSON.stringify(gut)));
    expect(await ruf(NEU)).toEqual(ergebnis);
    expect(a.koerper(1)).toEqual({ ...a.koerper(0), model: BISHERIGES_MODELL, output_config: { ...a.koerper(0).output_config, effort: aufwandAlt } });
    expect(l()).toEqual([`Modell für ${name}: ${neu.modell} ging nicht (${status} ${type} req_7) – ${BISHERIGES_MODELL} übernimmt.`]);
  });

  it("neue Modelle können ohne passende Antwort enden (schema_enforcement_failed): verwerfen, das bisherige antwortet", async () => {
    const l = logs();
    const a = api(antwort("schema_enforcement_failed", JSON.stringify({ ...gut, befund: ["erfunden"] })), antwort("end_turn", JSON.stringify(gut)));
    expect(await ruf(NEU)).toEqual(ergebnis);
    expect(a.mock).toHaveBeenCalledTimes(2);
    expect(l()).toEqual([`Modell für ${name}: ${neu.modell} ging nicht (schema_enforcement_failed) – ${BISHERIGES_MODELL} übernimmt.`]);
  });

  it("scheitern beide, kommt eine verständliche Meldung – ein Bruchstück wird nie als Ergebnis gelesen", async () => {
    logs();
    for (const grund of ["schema_enforcement_failed", "model_context_window_exceeded"]) {
      const a = api(antwort(grund, JSON.stringify(gut)), antwort(grund, JSON.stringify(gut)));
      await expect(ruf(KI), grund).rejects.toThrow(/unvollständig\. Bitte noch einmal versuchen\./);
      expect(a.mock).toHaveBeenCalledTimes(1); // das bisherige Modell hat kein Netz darunter – wie heute
    }
    api(absage(400), absage(400));
    await expect(ruf(NEU)).rejects.toThrow(name === "rezept" ? /Foto konnte die KI nicht annehmen/ : /antwortet nicht|nicht erreichbar|gerade nicht/);
  });

  it("Ausfall oder Überlastung ist kein Grund für einen Wechsel: Meldung wie bisher, keine zweite Anfrage", async () => {
    for (const [status, type] of [[401, "authentication_error"], [429, "rate_limit_error"], [529, "overloaded_error"]]) {
      logs();
      const a = api(absage(status, type));
      await expect(ruf(NEU), String(status)).rejects.toThrow();
      expect(a.mock, String(status)).toHaveBeenCalledTimes(1);
      vi.restoreAllMocks();
    }
  });

  it("Wechsel aufs Ersatzmodell mitten in der Antwort: Nur der letzte Textblock zählt (schon beim bisherigen Modell)", async () => {
    const ganz = JSON.stringify(gut);
    api(antwort("end_turn", ganz.slice(0, 12), FALLBACK, ganz));
    expect(await ruf(KI)).toEqual(ergebnis);
  });
});

describe("Gespräch", () => {
  const lauf = async (env, ...folge) => {
    const speicher = arbeitsspeicher();
    await speicher.neuerPatient({ kuerzel: "TP-01", pseudonym: "Testfall (fiktiv)" });
    const werkzeuge = erstelleWerkzeuge({ speicher, strukturieren: vi.fn() });
    const ausfuehren = vi.spyOn(werkzeuge, "ausfuehren");
    const a = api(...folge);
    const ereignisse = [];
    let fehler = null;
    await claudeChat(env)({ verlauf: [{ role: "user", content: "Wer ist da?" }], werkzeuge, senden: (e) => ereignisse.push(e) }).catch((e) => { fehler = e; });
    return { ...a, fehler, ausfuehren, ereignisse, text: ereignisse.filter((e) => e.t === "text").map((e) => e.d).join("") };
  };
  const suche = { type: "tool_use", id: "toolu_1", name: "patienten_auflisten", input: {} };
  const ohneVerbrauch = (l) => l().filter((z) => !z.startsWith("Claude Gespräch:"));

  it("neues Modell mit eigenem Aufwand, Werkzeug-Runde: Der Verlauf wächst nur hinten, der Anfang bleibt gleich", async () => {
    const l = logs();
    const r = await lauf(NEU, strom([{ type: "thinking", signature: "s1" }, suche], "tool_use"), strom([{ type: "text", text: "TP-01 ist da." }], "end_turn"));
    expect(r.fehler).toBeNull();
    expect(ohneVerbrauch(l)).toEqual(Array(2).fill("Modell für gespraech: egal hat geantwortet.")); // je Runde eine Zeile
    expect(r.text).toBe("TP-01 ist da.");
    const [eins, zwei] = [r.koerper(0), r.koerper(1)];
    expect(eins).toMatchObject({ model: SONNET, output_config: { effort: "medium" }, fallbacks: "default", stream: true });
    for (const feld of ["thinking", "temperature", "top_p", "top_k", "tool_choice"]) expect(eins).not.toHaveProperty(feld);
    expect({ ...zwei, messages: zwei.messages.slice(0, eins.messages.length) }).toEqual(eins); // sonst 400 „bound to a different conversation“
    expect(zwei.messages[1].content[0]).toMatchObject({ type: "thinking", signature: "s1" });
  });

  it("API nimmt das neue Modell nicht an: Das bisherige führt dieses Gespräch bis zum Ende, gemeldet wird es einmal", async () => {
    const l = logs();
    const r = await lauf(NEU, absage(404, "not_found_error"), strom([suche], "tool_use"), strom([{ type: "text", text: "TP-01 ist da." }], "end_turn"));
    expect(r.fehler).toBeNull();
    expect(r.text).toBe("TP-01 ist da.");
    expect([0, 1, 2].map((i) => `${r.koerper(i).model}:${r.koerper(i).output_config.effort}`)).toEqual([`${SONNET}:medium`, "claude-opus-5-5:low", "claude-opus-5-5:low"]);
    expect(ohneVerbrauch(l)).toEqual([`Modell für gespraech: ${SONNET} ging nicht (404 not_found_error req_7) – ${BISHERIGES_MODELL} übernimmt.`]);
  });

  it("Absage erst nach dem Werkzeug: Das bisherige Modell macht mit demselben Verlauf weiter, das Werkzeug läuft nicht doppelt", async () => {
    logs();
    const r = await lauf(NEU, strom([suche], "tool_use"), absage(400), strom([{ type: "text", text: "TP-01 ist da." }], "end_turn"));
    expect(r.text).toBe("TP-01 ist da.");
    expect(r.ausfuehren).toHaveBeenCalledTimes(1);
    expect(r.koerper(2).messages).toEqual(r.koerper(1).messages);
    expect(r.koerper(2).model).toBe(BISHERIGES_MODELL);
  });

  it("mitten in einer Antwort wird nie gewechselt; das bisherige Modell hat kein zweites Netz", async () => {
    logs();
    const r = await lauf(NEU, strom([{ type: "text", text: "TP-01 " }], "end_turn", { abriss: true }));
    expect(r.fehler).toBeTruthy();
    expect(r.mock).toHaveBeenCalledTimes(1);
    const alt = await lauf(KI, absage(400));
    expect(alt.fehler).toBeTruthy();
    expect(alt.mock).toHaveBeenCalledTimes(1);
  });

  it("nach einem Wechsel aufs Ersatzmodell gehen Wechsel-Block und Denkblock unverändert zurück", async () => {
    logs();
    const r = await lauf(KI, strom([{ type: "text", text: "Ich " }, { type: "thinking", signature: "alt" }, FALLBACK, { type: "thinking", signature: "neu" }, suche], "tool_use"), strom([{ type: "text", text: "TP-01 ist da." }], "end_turn"));
    expect(r.koerper(1).messages[1].content).toEqual([{ type: "text", text: "Ich " }, FALLBACK, { type: "thinking", thinking: "", signature: "neu" }, suche]);
  });
});

describe("Was neue Modelle strenger prüfen", () => {
  it("Absage heißt nur 400, 403 und 404 – Überlastung, Zeitüberschreitung und Abbruch nicht", () => {
    const fehler = (status) => Anthropic.APIError.generate(status, { type: "error", error: { type: "x", message: "x" } }, "m", new Headers());
    expect([400, 401, 403, 404, 409, 429, 500, 529].filter((s) => modellAbgelehnt(fehler(s)))).toEqual([400, 403, 404]);
    for (const e of [new Anthropic.APIUserAbortError(), new Anthropic.APIConnectionTimeoutError(), new Error("400")]) expect(modellAbgelehnt(e)).toBe(false);
  });

  it("die Schemas nutzen nur erlaubte Schlüsselwörter, jedes Feld ist Pflicht (fehlende Angaben sind null oder leer)", () => {
    const ERLAUBT = new Set(["type", "properties", "required", "additionalProperties", "items", "enum", "anyOf", "format", "description"]);
    const pruefe = (s, wo) => {
      for (const k of Object.keys(s)) expect(ERLAUBT.has(k), `${wo}: ${k}`).toBe(true);
      if (s.type === "object") {
        expect(s.additionalProperties, wo).toBe(false);
        expect([...s.required].sort(), wo).toEqual(Object.keys(s.properties).sort());
        for (const [k, v] of Object.entries(s.properties)) pruefe(v, `${wo}.${k}`);
      }
      if (s.items) pruefe(s.items, `${wo}[]`);
      (s.anyOf || []).forEach((x) => pruefe(x, `${wo}|`));
    };
    for (const [name, { schema }] of Object.entries(NACH_SCHEMA)) pruefe(schema, name);
    for (const w of [...WERKZEUGE, ...BRAIN_WERKZEUGE]) expect(Object.keys(w).sort()).toEqual(["description", "input_schema", "name"]); // kein „strict“: Werkzeuge prüfen ihre Eingaben selbst
  });
});
