// Warteschlange v2.12 (warteschlange.js) ohne Browser: Regeln, der eine Satz unter der Eingabe und beide Ablagen.
// IndexedDB ist hier nachgebaut (zusammengesetzte Schlüssel und Bereiche, die hilfen-idb.js nicht kennt) – die echte
// prüft der Ende-zu-Ende-Test tests/warteschlange.mjs.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const W = require("../../warteschlange.js");

const JETZT = 1_800_000_000_000;
const eintrag = (id, extra = {}) => ({ id, zustand: "wartet", erstellt: JETZT, modus: { typ: "diktat", kuerzel: "TP-01" }, teile: 0, ...extra });
const ton = (...bytes) => new Uint8Array(bytes).buffer;
const lesbar = (puffer) => puffer.map((p) => [...new Uint8Array(p)]);

describe("Nächster Versuch: wachsende, gedeckelte Pausen", () => {
  const pause = (versuche, zufall = 0) => W.naechsterVersuch(versuche, JETZT, zufall) - JETZT;
  it("3, 8, 20, 45, 90, 180, 300 Sekunden – danach bleibt es bei 5 Minuten", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((v) => pause(v) / 1000)).toEqual([3, 8, 20, 45, 90, 180, 300]);
    expect(pause(8)).toBe(300_000);
    expect(pause(500)).toBe(300_000);
  });
  it("0 oder weniger zählt wie der erste Versuch", () => {
    expect(pause(0)).toBe(3000);
    expect(pause(-4)).toBe(3000);
  });
  it("streut nur nach oben, höchstens um 30 %", () => {
    expect(pause(1, 0.5)).toBe(3450);
    expect(pause(1, 1)).toBe(3900);
    expect(pause(99, 1)).toBe(390_000);
    const echt = W.naechsterVersuch(1) - Date.now();
    expect(echt).toBeGreaterThan(2900);
    expect(echt).toBeLessThanOrEqual(3900);
  });
});

describe("Fehler einordnen", () => {
  it.each([
    ["Netz weg", { netz: true }, "netz"],
    ["Zeitüberschreitung der App (netz ohne Status)", { netz: true, message: "Zeitüberschreitung" }, "netz"],
    ["408 Zeitüberschreitung", { status: 408 }, "server"],
    ["425", { status: 425 }, "server"],
    ["429 zu viele Anfragen", { status: 429 }, "server"],
    ["500", { status: 500 }, "server"],
    ["502", { status: 502 }, "server"],
    ["503", { status: 503 }, "server"],
    ["Status als Text", { status: "503" }, "server"],
    ["413 zu lang", { status: 413 }, "nein"],
    ["keineWiederholung", { keineWiederholung: true }, "nein"],
    ["keineWiederholung schlägt Netz", { keineWiederholung: true, netz: true }, "nein"],
    ["400", { status: 400 }, "hand"],
    ["401", { status: 401 }, "hand"],
    ["403", { status: 403 }, "hand"],
    ["404", { status: 404 }, "hand"],
    ["409", { status: 409 }, "hand"],
    ["422", { status: 422 }, "hand"],
    ["Fehler ohne Angaben", new Error("kaputt"), "hand"],
    ["gar kein Fehlerobjekt", undefined, "hand"],
    ["null", null, "hand"],
  ])("%s", (_name, fehler, art) => {
    expect(W.einordnen(fehler)).toBe(art);
  });
});

