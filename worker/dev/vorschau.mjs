// Vorschau der Oberfläche gegen den ECHTEN Puls-Worker (wie auf puls.automatilabs.de, aber vom eigenen Rechner):
//   npm run vorschau                  → http://localhost:8788  (Zugangscode wie live)
// Liefert nur die Dateien aus (mit der echten config.js) – die API ist der Live-Worker, der localhost:8788 erlaubt.
// Gut zum Testen eines Branches, bevor er auf main (GitHub Pages) geht. Nur Testdaten verwenden.
//
// Gegen eine Vorab-Version des Workers (README „Vor dem Livegang mit echtem Claude prüfen“):
//   PULS_API=<adresse> npm run vorschau   überschreibt die API-Adresse in /config.js und erlaubt genau diese Herkunft in der
//                                         ausgelieferten index.html (connect-src) – die Dateien im Repo bleiben unverändert
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const WURZEL = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const PORT = Number(process.env.PORT || 8788);
const TYPEN = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};

/** PULS_API prüfen: https (oder localhost), nur die Herkunft. Leer = die echte config.js gilt. */
function apiAdresse() {
  const roh = String(process.env.PULS_API || "").trim();
  if (!roh) return "";
  let url;
  try { url = new URL(roh); } catch { throw new Error("PULS_API ist keine gültige Adresse (erwartet: https://…workers.dev)."); }
  const lokal = ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.protocol !== "https:" && !(lokal && url.protocol === "http:")) throw new Error("PULS_API muss mit https:// beginnen.");
  return url.origin;
}

let API = "";
try {
  API = apiAdresse();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname === "/config.js" && API) {
      res.writeHead(200, { "Content-Type": TYPEN[".js"], "Cache-Control": "no-store" });
      res.end(`window.PULS_CONFIG = { apiUrl: ${JSON.stringify(API)}, brain: true }; // Vorschau gegen ${API}\n`);
      return;
    }
    const pfad = normalize(join(WURZEL, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname)));
    if (!pfad.startsWith(WURZEL) || /[\\/](worker|supabase|tests|screenshots|\.git)([\\/]|$)/.test(pfad.slice(WURZEL.length))) throw Object.assign(new Error(), { code: "ENOENT" });
    let inhalt = await readFile(pfad);
    // Vorab-Version: genau diese eine Herkunft zusätzlich erlauben (nur in der ausgelieferten Seite, nicht in der Datei)
    if (API && extname(pfad) === ".html") inhalt = Buffer.from(inhalt.toString("utf8").replace(/(connect-src[^;"]*)/, `$1 ${API}`));
    res.writeHead(200, { "Content-Type": TYPEN[extname(pfad)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(inhalt);
  } catch (e) {
    res.writeHead(e.code === "ENOENT" ? 404 : 500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(e.code === "ENOENT" ? "Nicht gefunden" : "Fehler");
  }
}).listen(PORT, "127.0.0.1", () => {
  if (API) {
    console.log(`Puls-Vorschau: http://localhost:${PORT}  →  Worker ${API} (Zugangscode dieses Workers)`);
  } else {
    console.log(`Puls-Vorschau: http://localhost:${PORT}  →  echter Worker aus config.js (Zugangscode wie live)`);
  }
  console.log(`Demo ohne Server: http://localhost:${PORT}/?demo=1`);
});
