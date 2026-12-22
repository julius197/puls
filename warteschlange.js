/* Puls – Warteschlange (v2.12): Kein Diktat geht verloren.
   Jede Aufnahme liegt vom ersten Moment an auf DIESEM Gerät (IndexedDB, Sekunde für Sekunde) und wird gelöscht, sobald
   ihr Text im Gespräch steht. Dazwischen übersteht sie Funkloch, Neuladen, App-Wechsel, Sperrbildschirm und Wegwischen.
   Hier: die Ablage und die Regeln (ohne Browser testbar). Geschickt wird in app.js, Abschnitt „Warteschlange“.

   Zustände:  laeuft    wird gerade aufgenommen (jede Sekunde kommt ein Stück dazu)
              wartet    fertig, noch nicht angekommen
              erkannt   der Text ist da und kommt ins Gespräch
              verworfen weggezogen, „Rückgängig“ ist noch möglich
              fest      geht nicht von selbst (unlesbar, zu lang …): nur noch von Hand
   Genau einmal: Wer schickt, leiht sich den Eintrag (leihe) – geprüft im selben Schreibvorgang, also auch über mehrere
   Fenster hinweg. Der Text wird erst im Eintrag gesichert, dann ins Gespräch geschrieben (feste Nachrichten-ID = ID des
   Eintrags), dann der Eintrag gelöscht. Bricht es dazwischen ab, erkennt der nächste Start, was schon da ist. */