describe("belegt: kümmert sich gerade jemand um den Eintrag?", () => {
  const frage = (e, extra = {}) => W.belegt(e, { seite: "ich", jetzt: JETZT, ...extra });
  const laeuft = (seite, alter) => ({ zustand: "laeuft", seite, stand: JETZT - alter });
  const geliehen = (seite, rest) => ({ zustand: "wartet", leihe: { seite, bis: JETZT + rest } });

  it("eigene Aufnahme ist belegt, auch wenn sie lange schweigt", () => {
    expect(frage(laeuft("ich", 10 * 60_000), { lebende: new Set() })).toBe(true);
  });
  it("fremde Aufnahme: tote Seite ist sofort frei, lebende darf drei Herzschläge schweigen", () => {
    const lebende = new Set(["andere"]);
    expect(frage(laeuft("tot", 0), { lebende })).toBe(false);
    expect(frage(laeuft("andere", 3 * W.HERZSCHLAG_MS - 1), { lebende })).toBe(true);
    expect(frage(laeuft("andere", 3 * W.HERZSCHLAG_MS), { lebende })).toBe(false);
  });
  it("verrät der Browser die Seiten nicht: nach einem Herzschlag gilt die Aufnahme als abgerissen", () => {
    expect(frage(laeuft("andere", W.HERZSCHLAG_MS - 1))).toBe(true);
    expect(frage(laeuft("andere", W.HERZSCHLAG_MS))).toBe(false);
    expect(frage({ zustand: "laeuft", seite: "andere" })).toBe(false); // nie ein Stand geschrieben
  });
  it("Leihe: fremde lebende Seite belegt, die eigene, eine abgelaufene, eine tote und keine nicht", () => {
    const lebende = new Set(["andere"]);
    expect(frage(geliehen("andere", 1000), { lebende })).toBe(true);
    expect(frage(geliehen("andere", 1000))).toBe(true); // ohne Seitenliste gilt die Leihe bis zum Ablauf
    expect(frage(geliehen("ich", 1000), { lebende })).toBe(false);
    expect(frage(geliehen("ich", 1000))).toBe(false);
    expect(frage(geliehen("ich", 1000), { lebende: new Set(["ich"]) })).toBe(false);
    expect(frage(geliehen("andere", 0))).toBe(false);
    expect(frage(geliehen("andere", -1))).toBe(false);
    expect(frage(geliehen("tot", 1000), { lebende })).toBe(false);
    expect(frage({ zustand: "wartet", leihe: null }, { lebende })).toBe(false);
    expect(frage({ zustand: "fest" })).toBe(false);
  });
  it("Leihe einer Seite, die sicher noch lebt: im Hintergrund gehen ihre Uhren langsamer – erst nach dem Nachlauf frei", () => {
    const lebende = new Set(["andere"]);
    expect(W.DROSSEL_MS).toBeGreaterThan(60_000); // Browser wecken Hintergrund-Seiten nur einmal je Minute
    expect(frage(geliehen("andere", 1 - W.DROSSEL_MS), { lebende })).toBe(true);
    expect(frage(geliehen("andere", -W.DROSSEL_MS), { lebende })).toBe(false);
    expect(frage(geliehen("tot", 1 - W.DROSSEL_MS), { lebende })).toBe(false);
  });
  it("Uhr verstellt: eine Leihe weit in der Zukunft und eine Aufnahme aus der Zukunft gelten nicht", () => {
    const lebende = new Set(["andere"]);
    expect(frage(geliehen("andere", 24 * 3600_000), { lebende })).toBe(false);
    expect(frage(geliehen("andere", 24 * 3600_000))).toBe(false);
    expect(frage(geliehen("andere", W.LEIHE_MS), { lebende })).toBe(true); // eine frische dagegen schon
    expect(frage(laeuft("andere", -24 * 3600_000), { lebende })).toBe(false);
    expect(frage(laeuft("andere", -1000), { lebende })).toBe(true); // eine Sekunde Unterschied ist normal
  });
});

describe("faellig: ist der nächste Versuch dran?", () => {
  it.each([
    ["nie festgelegt", undefined, true],
    ["sofort", 0, true],
    ["gerade erreicht", 0, true, JETZT],
    ["in einer Sekunde", 1000, false],
    ["längste Pause", 300_000, false],
    ["längste Pause mit Streuung", 390_000, false],
    ["morgen – die Uhr ging damals vor", 24 * 3600_000, true],
  ])("%s", (_name, inMs, soll) => {
    expect(W.faellig(inMs === undefined ? undefined : JETZT + inMs, JETZT)).toBe(soll);
  });
  it("passt zu dem, was naechsterVersuch vergibt: nichts davon gilt als verstellte Uhr", () => {
    for (let v = 0; v < 40; v++) for (const z of [0, 0.5, 0.999]) expect(W.faellig(W.naechsterVersuch(v, JETZT, z), JETZT)).toBe(false);
  });
});

