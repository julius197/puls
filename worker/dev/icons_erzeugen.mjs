// v2.12 – App-Zeichen und iPhone-Startbilder aus dem „P.“ (assets/favicon.svg) als PNG:
//   cd worker && PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node dev/icons_erzeugen.mjs
// Schreibt assets/icon-*.png (Android/Manifest), assets/apple-touch-icon.png (iPhone) und assets/start/*.png und trägt die
// Startbilder in index.html zwischen den Marken ein. Danach: node dev/huelle_erzeugen.mjs (index.html hat sich geändert).
// iPhones zeigen ohne passendes Startbild beim Öffnen kurz eine leere Fläche; das Bild muss auf den Punkt genau passen –
// darum eins je Bildschirmgröße, hell und dunkel. Geladen wird nur das passende, und nur beim Installieren.
import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const pw = await import(process.env.PLAYWRIGHT_MODUL || "playwright");
const WURZEL = new URL("../../", import.meta.url);
const pfad = (d) => fileURLToPath(new URL(d, WURZEL));
const FARBE = { hell: "#edf4fa", dunkel: "#072d53" }; // Grund wie in der App (darstellung.js)

// Zeichen: dasselbe wie im Favicon. Vollflächig (iPhone rundet selbst); „maskierbar“ kleiner, damit jede Android-Form passt.
const P = '<path d="M21.5 47V18H33A10 10 0 0 1 33 38H21.5" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="50.5" cy="48" r="4.2" fill="#072d53"/>';
const svg = (inhalt, groesse) => `<svg xmlns="http://www.w3.org/2000/svg" width="${groesse}" height="${groesse}" viewBox="0 0 64 64">${inhalt}</svg>`;
const KACHEL = (rx) => `<rect width="64" height="64" rx="${rx}" fill="#3391f0"/>`;
const VOLL = `${KACHEL(0)}${P}`;
const RUND = `${KACHEL(16)}${P}`;
// Mitte des Zeichens (36,6 | 33,6) auf die Mitte der Fläche, auf 80 % verkleinert: bleibt im sicheren Kreis (Radius 40 %)
const MASKE = `${KACHEL(0)}<g transform="translate(32 32) scale(0.8) translate(-36.6 -33.6)">${P}</g>`;

/** iPhones und iPads (Punkte, Pixel je Punkt); iPads auch quer. */
const IPHONES = [[375, 667, 2], [414, 736, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [390, 844, 3], [428, 926, 3], [393, 852, 3], [430, 932, 3], [402, 874, 3], [420, 912, 3], [440, 956, 3]];
const IPADS = [[744, 1133, 2], [810, 1080, 2], [820, 1180, 2], [834, 1194, 2], [834, 1210, 2], [1024, 1366, 2], [1032, 1376, 2]];

const browser = await pw.chromium.launch({ channel: "chrome" });
const seite = await browser.newPage();
async function bild(datei, breite, hoehe, inhalt, grund = "transparent") {
  await seite.setViewportSize({ width: breite, height: hoehe });
  await seite.setContent(`<!doctype html><style>*{margin:0}body{width:${breite}px;height:${hoehe}px;background:${grund};display:grid;place-items:center;overflow:hidden}svg{display:block}</style>${inhalt}`);
  writeFileSync(pfad(datei), await seite.screenshot({ omitBackground: grund === "transparent" }));
}
for (const g of [192, 512]) {
  await bild(`assets/icon-${g}.png`, g, g, svg(RUND, g));
  await bild(`assets/icon-maskierbar-${g}.png`, g, g, svg(MASKE, g), "#3391f0");
}
await bild("assets/apple-touch-icon.png", 180, 180, svg(VOLL, 180), "#3391f0");

mkdirSync(pfad("assets/start/"), { recursive: true });
for (const d of readdirSync(pfad("assets/start/"))) if (d.endsWith(".png")) unlinkSync(pfad(`assets/start/${d}`));
const zeilen = [];
async function start(b, h, x, quer) {
  const [breite, hoehe] = quer ? [h, b] : [b, h];
  for (const [art, media] of [["hell", "(prefers-color-scheme: light)"], ["dunkel", "(prefers-color-scheme: dark)"]]) {
    const datei = `assets/start/${breite * x}x${hoehe * x}-${art}.png`;
    // Zeichen 88 Punkte groß, optisch mittig (etwas über der Mitte)
    await bild(datei, breite * x, hoehe * x, `<div style="transform:translateY(-${Math.round(hoehe * x * 0.03)}px)">${svg(RUND, 88 * x)}</div>`, FARBE[art]);
    zeilen.push(`  <link rel="apple-touch-startup-image" media="(device-width: ${b}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${x}) and (orientation: ${quer ? "landscape" : "portrait"}) and ${media}" href="${datei}">`);
  }
}
for (const [b, h, x] of IPHONES) await start(b, h, x, false);
for (const [b, h, x] of IPADS) { await start(b, h, x, false); await start(b, h, x, true); }
await browser.close();

const ANFANG = "  <!-- ▼ Startbilder fürs iPhone und iPad (erzeugt: worker/dev/icons_erzeugen.mjs) -->";
const ENDE = "  <!-- ▲ Startbilder -->";
const html = readFileSync(pfad("index.html"), "utf8");
const a = html.indexOf(ANFANG);
const e = html.indexOf(ENDE);
if (a < 0 || e < a) throw new Error("Marken für die Startbilder fehlen in index.html");
writeFileSync(pfad("index.html"), `${html.slice(0, a)}${ANFANG}\n${zeilen.join("\n")}\n${html.slice(e)}`);
console.log(`${zeilen.length} Startbilder, 5 Zeichen.`);
