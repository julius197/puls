/* Name der Assistenz – steht NUR hier (v2.6, Philipp 09.12.2026: „Gabi“ ist ein Platzhalter und wird ersetzt).
   Umbenennen = die Zeile NAME ändern. Danach wie bei jedem Release: Versionsnummer (?v= in index.html und VERSION in
   app.js) erhöhen, Worker neu deployen, Seite neu laden. Oberfläche, Demo, PDF und alle KI-Anweisungen (Worker) lesen den
   Namen von hier; die festen Texte in index.html werden beim Start ersetzt (namenEinsetzen).
   Bewusst NICHT umbenannt (technische Namen, sonst gingen gespeicherte Gespräche, Zugang und Einstellungen verloren):
   Speicher-Schlüssel „gabi.…“, IndexedDB „gabi“, Kopfzeile X-Gabi-Zugang, Domain gabi.automatilabs.de, Worker gabi-api.
   Das Brain (live aus) hat erzeugte Daten mit dem Namen: nach dem Umbenennen `cd worker && node dev/brain_seed_erzeugen.mjs`. */
(function (wurzel, fabrik) {
  const modul = fabrik();
  if (typeof module === "object" && module.exports) module.exports = modul;
  else wurzel.GabiMarke = modul;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const NAME = "Gabi";

  /** Genitiv („Gabis Antwort“): s anhängen, bei s/ß/x/z-Endung nur ein Apostroph („Max’ Antwort“). */
  const GENITIV = /[sßxz]$/i.test(NAME) ? `${NAME}’` : `${NAME}s`;
  const WORT = /\bGabi(s)?\b(?!\s+Diem)/g; // Platzhalter in index.html und knowledge/*.md – „Gabi Diem“ (Praxismanagerin) bleibt

  /** Ersetzt den Platzhalter-Namen „Gabi“ (auch „Gabis“) in einem Text durch den eingestellten Namen. */
  function einsetzen(text) {
    if (NAME === "Gabi") return String(text);
    return String(text).replace(WORT, (_, s) => (s ? GENITIV : NAME));
  }

  /**
   * Feste Texte der Seite (index.html) auf den eingestellten Namen bringen: Textknoten und die sichtbaren Attribute
   * (placeholder, aria-label, title, alt, content der Beschreibung). Bei „Gabi“ passiert nichts.
   */
  function namenEinsetzen(dokument) {
    if (NAME === "Gabi" || !dokument) return;
    dokument.title = einsetzen(dokument.title);
    const gang = dokument.createTreeWalker(dokument.documentElement, 4 /* NodeFilter.SHOW_TEXT */);
    for (let k = gang.nextNode(); k; k = gang.nextNode()) if (k.nodeValue.includes("Gabi")) k.nodeValue = einsetzen(k.nodeValue);
    for (const el of dokument.querySelectorAll("[placeholder],[aria-label],[title],[alt],meta[name=description]")) {
      for (const attr of ["placeholder", "aria-label", "title", "alt", "content"]) {
        const v = el.getAttribute(attr);
        if (v && v.includes("Gabi")) el.setAttribute(attr, einsetzen(v));
      }
    }
  }

  return Object.freeze({ NAME, GENITIV, einsetzen, namenEinsetzen });
});