describe("Reihenfolge, „lohnt sich“, Dauer, Namen", () => {
  it("das älteste zuerst, bei Gleichstand nach ID", () => {
    const liste = [{ id: "c", erstellt: 3 }, { id: "b", erstellt: 1 }, { id: "a", erstellt: 1 }, { id: "z" }];
    expect([...liste].sort(W.nachAlter).map((e) => e.id)).toEqual(["z", "a", "b", "c"]);
  });

  const gut = { teile: 3, dauer: 4000, maxPegel: 0.4, pegelGemessen: true };
  it.each([
    ["normales Diktat", {}, true],
    ["kein Stück", { teile: 0 }, false],
    ["Stücke unbekannt", { teile: undefined }, false],
    ["zu kurz", { dauer: W.MIN_DAUER_MS - 1 }, false],
    ["genau die Mindestdauer", { dauer: W.MIN_DAUER_MS }, true],
    ["stumm", { maxPegel: 0 }, false],
    ["knapp unter der Stille-Grenze", { maxPegel: W.STUMM_UNTER - 0.001 }, false],
    ["genau an der Grenze", { maxPegel: W.STUMM_UNTER }, true],
    ["Pegel nicht gemessen", { maxPegel: 0, pegelGemessen: false }, true],
    ["Pegel fehlt", { maxPegel: undefined }, true],
  ])("lohntSich: %s", (_name, extra, soll) => {
    expect(W.lohntSich({ ...gut, ...extra })).toBe(soll);
  });

  it("mmss rundet auf Sekunden und wird nie negativ", () => {
    expect([0, 499, 500, 9000, 59_500, 61_000, 600_000].map(W.mmss)).toEqual(["0:00", "0:00", "0:01", "0:09", "1:00", "1:01", "10:00"]);
    expect([-5000, undefined, "abc"].map(W.mmss)).toEqual(["0:00", "0:00", "0:00"]);
  });

  it("istDiktat und benennen", () => {
    const diktat = eintrag("a");
    const frage = eintrag("b", { modus: { typ: "suche" } });
    expect([W.istDiktat(diktat), W.istDiktat(frage), W.istDiktat({}), W.istDiktat(null), W.istDiktat({ modus: null })]).toEqual([true, false, false, false, false]);
    expect(W.benennen(diktat)).toBe("Diktat für TP-01");
    expect(W.benennen(frage)).toBe("Aufnahme");
    expect(W.benennen({ id: "c" })).toBe("Aufnahme");
  });
});

