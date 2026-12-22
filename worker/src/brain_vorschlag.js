// Brain-Interview: aus einer Antwort der Praxis einen Vorschlag für einen Brain-Eintrag formulieren (Claude, JSON-Schema).
// Puls speichert nie selbst – der Vorschlag geht als Karte an die Oberfläche, gespeichert wird erst nach „Übernehmen“.
// Eigene Datei, damit brain.js von keiner anderen Worker-Datei abhängt (chat.js baut auf brain.js auf).
import Anthropic from "@anthropic-ai/sdk";
import { BRAIN_VORSCHLAG_PROMPT, BRAIN_VORSCHLAG_SCHEMA, brainVorschlagInhalt, brainVorschlagNachricht } from "./brain.js";
import { ChatFehler, kiFehler } from "./chat.js";
import { nachSchema } from "./modelle.js";
import { StrukturFehler, jsonAusAntwort } from "./strukturierung.js";

/**
 * Liefert eine Funktion ({ knoten: { id, titel, inhalt }, antwort }) → { inhalt } – oder null ohne KI-Schlüssel.
 * Leerer inhalt heißt: Die Antwort beantwortet den offenen Punkt nicht (die Route sagt das dann freundlich).
 */
export function claudeBrainVorschlag(env) {
  if (!env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 90_000 });
  return async ({ knoten, antwort }) => {
    let ergebnis;
    try {
      ergebnis = await nachSchema(client, env, "brain", {
        prompt: BRAIN_VORSCHLAG_PROMPT,
        schema: BRAIN_VORSCHLAG_SCHEMA,
        messages: [{ role: "user", content: brainVorschlagNachricht({ knoten, antwort }) }],
      });
    } catch (e) {
      // Ausfall, Überlastung, Zeitüberschreitung: Wiederholen kann helfen → StrukturFehler („Nochmal versuchen“)
      const f = kiFehler(e, "brain");
      throw f instanceof ChatFehler ? new StrukturFehler(f.message) : f;
    }
    if (ergebnis.stop_reason === "refusal") throw new StrukturFehler("Die KI hat diesen Vorschlag nicht formuliert. Bitte die Antwort prüfen und noch einmal versuchen.");
    if (ergebnis.stop_reason === "max_tokens") throw new StrukturFehler("Die Antwort ist zu lang für einen Durchgang.");
    if (ergebnis.stop_reason !== "end_turn") throw new StrukturFehler("Die Antwort der KI war unvollständig. Bitte noch einmal versuchen.");
    const daten = jsonAusAntwort(ergebnis);
    if (!daten) throw new StrukturFehler("Die Antwort der KI war nicht lesbar. Bitte noch einmal versuchen.");
    return { inhalt: brainVorschlagInhalt(daten) };
  };
}
