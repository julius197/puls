/* Puls – Service Worker (v2.12): hält NUR die App-Hülle auf dem Gerät vor – Seite, Skripte, Stile, Schriften, Zeichen.
   Nie: Antworten der API, Notizen, Berichte, Patientendaten, Aufnahmen. Die laufen an ihm vorbei (auch lokal, wo die API
   unter derselben Adresse liegt), und was nicht in der Liste HUELLE steht, fasst er nicht an.

   Neue Version ohne „alte Seite hängt fest“:
   – Jede Fassung hat ihren eigenen, vollständigen Speicher. Beim Einrichten wird jede Datei gegen ihre Prüfsumme geprüft –
     passt eine nicht (alter Stand im Zwischenspeicher von GitHub Pages), wird die ganze Fassung verworfen und beim
     nächsten Mal neu geholt. Halb alt, halb neu gibt es nicht.
   – Fertig eingerichtet, gilt sie sofort: Der nächste Start (und jedes Neuladen) zeigt die neue Seite. Eine noch offene
     alte Seite findet ihre Dateien (?v=alte Version) weiter im vorigen Speicher; huelle.js lädt sie neu, sobald nichts läuft.
   – Der Rückweg auf eine Fassung ohne diese Datei geht auch: huelle.js bemerkt das und räumt den Service Worker weg.

   Der Block zwischen den Marken ist erzeugt: cd worker && node dev/huelle_erzeugen.mjs (ein Test prüft, dass er stimmt). */
"use strict";

// ▼ erzeugt
const VERSION = "2.12.0";
const HUELLE = {
  "index.html": "4kLBh6cFDd1O/tydMGXfVWQLUHz0AOMJIcN3d6FPORU=",
  "darstellung.js?v=2.12.0": "bAfI4qH076KayaWRDAjt2PxMMg5eL6PS5ZJTDVP1tx4=",
  "config.js?v=2.12.0": "WsIwfnxXsyS5Hty53BY9rTCIvU56rjPv7A1it7hWJQo=",
  "marke.js?v=2.12.0": "r03c6tAkN1D5H/R5N9Q4BE0j1FPdEauUTd287Vf0Me4=",
  "kern.js?v=2.12.0": "Fe/aXfo04NfvRkZdqvujGp7dCCIKJihoMdXQQw0n5K0=",
  "notizlogik.js?v=2.12.0": "rlvGdQS9z1LjTp5phDK8R/Js/FVXP1gEM3S8ROcxNDQ=",
  "praxislogik.js?v=2.12.0": "o/IKj+Xf5E+XfgNGbmSc7ZhTB9BQclE6c8oYXtidS6Y=",
  "pdf.js?v=2.12.0": "NpJj7vvw1o9OSLclXnEzNrQczJAASR2EAX5PnFYGRII=",
  "demo.js?v=2.12.0": "6AGyd2xwuknULjHwDk4sH7kZNZwlFhWOJ4hWYWlNZBE=",
  "aufnahme.js?v=2.12.0": "X/CRxWl9+0oWZZhfRq9sJ+Z9iAvTZdFMV6j4io26+d8=",
  "gespraeche.js?v=2.12.0": "I1JVSd6tQOA5UXlQVRiIVqI5f4r+79lwNjGkoG8BZ/w=",
  "warteschlange.js?v=2.12.0": "BwV31zZMofF1TqYeRLCTEzk4AsAgpVjQjFhcMKN6oc0=",
  "huelle.js?v=2.12.0": "T7uTtqDWSxqVOt7Z3lqwXsl6tF/9H79bS8gx7OtUSps=",
  "einfuehrung.js?v=2.12.0": "51cdTJC+vwp5uXUC4RsxZZgsnkJg1MaqGix5TRAajCM=",
  "app.js?v=2.12.0": "dYbRzwG6Lm7xBec/a18AyIN6cZ0CYZ2yvVo16LhqrCM=",
  "assets/favicon.svg": "wnKeEFVZacEorkLPNS54P5C0pQjmh8u/2mKBFalS1J8=",
  "style.css?v=2.12.0": "QFVzgzcXdB4rkiR8rcOQQCFT+1WQrHWltOgSzf9eAWI=",
  "assets/fonts/dm-sans-latin-wght-normal.woff2": "n+pgipR+ZwIMM8rZpv49YMVBGd+4z/h3aKgRehXtdUM=",
  "assets/fonts/red-hat-display-latin-700-normal.woff2": "mr2Bd2U2crtSDlIu2XlkedZ9HnHxmGldeQgTwaEZM6Y=",
  "brain.css?v=2.12.0": "QleNQ6rHZzEj6Ie0eh36DYI4JD3onNxMMFDzGkqMov8=",
  "brain-suche.js?v=2.12.0": "im9e8ZeB+3/G9K81eJgqBDKd3pf6Rk6qp9f1sftkfL4=",
  "brain.js?v=2.12.0": "Vb/5CqekbF2LsHGmfZv2sHGRILqG6Xn6OtworHyZ0qo=",
  "brain-speicher.js?v=2.12.0": "2tzSghqVo378fLuPmJ7i3Vc0LdrMRr4YZu27cAlajLc=",
  "brain-seed.js?v=2.12.0": "t3Q6jSyXN2vvPBwgkkCxg5xtUpXDfCkE2U/DsQGDwzs=",
  "brain-graph.js?v=2.12.0": "60Q8V8WqR2yqPCnJJWOo2ONHXmuRn3Y6+X1RmRjtcX4=",
  "brain-interview.js?v=2.12.0": "6NsZCsaaRul1dWBFWnHASWeKP9aVCuxZEwqWlO3y4cY=",
  "brain-ansicht.js?v=2.12.0": "PYUjSbyIOB1jr3QUbyCEtBon77dWHdDr0WP7tLHWcp4=",
  "brain-gespraech.js?v=2.12.0": "yJoT4uVOwMgAfZssmfkIWJUHCVKlCYvERun6j+aPqU0=",
  "vendor/jspdf.umd.min.js?v=4.2.1": "5lUfzcMvCdaFOyxRJtGNAdlEfg2mGKQaEevu4PbCDVQ=",
};
// ▲ erzeugt

