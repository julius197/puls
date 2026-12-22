// v2.12 – Der lokale Testserver gibt nur App-Dateien heraus. Mit PULS_WLAN=1 fragt ihn jeder im selben WLAN (Fund der
// Prüfung vom 22.12.2026: „/WORKER/.dev.vars“, „/.env“ und Nachbarordner waren lesbar, wenn es sie gab).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { appDatei } from "../dev/app_dateien.mjs";

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const alle = (ordner) => readdirSync(join(WURZEL, ordner)).flatMap((n) => { const p = `${ordner}/${n}`; return statSync(join(WURZEL, p)).isDirectory() ? alle(p) : [p]; }).filter((p) => !/\/\./.test(p));

describe("Lokaler Server: welche Dateien es für Besucher gibt", () => {
  it("die ganze App: jede Datei aus der Hülle, aus assets und vendor, dazu die Seiten im Wurzelordner", () => {
    const huelle = [...readFileSync(join(WURZEL, "sw.js"), "utf8").matchAll(/"([^"\s?]+\.(?:html|js|css|png|svg|woff2|webmanifest))(?:\?v=[\d.]+)?":/g)].map((m) => m[1]);
    expect(huelle.length).toBeGreaterThan(20);
    const dateien = [...new Set([...huelle, ...alle("assets"), ...alle("vendor"), "sw.js", "umzug.html", "umzug.js", "config.js", "thedex.js", "pdf.js"])];
    for (const d of dateien) expect(appDatei(`/${d}`), d).toBe(d);
    expect(appDatei("/")).toBe("index.html");
  });

  it.each(["/.env", "/.git/config", "/.GIT/config", "/worker/.dev.vars", "/WORKER/.dev.vars", "/Worker/src/app.js", "/worker/wrangler.toml", "/supabase/x.sql", "/tests/klassik.mjs",
    "/../gabi-brain/index.html", "/..%2fgabi-brain%2findex.html", "/%2e%2e/%2e%2e/.ssh/id_rsa", "/assets/../worker/.dev.vars", "/assets/%2e%2e/worker/wrangler.toml", "/assets/.geheim", "/ASSETS/../.env",
    "//etc/passwd", "/README.md", "/PULS-LOG.md", "/NACHTBERICHT-2026-12-21.md", "/_config.yml", "/screenshots/x.png", "/testdaten/x.json", "/knowledge/physioworks.md", "/index.html/", "/index.html%00.js", "/%zz", "/assets/", "/assets"])(
    "gibt es nicht: %s", (pfad) => { expect(appDatei(pfad)).toBeNull(); });

  it("im WLAN läuft kein KI-Schlüssel mit – sonst löste jeder im selben Netz Kosten aus", () => {
    const quelle = readFileSync(join(WURZEL, "worker", "dev", "lokal.mjs"), "utf8");
    expect(quelle).toContain('ANTHROPIC_API_KEY: WLAN.length ? "" : process.env.ANTHROPIC_API_KEY || ""');
    expect(quelle).toContain("const datei = appDatei(url.pathname);");
  });
});