describe("standText: der eine Satz unter der Eingabe", () => {
  // Zustand → [mit Netz, mit Netz kurz, sendet, ohne Netz, ohne Netz kurz]
  const faelle = [
    ["1 Diktat", { diktate: 1 }, [
      "1 Diktat wartet – wird gleich gesendet", "1 Diktat wartet – gleich geht es weiter", "1 Diktat wird gesendet …",
      "1 Diktat wartet – wird gesendet, sobald Netz da ist", "1 Diktat wartet aufs Netz"]],
    ["2 Diktate", { diktate: 2 }, [
      "2 Diktate warten – werden gleich gesendet", "2 Diktate warten – gleich geht es weiter", "2 Diktate werden gesendet …",
      "2 Diktate warten – werden gesendet, sobald Netz da ist", "2 Diktate warten aufs Netz"]],
    ["1 Aufnahme", { aufnahmen: 1 }, [
      "1 Aufnahme wartet – wird gleich gesendet", "1 Aufnahme wartet – gleich geht es weiter", "1 Aufnahme wird gesendet …",
      "1 Aufnahme wartet – wird gesendet, sobald Netz da ist", "1 Aufnahme wartet aufs Netz"]],
    ["2 Aufnahmen", { aufnahmen: 2 }, [
      "2 Aufnahmen warten – werden gleich gesendet", "2 Aufnahmen warten – gleich geht es weiter", "2 Aufnahmen werden gesendet …",
      "2 Aufnahmen warten – werden gesendet, sobald Netz da ist", "2 Aufnahmen warten aufs Netz"]],
    ["1 Frage", { nachrichten: 1 }, [
      "1 Frage wartet – wird gleich gesendet", "1 Frage wartet – gleich geht es weiter", "1 Frage wird gesendet …",
      "1 Frage wartet – wird gesendet, sobald Netz da ist", "1 Frage wartet aufs Netz"]],
    ["2 Fragen", { nachrichten: 2 }, [
      "2 Fragen warten – werden gleich gesendet", "2 Fragen warten – gleich geht es weiter", "2 Fragen werden gesendet …",
      "2 Fragen warten – werden gesendet, sobald Netz da ist", "2 Fragen warten aufs Netz"]],
    ["1 Entwurf", { entwuerfe: 1 }, [
      "1 Entwurf wartet – wird gleich gespeichert", "1 Entwurf wartet – gleich geht es weiter", "1 Entwurf wird gespeichert …",
      "1 Entwurf wartet – wird gespeichert, sobald Netz da ist", "1 Entwurf wartet aufs Netz"]],
    ["2 Entwürfe", { entwuerfe: 2 }, [
      "2 Entwürfe warten – werden gleich gespeichert", "2 Entwürfe warten – gleich geht es weiter", "2 Entwürfe werden gespeichert …",
      "2 Entwürfe warten – werden gespeichert, sobald Netz da ist", "2 Entwürfe warten aufs Netz"]],
    ["zwei Arten: Diktat und Aufnahmen", { diktate: 1, aufnahmen: 2 }, [
      "1 Diktat und 2 Aufnahmen warten – gleich geht es weiter", "1 Diktat und 2 Aufnahmen warten – gleich geht es weiter", "1 Diktat und 2 Aufnahmen werden gesendet …",
      "1 Diktat und 2 Aufnahmen warten aufs Netz", "1 Diktat und 2 Aufnahmen warten aufs Netz"]],
    ["zwei Arten: Diktat und Entwurf", { diktate: 1, entwuerfe: 1 }, [
      "1 Diktat und 1 Entwurf warten – gleich geht es weiter", "1 Diktat und 1 Entwurf warten – gleich geht es weiter", "1 Diktat und 1 Entwurf werden gesendet …",
      "1 Diktat und 1 Entwurf warten aufs Netz", "1 Diktat und 1 Entwurf warten aufs Netz"]],
    ["drei Arten", { diktate: 1, aufnahmen: 1, nachrichten: 1 }, [
      "3 Einträge warten – gleich geht es weiter", "3 Einträge warten – gleich geht es weiter", "3 Einträge werden gesendet …",
      "3 Einträge warten aufs Netz", "3 Einträge warten aufs Netz"]],
    ["vier Arten", { diktate: 2, aufnahmen: 1, nachrichten: 1, entwuerfe: 3 }, [
      "7 Einträge warten – gleich geht es weiter", "7 Einträge warten – gleich geht es weiter", "7 Einträge werden gesendet …",
      "7 Einträge warten aufs Netz", "7 Einträge warten aufs Netz"]],
  ];
  it.each(faelle)("%s", (_name, z, soll) => {
    expect([
      W.standText(z),
      W.standText(z, { kurz: true }),
      W.standText({ ...z, sendet: true }),
      W.standText({ ...z, netzWeg: true }),
      W.standText({ ...z, netzWeg: true }, { kurz: true }),
    ]).toEqual(soll);
  });

  it("sendet, aber ohne Netz: es wartet (kein „wird gesendet“)", () => {
    expect(W.standText({ diktate: 1, sendet: true, netzWeg: true })).toBe("1 Diktat wartet – wird gesendet, sobald Netz da ist");
  });
  it("nichts wartet: mit Netz leer, ohne Netz der Hinweis", () => {
    expect(W.standText()).toBe("");
    expect(W.standText({ diktate: 0, sendet: true })).toBe("");
    expect(W.standText({}, { kurz: true })).toBe("");
    expect(W.standText({ netzWeg: true })).toBe("Kein Netz – du kannst trotzdem diktieren");
    expect(W.standText({ netzWeg: true }, { kurz: true })).toBe("Kein Netz – diktieren geht trotzdem");
  });
});

// ------------------------------------------------------------------
// Kleine IndexedDB: nur was warteschlange.js benutzt. Wie das Original in dem, worauf es sich verlässt: Antworten kommen
// später, Transaktionen laufen nacheinander und ganz oder gar nicht, Abbruch beim Anlegen legt nichts an.
// ------------------------------------------------------------------
const domFehler = (name) => Object.assign(new Error(name), { name });
const vergleich = (a, b) => {
  if (!Array.isArray(a)) return a < b ? -1 : a > b ? 1 : 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = vergleich(a[i], b[i]); if (c) return c; }
  return a.length - b.length;
};
const Bereich = { bound: (von, bis) => ({ bereich: true, von, bis }) };

/**
 * Schalter: db.scheitern = { beiSchreiben: n } (n-te Schreibanfrage) oder { beimAbschluss: true } – einmalig, QuotaExceededError.
 * erstAnfrage: Der Grund steht zuerst nur an der Anfrage, nicht an der Transaktion (so melden es die Browser).
 * db.immerVoll: put scheitert immer, Löschen geht · db.trennen(): alle Verbindungen sind weg wie nach dem Hintergrund auf iOS.
 */
