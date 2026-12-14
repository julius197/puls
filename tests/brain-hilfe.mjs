// Gemeinsames für die Brain-Suiten (seit v2.8 ist das Brain für alle an, ohne Adress-Schalter).

/**
 * Init-Skript: Test-Patienten, Notizen und Berichte sind im Bild eingeblendet (Menü „Mehr“). Im Normalfall sind sie aus –
 * die Suiten prüfen aber den vollen Umfang (geschützte Knoten, Trennkraft, Filter, Detail). Der Normalfall: brain-server.mjs.
 */
export const MIT_PATIENTEN = () => {
  for (const k of ["puls.brain.ansicht", "puls.demo.brain.ansicht"]) {
    try {
      const v = JSON.parse(localStorage.getItem(k) || "{}");
      if (v.patienten === undefined) localStorage.setItem(k, JSON.stringify({ ...v, patienten: true }));
    } catch { /* kein Speicher – egal */ }
  }
};

/** Brain ausgeschaltet (config.js: brain false) – der Aus-Schalter muss weiter alles vom Brain fernhalten. ziel = Seite oder Kontext. */
export const ohneBrain = (ziel) => ziel.route("**/config.js*", (r) => r.fulfill({ contentType: "application/javascript", body: 'window.PULS_CONFIG = { apiUrl: "", brain: false };' }));
