// Cloudflare-Worker-Einstieg: echte Dienste (Workers AI, Anthropic, Supabase) aus den Worker-Secrets.
import { erstelleApp } from "./app.js";
import { erstelleBegrenzer } from "./begrenzer.js";
import { arbeitsspeicherMitTestdaten, supabaseSpeicher } from "./speicher.js";
import { claudeStrukturierung } from "./strukturierung.js";
import { claudeBericht, claudeChat } from "./chat.js";
import { claudeRezeptLeser } from "./rezept.js";
import { whisperTranskription } from "./transkription.js";
import { claudeBrainVorschlag } from "./brain_vorschlag.js";
import { arbeitsspeicherBrain, kontextVomServer, supabaseBrain } from "./brain_abruf.js";
import { arbeitsspeicherZugaenge, supabaseZugaenge } from "./zugaenge.js";
// dieselbe Suche und dasselbe Modell wie im Browser (Dateien im Wurzelordner, laufen in Browser, Node und Worker)
import BRAIN_SUCHE from "../../brain-suche.js";
import BRAIN from "../../brain.js";
import BRAIN_SEED from "../../brain-seed.js";

// Einmal je Worker-Instanz, damit das Rate-Limit über mehrere Anfragen zählt
const begrenzer = erstelleBegrenzer();

// Vorab-Version zum Prüfen (README „Vor dem Livegang mit echtem Claude prüfen“): PULS_SPEICHER und BRAIN_SPEICHER =
// "arbeitsspeicher" → drei Test-Patienten und das Grundwissen im Arbeitsspeicher, einmal je Worker-Instanz. Die echte
// Datenbank wird so nie berührt. Live steht in wrangler.toml BRAIN_SPEICHER = "supabase".
let probeBrain = null;
function brainFuer(env) {
  if (env.BRAIN_SPEICHER === "supabase") return supabaseBrain(env);
  if (env.BRAIN_SPEICHER !== "arbeitsspeicher") return null;
  if (!probeBrain) probeBrain = arbeitsspeicherBrain({ knoten: BRAIN_SEED.knoten, kanten: BRAIN_SEED.kanten, meta: { seed: BRAIN_SEED.version } });
  return probeBrain;
}
// v2.11-Prototyp: eigene Zugänge pro Person – nur mit PULS_ZUGAENGE = "an" (live aus; braucht vorher die Migration
// 20261220_v211_zugaenge.sql). Ohne den Schalter gibt es weder die Routen noch die neuen Spalten.
let probeZugaenge = null;
function zugaengeFuer(env) {
  if (env.PULS_ZUGAENGE !== "an") return null;
  if (env.PULS_SPEICHER !== "arbeitsspeicher") return supabaseZugaenge(env);
  if (!probeZugaenge) probeZugaenge = arbeitsspeicherZugaenge();
  return probeZugaenge;
}
let probeSpeicher = null;
function speicherFuer(env) {
  if (env.PULS_SPEICHER !== "arbeitsspeicher") return supabaseSpeicher(env);
  if (!probeSpeicher) probeSpeicher = arbeitsspeicherMitTestdaten();
  return probeSpeicher;
}

export default {
  async fetch(request, env) {
    const brainSpeicher = brainFuer(env); // gemeinsames Brain der Praxis (v2.8); null = keine Routen /api/brain…
    const app = erstelleApp({
      speicher: speicherFuer(env),
      transkribieren: whisperTranskription(env),
      strukturieren: claudeStrukturierung(env),
      chatten: claudeChat(env),
      berichten: claudeBericht(env),
      rezeptLesen: claudeRezeptLeser(env), // v2.6 Rezept per Foto (Claude liest das Bild)
      brainVorschlagen: claudeBrainVorschlag(env),
      brainSpeicher,
      zugaenge: zugaengeFuer(env),
      brainAbruf: brainSpeicher ? ({ frage, verlauf }) => kontextVomServer({ brainSpeicher, BRAIN, SUCHE: BRAIN_SUCHE, frage, verlauf, alles: true }) : null,
      begrenzer,
    });
    return app(request, env);
  },
};
