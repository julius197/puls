// Welche Dateien der lokale Server herausgibt: nur die der App, wie GitHub Pages (_config.yml). Bewusst eine Liste dessen,
// was erlaubt ist: Mit PULS_WLAN=1 kann jeder im selben WLAN fragen – Schlüsseldateien (worker/.dev.vars, .env), .git und
// Nachbarordner gehen niemanden etwas an. (Gesperrt war vorher nur „worker“ in Kleinschreibung; macOS nimmt auch „WORKER“.)
const DATEI = "[A-Za-z0-9_-][A-Za-z0-9._-]*"; // fängt nie mit einem Punkt an: kein „..“, kein „.env“
const ERLAUBT = new RegExp(`^(?:[a-z0-9-]+\\.(?:html|js|css|webmanifest)|(?:assets|vendor)/(?:${DATEI}/)*${DATEI})$`);

/** Pfad aus der Adresse → Datei relativ zum Projektordner, oder null (gibt es für Besucher nicht). */
export function appDatei(pfad) {
  let name;
  try { name = decodeURIComponent(pfad); } catch { return null; }
  name = name.replace(/^\//, "") || "index.html";
  return ERLAUBT.test(name) ? name : null;
}