function kleineIndexedDB() {
  const dbs = new Map();
  const offen = new Set();
  const idb = {
    scheitern: null,
    immerVoll: false,
    trennen({ melden = false } = {}) { for (const v of offen) { v.zu = true; if (melden) v.onclose?.(); } offen.clear(); },
    namen: () => [...dbs.keys()].sort(),
    anzahl: (name, store) => dbs.get(name).stores.get(store).daten.size,
    open(name) {
      const r = {};
      setImmediate(() => {
        let db = dbs.get(name);
        const neu = !db;
        if (neu) db = { stores: new Map(), schlange: Promise.resolve() };
        const verbindung = {
          objectStoreNames: { contains: (n) => db.stores.has(n) },
          createObjectStore: (n, { keyPath }) => db.stores.set(n, { keyPath, daten: new Map() }),
          transaction: (namen) => { if (verbindung.zu) throw domFehler("InvalidStateError"); return transaktion(db, namen); },
          close() { verbindung.zu = true; offen.delete(verbindung); },
        };
        offen.add(verbindung);
        r.result = verbindung;
        if (neu) {
          let abgebrochen = false;
          r.transaction = { abort: () => { abgebrochen = true; } };
          r.onupgradeneeded?.();
          if (abgebrochen) { r.error = domFehler("AbortError"); r.onerror?.(); return; }
          dbs.set(name, db);
        }
        r.onsuccess?.();
      });
      return r;
    },
  };
  function transaktion(db, namen) {
    const anfragen = [];
    let abgebrochen = false;
    let geschrieben = 0;
    const scheitern = idb.scheitern;
    let arbeit;
    const t = {
      error: null,
      abort: () => { abgebrochen = true; },
      objectStore(n) {
        if (!namen.includes(n)) throw domFehler("NotFoundError");
        const { keyPath } = db.stores.get(n);
        const schluessel = (w) => (Array.isArray(keyPath) ? keyPath.map((k) => w[k]) : w[keyPath]);
        const trifft = (k, wahl) => (wahl?.bereich ? vergleich(k, wahl.von) >= 0 && vergleich(k, wahl.bis) <= 0 : vergleich(k, wahl) === 0);
        const sortiert = () => [...arbeit.get(n).values()].sort((a, b) => vergleich(a.k, b.k));
        const anfrage = (tun, schreibt = false) => { const r = {}; anfragen.push({ r, tun, schreibt }); return r; };
        return {
          get: (wahl) => anfrage(() => structuredClone(sortiert().find((x) => trifft(x.k, wahl))?.w)),
          getAll: (wahl) => anfrage(() => structuredClone(sortiert().filter((x) => wahl === undefined || trifft(x.k, wahl)).map((x) => x.w))),
          count: () => anfrage(() => arbeit.get(n).size),
          put: (wert) => { const w = structuredClone(wert); return anfrage(() => { if (idb.immerVoll) throw domFehler("QuotaExceededError"); arbeit.get(n).set(JSON.stringify(schluessel(w)), { k: schluessel(w), w }); }, true); },
          delete: (wahl) => anfrage(() => { for (const [id, x] of arbeit.get(n)) if (trifft(x.k, wahl)) arbeit.get(n).delete(id); }, true),
          clear: () => anfrage(() => { arbeit.get(n).clear(); }, true),
        };
      },
    };
    db.schlange = db.schlange.then(() => new Promise((fertig) => setImmediate(() => {
      arbeit = new Map(namen.map((n) => [n, new Map(db.stores.get(n).daten)]));
      const abbruch = (fehler) => { t.error = fehler; t.onabort?.(); fertig(); };
      while (anfragen.length && !abgebrochen) {
        const { r, tun, schreibt } = anfragen.shift();
        if (schreibt && ++geschrieben === scheitern?.beiSchreiben) {
          idb.scheitern = null;
          r.error = domFehler("QuotaExceededError");
          if (scheitern.erstAnfrage) t.onerror?.({ target: r });
          abbruch(r.error);
          return;
        }
        try { r.result = tun(); } catch (e) { abbruch(e); return; }
        r.onsuccess?.();
      }
      if (abgebrochen) { abbruch(null); return; }
      if (geschrieben && scheitern?.beimAbschluss) { idb.scheitern = null; abbruch(domFehler("QuotaExceededError")); return; }
      for (const n of namen) db.stores.get(n).daten = arbeit.get(n);
      t.oncomplete?.();
      fertig();
    })));
    return t;
  }
  return idb;
}

