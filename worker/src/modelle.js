// v2.12 – Welches Claude-Modell macht welche Aufgabe? Eingestellt wird das an EINER Stelle: wrangler.toml, [vars],
// je Aufgabe eine Zeile MODELL_… = "modell:aufwand". Dieses Modul liest die Zeilen; sonst steht nirgends ein Modellname.
//
// Leere Zeile = ANTHROPIC_MODELL (gilt für alle Aufgaben ohne eigene Zeile), ohne das BISHERIGES_MODELL.
// Das bisherige Modell ist zugleich das Netz unter jedem neuen: Nimmt die API ein neues Modell nicht an (Name unbekannt,
// für das Konto nicht frei – Opus 5.6 verlangt 30 Tage Datenspeicherung) oder hält eine Antwort die vorgegebene Form nicht
// ein, beantwortet das bisherige Modell diese eine Anfrage. Ein Tippfehler in der Einstellung legt Puls also nicht lahm.
//
// Die Anfragen verstehen alle drei Modelle gleich (Anthropic-Doku, geprüft am 22.12.2026): kein `thinking`, keine
// `temperature`, kein erzwungenes Werkzeug – und der Aufwand immer ausdrücklich, weil eine Stufe je Modell etwas anderes heißt.
import Anthropic from "@anthropic-ai/sdk";

export const BISHERIGES_MODELL = "claude-opus-5-5";
export const FALLBACK_BETA = "server-side-fallback-2026-07-01"; // lehnt ein Modell ab, übernimmt serverseitig das empfohlene Ersatzmodell
export const MAX_ANTWORT = 16000; // das Denken zählt mit – reichlich Platz für Notiz, Bericht und Antwort

/** Aufgaben: Zeile in wrangler.toml, dazu Einstellung und Standard für den Aufwand ohne eigene Zeile. */
export const AUFGABEN = {
  gespraech: { zeile: "MODELL_GESPRAECH", aufwand: "ANTHROPIC_EFFORT", standard: "low" }, // Fragen, Suche, Brain im Chat
  brain: { zeile: "MODELL_BRAIN", aufwand: "ANTHROPIC_EFFORT", standard: "low" }, // Vorschlag für einen Brain-Eintrag
  notiz: { zeile: "MODELL_NOTIZ", aufwand: "ANTHROPIC_EFFORT", standard: "low" }, // Diktat → Notiz
  rezept: { zeile: "MODELL_REZEPT", aufwand: "ANTHROPIC_EFFORT_REZEPT", standard: "medium" }, // Rezept-Foto lesen (Ziffern, Handschrift)
  bericht: { zeile: "MODELL_BERICHT", aufwand: "ANTHROPIC_EFFORT_BERICHT", standard: "medium" }, // Therapiebericht über viele Sitzungen
};

const STUFEN = ["low", "medium", "high", "xhigh", "max"]; // Aufwand – alle drei Modelle nehmen alle fünf
const ZEILE = new RegExp(`^(claude-[a-z0-9-]+):(${STUFEN.join("|")})$`);
const wert = (x) => String(x ?? "").trim();

/**
 * Modell und Aufwand für eine Aufgabe: { modell, aufwand, rueckfall }.
 * `rueckfall` ist das bisherige Modell mit seinem eigenen Aufwand – oder null, wenn es ohnehin schon läuft.
 */
export function modellFuer(env, aufgabe) {
  const a = AUFGABEN[aufgabe];
  if (!a) throw new Error(`Unbekannte Aufgabe: ${aufgabe}`);
  const aufwand = STUFEN.includes(wert(env[a.aufwand])) ? wert(env[a.aufwand]) : a.standard;
  const zeile = wert(env[a.zeile]);
  const teile = ZEILE.exec(zeile);
  if (zeile && !teile) console.log(`Einstellung ${a.zeile} nicht verstanden (Form: "modell:aufwand") – sie gilt nicht.`);
  const wahl = teile ? { modell: teile[1], aufwand: teile[2] } : { modell: wert(env.ANTHROPIC_MODELL) || BISHERIGES_MODELL, aufwand };
  return { ...wahl, rueckfall: wahl.modell === BISHERIGES_MODELL ? null : { modell: BISHERIGES_MODELL, aufwand, rueckfall: null } };
}

/** Nimmt die API das Modell oder seine Einstellungen grundsätzlich nicht an? Wiederholen hilft dann nicht, das bisherige Modell schon. */
export const modellAbgelehnt = (e) => e instanceof Anthropic.APIError && [400, 403, 404].includes(e.status);

/** Läuft ein neues Modell, steht je Antwort im Log, welches wirklich geantwortet hat – so ist ein Wechsel zu sehen. Nie Inhalte. */
export function modellMelden(aufgabe, wahl, antwort) {
  if (wahl.rueckfall) console.log(`Modell für ${aufgabe}: ${antwort.model} hat geantwortet.`);
}

/** Wechsel auf das bisherige Modell protokollieren (für `wrangler tail`) – nie Inhalte, nur Grund und Anfrage-Nummer. */
export function rueckfallMelden(aufgabe, wahl, grund) {
  const g = typeof grund === "string" ? grund : `${grund.status} ${grund.error?.error?.type || "api_error"} ${grund.requestID ?? ""}`.trim();
  console.log(`Modell für ${aufgabe}: ${wahl.modell} ging nicht (${g}) – ${wahl.rueckfall.modell} übernimmt.`);
}

/**
 * Eine Antwort nach festem JSON-Schema holen (Notiz, Rezept, Bericht, Brain-Vorschlag). Den stop_reason prüft der Aufrufer:
 * Gelesen wird nur bei „end_turn“ – neuere Modelle können mit „schema_enforcement_failed“ enden, dann ist der Text ein Bruchstück.
 */
export async function nachSchema(client, env, aufgabe, { prompt, schema, messages }) {
  const anfrage = ({ modell, aufwand }) => client.beta.messages.create({
    model: modell,
    max_tokens: MAX_ANTWORT,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: { effort: aufwand, format: { type: "json_schema", schema } },
    system: [{ type: "text", text: prompt, cache_control: { type: "ephemeral" } }],
    messages,
  });
  const wahl = modellFuer(env, aufgabe);
  if (!wahl.rueckfall) return anfrage(wahl);
  let grund;
  try {
    const antwort = await anfrage(wahl);
    if (antwort.stop_reason !== "schema_enforcement_failed") { modellMelden(aufgabe, wahl, antwort); return antwort; }
    grund = antwort.stop_reason;
  } catch (e) {
    if (!modellAbgelehnt(e)) throw e; // Ausfall, Überlastung, Zeitüberschreitung: wie bisher melden
    grund = e;
  }
  rueckfallMelden(aufgabe, wahl, grund);
  return anfrage(wahl.rueckfall);
}
