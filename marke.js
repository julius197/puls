/* Name der Assistenz: „Puls“ (Philipp Engelhardt, 09.12.2026 – endgültig).
   Jeder Text, den Oberfläche, Demo, PDF und Worker (KI-Anweisungen, Fehlermeldungen) zusammensetzen, nimmt den Namen von
   hier (MARKE.NAME). Feste Texte – index.html, Praxiswissen, Kernregeln, Fähigkeiten-Register – schreiben ihn direkt hin,
   damit beim Laden nie ein anderer Name aufblitzt.
   v2.7: Die Platzhalter-Ersetzung aus v2.6 (einsetzen/namenEinsetzen) ist weg. Der Name steht fest, und „Puls“ ist auch
   ein Fachwort (Herzfrequenz) – eine automatische Ersetzung würde später echte Befunde treffen.
   Wer den Namen doch noch einmal ändert: diese Zeile, dann die festen Texte (der Namens-Wächter tests/namenswaechter.mjs
   und worker/test/marke.test.js zeigen jede Stelle), Version hochzählen, Brain-Seed neu erzeugen
   (`cd worker && node dev/brain_seed_erzeugen.mjs`). */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === "object" && module.exports) module.exports = modul;
  else wurzel.PulsMarke = modul;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const NAME = "Puls";
  /** Erster Buchstabe für das runde Zeichen (Avatar, Anmeldung). */
  const ZEICHEN = NAME.charAt(0).toUpperCase();
  return Object.freeze({ NAME, ZEICHEN });
});