function kleinerSpeicher() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), namen: () => [...m.keys()] };
}
const umgebungNeu = () => ({ indexedDB: kleineIndexedDB(), IDBKeyRange: Bereich, localStorage: kleinerSpeicher() });

const ABLAGEN = {
  speicherAblage: async () => { const a = W.speicherAblage(); await a.bereit(); return a; },
  idbAblage: async () => { const a = W.idbAblage("probe", umgebungNeu()); await a.bereit(); return a; },
};

describe.each(Object.entries(ABLAGEN))("%s: derselbe Vertrag", (_name, neu) => {
  it("frisch ist sie leer", async () => {
    const a = await neu();
    expect(await a.alle()).toEqual([]);
    expect(await a.stuecke("a")).toEqual([]);
  });

  it("anlegen und lesen: ältestes zuerst, ohne das flüchtige „aktiv“", async () => {
    const a = await neu();
    await a.neu(eintrag("a", { erstellt: JETZT + 10, aktiv: true }));
    await a.neu(eintrag("b", { erstellt: JETZT }));
    const alle = await a.alle();
    expect(alle.map((e) => e.id)).toEqual(["b", "a"]);
    expect(alle[1]).not.toHaveProperty("aktiv");
    expect(alle[1].modus).toEqual({ typ: "diktat", kuerzel: "TP-01" });
  });

  it("Stücke: in der Reihenfolge ihrer Nummer, „teile“ zählt bis zur höchsten, Felder kommen mit", async () => {
    const a = await neu();
    await a.neu(eintrag("a", { zustand: "laeuft" }));
    for (const nr of [2, 0, 10, 1]) expect(await a.stueck("a", nr, ton(nr), { dauer: nr * 1000, aktiv: true })).toBe(true);
    expect(lesbar(await a.stuecke("a"))).toEqual([[0], [1], [2], [10]]);
    const [e] = await a.alle();
    expect(e).toMatchObject({ teile: 11, dauer: 1000, zustand: "laeuft" });
    expect(e).not.toHaveProperty("aktiv");
  });

  it("Stücke bleiben beim eigenen Eintrag", async () => {
    const a = await neu();
    for (const id of ["a", "ab", "b"]) await a.neu(eintrag(id));
    await a.stueck("a", 0, ton(1));
    await a.stueck("ab", 0, ton(2));
    await a.stueck("b", 0, ton(3));
    expect(lesbar(await a.stuecke("a"))).toEqual([[1]]);
    expect(lesbar(await a.stuecke("ab"))).toEqual([[2]]);
  });

  it("aendern: neuer Stand | null, wenn „wenn“ nein sagt | undefined, wenn es den Eintrag nicht gibt", async () => {
    const a = await neu();
    await a.neu(eintrag("a"));
    expect(await a.aendern("a", { zustand: "erkannt", text: "Probe", aktiv: true })).toEqual(eintrag("a", { zustand: "erkannt", text: "Probe" }));
    const gesehen = [];
    expect(await a.aendern("a", { zustand: "fest" }, { wenn: (x) => { gesehen.push(x.zustand); return false; } })).toBeNull();
    expect(gesehen).toEqual(["erkannt"]);
    expect((await a.alle())[0].zustand).toBe("erkannt");
    expect((await a.aendern("a", { versuche: 1 }, { wenn: () => true })).versuche).toBe(1);
    expect(await a.aendern("fehlt", { zustand: "wartet" })).toBeUndefined();
    expect((await a.alle()).map((e) => e.id)).toEqual(["a"]);
  });

  it("zwei Fenster leihen gleichzeitig: nur eines bekommt den Eintrag", async () => {
    const a = await neu();
    await a.neu(eintrag("a"));
    const leihen = (seite) => a.aendern("a", { leihe: { seite, bis: JETZT + 1000 } }, { wenn: (x) => !W.belegt(x, { seite, jetzt: JETZT }) });
    const [eins, zwei] = await Promise.all([leihen("eins"), leihen("zwei")]);
    expect(eins.leihe.seite).toBe("eins");
    expect(zwei).toBeNull();
  });

  it("loeschen nimmt Eintrag UND Stücke, Gelöschtes wird nie wieder angelegt", async () => {
    const a = await neu();
    await a.neu(eintrag("a"));
    await a.neu(eintrag("b"));
    await a.stueck("a", 0, ton(1));
    await a.stueck("b", 0, ton(2));
    await a.loeschen("a");
    expect((await a.alle()).map((e) => e.id)).toEqual(["b"]);
    expect(await a.stuecke("a")).toEqual([]);
    expect(await a.stueck("a", 1, ton(9))).toBe(false);
    expect(await a.aendern("a", { zustand: "wartet" })).toBeUndefined();
    expect((await a.alle()).map((e) => e.id)).toEqual(["b"]);
    expect(await a.stuecke("a")).toEqual([]);
    expect(lesbar(await a.stuecke("b"))).toEqual([[2]]);
  });

  it("leeren nimmt alles", async () => {
    const a = await neu();
    for (const id of ["a", "b"]) { await a.neu(eintrag(id)); await a.stueck(id, 0, ton(1)); }
    await a.leeren();
    expect(await a.alle()).toEqual([]);
    expect(await a.stuecke("a")).toEqual([]);
    expect(await a.stuecke("b")).toEqual([]);
  });

  it("was man liest, ist eine Kopie", async () => {
    const a = await neu();
    await a.neu(eintrag("a"));
    (await a.alle())[0].zustand = "kaputt";
    (await a.aendern("a", {})).zustand = "kaputt";
    expect((await a.alle())[0].zustand).toBe("wartet");
  });
});

