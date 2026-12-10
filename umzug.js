/* Puls v2.7 – Empfänger für den Umzug von der alten Adresse (umzug.html), zwei Rollen:
   1. EINGEBETTET in der Weiterleitung der alten Adresse: nimmt genau EINE Nachricht an – nur von der alten Adresse, nur
      vom Fenster, in dem diese Seite steckt – und legt sie als ein Paket in den localStorage („puls.umzug-paket“).
   2. OBEN im Fenster (danach springt die Weiterleitung hierher, ?ziel=<Pfad>): packt das Paket aus und leitet weiter.
   Warum zwei Schritte: Safari/WebKit trennt IndexedDB eingebetteter Fenster nach der obersten Adresse; erst oben im
   Fenster landen die Gespräche in der Datenbank, die Puls später liest. Ergänzt nur – was auf der neuen Adresse schon
   liegt, bleibt (localStorage: Schlüssel schon da → nicht überschreiben; IndexedDB: Eintrag mit demselben Schlüssel schon
   da → überspringen). Nur bekannte Namen: Schlüssel „puls.…“, die vier Puls-Datenbanken. Danach eine Marke für die
   Oberfläche („puls.umzug-hinweis“): sie sagt einmal, dass Puls umgezogen ist. */
(function () {
  "use strict";
  var ALTE_ADRESSE = "https://gabi.automatilabs.de";
  var DATENBANKEN = ["puls", "puls-demo", "puls-brain", "puls-brain-demo"];
  var SCHLUESSEL = /^puls\.[\w.:-]{1,200}$/;
  var HINWEIS = "puls.umzug-hinweis";
  var PAKET = "puls.umzug-paket";
  var hinweis = document.getElementById("hinweis");

  /** Nur ein Pfad auf dieser Adresse („/…“, nie „//fremd“ oder „https://…“) – sonst die Startseite. */
  function zielAdresse() {
    var z = "";
    try { z = new URLSearchParams(location.search).get("ziel") || ""; } catch (e) { z = ""; }
    if (!/^\/(?![\/\\])/.test(z)) return null;
    try {
      var u = new URL(z, location.origin);
      return u.origin === location.origin ? u.pathname + u.search + u.hash : null;
    } catch (e) { return null; }
  }
  var ziel = zielAdresse();
  function weiter() { location.replace(ziel || "./"); }

  function speicherSchreiben(art, daten, zahl) {
    if (!daten || typeof daten !== "object") return;
    var s;
    try { s = window[art]; } catch (e) { return; }
    Object.keys(daten).forEach(function (k) {
      var v = daten[k];
      if (!SCHLUESSEL.test(k) || typeof v !== "string" || k === HINWEIS || k === PAKET) return;
      try {
        if (s.getItem(k) === null) { s.setItem(k, v); zahl.neu++; } else zahl.schonDa++;
      } catch (e) { zahl.fehler++; }
    });
  }

  function datenbankSchreiben(d, zahl) {
    return new Promise(function (ok) {
      if (!d || DATENBANKEN.indexOf(d.name) < 0 || !Array.isArray(d.stores) || typeof indexedDB === "undefined") { ok(); return; }
      var stores = d.stores.filter(function (s) { return s && typeof s.name === "string" && Array.isArray(s.eintraege); });
      var version = Number.isInteger(d.version) && d.version > 0 ? d.version : 1;
      var schemaAnlegen = function (db) {
        stores.forEach(function (s) {
          if (db.objectStoreNames.contains(s.name)) return;
          var opt = {};
          if (s.keyPath !== null && s.keyPath !== undefined) opt.keyPath = s.keyPath;
          if (s.autoIncrement) opt.autoIncrement = true;
          var neu = db.createObjectStore(s.name, opt);
          (s.indizes || []).forEach(function (ix) {
            try { neu.createIndex(ix.name, ix.keyPath, { unique: !!ix.unique, multiEntry: !!ix.multiEntry }); } catch (e) { /* passt nicht – Einträge zählen mehr */ }
          });
        });
      };
      var schreiben = function (db) {
        var namen = stores.map(function (s) { return s.name; }).filter(function (n) { return db.objectStoreNames.contains(n); });
        if (!namen.length) { db.close(); ok(); return; }
        var t;
        try { t = db.transaction(namen, "readwrite"); } catch (e) { db.close(); zahl.fehler++; ok(); return; }
        stores.forEach(function (s) {
          if (namen.indexOf(s.name) < 0) return;
          var store = t.objectStore(s.name);
          s.eintraege.forEach(function (e) {
            var r;
            try { r = store.keyPath === null ? store.add(e.wert, e.schluessel) : store.add(e.wert); } catch (err) { zahl.fehler++; return; }
            r.onsuccess = function () { zahl.eintraege++; };
            r.onerror = function (ev) { ev.preventDefault(); ev.stopPropagation(); if (r.error && r.error.name === "ConstraintError") zahl.schonDa++; else zahl.fehler++; };
          });
        });
        t.oncomplete = function () { db.close(); ok(); };
        t.onerror = function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); };
        t.onabort = function () { db.close(); zahl.fehler++; ok(); };
      };
      var oeffnen = function (mitVersion) {
        var r;
        try { r = mitVersion ? indexedDB.open(d.name, version) : indexedDB.open(d.name); } catch (e) { zahl.fehler++; ok(); return; }
        r.onupgradeneeded = function () { schemaAnlegen(r.result); };
        r.onsuccess = function () {
          var db = r.result;
          var fehlt = stores.some(function (s) { return !db.objectStoreNames.contains(s.name); });
          if (!fehlt || !mitVersion) { schreiben(db); return; }
          // Datenbank gab es schon, aber ohne einen Store: eine Version höher, nur fehlende Stores anlegen
          var naechste = db.version + 1;
          db.close();
          var r2 = indexedDB.open(d.name, naechste);
          r2.onupgradeneeded = function () { schemaAnlegen(r2.result); };
          r2.onsuccess = function () { schreiben(r2.result); };
          r2.onerror = function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); zahl.fehler++; ok(); };
          r2.onblocked = function () { zahl.fehler++; ok(); };
        };
        r.onerror = function (ev) {
          if (ev && ev.preventDefault) ev.preventDefault();
          // VersionError: hier liegt schon eine neuere Fassung – ohne Version öffnen und nur ergänzen
          if (mitVersion && r.error && r.error.name === "VersionError") oeffnen(false);
          else { zahl.fehler++; ok(); }
        };
        r.onblocked = function () { zahl.fehler++; ok(); };
      };
      oeffnen(true);
    });
  }

  // ── 1 eingebettet: Paket annehmen und ablegen ──
  if (window.top !== window.self) {
    var erledigt = false;
    window.addEventListener("message", function (e) {
      if (erledigt || e.origin !== ALTE_ADRESSE || e.source !== window.parent) return;
      var d = e.data;
      if (!d || typeof d !== "object" || d.typ !== "umzug-daten" || d.version !== 1) return;
      erledigt = true;
      var ok = true;
      try { localStorage.setItem(PAKET, JSON.stringify({ lokal: d.lokal, sitzung: d.sitzung, datenbanken: d.datenbanken })); } catch (err) { ok = false; }
      window.parent.postMessage({ typ: "umzug-fertig", ok: ok }, ALTE_ADRESSE);
    });
    window.parent.postMessage({ typ: "umzug-bereit" }, ALTE_ADRESSE);
    return;
  }

  // ── 2 oben im Fenster: Paket auspacken, dann weiter ──
  var roh = null;
  try { roh = localStorage.getItem(PAKET); localStorage.removeItem(PAKET); } catch (e) { roh = null; }
  var d = null;
  try { d = roh ? JSON.parse(roh) : null; } catch (e) { d = null; }
  if (!d || typeof d !== "object") {
    if (ziel) weiter();
    else if (hinweis) hinweis.hidden = false; // direkt geöffnet: nur ein Hinweis
    return;
  }
  var zahl = { neu: 0, eintraege: 0, schonDa: 0, fehler: 0 };
  speicherSchreiben("localStorage", d.lokal, zahl);
  speicherSchreiben("sessionStorage", d.sitzung, zahl);
  var liste = Array.isArray(d.datenbanken) ? d.datenbanken : [];
  var fertig = false;
  var uhr = setTimeout(function () { if (!fertig) { fertig = true; weiter(); } }, 8000); // hängt die Datenbank: trotzdem weiter
  liste.reduce(function (kette, db) { return kette.then(function () { return datenbankSchreiben(db, zahl); }); }, Promise.resolve())
    .then(function () {
      if (zahl.neu || zahl.eintraege) { try { localStorage.setItem(HINWEIS, new Date().toISOString()); } catch (err) { /* egal */ } }
      if (fertig) return;
      fertig = true;
      clearTimeout(uhr);
      weiter();
    });
})();