(function (wurzel, fabrik) {
  if (typeof module === "object" && module.exports) module.exports = fabrik();
  else wurzel.PulsWarteschlange = fabrik();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SEKUNDE = 1000;
  /** Pausen vor dem nächsten Versuch. Ist das Netz weg, fragt app.js ohnehin erst nach, ob der Server wieder da ist. */
  const ABSTAND = [3, 8, 20, 45, 90, 180, 300].map((s) => s * SEKUNDE);
  /** Fehler des Servers (5xx, 429): so oft von selbst, danach nur noch von Hand – sonst liefe es bei einer Störung endlos. */
  const MAX_SERVERFEHLER = 8;
  const LEIHE_MS = 45 * SEKUNDE; // wird beim Senden laufend verlängert
  const DROSSEL_MS = 90 * SEKUNDE; // im Hintergrund gehen die Uhren einer Seite nur einmal je Minute: so lange länger gilt ihre Leihe
  const HERZSCHLAG_MS = 10 * SEKUNDE; // so lange darf eine laufende Aufnahme schweigen, bevor sie als abgerissen gilt
  const MIN_DAUER_MS = 700; // wie aufnahme.js: kürzer war ein Versehen
  const STUMM_UNTER = 0.015; // wie aufnahme.js: darunter kam kein Ton an (die Spracherkennung erfindet sonst Text)

  /** Wann der nächste Versuch: wachsende Pausen, leicht gestreut (nach einem Ausfall schickt sonst die ganze Praxis zugleich). */
  function naechsterVersuch(versuche, jetzt = Date.now(), zufall = Math.random()) {
    const pause = ABSTAND[Math.min(Math.max(1, versuche), ABSTAND.length) - 1];
    return jetzt + Math.round(pause * (1 + 0.3 * zufall));
  }

  /**
   * Was tun nach einem Fehler? netz: später von selbst, beliebig oft · server: von selbst, aber begrenzt ·
   * hand: dieselbe Aufnahme noch einmal zu schicken, hilft höchstens auf Wunsch · nein: diese Aufnahme ist nicht zu retten.
   */
  function einordnen(fehler) {
    const f = fehler || {};
    if (f.keineWiederholung) return "nein";
    if (f.netz) return "netz";
    const s = Number(f.status) || 0;
    if (s === 413) return "nein"; // zu lang für einen Durchgang
    if (s === 408 || s === 425 || s === 429 || s >= 500) return "server";
    return "hand";
  }

  /**
   * Kümmert sich gerade jemand um diesen Eintrag? seite: diese Seite · lebende: Seiten, die es gerade gibt (Set) oder null,
   * wenn der Browser das nicht verrät. Eine laufende Aufnahme schreibt jede Sekunde; schweigt sie, ist ihre Seite weg.
   */
  function belegt(e, { seite = "", lebende = null, jetzt = Date.now() } = {}) {
    if (e.zustand === "laeuft") {
      if (e.seite === seite) return true; // nimmt hier gerade auf
      if (lebende && !lebende.has(e.seite)) return false;
      return Math.abs(jetzt - (Number(e.stand) || 0)) < (lebende ? 3 * HERZSCHLAG_MS : HERZSCHLAG_MS); // Betrag: Die Uhr kann inzwischen gestellt sein
    }
    const l = e.leihe;
    if (!l || l.seite === seite) return false;
    const rest = (Number(l.bis) || 0) - jetzt;
    if (rest > 2 * LEIHE_MS) return false; // so weit im Voraus leiht niemand – die Uhr ging damals vor
    return lebende ? lebende.has(l.seite) && rest > -DROSSEL_MS : rest > 0;
  }

  /** Ist der nächste Versuch dran? Liegt er weiter voraus als die längste Pause, ging die Uhr damals vor – dann sofort. */
  const LAENGSTE_PAUSE = Math.round(ABSTAND[ABSTAND.length - 1] * 1.3);
  const faellig = (naechster, jetzt = Date.now()) => { const n = Number(naechster) || 0; return n <= jetzt || n > jetzt + 2 * LAENGSTE_PAUSE; };

  /** Reihenfolge: das älteste Diktat zuerst. */
  const nachAlter = (a, b) => (Number(a.erstellt) || 0) - (Number(b.erstellt) || 0) || String(a.id).localeCompare(String(b.id));

  /** Eine abgerissene Aufnahme: lohnt sie sich noch? (Versehen und Stille nicht) */
  const lohntSich = (e) => (Number(e.teile) || 0) > 0 && (Number(e.dauer) || 0) >= MIN_DAUER_MS && !(typeof e.maxPegel === "number" && e.pegelGemessen && e.maxPegel < STUMM_UNTER);

  const mmss = (ms) => { const s = Math.max(0, Math.round((Number(ms) || 0) / SEKUNDE)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const istDiktat = (e) => Boolean(e && e.modus && e.modus.typ === "diktat");
  /** „Diktat für TP-01“ bzw. „Aufnahme“ */
  const benennen = (e) => (istDiktat(e) ? `Diktat für ${e.modus.kuerzel}` : "Aufnahme");

  /**
   * Der eine Satz unter der Eingabe. Gezählt wird, was noch nicht angekommen ist: diktate, aufnahmen (gesprochene Fragen),
   * nachrichten (getippt, Antwort fehlt), entwuerfe (Speichern steht aus). Leer = nichts zu sagen. kurz: für schmale Handys –
   * der Satz bleibt immer einzeilig, sonst spränge die Eingabe hoch.
   */
  function standText({ diktate = 0, aufnahmen = 0, nachrichten = 0, entwuerfe = 0, sendet = false, netzWeg = false } = {}, { kurz = false } = {}) {
    const teil = (n, eins, viele) => (n ? `${n} ${n === 1 ? eins : viele}` : "");
    const summe = diktate + aufnahmen + nachrichten + entwuerfe;
    if (!summe) return !netzWeg ? "" : kurz ? "Kein Netz – diktieren geht trotzdem" : "Kein Netz – du kannst trotzdem diktieren";
    const teile = [teil(diktate, "Diktat", "Diktate"), teil(aufnahmen, "Aufnahme", "Aufnahmen"), teil(nachrichten, "Frage", "Fragen"), teil(entwuerfe, "Entwurf", "Entwürfe")].filter(Boolean);
    const einzahl = summe === 1;
    const was = teile.length === 1 ? teile[0] : teile.length === 2 ? teile.join(" und ") : `${summe} Einträge`;
    const tun = entwuerfe === summe ? "gespeichert" : "gesendet";
    if (sendet && !netzWeg) return `${was} ${einzahl ? "wird" : "werden"} ${tun} …`;
    const wartet = `${was} ${einzahl ? "wartet" : "warten"}`;
    if (!netzWeg) return kurz || teile.length > 1 ? `${wartet} – gleich geht es weiter` : `${wartet} – ${einzahl ? "wird" : "werden"} gleich ${tun}`;
    return kurz || teile.length > 1 ? `${wartet} aufs Netz` : `${wartet} – ${einzahl ? "wird" : "werden"} ${tun}, sobald Netz da ist`;
  }

  // ------------------------------------------------------------------
  // Ablage: IndexedDB (eintraege, stuecke) – sonst nur dieser Tab (Arbeitsspeicher, wird ehrlich so gesagt)
  //   alle() · neu(e) · aendern(id, felder, { wenn }) → neuer Stand | null (wenn sagt nein) | undefined (gibt es nicht mehr) ·
  //   stueck(id, nr, puffer, felder) → true | false · stuecke(id) → [ArrayBuffer] · ohneTon(id): nur die Stücke löschen ·
  //   loeschen(id) · leeren() · schliessen()
  // aendern und stueck legen nie etwas neu an: Gelöschtes bleibt gelöscht, auch wenn ein Schreiben noch unterwegs war.
  // ------------------------------------------------------------------
  const DB = (demo) => (demo ? "puls-demo-warteschlange" : "puls-warteschlange");
  const MARKE = (demo) => `${demo ? "puls.demo." : "puls."}warteschlange.leeren-offen`;
  const bereinigt = (e) => { const { aktiv: _a, ...rest } = e; return rest; };

  function dbOeffnen(name, idb, { anlegen = true } = {}) {
    return new Promise((ok, nein) => {
      let r;
      try { r = idb.open(name, 1); } catch (e) { nein(e); return; }
      const uhr = setTimeout(() => nein(new Error("IndexedDB antwortet nicht")), 3000);
      const ende = (f, w) => { clearTimeout(uhr); f(w); };
      r.onupgradeneeded = () => {
        if (!anlegen) { try { r.transaction.abort(); } catch { /* egal */ } return; } // gab es nicht: nicht anlegen
        const d = r.result;
        if (!d.objectStoreNames.contains("eintraege")) d.createObjectStore("eintraege", { keyPath: "id" });
        if (!d.objectStoreNames.contains("stuecke")) d.createObjectStore("stuecke", { keyPath: ["id", "nr"] });
      };
      r.onsuccess = () => { const d = r.result; d.onversionchange = () => d.close(); ende(ok, d); };
      r.onerror = () => ende(!anlegen && r.error && r.error.name === "AbortError" ? ok : nein, !anlegen && r.error && r.error.name === "AbortError" ? null : r.error || new Error("IndexedDB"));
      r.onblocked = () => ende(nein, new Error("IndexedDB blockiert"));
    });
  }

  function idbAblage(name, umgebung) {
    const idb = umgebung.indexedDB;
    let db = null;
    let zu = false;
    const bereich = (id) => umgebung.IDBKeyRange.bound([id, 0], [id, Infinity]);
    async function verbinden() {
      const d = await dbOeffnen(name, idb);
      d.onclose = () => { if (db === d) db = null; };
      db = d;
    }
    // Ergebnis erst bei „complete“ melden – erst dann ist geschrieben
    const einmal = (stores, art, arbeit) => new Promise((ok, nein) => {
      let t;
      try { t = db.transaction(stores, art); } catch (e) { nein(e); return; }
      const ergebnis = { wert: undefined };
      t.oncomplete = () => ok(ergebnis.wert);
      t.onerror = (ev) => nein(t.error || (ev && ev.target && ev.target.error) || new Error("IndexedDB")); // t.error steht erst nach dem Abbruch fest
      t.onabort = () => nein(t.error || new Error("IndexedDB abgebrochen"));
      try { arbeit(t, ergebnis); } catch (e) { try { t.abort(); } catch { /* schon zu */ } nein(e); }
    });
    /**
     * iOS trennt die Verbindung zu IndexedDB manchmal, während die App im Hintergrund liegt („Connection to Indexed Database
     * server lost“). Dann einmal neu öffnen und denselben Vorgang wiederholen – geschrieben war davon noch nichts.
     */
    async function tx(stores, art, arbeit) {
      try {
        if (!db && !zu) await verbinden();
        return await einmal(stores, art, arbeit);
      } catch (e) {
        if (zu || !/^(InvalidStateError|UnknownError)$/.test((e && e.name) || "")) throw e;
        await verbinden();
        return einmal(stores, art, arbeit);
      }
    }
    return {
      art: "indexeddb",
      async bereit() {
        await verbinden();
        await tx(["eintraege"], "readonly", (t) => { t.objectStore("eintraege").count(); });
      },
      alle: () => tx(["eintraege"], "readonly", (t, e) => { const r = t.objectStore("eintraege").getAll(); r.onsuccess = () => { e.wert = (r.result || []).filter((x) => x && x.id !== "__probe").sort(nachAlter); }; }),
      neu: (eintrag) => tx(["eintraege"], "readwrite", (t) => { t.objectStore("eintraege").put(bereinigt(eintrag)); }),
      aendern: (id, felder, { wenn = null } = {}) => tx(["eintraege"], "readwrite", (t, e) => {
        const s = t.objectStore("eintraege");
        const r = s.get(id);
        r.onsuccess = () => {
          if (!r.result) return; // undefined: gibt es nicht mehr
          if (wenn && !wenn(r.result)) { e.wert = null; return; }
          const neu = bereinigt({ ...r.result, ...felder });
          s.put(neu);
          e.wert = neu;
        };
      }),
      stueck: (id, nr, puffer, felder = {}) => tx(["eintraege", "stuecke"], "readwrite", (t, e) => {
        const s = t.objectStore("eintraege");
        const r = s.get(id);
        r.onsuccess = () => {
          if (!r.result) { e.wert = false; return; }
          t.objectStore("stuecke").put({ id, nr, puffer });
          s.put(bereinigt({ ...r.result, ...felder, teile: Math.max(Number(r.result.teile) || 0, nr + 1) }));
          e.wert = true;
        };
      }),
      stuecke: (id) => tx(["stuecke"], "readonly", (t, e) => { const r = t.objectStore("stuecke").getAll(bereich(id)); r.onsuccess = () => { e.wert = (r.result || []).sort((a, b) => a.nr - b.nr).map((x) => x.puffer); }; }),
      ohneTon: (id) => tx(["stuecke"], "readwrite", (t) => { t.objectStore("stuecke").delete(bereich(id)); }),
      loeschen: (id) => tx(["eintraege", "stuecke"], "readwrite", (t) => { t.objectStore("eintraege").delete(id); t.objectStore("stuecke").delete(bereich(id)); }),
      leeren: () => tx(["eintraege", "stuecke"], "readwrite", (t) => { t.objectStore("eintraege").clear(); t.objectStore("stuecke").clear(); }),
      schliessen() { zu = true; try { db.close(); } catch { /* schon zu */ } },
    };
  }

  function speicherAblage() {
    const eintraege = new Map();
    const teile = new Map();
    return {
      art: "speicher",
      async bereit() {},
      async alle() { return [...eintraege.values()].map((e) => ({ ...e })).sort(nachAlter); },
      async neu(e) { eintraege.set(e.id, bereinigt(e)); },
      async aendern(id, felder, { wenn = null } = {}) {
        const alt = eintraege.get(id);
        if (!alt) return undefined;
        if (wenn && !wenn(alt)) return null;
        const neu = bereinigt({ ...alt, ...felder });
        eintraege.set(id, neu);
        return { ...neu };
      },
      async stueck(id, nr, puffer, felder = {}) {
        const alt = eintraege.get(id);
        if (!alt) return false;
        if (!teile.has(id)) teile.set(id, new Map());
        teile.get(id).set(nr, puffer);
        eintraege.set(id, bereinigt({ ...alt, ...felder, teile: Math.max(Number(alt.teile) || 0, nr + 1) }));
        return true;
      },
      async stuecke(id) { return [...(teile.get(id) || new Map())].sort((a, b) => a[0] - b[0]).map(([, p]) => p); },
      async ohneTon(id) { teile.delete(id); },
      async loeschen(id) { eintraege.delete(id); teile.delete(id); },
      async leeren() { eintraege.clear(); teile.clear(); },
      schliessen() {},
    };
  }

  const UMGEBUNG = () => (typeof self !== "undefined" ? self : globalThis);

  /**
   * Beste verfügbare Ablage. Demo und echter Betrieb getrennt. Ein Löschen, das beim Abmelden hing, wird zuerst nachgeholt.
   * Lässt sich IndexedDB öffnen und lesen, gilt sie – auch wenn der Speicher gerade voll ist: Was dort wartet, muss zu sehen,
   * zu senden und zu löschen sein. Scheitert ein Schreiben, lebt nur diese eine Aufnahme bloß im Fenster (app.js, nurHier).
   */
  async function oeffnen({ demo = false, umgebung = UMGEBUNG() } = {}) {
    try {
      if (umgebung.indexedDB && umgebung.IDBKeyRange) {
        const a = idbAblage(DB(demo), umgebung);
        await a.bereit();
        let offen = false;
        try { offen = umgebung.localStorage.getItem(MARKE(demo)) === "1"; } catch { offen = false; }
        if (offen) { await a.leeren(); try { umgebung.localStorage.removeItem(MARKE(demo)); } catch { /* egal */ } }
        return a;
      }
    } catch { /* gesperrt oder sie antwortet nicht: nur dieser Tab */ }
    return speicherAblage();
  }

  /**
   * Alles löschen, auch wenn die Ablage gerade nicht offen ist (Abmelden aus der Demo heraus und umgekehrt). Legt nichts neu
   * an. Klappt es nicht, holt der nächste Start es nach (Marke). true = sicher leer.
   */
  async function resteLoeschen({ demo = false, umgebung = UMGEBUNG() } = {}) {
    let leer = false;
    try {
      if (!umgebung.indexedDB) leer = true;
      else {
        const d = await dbOeffnen(DB(demo), umgebung.indexedDB, { anlegen: false });
        if (!d) leer = true;
        else {
          await new Promise((ok, nein) => {
            const t = d.transaction(["eintraege", "stuecke"], "readwrite");
            t.objectStore("eintraege").clear();
            t.objectStore("stuecke").clear();
            t.oncomplete = () => ok();
            t.onerror = t.onabort = () => nein(t.error || new Error("IndexedDB"));
          });
          d.close();
          leer = true;
        }
      }
    } catch { leer = false; }
    try { if (leer) umgebung.localStorage.removeItem(MARKE(demo)); else umgebung.localStorage.setItem(MARKE(demo), "1"); } catch { /* gesperrt */ }
    return leer;
  }

  return {
    ABSTAND, MAX_SERVERFEHLER, LEIHE_MS, DROSSEL_MS, HERZSCHLAG_MS, MIN_DAUER_MS, STUMM_UNTER,
    naechsterVersuch, einordnen, belegt, faellig, nachAlter, lohntSich, mmss, istDiktat, benennen, standText,
    oeffnen, idbAblage, speicherAblage, resteLoeschen,
  };
});
