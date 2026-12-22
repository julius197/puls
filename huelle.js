/* Puls – App-Hülle (v2.12): Service Worker anmelden, neue Fassungen ruhig übernehmen, „Als App installieren“ vorbereiten.
   Regeln: Neu geladen wird nur, wenn nichts läuft (die Oberfläche sagt es über ruhig()) und gerade niemand hinschaut –
   nach mindestens einer Minute im Hintergrund, beim Zurückkommen danach oder nach fünf Minuten ohne Bedienung.
   Hängen bleiben darf niemand: Liegt im Netz eine andere Version und der Service Worker bringt sie nicht (Rückweg auf eine
   Fassung ohne sw.js, dauerhaft falsche Prüfsumme), wird er weggeräumt und die Seite frisch aus dem Netz geladen. */
(function (wurzel, fabrik) {
  if (typeof module === "object" && module.exports) module.exports = fabrik();
  else wurzel.PulsHuelle = fabrik();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const VORSATZ = "puls-huelle-";
  const MERKER_ANDERE = "puls.huelle.andere"; // seit wann liegt im Netz eine andere Version, die der Service Worker nicht bringt
  const MERKER_GELADEN = "puls.huelle.geladen"; // Kennung, für die schon einmal neu geladen wurde (gegen Schleifen)
  const MINUTE = 60_000;
  const GEDULD = 20 * MINUTE; // so lange darf das Netz „anders“ sein, ohne dass die neue Fassung ankommt
  const EINRICHTEN = 8 * MINUTE; // so lange wird auf das Einrichten einer neuen Fassung gewartet (langsames Netz)
  const PRUEFEN_ALLE = 10 * MINUTE;
  const HINTERGRUND = MINUTE;
  const UNBEDIENT = 5 * MINUTE;

  /** Versionsnummer aus der ausgelieferten Seite (?v= am App-Skript). */
  const versionAus = (html) => { const m = /\bapp\.js\?v=([\w.-]+)/.exec(String(html || "")); return m ? m[1] : ""; };

  /**
   * Was tun, wenn die Seite im Netz nicht zur laufenden passt? "nichts" | "vergessen" | "merken" | "verwerfen"
   * netz: Version im Netz · eigen: laufende Version · bringt: der Service Worker holt oder hat schon eine neue Fassung ·
   * ohneSw: sw.js gibt es im Netz nicht mehr (404) · seit: { version, zeit } vom ersten Mal
   * Gemerkt wird auch, während er sie noch holt: Scheitert das jedes Mal, läuft die Geduld trotzdem ab.
   */
  function abgleich({ netz, eigen, bringt = false, ohneSw = false, seit = null, jetzt = Date.now() }) {
    if (!netz) return "nichts";
    if (netz === eigen) return "vergessen";
    if (bringt) return seit && seit.version === netz ? "nichts" : "merken";
    if (ohneSw) return "verwerfen";
    if (!seit || seit.version !== netz) return "merken";
    return jetzt - seit.zeit > GEDULD ? "verwerfen" : "nichts";
  }

  /** Darf jetzt neu geladen werden? versteckt/seit: Seite im Hintergrund seit …; bedient: letzte Bedienung. */
  function darfNeuLaden({ ruhig, versteckt, versteckteSeit, zurueckNach = 0, bedient, jetzt = Date.now() }) {
    if (!ruhig) return false;
    if (versteckt) return Boolean(versteckteSeit) && jetzt - versteckteSeit >= HINTERGRUND;
    return zurueckNach >= HINTERGRUND || jetzt - bedient >= UNBEDIENT;
  }

  /** Woran man das Gerät erkennt – für die passende Anleitung. iPadOS nennt sich „Macintosh“, hat aber Berührung. */
  function geraet({ ua = "", beruehrung = 0 } = {}) {
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && beruehrung > 1);
    const android = /Android/.test(ua);
    // In-App-Fenster (WhatsApp, Instagram, Google-App …) können nichts auf den Startbildschirm legen
    const inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|GSA\/|; wv\)/.test(ua) || (ios && !/Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua));
    const browser = ios
      ? /CriOS/.test(ua) ? "chrome" : /FxiOS/.test(ua) ? "firefox" : /EdgiOS/.test(ua) ? "edge" : "safari"
      : /SamsungBrowser/.test(ua) ? "samsung" : /Firefox/.test(ua) ? "firefox" : /Edg/.test(ua) ? "edge" : /Chrome/.test(ua) ? "chrome" : /Safari/.test(ua) ? "safari" : "anderer";
    return { art: ios ? "iphone" : android ? "android" : "computer", ipad: ios && !/iPhone|iPod/.test(ua), browser, inApp };
  }

  function erstelle({ version, ruhig = () => true, bescheid = () => {} }) {
    const n = navigator;
    const SW = "serviceWorker" in n ? n.serviceWorker : null;
    const merken = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* gesperrt */ } };
    const lesen = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
    let anmeldung = null;
    let kennung = ""; // Fassung, die diese Seite gerade bedient
    let neue = ""; // Kennung einer neueren Fassung, die auf das Neuladen wartet
    let verworfen = false;
    let versteckteSeit = document.hidden ? Date.now() : 0;
    let bedient = Date.now();
    let zuletztGeprueft = 0;
    let uhr = null;
    let einladung = null; // beforeinstallprompt (Android, Chrome, Edge)
    const horcher = new Set();
    const melden = () => { for (const f of horcher) { try { f(); } catch { /* Anzeige */ } } };

    const installiert = () => {
      try { return n.standalone === true || matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches || matchMedia("(display-mode: minimal-ui)").matches; } catch { return false; }
    };

    // ---------- Neue Fassung übernehmen ----------
    function neuLaden() {
      // je Fassung höchstens einmal von selbst – bringt das Neuladen sie nicht, entsteht keine Schleife
      try {
        const marke = neue || "frisch";
        if (sessionStorage.getItem(MERKER_GELADEN) === marke) return false;
        sessionStorage.setItem(MERKER_GELADEN, marke);
      } catch { return false; }
      location.reload();
      return true;
    }
    function vielleicht(zurueckNach = 0) {
      if (!neue && !verworfen) return;
      if (darfNeuLaden({ ruhig: ruhig(), versteckt: document.hidden, versteckteSeit, zurueckNach, bedient })) neuLaden();
    }
    function neueDa(k) {
      neue = k;
      if (!uhr) uhr = setInterval(() => vielleicht(), 15_000);
      bescheid({ neu: true });
      melden();
    }
    if (SW) {
      SW.addEventListener("message", (e) => {
        const d = e.data;
        if (!d || d.art !== "huelle" || typeof d.kennung !== "string") return;
        if (d.version !== version) { if (neue !== d.kennung) neueDa(d.kennung); return; }
        // gleiche Version: beim ersten Mal die eigene Kennung, danach eine Korrektur ohne neue Versionsnummer
        if (!kennung) kennung = d.kennung;
        else if (d.kennung !== kennung && neue !== d.kennung) neueDa(d.kennung);
      });
      if (SW.controller) SW.controller.postMessage({ art: "huelle?" });
    }

    // ---------- Nachsehen, ob es etwas Neues gibt ----------
    /** Wartet, bis der neue Service Worker übernommen hat (true) oder am Einrichten gescheitert ist (false). */
    const uebernommen = (arbeiter) => new Promise((ok) => {
      const ende = (ja) => { clearTimeout(frist); arbeiter.removeEventListener("statechange", sehen); ok(ja); };
      const sehen = () => {
        if (arbeiter.state === "installed") arbeiter.postMessage({ art: "uebernehmen" }); // nie auf „wartet“ sitzen bleiben
        if (arbeiter.state === "activated") ende(true);
        else if (arbeiter.state === "redundant") ende(false);
      };
      const frist = setTimeout(() => ende(true), EINRICHTEN); // richtet immer noch ein: beim nächsten Mal
      arbeiter.addEventListener("statechange", sehen);
      sehen();
    });
    async function pruefen({ sofort = false } = {}) {
      if (!anmeldung || n.onLine === false) return;
      if (!sofort && Date.now() - zuletztGeprueft < PRUEFEN_ALLE) return;
      zuletztGeprueft = Date.now();
      let ohneSw = false;
      try { await anmeldung.update(); } catch {
        // sw.js ist weg (Rückweg auf eine Fassung ohne sie) – oder gerade kein Netz
        try { ohneSw = (await fetch("sw.js", { cache: "no-store" })).status === 404; } catch { return; }
      }
      // Richtet sich gerade eine neue Fassung ein? Erst abwarten, ob es gelingt – auch weil ein Abruf dazwischen in Chromium
      // den alten Service Worker beschäftigt und die Übernahme aufhält
      const arbeiter = anmeldung && (anmeldung.installing || anmeldung.waiting);
      const bringt = arbeiter ? await uebernommen(arbeiter) : false;
      let netz = "";
      try { const r = await fetch("index.html", { cache: "no-store" }); if (r.ok) netz = versionAus(await r.text()); } catch { return; }
      let seit = null;
      try { seit = JSON.parse(lesen(MERKER_ANDERE) || "null"); } catch { seit = null; }
      const tun = abgleich({ netz, eigen: version, bringt: Boolean(neue || bringt), ohneSw, seit });
      if (tun === "nichts") return;
      if (tun === "vergessen") { if (seit) merken(MERKER_ANDERE, null); return; }
      if (tun === "merken") { merken(MERKER_ANDERE, JSON.stringify({ version: netz, zeit: Date.now() })); return; }
      merken(MERKER_ANDERE, null);
      await verwerfen();
      verworfen = true;
      neueDa(`netz-${netz}`);
    }

    /** Service Worker und Hülle von diesem Gerät nehmen – danach kommt alles wieder aus dem Netz. */
    async function verwerfen() {
      try { for (const r of await SW.getRegistrations()) await r.unregister(); } catch { /* egal */ }
      try { for (const k of await caches.keys()) if (k.startsWith(VORSATZ)) await caches.delete(k); } catch { /* egal */ }
      anmeldung = null;
    }

    async function anmelden() {
      if (!SW || !window.isSecureContext) return;
      try {
        anmeldung = await SW.register("sw.js", { updateViaCache: "none" });
      } catch { return; } // z. B. privates Fenster: Puls läuft wie bisher als Webseite
      pruefen();
    }
    // Erst nach dem Laden und im Leerlauf: Die Hülle holt sich Dateien, der Start geht vor
    const spaeter = () => setTimeout(() => (window.requestIdleCallback || ((f) => f()))(() => { anmelden(); }), 1500);
    if (document.readyState === "complete") spaeter(); else addEventListener("load", spaeter, { once: true });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { versteckteSeit = Date.now(); return; }
      const weg = versteckteSeit ? Date.now() - versteckteSeit : 0;
      versteckteSeit = 0;
      vielleicht(weg);
      bedient = Date.now();
      pruefen();
    });
    addEventListener("online", () => pruefen());
    for (const art of ["pointerdown", "keydown", "wheel", "touchmove"]) addEventListener(art, () => { bedient = Date.now(); }, { capture: true, passive: true });
    setInterval(() => { if (!document.hidden) pruefen(); }, PRUEFEN_ALLE);

    // ---------- Als App installieren ----------
    addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); einladung = e; melden(); });
    addEventListener("appinstalled", () => { einladung = null; melden(); });
    /** Android/Chrome: der Installations-Dialog des Browsers. Ergebnis: "ja" | "nein" | "" (gibt es hier nicht). */
    async function installieren() {
      if (!einladung) return "";
      const e = einladung;
      einladung = null; // gilt nur einmal
      try { await e.prompt(); const w = await e.userChoice; melden(); return w && w.outcome === "accepted" ? "ja" : "nein"; } catch { melden(); return ""; }
    }

    return {
      geraet: geraet({ ua: n.userAgent, beruehrung: n.maxTouchPoints || 0 }),
      installiert, installieren, kannInstallieren: () => Boolean(einladung),
      neueFassung: () => Boolean(neue), jetztLaden: () => { try { sessionStorage.removeItem(MERKER_GELADEN); } catch { /* egal */ } location.reload(); },
      aufGeraet: () => Boolean(SW && SW.controller), pruefen, verwerfen,
      beiAenderung: (f) => { horcher.add(f); },
    };
  }

  return { erstelle, versionAus, abgleich, darfNeuLaden, geraet, VORSATZ };
});