const VORSATZ = "puls-huelle-";
/** Kennung der Fassung: Version plus Kurzform der Prüfsummen – auch eine Korrektur ohne neue Version ist eine neue Fassung. */
const KENNUNG = `${VERSION}-${kurz(Object.values(HUELLE).join(""))}`;
const SPEICHER = VORSATZ + KENNUNG;
const BASIS = new URL("./", self.location.href);

function kurz(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const adresse = (name) => new URL(name, BASIS).href;
async function pruefsumme(bytes) {
  const roh = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  let s = "";
  for (const b of roh) s += String.fromCharCode(b);
  return btoa(s);
}

/** Eine Datei holen und prüfen. Erst mit Rückfrage beim Server (spart Daten), bei falschem Inhalt einmal ganz frisch. */
async function holen(name) {
  for (const cache of ["no-cache", "reload"]) {
    const antwort = await fetch(adresse(name), { cache, credentials: "same-origin" });
    if (!antwort.ok) continue;
    const bytes = await antwort.arrayBuffer();
    if ((await pruefsumme(bytes)) !== HUELLE[name]) continue;
    // neu verpackt: ohne Umleitungs-Vermerk und ohne fremde Kopfzeilen
    return new Response(bytes, { headers: { "Content-Type": antwort.headers.get("Content-Type") || "application/octet-stream" } });
  }
  throw new Error(`Hülle: ${name} passt nicht zur Fassung ${KENNUNG}`);
}

// Die Seite selbst kommt als Letztes in den Speicher: Liegt sie darin, ist die Fassung vollständig.
const SEITE = "index.html";
const vollstaendig = async (name) => Boolean(await (await caches.open(name)).match(adresse(SEITE)));

async function einrichten() {
  // Nur sw.js selbst hat sich geändert: Diese Fassung liegt schon da und ist in Gebrauch
  if (await vollstaendig(SPEICHER)) return;
  const speicher = await caches.open(SPEICHER);
  try {
    const namen = Object.keys(HUELLE).filter((n) => n !== SEITE);
    // höchstens vier zugleich – am schwachen WLAN bleibt Platz für das, was die Therapeutin gerade tut
    const naechste = async () => {
      for (let name = namen.shift(); name; name = namen.shift()) {
        if (await speicher.match(adresse(name))) continue; // schon da (Einrichten wurde unterbrochen)
        await speicher.put(adresse(name), await holen(name));
      }
    };
    await Promise.all([naechste(), naechste(), naechste(), naechste()]);
    await speicher.put(adresse(SEITE), await holen(SEITE));
  } catch (e) {
    await caches.delete(SPEICHER);
    throw e;
  }
}

self.addEventListener("install", (e) => {
  e.waitUntil(einrichten().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    // Behalten: diese Fassung und die eine davor (offene alte Seiten laden daraus noch nach) – Älteres und Halbes weg
    let vorige = null;
    for (const k of (await caches.keys()).reverse()) {
      if (!k.startsWith(VORSATZ) || k === SPEICHER) continue;
      if (!vorige && (await vollstaendig(k))) vorige = k;
      else await caches.delete(k);
    }
    await self.clients.claim();
    for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ art: "huelle", version: VERSION, kennung: KENNUNG });
  })());
});

/** Aus dem eigenen Speicher, sonst aus dem vorigen (alte offene Seite), sonst aus dem Netz – ohne etwas zu behalten. */
async function ausgeben(anfrage, schluessel) {
  try {
    const eigene = await (await caches.open(SPEICHER)).match(schluessel);
    if (eigene) return eigene;
    for (const k of await caches.keys()) {
      if (!k.startsWith(VORSATZ) || k === SPEICHER) continue;
      const alte = await (await caches.open(k)).match(schluessel);
      if (alte) return alte;
    }
  } catch { /* Speicher gesperrt: wie ohne Service Worker */ }
  return fetch(anfrage);
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== BASIS.origin || !url.pathname.startsWith(BASIS.pathname)) return; // API liegt woanders: nie anfassen
  const name = url.pathname.slice(BASIS.pathname.length);
  if (name.startsWith("api/")) return; // lokal liegt die API hier: ebenfalls nie
  if (request.mode === "navigate") {
    if (name === "" || name === "index.html") e.respondWith(ausgeben(request, adresse("index.html")));
    return; // alles andere (z. B. umzug.html) wie ohne Service Worker
  }
  if (name === "sw.js" || name === "index.html") return; // die Frage „Was ist im Netz?“ (huelle.js) geht immer ins Netz
  if (`${name}${url.search}` in HUELLE) { e.respondWith(ausgeben(request, url.href)); return; }
  // Datei einer anderen Fassung (?v=…): nur, wenn sie im vorigen Speicher liegen kann
  if (url.searchParams.has("v") && Object.keys(HUELLE).some((k) => k.split("?")[0] === name)) e.respondWith(ausgeben(request, url.href));
});

self.addEventListener("message", (e) => {
  const art = e.data && e.data.art;
  if (art === "uebernehmen") self.skipWaiting();
  else if (art === "huelle?" && e.source) e.source.postMessage({ art: "huelle", version: VERSION, kennung: KENNUNG });
});