describe("idbAblage: Schreiben scheitert (Speicher voll) → Fehler kommt an, nichts Halbes bleibt", () => {
  async function mitEinemStueck() {
    const u = umgebungNeu();
    const a = W.idbAblage("probe", u);
    await a.bereit();
    await a.neu(eintrag("a"));
    await a.stueck("a", 0, ton(1), { dauer: 1000 });
    const unveraendert = async () => {
      expect(await a.alle()).toEqual([eintrag("a", { teile: 1, dauer: 1000 })]);
      expect(lesbar(await a.stuecke("a"))).toEqual([[1]]);
      expect(u.indexedDB.anzahl("probe", "stuecke")).toBe(1);
    };
    return { a, idb: u.indexedDB, unveraendert };
  }
  const voll = { name: "QuotaExceededError" };

  it.each([
    ["beim Stück selbst", { beiSchreiben: 1 }],
    ["erst beim Eintrag (Stück war schon geschrieben)", { beiSchreiben: 2 }],
    ["erst beim Abschluss", { beimAbschluss: true }],
  ])("stueck: %s", async (_name, scheitern) => {
    const { a, idb, unveraendert } = await mitEinemStueck();
    idb.scheitern = scheitern;
    await expect(a.stueck("a", 1, ton(2), { dauer: 2000 })).rejects.toMatchObject(voll);
    await unveraendert();
    expect(await a.stueck("a", 1, ton(2), { dauer: 2000 })).toBe(true); // danach geht es wieder
  });

  it("neu, aendern, loeschen und leeren", async () => {
    const { a, idb, unveraendert } = await mitEinemStueck();
    for (const tun of [() => a.neu(eintrag("b")), () => a.aendern("a", { zustand: "fest" }), () => a.loeschen("a"), () => a.leeren()]) {
      idb.scheitern = { beimAbschluss: true };
      await expect(tun()).rejects.toMatchObject(voll);
      await unveraendert();
    }
  });

});

describe("oeffnen und resteLoeschen", () => {
  it("IndexedDB, Demo und echter Betrieb getrennt, nach dem Neuladen noch da", async () => {
    const u = umgebungNeu();
    const echt = await W.oeffnen({ umgebung: u });
    const demo = await W.oeffnen({ demo: true, umgebung: u });
    expect(echt.art).toBe("indexeddb");
    await echt.neu(eintrag("a"));
    await echt.stueck("a", 0, ton(7));
    expect(await demo.alle()).toEqual([]);
    echt.schliessen();
    const wieder = await W.oeffnen({ umgebung: u });
    expect((await wieder.alle()).map((e) => e.id)).toEqual(["a"]);
    expect(lesbar(await wieder.stuecke("a"))).toEqual([[7]]);
    expect(u.indexedDB.namen()).toEqual(["puls-demo-warteschlange", "puls-warteschlange"]);
  });

  it("ohne IndexedDB oder wenn sie sich nicht öffnen lässt: nur dieser Tab (art „speicher“)", async () => {
    expect((await W.oeffnen({ umgebung: {} })).art).toBe("speicher");
    const u = umgebungNeu();
    u.indexedDB.open = () => { throw domFehler("SecurityError"); };
    expect((await W.oeffnen({ umgebung: u })).art).toBe("speicher");
  });

  it("Speicher beim Start voll: Was dort wartet, ist trotzdem zu sehen, zu lesen und zu löschen", async () => {
    const u = umgebungNeu();
    const a = await W.oeffnen({ umgebung: u });
    await a.neu(eintrag("a"));
    await a.stueck("a", 0, ton(7));
    a.schliessen();
    u.indexedDB.immerVoll = true;
    const b = await W.oeffnen({ umgebung: u });
    expect(b.art).toBe("indexeddb");
    expect((await b.alle()).map((e) => e.id)).toEqual(["a"]);
    expect(lesbar(await b.stuecke("a"))).toEqual([[7]]);
    await expect(b.neu(eintrag("b"))).rejects.toMatchObject({ name: "QuotaExceededError" }); // die Seite hält sie dann nur im Fenster
    await b.loeschen("a");
    expect(await b.alle()).toEqual([]);
    expect(u.indexedDB.anzahl("puls-warteschlange", "stuecke")).toBe(0);
  });

  it("die Verbindung geht verloren (iOS trennt sie im Hintergrund): einmal neu öffnen und denselben Vorgang wiederholen", async () => {
    const u = umgebungNeu();
    const a = await W.oeffnen({ umgebung: u });
    await a.neu(eintrag("a"));
    u.indexedDB.trennen();
    expect(await a.stueck("a", 0, ton(3), { dauer: 1000 })).toBe(true);
    u.indexedDB.trennen();
    expect((await a.alle()).map((e) => [e.id, e.teile, e.dauer])).toEqual([["a", 1, 1000]]);
    u.indexedDB.trennen({ melden: true }); // der Browser sagt es (onclose)
    expect(lesbar(await a.stuecke("a"))).toEqual([[3]]);
    // absichtlich geschlossen bleibt geschlossen
    a.schliessen();
    await expect(a.alle()).rejects.toMatchObject({ name: "InvalidStateError" });
  });

  it("nennt den Grund eines gescheiterten Schreibens auch dann, wenn die Transaktion ihn noch nicht kennt", async () => {
    const u = umgebungNeu();
    const a = await W.oeffnen({ umgebung: u });
    u.indexedDB.scheitern = { beiSchreiben: 1, erstAnfrage: true };
    await expect(a.neu(eintrag("a"))).rejects.toMatchObject({ name: "QuotaExceededError" });
  });

  it("ohneTon löscht nur die Stücke – der erkannte Text bleibt im Eintrag", async () => {
    for (const neu of Object.values(ABLAGEN)) {
      const a = await neu();
      await a.neu(eintrag("a", { text: "Knie besser." }));
      await a.stueck("a", 0, ton(1));
      await a.neu(eintrag("b"));
      await a.stueck("b", 0, ton(2));
      await a.ohneTon("a");
      expect(await a.stuecke("a")).toEqual([]);
      expect((await a.alle()).find((e) => e.id === "a").text).toBe("Knie besser.");
      expect(lesbar(await a.stuecke("b"))).toEqual([[2]]);
    }
  });

  it("resteLoeschen leert beide Speicher und legt nichts neu an", async () => {
    const u = umgebungNeu();
    expect(await W.resteLoeschen({ umgebung: u })).toBe(true);
    expect(u.indexedDB.namen()).toEqual([]);
    const a = await W.oeffnen({ umgebung: u });
    await a.neu(eintrag("a"));
    await a.stueck("a", 0, ton(1));
    a.schliessen();
    expect(await W.resteLoeschen({ umgebung: u })).toBe(true);
    expect(u.indexedDB.anzahl("puls-warteschlange", "eintraege")).toBe(0);
    expect(u.indexedDB.anzahl("puls-warteschlange", "stuecke")).toBe(0);
    expect(u.localStorage.namen()).toEqual([]);
  });

  it("klappt das Löschen nicht, holt der nächste Start es nach", async () => {
    const u = umgebungNeu();
    const a = await W.oeffnen({ umgebung: u });
    await a.neu(eintrag("a"));
    a.schliessen();
    u.indexedDB.scheitern = { beimAbschluss: true };
    expect(await W.resteLoeschen({ umgebung: u })).toBe(false);
    expect(u.localStorage.getItem("puls.warteschlange.leeren-offen")).toBe("1");
    const wieder = await W.oeffnen({ umgebung: u });
    expect(await wieder.alle()).toEqual([]);
    expect(u.localStorage.namen()).toEqual([]);
  });
});
