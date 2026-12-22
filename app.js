/* Puls v2 – Oberfläche: Gespräch mit Puls (Diktat + Assistent) und Notizordner.
   Kein Schlüssel im Browser: alles läuft über den Puls-Worker (Zugangscode im Kopf X-Puls-Zugang) oder im Demo-Modus
   komplett im Browser. Gliederung: 1 Grundlagen · 2 API · 3 Start/Zugang · 4 Navigation · 5 Gespräch · 6 Karten
   7 Eingabe und Aufnahme · 8 Notizen · 9 Kleinigkeiten (Vorlesen, Kopieren, Schutz vor Datenverlust) */
(() => {
  "use strict";
  // Name der Assistenz nur in marke.js. Fehlt die Datei (alte Seite im Cache), sagen die Notfall-Texte unten
  // neutral „Die Assistenz“ – der Versionsschutz lädt dann ohnehin neu.
  const MARKE = window.PulsMarke || { NAME: "Die Assistenz", ZEICHEN: "P" };

  // In einer fremden Seite eingebettet (GitHub Pages kann kein frame-ancestors setzen): nicht starten
  if (window.top !== window.self) {
    // in einer fremden Seite eingebettet: nicht starten, nur ein Link zum Öffnen im eigenen Tab
    const link = document.createElement("a");
    link.href = location.href;
    link.target = "_top";
    link.rel = "noopener";
    link.className = "knopf primaer";
    link.textContent = `${MARKE.NAME} in einem eigenen Tab öffnen`;
    document.body.replaceChildren(link);
    return;
  }
  // Seite und Skript aus verschiedenen Versionen (Browser-Cache: alte index.html, neue Dateien – oder v1 → v2):
  // einmal je Version frisch laden; hilft das nicht, ein Hinweis mit Knopf statt einer leeren Seite.
  // VERSION muss zum ?v= in index.html passen (ein Test prüft das).
  const VERSION = "2.12.0";
  const MERKER = `puls.frisch-geladen.${VERSION}`;
  let geladenAls = null;
  try { geladenAls = new URL(document.currentScript.src).searchParams.get("v"); } catch { geladenAls = null; }
  if (geladenAls !== VERSION || !document.getElementById("schublade") || !window.PulsKern || !window.PulsGespraeche || !window.PulsMarke || !window.PulsPraxisLogik || !window.PulsHuelle || !window.PulsWarteschlange || !window.PulsEinfuehrung) {
    let neuLaden = false;
    try { if (!sessionStorage.getItem(MERKER)) { sessionStorage.setItem(MERKER, "1"); neuLaden = true; } } catch { /* Speicher gesperrt */ }
    // v2.12: „frisch“ heißt auch am Service Worker vorbei – sonst käme dieselbe Seite aus der Hülle auf dem Gerät zurück.
    // Ohne Netz bleibt die Hülle liegen (sie ist dann das Einzige, was da ist).
    const frischLaden = async () => {
      try {
        if (navigator.onLine !== false && "serviceWorker" in navigator) {
          for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
          for (const k of await caches.keys()) if (k.startsWith("puls-huelle-")) await caches.delete(k);
        }
      } catch { /* gesperrt – einfach neu laden */ }
      location.reload();
    };
    if (neuLaden) { frischLaden(); return; }
    const box = document.createElement("div");
    box.className = "veraltet";
    const satz = document.createElement("p");
    satz.textContent = `${MARKE.NAME} wurde aktualisiert. Bitte lade die Seite einmal neu.`;
    const knopf = document.createElement("button");
    knopf.type = "button";
    knopf.className = "knopf primaer";
    knopf.textContent = "Neu laden";
    knopf.addEventListener("click", frischLaden);
    box.append(satz, knopf);
    document.body.replaceChildren(box);
    return;
  }
  try { sessionStorage.removeItem(MERKER); } catch { /* egal */ } // geklappt: beim nächsten Versionswechsel wieder erlaubt

  const K = window.PulsKern;
  const NL = window.PulsNotizLogik; // v2.5: Prüfliste („Bitte prüfen“ erledigbar) und Änderungsvorschläge
  const PRAXIS = window.PulsPraxisLogik; // v2.6: Stammdaten, Pflichtfelder, Rezept, Zuordnung, Verlauf, Bericht
  const PDF = window.PulsPdf;
  const DEMO = window.PulsDemo;
  const AUFNAHME = window.PulsAufnahme;
  const VERLAUF = window.PulsGespraeche;
  const WS = window.PulsWarteschlange; // v2.12: Aufnahmen auf dem Gerät, bis sie angekommen sind

  // ==========================================================
  // 1 Grundlagen
  // ==========================================================
  const API = (window.PULS_CONFIG && window.PULS_CONFIG.apiUrl ? window.PULS_CONFIG.apiUrl : "").replace(/\/+$/, "");
  const DEMO_PARAM = new URLSearchParams(location.search).get("demo") === "1";
  const PRODUKTION = location.hostname === "puls.automatilabs.de";
  const modus = { demo: false, grund: "" };
  let demoApi = null;
  // Brain (Gedächtnis der Praxis, #/brain): der Schalter steht in config.js (brain: true – so läuft es live seit v2.8). Die
  // Brain-Dateien werden nachgeladen; ohne Schalter lädt die App keine davon (BRAIN bleibt null). Wo das Brain liegt, sagt der
  // Server (/api/status): gemeinsam für alle mit dem Zugangscode – oder, in der Demo, nur in diesem Browser.
  const BRAIN_AN = Boolean(window.PULS_CONFIG && window.PULS_CONFIG.brain);
  // Nacht 20.12.2026: Austausch mit THEORG über THEDEX-Dateien (Prototyp) – nur mit Schalter (config.js „thedex“, aus)
  const THEDEX_AN = Boolean(window.PULS_CONFIG && window.PULS_CONFIG.thedex);
  const ZUGAENGE_AN = Boolean(window.PULS_CONFIG && window.PULS_CONFIG.zugaenge); // v2.11-Prototyp: eigene Zugänge
  let ich = null; // { person: { id, name, rolle } | null, darfVerwalten, ersteinrichtung, gemeinsamAn }
  let zugaengeStand = null; // Liste vom Server (ohne Codes)
  let neuerCode = null; // { name, code, ersteinrichtung } – nur bis „Erledigt“, nie gespeichert
  const BRAIN_DATEIEN = ["brain.css", "brain-suche.js", "brain.js", "brain-speicher.js", "brain-seed.js", "brain-graph.js", "brain-interview.js", "brain-ansicht.js", "brain-gespraech.js"];
  let BRAIN = null; // die Brain-Ansicht (brain-ansicht.js) mit BRAIN.gespraech (brain-gespraech.js)
  let serverFunktionen = []; // aus /api/status – „brain“ heißt: der Server versteht den Brain-Kontext
  let brainAufServer = false; // aus /api/status: ein gemeinsames Brain für alle (v2.8)

  const $ = (sel) => document.querySelector(sel);
  const el = {
    app: $("#app"), kopf: $("#kopf"), haupt: $("#haupt"), testBadge: $("#test-badge"), kopfWechsel: $("#kopf-wechsel"), kopfNeu: $("#kopf-neu"), seiteNeu: $("#seite-neu"), kopfMenue: $("#kopf-menue"),
    seitenPatienten: $("#seiten-patienten"), seitenFussText: $("#seiten-fuss-text"), seitenGespraeche: $("#seiten-gespraeche"),
    schublade: $("#schublade"), schubladeListe: $("#schublade-liste"), schubladeZu: $("#schublade-zu"),
    laden: $("#ansicht-laden"), ladenDrehen: $("#laden-drehen"), ladenText: $("#laden-text"), zugang: $("#ansicht-zugang"), offline: $("#ansicht-offline"), chat: $("#ansicht-chat"), notizen: $("#ansicht-notizen"),
    brain: $("#ansicht-brain"), naviBrain: $('.navi a[data-navi="brain"]'), schubladeBrain: $("#schublade-brain"), schubladeNotizen: $("#schublade-notizen"), infoBrain: $("#info-brain"),
    zugangForm: $("#zugang-form"), zugangCode: $("#zugang-code"), zugangZeigen: $("#zugang-zeigen"), zugangFehler: $("#zugang-fehler"), zugangWartet: $("#zugang-wartet"), zugangWeiter: $("#zugang-weiter"),
    offlineTitel: $("#offline-titel"), offlineText: $("#offline-text"), offlineErneut: $("#offline-erneut"),
    willkommen: $("#willkommen"), gruss: $("#gruss"), nachrichten: $("#nachrichten"),
    chipsLeiste: $("#chips-leiste"), modusPill: $("#modus-pill"), modusText: $("#modus-text"), modusSymbol: $("#modus-symbol"), modusWeg: $("#modus-weg"),
    eingabe: $("#eingabe"), text: $("#eingabe-text"), mikro: $("#mikro"), notaus: $("#notaus"), rezeptDatei: $("#rezept-datei"), thedexDatei: $("#thedex-datei"), dokumentDatei: $("#dokument-datei"), senden: $("#senden"), aufnahmeZeit: $("#aufnahme-zeit"), aufnahmeText: $("#aufnahme-text"), wellen: $("#wellen"),
    dialogFrage: $("#dialog-frage"), frageTitel: $("#frage-titel"), frageText: $("#frage-text"), frageJa: $("#frage-ja"), frageNein: $("#frage-nein"),
    frageHakenZeile: $("#frage-haken-zeile"), frageHaken: $("#frage-haken"), frageHakenText: $("#frage-haken-text"),
    frageHaken2Zeile: $("#frage-haken2-zeile"), frageHaken2: $("#frage-haken2"), frageHaken2Text: $("#frage-haken2-text"),
    dialogAkte: $("#dialog-akte"), akteForm: $("#akte-form"), akteTitel: $("#akte-titel"), akteFelder: $("#akte-felder"), akteFehler: $("#akte-fehler"), akteAbbrechen: $("#akte-abbrechen"), akteOk: $("#akte-ok"),
    dialogPatient: $("#dialog-patient"), patientForm: $("#patient-form"), patientKuerzel: $("#patient-kuerzel"), patientPseudonym: $("#patient-pseudonym"), patientFehler: $("#patient-fehler"), patientAbbrechen: $("#patient-abbrechen"), patientAnlegen: $("#patient-anlegen"),
    dialogInfo: $("#dialog-info"), infoTitel: $("#info-titel"), infoZuruecksetzen: $("#info-zuruecksetzen"), infoVerbinden: $("#info-verbinden"), infoAbmelden: $("#info-abmelden"),
    toasts: $("#toasts"),
    einstellungen: $("#dialog-einstellungen"), seiteEinstellungen: $("#seite-einstellungen"), schubladeEinstellungen: $("#schublade-einstellungen"),
    einstellungenGlas: $("#einstellungen-glas"), einstellungenGlasSystem: $("#einstellungen-glas-system"), einstellungenVersion: $("#einstellungen-version"),
    einstellungenAlleLoeschen: $("#einstellungen-alle-loeschen"), einstellungenAbmelden: $("#einstellungen-abmelden"), einstellungenVerbinden: $("#einstellungen-verbinden"),
    einstellungenAbmeldenText: $("#einstellungen-abmelden-text"),
    // v2.12: Erste Schritte (einfuehrung.js) und neue Fassung laden
    hilfe: $("#ansicht-hilfe"), startHinweis: $("#start-hinweis"), einstellungenRundgang: $("#einstellungen-rundgang"), einstellungenFragen: $("#einstellungen-fragen"),
    einstellungenApp: $("#einstellungen-app"), einstellungenAppText: $("#einstellungen-app-text"), einstellungenJetztLaden: $("#einstellungen-jetzt-laden"),
    // v2.11-Prototyp: eigene Zugänge
    seitenAngemeldet: $("#seiten-angemeldet"), schubladeAngemeldet: $("#schublade-angemeldet"), zugangEigener: $("#zugang-eigener"),
    einstZugaenge: $("#einstellungen-zugaenge"), zugaengeHinweis: $("#zugaenge-hinweis"), zugaengeListe: $("#zugaenge-liste"), zugangNeu: $("#zugang-neu"),
    zugangAnlegen: $("#zugang-anlegen"), zugangName: $("#zugang-name"), zugangRolle: $("#zugang-rolle"), zugangAnlegenFehler: $("#zugang-anlegen-fehler"),
    zugangAnlegenKnopf: $("#zugang-anlegen-knopf"), kontoFolgt: $("#einstellungen-konto-folgt"),
  };

  const speicher = {
    lesen(ort, k) { try { return (ort === "lokal" ? localStorage : sessionStorage).getItem(k); } catch { return null; } },
    schreiben(ort, k, v) { try { (ort === "lokal" ? localStorage : sessionStorage).setItem(k, v); } catch { /* privat/voll – egal */ } },
    loeschen(ort, k) { try { (ort === "lokal" ? localStorage : sessionStorage).removeItem(k); } catch { /* egal */ } },
  };
  /** Demo und echter Betrieb nutzen getrennte Schlüssel – nichts vermischt sich. */
  const schluessel = (name) => (modus.demo ? `puls.demo.${name}` : `puls.${name}`);
  const esc = K.esc;
  const symbol = (name, klasse = "") => `<svg class="symbol ${klasse}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const neueId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Inhalt nur ersetzen, wenn er sich geändert hat: ein Render pro Datenstand – kein Neuaufbau, kein erneutes Einblenden. */
  const gerendert = new WeakMap();
  function ersetzen(knoten, html) {
    if (!knoten || gerendert.get(knoten) === html) return false;
    gerendert.set(knoten, html);
    knoten.innerHTML = html;
    return true;
  }
  const GROB = window.matchMedia("(pointer: coarse)").matches;
  const WENIG_BEWEGUNG = window.matchMedia("(prefers-reduced-motion: reduce)");
  const LAPTOP = window.matchMedia("(min-width: 1024px)");

  // ---------- Fokus ----------
  // Fokus aus dem Skript: nach Tippen oder Klicken ohne Ring, per Tastatur mit. Sonst entscheidet Safari selbst und
  // zeigt z. B. nach einer Rückfrage einen Ring, obwohl niemand die Tastatur benutzt hat.
  let perZeiger = false;
  let zuletztBedient = null; // { knopf, zeit } – Safari fokussiert Knöpfe beim Tippen nicht; hier steht, was angetippt wurde
  document.addEventListener("pointerdown", (e) => {
    perZeiger = true;
    const k = e.target instanceof Element ? e.target.closest("button, a[href], [tabindex]") : null;
    zuletztBedient = k ? { knopf: k, zeit: performance.now() } : null;
  }, true);
  document.addEventListener("keydown", () => { perZeiger = false; }, true);

  // ---------- Doppelt getippt zählt einmal (v2.12) ----------
  // Wer aus Gewohnheit doppelt tippt, meint EINEN Tipp. Der zweite an derselben Stelle tut darum nichts: Sonst wäre z. B.
  // still ein Patient fürs Diktat gewählt, weil die Auswahl schon unter dem Finger liegt, oder „Notizen“ gleich wieder zu
  // (derselbe Knopf heißt jetzt „Gespräch“). Ausnahmen: in Textfeldern (Wort markieren) und wo jeder Tipp zählen soll
  // (data-mehrfach: Zoom, Graph). Halten am Mikrofon bleibt unberührt: Es hört auf pointerdown, hier geht es um Klick und Fokus.
  const DOPPELT_MS = 500, DOPPELT_PX = 32;
  const BEDIENBAR = "button, a[href], label, input, select, textarea, summary, [role=button], [role=option], [role=menuitem], [data-mehrfach]";
  const JEDER_ZAEHLT = "input:not([type=checkbox]), textarea, select, [data-mehrfach]";
  let druck = null;   // letztes Aufsetzen: { zeit, x, y, ziel, doppelt }
  let getippt = null; // letzter Tipp, der etwas bedient hat – beim Wischen und Scrollen entsteht keiner
  window.addEventListener("pointerdown", (e) => {
    const ziel = e.target instanceof Element ? e.target.closest(BEDIENBAR) : null;
    const nochmal = Boolean(getippt && e.timeStamp - getippt.zeit < DOPPELT_MS && Math.hypot(e.clientX - getippt.x, e.clientY - getippt.y) < DOPPELT_PX);
    druck = { zeit: e.timeStamp, x: e.clientX, y: e.clientY, ziel, doppelt: nochmal && !(ziel === getippt.ziel && ziel.matches(JEDER_ZAEHLT)) };
  }, true);
  window.addEventListener("mousedown", (e) => { if (e.isTrusted && druck && druck.doppelt) e.preventDefault(); }, true); // der Fokus bleibt, die Tastatur auch
  window.addEventListener("click", (e) => {
    if (!e.isTrusted || !e.detail || !druck) return; // Tastatur und Skript
    if (!druck.doppelt) { getippt = druck.ziel ? druck : null; return; }
    if (druck.ziel !== getippt.ziel) getippt.zeit = druck.zeit; // auch der dritte schnelle Tipp trifft nichts Neues
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  // Safari fokussiert Knöpfe beim Tippen und Klicken nicht. Nach dem Schließen der Schublade oder nach einer Rückfrage
  // liegt der Fokus dann auf body, auf der Schublade selbst oder noch im geschlossenen Dialog statt auf dem bedienten Knopf.
  const fokusVerloren = () => {
    const a = document.activeElement;
    return !a || a === document.body || a === el.schublade || Boolean(a.closest("dialog:not([open])"));
  };
  /** Fokus setzen; nimmt Safari ihn direkt nach dem Schließen eines Dialogs nicht an, einmal im nächsten Bild nachfassen. */
  function fokusSetzen(k) {
    if (!k) return;
    k.focus({ preventScroll: true, focusVisible: !perZeiger });
    if (document.activeElement !== k) requestAnimationFrame(() => { if (k.isConnected && fokusVerloren()) k.focus({ preventScroll: true, focusVisible: !perZeiger }); });
  }
  /** Was gerade bedient wurde: der fokussierte Knopf – oder (Safari fokussiert beim Tippen nicht) der eben angetippte. */
  function bedienterKnopf() {
    const a = document.activeElement;
    // ein Knopf im eben geschlossenen Dialog (z. B. „Abmelden“ im Info-Dialog) ist kein Ziel mehr – dann der hinterlegte
    if (a && a !== document.body && !(a instanceof HTMLDialogElement) && !a.closest("dialog:not([open])")) return a;
    return zuletztBedient && performance.now() - zuletztBedient.zeit < 2000 ? zuletztBedient.knopf : null;
  }
  /** Der bediente Knopf – oder, wurde die Gesprächsliste inzwischen neu gebaut, sein Gegenstück in der bedienten Liste. */
  function gegenstueck(knopf) {
    if (!knopf || knopf.isConnected) return knopf;
    const liste = el.schublade.open ? el.schubladeListe : el.seitenGespraeche;
    if (knopf.matches('[data-gespraeche="alle-loeschen"]')) return liste.querySelector('[data-gespraeche="alle-loeschen"]');
    const eintrag = knopf.closest("[data-gespraech]");
    const aktion = knopf.dataset.gespraechAktion;
    return eintrag && aktion ? liste.querySelector(`[data-gespraech="${CSS.escape(eintrag.dataset.gespraech)}"] [data-gespraech-aktion="${aktion}"]`) : null;
  }
  const sichtbarBedienbar = (k) => Boolean(k && k.isConnected && !k.closest("dialog:not([open]), [hidden]"));
  const zurueckAuf = (knopf) => { const k = gegenstueck(knopf); if (sichtbarBedienbar(k) && fokusVerloren()) fokusSetzen(k); };

  // ---------- Toasts ----------
  // Ist ein Dialog oder die Schublade offen, gehören Hinweise hinein: Alles außerhalb ist dann inert (Knöpfe wie „Ansehen“
  // gingen nicht, ein Tipp landete auf dem Element darunter). In der Schublade stehen sie unten (nicht über „Neues Gespräch“).
  const DIALOGE = [el.schublade, el.dialogFrage, el.dialogPatient, el.dialogInfo];
  function toastsNachVorn() {
    // ein Dialog, der gerade zugeht (.schliesst), zählt nicht mehr – sonst landete der Hinweis kurz darin und blendete
    // beim Zurückholen ein zweites Mal ein
    const offen = DIALOGE.filter((d) => d && d.open && !d.classList.contains("schliesst")).pop() || null;
    const ziel = offen || document.body;
    if (el.toasts.parentNode !== ziel) ziel.append(el.toasts);
  }
  for (const d of DIALOGE) if (d) d.addEventListener("close", () => { if (el.toasts.parentNode === d) toastsNachVorn(); });

  // ---------- Dialoge sanft schließen (v2.9) ----------
  // Ein Takt für alle Dialoge: Aufgehen 200 ms (style.css: dialog[open]), Zugehen 150 ms (Klasse .schliesst, danach close).
  // Esc, „Fertig / OK / Abbrechen“ (form method="dialog") und ein Tipp neben den Dialog laufen hier durch. Bei „Bewegung
  // reduzieren“ und in einem verdeckten Tab sofort zu (dort laufen keine Animationen). Folgt gleich ein anderer Dialog (eine
  // Rückfrage), bleibt es bei close(): Ein spät schließender Dialog gäbe den Fokus an seinen Auslöser zurück – mitten aus
  // der Rückfrage heraus.
  const DAUER_ZU = 150; // = --t-zu in style.css
  const schliessend = new WeakMap(); // Dialog → „jetzt fertig schließen“
  function dialogZu(d, wert = "") {
    if (!d || !d.open || schliessend.has(d)) return;
    if (WENIG_BEWEGUNG.matches || document.hidden) { d.close(wert); return; }
    let uhr = 0;
    const ende = (e) => { if (e.target === d) fertig(); };
    const fertig = () => {
      if (schliessend.get(d) !== fertig) return;
      schliessend.delete(d);
      clearTimeout(uhr);
      d.removeEventListener("animationend", ende);
      d.classList.remove("schliesst");
      if (d.open) d.close(wert);
    };
    schliessend.set(d, fertig);
    d.classList.add("schliesst");
    toastsNachVorn(); // Hinweise gehören ab jetzt nach draußen
    d.addEventListener("animationend", ende);
    uhr = setTimeout(fertig, DAUER_ZU + 150); // falls kein animationend kommt
  }
  /** Vor showModal: Geht der Dialog gerade noch zu, erst fertig schließen – sonst schlösse ihn die Animation gleich wieder. */
  function dialogAuf(d) {
    const f = schliessend.get(d);
    if (f) f();
    if (d.open) return;
    d.showModal();
    // Safari zeichnet um den ersten Knopf einen Ring, auch wenn der Dialog angetippt wurde – den gibt es nur mit Tastatur
    const a = document.activeElement;
    if (perZeiger && a && a !== d && d.contains(a) && !a.matches("input, textarea, select")) { a.blur(); a.focus({ preventScroll: true, focusVisible: false }); }
  }
  /** Cursor ins erste Feld eines Dialogs – außer jemand hat auf einem langsamen Gerät inzwischen schon ein anderes angetippt. */
  function feldStarten(feld) {
    setTimeout(() => { const a = document.activeElement; if (feld && !(a && a !== feld && a.form === feld.form && a.matches("input, textarea, select"))) feld.focus(); }, 50);
  }
  /** Esc schließt sanft – außer der Dialog hat Esc schon selbst behandelt (preventDefault). */
  function sanftSchliessen(d) {
    if (!d || d === el.schublade) return; // die Schublade hat ihr eigenes Zugehen (schubladeSchliessen)
    d.addEventListener("cancel", (e) => { if (e.defaultPrevented) return; e.preventDefault(); dialogZu(d, ""); });
  }
  for (const d of [el.dialogFrage, el.dialogPatient, el.dialogAkte, el.dialogInfo, el.einstellungen]) sanftSchliessen(d);
  const NUR_ANSEHEN = [el.dialogInfo, el.einstellungen]; // hier gibt man nichts ein: „Zurück“ (Wischen am iPhone) schließt sie mit
  /** Später gebaute Dialoge (Brain, Rundgang, „Als App“) bekommen dieselben Regeln: Esc sanft, Hinweise nach vorn. */
  function dialogAnmelden(d, { nurAnsehen = false } = {}) {
    DIALOGE.push(d);
    if (nurAnsehen) NUR_ANSEHEN.push(d);
    sanftSchliessen(d);
    d.addEventListener("close", () => { if (el.toasts.parentNode === d) toastsNachVorn(); });
  }
  // Knöpfe in form method="dialog" (Fertig, Verstanden, OK, Abbrechen): erst sanft zu, dann close mit ihrem Wert. Formulare
  // mit eigenem Absenden (Patient, Akte) rufen preventDefault – die bleiben unberührt.
  document.addEventListener("submit", (e) => {
    const f = e.target;
    if (e.defaultPrevented || !(f instanceof HTMLFormElement)) return;
    const methode = (e.submitter && e.submitter.getAttribute("formmethod")) || f.getAttribute("method") || "";
    if (methode.toLowerCase() !== "dialog") return;
    const d = f.closest("dialog");
    if (!d || !d.open || d === el.schublade) return;
    e.preventDefault();
    dialogZu(d, e.submitter && e.submitter.value != null ? e.submitter.value : "");
  });
  function toast(text, { art = "", dauer = 4000, aktion } = {}) {
    const t = document.createElement("div");
    t.className = `toast ${art}`;
    t.setAttribute("role", art === "fehler" ? "alert" : "status");
    const ic = art === "erfolg" ? "haken" : art === "fehler" || art === "warn" ? "warn" : "info";
    t.innerHTML = `<span class="toast-symbol">${symbol(ic)}</span><span class="toast-text">${esc(text)}</span>`;
    let uhr = null;
    const weg = () => { clearTimeout(uhr); if (t.classList.contains("weg")) return; t.style.animation = ""; t.classList.add("weg"); setTimeout(() => t.remove(), DAUER_ZU + 30); };
    // einmal eingeblendet = fertig (sonst blendete er beim Nach-vorn-Holen über einen Dialog noch einmal ein)
    t.addEventListener("animationend", () => { if (!t.classList.contains("weg")) t.style.animation = "none"; }, { once: true });
    if (aktion) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "knopf geist";
      b.textContent = aktion.text;
      let getan = false;
      b.addEventListener("click", () => { if (getan) return; getan = true; weg(); aktion.tun(); });
      t.append(b);
    }
    el.toasts.append(t);
    toastsNachVorn();
    while (el.toasts.children.length > 3) el.toasts.firstElementChild.remove();
    // „Rückgängig“ braucht Zeit (mindestens 6,5 s); „Ansehen“ ist nur eine Abkürzung – die Karte im Gespräch zeigt dasselbe,
    // also so kurz wie jede Meldung (v2.9: lag sonst lange über der nächsten Antwort)
    uhr = setTimeout(weg, aktion && aktion.text !== "Ansehen" ? Math.max(dauer, 6500) : dauer);
    t.addEventListener("pointerenter", () => clearTimeout(uhr));
    t.addEventListener("pointerleave", () => { clearTimeout(uhr); uhr = setTimeout(weg, 2500); });
  }

  // ---------- Rückfrage (immer nur eine offen) ----------
  // haken: optionales Häkchen (Vorgabe: an) – nach der Antwort steht der Zustand in el.frageHaken.checked
  let frageOffen = false;
  function frage(titel, text, { ja = "OK", nein = "Abbrechen", gefahr = false, haken = "", haken2 = "" } = {}) {
    if (frageOffen) return Promise.resolve(false);
    frageOffen = true;
    const ausloeser = bedienterKnopf();
    const ausSchublade = el.schublade.open || Boolean(ausloeser && el.schublade.contains(ausloeser));
    // nach Tippen/Klicken: Der Dialog soll sich den Knopf nicht merken – Safari gäbe ihm beim Schließen den Fokus sonst mit
    // Ring zurück (z. B. ☰ nach „Neues Gespräch“ mit „Bewegung reduzieren“); die Rückgabe unten setzt ihn ohne Ring
    if (perZeiger && ausloeser && document.activeElement === ausloeser && !ausloeser.matches("input, textarea, select")) ausloeser.blur();
    el.frageTitel.textContent = titel;
    el.frageText.textContent = text;
    el.frageJa.textContent = ja;
    el.frageNein.textContent = nein;
    el.frageJa.className = `knopf ${gefahr ? "gefahr" : "primaer"}`;
    el.frageHakenZeile.hidden = !haken;
    el.frageHakenText.textContent = haken;
    el.frageHaken.checked = true;
    // zweites Häkchen (z. B. „Brain-Wissen auch löschen“): bewusst nicht vorbelegt – nach der Antwort in el.frageHaken2.checked
    el.frageHaken2Zeile.hidden = !haken2;
    el.frageHaken2Text.textContent = haken2;
    el.frageHaken2.checked = false;
    el.dialogFrage.returnValue = "";
    return new Promise((ok) => {
      el.dialogFrage.addEventListener("close", () => {
        frageOffen = false;
        ok(el.dialogFrage.returnValue === "ja");
        // erst wenn der Aufrufer seinen Fokus gesetzt hat: Ging er verloren (Safari, oder der Knopf ist weg), zurück auf den
        // bedienten Knopf – kam die Rückfrage aus der inzwischen geschlossenen Schublade, auf ☰ bzw. in die Seitenleiste
        setTimeout(() => {
          if (!fokusVerloren()) return;
          const k = gegenstueck(ausloeser);
          if (sichtbarBedienbar(k) && !(perZeiger && k.matches("input, textarea"))) fokusSetzen(k); // Touch: keine Tastatur aufklappen
          else if (ausSchublade && !el.schublade.open) fokusNachSchublade();
        }, 0);
      }, { once: true });
      dialogAuf(el.dialogFrage);
    });
  }

  // ==========================================================
  // 2 API – Worker oder Demo
  // ==========================================================
  let zugang = speicher.lesen("lokal", "puls.zugang") || "";
  let zugangLag = zugang; // so stand er zuletzt wirklich auf dem Gerät (geraetAbgemeldet)
  function zugangMerken(code) {
    zugang = code;
    speicher.schreiben("lokal", "puls.zugang", code);
    zugangLag = speicher.lesen("lokal", "puls.zugang") || "";
  }
  let abmeldenLaeuft = false; // Abmelden wartet gerade auf Laufendes (siehe abmelden)
  class Abbruch extends Error {}
  // Grundregel: nie eine Worker-Anfrage ohne Code (außer /api/status und der Anmeldung mit eigenem Code). Der Worker
  // zählte sie als Fehlversuch. Ohne Code (abgemeldet) oder mit abgelehntem Code (401) gibt es Abbruch mit zugang: true.
  const ohneZugang = () => Object.assign(new Abbruch(), { zugang: true });
  /** Anfrage oder Antwortstrom ist abgerissen – so meldet Safari auch das Verlassen der Seite (siehe antwortHolen). */
  const netzFehler = (text) => Object.assign(new Error(text), { netz: true });
  const STATUS_TEXT = (s) =>
    s === 429 ? "Gerade zu viele Anfragen – bitte kurz warten und nochmal versuchen."
      : s === 413 ? "Das ist zu lang für einen Durchgang."
        : s === 404 ? "Nicht gefunden."
          : s >= 500 ? `Server-Fehler (${s}). Bitte nochmal versuchen.`
            : `Fehler ${s}.`;

  async function api(pfad, { methode = "GET", body, text, datei, dateiName = "", roh = false, code = zugang, zeit = 20000, signal = null } = {}) {
    if (modus.demo) {
      try { return await demoApi.anfrage(pfad, { methode, body, text, datei, dateiName }); }
      catch (e) { const f = new Error((e && e.message) || "Fehler im Demo-Modus."); f.status = e && e.status; throw f; }
    }
    if (!code) throw ohneZugang(); // z. B. eine Folgeanfrage, die erst nach dem Abmelden losgehen würde
    const headers = { "X-Puls-Zugang": code };
    let inhalt;
    if (text !== undefined) { headers["Content-Type"] = "text/plain"; inhalt = text; }
    else if (datei !== undefined) { headers["Content-Type"] = datei.type || "application/octet-stream"; headers["X-Datei-Name"] = encodeURIComponent(dateiName); inhalt = datei; } // v2.6 Befunde
    else if (body !== undefined) { headers["Content-Type"] = "application/json"; inhalt = JSON.stringify(body); }
    const abbruch = new AbortController();
    let uhr = setTimeout(() => abbruch.abort(), zeit);
    const stopp = () => abbruch.abort();
    if (signal) { if (signal.aborted) stopp(); else signal.addEventListener("abort", stopp, { once: true }); }
    /** Anfrage oder Antwort ist nicht durchgekommen: absichtlich abgebrochen, zu langsam oder kein Netz. */
    const gescheitert = (text) => {
      if (signal && signal.aborted) return new Abbruch(); // absichtlich (Aufnahme verworfen, abgemeldet)
      NETZ.gemeldet(false);
      return netzFehler(abbruch.signal.aborted ? "Der Server antwortet nicht (Zeitüberschreitung). Bitte nochmal versuchen." : text);
    };
    try {
      let r;
      try {
        r = await fetch(`${API}${pfad}`, { method: methode, headers, body: inhalt, cache: "no-store", signal: abbruch.signal });
      } catch {
        throw gescheitert(navigator.onLine === false ? "Kein Internet. Bitte Verbindung prüfen." : "Keine Verbindung zum Server. Bitte Internet prüfen.");
      }
      // v2.12: Auch der Inhalt der Antwort kann abreißen oder hängen bleiben (Funkloch nach den Kopfzeilen). Das ist ein
      // Netzfehler – nie eine leere Antwort: Sonst hieß es „nichts verstanden“, und die Aufnahme wäre gelöscht.
      clearTimeout(uhr);
      uhr = setTimeout(() => abbruch.abort(), Math.max(zeit, roh ? 300000 : 60000));
      const ABGERISSEN = "Die Verbindung ist mitten in der Antwort abgerissen. Bitte nochmal versuchen.";
      if (r.status === 401 && code === zugang) {
        NETZ.gemeldet(true);
        const grund = ZUGAENGE_AN ? await r.clone().json().then((d) => (d && /gesperrt|gemeinsame Code/.test(d.fehler || "") ? d.fehler : ""), () => "") : "";
        zugangVergessen();
        ichVergessen();
        // beim Abmelden nicht mittendrin die Zugangsseite zeigen – den Fehler nennt der Aufrufer („Nicht gespeichert …“)
        if (!abmeldenLaeuft) zugangZeigen("Der Zugangscode gilt nicht mehr. Bitte neu eingeben.", { grund });
        throw ohneZugang();
      }
      if (roh && r.ok) { // v2.6: Datei (Befund) statt JSON
        let blob;
        try { blob = await r.blob(); } catch { throw gescheitert(ABGERISSEN); }
        NETZ.gemeldet(true);
        return { blob };
      }
      let daten = null;
      if (r.status !== 204) {
        try { daten = await r.json(); } catch (e) {
          if (!(e instanceof SyntaxError)) throw gescheitert(ABGERISSEN);
          if (r.ok) { NETZ.gemeldet(true); throw Object.assign(new Error("Die Antwort kam unvollständig an. Bitte nochmal versuchen."), { status: 502 }); }
        }
      }
      NETZ.gemeldet(true);
      if (!r.ok) {
        const f = new Error((daten && daten.fehler) || STATUS_TEXT(r.status));
        f.status = r.status;
        f.daten = daten; // z. B. bei 409 der gespeicherte Stand
        throw f;
      }
      return daten;
    } finally {
      clearTimeout(uhr);
      if (signal) signal.removeEventListener("abort", stopp);
    }
  }

  /** Gespräch: Antwort live als NDJSON-Strom lesen und jedes Ereignis weiterreichen. */
  async function chatStrom(body, beiEreignis, signal) {
    if (modus.demo) {
      try { await demoApi.chatten(body, beiEreignis, { signal }); }
      catch (e) { if (signal && signal.aborted) throw new Abbruch(); throw new Error((e && e.message) || "Fehler im Demo-Modus."); }
      if (signal && signal.aborted) throw new Abbruch();
      return;
    }
    const code = zugang;
    if (!code) throw ohneZugang();
    const abbruch = new AbortController();
    const stopp = () => abbruch.abort();
    if (signal) signal.addEventListener("abort", stopp);
    let uhr = setTimeout(stopp, 90000); // ohne jedes Lebenszeichen nicht ewig warten
    let r;
    try {
      r = await fetch(`${API}/api/chat`, {
        method: "POST", headers: { "X-Puls-Zugang": code, "Content-Type": "application/json" },
        body: JSON.stringify(body), cache: "no-store", signal: abbruch.signal,
      });
    } catch {
      clearTimeout(uhr);
      if (signal) signal.removeEventListener("abort", stopp);
      if (signal && signal.aborted) throw new Abbruch();
      NETZ.gemeldet(false);
      if (abbruch.signal.aborted) throw netzFehler(`${MARKE.NAME} antwortet gerade nicht (Zeitüberschreitung). Bitte nochmal versuchen.`);
      if (navigator.onLine === false) throw netzFehler("Kein Internet. Bitte Verbindung prüfen.");
      throw netzFehler("Keine Verbindung zum Server. Bitte nochmal versuchen.");
    }
    NETZ.gemeldet(true);
    try {
      if (r.status === 401) {
        if (code === zugang) { zugangVergessen(); if (!abmeldenLaeuft) zugangZeigen("Der Zugangscode gilt nicht mehr. Bitte neu eingeben."); }
        throw ohneZugang();
      }
      if (!r.ok) {
        const d = await r.json().catch(() => null);
        const f = new Error((d && d.fehler) || STATUS_TEXT(r.status));
        f.status = r.status;
        throw f;
      }
      const leser = r.body.getReader();
      const dekodierer = new TextDecoder();
      const zeilen = K.zeilenLeser();
      let ende = false;
      const weiter = (liste) => { for (const e of liste) { if (e.t === "fertig" || e.t === "fehler") ende = true; beiEreignis(e); } };
      try {
        for (;;) {
          const { done, value } = await leser.read();
          clearTimeout(uhr);
          uhr = setTimeout(stopp, 120000);
          if (done) break;
          weiter(zeilen.schieben(dekodierer.decode(value, { stream: true })));
        }
        weiter(zeilen.ende());
      } catch {
        if (signal && signal.aborted) throw new Abbruch();
        throw netzFehler("Die Verbindung ist abgebrochen. Bitte nochmal versuchen.");
      }
      if (!ende) throw new Error("Die Antwort kam nicht vollständig an. Bitte nochmal versuchen.");
    } finally {
      clearTimeout(uhr);
      if (signal) signal.removeEventListener("abort", stopp);
    }
  }

  // ---------- Netz (v2.12) ----------
  /**
   * Ist der Server erreichbar? Gemeldet wird von jeder Anfrage und vom Browser (online/offline). Ist er weg, fragt NETZ in
   * wachsendem Abstand selbst nach (/api/status – ohne Zugangscode, zählt also nie als Fehlversuch). Wer etwas nachzuschicken
   * hat, hört auf beiWieder; die Anzeige hört auf beiAenderung.
   */
  const NETZ = (() => {
    const ABSTAND = [3, 6, 12, 25, 45, 60]; // Sekunden
    const z = { weg: navigator.onLine === false, bereit: true, versuch: 0, uhr: null, fragt: false, gefragt: 0 };
    const horcher = { aenderung: new Set(), wieder: new Set() };
    const rufen = (menge) => { for (const f of menge) { try { f(); } catch { /* Anzeige */ } } };
    function planen() {
      clearTimeout(z.uhr);
      if (!z.weg || modus.demo) return;
      z.uhr = setTimeout(nachfragen, ABSTAND[Math.min(z.versuch, ABSTAND.length - 1)] * 1000);
      z.versuch += 1;
    }
    async function nachfragen() {
      clearTimeout(z.uhr);
      if (z.fragt || modus.demo) return;
      if (navigator.onLine === false || document.hidden) { planen(); return; }
      z.fragt = true;
      z.gefragt = Date.now();
      let grund = "nicht-erreichbar";
      try { grund = await statusHolen(); } finally { z.fragt = false; }
      gemeldet(!grund, { bereit: grund !== "nicht-eingerichtet" });
    }
    /** ok: eine Anfrage kam durch · sonst: Netz weg (oder der Server nicht bereit) */
    function gemeldet(ok, { bereit = true } = {}) {
      if (modus.demo) return;
      const vorher = z.weg;
      z.weg = !ok;
      z.bereit = bereit;
      if (ok) { clearTimeout(z.uhr); z.versuch = 0; } else planen();
      if (vorher !== z.weg) rufen(horcher.aenderung);
      if (ok && vorher) rufen(horcher.wieder);
    }
    window.addEventListener("offline", () => gemeldet(false));
    const gleich = () => { z.versuch = 0; if (z.weg) nachfragen(); };
    window.addEventListener("online", gleich);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) gleich(); });
    // „WLAN verbunden, aber kein Internet“: Dann meldet der Browser die Rückkehr nicht. Wer Puls wieder in die Hand nimmt oder
    // das Netz wechselt, soll nicht bis zur nächsten Nachfrage warten.
    window.addEventListener("pointerdown", () => { if (z.weg && Date.now() - z.gefragt > 2500) gleich(); }, { capture: true, passive: true });
    if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener("change", gleich);
    return {
      get weg() { return !modus.demo && z.weg; }, get bereit() { return z.bereit; }, gemeldet, nachfragen,
      beiAenderung: (f) => { horcher.aenderung.add(f); }, beiWieder: (f) => { horcher.wieder.add(f); },
    };
  })();

  // ==========================================================
  // 3 Start, Zugang, Demo, Offline
  // ==========================================================
  // v2.9: Jede neue Seite blendet einmal kurz ein (200 ms, nur die Deckkraft) – auch Gespräch ↔ Notizen ↔ Brain und die
  // Unterseiten der Notizen. Was darin schon einmal gezeigt war (Nachrichten, Häkchen), blendet dabei nicht noch einmal ein
  // (beruhigen), und Karten tauchen nicht mehr einzeln auf: eine Bewegung je Seitenwechsel, nie zwei.
  let gezeigteAnsicht = "laden";
  function seiteEinblenden(knoten) {
    if (!knoten) return;
    knoten.classList.remove("einblenden");
    void knoten.offsetWidth; // gleiche Klasse noch einmal: Animation neu starten
    knoten.classList.add("einblenden");
    const fertig = (e) => { if (e.target !== knoten) return; knoten.classList.remove("einblenden"); knoten.removeEventListener("animationend", fertig); knoten.removeEventListener("animationcancel", fertig); };
    knoten.addEventListener("animationend", fertig);
    knoten.addEventListener("animationcancel", fertig);
  }
  /**
   * Was schon eingeblendet ist, soll beim Wiedererscheinen nicht noch einmal einblenden: CSS-Animationen starten bei jedem
   * hidden → sichtbar neu. Deshalb beim Verlassen einer Ansicht die Einblend-Klassen (auch das Zeichnen der Häkchen)
   * entfernen und Nachrichten, Modus-Pill und Statuszeile auf „gezeigt“ setzen.
   */
  function beruhigen(wurzel) {
    for (const k of wurzel.querySelectorAll(".einblenden, .zeichnet")) k.classList.remove("einblenden", "zeichnet");
    for (const k of wurzel.querySelectorAll(".nachricht, .modus-pill, .status-zeile")) k.style.animation = "none";
  }
  function ansichtZeigen(name) {
    const vorher = gezeigteAnsicht;
    gezeigteAnsicht = name;
    const ansichten = { laden: el.laden, zugang: el.zugang, offline: el.offline, chat: el.chat, notizen: el.notizen, brain: el.brain, hilfe: el.hilfe };
    for (const [n, knoten] of Object.entries(ansichten)) {
      if (n !== name) {
        if (!knoten.hidden) beruhigen(knoten);
        knoten.classList.remove("einblenden");
      }
      knoten.hidden = n !== name;
    }
    if (BRAIN && vorher === "brain" && name !== "brain") BRAIN.verstecken();
    const neu = ansichten[name];
    // Nur das erste Erscheinen nach dem Ladekreis blendet ein (v2.1 „ruhige Wechsel“, gemessen: jedes erneute Einblenden beim
    // schnellen Hin und Her wirkte wie Blinken). Danach steht eine Seite sofort da – und seit v2.9 kommt auch nichts mehr
    // hinterher (die Karten blenden nicht mehr einzeln ein): ein Wechsel ist genau eine ruhige Veränderung.
    if (vorher === "laden" && name !== "laden" && neu) seiteEinblenden(neu);
    const mitKopf = name === "chat" || name === "notizen" || name === "brain" || name === "hilfe";
    el.kopf.hidden = !mitKopf;
    el.app.classList.toggle("ohne-seite", !mitKopf);
    if (!mitKopf) schubladeSchliessen(true);
  }

  function zugangVergessen() {
    zugang = "";
    speicher.loeschen("lokal", "puls.zugang");
    ichVergessen();
  }

  function zugangZeigen(meldung = "", { grund = "" } = {}) {
    if (grund) meldung = grund; // v2.11: der Server nennt den Grund (Zugang gesperrt, gemeinsamer Code abgeschaltet)
    gestartet = false;
    ansichtZeigen("zugang");
    el.zugangEigener.hidden = !ZUGAENGE_AN; // v2.11-Prototyp
    el.zugangFehler.hidden = !meldung;
    el.zugangFehler.innerHTML = meldung ? `${symbol("warn")}<span>${esc(meldung)}</span>` : "";
    el.zugangCode.setAttribute("aria-invalid", meldung ? "true" : "false");
    setTimeout(() => el.zugangCode.focus(), 50);
    zugangWartendes();
  }
  /** v2.12: Galt der Code nicht mehr, bleibt Nichtgesendetes auf dem Gerät – das steht hier (nur die Anzahl, kein Inhalt). */
  async function zugangWartendes() {
    let n = 0;
    try {
      const offen = WARTE.ablage && !modus.demo && !verlauf.abgemeldet ? WARTE.ablage : await WS.oeffnen({ demo: false });
      const liste = await offen.alle();
      if (offen !== WARTE.ablage) offen.schliessen();
      n = liste.filter((e) => e.zustand !== "verworfen" && !(e.zustand === "laeuft" && !WS.lohntSich(e))).length;
    } catch { n = 0; }
    el.zugangWartet.hidden = !n;
    el.zugangWartet.innerHTML = n ? `${symbol("uhr")}<span>${n === 1 ? "1 Aufnahme wartet" : `${n} Aufnahmen warten`} auf diesem Gerät – nach dem Anmelden ${n === 1 ? "wird sie" : "werden sie"} gesendet.</span>` : "";
  }

  el.zugangZeigen.addEventListener("click", () => {
    const sichtbar = el.zugangCode.type === "text";
    el.zugangCode.type = sichtbar ? "password" : "text";
    el.zugangZeigen.setAttribute("aria-pressed", String(!sichtbar));
    el.zugangZeigen.setAttribute("aria-label", sichtbar ? "Code anzeigen" : "Code verbergen");
    el.zugangZeigen.innerHTML = symbol(sichtbar ? "auge" : "auge-zu");
  });

  el.zugangCode.addEventListener("input", () => {
    if (el.zugangCode.getAttribute("aria-invalid") === "true") { el.zugangCode.setAttribute("aria-invalid", "false"); el.zugangFehler.hidden = true; }
  });
  el.patientKuerzel.addEventListener("input", () => { el.patientKuerzel.removeAttribute("aria-invalid"); el.patientFehler.hidden = true; });

  el.zugangForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (abmeldenLaeuft) return; // erst fertig abmelden – sonst nähme das Abmelden den neuen Code gleich wieder mit
    const code = el.zugangCode.value.trim();
    if (!code) { zugangZeigen("Bitte den Zugangscode eingeben."); return; }
    el.zugangWeiter.disabled = true;
    el.zugangWeiter.innerHTML = '<span class="drehen"></span>Prüfe …';
    try {
      await api("/api/pruefen", { code });
      zugangMerken(code);
      el.zugangCode.value = "";
      neuAngemeldet = true;
      starten();
    } catch (f) {
      zugangZeigen(f.status === 401 ? (ZUGAENGE_AN && /gesperrt|gemeinsame Code/.test(f.message) ? f.message : "Der Zugangscode stimmt nicht.") : f.message);
    } finally {
      el.zugangWeiter.disabled = false;
      el.zugangWeiter.textContent = "Weiter";
    }
  });

  let neuAngemeldet = false; // eben den Code eingegeben (nicht: von selbst weiter angemeldet)

  const DEMO_TEXTE = {
    param: "Demo mit Beispieldaten und vorbereiteten Antworten (ohne KI) – nichts geht an einen Server.",
    "nicht-erreichbar": `Server nicht erreichbar – ${MARKE.NAME} läuft im Demo-Modus mit Beispieldaten und vorbereiteten Antworten.`,
    "nicht-eingerichtet": `Server noch nicht eingerichtet – ${MARKE.NAME} läuft im Demo-Modus mit Beispieldaten und vorbereiteten Antworten.`,
  };

  // v2.12 Sofort-Start: Was der Server zuletzt über sich gesagt hat (welche Funktionen, wo das Brain liegt), merkt sich
  // dieses Gerät – nur diese Schalter, nie Inhalte. Damit ist Puls ohne Wartezeit da, auch im Keller ohne Netz; der frische
  // Stand kommt im Hintergrund nach.
  const STAND = "puls.server-stand";
  function standMerken() {
    speicher.schreiben("lokal", STAND, JSON.stringify({ funktionen: serverFunktionen, brain: brainAufServer }));
  }
  function standLesen() {
    try {
      const d = JSON.parse(speicher.lesen("lokal", STAND) || "null");
      return d && Array.isArray(d.funktionen) ? { funktionen: d.funktionen.filter((f) => typeof f === "string"), brain: d.brain === true } : null;
    } catch { return null; }
  }

  async function statusHolen() {
    // leere apiUrl = dieselbe Adresse (lokaler Server); fehlt der Server, kommt ein Fehler → Demo-Modus
    const abbruch = new AbortController();
    const uhr = setTimeout(() => abbruch.abort(), 8000);
    try {
      const r = await fetch(`${API}/api/status`, { cache: "no-store", signal: abbruch.signal });
      if (!r.ok) return "nicht-erreichbar";
      const d = await r.json();
      serverFunktionen = Array.isArray(d.funktionen) ? d.funktionen.filter((f) => typeof f === "string") : [];
      brainAufServer = Boolean(d.brain && d.brain.speicher === "server");
      const bereit = typeof d.bereit === "boolean" ? d.bereit : Boolean(d.eingerichtet && d.eingerichtet.zugang && d.eingerichtet.supabase);
      if (!bereit) return "nicht-eingerichtet";
      standMerken();
      return "";
    } catch {
      return "nicht-erreichbar";
    } finally {
      clearTimeout(uhr);
    }
  }

  async function backendPruefen() {
    const grund = await statusHolen();
    if (grund !== "nicht-erreichbar") return grund;
    await warte(1500); // kurzer Aussetzer? einmal nachfragen
    return statusHolen();
  }

  function demoStarten(grund) {
    modus.demo = true;
    modus.grund = grund;
    demoApi = DEMO.erstelleApi();
    document.body.classList.add("demo");
    el.testBadge.innerHTML = '<span class="punkt"></span>Demo';
    el.testBadge.classList.add("akzent");
    el.seitenFussText.textContent = DEMO_TEXTE[grund] || DEMO_TEXTE.param;
    starten();
    if (grund !== "param") toast(DEMO_TEXTE[grund], { dauer: 6000 });
  }

  function offlineZeigen(grund = "nicht-erreichbar") {
    ansichtZeigen("offline");
    const offline = navigator.onLine === false;
    el.offlineTitel.textContent = offline ? "Kein Internet" : grund === "nicht-eingerichtet" ? `${MARKE.NAME} ist gerade nicht bereit` : "Server nicht erreichbar";
    el.offlineText.textContent = offline
      ? "Dein Gerät ist offline. Sobald das Internet wieder da ist, geht es hier weiter."
      : grund === "nicht-eingerichtet"
        ? "Auf dem Server fehlt gerade noch etwas. Versuch es bitte später noch einmal – gespeicherte Notizen bleiben erhalten."
        : `${MARKE.NAME} erreicht den Server gerade nicht. Versuch es gleich noch einmal – gespeicherte Notizen bleiben erhalten.`;
  }
  // „Demo ansehen“ ohne Seitenwechsel – geht auch ohne Internet, alles ist schon geladen
  const offlineDemo = el.offline.querySelector('a[href*="demo=1"]');
  if (offlineDemo) {
    offlineDemo.addEventListener("click", (e) => {
      e.preventDefault();
      history.replaceState(null, "", `${location.pathname}?demo=1#/`);
      demoStarten("param");
    });
  }
  el.offlineErneut.addEventListener("click", () => start());
  window.addEventListener("online", () => { if (!el.offline.hidden) start(); });

  // Scrollposition steuert die App (nach dem Neuladen sonst „Nochmal versuchen“ unter der Eingabezeile)
  try { if ("scrollRestoration" in history) history.scrollRestoration = "manual"; } catch { /* egal */ }

  // ---------- Brain nachladen (nur mit Schalter) ----------
  function dateiLaden(name) {
    return new Promise((ok, nein) => {
      const css = name.endsWith(".css");
      const k = document.createElement(css ? "link" : "script");
      if (css) { k.rel = "stylesheet"; k.href = `${name}?v=${encodeURIComponent(VERSION)}`; } else { k.src = `${name}?v=${encodeURIComponent(VERSION)}`; k.async = false; } // Reihenfolge der Skripte bleibt
      k.onload = () => ok();
      k.onerror = () => nein(new Error(name));
      document.head.append(k);
    });
  }
  let brainLaedt = null;
  /** Brain-Dateien einmal laden und die Ansicht anlegen. Ohne Schalter: nichts. Scheitert es, läuft Puls ohne Brain weiter. */
  function brainLaden() {
    if (!BRAIN_AN) return Promise.resolve(null);
    if (!brainLaedt) {
      brainLaedt = Promise.all(BRAIN_DATEIEN.map(dateiLaden)).then(() => {
        const app = {
          K, esc, symbol, toast, frage, ersetzen, fokusSetzen, neueId, version: VERSION, chat,
          demo: () => modus.demo, laptop: LAPTOP, wenigBewegung: WENIG_BEWEGUNG,
          el: { ansicht: el.brain, nachrichten: el.nachrichten, chipsLeiste: el.chipsLeiste, willkommen: el.willkommen },
          dialogAnmelden, dialogZu, dialogAuf,
          api,
          patienten: async () => chat.patienten || (await patientenLaden().then(() => chat.patienten, () => [])) || [],
          notizen: async () => ((await api("/api/notizen")) || {}).notizen || [],
          berichte: brainBerichte,
          adresseSetzen: (hash, { ersetzen: statt = false } = {}) => { if (jetzigerHash() !== hash) history[statt ? "replaceState" : "pushState"](null, "", hash); letzterHash = hash; },
          interviewStarten: (wahl) => BRAIN && BRAIN.gespraech.interviewStarten(wahl),
          beibringen: () => merkenStarten(),
          serverKannBrain: () => modus.demo || serverFunktionen.includes("brain"),
          brainServer: () => !modus.demo && brainAufServer, // gemeinsames Brain (Server) statt nur dieses Gerät
          senden, lokaleAntwort, nachrichtNeuZeichnen, gespraechMerken, modusSetzen, hakenZeichnen,
          nutzerNachricht: (text, art = "", g = chat.gespraech) => nachrichtHinzufuegen({ id: neueId(), rolle: "nutzer", text: String(text).trim(), art, lokal: true }, g),
          zumGespraech: () => { if (jetzigerHash() !== chatHash()) location.hash = chatHash(); },
          eingabeFokus: () => { if (!GROB) el.text.focus(); },
        };
        BRAIN = window.PulsBrainAnsicht.erstelle(app);
        BRAIN.gespraech = window.PulsBrainGespraech.erstelle(app, BRAIN);
        if (el.naviBrain) el.naviBrain.hidden = false;
        if (el.schubladeBrain) el.schubladeBrain.hidden = false;
        if (el.infoBrain) {
          el.infoBrain.hidden = false;
          const text = el.infoBrain.querySelector("span");
          if (text) text.textContent = BRAIN.gemeinsam()
            ? `Das Brain ist das gemeinsame Praxiswissen: Alle mit dem Zugangscode sehen und ändern dasselbe. Praxisfragen beantwortet ${MARKE.NAME} nur daraus – Patientendaten und Passwörter gehören nicht hinein.`
            : `Das Brain (Praxiswissen) liegt in der Demo nur in diesem Browser. Praxisfragen beantwortet ${MARKE.NAME} nur daraus.`;
        }
        return BRAIN;
      }).catch(() => {
        toast(`Das Brain ließ sich nicht laden – ${MARKE.NAME} läuft ohne weiter.`, { art: "warn", dauer: 6000 });
        return null;
      });
    }
    return brainLaedt;
  }
  /** Berichte aus den Gesprächen dieses Geräts (nur Art, Kürzel, Datum) – im Brain als geschützte Knoten. */
  async function brainBerichte() {
    const liste = [];
    for (const e of verlauf.eintraege) {
      let nachrichten = e.id === chat.gespraech.id ? chat.nachrichten : (verlauf.inhalte.get(e.id) || {}).nachrichten;
      if (!nachrichten) { try { nachrichten = await verlauf.ablage.laden(e.id); } catch { nachrichten = null; } }
      for (const k of VERLAUF.kartenVon(nachrichten || [])) {
        if (k && k.typ === "bericht" && k.bericht && k.id) liste.push({ id: k.id, titel: k.bericht.titel, kuerzel: k.bericht.kuerzel, erstellt_am: k.bericht.erstellt_am, gespraech: e.id });
      }
    }
    return liste;
  }

  let gestartet = false;
  let startLaeuft = null;
  /** App starten (nach Zugang oder im Demo-Modus): Gesprächsverlauf öffnen, Patienten laden, Adresse zeigen. */
  function starten() {
    if (startLaeuft) return startLaeuft;
    startLaeuft = (async () => {
      gestartet = false; // Navigation wartet, bis der Verlauf bereit ist
      ordnerZwischenspeicherLeeren();
      await brainLaden();
      if (BRAIN) BRAIN.bereit().then(() => { if (BRAIN) BRAIN.gespraech.startZeichnen(); }).catch(() => {});
      await verlaufStarten();
      await warteStarten(); // v2.12: was noch nicht angekommen ist (auch vom letzten Mal)
      gestartet = true;
      ichLaden(); // v2.11-Prototyp: „angemeldet als …“ (ohne Zugänge: nichts)
      const patienten = patientenLaden().catch(() => {});
      gruessen();
      const rundgang = EINFUEHRUNG.rundgangFaellig({ neuAngemeldet, gespraeche: verlauf.eintraege.length }); // vor dem Hinweis: In der iPhone-App wird daraus „Neu hier?“
      EINFUEHRUNG.hinweisZeichnen(); // vor dem ersten Bild: Er steht gleich da und schiebt später nichts weg
      await route();
      nachsenden({ sofort: true });
      standZeigen();
      if (rundgang) EINFUEHRUNG.rundgangZeigen();
      neuAngemeldet = false;
      patienten.then(v1EntwurfUebernehmen); // erst nach der Adresse: der alte Entwurf landet im gezeigten Gespräch
      AUFNAHME.rechtBeobachten((s) => { mikroGesperrt = s === "denied"; });
    })().finally(() => { startLaeuft = null; });
    return startLaeuft;
  }

  /** v2.7: Kam dieser Browser über die alte Adresse (Umzug, umzug.js), einmal sagen, wo Puls jetzt wohnt. */
  function umzugHinweis() {
    if (!speicher.lesen("lokal", "puls.umzug-hinweis")) return;
    speicher.loeschen("lokal", "puls.umzug-hinweis");
    toast(`${MARKE.NAME} hat eine neue Adresse: ${location.host}. Deine Gespräche und Einstellungen sind mitgekommen.`, { dauer: 9000 });
  }

  /**
   * v2.12: angemeldet und der Server ist bekannt → sofort da sein, ohne erst zu fragen. Ob der Server erreichbar ist, klärt
   * sich nebenher (NETZ zeigt es ruhig an). Liegt das Brain inzwischen woanders als gemerkt, startet Puls einmal frisch.
   */
  async function sofortStarten(stand) {
    serverFunktionen = stand.funktionen;
    brainAufServer = stand.brain;
    const frisch = backendPruefen();
    await starten();
    frisch.then((grund) => {
      if (modus.demo || !zugang) return;
      NETZ.gemeldet(!grund, { bereit: grund !== "nicht-eingerichtet" });
      if (!grund && brainAufServer !== stand.brain && allesRuhig()) starten();
    });
  }

  async function start() {
    ansichtZeigen("laden");
    umzugHinweis();
    if (DEMO_PARAM) return demoStarten("param");
    const stand = zugang ? standLesen() : null;
    if (stand) return sofortStarten(stand);
    const grund = await backendPruefen();
    // Auf der echten Adresse nie still in die Demo (die Offline-Seite bietet „Demo ansehen“ an); lokal und in Tests schon
    if ((grund === "nicht-erreichbar" || grund === "nicht-eingerichtet") && (zugang || PRODUKTION)) return offlineZeigen(grund);
    if (grund) return demoStarten(grund);
    if (zugang) return starten();
    zugangZeigen();
  }

  // Info-Dialog (Badge „Testversion“ / „Demo“)
  el.testBadge.addEventListener("click", () => {
    const demoPunkt = document.getElementById("info-demo");
    if (demoPunkt) demoPunkt.hidden = !modus.demo;
    el.infoTitel.textContent = modus.demo ? "Demo-Modus" : "Testversion";
    el.infoZuruecksetzen.hidden = !modus.demo;
    el.infoVerbinden.hidden = !modus.demo;
    el.infoAbmelden.hidden = modus.demo || !zugang;
    dialogAuf(el.dialogInfo);
  });
  // Rückfragen aus dem Info-Dialog: Der Dialog ist zu, wenn sie kommen – danach zurück aufs Badge, das ihn geöffnet hat
  const ausInfoDialog = () => { el.dialogInfo.close(); zuletztBedient = { knopf: el.testBadge, zeit: performance.now() }; };
  el.infoZuruecksetzen.addEventListener("click", async () => {
    ausInfoDialog();
    if (!(await frage("Beispieldaten zurücksetzen?", BRAIN ? "Alle Änderungen im Demo-Modus gehen verloren, auch die Demo-Gespräche und das Demo-Brain." : "Alle Änderungen im Demo-Modus gehen verloren, auch die Demo-Gespräche.", { ja: "Zurücksetzen", gefahr: true }))) return;
    demoApi.zuruecksetzen();
    await gespraecheLeeren(); // Demo-Gespräche verweisen sonst auf Notizen, die es nicht mehr gibt
    if (BRAIN) await BRAIN.zuruecksetzen().catch(() => {});
    ordnerZwischenspeicherLeeren();
    await patientenLaden().catch(() => {});
    if ((location.hash || "#/") !== "#/") location.hash = "#/";
    else route();
    toast("Beispieldaten sind zurückgesetzt.", { art: "erfolg" });
  });
  /** Demo verlassen und mit dem Server verbinden (Info-Dialog und Einstellungen) */
  function mitServerVerbinden() {
    history.replaceState(null, "", `${location.pathname}#/`); // ohne ?demo=1
    setTimeout(() => location.reload(), DOPPELT_MS); // ein zweiter Tipp aus Gewohnheit träfe auf der neuen Seite sonst „Weiter“
  }
  el.infoVerbinden.addEventListener("click", mitServerVerbinden);
  el.infoAbmelden.addEventListener("click", async () => {
    ausInfoDialog();
    await abmeldenFragen();
  });
  /** Rückfrage „Abmelden?“ mit den Häkchen „Gespräche/Brain auch löschen“ – aus dem Info-Dialog und aus den Einstellungen. */
  async function abmeldenFragen() {
    await listeAuffrischen(); // Entwürfe auch aus Gesprächen, die ein anderer Tab eben angelegt hat
    await verwaisteRetten(); // und Aufnahmen, deren Fenster mitten im Sprechen zuging
    const a = offeneAufnahmen().length;
    // Entwürfe, die gerade gespeichert werden, gehen nicht verloren: Abmelden wartet auf sie
    const speichert = [...new Set([chat.gespraech, ...verlauf.inhalte.values()])].flatMap((g) => entwuerfeVon(g)).filter(({ k }) => k.speichert).length;
    const e = Math.max(0, gesamtEntwuerfe() - speichert);
    const notiz = ordner.geaendert; // Notiz im Notizordner bearbeitet, aber nicht gespeichert
    const notizSpeichert = notiz && ordner.beschaeftigt;
    const text = [
      "Der Zugangscode wird auf diesem Gerät gelöscht.",
      notizSpeichert ? `Deine Änderungen an der Notiz werden gerade gespeichert – ${MARKE.NAME} wartet noch darauf.`
        : notiz ? "Deine Änderungen an der Notiz sind noch nicht gespeichert und gehen verloren." : "",
      a === 1 ? "Eine Aufnahme ist noch nicht gesendet und geht verloren." : a > 1 ? `${a} Aufnahmen sind noch nicht gesendet und gehen verloren.` : "",
      speichert === 1 ? `Ein Entwurf wird gerade gespeichert – ${MARKE.NAME} wartet noch darauf.` : speichert > 1 ? `${speichert} Entwürfe werden gerade gespeichert – ${MARKE.NAME} wartet noch darauf.` : "",
      e === 1 ? "In den Gesprächen ist ein Entwurf noch nicht gespeichert." : e > 1 ? `In den Gesprächen sind ${e} Entwürfe noch nicht gespeichert.` : "",
      BRAIN && BRAIN.ungespeichert() ? "Deine Änderung im Brain ist noch nicht gespeichert und geht verloren." : "",
    ].filter(Boolean).join(" ");
    // Brain: liegt es nur auf diesem Gerät, gibt es ein eigenes Häkchen (bewusst nicht vorbelegt). Das gemeinsame Brain gehört
    // der Praxis – beim Abmelden bleibt es, wo es ist, und hier liegt nichts, was zu löschen wäre
    const brainHier = Boolean(BRAIN && !BRAIN.gemeinsam());
    if (!(await frage("Abmelden?", text, { ja: "Abmelden", gefahr: Boolean(a || e || (notiz && !notizSpeichert) || (BRAIN && BRAIN.ungespeichert())), haken: "Gespräche auf diesem Gerät auch löschen", haken2: brainHier ? "Brain-Wissen auf diesem Gerät auch löschen" : "" }))) return;
    await abmelden({ loeschen: el.frageHaken.checked, brainLoeschen: brainHier && el.frageHaken2.checked });
  }

  // ---------- Einstellungen (v2.4): Darstellung, Transparenz, Konto und Gerät ----------
  // Nur Bestehendes erreichbar machen: Hell/Dunkel/System und Glas über darstellung.js (gespeichert nur im Browser), „Alle
  // Gespräche löschen“ und „Abmelden“ mit denselben Rückfragen wie in der Gesprächsliste bzw. im Info-Dialog.
  const DARSTELLUNG = window.PulsDarstellung || null;
  const SYSTEM_DECKEND = window.matchMedia("(prefers-reduced-transparency: reduce), (prefers-reduced-motion: reduce)");
  let einstellungenOeffner = null;
  function einstellungenFuellen() {
    const w = DARSTELLUNG ? DARSTELLUNG.wahl() : { thema: "system", glas: true };
    for (const r of el.einstellungen.querySelectorAll('input[name="thema"]')) r.checked = r.value === w.thema;
    el.einstellungenGlas.checked = w.glas;
    el.einstellungenGlasSystem.hidden = !SYSTEM_DECKEND.matches;
    const neu = HUELLE.neueFassung();
    el.einstellungenVersion.textContent = `${MARKE.NAME} ${VERSION}${modus.demo ? " · Demo" : ""}${neu ? ". Eine neue Version ist da." : ""}`;
    el.einstellungenJetztLaden.hidden = !neu;
    const alsApp = EINFUEHRUNG.appStand();
    el.einstellungenAppText.textContent = alsApp.text;
    el.einstellungenApp.hidden = !alsApp.knopf;
    el.einstellungenAlleLoeschen.disabled = !verlauf.eintraege.length;
    el.einstellungenAbmelden.hidden = modus.demo || !zugang;
    el.einstellungenVerbinden.hidden = !modus.demo;
    el.einstellungenAbmeldenText.textContent = modus.demo ? "Demo-Modus – kein Zugangscode gespeichert." : zugang ? "Der Zugangscode ist auf diesem Gerät gespeichert." : "Nicht angemeldet.";
    if (zugaengeHier() && ich) {
      el.einstellungenAbmeldenText.textContent = ich.person ? `Angemeldet als ${ich.person.name} (${ROLLE_TEXT[ich.person.rolle] || "Team"}). Dein Code ist auf diesem Gerät gespeichert.` : "Angemeldet mit dem gemeinsamen Code der Praxis.";
    }
    el.kontoFolgt.hidden = zugaengeHier();
    zugaengeZeichnen();
  }
  function einstellungenOeffnen(knopf) {
    einstellungenOeffner = knopf;
    einstellungenFuellen();
    dialogAuf(el.einstellungen);
    if (zugaengeHier()) ichLaden().then(zugaengeLaden); // frisch: gesperrt? neuer Inhaber? – zeichnet nur, was sich ändert
  }
  /** Rückfragen aus den Einstellungen: erst zu, danach zurück auf den Knopf, der sie geöffnet hat */
  const ausEinstellungen = () => { el.einstellungen.close(); zuletztBedient = { knopf: einstellungenOeffner, zeit: performance.now() }; };
  el.seiteEinstellungen.addEventListener("click", () => einstellungenOeffnen(el.seiteEinstellungen));
  el.schubladeEinstellungen.addEventListener("click", () => einstellungenOeffnen(el.schubladeEinstellungen));
  el.einstellungen.addEventListener("change", (e) => {
    const f = e.target;
    if (!DARSTELLUNG || !(f instanceof HTMLInputElement)) return;
    if (f.dataset.einstellung === "thema" && f.checked) DARSTELLUNG.setzen({ thema: f.value });
    if (f.dataset.einstellung === "glas") DARSTELLUNG.setzen({ glas: f.checked });
  });
  window.addEventListener("puls:darstellung", () => { if (el.einstellungen.open) einstellungenFuellen(); }); // anderer Tab, System
  if (SYSTEM_DECKEND.addEventListener) SYSTEM_DECKEND.addEventListener("change", () => { el.einstellungenGlasSystem.hidden = !SYSTEM_DECKEND.matches; });
  el.einstellungenAlleLoeschen.addEventListener("click", () => { ausEinstellungen(); alleGespraecheLoeschenFragen(einstellungenOeffner); });
  el.einstellungenAbmelden.addEventListener("click", async () => { ausEinstellungen(); await abmeldenFragen(); });
  el.einstellungenVerbinden.addEventListener("click", mitServerVerbinden);
  // Rundgang und „Als App“: Danach geht es auf der Seite weiter, nicht im Menü – die Schublade darunter geht mit zu. Der
  // Fokus kommt nach dem Schließen auf den Menü-Knopf (sein alter Platz, der Knopf in der Schublade, ist dann weg).
  const ausMenue = (zeigen) => {
    const ausSchublade = el.schublade.open;
    ausEinstellungen(); schubladeSchliessen();
    const d = zeigen();
    if (ausSchublade && d) d.addEventListener("close", () => { if (fokusVerloren()) fokusSetzen(el.kopfMenue); }, { once: true });
  };
  el.einstellungenRundgang.addEventListener("click", () => ausMenue(EINFUEHRUNG.rundgangZeigen));
  el.einstellungenApp.addEventListener("click", () => ausMenue(EINFUEHRUNG.appZeigen));
  el.einstellungenFragen.addEventListener("click", () => { dialogZu(el.einstellungen); schubladeSchliessen(); location.hash = "#/hilfe"; });
  el.einstellungenJetztLaden.addEventListener("click", () => HUELLE.jetztLaden());

  // ---------- v2.11-Prototyp: eigene Zugänge pro Person (config.js `zugaenge: true`; live aus) ----------
  // Jede Person meldet sich mit ihrem eigenen Code an (die Zugangsseite bleibt dieselbe: ein Feld). Puls zeigt „angemeldet
  // als …“; Notizen und Brain merken sich, wer es war. Der Inhaber legt Zugänge an, sperrt sie, gibt neue Codes aus – den Code
  // sieht man genau einmal. Vor dem ersten Zugang darf das der gemeinsame Code (Ersteinrichtung), danach nur der Inhaber.
  const ROLLE_TEXT = { inhaber: "Inhaber", team: "Team" };
  const zugaengeHier = () => ZUGAENGE_AN && !modus.demo && Boolean(zugang);
  function ichVergessen() {
    ich = null; zugaengeStand = null; neuerCode = null;
    angemeldetZeigen();
  }
  function angemeldetZeigen() {
    const p = ich && ich.person;
    const html = !zugaengeHier() || !ich ? "" : p ? `Angemeldet als <strong>${esc(p.name)}</strong>` : "Angemeldet mit dem gemeinsamen Code";
    for (const x of [el.seitenAngemeldet, el.schubladeAngemeldet]) {
      if (x.innerHTML !== html) x.innerHTML = html;
      x.hidden = !html;
    }
  }
  async function ichLaden() {
    if (!zugaengeHier()) { ichVergessen(); return; }
    try { ich = await api("/api/ich"); } catch { return; } // nur eine Anzeige – beim nächsten Öffnen wieder
    angemeldetZeigen();
    if (el.einstellungen.open) einstellungenFuellen();
  }
  async function zugaengeLaden() {
    if (!zugaengeHier() || !ich || !ich.darfVerwalten) return;
    try { zugaengeStand = (await api("/api/zugaenge")).zugaenge || []; } catch { return; }
    if (el.einstellungen.open) zugaengeZeichnen();
  }
  function zugangZeileInnen(z) {
    const selbst = Boolean(ich && ich.person && ich.person.id === z.id);
    // die eigene Zeile: man ist gerade angemeldet (auch über „Hier als … anmelden“, das keine Anmeldezeit schreibt)
    const stand = z.gesperrt ? "gesperrt" : selbst ? "jetzt angemeldet" : z.letzte_anmeldung ? `zuletzt angemeldet ${K.wann(z.letzte_anmeldung).replace(/^(Heute|Gestern)\b/, (w) => w.toLowerCase())}` : "noch nie angemeldet";
    const knoepfe = z.gesperrt
      ? `<button class="knopf sekundaer klein" type="button" data-zugang="entsperren" data-id="${esc(z.id)}">Entsperren</button>`
      : `<button class="knopf leise klein" type="button" data-zugang="neuer-code" data-id="${esc(z.id)}">Neuer Code</button>${selbst ? "" : `<button class="knopf sekundaer klein" type="button" data-zugang="sperren" data-id="${esc(z.id)}">Sperren</button>`}`;
    return `<span class="zugang-zeile-text"><strong>${esc(z.name)}${selbst ? " (du)" : ""}</strong><span>${ROLLE_TEXT[z.rolle] || "Team"} · ${esc(stand)}</span></span><span class="zugang-zeile-knoepfe">${knoepfe}</span>`;
  }
  function zugaengeZeichnen() {
    const verwalten = zugaengeHier() && Boolean(ich && ich.darfVerwalten);
    el.einstZugaenge.hidden = !(verwalten || neuerCode);
    if (el.einstZugaenge.hidden) return;
    const erst = Boolean(ich && ich.ersteinrichtung);
    const hinweis = !verwalten ? "Melde dich mit dem neuen Code an, um weitere Zugänge anzulegen."
      : erst ? "Noch hat niemand einen eigenen Zugang. Leg zuerst den Zugang für den Inhaber an – danach verwaltet nur er die Zugänge."
        : `Jede Person bekommt einen eigenen Code. Notizen und Brain-Änderungen zeigen dann, wer es war.${ich.gemeinsamAn ? " Der gemeinsame Code gilt weiter." : ""}`;
    if (el.zugaengeHinweis.textContent !== hinweis) el.zugaengeHinweis.textContent = hinweis;
    el.zugangAnlegen.hidden = !verwalten;
    el.zugangRolle.hidden = erst;
    const knopf = `${symbol("neu")}${erst ? "Inhaber-Zugang anlegen" : "Zugang anlegen"}`;
    if (el.zugangAnlegenKnopf.innerHTML !== knopf) el.zugangAnlegenKnopf.innerHTML = knopf;
    // Liste an Ort und Stelle: bestehende Zeilen tauschen nur ihren Inhalt (kein neues Einblenden), neue kommen weich dazu
    const liste = verwalten ? zugaengeStand || [] : [];
    const da = new Map([...el.zugaengeListe.children].map((li) => [li.dataset.id, li]));
    liste.forEach((z, i) => {
      let li = da.get(z.id);
      if (!li) { li = document.createElement("li"); li.dataset.id = z.id; }
      da.delete(z.id);
      li.className = `zugang-zeile${z.gesperrt ? " gesperrt" : ""}`;
      const innen = zugangZeileInnen(z);
      if (li.innerHTML !== innen) li.innerHTML = innen;
      if (el.zugaengeListe.children[i] !== li) el.zugaengeListe.insertBefore(li, el.zugaengeListe.children[i] || null);
    });
    for (const li of da.values()) li.remove();
    el.zugaengeListe.hidden = !liste.length;
    // der neue Code: nur jetzt sichtbar
    el.zugangNeu.hidden = !neuerCode;
    if (neuerCode) {
      const html = `<p>Code für <strong>${esc(neuerCode.name)}</strong> – nur jetzt sichtbar:</p><div class="zugang-code" id="zugang-code-neu">${esc(neuerCode.code)}</div>
        <p>Gib ihn ${esc(neuerCode.name)} persönlich. Wer ihn eintippt, ist in ${esc(MARKE.NAME)} „${esc(neuerCode.name)}“.</p>
        <div class="zugang-zeile-knoepfe"><button class="knopf leise klein" type="button" data-zugang="kopieren">${symbol("kopieren")}Kopieren</button>${neuerCode.ersteinrichtung ? `<button class="knopf sekundaer klein" type="button" data-zugang="als-anmelden">Hier als ${esc(neuerCode.name)} anmelden</button>` : ""}<button class="knopf primaer klein" type="button" data-zugang="erledigt">Erledigt</button></div>`;
      if (el.zugangNeu.dataset.code !== neuerCode.code) { el.zugangNeu.innerHTML = html; el.zugangNeu.dataset.code = neuerCode.code; }
    } else delete el.zugangNeu.dataset.code;
  }
  function zugangFehler(text) {
    el.zugangAnlegenFehler.hidden = !text;
    el.zugangAnlegenFehler.innerHTML = text ? `${symbol("warn")}<span>${esc(text)}</span>` : "";
    el.zugangName.setAttribute("aria-invalid", text ? "true" : "false");
  }
  let zugangBeschaeftigt = false;
  async function zugangAktion(was, knopf) {
    if (zugangBeschaeftigt) return;
    const id = knopf && knopf.dataset.id;
    const z = id && (zugaengeStand || []).find((x) => x.id === id);
    if (was === "kopieren") {
      try { await navigator.clipboard.writeText(neuerCode.code.replace(/\s/g, "")); toast("Code kopiert.", { art: "erfolg" }); }
      catch { toast("Kopieren ging nicht – bitte den Code abschreiben.", { art: "warn" }); }
      return;
    }
    if (was === "erledigt") { neuerCode = null; zugaengeZeichnen(); fokusSetzen(el.zugangName.closest("[hidden]") ? el.zugaengeHinweis : el.zugangName); return; }
    if (was === "als-anmelden") {
      zugangMerken(neuerCode.code.replace(/\s/g, ""));
      neuerCode = null;
      await ichLaden();
      await zugaengeLaden();
      zugaengeZeichnen();
      toast(`Du bist jetzt als ${ich && ich.person ? ich.person.name : "Inhaber"} angemeldet.`, { art: "erfolg" });
      return;
    }
    zugangBeschaeftigt = true;
    if (knopf) knopf.disabled = true;
    try {
      if (was === "anlegen") {
        const name = el.zugangName.value.replace(/\s+/g, " ").trim();
        if (name.length < 2) { zugangFehler("Bitte einen Namen eingeben (mindestens 2 Zeichen)."); el.zugangName.focus(); return; }
        const rolle = (el.zugangRolle.querySelector("input:checked") || {}).value || "team";
        const erst = Boolean(ich && ich.ersteinrichtung);
        let d;
        try { d = await api("/api/zugaenge", { methode: "POST", body: { name, rolle } }); }
        catch (f) { zugangFehler(f.message); el.zugangName.focus(); return; }
        zugangFehler("");
        el.zugangName.value = "";
        neuerCode = { name: d.zugang.name, code: d.code, ersteinrichtung: erst };
        zugaengeStand = [...(zugaengeStand || []), d.zugang];
        if (erst) await ichLaden(); // ab jetzt verwaltet nur noch der Inhaber
        zugaengeZeichnen();
        fokusSetzen(el.zugangNeu.querySelector("[data-zugang='kopieren']"));
        return;
      }
      if (!z) return;
      const body = was === "neuer-code" ? { neuerCode: true } : { gesperrt: was === "sperren" };
      let d;
      try { d = await api(`/api/zugaenge/${encodeURIComponent(id)}`, { methode: "PATCH", body }); }
      catch (f) { toast(f.message, { art: "fehler" }); return; }
      zugaengeStand = (zugaengeStand || []).map((x) => (x.id === id ? d.zugang : x));
      if (d.code) neuerCode = { name: d.zugang.name, code: d.code, ersteinrichtung: false };
      zugaengeZeichnen();
      if (d.code) fokusSetzen(el.zugangNeu.querySelector("[data-zugang='kopieren']"));
      else {
        toast(was === "sperren" ? `${d.zugang.name} ist gesperrt. Der Code gilt ab sofort nicht mehr.` : `${d.zugang.name} kann sich wieder anmelden.`, { art: "erfolg" });
        const neu = el.zugaengeListe.querySelector(`[data-id="${CSS.escape(id)}"] [data-zugang]`);
        if (neu) fokusSetzen(neu);
      }
    } finally {
      zugangBeschaeftigt = false;
      if (knopf && knopf.isConnected) knopf.disabled = false;
    }
  }
  el.einstZugaenge.addEventListener("click", (e) => {
    const k = e.target.closest("[data-zugang]");
    if (k) zugangAktion(k.dataset.zugang, k);
  });
  // Enter im Namensfeld legt an – und schickt nicht das Einstellungs-Formular ab (das würde den Dialog schließen)
  el.zugangName.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    zugangAktion("anlegen", el.zugangAnlegenKnopf);
  });
  el.zugangName.addEventListener("input", () => { if (!el.zugangAnlegenFehler.hidden) zugangFehler(""); });
  // Fokus-Falle: Tab läuft im Dialog im Kreis (vom letzten Bedienelement zurück zum ersten, Shift+Tab umgekehrt). Der Dialog
  // führt Tab selbst – so erreicht Tab auch in Safari die Knöpfe (Safari springt sonst nur zwischen Feldern) und läuft nie
  // in die Browserleiste. Von einer Optionsgruppe zählt nur die gewählte Option (Pfeiltasten wechseln darin).
  el.einstellungen.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
    const ziele = [...el.einstellungen.querySelectorAll("button, input, a[href], [tabindex]:not([tabindex='-1'])")]
      .filter((k) => !k.disabled && !k.closest("[hidden]") && k.getClientRects().length && !(k.type === "radio" && !k.checked));
    if (!ziele.length) return;
    const i = ziele.indexOf(document.activeElement);
    const n = e.shiftKey ? (i <= 0 ? ziele.length - 1 : i - 1) : (i < 0 || i === ziele.length - 1 ? 0 : i + 1);
    e.preventDefault();
    perZeiger = false;
    fokusSetzen(ziele[n]);
  });
  el.einstellungen.addEventListener("close", () => {
    // Safari fokussiert Knöpfe beim Tippen nicht: dann liegt der Fokus nach dem Schließen auf body – zurück auf den Öffner
    if (fokusVerloren() && sichtbarBedienbar(einstellungenOeffner)) fokusSetzen(einstellungenOeffner);
  });

  /** Text unter dem Ladekreis (leer = keiner); der Ladekreis sagt dasselbe für Screenreader. */
  function ladenText(t) {
    el.ladenText.textContent = t;
    el.ladenText.hidden = !t;
    el.ladenDrehen.setAttribute("aria-label", t || `${MARKE.NAME} startet`);
    el.laden.setAttribute("aria-busy", t ? "false" : "true"); // mit Text: Hilfstechnik soll ihn sagen, nicht zurückhalten
  }

  /**
   * Abmelden in fester Reihenfolge – was danach noch zurückkommt, findet weder Sitzung noch Code:
   * 1. Code sofort vom Gerät löschen (schließt jemand den Tab während des Wartens, ist das Gerät trotzdem abgemeldet);
   *    nichts mehr bedienbar, nichts Neues mehr starten; Hinweise der alten Sitzung weg (außer Fehlern – sonst bliebe z. B.
   *    „Rückgängig“ bedienbar, die Hinweise liegen außerhalb von #app); Aufnahme verwerfen, laufende Antwort abbrechen
   * 2. v2.12: Warteschlange IMMER und sofort löschen (echt und Demo) – nicht gesendete Aufnahmen bleiben nie auf dem Gerät.
   *    Häkchen: Gespräche SOFORT löschen – geht der Tab während des Wartens zu, bleibt trotzdem nichts auf dem Gerät
   *    (was danach noch fertig wird, gehört zu keiner Sitzung mehr; eine Notiz entsteht auf dem Server trotzdem)
   * 3. warten, bis Laufendes fertig ist: das Ende der Antwort („Abgebrochen.“), ein Entwurf (auch einer, der erst auf einen
   *    anderen Tab warten musste – die Frist gilt je Anfrage), eine Notiz-Änderung – sonst stünde später „… neu geladen“
   *    da bzw. böte die Karte ein zweites Speichern an (doppelte Notiz)
   * 4. Erfolgshinweise aus der Wartezeit weg („Gespeichert bei … Ansehen“) – Fehler und Warnungen bleiben stehen
   * 5. leeres Gespräch zeigen, dann erst die Sitzung beenden – so gehört auch dieses zu keiner Sitzung mehr
   * 6. Reste im Tab leeren: Notizordner (Zwischenspeicher, Suche, Ansicht), getippter Text, Adresse
   * 7. Code auch im Tab vergessen, Zugangsseite
   */
  async function abmelden({ loeschen = false, brainLoeschen = false } = {}) {
    if (abmeldenLaeuft) return;
    abmeldenLaeuft = true;
    speicher.loeschen("lokal", "puls.zugang"); // laufende Anfragen behalten den Code (zugang) bis Schritt 7
    gestartet = false;
    el.app.inert = true;
    for (const t of [...el.toasts.children]) if (!t.classList.contains("fehler")) t.remove(); // z. B. „Aufnahme verworfen. Rückgängig“
    // dauert es (Speichern läuft noch), sagen, worauf gewartet wird – auch Screenreadern: Sonst ist nichts mehr zu sehen,
    // #app muss dann nicht mehr inert sein (der Text darin wäre es mit), der Text bekommt den Fokus
    const ladekreis = setTimeout(() => {
      ladenText(`Abmelden … ${MARKE.NAME} speichert noch, was gerade läuft.`);
      ansichtZeigen("laden");
      el.app.inert = false;
      el.ladenText.focus({ preventScroll: true });
    }, 150);
    try {
      if (aufnahme.phase !== "bereit") aufnahme.abbrechen();
      if (chat.laeuft) chat.laeuft.abbruch.abort();
      nebenbeiAbbrechen();
      await warteLeeren();
      await WS.resteLoeschen({ demo: true });
      if (loeschen) {
        await gespraecheLeeren();
        // „auf diesem Gerät“ heißt alle: auch die getrennt gespeicherten Demo-Gespräche (die Demo-Beispieldaten bleiben)
        await VERLAUF.resteLoeschen({ demo: true });
        for (const k of ["puls.demo.gespraech.v2", "puls.demo.gespraeche.notfall", "puls.entwurf.demo"]) speicher.loeschen("sitzung", k);
        speicher.schreiben("lokal", "puls.demo.gespraeche.geleert-am", String(Date.now()));
        const demoKanal = VERLAUF.kanal("puls-demo-gespraeche", () => {}); // offene Demo-Tabs: alles gelöscht
        demoKanal.senden({ art: "geleert" });
        setTimeout(() => demoKanal.schliessen(), 500);
        EINFUEHRUNG.anbieten(); // das Gerät bekommt vielleicht jemand anderes: den Rundgang anbieten
      }
      // Brain: Ablage schließen; mit Häkchen das Brain-Wissen dieses Geräts sofort löschen (echt und Demo)
      if (BRAIN && !(await BRAIN.abmelden({ loeschen: brainLoeschen })) && brainLoeschen) toast(`Das Brain ließ sich nicht vollständig löschen – ${MARKE.NAME} holt es beim nächsten Start nach.`, { art: "fehler", dauer: 8000 });
      // höchstens so lange wie eine Anfrage – ab Beginn bzw. ab dem Losschicken eines Entwurfs (speichernBis)
      const beginn = Date.now();
      const frist = () => Math.max(beginn + 20000, speichernBis);
      while (laufend.size && Date.now() < frist()) await Promise.race([Promise.allSettled([...laufend]), warte(Math.max(0, frist() - Date.now()))]);
      for (const t of [...el.toasts.children]) if (t.classList.contains("erfolg")) t.remove(); // z. B. „Gespeichert bei … Ansehen“
      neuesLeeresZeigen(); // bestätigt auch vorläufige Netzfehler – solange die Sitzung noch gilt
      if (!loeschen) await wartendesZuruecknehmen(); // in behaltenen Gesprächen: Der Nächste schickt nichts ungefragt für mich ab
    } catch { /* trotzdem abmelden */ }
    verlauf.abgemeldet = true; // ab hier wird nichts mehr gespeichert oder geparkt – bis zum nächsten Anmelden
    verlauf.sitzung += 1;
    ordnerLeeren();
    el.text.value = "";
    autoHoehe(el.text);
    if (jetzigerHash() !== "#/") history.replaceState(null, "", "#/");
    letzterHash = "#/";
    clearTimeout(ladekreis);
    ladenText("");
    el.app.inert = false;
    abmeldenLaeuft = false;
    eingabeAktualisieren();
    zugangVergessen();
    zugangZeigen();
  }

  // ==========================================================
  // 4 Navigation: #/ = neues Gespräch · #/gespraech/<id> = gespeichertes Gespräch · #/notizen … · #/brain … · #/hilfe
  //   In der Adresse steht nur die ID – nie ein Gesprächsinhalt.
  // ==========================================================
  let letzterHash = location.hash || "#/";
  let routeLaeuft = false;
  const jetzigerHash = () => location.hash || "#/";
  /** Notizordner, Brain oder Hilfe: Bereiche neben dem Gespräch – dort bleibt die Adresse, wenn sich das offene Gespräch ändert. */
  const nebenGespraech = () => /^#\/(notizen|brain|hilfe)/.test(jetzigerHash());
  const GESPRAECH_ADRESSE = /^#\/gespraech\/([0-9A-Za-z-]{8,64})$/;

  /** Bereich umschalten (Gespräch ↔ Notizen) – erst, wenn der neue Inhalt bereitsteht: kein leerer Zwischenzustand. */
  function bereichZeigen(notizen) {
    const bereich = notizen === "brain" || notizen === "hilfe" ? notizen : notizen ? "notizen" : "chat";
    ansichtZeigen(bereich);
    for (const a of document.querySelectorAll(".navi a")) {
      if (a.dataset.navi === bereich) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    el.kopfWechsel.setAttribute("href", notizen ? chatHash() : "#/notizen");
    el.kopfWechsel.setAttribute("aria-label", notizen ? "Gespräch" : "Notizen"); // unter 440 px nur das Symbol
    ersetzen(el.kopfWechsel, notizen ? `${symbol("chat")}<span class="beschriftung">Gespräch</span>` : `${symbol("notizen")}<span class="beschriftung">Notizen</span>`);
  }

  /** Notiz mit ungespeicherten Änderungen verlassen? true = ja („Verwerfen“ oder nichts geändert), false = „Weiter bearbeiten“. */
  async function notizVerlassenOk() {
    if (!ordner.geaendert) return true;
    if (!(await frage("Änderungen verwerfen?", "Du hast die Notiz bearbeitet, aber noch nicht gespeichert.", { ja: "Verwerfen", nein: "Weiter bearbeiten", gefahr: true }))) return false;
    ordner.geaendert = false;
    return true;
  }

  async function route() {
    if (!gestartet || routeLaeuft) return;
    // alte v1-Adressen (#/aufnahme, #/ordner/…) auf v2 umleiten
    const roh = jetzigerHash();
    let ziel = roh.replace(/^#\/ordner(?=\/|$)/, "#/notizen").replace(/^#\/aufnahme$/, "#/");
    if (ziel !== roh) history.replaceState(null, "", ziel);
    routeLaeuft = true;
    try {
      if (ziel !== letzterHash && ordner.geaendert && !(await notizVerlassenOk())) {
        history.replaceState(null, "", letzterHash);
        return;
      }
      // Brain: ungespeicherte Bearbeitung beim Verlassen oder Wechsel des Eintrags nachfragen
      if (BRAIN && ziel !== letzterHash && BRAIN.ungespeichert() && !(await BRAIN.verlassenOk())) {
        history.replaceState(null, "", letzterHash);
        return;
      }
      ordner.geaendert = false;
      const vorher = letzterHash;
      if (ziel !== vorher) ordner.bearbeiten = null; // Bearbeiten endet beim Verlassen (sonst bliebe die Notiz später hängen)
      if (BRAIN && ziel.startsWith("#/brain")) {
        letzterHash = ziel;
        BRAIN.route(ziel);
        bereichZeigen("brain");
        BRAIN.zeigen();
        if (!vorher.startsWith("#/brain")) window.scrollTo(0, 0);
        return;
      }
      if (ziel === "#/hilfe" || ziel.startsWith("#/hilfe/")) {
        letzterHash = ziel;
        const frageNr = EINFUEHRUNG.hilfeZeigen(ziel);
        bereichZeigen("hilfe");
        window.scrollTo(0, 0);
        if (frageNr) document.getElementById(`hilfe-${frageNr}`).scrollIntoView({ block: "center" });
        return;
      }
      if (ziel.startsWith("#/notizen")) {
        letzterHash = ziel;
        await notizenZeigen(ziel); // aus dem Zwischenspeicher sofort, sonst höchstens kurz warten (alter Inhalt bleibt so lange)
        if (jetzigerHash() !== ziel) return; // inzwischen woanders hin
        bereichZeigen(true);
        if (!ziel.includes("/n/") || vorher !== ziel) window.scrollTo(0, 0); // Notiz: oben mit Datum und Patient
        return;
      }
      // Gespräch
      const id = (GESPRAECH_ADRESSE.exec(ziel) || [])[1];
      if (id) {
        if (id !== chat.gespraech.id) {
          const g = await gespraechHolen(id);
          if (jetzigerHash() !== ziel) return;
          if (g) gespraechAktivieren(g);
          else {
            toast("Dieses Gespräch gibt es auf diesem Gerät nicht (mehr).", { art: "warn" });
            if (chat.gespraech.gespeichert) gespraechAktivieren(gespraechAnlegen());
            ziel = "#/";
            history.replaceState(null, "", ziel);
          }
        }
      } else {
        // #/ (oder unbekannt): das offene Gespräch zeigen. Ein neues legen nur die Knöpfe „Neues Gespräch“ an – sonst
        // würde z. B. die Zurück-Taste auf einen alten „#/“-Eintrag eine laufende Antwort abbrechen.
        if (ziel !== chatHash()) { ziel = chatHash(); history.replaceState(null, "", ziel); }
      }
      letzterHash = ziel;
      bereichZeigen(false);
      gespraechZeigen();
      window.scrollTo(0, chat.nachrichten.length ? document.documentElement.scrollHeight : 0);
    } finally {
      routeLaeuft = false;
      if (jetzigerHash() !== letzterHash) route();
    }
  }
  window.addEventListener("hashchange", route);
  // Nacht 20.12.2026: wechselt die Adresse von außen (Zurück, Lesezeichen, Link), geht eine offene Schublade zu –
  // sonst läge sie über der neuen Seite. Schließt sie schon (Link in der Schublade), bleibt ihre Animation.
  // v2.12: ebenso ein Fenster, in dem man nichts eingibt (Einstellungen, Rundgang …).
  window.addEventListener("hashchange", () => { for (const d of NUR_ANSEHEN) dialogZu(d); if (el.schublade && el.schublade.open) schubladeSchliessen(); });
  window.addEventListener("scroll", () => el.kopf.classList.toggle("mit-linie", window.scrollY > 4), { passive: true });

  // ==========================================================
  // 5 Gespräch – mehrere Gespräche, NUR auf diesem Gerät (gespraeche.js: IndexedDB, sonst localStorage)
  // ==========================================================
  // eintraege = Liste (ohne Inhalt) · inhalte = in diesem Tab geöffnete Gespräche · geloescht = nie wieder anlegen ·
  // sitzung zählt bei Start, „Alle löschen“ und Abmelden hoch: Gespräche einer früheren Sitzung werden nie mehr geschrieben
  // (z. B. eine Spracherkennung, die erst nach „Abmelden + Gespräche löschen“ zurückkommt)
  // abgemeldet: zwischen Abmelden und nächstem Anmelden gehört nichts zu einer Sitzung (auch kein später angelegtes Gespräch)
  const verlauf = { ablage: null, eintraege: [], inhalte: new Map(), geloescht: new Set(), kanal: null, umbenennen: null, fehlerGezeigt: false, nurFensterGesagt: false, sitzung: 0, abgemeldet: false };
  const gespraechAnlegen = () => {
    const jetzt = Date.now();
    return { id: neueId(), titel: "", titelEigen: false, erstellt: jetzt, geaendert: jetzt, gespeichert: false, nachrichten: [], sitzung: verlauf.sitzung };
  };
  // chat.gespraech = das offene Gespräch; chat.nachrichten zeigt immer auf dessen Nachrichten
  const chat = { gespraech: gespraechAnlegen(), laeuft: null, modus: null, patienten: null, get nachrichten() { return this.gespraech.nachrichten; } };
  /** Antworten und Speichern von Entwürfen, die noch laufen – Abmelden wartet, bis ihr Ergebnis gespeichert ist. */
  const laufend = new Set();
  /** v2.12: Antworten auf Nachgeschicktes laufen neben dem Gespräch her (Nachricht → { abbruch, gespraech }): sie sperren die
      Eingabe nicht und überstehen einen Gesprächswechsel – gelöscht oder abgemeldet bricht sie ab. */
  const nebenbei = new Map();
  const SEITE = neueId(); // diese geöffnete Seite (nur ein Name, nichts Persönliches)
  const MAX_NACHHOLEN = 8; // so oft holt Puls eine am Netz gescheiterte Antwort von selbst nach
  /** Warteschlange (Abschnitt 7b): der Stand dieses Fensters. Maßgeblich ist die Ablage auf dem Gerät (warteschlange.js). */
  const WARTE = {
    ablage: null, kanal: null,
    eintraege: new Map(), // ID → Eintrag
    holen: new Map(), //     ID → holen(): frisch aufgenommen, Ton noch im Speicher
    aktiv: new Map(), //     ID → AbortController: dieses Fenster schickt sie gerade
    ketten: new Map(), //    ID → letzter Schreibvorgang (nacheinander)
    pausen: new Map(), //    Antwort/Entwurf → { versuche, naechster }
    nimmtAuf: null, laeuft: false, nochmal: false, uhr: null, oeffnenUhr: null, fremdUhr: null, wartetSeit: 0, angekommen: [], gesendet: false, demo: false,
  };
  /** Diese Gespräche sind gelöscht: was für sie noch läuft oder wartet, geht mit (Antworten im Hintergrund, Aufnahmen). */
  function gespraecheWeg(ids) {
    nebenbeiAbbrechen((g) => ids.includes(g.id));
    for (const e of [...WARTE.eintraege.values()]) if (ids.includes(e.gespraechId)) eintragLoeschen(e.id);
  }
  const nebenbeiAbbrechen = (passt = () => true) => { for (const l of nebenbei.values()) if (passt(l.gespraech)) l.abbruch.abort(); };
  // Abmelden wartet mindestens bis hier: Ein Entwurf, der erst auf einen anderen Tab warten musste, schickt spät los
  let speichernBis = 0;
  function abwarten(p) {
    laufend.add(p);
    const weg = () => laufend.delete(p);
    p.then(weg, weg);
    return p;
  }
  /** Gehört nicht mehr dazu: gelöscht oder aus einer früheren Sitzung. */
  const verwaist = (g) => !g || verlauf.abgemeldet || g.sitzung !== verlauf.sitzung || verlauf.geloescht.has(g.id);
  /** Adresse des offenen Gesprächs: gespeichert → #/gespraech/<id>, sonst #/. */
  const chatHash = (g = chat.gespraech) => (g.gespeichert ? `#/gespraech/${g.id}` : "#/");

  function gruessen() {
    const h = new Date().getHours();
    const gruss = h < 5 ? "Hallo" : h < 11 ? "Guten Morgen" : h < 18 ? "Hallo" : "Guten Abend";
    el.gruss.innerHTML = `${gruss}, ich bin ${MARKE.NAME}<span class="akzent">.</span>`;
  }

  /** Links „Gespräch“ (Navigation, Marke, Umschalter im Ordner) führen zum offenen Gespräch. */
  function chatLinksAktualisieren() {
    const h = chatHash();
    for (const a of document.querySelectorAll('.navi a[data-navi="chat"], a.marke')) a.setAttribute("href", h);
    if (nebenGespraech()) el.kopfWechsel.setAttribute("href", h);
  }

  // ---------- Öffnen beim Start ----------
  async function verlaufStarten() {
    verlauf.sitzung += 1;
    verlauf.abgemeldet = false;
    verlauf.nurFensterGesagt = false;
    if (verlauf.kanal) verlauf.kanal.schliessen();
    verlauf.ablage = await VERLAUF.ablageOeffnen({ demo: modus.demo });
    unbestaetigt.clear();
    await notfallNachtragen();
    try { verlauf.eintraege = (await verlauf.ablage.liste()) || []; } catch { verlauf.eintraege = []; }
    verlauf.inhalte.clear();
    verlauf.geloescht.clear();
    verlauf.kanal = VERLAUF.kanal(modus.demo ? "puls-demo-gespraeche" : "puls-gespraeche", fremdeAenderung);
    chat.gespraech = gespraechAnlegen();
    chat.modus = null;
    gezeigtesGespraech = null;
    await version20Uebernehmen();
    if (verlauf.ablage.art === "speicher") toast("Dieser Browser speichert hier nichts dauerhaft – Gespräche bleiben nur, bis der Tab geschlossen wird.", { art: "warn", dauer: 7000 });
    if (verlauf.ablage.nachgeholt) toast("Gespräche, die beim letzten Abmelden nicht gelöscht werden konnten, sind jetzt gelöscht.", { dauer: 6000 });
    gespraecheZeigen();
    chatLinksAktualisieren();
  }

  /** v2.0 hatte ein Gespräch pro Tab (sessionStorage) → wird erster Eintrag der Liste. Alte Kopie erst nach dem Sichern löschen. */
  async function version20Uebernehmen() {
    const schl = schluessel("gespraech.v2");
    const roh = speicher.lesen("sitzung", schl);
    if (roh === null) return;
    const alt = VERLAUF.ausVersion20(roh);
    if (!alt) { speicher.loeschen("sitzung", schl); return; }
    const g = gespraechAnlegen();
    g.nachrichten = VERLAUF.vorbereiten(alt);
    g.titel = VERLAUF.titelAus(g.nachrichten);
    g.gespeichert = true;
    const m = VERLAUF.meta(g);
    try { await verlauf.ablage.speichern(m, VERLAUF.bereinigen(g.nachrichten)); } catch {
      toast("Das bisherige Gespräch konnte noch nicht übernommen werden – es bleibt in diesem Tab, der nächste Start versucht es wieder.", { art: "warn", dauer: 7000 });
      return;
    }
    g.abgelegt = true;
    if (verlauf.ablage.art !== "speicher") speicher.loeschen("sitzung", schl);
    verlauf.inhalte.set(g.id, g);
    eintragSetzen(m);
    chat.gespraech = g; // bleibt offen – auch wenn der Tab gerade im Notizordner steht („Gespräch“ führt dann hierher)
    if (verlauf.kanal) verlauf.kanal.senden({ art: "geaendert", id: g.id }); // andere offene Tabs: Liste auffrischen
    // war es gerade offen (v2.0-Adresse #/ bzw. v1 #/aufnahme): gleich wieder zeigen
    if (["#/", "#/aufnahme"].includes(jetzigerHash())) history.replaceState(null, "", `#/gespraech/${g.id}`);
  }

  /** Liste aus der Ablage lesen – Gespräche, die dieser Tab gerade schreibt, bleiben drin (ihr Schreiben kann noch laufen). */
  async function listeNeuLesen() {
    const liste = (await verlauf.ablage.liste()) || [];
    const da = new Set(liste.map((m) => m.id));
    for (const g of verlauf.inhalte.values()) if (g.gespeichert && !da.has(g.id) && !verlauf.geloescht.has(g.id)) liste.push(VERLAUF.meta(g));
    verlauf.eintraege = liste.filter((m) => !verlauf.geloescht.has(m.id));
  }

  /** Vor Rückfragen über alle Gespräche: Liste frisch aus der Ablage – eine Meldung eines anderen Tabs kann fehlen. */
  async function listeAuffrischen() {
    if (!verlauf.ablage) return;
    try { await listeNeuLesen(); } catch { return; }
    gespraecheZeigen();
  }

  /** Ein anderer Tab hat etwas geändert: Liste neu lesen; dort Gelöschtes hier nicht wieder anlegen. */
  async function fremdeAenderung(d) {
    if (!verlauf.ablage) return;
    // nur Gespeichertes sperren – ein hier gerade neu begonnenes Gespräch (noch ohne Eintrag) muss speichern dürfen
    const weg = d.art === "geleert" ? [...verlauf.eintraege.map((e) => e.id), ...verlauf.inhalte.keys()].filter((id) => id !== chat.gespraech.id || chat.gespraech.gespeichert)
      : d.art === "geloescht" ? (d.ids || []) : [];
    for (const id of weg) { verlauf.geloescht.add(id); if (id !== chat.gespraech.id) verlauf.inhalte.delete(id); }
    if (weg.length) { sperreMerken(weg); gespraecheWeg(weg); }
    try { await listeNeuLesen(); } catch { return; }
    if (chat.gespraech.gespeichert && verlauf.geloescht.has(chat.gespraech.id)) {
      const alt = chat.gespraech.id;
      neuesLeeresZeigen();
      verlauf.inhalte.delete(alt);
      toast("Dieses Gespräch wurde in einem anderen Fenster gelöscht.", { art: "warn" });
    } else if (d.art === "geaendert" && d.id) await fremdGeaendert(d.id);
    gespraecheZeigen();
  }

  /**
   * Beim Schreiben fehlte ein schon abgelegtes Gespräch in der Ablage: Ein anderer Tab hat es gelöscht, seine Meldung ist
   * noch unterwegs. Hier wie nach der Meldung (fremdeAenderung): nicht wieder anlegen; war es offen, ein leeres zeigen.
   */
  function anderswoGeloescht(g, { still = false } = {}) {
    if (verlauf.geloescht.has(g.id)) return;
    verlauf.geloescht.add(g.id);
    gespraecheWeg([g.id]);
    zuSchreiben.delete(g);
    verlauf.eintraege = verlauf.eintraege.filter((e) => e.id !== g.id);
    if (g === chat.gespraech) {
      neuesLeeresZeigen();
      if (!still && !abmeldenLaeuft) toast("Dieses Gespräch wurde in einem anderen Fenster gelöscht.", { art: "warn" });
    }
    verlauf.inhalte.delete(g.id);
    gespraecheZeigen();
  }

  /**
   * Ein anderer Tab hat ein Gespräch geändert, das hier geladen ist: Namen übernehmen; ist es hier offen und gerade nichts
   * in Arbeit, den neuen Stand zeigen – so überschreibt dieser Tab beim nächsten Speichern nichts aus dem anderen.
   */
  async function fremdGeaendert(id) {
    const g = verlauf.inhalte.get(id);
    const m = verlauf.eintraege.find((e) => e.id === id);
    if (!g || !m) return;
    if (!g.titelEigen || m.titelEigen) { g.titel = m.titel; g.titelEigen = Boolean(m.titelEigen); }
    const nebenher = () => [...nebenbei.values()].some((l) => l.gespraech === g);
    if (g !== chat.gespraech && !nebenher()) { verlauf.inhalte.delete(id); return; } // beim nächsten Öffnen frisch aus der Ablage
    let fremd = null;
    try { fremd = await verlauf.ablage.laden(id); } catch { return; }
    if (!Array.isArray(fremd) || (g !== chat.gespraech && !nebenher())) return;
    // zusammenführen: hier Laufendes und Bearbeitetes bleibt, Änderungen und neue Nachrichten des anderen Tabs kommen dazu
    // (antwortet der andere noch, folgt nach seinem Ende eine weitere Meldung; einen dort vorläufigen Netzfehler übernimmt
    // zusammenfuehren gleich – sonst schriebe dieser Tab ihn beim nächsten Speichern aus der Ablage)
    const bearbeitet = entwuerfeVon(g, { nurBearbeitet: true });
    const r = VERLAUF.zusammenfuehren(g.nachrichten, VERLAUF.vorbereiten(fremd, { fremd: true }), {
      inArbeit: (n) => n.laeuft || (n.karten || []).some((k) => k.bearbeiten || k.speichert || WARTE.aktiv.has(k.id)),
    });
    // ein Tab mit der Vorversion hat hier schon Gespeichertes/Verworfenes überschrieben: eigenen Stand zurückschreiben
    if (!r.neu.length && !r.geaendert.length) { if (r.veraltet) gespraechMerken(g); return; }
    const unten = nahUnten();
    g.nachrichten = r.nachrichten;
    g.geaendert = Math.max(Number(m.geaendert) || 0, g.geaendert);
    for (const n of r.geaendert) nachrichtNeuZeichnen(n);
    if (r.neu.length && g === chat.gespraech) nachrichtenAbgleichen();
    if (unten && g === chat.gespraech && !el.chat.hidden) nachUntenRollen();
    anderswoAbgeschlossen(g, bearbeitet);
    if (r.veraltet) gespraechMerken(g);
  }

  /** Offene Entwürfe des Gesprächs samt Nachricht (auf Wunsch nur die, die hier gerade bearbeitet werden). */
  function entwuerfeVon(g, { nurBearbeitet = false } = {}) {
    return g.nachrichten.flatMap((n) => (n.karten || []).filter((k) => k.typ === "entwurf" && !k.gespeichert && !k.verworfen && (!nurBearbeitet || k.bearbeiten)).map((k) => ({ n, k })));
  }
  /** Einer dieser Entwürfe wurde gerade in einem anderen Tab abgeschlossen: sagen, warum das Bearbeiten hier endet. */
  function anderswoAbgeschlossen(g, vorher) {
    const b = g === chat.gespraech && vorher.find(({ k }) => k.gespeichert || k.verworfen);
    if (!b) return;
    // das Textfeld ist weg: Fokus nicht ins Leere fallen lassen – auf „Notiz ansehen“ bzw. die verworfene Karte selbst
    if (document.activeElement === document.body) {
      const karte = nachrichtKnoten.get(b.n.id)?.querySelector(`[data-karte="${CSS.escape(b.k.id)}"]`);
      fokusSetzen(karte && (karte.querySelector("a") || (karte.matches("[tabindex]") ? karte : null)));
    }
    if (b.k.gespeichert) toast("Dieser Entwurf wurde in einem anderen Fenster gespeichert.", { art: "erfolg", aktion: { text: "Ansehen", tun: () => { location.hash = `#/notizen/n/${b.k.gespeichert}`; } } });
    else toast("Dieser Entwurf wurde in einem anderen Fenster verworfen.", { art: "warn" });
  }

  /** Die Ablage kannte schon Endzustände (anderer Tab hat gespeichert/verworfen), die diesem Tab fehlten: nachziehen und zeigen. */
  function endzustaendeNachziehen(g, quelle) {
    if (verwaist(g)) return;
    const offen = entwuerfeVon(g);
    const geaendert = VERLAUF.endzustaendeUebernehmen(g.nachrichten, quelle);
    if (!geaendert.length) return;
    const e = verlauf.eintraege.find((x) => x.id === g.id);
    if (e) e.entwuerfe = VERLAUF.offeneEntwuerfe(g.nachrichten);
    if (g === chat.gespraech) for (const n of geaendert) nachrichtNeuZeichnen(n);
    anderswoAbgeschlossen(g, offen); // dieser Tab hat gerade selbst daran gearbeitet (geschrieben): immer sagen
  }

  // ---------- Speichern (nur dieses Gerät) ----------
  const zuSchreiben = new Set();
  let merkenUhr = null;
  /**
   * Gespräch merken – sofort (neue Nachricht, Antwort beginnt/endet, Karte geändert: IndexedDB schreibt in Millisekunden,
   * ein Neuladen direkt danach verliert nichts). Nur Tippen in einer Karte wird gebündelt (spaeter: true, 300 ms).
   * Versprechen: true = liegt auf dem Gerät · false = der Speicher hat es nicht angenommen (voll, gesperrt).
   */
  function gespraechMerken(g = chat.gespraech, { spaeter = false } = {}) {
    if (!g) return undefined;
    if (!spaeter || !g.gespeichert) { zuSchreiben.delete(g); return gespraechSchreiben(g); } // Versprechen: geschrieben
    zuSchreiben.add(g);
    clearTimeout(merkenUhr);
    merkenUhr = setTimeout(allesSchreiben, 300);
  }
  function allesSchreiben() {
    clearTimeout(merkenUhr);
    merkenUhr = null;
    const liste = [...zuSchreiben];
    zuSchreiben.clear();
    for (const g of liste) gespraechSchreiben(g);
  }
  // App geht in den Hintergrund oder die Seite wird verlassen (iOS verwirft solche Tabs gern): sofort sichern
  const sofortSichern = () => { if (merkenUhr || zuSchreiben.size) allesSchreiben(); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) sofortSichern(); });

  // ---------- Notfall-Kopie ----------
  // IndexedDB bricht Schreibvorgänge ab, die beim Entladen der Seite noch laufen (Neuladen direkt nach einer Änderung).
  // Was noch nicht bestätigt ist, kommt beim Verlassen synchron in sessionStorage; der nächste Start trägt es nach.
  const unbestaetigt = new Map(); // id → { m, nachrichten } · { id, weg: true } · "*" → { alle: true }
  const NOTFALL = () => schluessel("gespraeche.notfall");
  function ablageSpeichern(m, nachrichten, optionen) {
    const vorher = unbestaetigt.get(m.id);
    const eintrag = { m, nachrichten: nachrichten || (vorher && vorher.nachrichten) || null };
    unbestaetigt.set(m.id, eintrag);
    return verlauf.ablage.speichern(m, nachrichten, optionen).then((nachgezogen) => { if (unbestaetigt.get(m.id) === eintrag) unbestaetigt.delete(m.id); return nachgezogen; });
  }
  function ablageLoeschen(ids) {
    const eintraege = ids.map((id) => { const e = { id, weg: true }; unbestaetigt.set(id, e); return e; });
    return verlauf.ablage.loeschen(ids).then(() => { for (const e of eintraege) if (unbestaetigt.get(e.id) === e) unbestaetigt.delete(e.id); });
  }
  async function ablageLeeren() {
    unbestaetigt.clear();
    const e = { alle: true };
    unbestaetigt.set("*", e);
    await verlauf.ablage.leeren();
    if (unbestaetigt.get("*") === e) unbestaetigt.delete("*");
  }
  window.addEventListener("pagehide", () => {
    sofortSichern(); // startet die letzten Schreibvorgänge …
    if (unbestaetigt.size) speicher.schreiben("sitzung", NOTFALL(), JSON.stringify([...unbestaetigt.values()])); // … und sichert sie synchron
  });
  window.addEventListener("pageshow", (e) => { if (e.persisted) speicher.loeschen("sitzung", NOTFALL()); }); // aus dem Zurück-Cache: läuft einfach weiter

  // ---------- Netzfehler oder Neuladen? ----------
  // Safari bricht laufende Anfragen schon beim Start eines Neuladens ab, noch vor pagehide („Load failed“) – das sieht aus
  // wie ein Verbindungsfehler. Deshalb bleibt eine Antwort mit Netzfehler zuerst als „unterwegs“ gespeichert (nach dem
  // Neuladen: „unterbrochen“). Angezeigt wird der Fehler sofort. Bleibt die Seite da, gilt er und wird gespeichert:
  // nach NETZ_FRIST oder sobald die App in den Hintergrund geht (dabei kommt kein pagehide).
  const NETZ_FRIST = 5000;
  let seiteGeht = false;
  const netzVorlaeufig = new Map(); // Antwort → { g, uhr }
  function netzfehlerBestaetigen(puls) {
    const v = netzVorlaeufig.get(puls);
    if (!v || seiteGeht) return;
    netzVorlaeufig.delete(puls);
    clearTimeout(v.uhr);
    delete puls.unterwegs;
    if (v.g === chat.gespraech || verlauf.inhalte.get(v.g.id) === v.g) gespraechMerken(v.g); // nie eine veraltete Kopie schreiben
  }
  function netzfehlerVergessen(puls) {
    const v = netzVorlaeufig.get(puls);
    if (v) { clearTimeout(v.uhr); netzVorlaeufig.delete(puls); }
  }
  window.addEventListener("pagehide", () => { seiteGeht = true; });
  window.addEventListener("pageshow", () => { seiteGeht = false; });
  document.addEventListener("visibilitychange", () => { if (document.hidden && !seiteGeht) for (const puls of [...netzVorlaeufig.keys()]) netzfehlerBestaetigen(puls); });

  /** Beim Start: abgebrochene Schreibvorgänge der letzten Seite nachtragen (nie Neueres überschreiben). */
  // dauerhaft (localStorage): gelöschte IDs und Zeitpunkt von „Alle löschen“ – damit eine Notfall-Kopie nichts zurückbringt,
  // was inzwischen (auch in einem anderen Tab) gelöscht wurde
  const SPERRE = () => schluessel("gespraeche.geloescht");
  const GELEERT = () => schluessel("gespraeche.geleert-am");
  /** Zeitpunkt von „Alle löschen“. Ging die Uhr des Geräts damals vor, gilt er nicht – sonst verschwände alles, was danach entstand. */
  function geleertAmLesen() {
    const wann = Number(speicher.lesen("lokal", GELEERT())) || 0;
    if (wann <= Date.now()) return wann;
    speicher.loeschen("lokal", GELEERT());
    return 0;
  }
  function sperreMerken(ids) {
    let alt = [];
    try { alt = JSON.parse(speicher.lesen("lokal", SPERRE()) || "[]"); } catch { alt = []; }
    speicher.schreiben("lokal", SPERRE(), JSON.stringify([...new Set([...(Array.isArray(alt) ? alt : []), ...ids])].slice(-300)));
  }
  async function notfallNachtragen() {
    const roh = speicher.lesen("sitzung", NOTFALL());
    if (!roh) return;
    let gesperrt = new Set();
    try { gesperrt = new Set(JSON.parse(speicher.lesen("lokal", SPERRE()) || "[]")); } catch { gesperrt = new Set(); }
    const geleertAm = geleertAmLesen();
    const nachgetragen = [];
    let liste = [];
    try { liste = JSON.parse(roh); } catch { liste = []; }
    if (!Array.isArray(liste)) liste = [];
    try {
      if (liste.some((e) => e && e.alle)) await verlauf.ablage.leeren(); // „Alle löschen“/Abmelden war noch nicht fertig
      const vorhanden = new Map(((await verlauf.ablage.liste()) || []).map((m) => [m.id, m]));
      for (const e of liste) {
        if (!e || e.alle) continue;
        if (e.weg && e.id) { await verlauf.ablage.loeschen([e.id]); continue; }
        if (!e.m || !e.m.id || gesperrt.has(e.m.id) || (Number(e.m.erstellt) || 0) <= geleertAm) continue; // inzwischen gelöscht
        const da = vorhanden.get(e.m.id);
        if (da && Math.max(Number(da.gespeichertAm) || 0, Number(da.geaendert) || 0) > Math.max(Number(e.m.gespeichertAm) || 0, Number(e.m.geaendert) || 0)) continue; // inzwischen Neueres gespeichert
        if (!da && !Array.isArray(e.nachrichten)) continue; // ohne Inhalt nichts anlegen
        await verlauf.ablage.speichern(e.m, Array.isArray(e.nachrichten) ? e.nachrichten : null);
        nachgetragen.push(e.m.id);
      }
      speicher.loeschen("sitzung", NOTFALL());
      if (nachgetragen.length) setTimeout(() => { for (const id of nachgetragen) if (verlauf.kanal) verlauf.kanal.senden({ art: "geaendert", id }); }, 0);
    } catch { /* nächster Start versucht es wieder */ }
  }

  function speicherFehler() {
    if (verlauf.fehlerGezeigt) return;
    verlauf.fehlerGezeigt = true;
    toast("Gespräche können auf diesem Gerät gerade nicht gespeichert werden (Speicher voll oder gesperrt).", { art: "warn", dauer: 7000 });
  }

  function eintragSetzen(m) {
    const i = verlauf.eintraege.findIndex((e) => e.id === m.id);
    if (i >= 0) verlauf.eintraege[i] = m;
    else verlauf.eintraege.push(m);
  }

  function gespraechSchreiben(g) {
    if (!verlauf.ablage || verwaist(g) || VERLAUF.istLeer(g.nachrichten)) return undefined; // gelöscht/alte Sitzung/leer: nicht speichern
    if (!g.titelEigen) g.titel = VERLAUF.titelAus(g.nachrichten);
    const erstes = !g.gespeichert;
    g.gespeichert = true;
    verlauf.inhalte.set(g.id, g);
    const m = { ...VERLAUF.meta(g), gespeichertAm: Date.now() };
    eintragSetzen(m);
    if (!g.abgelegt && geraetAbgemeldet()) { // v2.12: nebenan abgemeldet – ein neues Gespräch kommt nicht mehr auf das Gerät
      if (!verlauf.nurFensterGesagt) toast("In einem anderen Fenster wurde abgemeldet. Neue Gespräche bleiben hier nur, bis du dieses Fenster schließt.", { art: "warn", dauer: 9000 });
      verlauf.nurFensterGesagt = true;
      g.nurFenster = true;
    }
    // schon einmal abgelegt und jetzt nicht mehr da: ein anderer Tab hat es gelöscht (seine Meldung ist noch unterwegs) –
    // dann nicht wieder anlegen (z. B. nach „Abmelden + Gespräche löschen“ dort)
    const geschrieben = g.nurFenster ? Promise.resolve(true) : ablageSpeichern(m, VERLAUF.bereinigen(g.nachrichten), { nurVorhanden: Boolean(g.abgelegt) })
      .then((nachgezogen) => {
        if (nachgezogen && nachgezogen.fehlt) { anderswoGeloescht(g); return true; }
        g.abgelegt = true;
        if (nachgezogen) endzustaendeNachziehen(g, nachgezogen); // dort schon gespeichert/verworfen: nicht zurücknehmen
        if (verlauf.kanal) verlauf.kanal.senden({ art: "geaendert", id: g.id });
        return true;
      })
      .catch(() => { speicherFehler(); return false; });
    if (erstes) {
      if (g === chat.gespraech && !nebenGespraech()) {
        const h = chatHash(g);
        history.replaceState(null, "", h); // ab jetzt eigene Adresse: Neuladen und Zurück öffnen dieses Gespräch
        letzterHash = h;
      }
      chatLinksAktualisieren();
      limitPruefen();
    }
    gespraecheZeigen();
    return geschrieben;
  }

  /** Mehr als 50 Gespräche: die am längsten unbenutzten fliegen raus – mit dezentem Hinweis. */
  function limitPruefen() {
    const weg = VERLAUF.ueberzaehlige(verlauf.eintraege, { aktiv: chat.gespraech.id, behalten: new Set([...WARTE.eintraege.values()].map((e) => e.gespraechId)) });
    if (!weg.length) return;
    const erster = verlauf.eintraege.find((e) => e.id === weg[0]);
    entfernen(weg);
    toast(weg.length === 1
      ? `${MARKE.NAME} behält höchstens ${VERLAUF.MAX} Gespräche – das älteste („${erster ? erster.titel : "Gespräch"}“) wurde gelöscht.`
      : `${MARKE.NAME} behält höchstens ${VERLAUF.MAX} Gespräche – die ${weg.length} ältesten wurden gelöscht.`, { dauer: 6000 });
  }

  /** Gespräche löschen (Liste, Inhalt, nicht gesendete Aufnahmen darin) – gelöscht bleibt gelöscht. */
  function entfernen(ids) {
    sperreMerken(ids);
    for (const id of ids) {
      verlauf.geloescht.add(id);
      const g = verlauf.inhalte.get(id);
      if (g) zuSchreiben.delete(g);
      verlauf.inhalte.delete(id);
    }
    gespraecheWeg(ids);
    verlauf.eintraege = verlauf.eintraege.filter((e) => !ids.includes(e.id));
    if (verlauf.ablage) {
      ablageLoeschen(ids)
        .then(() => verlauf.kanal && verlauf.kanal.senden({ art: "geloescht", ids }))
        .catch(speicherFehler);
    }
  }

  // ---------- Öffnen und Wechseln ----------
  async function gespraechHolen(id) {
    if (verlauf.inhalte.has(id)) return verlauf.inhalte.get(id);
    if (!verlauf.ablage || verlauf.geloescht.has(id)) return null;
    if (!verlauf.eintraege.some((e) => e.id === id)) { try { await listeNeuLesen(); } catch { /* bleibt */ } } // z. B. eben in einem anderen Tab angelegt
    const m = verlauf.eintraege.find((e) => e.id === id);
    if (!m) return null;
    let nachrichten = null;
    try { nachrichten = await verlauf.ablage.laden(id); } catch { nachrichten = null; }
    if (!Array.isArray(nachrichten)) return null;
    if (verlauf.inhalte.has(id)) return verlauf.inhalte.get(id); // inzwischen geladen
    const g = { id, titel: m.titel, titelEigen: Boolean(m.titelEigen), erstellt: m.erstellt, geaendert: m.geaendert, gespeichert: true, abgelegt: true, nachrichten: VERLAUF.vorbereiten(nachrichten), sitzung: verlauf.sitzung };
    verlauf.inhalte.set(id, g);
    return g;
  }

  /**
   * Anderes Gespräch zeigen. Eine laufende Antwort wird sauber abgebrochen und bleibt im alten Gespräch („Abgebrochen.“) –
   * außer der Entwurf zu einem Diktat, der entsteht dort weiter;
   * Diktat-/Such-Modus enden – so landet nichts im falschen Gespräch und kein Entwurf beim falschen Patienten.
   */
  function gespraechAktivieren(g) {
    if (!g || g === chat.gespraech) return;
    for (const puls of [...netzVorlaeufig.keys()]) netzfehlerBestaetigen(puls); // Wechsel (auch Abmelden): die Seite bleibt – Netzfehler gelten
    // v2.12: Der Entwurf zu einem Diktat entsteht im Hintergrund weiter – wer gleich zum nächsten Patienten geht, verliert ihn nicht
    if (chat.laeuft && VERLAUF.istDiktatAntwort(chat.laeuft.puls) && !verwaist(chat.laeuft.gespraech)) nebenbei.set(chat.laeuft.puls, { abbruch: chat.laeuft.abbruch, gespraech: chat.laeuft.gespraech });
    else if (chat.laeuft) chat.laeuft.abbruch.abort();
    chat.laeuft = null;
    sprechenStoppen();
    sofortSichern();
    chat.gespraech = g;
    chat.modus = null;
    allesZeigen();
    chatLinksAktualisieren();
    gespraecheZeigen();
    eingabeAktualisieren();
  }

  /** Neues leeres Gespräch als offenes – ohne neuen Eintrag im Browserverlauf. */
  function neuesLeeresZeigen() {
    gespraechAktivieren(gespraechAnlegen());
    if (!nebenGespraech() && jetzigerHash() !== "#/") { history.replaceState(null, "", "#/"); letzterHash = "#/"; }
    chatLinksAktualisieren();
  }

  /** „Neues Gespräch“: das alte bleibt in der Liste (nichts geht verloren, auch keine Aufnahme oder kein Entwurf). */
  function neuesGespraech() {
    // Notiz mit ungespeicherten Änderungen offen: ERST fragen – „Weiter bearbeiten“ lässt alles beim Alten (offenes Gespräch,
    // laufende Antwort, Links, Schublade); erst nach „Verwerfen“ entsteht das neue Gespräch
    if (ordner.geaendert) {
      if (el.schublade.open) schubladeSchliessen(); // wie ein Eintrag in der Schublade: erst zu, dann fragen – „Weiter bearbeiten“ führt in die Notiz
      notizVerlassenOk().then((weiter) => { if (weiter) neuesGespraech(); });
      return;
    }
    const ausSchublade = el.schublade.open;
    if (chat.nachrichten.length || chat.gespraech.gespeichert) gespraechAktivieren(gespraechAnlegen());
    if (jetzigerHash() !== "#/") location.hash = "#/";
    gruessen();
    // Touch: kein Fokus (sonst springt die Tastatur auf); sonst ins Eingabefeld – aus der Schublade erst, wenn sie zu ist
    const fokus = () => { if (!GROB) el.text.focus({ preventScroll: true }); };
    if (ausSchublade) schubladeSchliessen(false, fokus);
    else fokus();
  }
  el.kopfNeu.addEventListener("click", neuesGespraech);
  el.seiteNeu.addEventListener("click", neuesGespraech);

  /** Alle Gespräche dieses Modus löschen (Liste, Inhalte, nicht gesendete Aufnahmen) – danach ein leeres Gespräch. */
  async function gespraecheLeeren(anker = null) {
    verlauf.sitzung += 1; // was jetzt noch zurückkommt (Antwort, Spracherkennung), gehört zu nichts mehr
    speicher.schreiben("lokal", GELEERT(), String(Date.now()));
    for (const e of verlauf.eintraege) verlauf.geloescht.add(e.id);
    for (const id of verlauf.inhalte.keys()) verlauf.geloescht.add(id);
    if (chat.gespraech.gespeichert) verlauf.geloescht.add(chat.gespraech.id);
    zuSchreiben.clear();
    clearTimeout(merkenUhr);
    merkenUhr = null;
    neuesLeeresZeigen();
    nebenbeiAbbrechen();
    await warteLeeren();
    verlauf.inhalte.clear();
    verlauf.eintraege = [];
    let geleert = true;
    if (verlauf.ablage) {
      try { await ablageLeeren(); if (verlauf.kanal) verlauf.kanal.senden({ art: "geleert" }); }
      catch {
        geleert = false; // z. B. Verbindung zu IndexedDB gerade weg: beim nächsten Start zuerst löschen
        if (verlauf.ablage.art === "indexeddb") VERLAUF.leerenNachholen({ demo: modus.demo });
        toast("Die Gespräche ließen sich gerade nicht vollständig löschen – das passiert automatisch beim nächsten Start.", { art: "warn", dauer: 8000 });
      }
      await VERLAUF.resteLoeschen({ demo: modus.demo, art: verlauf.ablage.art }); // auch Reste in den anderen Ablagen
      if (!geleert && verlauf.ablage.art === "indexeddb") VERLAUF.leerenNachholen({ demo: modus.demo }); // resteLoeschen nimmt die Marke sonst weg
    }
    // und was sonst noch im Tab liegt: v2.0-Gespräch, Notfall-Kopie, offener v1-Entwurf
    speicher.loeschen("sitzung", schluessel("gespraech.v2"));
    speicher.loeschen("sitzung", NOTFALL());
    speicher.loeschen("sitzung", modus.demo ? "puls.entwurf.demo" : "puls.entwurf");
    gespraecheZeigen(anker);
  }

  const offeneEntwuerfe = () => chat.nachrichten.flatMap((n) => n.karten || []).filter((k) => k.typ === "entwurf" && !k.gespeichert && !k.verworfen);
  /** Nicht gespeicherte Entwürfe in allen Gesprächen dieses Geräts. */
  function gesamtEntwuerfe() {
    const ids = new Set(verlauf.eintraege.map((e) => e.id));
    let summe = verlauf.eintraege.reduce((s, e) => {
      const g = verlauf.inhalte.get(e.id);
      return s + (g ? VERLAUF.offeneEntwuerfe(g.nachrichten) : Number(e.entwuerfe) || 0);
    }, 0);
    if (!ids.has(chat.gespraech.id)) summe += VERLAUF.offeneEntwuerfe(chat.nachrichten);
    return summe;
  }

  function gespraechZeigen() {
    if (gezeigtesGespraech !== chat.gespraech) allesZeigen(); // nur nach einem Wechsel neu aufbauen – nicht bei jedem Zurück
    else rahmenAktualisieren();
    eingabeAktualisieren();
  }

  // ---------- Liste der Gespräche (Seitenleiste am Laptop, Schublade am Handy) ----------
  function gespraecheHtml() {
    const gruppen = VERLAUF.gruppieren(verlauf.eintraege);
    if (!gruppen.length) {
      return `<div class="gespraeche-leer">${symbol("chat")}<p><strong>Noch keine Gespräche</strong><span>Sie erscheinen hier – nur auf diesem Gerät gespeichert.</span></p></div>`;
    }
    const aktiv = chat.gespraech.gespeichert ? chat.gespraech.id : "";
    const eintrag = (e) => {
      const an = e.id === aktiv;
      const titel = esc(e.titel || "Gespräch");
      return `<li class="gespraech-eintrag${an ? " aktiv" : ""}" data-gespraech="${esc(e.id)}">
        <a class="gespraech-link" href="#/gespraech/${esc(e.id)}"${an ? ' aria-current="true"' : ""} title="${titel}">${titel}</a>
        <span class="gespraech-aktionen">
          <button class="rund-knopf klein" type="button" data-gespraech-aktion="umbenennen" aria-label="Umbenennen: ${titel}" title="Umbenennen">${symbol("stift")}</button>
          <button class="rund-knopf klein" type="button" data-gespraech-aktion="loeschen" aria-label="Löschen: ${titel}" title="Löschen">${symbol("muell")}</button>
        </span></li>`;
    };
    return `${gruppen.map((g) => `<section class="gespraeche-gruppe"><h3 class="gespraeche-gruppe-titel">${g.titel}</h3><ul>${g.eintraege.map(eintrag).join("")}</ul></section>`).join("")}
      <div class="gespraeche-fuss"><p>Nur auf diesem Gerät · höchstens ${VERLAUF.MAX}</p>
        <button class="knopf leise klein" type="button" data-gespraeche="alle-loeschen">${symbol("muell")}Alle Gespräche löschen</button></div>`;
  }

  /** anker: der bediente Knopf (Löschen, „Alle löschen“). Ging der Fokus verloren (Safari), gilt er als Fokus in der Liste. */
  function gespraecheZeigen(anker = null) {
    if (verlauf.umbenennen) { verlauf.verpasst = true; return; } // nicht unter den Fingern neu bauen – danach nachholen
    const html = gespraecheHtml();
    const bedient = el.schublade.open ? el.schubladeListe : el.seitenGespraeche;
    for (const liste of [el.seitenGespraeche, el.schubladeListe]) {
      // Tastatur-Fokus in der Liste merken und nach dem Neuaufbau wiederherstellen (gleicher Eintrag, sonst ein Nachbar)
      const a = document.activeElement;
      const f = a && liste.contains(a) ? a : anker && liste === bedient && fokusVerloren() ? anker : null;
      const eintrag = f && f.closest("[data-gespraech]");
      const merke = f && { id: eintrag && eintrag.dataset.gespraech, aktion: f.dataset.gespraechAktion || "", alle: f.matches('[data-gespraeche="alle-loeschen"]'),
        nachbarn: eintrag ? [...liste.querySelectorAll("[data-gespraech]")].map((x) => x.dataset.gespraech) : [] };
      if (!ersetzen(liste, html) || !merke) continue;
      const ziel = (merke.id && (liste.querySelector(`[data-gespraech="${CSS.escape(merke.id)}"] ${merke.aktion ? `[data-gespraech-aktion="${merke.aktion}"]` : ".gespraech-link"}`)))
        || (merke.alle && liste.querySelector('[data-gespraeche="alle-loeschen"]'))
        || merke.nachbarn.slice(merke.nachbarn.indexOf(merke.id) + 1).concat(merke.nachbarn.slice(0, merke.nachbarn.indexOf(merke.id)).reverse())
          .map((nid) => liste.querySelector(`[data-gespraech="${CSS.escape(nid)}"] .gespraech-link`)).find(Boolean)
        || (liste === el.schubladeListe ? el.schublade.querySelector("[data-gespraech-neu]") : el.seiteNeu);
      fokusSetzen(ziel);
    }
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-gespraech-neu]")) { neuesGespraech(); return; }
    const alle = e.target.closest('[data-gespraeche="alle-loeschen"]');
    if (alle) { alleGespraecheLoeschenFragen(alle); return; }
    const knopf = e.target.closest("[data-gespraech-aktion]");
    if (knopf) {
      const eintrag = knopf.closest("[data-gespraech]");
      if (!eintrag) return;
      if (knopf.dataset.gespraechAktion === "umbenennen") umbenennenStarten(eintrag.dataset.gespraech, eintrag);
      else gespraechLoeschenFragen(eintrag.dataset.gespraech, knopf);
      return;
    }
    if (e.target.closest(".gespraech-link") && el.schublade.open) schubladeSchliessen(); // die Adresse wechselt über den Link
  });

  // ---------- Umbenennen (Stift) ----------
  function umbenennenStarten(id, knoten) {
    const e = verlauf.eintraege.find((x) => x.id === id);
    const link = knoten.querySelector(".gespraech-link");
    if (!e || !link || verlauf.umbenennen) return;
    verlauf.umbenennen = id;
    const feld = document.createElement("input");
    feld.type = "text";
    feld.className = "gespraech-feld";
    feld.value = e.titel || "";
    feld.maxLength = VERLAUF.TITEL_EIGEN_MAX;
    feld.autocomplete = "off";
    feld.spellcheck = false;
    feld.enterKeyHint = "done";
    feld.setAttribute("aria-label", "Neuer Name für das Gespräch");
    link.replaceWith(feld);
    knoten.classList.add("benennt");
    feld.focus();
    feld.select();
    let fertig = false;
    // Zurück zum Link an Ort und Stelle – kein Neuaufbau der Liste: Wer das Feld mit einem Klick auf einen anderen Eintrag
    // verlässt, dessen Klick soll ankommen (bei einem Neuaufbau verschwände das Ziel zwischen Drücken und Loslassen).
    const ende = (uebernehmen, perTastatur = false) => {
      if (fertig) return;
      fertig = true;
      verlauf.umbenennen = null;
      if (uebernehmen) umbenennen(id, feld.value);
      const titel = (verlauf.eintraege.find((x) => x.id === id) || {}).titel || link.textContent;
      for (const liste of [el.seitenGespraeche, el.schubladeListe]) {
        const k = liste.querySelector(`[data-gespraech="${CSS.escape(id)}"]`);
        if (!k) continue;
        if (k === knoten && feld.isConnected) feld.replaceWith(link);
        const a = k.querySelector(".gespraech-link");
        if (a) { a.textContent = titel; a.title = titel; }
        for (const b of k.querySelectorAll("[data-gespraech-aktion]")) b.setAttribute("aria-label", `${b.dataset.gespraechAktion === "umbenennen" ? "Umbenennen" : "Löschen"}: ${titel}`);
        k.classList.remove("benennt");
        gerendert.set(liste, gespraecheHtml()); // entspricht jetzt dem Stand
      }
      if (perTastatur) { const stift = knoten.querySelector('[data-gespraech-aktion="umbenennen"]'); if (stift) stift.focus({ preventScroll: true }); }
      if (verlauf.verpasst) {
        verlauf.verpasst = false;
        setTimeout(() => { gerendert.delete(el.seitenGespraeche); gerendert.delete(el.schubladeListe); gespraecheZeigen(); }, 350);
      }
    };
    feld.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); ende(true, true); }
      else if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        verlauf.escUmbenennen = true; // das gleich folgende „cancel“ der Schublade gehört zum Umbenennen
        setTimeout(() => { verlauf.escUmbenennen = false; }, 0);
        ende(false, true);
      }
    });
    feld.addEventListener("blur", () => ende(true)); // Fokus bleibt, wo die Nutzerin hingeklickt hat
  }

  /** Neuer Name (leer = alter Name bleibt). Die Reihenfolge ändert sich dadurch nicht. */
  function umbenennen(id, wert) {
    const titel = VERLAUF.titelSaeubern(wert);
    const e = verlauf.eintraege.find((x) => x.id === id);
    if (!e || !titel || titel === e.titel) return;
    e.titel = titel;
    e.titelEigen = true;
    const g = verlauf.inhalte.get(id);
    if (g) { g.titel = titel; g.titelEigen = true; }
    if (verlauf.ablage) {
      e.gespeichertAm = Date.now();
      ablageSpeichern({ ...e }, null, { nurVorhanden: true }) // inzwischen anderswo gelöscht: keinen leeren Eintrag anlegen
        .then((r) => { if (r && r.fehlt) { listeAuffrischen(); return; } if (verlauf.kanal) verlauf.kanal.senden({ art: "geaendert", id }); })
        .catch(speicherFehler);
    }
  }

  // ---------- Löschen ----------
  const entwurfSatz = (n, wo = "") => (n === 1 ? ` Ein Entwurf${wo} ist noch nicht gespeichert und geht verloren.` : n > 1 ? ` ${n} Entwürfe${wo} sind noch nicht gespeichert und gehen verloren.` : "");

  async function gespraechLoeschenFragen(id, knopf = null) {
    await verwaisteRetten(); // eine Aufnahme aus einem geschlossenen Fenster zählt mit
    const e = verlauf.eintraege.find((x) => x.id === id);
    if (!e) return;
    const g = verlauf.inhalte.get(id);
    const entwuerfe = g ? VERLAUF.offeneEntwuerfe(g.nachrichten) : Number(e.entwuerfe) || 0;
    if (!(await frage("Gespräch löschen?", `„${e.titel}“ wird von diesem Gerät gelöscht.${entwurfSatz(entwuerfe, " darin")}${aufnahmeSatz(offeneAufnahmen(id).length, " darin")} Gespeicherte Notizen bleiben erhalten.`, { ja: "Löschen", gefahr: true }))) { zurueckAuf(knopf); return; }
    if (chat.gespraech.id === id) neuesLeeresZeigen();
    entfernen([id]);
    gespraecheZeigen(knopf);
    toast("Gespräch gelöscht.", { art: "erfolg", dauer: 2500 });
  }

  async function alleGespraecheLoeschenFragen(knopf = null) {
    await listeAuffrischen(); // eine Meldung eines anderen Tabs kann fehlen – Anzahl und Entwürfe frisch zählen
    await verwaisteRetten();
    const anzahl = verlauf.eintraege.length;
    if (!anzahl) return;
    const wer = anzahl === 1 ? "Das Gespräch wird" : `Alle ${anzahl} Gespräche werden`;
    if (!(await frage("Alle Gespräche löschen?", `${wer} von diesem Gerät gelöscht.${entwurfSatz(gesamtEntwuerfe())}${aufnahmeSatz(offeneAufnahmen().length)} Gespeicherte Notizen bleiben erhalten.`, { ja: "Alle löschen", gefahr: true }))) { zurueckAuf(knopf); return; }
    await gespraecheLeeren(knopf);
    toast("Alle Gespräche sind gelöscht.", { art: "erfolg", dauer: 2500 });
  }

  // ---------- Schublade (Handy, Tablet) ----------
  function schubladeOeffnen() {
    if (LAPTOP.matches || el.schublade.open) return;
    gespraecheZeigen();
    el.schublade.classList.remove("schliesst");
    el.schublade.showModal();
    const aktiv = el.schubladeListe.querySelector('[aria-current="true"]');
    if (aktiv) aktiv.scrollIntoView({ block: "nearest" });
    fokusSetzen(aktiv || el.schublade.querySelector("[data-gespraech-neu]"));
  }
  let nachSchliessen = null; // z. B. Fokus ins Eingabefeld, sobald die Schublade zu ist
  /**
   * Fokus zurück auf ☰ (Handy) bzw. in die Seitenleiste (Laptop), wenn er in der Schublade war oder verloren ging.
   * Chromium gibt ihn beim Schließen selbst an ☰ zurück. Safari fokussiert Knöpfe beim Tippen und Klicken nicht und
   * gibt deshalb nichts zurück – bis zum close-Ereignis liegt der Fokus dort schon auf body.
   */
  function fokusNachSchublade() {
    if (el.kopf.hidden || !(fokusVerloren() || el.schublade.contains(document.activeElement))) return;
    fokusSetzen(LAPTOP.matches ? el.seitenGespraeche.querySelector('[aria-current="true"]') || el.seiteNeu : el.kopfMenue);
  }
  function schubladeSchliessen(sofort = false, danach = null) {
    const d = el.schublade;
    if (danach) nachSchliessen = danach;
    if (!d || !d.open) { if (nachSchliessen) { const f = nachSchliessen; nachSchliessen = null; f(); } return; }
    if (d.classList.contains("schliesst")) return;
    const zumachen = () => { d.close(); fokusNachSchublade(); }; // gleich danach – wie Chromium, ohne Lücke bis zum Ereignis
    if (sofort || WENIG_BEWEGUNG.matches) { zumachen(); return; }
    d.classList.add("schliesst");
    let erledigt = false;
    const zu = (e) => {
      if (erledigt || (e && e.target !== d)) return;
      erledigt = true;
      d.removeEventListener("animationend", zu);
      d.classList.remove("schliesst");
      if (d.open) zumachen();
    };
    d.addEventListener("animationend", zu);
    setTimeout(zu, 400); // falls kein animationend kommt
  }
  el.kopfMenue.addEventListener("click", schubladeOeffnen);
  el.schubladeZu.addEventListener("click", () => schubladeSchliessen());
  el.schublade.addEventListener("click", (e) => { if (e.target === el.schublade) schubladeSchliessen(); }); // Tipp neben die Schublade
  // Links „Notizen“ und „Brain“ (v2.9: alle drei Bereiche an einem Ort): Schublade zu, dann wechseln
  for (const a of [el.schubladeNotizen, el.schubladeBrain]) if (a) a.addEventListener("click", () => schubladeSchliessen(true));
  el.schublade.addEventListener("cancel", (e) => { e.preventDefault(); if (!verlauf.umbenennen && !verlauf.escUmbenennen) schubladeSchliessen(); }); // Esc – mit Animation
  el.schublade.addEventListener("close", () => {
    el.schublade.classList.remove("schliesst");
    const danach = nachSchliessen;
    nachSchliessen = null;
    fokusNachSchublade(); // falls die Schublade einmal anders als über schubladeSchliessen zugeht
    if (danach) danach();
  });
  LAPTOP.addEventListener("change", () => { if (LAPTOP.matches) schubladeSchliessen(true); });

  /** Noch nicht gespeicherter Entwurf aus v1 (sessionStorage „puls.entwurf“, Demo „puls.entwurf.demo“) → Karte im Gespräch. */
  function v1EntwurfUebernehmen() {
    const schl = modus.demo ? "puls.entwurf.demo" : "puls.entwurf";
    let alt = null;
    try { alt = JSON.parse(speicher.lesen("sitzung", schl) || "null"); } catch { alt = null; }
    if (!alt || typeof alt !== "object") return;
    speicher.loeschen("sitzung", schl);
    // in ein eigenes Gespräch – das gerade gezeigte nur, wenn es noch leer ist (sonst bekäme es dauerhaft den Titel)
    const g = !chat.gespraech.gespeichert && !chat.nachrichten.length ? chat.gespraech : gespraechAnlegen();
    const rohtext = typeof alt.rohtext === "string" ? alt.rohtext.slice(0, 20000) : "";
    const s = alt.strukturiert && typeof alt.strukturiert === "object" ? alt.strukturiert : null;
    const p = s && (chat.patienten || []).find((x) => x.id === alt.patientId);
    if (p) {
      const strukturiert = {};
      for (const [key] of K.ABSCHNITTE) strukturiert[key] = K.stichpunkte(s[key]);
      strukturiert.unklar = K.stichpunkte(s.unklar);
      lokaleAntwort(`Aus der Vorversion war noch ein Entwurf für **${p.kuerzel}** offen. Prüf ihn bitte – gespeichert wird erst, wenn du auf „Speichern“ tippst.`,
        [{ typ: "entwurf", id: neueId(), patient_id: p.id, kuerzel: p.kuerzel, pseudonym: p.pseudonym || "", rohtext, strukturiert: NL.mitStellen(strukturiert) }], g);
    } else if (rohtext.trim()) {
      // ohne Nutzernachricht wäre das Gespräch „leer“ und ginge beim Neuladen verloren – deshalb ausdrücklich bewahren
      lokaleAntwort(`Aus der Vorversion war noch ein Diktat offen, das nicht gespeichert wurde:\n\n${rohtext.trim()}\n\nDu kannst es kopieren und hier noch einmal schicken.`, [], g, { bewahren: true });
    } else return;
    if (g !== chat.gespraech) toast("Aus der Vorversion war noch etwas offen – es steht als eigenes Gespräch in der Liste.", { dauer: 7000 });
  }

  // ---------- Darstellung ----------
  const nachrichtKnoten = new Map();
  let gezeigtesGespraech = null;

  /** Das offene Gespräch in einem Rutsch aufbauen (neuer Inhalt fertig, dann tauschen – kein leerer Zwischenzustand). */
  function allesZeigen() {
    const neu = document.createDocumentFragment();
    nachrichtKnoten.clear();
    for (const n of chat.nachrichten) {
      const knoten = nachrichtBauen(n);
      knoten.style.animation = "none"; // beim Wiederherstellen nichts einfliegen lassen
      neu.append(knoten);
    }
    el.nachrichten.replaceChildren(neu);
    gezeigtesGespraech = chat.gespraech;
    rahmenAktualisieren();
  }

  /** Fehlende Nachrichten an ihrer Stelle einfügen – ohne vorhandene neu zu bauen (eine Bearbeitung dort bleibt). */
  function nachrichtenAbgleichen() {
    let vorher = null;
    for (const n of chat.nachrichten) {
      let k = nachrichtKnoten.get(n.id);
      if (!k || k.parentNode !== el.nachrichten) {
        k = nachrichtBauen(n);
        k.style.animation = "none";
        if (vorher) vorher.after(k); else el.nachrichten.prepend(k);
      }
      vorher = k;
    }
    rahmenAktualisieren();
  }

  let leisteGespraech = null; // für welches Gespräch die Chip-Leiste zuletzt gezeigt/versteckt wurde
  function rahmenAktualisieren() {
    const leer = !chat.nachrichten.length;
    el.willkommen.hidden = !leer;
    if (!leer && el.chipsLeiste.hidden) {
      el.chipsLeiste.scrollLeft = 0; // erscheint: immer am Anfang („Behandlung diktieren“ ganz)
      // v2.10: nur einblenden, wenn die Leiste im selben Gespräch erscheint (erste Nachricht) – nicht beim Öffnen eines Gesprächs
      // oder beim Zurückkommen (CSS-Animationen starten sonst bei jedem Seitenwechsel neu; Ruhe-Regel aus v2.9)
      if (leisteGespraech === chat.gespraech) {
        el.chipsLeiste.classList.add("leiste-frisch");
        el.chipsLeiste.addEventListener("animationend", () => el.chipsLeiste.classList.remove("leiste-frisch"), { once: true });
      }
    }
    leisteGespraech = chat.gespraech;
    el.chipsLeiste.hidden = leer;
    modusAnzeigen();
    seitenPatientenZeigen();
    if (BRAIN) BRAIN.gespraech.startZeichnen();
  }

  function nachrichtBauen(n) {
    const knoten = document.createElement("div");
    knoten.className = `nachricht von-${n.rolle}`;
    knoten.dataset.id = n.id;
    knoten.innerHTML = n.rolle === "nutzer" ? nutzerHtml(n) : pulsHtml(n);
    nachrichtKnoten.set(n.id, knoten);
    return knoten;
  }

  /**
   * weich (v2.10, „nichts ploppt“): Verwandelt sich eine Karte an Ort und Stelle (Start-Karte → Rezept von Hand, Belege
   * ein/aus, eine neue Karte ersetzt eine alte), gleitet die Höhe der Nachricht vom alten zum neuen Maß, und neue Karten
   * tauchen auf. Ohne „weich“ und bei „Bewegung reduzieren“ wie bisher: sofort.
   */
  function nachrichtNeuZeichnen(n, { weich = false } = {}) {
    if (!chat.nachrichten.includes(n)) return; // gehört zu einem verworfenen Gespräch
    const alt = nachrichtKnoten.get(n.id);
    const sanft = weich && alt && alt.isConnected && !el.chat.hidden && !WENIG_BEWEGUNG.matches && typeof alt.animate === "function";
    const hoeheVorher = sanft ? alt.getBoundingClientRect().height : 0;
    const kartenVorher = alt ? new Set([...alt.querySelectorAll("[data-karte]")].map((x) => x.dataset.karte)) : new Set();
    // Tippt die Nutzerin gerade in einem Feld dieser Nachricht (z. B. Entwurf 1, während ein anderer Tab Entwurf 2
    // abschließt): Feld, Cursor und Höhe nach dem Neuaufbau wiederherstellen – sonst gingen die nächsten Tasten ins Leere
    const a = document.activeElement;
    const feld = alt && alt.isConnected && a && alt.contains(a) && a.matches("textarea[data-abschnitt]") ? a : null;
    const merke = feld && { karte: (feld.closest("[data-karte]") || {}).dataset?.karte, abschnitt: feld.dataset.abschnitt, von: feld.selectionStart, bis: feld.selectionEnd, richtung: feld.selectionDirection, oben: feld.scrollTop };
    const neu = nachrichtBauen(n);
    if (alt && alt.isConnected) alt.replaceWith(neu);
    else el.nachrichten.append(neu);
    neu.style.animation = "none"; // nur neue Nachrichten tauchen auf, Aktualisierungen nicht
    if (!el.chat.hidden && neu.querySelector("textarea")) autoHoeheAlle(neu); // Felder in Bearbeitung behalten ihre Höhe
    if (sanft) {
      for (const x of neu.querySelectorAll("[data-karte]")) if (!kartenVorher.has(x.dataset.karte)) x.classList.add("karte-frisch");
      const hoeheNachher = neu.getBoundingClientRect().height;
      if (Math.abs(hoeheNachher - hoeheVorher) > 4) {
        neu.animate([{ height: `${hoeheVorher}px`, overflow: "clip" }, { height: `${hoeheNachher}px`, overflow: "clip" }], { duration: hoeheNachher > hoeheVorher ? 260 : 200, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
      }
    }
    if (merke) {
      const t = [...neu.querySelectorAll("textarea[data-abschnitt]")].find((x) => x.dataset.abschnitt === merke.abschnitt && (x.closest("[data-karte]") || {}).dataset?.karte === merke.karte);
      if (t) {
        t.focus({ preventScroll: true });
        try { t.setSelectionRange(merke.von, merke.bis, merke.richtung); } catch { /* egal */ }
        t.scrollTop = merke.oben;
      }
    }
  }

  /**
   * Das Häkchen einer Karte nur einmal zeichnen: direkt nach „Speichern“ bzw. „Nochmal senden“ und nur, wenn man zusieht.
   * Ohne „zeichnet“ steht es fertig da – Neuaufbau, Gesprächswechsel und Neuladen zeichnen also nichts neu, und beim
   * Verlassen der Ansicht nimmt beruhigen() die Klasse wieder weg (hidden → sichtbar startete die Animation sonst neu).
   */
  function hakenZeichnen(n, k) {
    const knoten = nachrichtKnoten.get(n.id);
    if (!chat.nachrichten.includes(n) || !knoten || !knoten.isConnected || el.chat.hidden) return;
    const karte = [...knoten.querySelectorAll("[data-karte]")].find((x) => x.dataset.karte === k.id);
    const haken = karte && karte.querySelector(".haken");
    if (haken) haken.classList.add("zeichnet");
  }

  function nutzerHtml(n) {
    const kopf = n.art === "diktat"
      ? `<div class="blase-kopf">${symbol("mikro")}Diktat · ${esc(n.kuerzel || "")}${n.beispiel ? " · Beispiel" : ""}</div>`
      : n.art === "stimme" ? `<div class="blase-kopf">${symbol("mikro")}Gesprochen${n.beispiel ? " · Beispiel" : ""}</div>`
        : n.art === "suche" ? `<div class="blase-kopf">${symbol("suche")}Suche</div>` : "";
    return `<div class="blase">${kopf}${esc(n.text)}</div>`;
  }

  const statusGezeigt = new WeakMap(); // Nachricht → zuletzt gezeigter Status
  function pulsHtml(n) {
    const teile = [];
    if (n.text) teile.push(`<div class="nachricht-text${n.laeuft ? " laeuft" : ""}">${K.formatierterText(n.text)}</div>`);
    for (const k of n.karten || []) teile.push(karteHtml(n, k));
    if (n.quellen && n.quellen.length) {
      teile.push(`<div class="quellen"><span class="augenbraue">Gefundene Notizen</span>${n.quellen.slice(0, 6).map((q) => `<a class="quelle" href="#/notizen/n/${esc(q.id)}">${symbol("dokument")}${esc(q.kuerzel)} · ${esc(K.datumKurz(q.erstellt_am))}</a>`).join("")}</div>`);
    }
    if (BRAIN) { const zusatz = BRAIN.gespraech.nachrichtZusatz(n); if (zusatz) teile.push(zusatz); }
    if (n.fehler) {
      // Kam schon ein Entwurf/Bericht an, fehlt nur Puls’ Text dazu: kein „Nochmal versuchen“ (siehe wiederholen)
      const karte = karteDerAntwort(n);
      const spaeter = !karte && n.nachsenden && n.wiederholbar; // v2.12: am Netz gescheitert – kommt von selbst
      const text = karte ? `Die Antwort von ${MARKE.NAME} ist danach abgebrochen. Der ${karte} ist vollständig angekommen – fehlt noch etwas, frag einfach nochmal.`
        : spaeter ? nachholText() : n.fehlerText || "Da ist etwas schiefgegangen.";
      teile.push(`<div class="hinweis-box${karte || spaeter ? " neutral" : ""}"${spaeter ? " data-wartet" : ""}><div class="hinweis-box-kopf">${symbol(karte ? "info" : spaeter ? "uhr" : "warn")}<span>${esc(text)}</span></div>${n.wiederholbar && !karte ? `<div><button class="knopf sekundaer klein" type="button" data-aktion="wiederholen">${symbol("zuruecksetzen")}${spaeter ? "Jetzt versuchen" : "Nochmal versuchen"}</button></div>` : ""}</div>`);
    }
    if (n.laeuft && n.wartet !== false) {
      const neuerStatus = statusGezeigt.get(n) !== n.status; // gleicher Status wie im letzten Bild: nicht neu einblenden
      statusGezeigt.set(n, n.status);
      teile.push(`<div class="tippen" aria-label="${MARKE.NAME} schreibt"><span class="punkte-tippen"><i></i><i></i><i></i></span>${n.status ? `<span class="status-zeile${neuerStatus ? "" : " ruhig"}">${esc(n.status)}</span>` : ""}</div>`);
    }
    if (!n.laeuft && n.text && !n.fehler && !n.lokal) {
      const liest = vorleseId === n.id;
      teile.push(`<div class="nachricht-aktionen">
        <button class="knopf leise klein" type="button" data-aktion="kopieren" aria-label="Antwort kopieren">${symbol("kopieren")}<span aria-hidden="true">Kopieren</span></button>
        ${SPRACHE ? `<button class="knopf leise klein" type="button" data-aktion="vorlesen" aria-pressed="${liest}" aria-label="${liest ? "Vorlesen stoppen" : "Antwort vorlesen"}">${symbol(liest ? "stopp" : "vorlesen")}<span aria-hidden="true">${liest ? "Stopp" : "Vorlesen"}</span></button>` : ""}
      </div>`);
    }
    return `<div class="avatar" aria-hidden="true">${MARKE.ZEICHEN}</div><div class="nachricht-inhalt">${teile.join("")}</div>`;
  }

  // ---------- Live-Aktualisierung während des Stroms (höchstens einmal pro Bild) ----------
  const ausstehend = new Set();
  let bildAngefragt = false;
  function spaeterZeichnen(n) {
    ausstehend.add(n);
    if (bildAngefragt) return;
    bildAngefragt = true;
    requestAnimationFrame(() => {
      bildAngefragt = false;
      const sichtbar = [...ausstehend].filter((x) => chat.nachrichten.includes(x)); // Antworten eines anderen Gesprächs nicht hier zeigen
      ausstehend.clear();
      if (!sichtbar.length) return;
      const unten = nahUnten();
      const mitKarte = sichtbar.find((x) => (x.karten || []).some((k) => k.typ === "entwurf" || k.typ === "bericht" || k.typ === "aenderung"));
      for (const x of sichtbar) nachrichtNeuZeichnen(x);
      if (!unten || el.chat.hidden) return;
      if (mitKarte) nachrichtZeigen(mitKarte); else nachUntenRollen();
    });
  }
  /** Antwort mit Karte: passt sie nicht ganz in den sichtbaren Bereich, ihren Anfang zeigen (Text + Kartenkopf) – nicht das Ende. */
  function nachrichtZeigen(n) {
    const knoten = nachrichtKnoten.get(n.id);
    if (!knoten) return nachUntenRollen();
    const kopf = el.kopf && !LAPTOP.matches ? el.kopf.getBoundingClientRect().bottom : 0;
    const leiste = document.querySelector(".eingabe-bereich");
    const oben = kopf + 8;
    const unten = (leiste ? leiste.getBoundingClientRect().top : window.innerHeight) - 8;
    const r = knoten.getBoundingClientRect();
    if (r.height > unten - oben) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - oben) });
    else nachUntenRollen();
  }
  const nahUnten = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;
  function nachUntenRollen(sanft = false) {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: sanft && !WENIG_BEWEGUNG.matches ? "smooth" : "auto" });
  }

  // v2.12: Die Nachricht zu einer Aufnahme trägt deren ID – so erkennt ein Neustart, dass ihr Text schon im Gespräch steht
  let idDerNaechsten = null;
  /** Nachricht an ein Gespräch anhängen (Vorgabe: das offene). Nur das offene wird gezeichnet. ruhig: nur mitrollen, wer ohnehin unten steht. */
  function nachrichtHinzufuegen(n, g = chat.gespraech, { ruhig = false } = {}) {
    if (idDerNaechsten && n.rolle === "nutzer") { n.id = idDerNaechsten; idDerNaechsten = null; }
    g.nachrichten.push(n);
    g.geaendert = Date.now();
    if (g === chat.gespraech) {
      const mitrollen = !ruhig || nahUnten();
      el.nachrichten.append(nachrichtBauen(n));
      rahmenAktualisieren();
      requestAnimationFrame(() => { if (!el.chat.hidden && mitrollen) nachUntenRollen(true); });
    }
    gespraechMerken(g);
    return n;
  }

  /** Antwort von Puls ohne Server (Rückfragen bei den Schnellaktionen). */
  function lokaleAntwort(text, karten = [], g = chat.gespraech, extra = {}, optionen = {}) {
    return nachrichtHinzufuegen({ id: neueId(), rolle: "puls", text, karten, lokal: true, ...extra }, g, optionen);
  }

  // ---------- Senden ----------
  /**
   * Eine Nachricht an Puls schicken.
   * text: was die Nutzerin sieht · senden: was Puls bekommt (z. B. mit „Suche in meinen Notizen:“) ·
   * aktion: feste Abläufe (Diktat, Bericht) · art/kuerzel/beispiel: nur für die Anzeige
   * v2.12: g + nebenher – etwas Nachgeschicktes für ein bestimmtes Gespräch; sperrt die Eingabe nicht (siehe nebenbei)
   */
  async function senden({ text, senden: anPuls, aktion = null, art = "", kuerzel = "", beispiel = false, g = chat.gespraech, nebenher = false }) {
    if ((chat.laeuft && !nebenher) || abmeldenLaeuft || !String(text || "").trim()) return;
    // die Antwort gehört fest zu diesem Gespräch (g)
    const nutzer = nachrichtHinzufuegen({ id: neueId(), rolle: "nutzer", text: text.trim(), ...(anPuls ? { senden: anPuls } : {}), art, kuerzel, beispiel }, g, { ruhig: nebenher });
    const puls = nachrichtHinzufuegen({ id: neueId(), rolle: "puls", text: "", karten: [], quellen: [], laeuft: true, wartet: true, status: "" }, g, { ruhig: nebenher });
    const fuerServer = K.verlaufFuerServer(g.nachrichten.filter((n) => n !== puls));
    if (aktion && fuerServer.length) fuerServer[fuerServer.length - 1] = { rolle: "nutzer", text: nutzer.text }; // Diktat pur, ohne Vorsatz
    // freie Fragen bekommen den passenden Kontext aus dem Brain mit (nie Diktat oder Bericht)
    await abwarten(antwortHolen(puls, { nachrichten: fuerServer, ...(aktion ? { aktion } : {}) }, g, { brainFrage: BRAIN && !aktion ? nutzer.text : "", nebenher }));
  }

  async function antwortHolen(puls, body, g = chat.gespraech, { brainFrage = "", nebenher = false } = {}) {
    const abbruch = new AbortController();
    if (nebenher) nebenbei.set(puls, { abbruch, gespraech: g });
    else chat.laeuft = { abbruch, puls, gespraech: g };
    netzfehlerVergessen(puls); // „Nochmal versuchen“, während ein Netzfehler noch vorläufig war
    // falls die Seite mitten in der Antwort neu lädt: erkennbar unterbrochen, mit „Nochmal versuchen“
    puls.unterwegs = SEITE; // v2.12: welche Seite sie holt – ein Diktat holt sonst niemand ein zweites Mal
    delete puls.nachsenden;
    delete puls.unterbrochenVon;
    puls.body = body;
    gespraechMerken(g);
    eingabeAktualisieren();
    let netz = false;
    try {
      if (BRAIN && brainFrage) {
        const brainKontext = await BRAIN.gespraech.kontext(brainFrage, g);
        if (brainKontext) { body = { ...body, brainKontext }; puls.body = body; }
      }
      await chatStrom(body, (e) => ereignis(puls, e, g), abbruch.signal);
    } catch (e) {
      if (e instanceof Abbruch) {
        puls.abgebrochen = true;
        if (!puls.text && !puls.karten.length) puls.text = "Abgebrochen.";
      } else {
        puls.fehler = true;
        puls.fehlerText = e.message;
        puls.wiederholbar = true;
        puls.body = body;
        netz = Boolean(e.netz);
      }
    } finally {
      // Netzfehler: bleibt vorläufig „unterwegs“ gespeichert, bis klar ist, dass die Seite bleibt (siehe netzfehlerBestaetigen)
      if (netz) netzVorlaeufig.set(puls, { g, uhr: setTimeout(() => netzfehlerBestaetigen(puls), NETZ_FRIST) });
      else delete puls.unterwegs;
      if (puls.fehler && karteDerAntwort(puls)) puls.wiederholbar = false; // Karte ist da: nicht wiederholen
      if (puls.fehler && puls.wiederholbar) puls.body = body; // damit „Nochmal versuchen“ auch bei Fehlern mitten im Strom geht
      else delete puls.body;
      // v2.12: am Netz gescheitert – Puls holt die Antwort von selbst nach, sobald die Verbindung wieder da ist
      if (netz && puls.wiederholbar && (puls.nachVersuche || 0) < MAX_NACHHOLEN) puls.nachsenden = true;
      else if (!netz) delete puls.nachVersuche;
      puls.laeuft = false;
      puls.status = "";
      if (nebenbei.delete(puls)) WARTE.angekommen.push({ n: puls, g }); // lief nebenher: sagen, wenn es gerade niemand sieht
      if (chat.laeuft && chat.laeuft.abbruch === abbruch) chat.laeuft = null; // nie eine neuere Antwort freigeben
      g.geaendert = Date.now();
      nachrichtNeuZeichnen(puls);
      eingabeAktualisieren();
      gespraechMerken(g);
      if (g === chat.gespraech && !el.chat.hidden && nahUnten()) nachUntenRollen();
      standZeigen();
      if (!WARTE.laeuft) angekommenSagen(); // beim Nachsenden gesammelt am Ende
      if (!nebenher) nachsenden(); // was solange gewartet hat
    }
  }

  function ereignis(puls, e, g = chat.gespraech) {
    // Brain: Quellen (Knoten), Lücke, Vorschlagskarte
    if (BRAIN && BRAIN.gespraech.ereignis(puls, e, g)) {
      if (e.t === "brain_vorschlag") gespraechMerken(g);
      spaeterZeichnen(puls);
      return;
    }
    switch (e.t) {
      case "text":
        puls.text += String(e.d || "");
        puls.wartet = false;
        break;
      case "status":
        puls.status = String(e.text || "");
        puls.wartet = true;
        break;
      case "quellen": {
        const da = new Set(puls.quellen.map((q) => q.id));
        for (const q of e.notizen || []) if (q && q.id && !da.has(q.id)) { da.add(q.id); puls.quellen.push({ id: q.id, kuerzel: q.kuerzel, erstellt_am: q.erstellt_am }); }
        break;
      }
      case "entwurf":
        // v2.5: die „(unklar)“-Stellen gleich ihren Prüfpunkten zuordnen – so erkennt die Prüfliste später Korrekturen
        if (e.entwurf) puls.karten.push({ typ: "entwurf", id: neueId(), ...e.entwurf, strukturiert: NL.mitStellen(e.entwurf.strukturiert || {}) });
        puls.wartet = true;
        if (g === chat.gespraech && !nebenbei.has(puls) && chat.modus && chat.modus.typ === "diktat") modusSetzen(null); // ein Diktat = ein Entwurf; danach normale Fragen
        break;
      case "bericht":
        if (e.bericht) puls.karten.push({ typ: "bericht", id: neueId(), bericht: e.bericht });
        puls.wartet = true;
        break;
      case "aenderung": {
        // v2.5: Änderungsvorschlag an einer gespeicherten Notiz – gespeichert wird erst mit „Übernehmen“
        const a = e.aenderung;
        if (a && a.notiz_id && Array.isArray(a.aenderungen) && a.aenderungen.length) {
          puls.karten.push({ typ: "aenderung", id: neueId(), notiz_id: a.notiz_id, patient_id: a.patient_id, kuerzel: a.kuerzel, erstellt_am: a.erstellt_am, stand: a.stand, abschnitte: a.abschnitte || {}, aenderungen: a.aenderungen });
        }
        puls.wartet = true;
        break;
      }
      case "abgelehnt":
        puls.text = String(e.text || "");
        puls.wartet = false;
        break;
      case "fehler":
        puls.fehler = true;
        puls.fehlerText = String(e.text || "Da ist etwas schiefgegangen.");
        puls.wiederholbar = true;
        puls.wartet = false;
        break;
      case "fertig":
        puls.wartet = false;
        break;
      default:
        return;
    }
    if (e.t === "entwurf" || e.t === "bericht" || e.t === "aenderung") {
      patientenLaden().catch(() => {});
      // die Karte gleich auf dem Gerät sichern: Chromium meldet ein Neuladen erst nach pagehide als Abbruch – ohne das wäre
      // die schon gezeigte Karte danach weg (gespeichert noch als „unterwegs“: nach dem Neuladen „unterbrochen“, Karte bleibt)
      gespraechMerken(g);
    }
    spaeterZeichnen(puls);
  }

  /**
   * Hat die Antwort schon eine Karte („Entwurf“/„Bericht“)? Sie kommt nur ganz an (eine Zeile im Strom). Dann wird nicht
   * wiederholt: Der Server strukturiert das Diktat neu (zweiter KI-Aufruf, neue Karte mit neuer ID), die alte Karte samt
   * „Gespeichert“ und Korrekturen wäre weg – und entwurfInAblage erkennt die neue nicht (doppelte Notiz).
   */
  function karteDerAntwort(n) {
    const k = (n.karten || []).find((x) => x.typ === "entwurf" || x.typ === "bericht" || x.typ === "aenderung");
    return k ? (k.typ === "bericht" ? "Bericht" : k.typ === "aenderung" ? "Änderungsvorschlag" : "Entwurf") : "";
  }

  async function wiederholen(puls, { g = chat.gespraech, nebenher = false } = {}) {
    if ((chat.laeuft && !nebenher) || puls.laeuft || !puls.body || karteDerAntwort(puls)) return;
    const body = puls.body;
    Object.assign(puls, { text: "", karten: [], quellen: [], fehler: false, fehlerText: "", wiederholbar: false, laeuft: true, wartet: true, status: "", body: undefined });
    nachrichtNeuZeichnen(puls);
    await abwarten(antwortHolen(puls, body, g, { nebenher }));
  }

  // ---------- Schnellaktionen ----------
  async function schnell(art) {
    if (chat.laeuft) return;
    if (jetzigerHash() !== chatHash()) location.hash = chatHash();
    if (art === "heute") { modusSetzen(null); senden({ text: "Was steht heute an?" }); return; }
    if (art === "rezept") { modusSetzen(null); rezeptStarten(null); return; } // v2.6
    if (art === "suche") {
      modusSetzen({ typ: "suche" });
      lokaleAntwort("Wonach soll ich suchen? Zum Beispiel „Theraband“, „Knie“ oder „letzte Notiz von TP-02“.");
      el.text.focus();
      return;
    }
    if (!chat.patienten) chat.patientenFehler = ""; // lädt unten neu: die Auswahl zeigt Platzhalter, nicht den alten Fehler
    if (art === "diktat") {
      modusSetzen(null);
      lokaleAntwort("Für welchen Test-Patienten möchtest du diktieren?", [{ typ: "auswahl", id: neueId(), wahl: "patient", zweck: "diktat" }]);
    }
    if (art === "bericht") {
      modusSetzen(null);
      lokaleAntwort("Für welchen Test-Patienten soll ich den Bericht schreiben?", [{ typ: "auswahl", id: neueId(), wahl: "patient", zweck: "bericht" }]);
    }
    if (!chat.patienten) await patientenLaden().catch(() => {});
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-schnell]");
    if (!b) return;
    schnell(b.dataset.schnell);
    // v2.9: nach dem Tippen auf einen Chip steht die Leiste wieder am Anfang – sonst blieb „…dlung diktieren“ angeschnitten
    if (el.chipsLeiste.contains(b) && el.chipsLeiste.scrollLeft) el.chipsLeiste.scrollTo({ left: 0, behavior: WENIG_BEWEGUNG.matches ? "auto" : "smooth" });
  });

  function modusSetzen(m) {
    const alt = chat.modus;
    chat.modus = m;
    // endet ein Diktat-Modus (✕, Esc, Entwurf da, andere Schnellaktion, neuer Patient): sein Beispiel-Chip wird gesperrt
    if (alt && alt.beispiel && alt.beispiel !== (m && m.beispiel)) {
      const n = chat.nachrichten.find((x) => (x.karten || []).some((k) => k.id === alt.beispiel && !k.benutzt));
      if (n) nachrichtNeuZeichnen(n);
    }
    modusAnzeigen();
    gespraechMerken();
    eingabeAktualisieren();
  }

  // v2.12: Der Platzhalter passt ganz ins Feld – am schmalen Handy stand dort „Frag Puls oder dikti…“
  const SCHMAL = window.matchMedia("(max-width: 359.98px)");
  const HANDY = window.matchMedia("(max-width: 439.98px)");
  for (const breite of [SCHMAL, HANDY]) if (breite.addEventListener) breite.addEventListener("change", () => modusAnzeigen());

  function modusAnzeigen() {
    const m = chat.modus;
    if (m && el.modusPill.hidden) el.modusPill.style.animation = ""; // erscheint: einmal einblenden
    el.modusPill.hidden = !m;
    el.mikro.classList.toggle("lockt", Boolean(m && m.typ === "diktat"));
    if (!m) { el.text.placeholder = SCHMAL.matches ? "Frag oder diktiere …" : `Frag ${MARKE.NAME} oder diktiere …`; return; }
    if (m.typ === "diktat") {
      el.modusSymbol.innerHTML = '<use href="#i-mikro"/>';
      el.modusText.textContent = `Diktat für ${m.kuerzel}${kurzName(m) ? ` · ${kurzName(m)}` : ""}`;
      el.text.placeholder = SCHMAL.matches ? "Sprich oder tipp …" : "Sprechen oder tippen …";
    } else if (m.typ === "interview") {
      el.modusSymbol.innerHTML = '<use href="#i-funke"/>';
      el.modusText.textContent = BRAIN ? BRAIN.gespraech.modusText(m) : "Fragen beantworten";
      el.text.placeholder = HANDY.matches ? "Sprich oder tipp …" : "Antworte per Sprache oder Text …";
    } else if (m.typ === "merken") {
      el.modusSymbol.innerHTML = '<use href="#i-plus"/>';
      el.modusText.textContent = `${MARKE.NAME} etwas beibringen`;
      el.text.placeholder = SCHMAL.matches ? "Was soll ich wissen?" : `Was soll ${MARKE.NAME} wissen?`;
    } else {
      el.modusSymbol.innerHTML = '<use href="#i-suche"/>';
      el.modusText.textContent = "Suche in deinen Notizen";
      el.text.placeholder = "Wonach suchst du?";
    }
  }
  el.modusWeg.addEventListener("click", () => { modusSetzen(null); el.text.focus(); });

  /** v2.9: „Puls etwas beibringen“ (aus dem Brain): Die nächste Nachricht – gesprochen oder getippt – wird zu „Merke dir: …“.
      Puls antwortet wie immer mit einem Vorschlag, den man mit „Übernehmen“ ins Brain stellt. */
  function merkenStarten() {
    if (chat.laeuft) { toast(`Einen Moment – ${MARKE.NAME} antwortet noch.`); return; }
    if (jetzigerHash() !== chatHash()) location.hash = chatHash();
    modusSetzen({ typ: "merken" });
    lokaleAntwort("Was soll ich mir merken? Sag es oder tipp es ein – ich zeige dir dann einen Vorschlag, den du mit „Übernehmen“ ins Brain stellst.");
    if (!GROB) el.text.focus();
  }

  function diktatStarten(patient) {
    // Demo: der Beispiel-Chip gehört zu genau diesem Diktat-Modus – aktiv nur, solange er läuft (wie nach dem Neuladen)
    const beispiel = modus.demo ? { typ: "beispiel", id: neueId() } : null;
    modusSetzen({ typ: "diktat", patient_id: patient.id, kuerzel: patient.kuerzel, pseudonym: patient.pseudonym || "", beispiel: beispiel ? beispiel.id : "" });
    lokaleAntwort(
      `Alles klar, **${patient.kuerzel}**. Halte das Mikrofon gedrückt und erzähl, was ihr in der Behandlung gemacht habt – oder tipp es ein. Ich sortiere es dann in Befund, Maßnahmen, Verlauf und Hausaufgaben.`,
      beispiel ? [beispiel] : [],
    );
    if (!GROB) el.text.focus();
  }

  // ==========================================================
  // 6 Karten im Gespräch: Auswahl, Entwurf, Bericht, Hilfe
  // ==========================================================
  const kurzName = (p) => (PRAXIS.hatStammdaten(p) ? PRAXIS.kennung(p).replace(" · geb. ", " · ") : String(p.pseudonym || "").replace(/^Testfall\s+/i, "").replace(/\s*\(fiktiv\)$/, ""));

  function karteHtml(n, k) {
    if (typeof k.typ === "string" && k.typ.startsWith("brain-")) return BRAIN ? BRAIN.gespraech.karteHtml(n, k) : "";
    if (k.typ === "auswahl") return auswahlHtml(k);
    if (k.typ === "entwurf") return entwurfHtml(k, n);
    if (k.typ === "bericht") return berichtHtml(k);
    if (k.typ === "aenderung") return aenderungHtml(k, n);
    if (k.typ === "rezept-start") return rezeptStartHtml(k);
    if (k.typ === "rezept") return rezeptHtml(k);
    if (k.typ === "hilfe") {
      return `<div class="hinweis-box warn" data-karte="${esc(k.id)}">
        <div class="hinweis-box-kopf">${symbol("mikro")}<span>${esc(k.titel)}</span></div>
        <p>${esc(k.text)}</p>
        ${k.schritte && k.schritte.length ? `<ol>${k.schritte.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>` : ""}
        <div><button class="knopf sekundaer klein" type="button" data-aktion="neu-laden">${symbol("zuruecksetzen")}Seite neu laden</button></div>
      </div>`;
    }
    if (k.typ === "beispiel") {
      const an = !k.benutzt && Boolean(chat.modus && chat.modus.beispiel === k.id); // nur solange sein Diktat-Modus läuft
      return `<div class="chip-gruppe" data-karte="${esc(k.id)}"><button class="chip akzent" type="button" data-aktion="beispiel" ${an ? "" : "disabled"}>${symbol("funke")}Beispieldiktat nehmen</button></div>`;
    }
    if (k.typ === "aufnahme") return aufnahmeHtml(k);
    return "";
  }

  /**
   * v2.12 – Karte einer Aufnahme, die noch nicht angekommen ist (Karten-ID = ID ihres Eintrags in der Warteschlange). Der
   * Stand kommt immer aus der Warteschlange; auf der Karte selbst stehen nur die Endzustände (nachgeschickt, verworfen, leer).
   */
  function aufnahmeHtml(k) {
    const rahmen = (art, sym, kopf, text, knoepfe = "") => `<div class="hinweis-box aufnahme-karte ${art}" data-karte="${esc(k.id)}">
        <div class="hinweis-box-kopf">${sym}<span>${esc(kopf)}</span></div>
        ${text ? `<p>${esc(text)}</p>` : ""}
        ${knoepfe ? `<div class="knopf-reihe links">${knoepfe}</div>` : ""}
      </div>`;
    if (k.erledigt) return `<div class="karte-zustand ok" data-karte="${esc(k.id)}"><span class="haken"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span>Nachgeschickt.</span></div>`;
    if (k.verworfen) return `<div class="karte-zustand" data-karte="${esc(k.id)}">Aufnahme verworfen.</div>`;
    if (k.leer) return rahmen("warn", symbol("mikro"), k.fehlerText || "In der Aufnahme habe ich nichts verstanden.", "Bitte noch einmal aufnehmen.");
    const e = WARTE.eintraege.get(k.id);
    if (!e) return rahmen("warn", symbol("mikro"), "Diese Aufnahme ist nicht mehr auf dem Gerät.", "Sie wurde gelöscht, zum Beispiel beim Abmelden. Bitte noch einmal aufnehmen.");
    const name = `${WS.benennen(e)}${e.dauer ? ` · ${WS.mmss(e.dauer)}` : ""}`;
    const weg = `<button class="knopf leise klein" type="button" data-aktion="aufnahme-verwerfen">Verwerfen</button>`;
    if (WARTE.aktiv.has(k.id)) return rahmen("neutral", '<span class="drehen"></span>', name, "Wird gesendet …", weg);
    const hier = WARTE.ablage && WARTE.ablage.art === "indexeddb" && !e.nurHier;
    const senden = (text, sym) => `<button class="knopf ${e.zustand === "fest" ? "primaer" : "sekundaer"} klein" type="button" data-aktion="aufnahme-senden">${symbol(sym)}${text}</button>`;
    if (e.zustand === "fest") {
      return e.unlesbar ? rahmen("warn", symbol("mikro"), e.fehlerText || "Die Aufnahme lässt sich nicht lesen.", "Bitte noch einmal aufnehmen.", weg)
        : rahmen("warn", symbol("mikro"), e.fehlerText || "Die Aufnahme ist nicht angekommen.", "Die Aufnahme ist noch da – du musst nicht neu sprechen.", senden("Nochmal senden", "zuruecksetzen") + weg);
    }
    if (e.grund === "server" && !NETZ.weg) return rahmen("warn", symbol("uhr"), e.fehlerText || "Das Senden klappt gerade nicht.", `Die Aufnahme ist noch da. ${MARKE.NAME} versucht es gleich wieder von selbst.`, senden("Nochmal senden", "zuruecksetzen") + weg);
    return rahmen("neutral", symbol("uhr"), name, `Wartet – wird gesendet, sobald ${NETZ.weg || e.grund === "netz" ? "Netz da ist" : "es geht"}.${hier ? "" : ` Bitte lass ${MARKE.NAME} so lange offen.`}`, senden("Jetzt senden", "senden") + weg);
  }

  function auswahlHtml(k) {
    const fertig = Boolean(k.gewaehlt);
    if (k.wahl === "berichtart") {
      const art = (wert, titel, sym) => `<button class="chip${k.gewaehlt === wert ? " gewaehlt" : ""}" type="button" data-aktion="waehle" data-wert="${wert}" ${fertig ? "disabled" : ""}>${symbol(sym)}${titel}</button>`;
      return `<div class="auswahl-karte" data-karte="${esc(k.id)}"><div class="chip-gruppe">${art("verlauf", "Verlaufsbericht", "bericht")}${art("zusammenfassung", "Zusammenfassung", "dokument")}</div></div>`;
    }
    if (!chat.patienten && chat.patientenFehler && NETZ.weg && k.zweck === "diktat") { // v2.12: kein Netz hält niemanden vom Diktieren ab
      const liste = chat.bekannte || [];
      const chip = (p) => `<button class="chip${k.gewaehlt === p.id ? " gewaehlt" : ""}" type="button" data-aktion="waehle" data-wert="${esc(p.id)}" ${fertig ? "disabled" : ""}>${esc(p.kuerzel)}</button>`;
      const chips = liste.length ? `<div class="chip-gruppe">${liste.map(chip).join("")}</div>` : "";
      if (fertig && chips) return `<div class="auswahl-karte" data-karte="${esc(k.id)}">${chips}</div>`;
      return `<div class="hinweis-box neutral" data-karte="${esc(k.id)}"><div class="hinweis-box-kopf">${symbol("offline")}<span>Kein Netz – diktieren geht trotzdem.</span></div>
        <p>${liste.length ? "Wähle, um wen es geht. Oder halte einfach das Mikrofon gedrückt und nenn zuerst das Kürzel" : "Halte das Mikrofon gedrückt und nenn zuerst das Kürzel"}, zum Beispiel „TP-01“. ${MARKE.NAME} schickt das Diktat, sobald Netz da ist.</p>${chips}</div>`;
    }
    if (!chat.patienten && chat.patientenFehler) {
      return `<div class="hinweis-box" data-karte="${esc(k.id)}"><div class="hinweis-box-kopf">${symbol("warn")}<span>Die Test-Patienten konnten nicht geladen werden.</span></div>
        <p>${esc(chat.patientenFehler)}</p><div><button class="knopf sekundaer klein" type="button" data-aktion="patienten-neu-laden">${symbol("zuruecksetzen")}Nochmal versuchen</button></div></div>`;
    }
    if (!chat.patienten) {
      return `<div class="auswahl-karte" data-karte="${esc(k.id)}"><div class="chip-gruppe"><span class="skelett chip-skelett"></span><span class="skelett chip-skelett"></span><span class="skelett chip-skelett"></span></div></div>`;
    }
    const ohneNotiz = (p) => k.zweck === "bericht" && !(p.anzahl > 0); // Bericht braucht mindestens eine Notiz
    const chips = chat.patienten.map((p) => `<button class="chip${k.gewaehlt === p.id ? " gewaehlt" : ""}" type="button" data-aktion="waehle" data-wert="${esc(p.id)}" ${fertig || ohneNotiz(p) ? "disabled" : ""}${ohneNotiz(p) ? ' title="Noch keine Notiz – kein Bericht möglich"' : ""}><strong>${esc(p.kuerzel)}</strong>${ohneNotiz(p) ? '<span class="stumm">noch keine Notiz</span>' : kurzName(p) ? `<span class="stumm">${esc(kurzName(p))}</span>` : ""}</button>`).join("");
    return `<div class="auswahl-karte" data-karte="${esc(k.id)}"><div class="chip-gruppe">${chips}
      ${k.zweck === "bericht" ? "" : `<button class="chip akzent" type="button" data-aktion="neuer-patient" ${fertig ? "disabled" : ""}>${symbol("person-plus")}Neuer Test-Patient</button>`}</div></div>`;
  }

  /** Beim Bearbeiten: Prüfpunkte als Textfeld – geklärte Punkte einfach löschen, dann verschwindet auch „zu prüfen“. */
  function pruefenFeld(wert, zeilen) {
    return `<section class="abschnitt pruefen"><label class="feld"><span class="augenbraue">${symbol("warn", "klein")}Bitte prüfen – Geklärtes einfach löschen</span>
      <textarea class="eingabefeld" data-abschnitt="unklar" rows="${Math.max(2, zeilen)}" placeholder="Ein Punkt pro Zeile">${esc(wert)}</textarea></label></section>`;
  }

  /**
   * v2.5 „Bitte prüfen“ als Liste zum Abhaken: Zähler „2 von 3 erledigt“, Erledigtes dezent durchgestrichen. Ist die
   * „(unklar)“-Stelle im Text korrigiert, ist der Punkt von selbst erledigt (Häkchen gesetzt, nicht abwählbar).
   */
  function prueflisteHtml(s) {
    const st = NL.status(s);
    if (!st.gesamt) return "";
    const alles = st.erledigt === st.gesamt;
    const zeilen = st.punkte.map((p) => `<li class="pruefpunkt${p.erledigt ? " erledigt" : ""}${p.auto ? " auto" : ""}">
        <label class="pruef-haken"><input type="checkbox" data-pruefpunkt="${esc(p.punkt)}"${p.erledigt ? " checked" : ""}${p.auto ? " disabled" : ""}><span class="pruef-kasten" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
        <span class="pruef-text">${K.mitUnklar(p.punkt)}${p.auto ? '<span class="pruef-auto">im Text korrigiert</span>' : ""}</span></label></li>`).join("");
    return `<section class="abschnitt pruefen${alles ? " alles-erledigt" : ""}" data-pruefliste>
      <div class="pruefen-kopf"><h3 class="augenbraue">${symbol(alles ? "haken" : "warn", "klein")}Bitte prüfen</h3><span class="pruefen-zaehler">${st.erledigt} von ${st.gesamt} erledigt</span></div>
      <ul class="pruefliste">${zeilen}</ul></section>`;
  }

  /** v2.5 Änderungsvorschlag: betroffene Abschnitte, nur die geänderten Zeilen hervorgehoben (Vorher/Nachher). */
  function aenderungHtml(k, n = {}) {
    const titel = Object.fromEntries(K.ABSCHNITTE);
    const datum = k.erstellt_am ? K.datum(k.erstellt_am) : "";
    const meta = k.uebernommen ? "übernommen" : k.verworfen ? "verworfen" : k.fehlt ? "Notiz gelöscht" : k.veraltet ? "passt nicht mehr" : "noch nicht übernommen";
    const kopf = `<header class="karte-kopf"><span class="karte-kachel">${symbol("stift")}</span>
      <div class="karte-kopf-text"><span class="karte-titel">Änderungsvorschlag · ${esc(k.kuerzel || "")}</span><span class="karte-meta">${datum ? `Notiz vom ${esc(datum)} · ` : ""}${meta}</span></div></header>`;
    if (k.uebernommen) {
      return `<article class="karte gespraechs-karte karte-aenderung erledigt mit-streifen" data-karte="${esc(k.id)}">${kopf}
        <div class="karte-zustand ok"><span class="haken"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span>In die Notiz übernommen</span></div>
        <div class="knopf-reihe links"><a class="knopf sekundaer klein" href="#/notizen/n/${esc(k.uebernommen)}">${symbol("dokument")}Notiz ansehen</a></div></article>`;
    }
    if (k.verworfen) return `<article class="karte gespraechs-karte karte-aenderung erledigt verworfen" data-karte="${esc(k.id)}" tabindex="-1">${kopf}<div class="karte-zustand">Vorschlag verworfen – die Notiz bleibt, wie sie ist.</div></article>`;
    const zeile = (z) => {
      if (z.art === "gleich") return `<li class="diff-zeile gleich">${K.mitUnklar(z.text)}</li>`;
      if (z.art === "neu") return `<li class="diff-zeile neu"><span class="diff-marke">Neu</span><ins>${K.mitUnklar(z.text)}</ins></li>`;
      if (z.art === "weg") return `<li class="diff-zeile weg"><span class="diff-marke">Entfällt</span><del>${K.mitUnklar(z.text)}</del></li>`;
      const d = z.diff;
      return `<li class="diff-zeile geaendert"><span class="diff-marke">Vorher</span><del>${K.mitUnklar(d.vorn)}<mark class="diff-teil">${K.mitUnklar(d.alt)}</mark>${K.mitUnklar(d.hinten)}</del>
        <span class="diff-marke">Nachher</span><ins>${K.mitUnklar(d.vorn)}<mark class="diff-teil">${K.mitUnklar(d.neu)}</mark>${K.mitUnklar(d.hinten)}</ins></li>`;
    };
    const abschnitte = NL.vorherNachher(k.abschnitte, k.aenderungen).map((a) => `<section class="abschnitt"><h3 class="augenbraue">${esc(titel[a.abschnitt] || a.abschnitt)}</h3><ul class="diff-liste">${a.zeilen.map(zeile).join("")}</ul></section>`).join("");
    const gesperrt = n.laeuft ? ` disabled title="${MARKE.NAME} schreibt noch …"` : "";
    const hinweis = k.fehlt ? '<div class="hinweis-box warn"><div class="hinweis-box-kopf">' + symbol("warn") + "<span>Diese Notiz gibt es nicht mehr – sie wurde gelöscht.</span></div></div>"
      : k.veraltet ? '<div class="hinweis-box warn"><div class="hinweis-box-kopf">' + symbol("warn") + `<span>Die Notiz wurde inzwischen geändert – dieser Vorschlag passt nicht mehr. Frag ${MARKE.NAME} bitte noch einmal.</span></div></div>`
        : '<p class="karte-hinweis">Das Original-Diktat bleibt unverändert.</p>';
    const fuss = k.fehlt || k.veraltet
      ? `<button class="knopf leise klein" type="button" data-aktion="aenderung-verwerfen">Schließen</button>`
      : `<button class="knopf primaer klein" type="button" data-aktion="aenderung-uebernehmen"${gesperrt}>${symbol("haken")}Übernehmen</button>
         <button class="knopf sekundaer klein" type="button" data-aktion="aenderung-verwerfen"${gesperrt}>Verwerfen</button>`;
    return `<article class="karte gespraechs-karte karte-aenderung mit-streifen" data-karte="${esc(k.id)}">${kopf}<div class="abschnitte">${abschnitte}</div>${hinweis}<footer class="karte-fuss">${fuss}</footer></article>`;
  }

  function punkteHtml(liste) {
    return `<ul class="punkte">${liste.map((p) => `<li>${K.mitUnklar(p)}</li>`).join("")}</ul>`;
  }

  function entwurfHtml(k, n = {}) {
    const s = k.strukturiert || {};
    const gesperrt = n.laeuft ? ` disabled title="${MARKE.NAME} schreibt noch …"` : "";
    const wartet = VERLAUF.speichernWartet(k) && !k.bearbeiten; // v2.12: Speichern ist am Netz gescheitert, Puls holt es nach
    const meta = k.gespeichert ? "gespeichert" : k.verworfen ? "verworfen" : wartet ? "wartet aufs Speichern" : "noch nicht gespeichert";
    const offen = !k.gespeichert && !k.verworfen && !k.bearbeiten && !(wartet && k.speichert);
    const kopf = `<header class="karte-kopf"><span class="karte-kachel">${symbol("dokument")}</span>
      <div class="karte-kopf-text"><span class="karte-titel">Notiz-Entwurf · ${esc(k.kuerzel)}</span><span class="karte-meta">${esc(kurzName(k) || "Test-Patient")} · ${meta}</span></div>
      ${offen ? `<button class="rund-knopf" type="button" data-aktion="entwurf-verwerfen" aria-label="Entwurf verwerfen" title="Verwerfen">${symbol("muell")}</button>` : ""}</header>`;
    if (k.gespeichert) {
      return `<article class="karte gespraechs-karte karte-entwurf erledigt mit-streifen" data-karte="${esc(k.id)}">${kopf}
        <div class="karte-zustand ok"><span class="haken"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span>Gespeichert bei ${esc(k.kuerzel)}</span></div>
        <div class="knopf-reihe links"><a class="knopf sekundaer klein" href="#/notizen/n/${esc(k.gespeichert)}">${symbol("dokument")}Notiz ansehen</a><button class="knopf leise klein" type="button" data-aktion="entwurf-pdf">${symbol("pdf")}PDF</button></div>
      </article>`;
    }
    if (k.verworfen) {
      return `<article class="karte gespraechs-karte karte-entwurf erledigt verworfen" data-karte="${esc(k.id)}" tabindex="-1">${kopf}<div class="karte-zustand">Dieser Entwurf wurde verworfen.</div></article>`;
    }
    const abschnitte = K.ABSCHNITTE.map(([key, titel]) => {
      const liste = K.stichpunkte(s[key]);
      if (k.bearbeiten) {
        const wert = k.bearbeitung && typeof k.bearbeitung[key] === "string" ? k.bearbeitung[key] : liste.join("\n");
        return `<section class="abschnitt"><label class="feld"><span class="augenbraue">${titel}</span>
          <textarea class="eingabefeld" data-abschnitt="${key}" rows="${Math.max(2, liste.length)}" placeholder="Ein Stichpunkt pro Zeile">${esc(wert)}</textarea></label></section>`;
      }
      return `<section class="abschnitt"><h3 class="augenbraue">${titel}</h3>${liste.length ? punkteHtml(liste) : '<p class="abschnitt-leer">Nichts notiert</p>'}</section>`;
    }).join("");
    const unklar = K.stichpunkte(s.unklar);
    const pruefenWert = k.bearbeitung && typeof k.bearbeitung.unklar === "string" ? k.bearbeitung.unklar : unklar.join("\n");
    const pruefen = !unklar.length ? ""
      : k.bearbeiten ? pruefenFeld(pruefenWert, unklar.length)
        : prueflisteHtml(s);
    const fuss = k.bearbeiten
      ? `<button class="knopf primaer klein" type="button" data-aktion="entwurf-uebernehmen">${symbol("haken")}Übernehmen</button>
         <button class="knopf leise klein" type="button" data-aktion="entwurf-abbrechen">Abbrechen</button>`
      : `<button class="knopf primaer klein" type="button" data-aktion="entwurf-speichern"${wartet && k.speichert ? " disabled" : gesperrt}>${wartet && k.speichert ? '<span class="drehen"></span>Speichere …' : `${symbol("haken")}${wartet ? "Jetzt speichern" : "Speichern"}`}</button>
         <button class="knopf sekundaer klein" type="button" data-aktion="entwurf-bearbeiten"${wartet && k.speichert ? " disabled" : gesperrt}>${symbol("stift")}Bearbeiten</button>`;
    const warteZeile = wartet ? `<div class="karte-warten">${symbol("uhr")}<span>${NETZ.weg ? "Kein Netz – der Entwurf ist auf diesem Gerät sicher und wird gespeichert, sobald die Verbindung wieder da ist." : "Der Entwurf ist auf diesem Gerät sicher und wird gleich gespeichert."}</span></div>` : "";
    const original = k.rohtext && !k.bearbeiten ? `<details class="original"><summary>${symbol("rechts")}Original-Diktat</summary><p>${esc(k.rohtext)}</p></details>` : "";
    return `<article class="karte gespraechs-karte karte-entwurf mit-streifen" data-karte="${esc(k.id)}">${kopf}<div class="abschnitte">${abschnitte}${pruefen}</div>${original}${warteZeile}<footer class="karte-fuss">${fuss}</footer></article>`;
  }

  function zeitraum(b) {
    const von = K.datum(b.von);
    const bis = K.datum(b.bis);
    return von === bis ? von : `${K.datumKurz(b.von)}–${bis}`;
  }

  function berichtHtml(k) {
    const b = k.bericht || {};
    if (b.format === 3) return berichtHtmlV3(k);
    if (b.format === 2) return berichtHtmlV2(k);
    const abschnitt = (titel, liste, leerText) => `<section class="abschnitt"><h3 class="augenbraue">${titel}</h3>${liste && liste.length ? punkteHtml(liste) : `<p class="abschnitt-leer">${leerText}</p>`}</section>`;
    const verlauf = b.art === "verlauf"
      ? `<section class="abschnitt"><h3 class="augenbraue">Verlauf</h3>${(b.verlauf || []).length ? `<ol class="zeitleiste">${b.verlauf.map((v) => `<li class="zeitpunkt"><span class="zeitpunkt-datum">${esc(K.datum(v.datum))}</span>${punkteHtml(v.punkte || [])}</li>`).join("")}</ol>` : '<p class="abschnitt-leer">Nichts notiert</p>'}</section>`
      : "";
    const offen = (b.offen || []).length ? `<section class="abschnitt pruefen"><h3 class="augenbraue">${symbol("warn", "klein")}Offene Punkte</h3>${punkteHtml(b.offen)}</section>` : "";
    return `<article class="karte gespraechs-karte karte-bericht mit-streifen" data-karte="${esc(k.id)}">
      <header class="karte-kopf"><span class="karte-kachel">${symbol("bericht")}</span>
        <div class="karte-kopf-text"><span class="karte-titel">${esc(b.titel || "Bericht")} · ${esc(b.kuerzel || "")}</span>
        <span class="karte-meta">${b.anzahl === 1 ? "1 Notiz" : `${esc(b.anzahl || 0)} Notizen`} · ${esc(zeitraum(b))}</span></div></header>
      <div class="abschnitte">${abschnitt("Zusammenfassung", b.zusammenfassung, "Nichts notiert")}${verlauf}${abschnitt("Aktuelle Hausaufgaben", b.hausaufgaben, "Keine Hausaufgaben notiert")}${offen}</div>
      <footer class="karte-fuss"><button class="knopf primaer klein" type="button" data-aktion="bericht-pdf">${symbol("pdf")}Als PDF</button>
        <button class="knopf sekundaer klein" type="button" data-aktion="bericht-kopieren">${symbol("kopieren")}Text kopieren</button></footer>
    </article>`;
  }

  function entwurfAlsText(k) {
    const s = k.strukturiert || {};
    const zeilen = [`Notiz-Entwurf · ${k.kuerzel}${k.gespeichert ? " (gespeichert)" : ""}`];
    for (const [key, titel] of K.ABSCHNITTE) {
      const liste = K.stichpunkte(s[key]);
      if (liste.length) zeilen.push("", titel, ...liste.map((x) => `- ${x}`));
    }
    const unklar = K.stichpunkte(s.unklar);
    if (unklar.length) zeilen.push("", "Bitte prüfen", ...unklar.map((x) => `- ${x}`));
    return zeilen.join("\n");
  }
  /** Antwort als Text – mit Entwürfen und Berichten, die darunter als Karte stehen. */
  function nachrichtAlsText(n) {
    const karten = (n.karten || []).map((k) => (k.typ === "entwurf" && !k.verworfen ? entwurfAlsText(k) : k.typ === "bericht" ? berichtAlsText(k.bericht || {}) : "")).filter(Boolean);
    return [K.ohneFormat(n.text || ""), ...karten].filter((x) => x.trim()).join("\n\n");
  }

  function berichtAlsText(b) {
    if (b.format === 2 || b.format === 3) return PRAXIS.berichtAlsText(b);
    const zeilen = [`${b.titel} · ${b.kuerzel}${b.pseudonym ? ` · ${b.pseudonym}` : ""}`, `${b.anzahl === 1 ? "1 Notiz" : `${b.anzahl} Notizen`} · ${zeitraum(b)}`, "", "Zusammenfassung", ...(b.zusammenfassung || []).map((p) => `- ${p}`)];
    if (b.art === "verlauf") {
      zeilen.push("", "Verlauf");
      for (const v of b.verlauf || []) zeilen.push(`${K.datum(v.datum)}`, ...(v.punkte || []).map((p) => `- ${p}`));
    }
    zeilen.push("", "Aktuelle Hausaufgaben", ...((b.hausaufgaben || []).length ? b.hausaufgaben.map((p) => `- ${p}`) : ["- keine notiert"]));
    if ((b.offen || []).length) zeilen.push("", "Offene Punkte", ...b.offen.map((p) => `- ${p}`));
    zeilen.push("", "Testversion – Testdaten · KI-Entwurf, fachlich zu prüfen");
    return zeilen.join("\n");
  }

  // ==========================================================
  // 6b v2.6 – Rezept per Foto, Akte, einheitlicher Bericht (Feedback Philipp, 09.12.2026)
  // ==========================================================
  /** Ein Berichtsformat für alle Krankheitsbilder: Patient gewählt → Bericht anfordern (keine Auswahl mehr). */
  function berichtAnfordern(p) {
    senden({ text: `Therapiebericht für ${p.kuerzel}`, senden: `Erstelle den Therapiebericht für ${p.kuerzel}.`, aktion: { typ: "bericht", patient_id: p.id, art: "bericht" } });
  }

  const quelleHtml = (q) => `<a class="quelle-s" href="#/notizen/n/${esc(q.notiz_id)}" title="Sitzung ${esc(q.nr)} am ${esc(K.datum(q.datum))}">S${esc(q.nr)} · ${esc(K.datumKurz(q.datum))}</a>`;
  function berichtHtmlV2(k) {
    const b = k.bericht || {};
    const v = b.verordnung;
    const fehlt = (wert, was) => (wert ? esc(wert) : `<span class="fehlt">${esc(was)} fehlt</span>`);
    const kopf = `<dl class="bericht-kopf">
      ${b.patient ? `<div><dt>Patient</dt><dd>${esc(b.patient.name)}${b.patient.geburtsdatum ? `, geb. ${esc(PRAXIS.datumDeutsch(b.patient.geburtsdatum))}` : ""}</dd></div>` : ""}
      <div><dt>Diagnose laut Rezept</dt><dd>${fehlt(v && v.diagnose ? `${v.diagnose}${v.icd10 && v.icd10.length ? ` (${v.icd10.join(", ")})` : ""}` : "", "Diagnose")}</dd></div>
      <div><dt>Rezeptdatum</dt><dd>${fehlt(v && v.rezeptdatum ? PRAXIS.datumDeutsch(v.rezeptdatum) : "", "Rezeptdatum")}</dd></div>
      ${v && (v.heilmittel || v.anzahl) ? `<div><dt>Verordnet</dt><dd>${esc([v.heilmittel, v.anzahl ? `${v.anzahl} Einheiten` : "", v.frequenz].filter(Boolean).join(", "))}</dd></div>` : ""}
    </dl>`;
    const abschnitte = (b.abschnitte || []).map((a) => `<section class="abschnitt${a.id === "offen" ? " pruefen" : ""}"><h3 class="augenbraue">${a.id === "offen" ? symbol("warn", "klein") : ""}${esc(a.titel)}</h3>
      ${a.punkte.length ? `<ul class="punkte mit-quellen">${a.punkte.map((pt) => `<li>${K.mitUnklar(pt.text)}${pt.quellen.length ? `<span class="quellen-s">${pt.quellen.map(quelleHtml).join("")}</span>` : ""}</li>`).join("")}</ul>` : '<p class="abschnitt-leer">Nichts notiert</p>'}</section>`).join("");
    const vd = b.verdichtung;
    const verdichtet = vd && (vd.kern || vd.nurDatum) ? ` · ${vd.voll} vollständig, ${vd.kern + vd.nurDatum} verdichtet gelesen` : "";
    return `<article class="karte gespraechs-karte karte-bericht mit-streifen" data-karte="${esc(k.id)}">
      <header class="karte-kopf"><span class="karte-kachel">${symbol("bericht")}</span>
        <div class="karte-kopf-text"><span class="karte-titel">${esc(b.titel || "Therapiebericht")} · ${esc(b.kuerzel || "")}</span>
        <span class="karte-meta">${b.anzahl === 1 ? "1 Sitzung" : `${esc(b.anzahl || 0)} Sitzungen`} · ${esc(zeitraum(b))}${esc(verdichtet)}</span></div></header>
      ${kopf}
      ${b.fehlt && b.fehlt.length ? `<div class="hinweis-box warn"><div class="hinweis-box-kopf">${symbol("warn")}<span>Im Kopf fehlt ${esc(b.fehlt.join(" und "))} – bitte das Rezept in der Akte von ${esc(b.kuerzel)} ergänzen.</span></div></div>` : ""}
      <div class="abschnitte">${abschnitte}</div>
      <p class="karte-hinweis">S = Sitzung, älteste zuerst. Tipp auf eine Quelle öffnet die Notiz.</p>
      <footer class="karte-fuss"><button class="knopf primaer klein" type="button" data-aktion="bericht-pdf">${symbol("pdf")}Als PDF</button>
        <button class="knopf sekundaer klein" type="button" data-aktion="bericht-kopieren">${symbol("kopieren")}Text kopieren</button></footer>
    </article>`;
  }

  /** v2.10: kleine Linie der Zwischenwerte (nur, wenn es mindestens drei Zahlen gibt) – Farbe aus dem CSS. */
  function linieSvg(m) {
    const z = m.werte.map((w) => w.zahl);
    if (!m.linie || z.some((x) => x === null)) return "";
    const min = Math.min(...z), max = Math.max(...z), B = 64, H = 18;
    const pkt = z.map((x, i) => `${((i / Math.max(1, z.length - 1)) * (B - 4) + 2).toFixed(1)},${(max === min ? H / 2 : H - 2 - ((x - min) / (max - min)) * (H - 4)).toFixed(1)}`);
    const [ex, ey] = pkt[pkt.length - 1].split(",");
    return `<svg class="mess-linie" viewBox="0 0 ${B} ${H}" aria-hidden="true" focusable="false"><polyline points="${pkt.join(" ")}"/><circle cx="${ex}" cy="${ey}" r="2"/></svg>`;
  }
  /** Belege einer Angabe: einzelne Sitzungen als Chip (Tipp öffnet die Notiz), drei und mehr in Folge als ein Bereich. */
  function belegHtml(quellen) {
    if (!quellen || !quellen.length) return "";
    const l = [...quellen].sort((x, y) => x.nr - y.nr);
    const chip = (q, inhalt, titel) => (q.notiz_id
      ? `<a class="quelle-s" href="#/notizen/n/${esc(q.notiz_id)}" title="${esc(titel)}">${inhalt}</a>`
      : `<span class="quelle-s" title="${esc(titel)}">${inhalt}</span>`);
    const teile = [];
    for (let i = 0; i < l.length; i++) {
      let j = i;
      while (j + 1 < l.length && l[j + 1].nr === l[j].nr + 1) j++;
      if (j - i >= 2) {
        teile.push(chip(l[i], `S${esc(l[i].nr)}–${esc(l[j].nr)} · ${esc(K.datumKurz(l[i].datum))}–${esc(K.datumKurz(l[j].datum))}`, `Sitzungen ${l[i].nr} bis ${l[j].nr}, ${K.datum(l[i].datum)} bis ${K.datum(l[j].datum)}`));
        i = j;
      } else teile.push(chip(l[i], `S${esc(l[i].nr)} · ${esc(K.datumKurz(l[i].datum))}`, `Sitzung ${l[i].nr} am ${K.datum(l[i].datum)}`));
    }
    return `<span class="quellen-s">${teile.join("")}</span>`;
  }
  /**
   * v2.10 Therapiebericht (Format 3): für eine Ärztin, die 30 Sekunden draufschaut. Kopf mit Praxis und Berichtsdatum,
   * Rezepte mit ihren Sitzungen, Messwerte Beginn → Ende, Patientenangaben in Anführungszeichen. Quellen erst mit
   * „Belege zeigen“ (k.belege) – nachprüfbar, aber nicht im Text.
   */
  function berichtHtmlV3(k) {
    const b = k.bericht || {};
    const v = b.verordnung;
    const belege = Boolean(k.belege);
    const fehlt = (wert, was) => (wert ? esc(wert) : `<span class="fehlt">${esc(was)} fehlt</span>`);
    const praxis = b.praxis || {};
    const kopf = `<dl class="bericht-kopf">
      <div><dt>Praxis</dt><dd>${esc(praxis.name || "PhysioWorks")}${praxis.zusatz ? `<span class="stumm zeile">${esc(praxis.zusatz)}</span>` : ""}</dd></div>
      ${b.therapeut ? `<div><dt>Therapeut/in</dt><dd>${esc(b.therapeut)}</dd></div>` : ""}
      <div><dt>Berichtsdatum</dt><dd>${esc(K.datum(b.erstellt_am))}</dd></div>
      ${b.patient ? `<div><dt>Patient</dt><dd>${esc(b.patient.name)}${b.patient.geburtsdatum ? `, geb. ${esc(PRAXIS.datumDeutsch(b.patient.geburtsdatum))}` : ""}</dd></div>` : ""}
      <div class="breit"><dt>Diagnose laut Rezept</dt><dd>${fehlt(v && v.diagnose ? `${v.diagnose}${v.icd10 && v.icd10.length ? ` (${v.icd10.join(", ")})` : ""}` : "", "Diagnose")}</dd></div>
    </dl>`;
    const rezepte = (b.rezepte || []).map((r) => `<li><span class="rezept-zeile-titel">${r.rezeptdatum ? `Rezept vom ${esc(PRAXIS.datumDeutsch(r.rezeptdatum))}` : '<span class="fehlt">Rezeptdatum fehlt</span>'}</span>
        <span class="stumm">${esc([r.heilmittel, r.anzahl ? `${r.anzahl} Einheiten` : "", r.frequenz].filter(Boolean).join(" · ") || "–")}</span>
        <span class="rezept-zeile-sitzungen">${r.sitzungen.length ? `Sitzungen ${esc(PRAXIS.bereiche(r.sitzungen))}${r.anzahl ? ` <span class="stumm">(${r.sitzungen.length} von ${esc(r.anzahl)})</span>` : ""}` : '<span class="stumm">noch keine Sitzung</span>'}</span></li>`);
    if ((b.ohne_rezept || []).length) rezepte.push(`<li class="warn"><span class="rezept-zeile-titel">${symbol("warn", "klein")}Ohne Rezept</span><span class="stumm">keinem Rezept zuzuordnen</span><span class="rezept-zeile-sitzungen">Sitzungen ${esc(PRAXIS.bereiche(b.ohne_rezept))}</span></li>`);
    const rezeptBlock = `<section class="abschnitt bericht-rezepte"><h3 class="augenbraue">Behandlung · ${b.anzahl === 1 ? "1 Sitzung" : `${esc(b.anzahl || 0)} Sitzungen`}, ${esc(zeitraum(b))}</h3>${rezepte.length ? `<ul class="rezept-zeilen">${rezepte.join("")}</ul>` : '<p class="abschnitt-leer">Kein Rezept gespeichert</p>'}</section>`;
    const punkt = (pt) => `<li${pt.patient ? ' class="angabe-patient"' : ""}>${pt.patient ? `„${K.mitUnklar(pt.text)}“` : K.mitUnklar(pt.text)}${belege && !pt.art ? belegHtml(pt.quellen) : ""}</li>`;
    const messwerte = (b.messwerte || []).map((m) => {
      const ein = (w) => K.mitUnklar(PRAXIS.wertMitEinheit(w, m.einheit));
      const werte = m.werte.length > 1 ? `${ein(m.beginn)}<span class="pfeil" aria-label="bis">→</span><strong>${ein(m.ende)}</strong>` : `${ein(m.beginn)} <span class="stumm">(nur einmal gemessen)</span>`;
      return `<li><span class="mess-name">${esc(m.name)}</span><span class="mess-werte">${werte}</span>${linieSvg(m)}${belege ? belegHtml(m.werte.map((w) => ({ nr: w.nr, datum: w.datum, notiz_id: "" }))) : ""}</li>`;
    }).join("");
    const abschnitte = (b.abschnitte || []).map((a) => {
      const warn = a.id === "offen";
      const punkte = PRAXIS.punkteZumZeigen(a); // fehlende Empfehlung nur im Abschnitt „Empfehlung“, nicht noch einmal unten
      if (warn && !punkte.length) return "";
      const mess = a.id === "verlauf" && messwerte ? `<ul class="messwerte" aria-label="Messwerte, Beginn und Ende">${messwerte}</ul>` : "";
      const leer = a.id === "empfehlung" ? `<p class="abschnitt-leer warnung">${esc(PRAXIS.OHNE_EMPFEHLUNG)}</p>` : `<p class="abschnitt-leer">${esc(PRAXIS.leerText(b, a))}</p>`;
      return `<section class="abschnitt${warn ? " pruefen" : ""}" data-abschnitt-id="${esc(a.id)}"><h3 class="augenbraue">${warn ? symbol("warn", "klein") : ""}${esc(a.titel)}</h3>${mess}
        ${punkte.length ? `<ul class="punkte">${punkte.map(punkt).join("")}</ul>` : mess ? "" : leer}</section>`;
    }).join("");
    const mitPatient = (b.abschnitte || []).some((a) => a.punkte.some((p) => p.patient));
    const legende = [mitPatient ? "„…“ = Angabe des Patienten" : "", belege ? "S = Sitzung, älteste zuerst – Tipp öffnet die Notiz" : ""].filter(Boolean).join(" · ");
    return `<article class="karte gespraechs-karte karte-bericht bericht-v3 mit-streifen${belege ? " mit-belegen" : ""}" data-karte="${esc(k.id)}">
      <header class="karte-kopf"><span class="karte-kachel">${symbol("bericht")}</span>
        <div class="karte-kopf-text"><span class="karte-titel">${esc(b.titel || "Therapiebericht")} · ${esc(b.kuerzel || "")}</span>
        <span class="karte-meta">KI-Entwurf aus ${b.anzahl === 1 ? "1 Notiz" : `${esc(b.anzahl || 0)} Notizen`} – vor dem Versand prüfen</span></div></header>
      ${kopf}
      ${b.fehlt && b.fehlt.length ? `<div class="hinweis-box warn"><div class="hinweis-box-kopf">${symbol("warn")}<span>Im Kopf fehlt ${esc(b.fehlt.join(" und "))} – bitte das Rezept in der Akte von ${esc(b.kuerzel)} ergänzen.</span></div></div>` : ""}
      <div class="abschnitte">${rezeptBlock}${abschnitte}</div>
      ${legende ? `<p class="karte-hinweis">${esc(legende)}</p>` : ""}
      <footer class="karte-fuss"><button class="knopf primaer klein" type="button" data-aktion="bericht-pdf">${symbol("pdf")}Als PDF</button>
        <button class="knopf sekundaer klein" type="button" data-aktion="bericht-kopieren">${symbol("kopieren")}Text kopieren</button>
        <button class="knopf leise klein" type="button" data-aktion="bericht-belege" aria-pressed="${belege}">${belege ? "Belege ausblenden" : "Belege zeigen"}</button>${THEDEX_AN ? `<button class="knopf leise klein" type="button" data-aktion="bericht-thedex">${symbol("austausch")}Für THEORG</button>` : ""}</footer>
    </article>`;
  }

  // ---------- Rezept per Foto ----------
  const rezeptBilder = new Map(); // Karten-ID → { bild, typ } – nur im Speicher dieses Tabs, Fotos werden nie gespeichert
  const rezeptInArbeit = new Set(); // Karten, die DIESER Tab gerade liest oder speichert (nach dem Neuladen leer)
  let rezeptStartKarte = null; // { n, k } die Start-Karte, deren Knopf die Dateiauswahl geöffnet hat
  const PLATZHALTER_BILD = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAfbLI3wAAAABJRU5ErkJggg=="; // 1×1 PNG (Demo-Beispiele)
  const DATENSCHUTZ = "Nur erfundene Test-Rezepte fotografieren – echte Rezepte und Patientendaten erst nach der Datenschutz-Freigabe (AV-Vertrag).";

  function rezeptStarten(patient) {
    if (jetzigerHash() !== chatHash()) location.hash = chatHash();
    lokaleAntwort(patient
      ? `Fotografier das neue Rezept für **${patient.kuerzel}** – ich lese es aus und prüfe, ob Name und Geburtsdatum zu ${kurzName(patient) || patient.kuerzel} passen. Gespeichert wird erst, wenn du es bestätigst.`
      : "Fotografier das Rezept – ich lese es aus und schlage vor, zu welchem Patienten es gehört. Gespeichert wird erst, wenn du es bestätigst.",
    [{ typ: "rezept-start", id: neueId(), patient_id: patient ? patient.id : "", kuerzel: patient ? patient.kuerzel : "" }]);
    if (!chat.patienten) patientenLaden().catch(() => {});
  }

  function rezeptStartHtml(k) {
    const aus = k.benutzt ? "disabled" : "";
    const beispiele = modus.demo && DEMO && DEMO.REZEPT_BEISPIELE
      ? `<div class="rezept-beispiele"><span class="augenbraue">Demo: Beispiel-Rezept wählen</span><div class="chip-gruppe">${DEMO.REZEPT_BEISPIELE.map((x) => `<button class="chip" type="button" data-aktion="rezept-beispiel" data-wert="${esc(x.id)}" ${aus}><strong>${esc(x.titel)}</strong><span class="stumm">${esc(x.text)}</span></button>`).join("")}</div></div>`
      : "";
    const thedexBeispielChips = THEDEX_AN && modus.demo
      ? `<div class="rezept-beispiele"><span class="augenbraue">Demo: THEORG-Datei wählen (erfunden)</span><div class="chip-gruppe">${THEDEX_DEMO.map(([id, titel, text]) => `<button class="chip" type="button" data-aktion="rezept-thedex-beispiel" data-wert="${id}" ${aus}><strong>${esc(titel)}</strong><span class="stumm">${esc(text)}</span></button>`).join("")}</div></div>`
      : "";
    return `<div class="auswahl-karte rezept-start" data-karte="${esc(k.id)}">
      <p class="rezept-datenschutz">${symbol("schloss", "klein")}${esc(DATENSCHUTZ)}</p>
      <div class="knopf-reihe links"><button class="knopf primaer" type="button" data-aktion="rezept-foto" ${aus}>${symbol("kamera")}Foto aufnehmen oder wählen</button>
        <button class="knopf leise" type="button" data-aktion="rezept-hand" ${aus}>Von Hand eintragen</button>${THEDEX_AN ? `<button class="knopf leise" type="button" data-aktion="rezept-thedex" ${aus}>${symbol("austausch")}THEORG-Datei einlesen</button>` : ""}</div>
      ${beispiele}${thedexBeispielChips}
    </div>`;
  }
  // Titel der Demo-Dateien (die Dateien selbst baut thedexBeispiele, erst wenn thedex.js geladen ist)
  const THEDEX_DEMO = [["bekannt", "Bekannt", "TP-05, alles passt"], ["umzug", "Umgezogen", "neue Adresse und Telefon"], ["doppelt", "Gleicher Name + Geburtstag", "zwei Patienten passen"], ["neu", "Neu mit Rezept", "Rezept im Abschnitt [PULS] (Annahme)"], ["geloescht", "Gelöscht", "THEORG meldet: gelöscht"]];

  /** Foto verkleinern (lange Kante ≤ 2400 px, JPEG) – reicht zum Lesen und bleibt unter der Grenze der KI (5 MB). */
  async function fotoVorbereiten(datei) {
    if (!datei || !/^image\//.test(datei.type || "image/")) throw new Error("Bitte ein Foto wählen (JPEG, PNG oder HEIC).");
    if (datei.size > 40_000_000) throw new Error("Das Foto ist zu groß.");
    const url = URL.createObjectURL(datei);
    try {
      const bild = new Image();
      bild.src = url;
      try { await bild.decode(); } catch { throw new Error("Dieses Bild kann der Browser nicht lesen. Bitte ein JPEG- oder PNG-Foto nehmen."); }
      const f = Math.min(1, 2400 / Math.max(bild.naturalWidth, bild.naturalHeight));
      const leinwand = document.createElement("canvas");
      leinwand.width = Math.max(1, Math.round(bild.naturalWidth * f));
      leinwand.height = Math.max(1, Math.round(bild.naturalHeight * f));
      leinwand.getContext("2d").drawImage(bild, 0, 0, leinwand.width, leinwand.height);
      let blob = null;
      for (const q of [0.85, 0.72, 0.6]) {
        blob = await new Promise((ok) => leinwand.toBlob(ok, "image/jpeg", q));
        if (blob && blob.size < 4_500_000) break;
      }
      if (!blob) throw new Error("Das Foto ließ sich nicht umwandeln.");
      const b64 = await new Promise((ok, fehler) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => fehler(new Error("Das Foto ließ sich nicht lesen.")); r.readAsDataURL(blob); });
      return { bild: b64, typ: "image/jpeg" };
    } finally { URL.revokeObjectURL(url); }
  }

  /** Antwort von /api/rezept/lesen → Zustand der Karte (das Formular ist bearbeitbar, Telefon steht nie auf dem Rezept). */
  function rezeptKarteAus(d) {
    const r = d.rezept || {};
    const formular = {
      vorname: r.vorname || "", nachname: r.nachname || "", geburtsdatum: PRAXIS.datumDeutsch(r.geburtsdatum), strasse: r.strasse || "", plz: r.plz || "", ort: r.ort || "", telefon: "",
      rezeptdatum: PRAXIS.datumDeutsch(r.rezeptdatum), diagnose: r.diagnose || "", icd10: (r.icd10 || []).join(", "), heilmittel: r.heilmittel || "", anzahl: r.anzahl ? String(r.anzahl) : "", frequenz: r.frequenz || "", arzt: r.arzt || "",
      dringlich: r.dringlich === true, therapiebericht: r.therapiebericht === true, hausbesuch: r.hausbesuch === true,
    };
    const z = d.zuordnung || { art: "neu", kandidaten: [], hinweis: "" };
    return { lesbar: d.lesbar !== false, demo: Boolean(d.demo), unsicher: d.unsicher || [], hinweise: d.hinweise || [], formular, zuordnung: z, wahl: z.art === "eindeutig" && z.kandidaten[0] ? z.kandidaten[0].id : "" };
  }
  const LEER = { lesbar: true, rezept: {}, unsicher: [], hinweise: [], zuordnung: { art: "name_fehlt", kandidaten: [], hinweis: "Bitte Name und Geburtsdatum eintragen – dann schlage ich die Zuordnung vor." } };

  /** Formular → Stammdaten und Rezept (wie praxislogik sie erwartet). */
  function rezeptAusFormular(f) {
    const st = PRAXIS.stammdatenPruefen({ vorname: f.vorname, nachname: f.nachname, geburtsdatum: f.geburtsdatum, strasse: f.strasse, plz: f.plz, ort: f.ort, telefon: f.telefon });
    const vo = PRAXIS.verordnungPruefen({ rezeptdatum: f.rezeptdatum, diagnose: f.diagnose, icd10: f.icd10, heilmittel: f.heilmittel, anzahl: f.anzahl, frequenz: f.frequenz, arzt: f.arzt, dringlich: f.dringlich, therapiebericht: f.therapiebericht, hausbesuch: f.hausbesuch });
    return { stamm: st.werte, stammFehler: st.fehler, verordnung: vo.verordnung, verordnungFehler: vo.fehler };
  }

  /** Zuordnung neu berechnen, wenn Name, Geburtsdatum oder Adresse geändert wurden – nie still: eine Wahl, die nicht mehr passt, fällt weg. */
  function rezeptZuordnungNeu(k) {
    let { stamm } = rezeptAusFormular(k.formular);
    // THEDEX „ClientChange“: THEORG kennt die Person mit den BISHERIGEN Daten – damit zuordnen, solange Name und
    // Geburtsdatum im Formular nicht von Hand geändert wurden. Die neuen Werte übernimmt nur, wer sie abhakt.
    if (k.thedex && k.thedex.alt && !k.thedex.bearbeitet) stamm = { ...stamm, ...k.thedex.alt };
    const patienten = chat.patienten || [];
    const z = PRAXIS.zuordnen(stamm, patienten);
    const nachId = new Map(patienten.map((p) => [p.id, p]));
    k.zuordnung = { ...z, kandidaten: z.kandidaten.map((x) => { const p = nachId.get(x.id) || {}; return { id: x.id, kuerzel: p.kuerzel, name: [p.vorname, p.nachname].filter(Boolean).join(" "), geburtsdatum: p.geburtsdatum || "", adresse: PRAXIS.adresseText(p), telefon: Boolean(p.telefon), anzahl: p.anzahl ?? 0, grund: x.grund, adresseGleich: x.adresse }; }) };
    if (k.wahl && k.wahl !== "neu" && !k.zuordnung.kandidaten.some((x) => x.id === k.wahl)) k.wahl = "";
    // v2.10: von Hand gibt es nichts „Unleserliches“ – nur noch nicht Eingetragenes
    if (k.hand && z.art === "name_fehlt") k.zuordnung.hinweis = "Trag Vor- und Nachname und das Geburtsdatum ein – dann schlage ich vor, zu welchem Patienten das Rezept gehört.";
  }

  const FELDER_PATIENT = [["vorname", "Vorname", "given-name"], ["nachname", "Nachname", "family-name"], ["geburtsdatum", "Geburtsdatum", "bday", "TT.MM.JJJJ"], ["strasse", "Straße und Nr.", "street-address"], ["plz", "PLZ", "postal-code"], ["ort", "Ort", "address-level2"], ["telefon", "Telefon", "tel", "bitte eintragen"]];
  const FELDER_REZEPT = [["rezeptdatum", "Rezeptdatum", "", "TT.MM.JJJJ"], ["diagnose", "Diagnose", ""], ["icd10", "ICD-10", "", "z. B. M54.5"], ["heilmittel", "Heilmittel", "", "z. B. KG, MT"], ["anzahl", "Einheiten", ""], ["frequenz", "Frequenz", ""], ["arzt", "Ärztin/Arzt", ""]];
  const PFLICHT_FELD = new Set(["vorname", "nachname", "geburtsdatum", "strasse", "plz", "ort", "telefon", "rezeptdatum", "diagnose"]);

  /**
   * Leeres Pflichtfeld rot umrandet? Beim Foto sofort (Puls hat es nicht lesen können). Von Hand erst, wenn das Feld leer
   * verlassen wurde – ein frisch geöffnetes, ganz rotes Formular wirkte wie ein Fehler (v2.10, Klassik-Test).
   */
  function rezeptFeldFehlt(k, feld) {
    if (!PFLICHT_FELD.has(feld) || String(k.formular[feld] ?? "").trim()) return false;
    return !k.hand || (k.beruehrt || []).includes(feld);
  }

  function rezeptFeldHtml(k, [feld, titel, auto, platzhalter], aus) {
    const unsicher = k.unsicher.includes(feld);
    const wert = k.formular[feld] ?? "";
    const leer = rezeptFeldFehlt(k, feld);
    return `<label class="feld rezept-feld${unsicher ? " unsicher" : ""}${leer ? " wert-fehlt" : ""}" data-feld="${feld}"><span>${esc(titel)}${PFLICHT_FELD.has(feld) ? '<b class="pflicht" aria-label="Pflichtfeld">*</b>' : ""}${unsicher ? ' <em class="unsicher-text">unsicher – bitte prüfen</em>' : ""}</span>
      <input class="eingabefeld" data-rezeptfeld="${feld}" value="${esc(wert)}" ${auto ? `autocomplete="${auto}"` : 'autocomplete="off"'} ${platzhalter ? `placeholder="${esc(platzhalter)}"` : ""} ${feld === "plz" || feld === "anzahl" ? 'inputmode="numeric"' : feld === "telefon" ? 'inputmode="tel"' : ""} ${aus}></label>`;
  }

  /** Was fehlt noch zum Speichern? Bei „neu“ alle Pflichtfelder, sonst Diagnose + Rezeptdatum (Stammdaten hat die Akte). */
  function rezeptFehlt(k) {
    const { stamm, verordnung } = rezeptAusFormular(k.formular);
    const alle = PRAXIS.pflichtfelderFehlen({ patient: stamm, verordnung });
    if (k.wahl && k.wahl !== "neu") return alle.filter((x) => x === "Diagnose" || x === "Rezeptdatum");
    return alle;
  }

  function rezeptDynamischHtml(k) {
    const z = k.zuordnung || { kandidaten: [] };
    const aus = k.gespeichert || k.verworfen || k.speichert ? "disabled" : "";
    const fehlt = rezeptFehlt(k);
    const { stammFehler, verordnungFehler } = rezeptAusFormular(k.formular);
    const fehler = [...stammFehler, ...verordnungFehler.filter((x) => !/fehlt/.test(x.text))].map((x) => x.text);
    const kandidat = (c) => `<label class="kandidat${k.wahl === c.id ? " gewaehlt" : ""}"><input type="radio" name="wahl-${esc(k.id)}" value="${esc(c.id)}" data-rezeptwahl ${k.wahl === c.id ? "checked" : ""} ${aus}>
      <span class="kandidat-text"><strong>${esc(c.kuerzel)}</strong> ${esc(c.name)}${c.geburtsdatum ? ` · geb. ${esc(PRAXIS.datumDeutsch(c.geburtsdatum))}` : ""}
      <span class="stumm">${esc(c.adresse || "ohne Adresse")} · ${c.anzahl === 1 ? "1 Sitzung" : `${esc(c.anzahl)} Sitzungen`}</span>
      <span class="kandidat-marken">${c.grund === "name_geburtsdatum" ? '<em class="marke-gut">Name + Geburtsdatum passen</em>' : c.grund === "aehnlich" ? '<em class="marke-warn">ähnlich – Lesefehler?</em>' : '<em class="marke-warn">nur der Name passt</em>'}${c.adresseGleich === true ? '<em class="marke-gut">Adresse passt</em>' : c.adresseGleich === false ? '<em class="marke-warn">Adresse weicht ab</em>' : ""}</span></span></label>`;
    const liste = `${z.kandidaten.map(kandidat).join("")}<label class="kandidat neu${k.wahl === "neu" ? " gewaehlt" : ""}"><input type="radio" name="wahl-${esc(k.id)}" value="neu" data-rezeptwahl ${k.wahl === "neu" ? "checked" : ""} ${aus}><span class="kandidat-text"><strong>Neuer Patient</strong><span class="stumm">mit den Angaben oben anlegen – das Kürzel vergibt die App</span></span></label>`;
    const gewaehlt = z.kandidaten.find((c) => c.id === k.wahl);
    const knopfText = k.wahl === "neu" ? "Patient anlegen und Rezept speichern" : gewaehlt ? `Rezept bei ${gewaehlt.kuerzel} speichern` : "Erst auswählen";
    const sperre = !k.wahl || fehlt.length || fehler.length || aus;
    return `<section class="abschnitt rezept-zuordnung" data-teil="zuordnung"><h3 class="augenbraue">Zu welchem Patienten?</h3>
        <p class="zuordnung-hinweis${["mehrdeutig", "pruefen", "geburtsdatum_fehlt", "name_fehlt"].includes(z.art) ? " warn" : ""}">${esc(z.hinweis || "")}</p>
        <div class="kandidaten" role="radiogroup" aria-label="Zuordnung">${liste}</div></section>
      <div class="pflicht-status${fehlt.length || fehler.length ? " offen" : " ok"}" data-teil="status" aria-live="polite">${fehler.length ? `${symbol("warn", "klein")}${esc(fehler[0])}` : fehlt.length ? `${symbol("warn", "klein")}Es fehlen noch: ${esc(fehlt.join(", "))}` : `${symbol("haken", "klein")}Alle Pflichtfelder sind da.`}</div>
      <footer class="karte-fuss" data-teil="fuss"><button class="knopf primaer klein" type="button" data-aktion="rezept-speichern" ${sperre ? "disabled" : ""}>${k.speichert ? '<span class="drehen"></span>Speichere …' : `${symbol("haken")}${esc(knopfText)}`}</button>
        ${k.thedex ? `<button class="knopf sekundaer klein" type="button" data-aktion="rezept-thedex-stamm" ${!k.wahl || thedexStammFehlt(k).length || stammFehler.length || aus ? "disabled" : ""}>${k.wahl && k.wahl !== "neu" ? "Nur Stammdaten abgleichen" : "Nur Stammdaten anlegen"}</button>` : ""}
        <button class="knopf leise klein" type="button" data-aktion="rezept-verwerfen" ${aus}>Verwerfen</button></footer>`;
  }

  function rezeptHtml(k) {
    // v2.10: Karten aus v2.9 ohne Felder (Absturz bei „Von Hand eintragen“, so gespeichert) heilen statt erneut abzustürzen
    if (!k.formular || !Array.isArray(k.unsicher)) Object.assign(k, { ...rezeptKarteAus(LEER), ...k, formular: k.formular || rezeptKarteAus(LEER).formular, unsicher: Array.isArray(k.unsicher) ? k.unsicher : [], zuordnung: k.zuordnung || LEER.zuordnung });
    const kopf = k.thedex
      ? `<header class="karte-kopf"><span class="karte-kachel">${symbol("austausch")}</span><div class="karte-kopf-text"><span class="karte-titel">Aus THEORG · ${esc(k.thedex.typText)}</span>
      <span class="karte-meta">${esc(k.thedex.datei)}${k.thedex.datum ? ` vom ${esc(PRAXIS.datumDeutsch(k.thedex.datum))}` : ""} – bitte jedes Feld prüfen</span></div></header>`
      : `<header class="karte-kopf"><span class="karte-kachel">${symbol(k.hand ? "stift" : "kamera")}</span><div class="karte-kopf-text"><span class="karte-titel">${k.hand ? "Rezept von Hand" : "Rezept gelesen"}</span>
      <span class="karte-meta">${k.demo ? "Demo: Beispielwerte ohne KI – " : ""}${k.hand ? "bitte die Felder ausfüllen" : "bitte jedes Feld mit dem Rezept vergleichen"}</span></div></header>`;
    // unterbrochen (Seite neu geladen, Tab geschlossen): nicht ewig „Lese …“/„Speichere …“ zeigen
    if (k.laedt && !rezeptInArbeit.has(k.id)) Object.assign(k, { laedt: false, fehlerText: k.fehlerText || "Das Lesen wurde unterbrochen (Seite neu geladen). Bitte das Rezept noch einmal fotografieren – oder von Hand eintragen." });
    if (k.speichert && !rezeptInArbeit.has(k.id)) { delete k.speichert; k.unterbrochen = true; }
    if (k.laedt) return `<article class="karte gespraechs-karte karte-rezept mit-streifen" data-karte="${esc(k.id)}">${kopf}<p class="rezept-laedt"><span class="drehen"></span>Lese das Rezept …</p></article>`;
    if (k.fehlerText) {
      return `<div class="hinweis-box warn" data-karte="${esc(k.id)}"><div class="hinweis-box-kopf">${symbol("warn")}<span>${esc(k.fehlerText)}</span></div>
        <div class="knopf-reihe links">${rezeptBilder.has(k.id) ? `<button class="knopf sekundaer klein" type="button" data-aktion="rezept-nochmal">${symbol("zuruecksetzen")}Nochmal lesen</button>` : ""}<button class="knopf leise klein" type="button" data-aktion="rezept-manuell">Von Hand eintragen</button></div></div>`;
    }
    if (k.gespeichert) {
      const g = k.gespeichert;
      return `<article class="karte gespraechs-karte karte-rezept erledigt" data-karte="${esc(k.id)}"><header class="karte-kopf"><span class="karte-kachel">${symbol("haken")}</span><div class="karte-kopf-text"><span class="karte-titel">${esc(g.titel || "Rezept gespeichert")} · ${esc(g.kuerzel)}</span><span class="karte-meta">${esc(g.text)}</span></div></header>
        <footer class="karte-fuss"><a class="knopf sekundaer klein" href="#/notizen/p/${esc(g.patient_id)}">${symbol("notizen")}Akte öffnen</a><button class="knopf primaer klein" type="button" data-aktion="rezept-diktieren">${symbol("mikro")}Behandlung diktieren</button></footer></article>`;
    }
    if (k.verworfen) return `<div class="hinweis-box neutral" data-karte="${esc(k.id)}"><div class="hinweis-box-kopf">${symbol("info")}<span>Rezept verworfen – nichts gespeichert.</span></div></div>`;
    const aus = k.speichert ? "disabled" : "";
    const hinweise = [...(!k.lesbar ? ["Auf dem Foto kann ich kein Rezept lesen. Bitte noch einmal fotografieren – gerade, scharf und ohne Schatten – oder von Hand eintragen."] : []), ...(k.unterbrochen ? ["Das Speichern wurde unterbrochen. Ob es geklappt hat, siehst du in der Akte – erst nachsehen, dann noch einmal speichern."] : []), ...(k.hinweise || [])];
    const ziel = k.ziel && (chat.patienten || []).find((x) => x.id === k.ziel);
    return `<article class="karte gespraechs-karte karte-rezept mit-streifen" data-karte="${esc(k.id)}">${kopf}
      ${hinweise.map((h) => `<div class="hinweis-box warn"><div class="hinweis-box-kopf">${symbol("warn")}<span>${esc(h)}</span></div></div>`).join("")}
      ${ziel ? `<p class="karte-hinweis">Gestartet in der Akte von <strong>${esc(ziel.kuerzel)}</strong> – passt das Rezept nicht zu diesem Patienten, frage ich vor dem Speichern nach.</p>` : ""}
      ${k.thedex ? thedexAenderungenHtml(k, aus) : ""}
      <section class="abschnitt"><h3 class="augenbraue">Patient</h3><div class="rezept-raster">${FELDER_PATIENT.map((f) => rezeptFeldHtml(k, f, aus)).join("")}</div></section>
      <section class="abschnitt"><h3 class="augenbraue">Rezept</h3><div class="rezept-raster">${FELDER_REZEPT.map((f) => rezeptFeldHtml(k, f, aus)).join("")}</div>
        <div class="rezept-haken">${[["dringlich", "Dringlich (14 Tage)"], ["therapiebericht", "Therapiebericht angefordert"], ["hausbesuch", "Hausbesuch"]].map(([f, t]) => `<label class="haken-feld"><input type="checkbox" data-rezeptfeld="${f}" ${k.formular[f] ? "checked" : ""} ${aus}><span>${esc(t)}</span></label>`).join("")}</div></section>
      <div class="rezept-dynamisch">${rezeptDynamischHtml(k)}</div>
    </article>`;
  }

  /** Nur Zuordnung, Status und Knopf neu zeichnen – die Eingabefelder bleiben (Fokus, Cursor). */
  function rezeptTeileAktualisieren(n, k) {
    const knoten = nachrichtKnoten.get(n.id);
    const karte = knoten && [...knoten.querySelectorAll("[data-karte]")].find((x) => x.dataset.karte === k.id);
    const dyn = karte && karte.querySelector(".rezept-dynamisch");
    if (!dyn) return nachrichtNeuZeichnen(n);
    // nur neu zeichnen, wenn sich etwas ändert: sonst ersetzt das „change“ beim Verlassen eines Feldes den Knopf, auf den
    // gerade getippt wird – der Tipp auf „Speichern“ ginge ins Leere (im Test gefunden)
    if (gerendert.get(dyn) === undefined) gerendert.set(dyn, dyn.innerHTML);
    ersetzen(dyn, rezeptDynamischHtml(k));
    for (const l of karte.querySelectorAll(".rezept-feld")) {
      const f = l.dataset.feld;
      l.classList.toggle("wert-fehlt", rezeptFeldFehlt(k, f));
    }
  }

  /**
   * v2.10: „Von Hand eintragen“ – die Start-Karte wird an Ort und Stelle zur leeren Rezept-Karte (dieselbe wie nach dem
   * Foto). Keine Nachricht, keine KI. Bis v2.9 entstand hier eine Nutzernachricht „Rezept von Hand eintragen“ und die Karte
   * stürzte beim Zeichnen ab (Felder fehlten noch) – übrig blieb nur der Text, und den bekam Puls beim nächsten Senden.
   */
  function rezeptVonHand(n, start) {
    if (!n || !start || start.benutzt) return;
    const g = chat.gespraech;
    const k = { typ: "rezept", id: neueId(), ziel: start.patient_id || "", laedt: false, hand: true, ...rezeptKarteAus(LEER), demo: false };
    rezeptZuordnungNeu(k);
    n.karten = (n.karten || []).map((x) => (x === start ? k : x));
    n.text = start.kuerzel
      ? `Trag das Rezept für **${start.kuerzel}** von Hand ein. Pflichtfelder haben ein Sternchen – gespeichert wird erst, wenn du es bestätigst.`
      : "Trag das Rezept von Hand ein. Pflichtfelder haben ein Sternchen – gespeichert wird erst, wenn du es bestätigst.";
    g.geaendert = Date.now();
    nachrichtNeuZeichnen(n, { weich: true });
    gespraechMerken(g);
    const feld = nachrichtKnoten.get(n.id)?.querySelector('input[data-rezeptfeld="vorname"]');
    if (feld && !GROB) feld.focus({ preventScroll: true });
    if (!chat.patienten) {
      patientenLaden().then(() => { if (chat.nachrichten.includes(n) && !k.gespeichert && !k.verworfen) { rezeptZuordnungNeu(k); rezeptTeileAktualisieren(n, k); } }).catch(() => {});
    }
  }

  async function rezeptLesen({ datei = null, beispiel = "", start = null }) {
    const g = chat.gespraech;
    if (start && start.k) { start.k.benutzt = true; if (chat.nachrichten.includes(start.n)) nachrichtNeuZeichnen(start.n); }
    const titel = beispiel && DEMO && DEMO.REZEPT_BEISPIELE ? (DEMO.REZEPT_BEISPIELE.find((x) => x.id === beispiel) || {}).titel : "";
    // v2.10: nur Anzeige – geht nie an Puls (lokal), sonst stand „Rezept-Foto“ als Frage im Verlauf der KI
    nachrichtHinzufuegen({ id: neueId(), rolle: "nutzer", text: beispiel ? `Beispiel-Rezept: ${titel || beispiel}` : "Rezept-Foto", art: "rezept", beispiel: Boolean(beispiel), lokal: true }, g);
    // Felder von Anfang an da: Die Karte darf in keinem Zustand ohne formular/unsicher gezeichnet werden
    const k = { typ: "rezept", id: neueId(), ziel: start && start.k ? start.k.patient_id || "" : "", ...rezeptKarteAus(LEER), laedt: true, demo: Boolean(modus.demo) };
    rezeptInArbeit.add(k.id);
    const n = lokaleAntwort("", [k], g);
    if (!chat.patienten) await patientenLaden().catch(() => {});
    try {
      let body;
      if (datei) {
        const foto = await fotoVorbereiten(datei);
        rezeptBilder.set(k.id, foto);
        body = foto;
      } else body = { bild: PLATZHALTER_BILD, typ: "image/png", beispiel };
      if (modus.demo && datei) body = { ...body, beispiel: "eindeutig" }; // Demo liest kein Foto – ein Beispiel statt deines Fotos
      const d = await abwarten(api("/api/rezept/lesen", { methode: "POST", body, zeit: 120000 }));
      Object.assign(k, rezeptKarteAus(d), { laedt: false, demo: Boolean(d.demo || modus.demo) });
      n.text = !k.lesbar ? "Das Foto konnte ich nicht lesen." : modus.demo && datei ? "Demo-Modus: Statt deines Fotos habe ich ein Beispiel-Rezept gelesen. Bitte jedes Feld prüfen und dann zuordnen." : "Ich habe das Rezept gelesen. Bitte jedes Feld prüfen – Unsicheres ist markiert – und dann zuordnen.";
    } catch (f) {
      if (f instanceof Abbruch && f.zugang) { Object.assign(k, { laedt: false, fehlerText: "Nicht gelesen – der Zugangscode galt nicht mehr." }); }
      else Object.assign(k, { laedt: false, fehlerText: f.message || "Das Rezept konnte nicht gelesen werden." });
    }
    rezeptInArbeit.delete(k.id);
    if (chat.nachrichten.includes(n)) nachrichtNeuZeichnen(n);
    gespraechMerken(g);
  }

  async function rezeptSpeichern(n, k) {
    if (k.speichert || k.gespeichert) return;
    const g = chat.gespraech;
    const { stamm, verordnung, stammFehler, verordnungFehler } = rezeptAusFormular(k.formular);
    if (!k.wahl) { toast("Bitte zuerst auswählen, zu welchem Patienten das Rezept gehört."); return; }
    if (stammFehler.length || verordnungFehler.length) { toast((stammFehler[0] || verordnungFehler[0]).text, { art: "warn" }); return; }
    const ziel = k.ziel && (chat.patienten || []).find((x) => x.id === k.ziel);
    const gewaehlt = k.wahl === "neu" ? null : (chat.patienten || []).find((x) => x.id === k.wahl);
    if (k.wahl !== "neu" && !gewaehlt) { toast("Diesen Patienten gibt es nicht mehr – bitte neu auswählen.", { art: "warn" }); k.wahl = ""; rezeptTeileAktualisieren(n, k); return; }
    if (ziel && (!gewaehlt || gewaehlt.id !== ziel.id)) {
      const ok = await frage("Anderer Patient?", `Du hast das Rezept in der Akte von ${ziel.kuerzel} begonnen, speicherst es jetzt aber ${gewaehlt ? `bei ${gewaehlt.kuerzel}` : "für einen neuen Patienten"}. Stimmt das?`, { ja: "Ja, so speichern" });
      if (!ok) return;
    }
    k.speichert = true;
    delete k.unterbrochen;
    rezeptInArbeit.add(k.id);
    rezeptTeileAktualisieren(n, k);
    try {
      let patient;
      if (k.wahl === "neu") {
        ({ patient } = await abwarten(api("/api/patienten", { methode: "POST", body: { ...stamm, pflicht: true, verordnung, quelle: k.hand ? "hand" : "foto" } })));
      } else {
        // fehlende Stammdaten (z. B. Telefon) aus dem Formular ergänzen – vorhandene Werte nie still überschreiben
        const luecken = { ...Object.fromEntries(PRAXIS.STAMMFELDER.filter((f) => !String(gewaehlt[f] || "").trim() && String(stamm[f] || "").trim()).map((f) => [f, stamm[f]])), ...thedexGewaehlt(k) };
        if (Object.keys(luecken).length && PRAXIS.hatStammdaten(gewaehlt)) await abwarten(api(`/api/patienten/${gewaehlt.id}`, { methode: "PATCH", body: luecken }));
        ({ patient } = await abwarten(api(`/api/patienten/${gewaehlt.id}/verordnungen`, { methode: "POST", body: { ...verordnung, quelle: k.hand ? "hand" : "foto" } })));
      }
      k.gespeichert = { patient_id: patient.id, kuerzel: patient.kuerzel, text: `${PRAXIS.kennung(patient)} · Rezept vom ${PRAXIS.datumDeutsch(verordnung.rezeptdatum)} · ${verordnung.diagnose}` };
      rezeptBilder.delete(k.id);
      delete k.speichert;
      ordner.akte.delete(patient.id);
      await patientenLaden().catch(() => {});
      toast(k.wahl === "neu" ? `Patient ${patient.kuerzel} angelegt, Rezept gespeichert.` : `Rezept bei ${patient.kuerzel} gespeichert.`, { art: "erfolg" });
    } catch (f) {
      delete k.speichert;
      if (!(f instanceof Abbruch && f.zugang)) toast(`Nicht gespeichert: ${f.message}`, { art: "fehler", dauer: 7000 });
    }
    rezeptInArbeit.delete(k.id);
    if (chat.nachrichten.includes(n)) { nachrichtNeuZeichnen(n); if (k.gespeichert) hakenZeichnen(n, k); }
    gespraechMerken(g);
  }

  async function rezeptKlick(aktion, n, k, b) {
    if (aktion === "rezept-foto") { rezeptStartKarte = { n, k }; el.rezeptDatei.value = ""; el.rezeptDatei.click(); return; }
    if (aktion === "rezept-beispiel") return rezeptLesen({ beispiel: b.dataset.wert, start: { n, k } });
    if (aktion === "rezept-hand") return rezeptVonHand(n, k);
    if (aktion === "rezept-thedex") { thedexStartKarte = { n, k }; el.thedexDatei.value = ""; el.thedexDatei.click(); return; }
    if (aktion === "rezept-thedex-stamm") return thedexNurStammdaten(n, k);
    if (aktion === "rezept-thedex-beispiel") return thedexBeispielLesen(b.dataset.wert, { n, k });
    if (aktion === "rezept-manuell") { Object.assign(k, rezeptKarteAus(LEER), { fehlerText: "", hand: true }); rezeptZuordnungNeu(k); nachrichtNeuZeichnen(n); gespraechMerken(); return; }
    if (aktion === "rezept-nochmal") {
      const foto = rezeptBilder.get(k.id);
      if (!foto) return;
      Object.assign(k, { fehlerText: "", laedt: true });
      rezeptInArbeit.add(k.id);
      nachrichtNeuZeichnen(n);
      try {
        const d = await abwarten(api("/api/rezept/lesen", { methode: "POST", body: foto, zeit: 120000 }));
        Object.assign(k, rezeptKarteAus(d), { laedt: false });
      } catch (f) { Object.assign(k, { laedt: false, fehlerText: f.message || "Das Rezept konnte nicht gelesen werden." }); }
      rezeptInArbeit.delete(k.id);
      nachrichtNeuZeichnen(n);
      gespraechMerken();
      return;
    }
    if (aktion === "rezept-speichern") return rezeptSpeichern(n, k);
    if (aktion === "rezept-verwerfen") {
      if (!(await frage("Rezept verwerfen?", "Die gelesenen Angaben werden nicht gespeichert.", { ja: "Verwerfen", gefahr: true }))) return;
      k.verworfen = true;
      rezeptBilder.delete(k.id);
      nachrichtNeuZeichnen(n);
      gespraechMerken();
      return;
    }
    if (aktion === "rezept-diktieren") {
      const p = (chat.patienten || []).find((x) => x.id === (k.gespeichert && k.gespeichert.patient_id));
      if (p) diktatStarten(p);
    }
  }

  el.rezeptDatei.addEventListener("change", () => {
    const datei = el.rezeptDatei.files && el.rezeptDatei.files[0];
    const start = rezeptStartKarte;
    rezeptStartKarte = null;
    el.rezeptDatei.value = "";
    if (datei) rezeptLesen({ datei, start });
  });

  /** Eingaben in der Rezept-Karte: Formular merken, Zuordnung und Pflichtfelder sofort neu prüfen. */
  function rezeptEingabe(e) {
    const feld = e.target.closest("[data-rezeptfeld], [data-rezeptwahl], [data-thedexfeld]");
    if (!feld) return;
    if (e.type === "change" && feld.type !== "checkbox" && feld.type !== "radio") return; // Textfelder: schon per „input“ übernommen
    const knoten = feld.closest(".nachricht");
    const kk = feld.closest("[data-karte]");
    const n = knoten && chat.nachrichten.find((x) => x.id === knoten.dataset.id);
    const k = n && kk && (n.karten || []).find((x) => x.id === kk.dataset.karte);
    if (!k || k.typ !== "rezept" || k.gespeichert || k.verworfen || k.speichert) return;
    if (feld.matches("[data-rezeptwahl]")) { if (feld.checked) k.wahl = feld.value; }
    else if (feld.matches("[data-thedexfeld]")) { if (k.thedex) k.thedex.uebernehmen = { ...(k.thedex.uebernehmen || {}), [feld.dataset.thedexfeld]: feld.checked }; }
    else {
      const name = feld.dataset.rezeptfeld;
      k.formular[name] = feld.type === "checkbox" ? feld.checked : feld.value;
      if (k.thedex && ["vorname", "nachname", "geburtsdatum"].includes(name)) k.thedex.bearbeitet = true;
      if (["vorname", "nachname", "geburtsdatum", "strasse", "plz", "ort"].includes(name)) rezeptZuordnungNeu(k);
    }
    rezeptTeileAktualisieren(n, k);
    gespraechMerken(chat.gespraech, { spaeter: true });
  }
  el.nachrichten.addEventListener("input", rezeptEingabe);
  // von Hand: ein leer verlassenes Pflichtfeld wird jetzt markiert (vorher nicht – siehe rezeptFeldFehlt)
  el.nachrichten.addEventListener("focusout", (e) => {
    const feld = e.target.closest && e.target.closest("input[data-rezeptfeld]");
    if (!feld || feld.type === "checkbox") return;
    const knoten = feld.closest(".nachricht");
    const n = knoten && chat.nachrichten.find((x) => x.id === knoten.dataset.id);
    const k = n && (n.karten || []).find((x) => x.id === feld.closest("[data-karte]")?.dataset.karte);
    if (!k || !k.hand || k.gespeichert || k.verworfen) return;
    const name = feld.dataset.rezeptfeld;
    if ((k.beruehrt || []).includes(name)) return;
    k.beruehrt = [...(k.beruehrt || []), name];
    const label = feld.closest(".rezept-feld");
    if (label) label.classList.toggle("wert-fehlt", rezeptFeldFehlt(k, name));
  });
  el.nachrichten.addEventListener("change", rezeptEingabe);

  // ---------- THEORG-Austausch über THEDEX (Prototyp, Nacht 20.12.2026 – nur mit Schalter „thedex“) ----------
  // Lesen: jede .TDX-Datei wird zur selben Karte wie ein gelesenes Rezept-Foto – dieselbe Prüfung, dieselbe Zuordnung
  // (nur über Name + Geburtsdatum + Adresse, nie still). Löschen und fremde Berichte übernimmt Puls nie.
  // Schreiben: Therapiebericht (PDF) und Sitzungen (Text) als THEDEX-Nachricht „ClientReport“ im ZIP.
  let thedexStartKarte = null;
  let thedexVersprechen = null;
  let thedexZaehler = 0;
  function thedexLaden() {
    if (window.PulsThedex) return Promise.resolve(window.PulsThedex);
    if (!thedexVersprechen) thedexVersprechen = dateiLaden("thedex.js").then(() => window.PulsThedex).catch((f) => { thedexVersprechen = null; throw f; });
    return thedexVersprechen;
  }
  const thedexSender = () => ({ id: MARKE.NAME, beschreibung: `${MARKE.NAME} – Behandlungsnotizen`, version: VERSION });
  const thedexPersonText = (p) => (p ? `${[p.vorname, p.nachname].filter(Boolean).join(" ") || "eine Person"}${p.geburtsdatum ? ` (geb. ${PRAXIS.datumDeutsch(p.geburtsdatum)})` : ""}` : "eine Person");

  /** Demo: Beispieldateien wie aus THEORG – erfundene Personen, passend zu den Demo-Patienten TP-04 bis TP-06. */
  function thedexBeispiele(T) {
    const tp = (k) => (DEMO && DEMO.PATIENTEN_V26 ? DEMO.PATIENTEN_V26.find((x) => x.kuerzel === k) : null) || { vorname: "Michael", nachname: "Mustermann", geburtsdatum: "1985-09-17", strasse: "Beispielstraße 88", plz: "90429", ort: "Nürnberg", telefon: "0911 000 0105" };
    const vor = (tage) => PRAXIS.heuteIso(Date.now() - tage * 86400000);
    const tp05 = tp("TP-05");
    const tp04 = tp("TP-04");
    return [
      { id: "bekannt", titel: "Bekannt", text: `${tp05.vorname} ${tp05.nachname}, geb. ${PRAXIS.datumDeutsch(tp05.geburtsdatum)}`, datei: () => ({ name: "TH000101.TDX", bytes: T.beispielDatei({ person: tp05 }) }) },
      { id: "umzug", titel: "Umgezogen", text: "THEORG meldet neue Adresse und Telefon", datei: () => ({ name: "TH000102.TDX", bytes: T.beispielDatei({ typ: "ClientChange", person: tp05, neu: { ...tp05, strasse: "Marktplatz 17", plz: "90403", telefon: "0911 000 0199" } }) }) },
      { id: "doppelt", titel: "Gleicher Name + Geburtstag", text: "zwei Patienten passen", datei: () => ({ name: "TH000103.TDX", bytes: T.beispielDatei({ person: { ...tp04, strasse: "Fremdweg 1", plz: "90411", ort: "Nürnberg" } }) }) },
      { id: "neu", titel: "Neu mit Rezept", text: "Erika Beispiel – Rezept im Abschnitt [PULS] (Annahme)", datei: () => ({ name: "TH000104.TDX", bytes: T.beispielDatei({ person: { vorname: "Erika", nachname: "Beispiel", geburtsdatum: "1978-06-12", strasse: "Lindenweg 3", plz: "90491", ort: "Nürnberg", telefon: "0911 000 0300" }, verordnung: { rezeptdatum: vor(3), diagnose: "LWS-Syndrom", icd10: ["M54.5"], heilmittel: "KG", anzahl: 6, frequenz: "2x wöchentlich", arzt: "Dr. med. Erfunden" } }) }) },
      { id: "geloescht", titel: "Gelöscht", text: "THEORG meldet: Person gelöscht", datei: () => ({ name: "TH000105.TDX", bytes: T.beispielDatei({ typ: "ClientDelete", person: tp05 }) }) },
    ];
  }

  /** Eine gelesene Nachricht → Rezept-Karte (Typ „rezept“ mit k.thedex). */
  function thedexKarte(T, n, name) {
    const d = PRAXIS.rezeptAuswerten({ roh: T.rezeptRoh(n), patienten: chat.patienten || [] });
    const k = { typ: "rezept", id: neueId(), ziel: "", laedt: false, hand: false, ...rezeptKarteAus(d), demo: false };
    const p = (n.typ === "ClientChange" && n.neu) || n.person || {};
    k.formular.telefon = p.telefon || p.mobil || "";
    const hinweise = [];
    if (!n.verordnung) hinweise.push("THEDEX überträgt keine Rezeptdaten. Diagnose und Rezeptdatum bitte vom Rezept ergänzen – oder nur die Stammdaten übernehmen.");
    else if (n.verordnung.quelle === "Cybex") hinweise.push("Diagnose und Arzt stehen im Cybex-Abschnitt der Datei; Rezeptdatum und Heilmittel bitte vom Rezept ergänzen.");
    else hinweise.push("Die Rezeptangaben stehen im Abschnitt [PULS] – den gibt es nur in diesem Prototyp (Annahme); THEORG schreibt ihn heute nicht.");
    k.hinweise = [...hinweise, ...(d.hinweise || []), ...n.hinweise];
    const alt = n.typ === "ClientChange" && n.neu && n.person ? Object.fromEntries(["vorname", "nachname", "geburtsdatum", "strasse", "plz", "ort"].map((f) => [f, n.person[f] || ""])) : null;
    k.thedex = { datei: name, typ: n.typ, typText: T.TYP_TEXT[n.typ] || n.typ, datum: n.datum, sender: n.sender.beschreibung || n.sender.id, aenderungen: n.aenderungen || [], uebernehmen: {}, alt };
    rezeptZuordnungNeu(k);
    if (!k.wahl && k.zuordnung.art === "eindeutig" && k.zuordnung.kandidaten[0]) k.wahl = k.zuordnung.kandidaten[0].id;
    return k;
  }

  async function thedexDateienLesen(dateien, start) {
    const g = chat.gespraech;
    let T;
    try { T = await thedexLaden(); } catch { toast("Der THEORG-Baustein ließ sich nicht laden – bitte Verbindung prüfen und nochmal tippen.", { art: "fehler" }); return; }
    if (start && start.k) { start.k.benutzt = true; if (chat.nachrichten.includes(start.n)) nachrichtNeuZeichnen(start.n); }
    const liste = [...dateien].slice(0, 20);
    nachrichtHinzufuegen({ id: neueId(), rolle: "nutzer", text: liste.length === 1 ? `THEORG-Datei: ${String(liste[0].name).slice(0, 60)}` : `${liste.length} THEORG-Dateien`, art: "rezept", lokal: true }, g);
    if (!chat.patienten) await patientenLaden().catch(() => {});
    const zeilen = [];
    const karten = [];
    for (const datei of liste) {
      const name = String(datei.name || "Datei").slice(0, 60);
      let n;
      if ((datei.size || 0) > T.MAX_BYTES) n = { ok: false, fehler: ["Die Datei ist zu groß für eine THEDEX-Nachricht."] };
      else {
        // Demo-Dateien bringen ihren Inhalt mit („inhalt“) – nicht „bytes“: echte Dateien haben in neuen Browsern eine Funktion bytes()
        try { n = T.nachrichtLesen(datei.inhalt instanceof Uint8Array ? datei.inhalt : new Uint8Array(await datei.arrayBuffer()), { dateiname: name }); } catch { n = { ok: false, fehler: ["Die Datei ließ sich nicht lesen."] }; }
      }
      const was = T.wasTun(n);
      if (was === "karte") { karten.push(thedexKarte(T, n, name)); continue; }
      if (was === "fehler") { zeilen.push(`**${name}:** nicht übernommen – ${n.fehler[0]}`); continue; }
      // wer in Puls passt (Name + Geburtsdatum) – genannt, nie verändert
      const passend = PRAXIS.zuordnen(n.person || {}, chat.patienten || []).kandidaten.filter((x) => x.grund === "name_geburtsdatum").map((x) => (chat.patienten || []).find((p) => p.id === x.id)).filter(Boolean).map((p) => `**${p.kuerzel}**`);
      const inPuls = passend.length === 1 ? ` – in ${MARKE.NAME} bleibt ${passend[0]} unverändert. Bitte selbst entscheiden.` : passend.length > 1 ? ` – in ${MARKE.NAME} passen ${passend.join(" und ")}; alle bleiben unverändert.` : ` – in ${MARKE.NAME} gibt es niemanden mit diesem Namen und Geburtsdatum.`;
      if (was === "loeschen") zeilen.push(`**${name}:** THEORG meldet, dass ${thedexPersonText(n.person)} dort gelöscht wurde. ${MARKE.NAME} löscht nie, nur weil eine andere Software es meldet${inPuls}`);
      else zeilen.push(`**${name}:** ${T.TYP_TEXT[n.typ] || n.typ} zu ${thedexPersonText(n.person)} – das übernimmt der Prototyp nicht${n.bericht && n.bericht.datei ? ` (Anhang ${n.bericht.datei})` : ""}.`);
    }
    const kopf = karten.length ? (karten.length === 1 ? "Ich habe die THEORG-Datei gelesen. Bitte jedes Feld prüfen und dann zuordnen – gespeichert wird erst, wenn du es bestätigst." : `Ich habe ${karten.length} Personen aus THEORG gelesen. Bitte jede einzeln prüfen und zuordnen – gespeichert wird erst, wenn du es bestätigst.`) : "";
    lokaleAntwort([kopf, ...zeilen].filter(Boolean).join("\n\n"), karten, g);
    gespraechMerken(g);
  }

  if (el.thedexDatei) {
    el.thedexDatei.addEventListener("change", () => {
      const dateien = [...(el.thedexDatei.files || [])];
      const start = thedexStartKarte;
      thedexStartKarte = null;
      el.thedexDatei.value = "";
      if (dateien.length) thedexDateienLesen(dateien, start);
    });
  }
  async function thedexBeispielLesen(id, start) {
    let T;
    try { T = await thedexLaden(); } catch { toast("Der THEORG-Baustein ließ sich nicht laden.", { art: "fehler" }); return; }
    const b = thedexBeispiele(T).find((x) => x.id === id);
    if (b) { const d = b.datei(); thedexDateienLesen([{ name: d.name, size: d.bytes.length, inhalt: d.bytes }], start); }
  }

  /** Änderungen aus „ClientChange“: einzeln abhaken – sonst übernimmt Puls nichts. */
  function thedexAenderungenHtml(k, aus) {
    const a = (k.thedex && k.thedex.aenderungen) || [];
    if (!a.length) return "";
    const neu = k.wahl === "neu";
    return `<section class="abschnitt thedex-aenderungen"><h3 class="augenbraue">THEORG meldet Änderungen</h3>
      <p class="karte-hinweis">${neu ? "Beim neuen Patienten gelten die neuen Werte (oben im Formular)." : `Abhaken, was ${MARKE.NAME} beim gewählten Patienten übernehmen soll – sonst bleibt dort alles, wie es ist.`}</p>
      <ul class="thedex-liste">${a.map((x) => `<li><label class="haken-feld"><input type="checkbox" data-thedexfeld="${esc(x.feld)}" ${k.thedex.uebernehmen && k.thedex.uebernehmen[x.feld] ? "checked" : ""} ${aus || neu ? "disabled" : ""}><span><strong>${esc(x.titel)}:</strong> ${esc(x.feld === "geburtsdatum" ? PRAXIS.datumDeutsch(x.alt) : x.alt || "leer")} → ${esc(x.feld === "geburtsdatum" ? PRAXIS.datumDeutsch(x.neu) : x.neu)}</span></label></li>`).join("")}</ul></section>`;
  }
  /** Abgehakte Änderungen (nur beim gewählten, schon bekannten Patienten). */
  function thedexGewaehlt(k) {
    if (!k.thedex || k.wahl === "neu") return {};
    return Object.fromEntries((k.thedex.aenderungen || []).filter((x) => k.thedex.uebernehmen && k.thedex.uebernehmen[x.feld]).map((x) => [x.feld, x.neu]));
  }
  /** „Nur Stammdaten“: neue Patienten brauchen alle Pflichtfelder außer Diagnose und Rezeptdatum (die kommen mit dem Rezept). */
  function thedexStammFehlt(k) {
    if (k.wahl && k.wahl !== "neu") return [];
    const { stamm } = rezeptAusFormular(k.formular);
    return PRAXIS.pflichtfelderFehlen({ patient: stamm, verordnung: { diagnose: "x", rezeptdatum: "x" } });
  }
  async function thedexNurStammdaten(n, k) {
    if (k.speichert || k.gespeichert || !k.thedex) return;
    const g = chat.gespraech;
    const { stamm, stammFehler } = rezeptAusFormular(k.formular);
    if (!k.wahl) { toast("Bitte zuerst auswählen, zu welchem Patienten die Daten gehören."); return; }
    if (stammFehler.length) { toast(stammFehler[0].text, { art: "warn" }); return; }
    const fehlt = thedexStammFehlt(k);
    if (fehlt.length) { toast(`Es fehlen noch: ${fehlt.join(", ")}.`, { art: "warn" }); return; }
    const gewaehlt = k.wahl === "neu" ? null : (chat.patienten || []).find((x) => x.id === k.wahl);
    if (k.wahl !== "neu" && !gewaehlt) { toast("Diesen Patienten gibt es nicht mehr – bitte neu auswählen.", { art: "warn" }); k.wahl = ""; rezeptTeileAktualisieren(n, k); return; }
    const aenderung = gewaehlt ? { ...Object.fromEntries(PRAXIS.STAMMFELDER.filter((f) => !String(gewaehlt[f] || "").trim() && String(stamm[f] || "").trim()).map((f) => [f, stamm[f]])), ...thedexGewaehlt(k) } : null;
    if (gewaehlt && !Object.keys(aenderung).length) { toast(`Nichts zu übernehmen – bei ${gewaehlt.kuerzel} ist alles schon so. Änderungen bitte abhaken.`); return; }
    k.speichert = true;
    rezeptInArbeit.add(k.id);
    rezeptTeileAktualisieren(n, k);
    try {
      let patient;
      if (!gewaehlt) ({ patient } = await abwarten(api("/api/patienten", { methode: "POST", body: { ...stamm } })));
      else ({ patient } = await abwarten(api(`/api/patienten/${gewaehlt.id}`, { methode: "PATCH", body: aenderung })));
      const felder = gewaehlt ? Object.keys(aenderung).map((f) => (FELDER_PATIENT.find(([x]) => x === f) || [, f])[1]).join(", ") : "";
      k.gespeichert = { patient_id: patient.id, kuerzel: patient.kuerzel, titel: gewaehlt ? "Stammdaten abgeglichen" : "Patient angelegt", text: gewaehlt ? `${PRAXIS.kennung(patient)} · übernommen: ${felder}` : `${PRAXIS.kennung(patient)} · ohne Rezept – Diagnose und Rezeptdatum fehlen noch` };
      delete k.speichert;
      ordner.akte.delete(patient.id);
      await patientenLaden().catch(() => {});
      toast(gewaehlt ? `Stammdaten von ${patient.kuerzel} abgeglichen.` : `Patient ${patient.kuerzel} angelegt – das Rezept fehlt noch.`, { art: "erfolg" });
    } catch (f) {
      delete k.speichert;
      if (!(f instanceof Abbruch && f.zugang)) toast(`Nicht gespeichert: ${f.message}`, { art: "fehler", dauer: 7000 });
    }
    rezeptInArbeit.delete(k.id);
    if (chat.nachrichten.includes(n)) { nachrichtNeuZeichnen(n); if (k.gespeichert) hakenZeichnen(n, k); }
    gespraechMerken(g);
  }

  /** ZIP speichern (ein Download statt zwei – Browser fragen sonst nach). */
  function zipSpeichern(bytes, name) {
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.hidden = true;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async function thedexPatient(T, kuerzelOderP) {
    if (!chat.patienten) await patientenLaden().catch(() => {});
    const p = typeof kuerzelOderP === "string" ? (chat.patienten || []).find((x) => x.kuerzel === kuerzelOderP) : kuerzelOderP;
    if (!p) { toast("Diesen Patienten gibt es nicht mehr.", { art: "warn" }); return null; }
    const pa = (ordner.akte.get(p.id) || {}).patient || p;
    const fehlt = T.exportFehlt(pa);
    if (fehlt.length) { toast(`Für THEORG fehlt bei ${p.kuerzel} noch: ${fehlt.join(", ")} – bitte in der Akte ergänzen. THEORG erkennt Patienten an Name und Geburtsdatum.`, { art: "warn", dauer: 7000 }); return null; }
    return pa;
  }
  async function thedexBerichtExport(bericht) {
    if (!bericht) return;
    let T;
    let jsPDF;
    try { [T, jsPDF] = await Promise.all([thedexLaden(), jspdfLaden()]); } catch { toast("Der Export ließ sich nicht laden – bitte Verbindung prüfen und nochmal tippen.", { art: "fehler" }); return; }
    const p = await thedexPatient(T, bericht.kuerzel);
    if (!p) return;
    try {
      const pdf = new Uint8Array(PDF.berichtErstellen(bericht, { jsPDF }).output("arraybuffer"));
      const r = T.berichtNachricht({ patient: p, anhang: { bytes: pdf, typ: "PDF" }, beschreibung: `${bericht.titel || "Therapiebericht"} vom ${PRAXIS.datumKurz(bericht.erstellt_am || Date.now())}`, therapeut: bericht.therapeut || "", sender: thedexSender(), zaehler: thedexZaehler++ });
      zipSpeichern(T.zip([r.anhang, r.tdx, { name: "LIESMICH.TXT", bytes: T.liesMich({ name: MARKE.NAME }) }]), `THEORG-${p.kuerzel}-Bericht-${r.stamm}.zip`);
      toast(`THEORG-Paket für ${p.kuerzel} gespeichert. Erst ${r.anhang.name}, dann ${r.tdx.name} in den THEDEX-Ordner von THEORG legen.`, { art: "erfolg", dauer: 8000 });
    } catch (f) { toast(f.message || "Das Paket konnte nicht erstellt werden.", { art: "fehler" }); }
  }
  async function thedexSitzungenExport(p) {
    let T;
    try { T = await thedexLaden(); } catch { toast("Der Export ließ sich nicht laden – bitte Verbindung prüfen.", { art: "fehler" }); return; }
    const pa = await thedexPatient(T, p);
    if (!pa) return;
    try {
      const { notizen } = await abwarten(api(`/api/notizen?patient_id=${encodeURIComponent(p.id)}`));
      if (!notizen.length) { toast("Noch keine Sitzung – es gibt nichts zu übergeben."); return; }
      const sortiert = [...notizen].sort((a, b) => String(a.erstellt_am).localeCompare(String(b.erstellt_am)));
      const datumText = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(x || "") ? PRAXIS.datumDeutsch(x) : PRAXIS.datumKurz(x));
      const text = T.sitzungenText({ patient: pa, notizen: sortiert, praxis: PRAXIS.PRAXIS_KOPF.name, datumText });
      const r = T.berichtNachricht({ patient: pa, anhang: { bytes: T.kodieren(text), typ: "TXT" }, beschreibung: `Sitzungsdokumentation (${sortiert.length === 1 ? "1 Sitzung" : `${sortiert.length} Sitzungen`})`, sender: thedexSender(), zaehler: thedexZaehler++ });
      zipSpeichern(T.zip([r.anhang, r.tdx, { name: "LIESMICH.TXT", bytes: T.liesMich({ name: MARKE.NAME }) }]), `THEORG-${p.kuerzel}-Sitzungen-${r.stamm}.zip`);
      toast(`THEORG-Paket mit ${sortiert.length === 1 ? "1 Sitzung" : `${sortiert.length} Sitzungen`} gespeichert. Erst ${r.anhang.name}, dann ${r.tdx.name} in den THEDEX-Ordner legen.`, { art: "erfolg", dauer: 8000 });
    } catch (f) { if (!(f instanceof Abbruch)) toast(f.message || "Das Paket konnte nicht erstellt werden.", { art: "fehler" }); }
  }

  // ---------- Akte: Stammdaten, Rezepte, Befunde (im Notizordner beim Patienten) ----------
  const DOKUMENT_ARTEN = [["befund", "Befund"], ["mrt", "MRT-Bericht"], ["arztbrief", "Arztbrief"], ["rezept", "Rezept (Scan)"], ["sonstiges", "Sonstiges"]];
  const groesseText = (b) => (b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1000))} kB`);

  function akteHtml(p, akte) {
    if (!akte) return `<section class="akte" aria-busy="true"><div class="akte-block">${skelettHtml(1, "notiz")}</div></section>`;
    const pa = akte.patient || p;
    const mitStamm = PRAXIS.hatStammdaten(pa);
    const zeile = (titel, wert) => `<div><dt>${esc(titel)}</dt><dd>${wert ? esc(wert) : '<span class="fehlt">fehlt</span>'}</dd></div>`;
    const stamm = mitStamm
      ? `<dl class="akte-liste">${zeile("Name", [pa.vorname, pa.nachname].filter(Boolean).join(" "))}${zeile("Geburtsdatum", PRAXIS.datumDeutsch(pa.geburtsdatum))}${zeile("Adresse", PRAXIS.adresseVollstaendig(pa) ? PRAXIS.adresseText(pa) : "")}${zeile("Telefon", pa.telefon)}</dl>`
      : '<p class="stumm">Für diesen Test-Patienten sind keine Stammdaten hinterlegt (nur Kürzel).</p>';
    const fehlt = (akte.fehlt || []).filter((x) => mitStamm || ["Diagnose", "Rezeptdatum"].includes(x));
    const rezepte = (akte.verordnungen || []).map((v, i) => {
      const alt = i === 0 ? PRAXIS.rezeptdatumPruefen(v.rezeptdatum).hinweis : "";
      return `<li class="akte-eintrag"><div><strong>${v.rezeptdatum ? `Rezept vom ${esc(PRAXIS.datumDeutsch(v.rezeptdatum))}` : '<span class="fehlt">Rezeptdatum fehlt</span>'}</strong>${i === 0 ? ' <span class="badge">aktuell</span>' : ""}
        <span>${esc(v.diagnose || "Diagnose fehlt")}${v.icd10 && v.icd10.length ? ` (${esc(v.icd10.join(", "))})` : ""}</span>
        <span class="stumm">${esc([v.heilmittel, v.anzahl ? `${v.anzahl} Einheiten` : "", v.frequenz, v.arzt].filter(Boolean).join(" · "))}${v.quelle === "foto" ? " · per Foto gelesen" : ""}</span>
        ${alt ? `<span class="akte-warn">${symbol("warn", "klein")}${esc(alt)}</span>` : ""}</div>
        <button class="rund-knopf" type="button" data-ordner="rezept-loeschen" data-id="${esc(p.id)}" data-wert="${esc(v.id)}" aria-label="Rezept vom ${esc(PRAXIS.datumDeutsch(v.rezeptdatum) || "ohne Datum")} löschen" title="Löschen">${symbol("muell")}</button></li>`;
    }).join("");
    const dokumente = (akte.dokumente || []).map((d) => `<li class="akte-eintrag"><div><strong>${esc(d.titel)}</strong>
        <span class="stumm">${esc((DOKUMENT_ARTEN.find(([a]) => a === d.art) || [, "Befund"])[1])}${d.datum ? ` · ${esc(PRAXIS.datumDeutsch(d.datum))}` : ""} · ${d.typ === "application/pdf" ? "PDF" : "Foto"} · ${esc(groesseText(d.groesse || 0))}</span></div>
        <div class="akte-knoepfe"><button class="knopf sekundaer klein" type="button" data-ordner="dokument-oeffnen" data-id="${esc(p.id)}" data-wert="${esc(d.id)}">${symbol(d.typ === "application/pdf" ? "pdf" : "dokument")}${d.typ === "application/pdf" ? "Laden" : "Ansehen"}</button>
        <button class="rund-knopf" type="button" data-ordner="dokument-loeschen" data-id="${esc(p.id)}" data-wert="${esc(d.id)}" aria-label="${esc(d.titel)} löschen" title="Löschen">${symbol("muell")}</button></div></li>`).join("");
    return `<section class="akte" aria-label="Akte">
      <div class="akte-block"><div class="akte-kopf"><h2 class="augenbraue">Stammdaten</h2><button class="knopf leise klein" type="button" data-ordner="stammdaten" data-id="${esc(p.id)}">${symbol("stift")}Bearbeiten</button></div>
        ${stamm}${fehlt.length ? `<p class="akte-warn">${symbol("warn", "klein")}Pflichtfelder fehlen: ${esc(fehlt.join(", "))}</p>` : ""}</div>
      <div class="akte-block"><div class="akte-kopf"><h2 class="augenbraue">Rezepte</h2><span class="akte-knoepfe"><button class="knopf sekundaer klein" type="button" data-ordner="rezept-foto" data-id="${esc(p.id)}">${symbol("kamera")}Rezept fotografieren</button><button class="knopf leise klein" type="button" data-ordner="rezept-hand" data-id="${esc(p.id)}">Von Hand</button></span></div>
        ${rezepte ? `<ul class="akte-eintraege">${rezepte}</ul>` : '<p class="stumm">Noch kein Rezept – ohne Rezept fehlen Diagnose und Rezeptdatum im Bericht.</p>'}</div>
      <div class="akte-block"><div class="akte-kopf"><h2 class="augenbraue">Befunde und Berichte</h2><button class="knopf sekundaer klein" type="button" data-ordner="dokument-hochladen" data-id="${esc(p.id)}">${symbol("hochladen")}Hochladen</button></div>
        ${dokumente ? `<ul class="akte-eintraege">${dokumente}</ul>` : '<p class="stumm">MRT-Berichte, Arztbriefe und Befunde als PDF oder Foto ablegen – sie bleiben in der Akte, auch nach Jahren.</p>'}
        <p class="feld-hinweis">PDF oder Foto bis 10 MB. ${modus.demo ? "Demo: Dateien bleiben nur, bis du die Seite neu lädst. " : ""}Nur erfundene Testdaten.</p></div>
      ${THEDEX_AN ? `<div class="akte-block"><div class="akte-kopf"><h2 class="augenbraue">THEORG (Prototyp)</h2><button class="knopf sekundaer klein" type="button" data-ordner="thedex-sitzungen" data-id="${esc(p.id)}" ${p.anzahl ? "" : "disabled"}>${symbol("austausch")}Sitzungen für THEORG</button></div>
        <p class="feld-hinweis">${p.anzahl ? "Lädt alle Sitzungen als THEDEX-Paket (ZIP) – den Inhalt legt ihr in den THEDEX-Ordner von THEORG. Den Therapiebericht gibt es unter dem Bericht mit „Für THEORG“." : "Noch keine Sitzung – es gibt nichts zu übergeben."}</p></div>` : ""}
    </section>`;
  }

  /** Allgemeiner Dialog der Akte: felder = [{ name, titel, wert, art: "text"|"select"|"checkbox", optionen, platzhalter, auto, hinweis }]. */
  function akteDialog({ titel, felder, ok = "Speichern", absenden }) {
    el.akteTitel.textContent = titel;
    el.akteOk.textContent = ok;
    el.akteFehler.hidden = true;
    el.akteFelder.innerHTML = felder.map((f) => (f.art === "select"
      ? `<label class="feld"><span>${esc(f.titel)}</span><select class="eingabefeld" name="${esc(f.name)}">${f.optionen.map(([w, t]) => `<option value="${esc(w)}"${w === f.wert ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`
      : f.art === "checkbox" ? `<label class="haken-feld"><input type="checkbox" name="${esc(f.name)}" ${f.wert ? "checked" : ""}><span>${esc(f.titel)}</span></label>`
        : `<label class="feld"><span>${esc(f.titel)}${f.pflicht ? '<b class="pflicht" aria-label="Pflichtfeld">*</b>' : ""}</span><input class="eingabefeld" name="${esc(f.name)}" value="${esc(f.wert || "")}" ${f.auto ? `autocomplete="${esc(f.auto)}"` : 'autocomplete="off"'} ${f.platzhalter ? `placeholder="${esc(f.platzhalter)}"` : ""}>${f.hinweis ? `<small>${esc(f.hinweis)}</small>` : ""}</label>`)).join("");
    return new Promise((fertig) => {
      let ergebnis = null;
      const werte = () => Object.fromEntries(felder.map((f) => { const x = el.akteFelder.querySelector(`[name="${f.name}"]`); return [f.name, f.art === "checkbox" ? x.checked : x.value]; }));
      const senden = async (e) => {
        e.preventDefault();
        el.akteOk.disabled = true;
        try {
          ergebnis = await absenden(werte());
          dialogZu(el.dialogAkte);
        } catch (f) {
          if (f instanceof Abbruch) { dialogZu(el.dialogAkte); return; }
          el.akteFehler.innerHTML = `${symbol("warn")}<span>${esc(f.message)}</span>`;
          el.akteFehler.hidden = false;
        } finally { el.akteOk.disabled = false; }
      };
      const abbrechen = () => dialogZu(el.dialogAkte);
      el.akteForm.addEventListener("submit", senden);
      el.akteAbbrechen.addEventListener("click", abbrechen);
      el.dialogAkte.addEventListener("close", () => {
        el.akteForm.removeEventListener("submit", senden);
        el.akteAbbrechen.removeEventListener("click", abbrechen);
        fertig(ergebnis);
      }, { once: true });
      dialogAuf(el.dialogAkte);
      feldStarten(el.akteFelder.querySelector("input, select"));
    });
  }

  let dokumentFuer = null; // Patient, für den gerade eine Datei gewählt wird
  async function akteNeuLaden(p) {
    ordner.akte.delete(p.id);
    await patientenLaden().catch(() => {});
    if (jetzigerHash() === `#/notizen/p/${p.id}`) patientZeigen(p.id);
  }

  /** Knöpfe der Akte (data-ordner). Ergebnis: true, wenn erledigt. */
  async function akteAktion(was, p, o) {
    if (was === "stammdaten") {
      const pa = (ordner.akte.get(p.id) || {}).patient || p;
      const r = await akteDialog({
        titel: `Stammdaten · ${p.kuerzel}`,
        felder: [
          { name: "vorname", titel: "Vorname", wert: pa.vorname, auto: "given-name", pflicht: true }, { name: "nachname", titel: "Nachname", wert: pa.nachname, auto: "family-name", pflicht: true },
          { name: "geburtsdatum", titel: "Geburtsdatum", wert: PRAXIS.datumDeutsch(pa.geburtsdatum), platzhalter: "TT.MM.JJJJ", pflicht: true },
          { name: "strasse", titel: "Straße und Nr.", wert: pa.strasse, auto: "street-address", pflicht: true }, { name: "plz", titel: "PLZ", wert: pa.plz, auto: "postal-code", pflicht: true },
          { name: "ort", titel: "Ort", wert: pa.ort, auto: "address-level2", pflicht: true }, { name: "telefon", titel: "Telefon", wert: pa.telefon, auto: "tel", pflicht: true, hinweis: "Nur erfundene Testdaten." },
        ],
        absenden: async (w) => (await api(`/api/patienten/${p.id}`, { methode: "PATCH", body: w })).patient,
      });
      if (r) { toast("Stammdaten gespeichert.", { art: "erfolg" }); await akteNeuLaden(p); }
      return true;
    }
    if (was === "rezept-foto") { await route(); rezeptStarten(p); return true; }
    if (was === "thedex-sitzungen") { await thedexSitzungenExport(p); return true; }
    if (was === "rezept-hand") {
      const r = await akteDialog({
        titel: `Rezept von Hand · ${p.kuerzel}`,
        felder: [
          { name: "rezeptdatum", titel: "Rezeptdatum", platzhalter: "TT.MM.JJJJ", pflicht: true, hinweis: "Ohne Rezeptdatum zahlt die Krankenkasse nicht." }, { name: "diagnose", titel: "Diagnose", pflicht: true },
          { name: "icd10", titel: "ICD-10 (optional)", platzhalter: "z. B. M54.5" }, { name: "heilmittel", titel: "Heilmittel (optional)", platzhalter: "z. B. KG, MT" },
          { name: "anzahl", titel: "Einheiten (optional)" }, { name: "frequenz", titel: "Frequenz (optional)" }, { name: "arzt", titel: "Ärztin/Arzt (optional)" },
          { name: "dringlich", titel: "Dringlich (14 Tage)", art: "checkbox" }, { name: "therapiebericht", titel: "Therapiebericht angefordert", art: "checkbox" },
        ],
        absenden: async (w) => (await api(`/api/patienten/${p.id}/verordnungen`, { methode: "POST", body: { ...w, quelle: "hand" } })).verordnung,
      });
      if (r) { toast("Rezept gespeichert.", { art: "erfolg" }); await akteNeuLaden(p); }
      return true;
    }
    if (was === "rezept-loeschen") {
      if (!(await frage("Rezept löschen?", "Das Rezept wird aus der Akte entfernt. Das lässt sich nicht rückgängig machen.", { ja: "Löschen", gefahr: true }))) return true;
      try { await api(`/api/verordnungen/${o.dataset.wert}`, { methode: "DELETE" }); toast("Rezept gelöscht."); } catch (f) { if (!(f instanceof Abbruch)) toast(f.message, { art: "fehler" }); }
      await akteNeuLaden(p);
      return true;
    }
    if (was === "dokument-hochladen") { dokumentFuer = p; el.dokumentDatei.value = ""; el.dokumentDatei.click(); return true; }
    if (was === "dokument-oeffnen") {
      const d = ((ordner.akte.get(p.id) || {}).dokumente || []).find((x) => x.id === o.dataset.wert);
      if (!d) return true;
      o.disabled = true;
      try {
        const { blob } = await api(`/api/dokumente/${d.id}`, { roh: true, zeit: 60000 });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        if (d.typ === "application/pdf") a.download = d.dateiname || `${d.titel}.pdf`; // PDF: laden (die strenge CSP zeigt PDFs nicht im Tab)
        else { a.target = "_blank"; a.rel = "noopener"; }
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } catch (f) { if (!(f instanceof Abbruch)) toast(f.message, { art: "fehler" }); }
      finally { o.disabled = false; }
      return true;
    }
    if (was === "dokument-loeschen") {
      if (!(await frage("Datei löschen?", "Die Datei wird aus der Akte entfernt. Das lässt sich nicht rückgängig machen.", { ja: "Löschen", gefahr: true }))) return true;
      try { await api(`/api/dokumente/${o.dataset.wert}`, { methode: "DELETE" }); toast("Datei gelöscht."); } catch (f) { if (!(f instanceof Abbruch)) toast(f.message, { art: "fehler" }); }
      await akteNeuLaden(p);
      return true;
    }
    return false;
  }

  el.dokumentDatei.addEventListener("change", async () => {
    const datei = el.dokumentDatei.files && el.dokumentDatei.files[0];
    const p = dokumentFuer;
    dokumentFuer = null;
    el.dokumentDatei.value = "";
    if (!datei || !p) return;
    if (!["application/pdf", "image/jpeg", "image/png"].includes(datei.type)) { toast("Bitte eine PDF-Datei oder ein Foto (JPEG, PNG) wählen.", { art: "warn" }); return; }
    if (datei.size > 10_000_000) { toast("Die Datei ist zu groß (höchstens 10 MB).", { art: "warn" }); return; }
    const r = await akteDialog({
      titel: `Befund ablegen · ${p.kuerzel}`,
      ok: "Hochladen",
      felder: [
        { name: "titel", titel: "Titel", wert: datei.name.replace(/\.[^.]+$/, "").slice(0, 120) },
        { name: "art", titel: "Art", art: "select", wert: /mrt/i.test(datei.name) ? "mrt" : "befund", optionen: DOKUMENT_ARTEN },
        { name: "datum", titel: "Datum des Befunds (optional)", platzhalter: "TT.MM.JJJJ" },
      ],
      absenden: async (w) => {
        const q = new URLSearchParams({ titel: w.titel || datei.name, art: w.art, ...(w.datum ? { datum: w.datum } : {}) });
        return (await api(`/api/patienten/${p.id}/dokumente?${q}`, { methode: "POST", datei, dateiName: datei.name, zeit: 120000 })).dokument;
      },
    });
    if (r) { toast(`„${r.titel}“ abgelegt.`, { art: "erfolg" }); await akteNeuLaden(p); }
  });

  // ---------- Klicks in Nachrichten und Karten ----------
  // einmal eingeblendet = fertig: auch beim Wiedererscheinen (hidden → sichtbar) nicht noch einmal
  for (const art of ["animationend", "animationcancel"]) {
    el.nachrichten.addEventListener(art, (e) => { if (e.target.classList && e.target.classList.contains("nachricht")) e.target.style.animation = "none"; });
    el.nachrichten.addEventListener(art, (e) => { if (e.animationName === "zeichnen") e.target.closest(".haken")?.classList.remove("zeichnet"); }); // einmal gezeichnet = fertig
    el.modusPill.addEventListener(art, (e) => { if (e.target === el.modusPill) el.modusPill.style.animation = "none"; });
  }

  el.nachrichten.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-aktion]");
    if (!b || b.disabled) return;
    const knoten = b.closest(".nachricht");
    const n = knoten && chat.nachrichten.find((x) => x.id === knoten.dataset.id);
    if (!n) return;
    const kk = b.closest("[data-karte]");
    const k = kk ? (n.karten || []).find((x) => x.id === kk.dataset.karte) : null;
    const aktion = b.dataset.aktion;
    const g = chat.gespraech; // Änderungen gehören zu diesem Gespräch, auch wenn inzwischen gewechselt wurde

    if (aktion === "wiederholen") return wiederholen(n);
    if (aktion === "kopieren") return kopieren(nachrichtAlsText(n), "Antwort kopiert.");
    if (aktion === "vorlesen") return vorlesen(n);
    if (aktion === "neu-laden") return location.reload();
    if (aktion.startsWith("brain-")) return BRAIN ? BRAIN.gespraech.klick(aktion, n, k, b, g) : undefined;
    if (!k) return;
    // eine aus einem anderen Tab übernommene vorläufige Antwort (dort Netzfehler, „unterwegs“) gilt hier, sobald an ihrer
    // Karte gearbeitet wird: sonst übergeht der andere Tab die Änderung, und sein nächstes Schreiben nimmt sie zurück
    if (n.unterwegs && aktion.startsWith("entwurf-") && aktion !== "entwurf-pdf" && !netzVorlaeufig.has(n) && !(chat.laeuft && chat.laeuft.puls === n)) delete n.unterwegs;

    if (aktion.startsWith("rezept-")) return rezeptKlick(aktion, n, k, b); // v2.6
    if (aktion === "patienten-neu-laden") {
      chat.patientenFehler = "";
      nachrichtNeuZeichnen(n);
      patientenLaden().catch(() => {});
      return;
    }
    if (aktion === "aufnahme-senden") return aufnahmeVonHand(k.id);
    if (aktion === "aufnahme-verwerfen") {
      if (!(await frage("Aufnahme verwerfen?", "Die Aufnahme wird gelöscht und lässt sich nicht wiederherstellen.", { ja: "Verwerfen", gefahr: true }))) return;
      const akt = (n.karten || []).find((x) => x.id === k.id) || k;
      if (akt.erledigt || !WARTE.eintraege.has(k.id)) { nachrichtNeuZeichnen(n); if (akt.erledigt) toast("Die Aufnahme war schneller – sie ist gerade angekommen."); return; }
      await eintragLoeschen(k.id);
      akt.verworfen = true;
      nachrichtNeuZeichnen(n, { weich: true });
      gespraechMerken(g);
      return;
    }
    if (aktion === "waehle") return waehlen(n, k, b.dataset.wert);
    if (aktion === "neuer-patient") {
      const p = await patientAnlegenDialog();
      if (p && g === chat.gespraech && chat.nachrichten.includes(n)) waehlen(n, k, p.id); // inzwischen gelöscht (anderer Tab): nicht im neuen Gespräch diktieren
      return;
    }
    if (aktion === "beispiel") {
      const m = chat.modus; // fest an dieses Gespräch (g) und diesen Diktat-Modus gebunden – wie eine Aufnahme
      if (chat.laeuft || erkennt) { toast(`Einen Moment – ${MARKE.NAME} ist noch beschäftigt.`); return; }
      if (!m || m.beispiel !== k.id) { toast("Wähle zuerst einen Test-Patienten für das Diktat."); return; }
      k.benutzt = true;
      nachrichtNeuZeichnen(n);
      try {
        const d = await demoApi.beispielDiktat(m.kuerzel);
        if (g !== chat.gespraech) { if (!verwaist(g)) toast("Du hast das Gespräch gewechselt – das Beispieldiktat wurde nicht gesendet."); return; }
        if (chat.laeuft || erkennt) { toast(`${MARKE.NAME} ist noch beschäftigt – das Beispieldiktat wurde nicht gesendet.`); return; }
        if (chat.modus && chat.modus !== m) { toast("Du hast etwas Neues begonnen – das Beispieldiktat wurde nicht gesendet."); return; } // z. B. Diktat für einen anderen Patienten
        diktatSenden(d.text, { beispiel: true, modusBeiAufnahme: m });
      } catch (f) { toast(f.message, { art: "fehler" }); }
      return;
    }
    if (aktion === "entwurf-bearbeiten") { k.bearbeiten = true; delete k.speichernWartet; standZeigen(); nachrichtNeuZeichnen(n, { weich: true }); autoHoeheAlle(nachrichtKnoten.get(n.id)); nachrichtKnoten.get(n.id).querySelector("textarea")?.focus(); gespraechMerken(g); return; }
    if (aktion === "entwurf-abbrechen") { k.bearbeiten = false; delete k.bearbeitung; nachrichtNeuZeichnen(n, { weich: true }); gespraechMerken(g); return; }
    if (aktion === "entwurf-uebernehmen") {
      const s = { ...k.strukturiert };
      for (const t of kk.querySelectorAll("textarea[data-abschnitt]")) s[t.dataset.abschnitt] = t.value.split("\n").map((z) => z.trim()).filter(Boolean);
      k.strukturiert = s;
      k.bearbeiten = false;
      delete k.bearbeitung;
      nachrichtNeuZeichnen(n);
      gespraechMerken(g);
      return;
    }
    if (aktion === "entwurf-speichern") return abwarten(entwurfSpeichern(n, k, b, g));
    if (aktion === "entwurf-verwerfen") {
      // v2.12: ein Speichern lief schon einmal los und riss ab – dann kann die Notiz trotzdem angekommen sein
      const vielleichtDa = k.notizId ? " Das Speichern war aber schon unterwegs – schau bitte unter „Notizen“, ob sie angekommen ist." : "";
      if (!(await frage("Entwurf verwerfen?", `Der Entwurf für ${k.kuerzel} wird nicht gespeichert.${vielleichtDa}`, { ja: "Verwerfen", gefahr: true }))) return;
      const akt = (n.karten || []).find((x) => x.id === k.id) || k; // während der Rückfrage kann ein anderer Tab die Karte ersetzt haben
      if (akt.gespeichert || akt.verworfen) { // inzwischen anderswo abgeschlossen
        nachrichtNeuZeichnen(n);
        toast(akt.gespeichert ? "Dieser Entwurf wurde inzwischen in einem anderen Fenster gespeichert." : "Dieser Entwurf wurde inzwischen in einem anderen Fenster verworfen.", { art: akt.gespeichert ? "erfolg" : "warn" });
        return;
      }
      akt.verworfen = true;
      delete akt.speichernWartet;
      standZeigen();
      nachrichtNeuZeichnen(n);
      gespraechMerken(g);
      return;
    }
    if (aktion === "entwurf-pdf") {
      try { pdfSpeichern((await api(`/api/notizen/${k.gespeichert}`)).notiz); } catch (f) { if (!(f instanceof Abbruch)) toast(f.message, { art: "fehler" }); }
      return;
    }
    if (aktion === "aenderung-uebernehmen") return abwarten(aenderungUebernehmen(n, k, b, g));
    if (aktion === "aenderung-verwerfen") {
      const akt = (n.karten || []).find((x) => x.id === k.id) || k;
      if (akt.uebernommen) { nachrichtNeuZeichnen(n); toast("Diese Änderung wurde inzwischen in einem anderen Fenster übernommen.", { art: "erfolg" }); return; }
      akt.verworfen = true;
      nachrichtNeuZeichnen(n);
      gespraechMerken(g);
      return;
    }
    if (aktion === "bericht-pdf") return berichtPdfSpeichern(k.bericht);
    if (aktion === "bericht-thedex") return thedexBerichtExport(k.bericht);
    if (aktion === "bericht-kopieren") return kopieren(berichtAlsText(k.bericht), "Bericht kopiert.");
    if (aktion === "bericht-belege") { // v2.10: Quellen je Angabe ein-/ausblenden – Fokus bleibt auf dem Knopf
      if (k.belegeWechsel) return; // Doppeltipp während des Ausblendens
      const karte = b.closest("[data-karte]");
      const umschalten = () => {
        k.belegeWechsel = false;
        k.belege = !k.belege;
        nachrichtNeuZeichnen(n, { weich: true });
        gespraechMerken(g);
        const neu = nachrichtKnoten.get(n.id);
        const neueKarte = neu && [...neu.querySelectorAll("[data-karte]")].find((x) => x.dataset.karte === k.id);
        if (neueKarte && k.belege && !WENIG_BEWEGUNG.matches) neueKarte.classList.add("belege-frisch");
        const knopf = neueKarte && neueKarte.querySelector('[data-aktion="bericht-belege"]');
        if (knopf) knopf.focus({ preventScroll: true });
      };
      const chips = k.belege && karte && !WENIG_BEWEGUNG.matches ? [...karte.querySelectorAll(".quelle-s")] : [];
      if (!chips.length || typeof chips[0].animate !== "function") return umschalten();
      k.belegeWechsel = true;
      const laeufe = chips.map((c) => c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" }));
      Promise.all(laeufe.map((x) => x.finished.catch(() => {}))).then(umschalten);
      return;
    }
  });

  // v2.5: Häkchen in der Prüfliste eines Entwurfs – gehört zur Karte (Gerät), wird mit der Notiz gespeichert
  el.nachrichten.addEventListener("change", (e) => {
    const box = e.target.closest("input[data-pruefpunkt]");
    if (!box) return;
    const knoten = box.closest(".nachricht");
    const kk = box.closest("[data-karte]");
    const n = knoten && chat.nachrichten.find((x) => x.id === knoten.dataset.id);
    const k = n && kk && (n.karten || []).find((x) => x.id === kk.dataset.karte);
    if (!k || k.typ !== "entwurf" || k.gespeichert || k.verworfen) return;
    const punkt = box.dataset.pruefpunkt;
    k.strukturiert = NL.setzen(k.strukturiert || {}, punkt, box.checked);
    nachrichtNeuZeichnen(n);
    const neu = nachrichtKnoten.get(n.id);
    const ziel = neu && [...neu.querySelectorAll("input[data-pruefpunkt]")].find((x) => x.dataset.pruefpunkt === punkt);
    if (ziel) fokusSetzen(ziel);
    gespraechMerken(chat.gespraech);
  });

  el.nachrichten.addEventListener("input", (e) => {
    if (!e.target.matches("textarea")) return;
    autoHoehe(e.target);
    // Getipptes in der Karte merken – überlebt Neuzeichnen und den Wechsel in den Notizordner
    const knoten = e.target.closest(".nachricht");
    const kk = e.target.closest("[data-karte]");
    const n = knoten && chat.nachrichten.find((x) => x.id === knoten.dataset.id);
    const k = n && kk && (n.karten || []).find((x) => x.id === kk.dataset.karte);
    if (k && e.target.dataset.abschnitt) {
      k.bearbeitung = { ...(k.bearbeitung || {}), [e.target.dataset.abschnitt]: e.target.value };
      gespraechMerken(chat.gespraech, { spaeter: true });
    }
  });

  async function waehlen(n, k, wert) {
    if (k.gewaehlt) return;
    if (chat.laeuft || erkennt) { toast(`Einen Moment – ${MARKE.NAME} ist noch beschäftigt.`); return; }
    if (k.wahl === "berichtart") {
      k.gewaehlt = wert;
      nachrichtNeuZeichnen(n);
      gespraechMerken();
      const titel = wert === "verlauf" ? "Verlaufsbericht" : "Zusammenfassung";
      senden({ text: `${titel} für ${k.kuerzel}`, senden: `Erstelle ${wert === "verlauf" ? "einen Verlaufsbericht" : "eine Zusammenfassung"} für ${k.kuerzel}.`, aktion: { typ: "bericht", patient_id: k.patient_id, art: wert } });
      return;
    }
    const p = (chat.patienten || chat.bekannte || []).find((x) => x.id === wert);
    if (!p) return;
    k.gewaehlt = wert;
    nachrichtNeuZeichnen(n);
    gespraechMerken();
    if (k.zweck === "diktat") diktatStarten(p);
    else berichtAnfordern(p); // v2.6: ein Format für alle Krankheitsbilder – keine Auswahl mehr
  }

  /** v2.12: Kennt der Server die feste Notiz-ID (dieselbe ID = nie eine zweite Notiz)? Nur dann speichert Puls von selbst nach. */
  const kannEinmalig = () => modus.demo || serverFunktionen.includes("einmalig");
  /** Notiz-ID vom Gerät (UUID, auch ohne sicheren Kontext) */
  function neueNotizId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0")).join("");
  }

  /**
   * Entwurf speichern. v2.12: Scheitert es am Netz, bleibt er auf dem Gerät und Puls speichert ihn von selbst nach (knopf =
   * null). Die Notiz-ID steht vorher fest und ist im Gespräch gesichert: Kam die Notiz doch an und nur die Antwort ging
   * verloren, legt der Server beim nächsten Versuch keine zweite an.
   */
  async function entwurfSpeichern(n, k, knopf, g = chat.gespraech) {
    if (k.speichert) return;
    if (k.gespeichert || k.verworfen) { nachrichtNeuZeichnen(n); return; } // inzwischen anderswo abgeschlossen
    k.speichert = true;
    if (k.speichernWartet) { nachrichtNeuZeichnen(n); standZeigen(); }
    else if (knopf) { knopf.disabled = true; knopf.innerHTML = '<span class="drehen"></span>Speichere …'; }
    const knopfZurueck = () => { if (knopf) { knopf.disabled = false; knopf.innerHTML = `${symbol("haken")}Speichern`; } };
    // Dasselbe Gespräch in mehreren Tabs: Prüfen, Speichern und Ablegen auf dem Gerät nacheinander (Web Locks). Ein zweiter
    // Tab, der im selben Moment speichert, wartet und findet danach „gespeichert“ – sonst gäbe es zwei Notizen.
    const nacheinander = g.gespeichert && verlauf.ablage && navigator.locks ? (f) => mitSperre(`puls-entwurf-${k.id}`, f) : (f) => f();
    // das Gespräch ist inzwischen gelöscht (in einem anderen Tab, auch per „Abmelden + Gespräche löschen“): nicht senden,
    // nichts wieder anlegen – die Notiz kann dort schon gespeichert sein
    const gespraechWeg = () => {
      if (!verwaist(g)) anderswoGeloescht(g, { still: true }); // Meldung des anderen Tabs noch unterwegs
      knopfZurueck();
      if (!abmeldenLaeuft && !verlauf.abgemeldet) toast("Nicht gespeichert – das Gespräch wurde inzwischen gelöscht. Ob die Notiz schon da ist, siehst du im Notizordner.", { art: "warn", dauer: 8000 });
    };
    try {
      await nacheinander(async () => {
        if (verwaist(g)) return gespraechWeg();
        // dort schon gespeichert? Dann nicht ein zweites Mal (doppelte Notiz)
        // (auch: während des Wartens hat das Zusammenführen den Entwurf als anderswo gespeichert/verworfen gemeldet)
        const stand = g.gespeichert && verlauf.ablage ? await entwurfInAblage(g.id, k.id) : null;
        if (verwaist(g) || (stand && stand.fehlt && g.abgelegt)) return gespraechWeg();
        const schon = k.gespeichert || (stand && stand.notiz) || k.gespeichert;
        if (!schon && k.verworfen) {
          nachrichtNeuZeichnen(n);
          toast("Dieser Entwurf wurde inzwischen in einem anderen Fenster verworfen.", { art: "warn" });
          return;
        }
        if (schon) {
          k.gespeichert = schon;
          delete k.speichernWartet;
          delete k.verworfen;
          k.bearbeiten = false;
          delete k.bearbeitung;
          nachrichtNeuZeichnen(n);
          hakenZeichnen(n, k);
          await gespraechMerken(g);
          toast("Dieser Entwurf wurde schon in einem anderen Fenster gespeichert.", { art: "erfolg", aktion: { text: "Ansehen", tun: () => { location.hash = `#/notizen/n/${schon}`; } } });
          return;
        }
        speichernBis = Math.max(speichernBis, Date.now() + 20500); // Abmelden wartet auf diese Antwort (api: höchstens 20 s)
        if (kannEinmalig() && !k.notizId) { k.notizId = neueNotizId(); await gespraechMerken(g); }
        const { notiz } = await api("/api/notizen", { methode: "POST", body: { ...(kannEinmalig() ? { id: k.notizId } : {}), patient_id: k.patient_id, rohtext: k.rohtext || "", strukturiert: k.strukturiert } });
        k.gespeichert = notiz.id;
        delete k.speichernWartet;
        for (const e of [...WARTE.eintraege.values()]) if (e.abgegeben && e.text === k.rohtext) eintragLoeschen(e.id); // das Diktat steht jetzt in der Notiz
        ordner.notizenVon.delete(notiz.patient_id); // Patientenseite beim nächsten Besuch frisch
        ordner.notizen.set(notiz.id, notiz); // „Ansehen“ öffnet sofort
        if (g === chat.gespraech && chat.modus && chat.modus.typ === "diktat" && chat.modus.patient_id === k.patient_id) modusSetzen(null);
        nachrichtNeuZeichnen(n);
        hakenZeichnen(n, k);
        patientenLaden().catch(() => {});
        toast(`Gespeichert bei ${k.kuerzel}${modus.demo ? " (Demo)" : ""}.`, { art: "erfolg", aktion: { text: "Ansehen", tun: () => { location.hash = `#/notizen/n/${notiz.id}`; } } });
        await gespraechMerken(g); // erst auf dem Gerät, dann die Sperre freigeben
      });
    } catch (f) {
      if (f instanceof Abbruch && f.gesperrt) toast("Dieser Entwurf wird gerade in einem anderen Fenster gespeichert – bitte dort nachsehen.", { art: "warn", dauer: 7000 });
      else if (f instanceof Abbruch && f.zugang) toast(`Nicht gespeichert (${k.kuerzel}): Der Zugangscode galt nicht mehr.`, { art: "fehler", dauer: 8000 });
      else if (!(f instanceof Abbruch) && WS.einordnen(f) !== "hand" && kannEinmalig() && !abmeldenLaeuft && !verwaist(g)) {
        // Netz weg oder Server gestört: bleibt auf dem Gerät und wird von selbst gespeichert
        const neu = !k.speichernWartet;
        k.speichernWartet = true;
        if (neu) toast(`${f.netz ? "Kein Netz" : "Das Speichern klappt gerade nicht"} – der Entwurf für ${k.kuerzel} ist auf diesem Gerät sicher und wird von selbst gespeichert.`, { dauer: 6000 });
      } else if (!(f instanceof Abbruch)) {
        delete k.speichernWartet;
        toast(`Nicht gespeichert: ${f.message}`, { art: "fehler", dauer: 6000 });
      }
      knopfZurueck();
    } finally {
      k.speichert = false;
      if (!k.gespeichert && k.notizId) { nachrichtNeuZeichnen(n); gespraechMerken(g); }
      standZeigen();
      nachsendenPlanen();
    }
  }

  /**
   * v2.5 „Übernehmen“ eines Änderungsvorschlags – derselbe Weg wie das Bearbeiten im Notizordner (PATCH /api/notizen/:id)
   * und dieselben Schutzmechanismen wie beim Speichern eines Entwurfs: Sperre über Tabs (zweimal tippen oder zwei Tabs =
   * eine Änderung), Stand in der Ablage (anderswo schon übernommen/verworfen), gelöschtes Gespräch, Abmelden wartet.
   * Angewendet wird auf den frisch geladenen Stand: Steht eine Vorher-Zeile dort nicht mehr (die Notiz wurde inzwischen
   * geändert), wird nichts gespeichert. Gelöschte Notiz: Hinweis auf der Karte. Das Original-Diktat bleibt unberührt.
   */
  async function aenderungUebernehmen(n, k, knopf, g = chat.gespraech) {
    if (k.speichert) return;
    if (k.uebernommen || k.verworfen || k.fehlt || k.veraltet) { nachrichtNeuZeichnen(n); return; }
    k.speichert = true;
    knopf.disabled = true;
    knopf.innerHTML = '<span class="drehen"></span>Übernehme …';
    const zurueck = () => { if (knopf.isConnected) { knopf.disabled = false; knopf.innerHTML = `${symbol("haken")}Übernehmen`; } };
    const nacheinander = g.gespeichert && verlauf.ablage && navigator.locks ? (f) => mitSperre(`puls-aenderung-${k.id}`, f) : (f) => f();
    const gespraechWeg = () => {
      if (!verwaist(g)) anderswoGeloescht(g, { still: true });
      zurueck();
      if (!abmeldenLaeuft && !verlauf.abgemeldet) toast("Nicht übernommen – das Gespräch wurde inzwischen gelöscht. Ob die Notiz schon geändert ist, siehst du im Notizordner.", { art: "warn", dauer: 8000 });
    };
    try {
      await nacheinander(async () => {
        if (verwaist(g)) return gespraechWeg();
        const stand = g.gespeichert && verlauf.ablage ? await karteInAblage(g.id, k.id) : null;
        if (verwaist(g) || (stand && stand.fehlt && g.abgelegt)) return gespraechWeg();
        const dort = stand && stand.karte;
        if (k.uebernommen || (dort && dort.uebernommen)) {
          k.uebernommen = k.uebernommen || dort.uebernommen;
          delete k.verworfen;
          nachrichtNeuZeichnen(n);
          await gespraechMerken(g);
          toast("Diese Änderung wurde schon in einem anderen Fenster übernommen.", { art: "erfolg", aktion: { text: "Ansehen", tun: () => { location.hash = `#/notizen/n/${k.uebernommen}`; } } });
          return;
        }
        if (k.verworfen || (dort && dort.verworfen)) {
          k.verworfen = true;
          nachrichtNeuZeichnen(n);
          toast("Dieser Vorschlag wurde inzwischen in einem anderen Fenster verworfen.", { art: "warn" });
          return;
        }
        speichernBis = Math.max(speichernBis, Date.now() + 20500); // Abmelden wartet (api: höchstens 20 s je Anfrage)
        const { notiz: alt } = await api(`/api/notizen/${encodeURIComponent(k.notiz_id)}`);
        const ergebnis = NL.aenderungAnwenden(alt.strukturiert || {}, k.aenderungen);
        if (ergebnis.konflikt) {
          k.veraltet = true;
          nachrichtNeuZeichnen(n);
          await gespraechMerken(g);
          toast(`Nicht übernommen – die Notiz wurde inzwischen geändert. Frag ${MARKE.NAME} bitte noch einmal.`, { art: "warn", dauer: 7000 });
          return;
        }
        speichernBis = Math.max(speichernBis, Date.now() + 20500);
        const { notiz } = await api(`/api/notizen/${encodeURIComponent(k.notiz_id)}`, { methode: "PATCH", body: { strukturiert: ergebnis.strukturiert, pruefung_basis: (alt.strukturiert && alt.strukturiert.pruefung) || [] } });
        k.uebernommen = notiz.id;
        ordner.notizen.set(notiz.id, notiz);
        ordner.notizenVon.delete(notiz.patient_id);
        if (offeneNotiz && offeneNotiz.id === notiz.id && ordner.bearbeiten !== notiz.id) offeneNotiz = notiz;
        nachrichtNeuZeichnen(n);
        hakenZeichnen(n, k);
        toast(`Änderung übernommen (${k.kuerzel}${modus.demo ? ", Demo" : ""}).`, { art: "erfolg", aktion: { text: "Ansehen", tun: () => { location.hash = `#/notizen/n/${notiz.id}`; } } });
        await gespraechMerken(g); // erst auf dem Gerät, dann die Sperre freigeben
      });
    } catch (f) {
      if (f && f.status === 404) {
        k.fehlt = true;
        nachrichtNeuZeichnen(n);
        gespraechMerken(g);
        toast("Nicht übernommen – diese Notiz gibt es nicht mehr.", { art: "warn", dauer: 7000 });
      } else if (f instanceof Abbruch && f.gesperrt) toast("Diese Änderung wird gerade in einem anderen Fenster übernommen – bitte dort nachsehen.", { art: "warn", dauer: 7000 });
      else if (f instanceof Abbruch && f.zugang) toast(`Nicht übernommen (${k.kuerzel}): Der Zugangscode galt nicht mehr.`, { art: "fehler", dauer: 8000 });
      else if (!(f instanceof Abbruch)) toast(`Nicht übernommen: ${f.message}`, { art: "fehler", dauer: 6000 });
      zurueck();
    } finally {
      k.speichert = false;
    }
  }

  /** Eine Karte in der gespeicherten Fassung des Gesprächs (Ablage) – oder fehlt das Gespräch dort? */
  async function karteInAblage(gespraechId, kartenId) {
    try {
      const nachrichten = await verlauf.ablage.laden(gespraechId);
      if (!Array.isArray(nachrichten)) return { karte: null, fehlt: nachrichten === null };
      for (const m of nachrichten) for (const x of (m && m.karten) || []) if (x && x.id === kartenId) return { karte: x, fehlt: false };
    } catch { /* egal – dann normal weiter */ }
    return { karte: null, fehlt: false };
  }

  /**
   * Web Lock mit Frist: frei → sofort. Belegt (ein anderer Tab speichert denselben Entwurf) → sagen, worauf gewartet wird,
   * und höchstens 25 s warten (länger als eine Anfrage) – hält ein angehaltener Tab (iOS) die Sperre fest, nicht ewig.
   */
  async function mitSperre(name, f) {
    let frei = false;
    const wert = await navigator.locks.request(name, { ifAvailable: true }, (sperre) => { if (!sperre) return null; frei = true; return f(); });
    if (frei) return wert;
    toast(`Dieser Entwurf wird gerade in einem anderen Fenster gespeichert – ${MARKE.NAME} wartet darauf.`);
    const ab = new AbortController();
    const uhr = setTimeout(() => ab.abort(), 25000);
    let bekommen = false;
    try {
      return await navigator.locks.request(name, { signal: ab.signal }, () => { bekommen = true; clearTimeout(uhr); return f(); });
    } catch (e) {
      if (!bekommen && ab.signal.aborted) throw Object.assign(new Abbruch(), { gesperrt: true });
      throw e;
    } finally {
      clearTimeout(uhr);
    }
  }

  /**
   * Gespeicherte Fassung des Gesprächs (Ablage): Ist dieser Entwurf dort schon gespeichert (notiz = ID)? Fehlt das Gespräch
   * dort (fehlt) – dann hat es ein anderer Tab gelöscht, wenn es hier schon abgelegt war.
   */
  async function entwurfInAblage(gespraechId, kartenId) {
    try {
      const nachrichten = await verlauf.ablage.laden(gespraechId);
      if (!Array.isArray(nachrichten)) return { notiz: null, fehlt: nachrichten === null };
      for (const m of nachrichten) for (const k of (m && m.karten) || []) if (k && k.id === kartenId && k.gespeichert) return { notiz: k.gespeichert, fehlt: false };
    } catch { /* egal – dann normal speichern */ }
    return { notiz: null, fehlt: false };
  }

  /**
   * v2.10: Der PDF-Baustein (jsPDF, 420 KB) lädt nicht mehr beim Start, sondern kurz danach im Leerlauf – der erste
   * Bildaufbau am Handy wird nicht mehr davon gebremst. Tippt jemand vorher auf „PDF“, wird kurz darauf gewartet.
   */
  let jspdfVersprechen = null;
  function jspdfLaden() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    if (!jspdfVersprechen) {
      jspdfVersprechen = new Promise((ok, nein) => {
        const s = document.createElement("script");
        s.src = "vendor/jspdf.umd.min.js?v=4.2.1";
        s.onload = () => (window.jspdf && window.jspdf.jsPDF ? ok(window.jspdf.jsPDF) : nein(new Error("PDF-Baustein fehlt")));
        s.onerror = () => { jspdfVersprechen = null; s.remove(); nein(new Error("PDF-Baustein nicht geladen")); };
        document.head.append(s);
      });
    }
    return jspdfVersprechen;
  }
  addEventListener("load", () => setTimeout(() => (window.requestIdleCallback || ((f) => f()))(() => { jspdfLaden().catch(() => { /* beim Tipp auf „PDF“ neu versucht */ }); }), 1200), { once: true });
  async function pdfErzeugen(bauen, name) {
    let jsPDF;
    try { jsPDF = await jspdfLaden(); } catch { return toast("PDF konnte nicht geladen werden – bitte Verbindung prüfen und nochmal tippen.", { art: "fehler" }); }
    try { bauen(jsPDF).save(name); } catch { toast("PDF konnte nicht erstellt werden.", { art: "fehler" }); }
  }
  function pdfSpeichern(notiz) { return pdfErzeugen((jsPDF) => PDF.erstellen(notiz, { jsPDF }), PDF.dateiname(notiz)); }
  function berichtPdfSpeichern(bericht) { return pdfErzeugen((jsPDF) => PDF.berichtErstellen(bericht, { jsPDF }), PDF.berichtDateiname(bericht)); }

  // ---------- Test-Patienten ----------
  /**
   * v2.12, Start ohne Netz: Die Patientenliste kommt immer vom Server und bleibt nie auf dem Gerät. Wer in den Gesprächen hier
   * schon vorkommt, lässt sich trotzdem wählen: die zuletzt benutzten Kürzel aus den Karten.
   */
  async function bekanntePatienten() {
    const aus = new Map();
    for (const e of [...verlauf.eintraege].sort((a, b) => b.geaendert - a.geaendert).slice(0, 20)) {
      let nachrichten = null;
      try { nachrichten = verlauf.inhalte.has(e.id) ? verlauf.inhalte.get(e.id).nachrichten : await verlauf.ablage.laden(e.id); } catch { nachrichten = null; }
      for (const k of VERLAUF.kartenVon(Array.isArray(nachrichten) ? nachrichten : []).reverse()) {
        const p = k.gespeichert && k.gespeichert.patient_id ? k.gespeichert : k;
        if (p.patient_id && p.kuerzel && !aus.has(p.patient_id)) aus.set(p.patient_id, { id: p.patient_id, kuerzel: p.kuerzel, pseudonym: k.pseudonym || "" });
      }
      if (aus.size >= 6) break;
    }
    return [...aus.values()].slice(0, 6);
  }

  async function patientenLaden() {
    let patienten;
    try {
      ({ patienten } = await api("/api/patienten"));
    } catch (f) {
      // offene Auswahl-Karten zeigen den Fehler mit „Nochmal versuchen“ statt ewig Platzhalter
      if (!(f instanceof Abbruch)) {
        if (NETZ.weg && !chat.patienten) chat.bekannte = await bekanntePatienten();
        chat.patientenFehler = f.message;
        for (const n of chat.nachrichten) if ((n.karten || []).some((k) => k.typ === "auswahl" && !k.gewaehlt)) nachrichtNeuZeichnen(n);
      }
      throw f;
    }
    chat.patienten = patienten;
    chat.patientenFehler = "";
    chat.bekannte = [];
    seitenPatientenZeigen();
    // Auswahl-Karten mit der Liste füllen – auch schon beantwortete (nach dem Neuladen standen dort sonst Platzhalter)
    for (const n of chat.nachrichten) if ((n.karten || []).some((k) => k.typ === "auswahl")) nachrichtNeuZeichnen(n);
    return patienten;
  }

  function seitenPatientenZeigen() {
    const liste = chat.patienten || [];
    ersetzen(el.seitenPatienten, liste.length
      ? `<h2 class="augenbraue">Test-Patienten</h2>${liste.map((p) => `<a href="#/notizen/p/${esc(p.id)}"><b>${esc(p.kuerzel)}</b><span>${esc(kurzName(p))}</span><span class="badge">${esc(p.anzahl ?? 0)}</span></a>`).join("")}`
      : "");
  }

  /** Dialog „Neuer Test-Patient“. Ergebnis: der angelegte Patient oder null. */
  function patientAnlegenDialog() {
    el.patientKuerzel.value = "";
    el.patientPseudonym.value = "";
    el.patientFehler.hidden = true;
    el.patientKuerzel.removeAttribute("aria-invalid");
    return new Promise((ok) => {
      let ergebnis = null;
      const absenden = async (e) => {
        e.preventDefault();
        el.patientAnlegen.disabled = true;
        try {
          const { patient } = await api("/api/patienten", { methode: "POST", body: { kuerzel: el.patientKuerzel.value, pseudonym: el.patientPseudonym.value } });
          ergebnis = patient;
          await patientenLaden().catch(() => {});
          dialogZu(el.dialogPatient);
          toast(`Test-Patient ${patient.kuerzel} angelegt.`, { art: "erfolg" });
        } catch (f) {
          if (f instanceof Abbruch) { dialogZu(el.dialogPatient); return; }
          el.patientFehler.innerHTML = `${symbol("warn")}<span>${esc(f.message)}</span>`;
          el.patientFehler.hidden = false;
          el.patientKuerzel.setAttribute("aria-invalid", "true");
          el.patientKuerzel.focus({ preventScroll: true }); // dort geht es weiter – auch mit offener Tastatur
        } finally {
          el.patientAnlegen.disabled = false;
        }
      };
      const abbrechen = () => dialogZu(el.dialogPatient);
      el.patientForm.addEventListener("submit", absenden);
      el.patientAbbrechen.addEventListener("click", abbrechen);
      el.dialogPatient.addEventListener("close", () => {
        el.patientForm.removeEventListener("submit", absenden);
        el.patientAbbrechen.removeEventListener("click", abbrechen);
        ok(ergebnis);
      }, { once: true });
      dialogAuf(el.dialogPatient);
      feldStarten(el.patientKuerzel);
    });
  }

  // ==========================================================
  // 7 Eingabe und Aufnahme
  // ==========================================================
  function autoHoehe(t) {
    t.style.height = "auto";
    t.style.height = `${Math.min(t.scrollHeight + 2, t.classList.contains("eingabe-text") ? 168 : 600)}px`;
  }
  function autoHoeheAlle(wurzel) { if (wurzel) for (const t of wurzel.querySelectorAll("textarea")) autoHoehe(t); }

  // v2.12, Tastatur offen: Android verkleinert das Fenster darum. Zwischen Kopfzeile, Chips und Eingabe blieben zum Bearbeiten
  // eines Entwurfs am kleinen Handy keine 100 px. Wer in einer Karte schreibt, hat den Platz jetzt für sich; wer unten
  // schreibt, sieht das Gespräch (style.css, .tippt-karte und .tippt-unten). Zurück geht es erst kurz nach dem Verlassen des
  // Feldes: Sonst schöbe sich die Eingabe beim Antippen von „Übernehmen“ unter den Finger.
  if (GROB) {
    let uhr = 0;
    const schreibt = (x) => x instanceof HTMLElement && x.matches('textarea, select, input:not([type="checkbox"], [type="radio"], [type="file"])');
    const zeigen = () => {
      const a = document.activeElement;
      document.documentElement.classList.toggle("tippt-unten", a === el.text);
      document.documentElement.classList.toggle("tippt-karte", schreibt(a) && el.nachrichten.contains(a));
    };
    document.addEventListener("focusin", () => { clearTimeout(uhr); if (schreibt(document.activeElement)) zeigen(); else uhr = setTimeout(zeigen, 400); });
    document.addEventListener("focusout", () => { clearTimeout(uhr); uhr = setTimeout(zeigen, 400); });
  }

  let erkennt = false;
  let mikroGesperrt = false;

  let mikroPerTastatur = false; // Aufnahme per Leertaste/Enter gestartet → danach Fokus zurück aufs Mikrofon
  function eingabeAktualisieren() {
    const laeuft = Boolean(chat.laeuft);
    const hatText = Boolean(el.text.value.trim());
    el.senden.disabled = (!laeuft && !hatText) || (!laeuft && erkennt);
    el.senden.innerHTML = symbol(laeuft ? "stopp" : "senden");
    el.senden.setAttribute("aria-label", laeuft ? "Antwort stoppen" : "Senden");
    el.senden.classList.toggle("stoppt", laeuft);
    el.mikro.disabled = laeuft || erkennt;
    // per Tastatur aufgenommen: Fokus zurück aufs Mikrofon, sobald es wieder geht (ein gesperrter Knopf verliert ihn)
    if (!el.mikro.disabled && mikroPerTastatur && (document.activeElement === document.body || !document.activeElement)) {
      mikroPerTastatur = false;
      el.mikro.focus();
    }
    for (const c of document.querySelectorAll("[data-schnell]")) c.disabled = laeuft || erkennt;
  }

  el.text.enterKeyHint = GROB ? "enter" : "send";
  el.text.addEventListener("input", () => { autoHoehe(el.text); eingabeAktualisieren(); });
  el.text.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !GROB) {
      e.preventDefault();
      if (!chat.laeuft) el.eingabe.requestSubmit(); // während einer Antwort: nichts tun (Doppel-Enter, Vorausschreiben)
    }
    if (e.key === "Escape" && chat.modus) modusSetzen(null);
  });
  // Stoppen nur über den Stopp-Knopf (derselbe Knopf wie Senden) – nie über Enter
  el.senden.addEventListener("click", (e) => {
    if (!chat.laeuft) return;
    e.preventDefault();
    chat.laeuft.abbruch.abort();
  });
  el.eingabe.addEventListener("submit", (e) => {
    e.preventDefault();
    if (chat.laeuft) return;
    const text = el.text.value.trim();
    if (!text || erkennt) return;
    el.text.value = "";
    autoHoehe(el.text);
    eingabeAktualisieren();
    if (GROB) el.text.blur(); // Antwort nicht hinter der Tastatur verstecken
    textSenden(text, "");
  });

  /** Text + Modus → was an Puls geht (Diktat, Suche, „Merke dir“, normale Frage). */
  function auftragAus(text, art, m, { beispiel = false } = {}) {
    if (m && m.typ === "diktat") return { text, senden: `Diktat für ${m.kuerzel}: ${text}`, aktion: { typ: "diktat", patient_id: m.patient_id, text }, art: "diktat", kuerzel: m.kuerzel, beispiel };
    if (m && m.typ === "suche") return { text, senden: `Suche in meinen Notizen: ${text}`, art: "suche" };
    if (m && m.typ === "merken") {
      const t = String(text || "").trim();
      return { text: /^(?:puls[,:]?\s+)?(?:bitte\s+)?merk(?:e)?\s+dir\b/i.test(t) ? t : `Merke dir: ${t}`, art, beispiel };
    }
    return { text, art, beispiel };
  }
  /** Getippter oder gesprochener Text → je nach Modus Diktat, Suche oder normale Frage. */
  function textSenden(text, art, modusBeiAufnahme, { beispiel = false } = {}) {
    const m = modusBeiAufnahme !== undefined ? modusBeiAufnahme : chat.modus;
    if (m && m.typ === "diktat") return diktatSenden(text, { modusBeiAufnahme: m, beispiel });
    const auftrag = auftragAus(text, art, m, { beispiel });
    if (m && (m.typ === "suche" || m.typ === "merken")) modusSetzen(null); // eine Nachricht = eine Suche bzw. ein neues Wissen
    if (m && m.typ === "suche") return senden(auftrag);
    if (BRAIN && BRAIN.gespraech.textAbfangen(auftrag.text, art, m && m.typ === "merken" ? null : m)) return undefined; // Interview-Antwort oder Brain-Befehl
    return senden(auftrag);
  }

  function diktatSenden(text, { beispiel = false, modusBeiAufnahme = null } = {}) {
    const m = modusBeiAufnahme || chat.modus;
    if (!m || m.typ !== "diktat") return;
    senden(auftragAus(text, "diktat", m, { beispiel }));
  }

  // ---------- Wellen-Anzeige ----------
  const WELLEN = 32;
  el.wellen.innerHTML = "<i></i>".repeat(WELLEN);
  const balken = [...el.wellen.children];
  const pegelVerlauf = new Array(WELLEN).fill(0);
  let letzterBalken = 0;
  function pegelZeigen(p) {
    el.eingabe.style.setProperty("--pegel", p.toFixed(3));
    const jetzt = performance.now();
    if (jetzt - letzterBalken < 60) return;
    letzterBalken = jetzt;
    pegelVerlauf.shift();
    pegelVerlauf.push(Math.min(1, p * 1.6));
    balken.forEach((b, i) => b.style.setProperty("--h", pegelVerlauf[i].toFixed(3)));
  }

  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  /** Hinweis direkt unter der Eingabezeile (dort, wo Blick und Finger gerade sind), danach wieder der normale Satz. */
  const fussZeile = document.querySelector(".eingabe-fuss");
  const FUSS_TEXT = fussZeile ? fussZeile.textContent : "";
  let fussUhr = null;
  let fussStand = { text: "", kurz: "", art: "" }; // v2.12: was gerade wartet („1 Diktat wartet …“, „Kein Netz …“) – steht, bis es sich ändert
  const STAND_ZEICHEN = { wartet: "uhr", netz: "offline", ok: "haken" };
  function fussZeichnen() {
    const { text, kurz, art } = fussStand;
    fussZeile.className = `eingabe-fuss${text ? ` stand ${art}` : ""}`;
    if (text) fussZeile.innerHTML = `${art === "sendet" ? '<span class="drehen"></span>' : symbol(STAND_ZEICHEN[art] || "uhr")}<span class="lang">${esc(text)}</span><span class="kurz">${esc(kurz || text)}</span>`;
    else fussZeile.textContent = FUSS_TEXT;
  }
  /** Stand der Warteschlange setzen. Ein kurzer Hinweis (fussHinweis) darf ausreden, danach steht wieder der Stand da. */
  function standSetzen(text, art = "", kurz = "") {
    if (!fussZeile || (fussStand.text === text && fussStand.art === (text ? art : ""))) return;
    fussStand = { text, kurz, art: text ? art : "" };
    if (!fussUhr) fussZeichnen();
  }
  function fussHinweis(text, { art = "", dauer = 5000 } = {}) {
    if (!fussZeile) return toast(text, { art });
    clearTimeout(fussUhr);
    fussZeile.textContent = text;
    fussZeile.className = `eingabe-fuss hinweis${art ? ` ${art}` : ""}`;
    fussUhr = setTimeout(() => { fussUhr = null; fussZeichnen(); }, dauer);
  }

  const aufnahme = AUFNAHME.erstelle({
    beiZustand(phase) {
      el.eingabe.classList.toggle("nimmt-auf", phase === "aufnahme" || phase === "startet");
      el.eingabe.classList.toggle("erkennt", phase === "stoppt" || erkennt);
      if (phase === "aufnahme") el.aufnahmeText.textContent = "Loslassen zum Senden";
      if (phase === "startet") el.aufnahmeText.textContent = "Mikrofon startet …";
      if (phase === "bereit" && !erkennt) { pegelVerlauf.fill(0); balken.forEach((b) => b.style.setProperty("--h", "0")); }
      // v2.6: Ist die Aufnahme vorbei (oder gar nicht gestartet), darf kein gemerkter Finger übrig bleiben – sonst
      // ignorierte das Mikrofon jeden weiteren Druck (Philipps Fehler: „lässt sich nicht stoppen“).
      if (phase === "bereit" || phase === "stoppt") zeigerVergessen();
      if (phase === "bereit") setTimeout(() => nachsenden(), 0); // was während der Aufnahme gewartet hat
      el.mikro.setAttribute("aria-label", phase === "aufnahme" || phase === "startet" ? "Aufnahme beenden und senden" : "Gedrückt halten und sprechen");
      eingabeAktualisieren();
    },
    beiPegel: pegelZeigen,
    beiZeit(s) {
      el.aufnahmeZeit.textContent = mmss(s);
      el.aufnahmeZeit.classList.toggle("knapp", s >= AUFNAHME.WARNUNG_AB_S);
    },
    beiBeginn: aufnahmeBegonnen, // v2.12: ab hier liegt jede Sekunde sicher auf dem Gerät (Abschnitt 7b)
    beiStueck: aufnahmeStueck,
    beiNichts: aufnahmeWarNichts,
    beiFertig(a) { const id = aufnahmeBeendet("wartet", a); if (id) aufnahmeLosschicken(id); else if (!abmeldenLaeuft) aufnahmeVerwaist(); },
    beiFehler({ text, hilfe }) {
      if (hilfe) {
        if (jetzigerHash() !== chatHash()) location.hash = chatHash();
        lokaleAntwort(hilfe.schritte && hilfe.schritte.length ? "Ich komme gerade nicht ans Mikrofon." : text, [{ typ: "hilfe", id: neueId(), titel: hilfe.titel || AUFNAHME.BLOCKIERT.titel, text: hilfe.text || "", schritte: hilfe.schritte || [] }]);
      } else fussHinweis(text, { art: "fehler", dauer: 8000 });
    },
    beiHinweis(text) { fussHinweis(text); },
    beiVerworfen(a) {
      const id = aufnahmeBeendet("verworfen", a);
      if (!id) return;
      speicher.schreiben("lokal", VERWORFEN(), id); // sofort geschrieben: gilt auch, wenn die App im selben Moment zugeht
      if (!gestartet) { eintragLoeschen(id); return; } // beim Abmelden verworfen: nichts zum Zurückholen anbieten
      const endgueltig = setTimeout(() => { if ((WARTE.eintraege.get(id) || {}).zustand === "verworfen") eintragLoeschen(id); }, 20000);
      toast("Aufnahme verworfen.", { dauer: 9000, aktion: { text: "Rückgängig", tun: async () => {
        clearTimeout(endgueltig);
        const e = abmeldenLaeuft ? null : await eintragAendern(id, { zustand: "wartet" });
        if (!e) { aufnahmeVerwaist(); return; } // Gespräch gelöscht oder abgemeldet
        speicher.loeschen("lokal", VERWORFEN());
        aufnahmeLosschicken(id); // ist Puls beschäftigt, steht sie als Karte im Gespräch und geht von selbst raus
      } } });
    },
  });

  // ==========================================================
  // 7b Warteschlange (v2.12, warteschlange.js): Kein Diktat geht verloren
  //   Jede Aufnahme ist vom ersten Ton an ein Eintrag auf diesem Gerät. Bei gutem Netz merkt man davon nichts: „Ich schreibe
  //   mit …“, Text, Antwort – und der Eintrag ist wieder weg. Hakt es, steht im Gespräch eine Karte, die Eingabe ist sofort
  //   wieder frei, und nachsenden() schickt die Aufnahme, sobald es geht: das älteste zuerst, immer nur ein Fenster.
  //   Dasselbe gilt für Antworten und Entwürfe, die am Netz gescheitert sind (n.nachsenden, k.speichernWartet).
  // ==========================================================
  /** So lange schaut man auf „Ich schreibe mit …“ – danach geht es im Hintergrund weiter und die Eingabe ist frei. */
  const VORNE_MS = 10000;
  /** Eine getippte Frage, die am Netz gescheitert ist, beantwortet Puls höchstens so lange von selbst (Diktate immer). */
  const FRAGE_GILT_MS = 12 * 3600 * 1000;

  /** Welche Seiten von Puls gibt es gerade (dieser Browser)? null: verrät der Browser nicht. */
  async function lebendeSeiten() {
    try {
      const d = await navigator.locks.query();
      return new Set((d.held || []).map((l) => String(l.name || "")).filter((n) => n.startsWith("puls-seite-")).map((n) => n.slice(11)));
    } catch { return null; }
  }
  // Solange diese Seite lebt, hält sie eine Sperre mit ihrem Namen – so wissen andere Fenster (und der nächste Start), ob sich
  // noch jemand um eine Aufnahme kümmert
  try { if (navigator.locks) navigator.locks.request(`puls-seite-${SEITE}`, () => new Promise(() => {})).catch(() => {}); } catch { /* ohne Sperren gilt nur die Zeit */ }

  // ---------- Einträge ----------
  const VERWORFEN = () => schluessel("aufnahme-verworfen"); // die zuletzt weggezogene Aufnahme (nur ihre ID)
  const leihe = () => ({ seite: SEITE, bis: Date.now() + WS.LEIHE_MS });
  const meins = (e) => Boolean(e.leihe && e.leihe.seite === SEITE);
  const warteSagen = () => { if (WARTE.kanal) WARTE.kanal.senden({ art: "geaendert" }); };

  /** Schreibvorgänge eines Eintrags streng nacheinander (Anlegen, Stück für Stück, Abschluss). */
  function derReiheNach(id, f) {
    const k = WARTE.ketten.get(id) || { ende: Promise.resolve(), offen: 0 };
    WARTE.ketten.set(id, k);
    k.offen += 1;
    const p = k.ende.then(f);
    k.ende = p.catch(() => {}).then(() => { k.offen -= 1; });
    return p;
  }
  const schreibtNoch = (id) => Boolean((WARTE.ketten.get(id) || {}).offen);
  /** Der Speicher macht nicht mit (voll, gesperrt): Die Aufnahme lebt weiter, aber nur in diesem Fenster – das sagt auch ihre Karte. */
  function nurHier(id) {
    const e = WARTE.eintraege.get(id);
    if (e) WARTE.eintraege.set(id, { ...e, nurHier: true });
  }
  /** Hier wird gerade daran gearbeitet (gesprochen oder gesendet). Bloßes Warten zählt nicht. */
  const inArbeit = (id) => WARTE.aktiv.has(id) || Boolean(WARTE.nimmtAuf && WARTE.nimmtAuf.id === id);
  /**
   * In einem anderen Fenster hat sich jemand abgemeldet, dieses hier ist noch offen: Was ab jetzt entsteht, bleibt nur in
   * diesem Fenster. Auf dem Gerät läge es sonst für den nächsten Menschen bereit, der sich hier anmeldet.
   * Nahm der Browser den Code nie an (Speicher voll, gesperrt), sagt sein Fehlen nichts.
   */
  const geraetAbgemeldet = () => { if (modus.demo || !zugang || zugangLag !== zugang || abmeldenLaeuft) return false; try { return localStorage.getItem("puls.zugang") === null; } catch { return false; } };
  /** Steht der Text dieser Aufnahme schon im gespeicherten Gespräch? null: Das Gespräch gibt es dort nicht. */
  async function schonImGespraech(e) {
    let dort = null;
    try { dort = await verlauf.ablage.laden(e.gespraechId); } catch { dort = null; }
    return dort ? dort.some((n) => n && n.id === e.id) : null;
  }
  /**
   * Der Eintrag ist vom Gerät verschwunden. Hat ihn ein anderes Fenster geschickt (sein Text steht im Gespräch), das Gespräch
   * gelöscht oder sich dort jemand abgemeldet, ist er auch hier weg – versprochen war „geht verloren“. Nur was hier in diesem
   * Moment gesprochen oder gesendet wird, geht noch zu Ende, ohne wieder etwas auf dem Gerät abzulegen.
   */
  async function lebtHierWeiter(e) {
    if (!inArbeit(e.id) || abmeldenLaeuft || verlauf.abgemeldet || verlauf.geloescht.has(e.gespraechId)) return false;
    const da = await schonImGespraech(e);
    const g = verlauf.inhalte.get(e.gespraechId) || (chat.gespraech.id === e.gespraechId ? chat.gespraech : null);
    if (da === null) return !(g && g.abgelegt); // schon einmal abgelegt und nicht mehr da: dort gelöscht
    return !da;
  }

  /**
   * Eintrag ändern (in der Ablage geprüft). Ergebnis: der neue Stand – oder null, wenn es ihn nicht mehr gibt bzw. wenn() nein
   * sagt. nurVorhanden: Gibt es ihn auf dem Gerät nicht mehr, ist er weg – hat das Senden noch nicht begonnen, beginnt es nicht.
   */
  async function eintragAendern(id, felder, { wenn = null, nurVorhanden = false } = {}) {
    const e = WARTE.eintraege.get(id);
    if (!e) return null;
    let neu = null;
    if (!e.nurHier) {
      try { neu = await derReiheNach(id, () => WARTE.ablage.aendern(id, felder, { wenn })); } catch { nurHier(id); }
      if (neu === undefined) {
        if (!nurVorhanden && (await lebtHierWeiter(e))) nurHier(id);
        else { eintragVergessen(id); return null; }
      }
    }
    const jetzt = WARTE.eintraege.get(id);
    if (!jetzt) return null; // inzwischen gelöscht
    if (jetzt.nurHier) {
      if (wenn && !wenn(jetzt)) return null;
      neu = { ...jetzt, ...felder };
    }
    if (!neu) return null;
    WARTE.eintraege.set(id, neu);
    warteSagen();
    return neu;
  }

  /** Aus diesem Fenster nehmen (in der Ablage ist er schon weg oder gleich). Läuft gerade ein Senden, bricht es ab. */
  function eintragVergessen(id) {
    WARTE.eintraege.delete(id);
    WARTE.holen.delete(id);
    const ab = WARTE.aktiv.get(id);
    if (ab) ab.abort();
    if (WARTE.nimmtAuf && WARTE.nimmtAuf.id === id) WARTE.nimmtAuf = null;
    aufnahmeZeichnen(id);
    standZeigen();
  }
  /** Weg damit – vom Gerät und aus dem Speicher. Immer beides: Ist mittendrin ein Schreiben gescheitert, liegt dort noch der Anfang. */
  async function eintragLoeschen(id) {
    eintragVergessen(id);
    if (WARTE.ablage) await derReiheNach(id, () => WARTE.ablage.loeschen(id)).catch(() => {});
    if (speicher.lesen("lokal", VERWORFEN()) === id) speicher.loeschen("lokal", VERWORFEN());
    WARTE.ketten.delete(id);
    warteSagen();
  }

  /** Alles weg: „Alle Gespräche löschen“ und jedes Abmelden. Hängt der Speicher, holt der nächste Start es nach. */
  async function warteLeeren() {
    for (const ab of WARTE.aktiv.values()) ab.abort();
    clearTimeout(WARTE.uhr);
    WARTE.eintraege = new Map();
    WARTE.holen.clear();
    WARTE.nimmtAuf = null;
    standZeigen();
    clearTimeout(WARTE.oeffnenUhr);
    clearTimeout(WARTE.fremdUhr);
    if (!WARTE.ablage) return;
    let geleert = WARTE.ablage.art === "indexeddb"; // sonst liegt vielleicht noch etwas in IndexedDB, das hier nicht zu sehen war
    try { await WARTE.ablage.leeren(); } catch { geleert = false; }
    if (!geleert) await WS.resteLoeschen({ demo: modus.demo });
    warteSagen();
  }

  /** Aufnahmen, die beim Löschen oder Abmelden verloren gingen (ohne die, die gerade erst entsteht, verworfen oder schon abgegeben ist). */
  const offeneAufnahmen = (id = null) => [...WARTE.eintraege.values()].filter((e) => e.zustand !== "laeuft" && e.zustand !== "verworfen" && !e.abgegeben && (!id || e.gespraechId === id));
  const aufnahmeSatz = (n, wo = "") => (n === 1 ? ` Eine Aufnahme${wo} ist noch nicht gesendet und geht verloren.` : n > 1 ? ` ${n} Aufnahmen${wo} sind noch nicht gesendet und gehen verloren.` : "");

  /**
   * Abmelden, Gespräche bleiben: Antworten und Speichern, die noch aufs Netz warten, nicht mehr von selbst nachholen. Die
   * Karten stehen wieder da wie vorher („Nochmal versuchen“ bzw. „Speichern“).
   */
  async function wartendesZuruecknehmen() {
    for (const g of await gespraecheMitOffenem()) {
      for (const n of g.nachrichten) {
        delete n.nachsenden;
        for (const k of n.karten || []) delete k.speichernWartet;
      }
      await gespraechMerken(g);
    }
  }

  // ---------- Start ----------
  async function warteStarten() {
    clearTimeout(WARTE.uhr);
    if (WARTE.kanal) WARTE.kanal.schliessen();
    if (WARTE.ablage) WARTE.ablage.schliessen();
    // neu angemeldet, ohne sich abzumelden (der Code galt nicht mehr): Was nur in diesem Fenster liegt, bleibt
    const bleibt = WARTE.demo === modus.demo ? [...WARTE.eintraege.values()].filter((e) => e.nurHier) : [];
    WARTE.demo = modus.demo;
    WARTE.eintraege = new Map(bleibt.map((e) => [e.id, e]));
    for (const id of [...WARTE.holen.keys()]) if (!WARTE.eintraege.has(id)) WARTE.holen.delete(id);
    WARTE.ketten.clear();
    WARTE.pausen.clear();
    WARTE.ablage = await WS.oeffnen({ demo: modus.demo });
    WARTE.kanal = VERLAUF.kanal(modus.demo ? "puls-demo-warteschlange" : "puls-warteschlange", warteAuffrischen);
    await warteAuffrischen();
    await warteRetten();
    warteNachOeffnen();
  }
  /** IndexedDB hat beim Start nicht geantwortet (kommt auf dem iPhone vor): in Ruhe noch einmal – dort könnten Aufnahmen warten. */
  function warteNachOeffnen(versuch = 0) {
    clearTimeout(WARTE.oeffnenUhr);
    if (WARTE.ablage.art === "indexeddb" || !window.indexedDB || versuch > 3) return;
    const { ablage } = WARTE;
    WARTE.oeffnenUhr = setTimeout(async () => {
      const neu = await WS.oeffnen({ demo: modus.demo });
      if (WARTE.ablage !== ablage || abmeldenLaeuft || verlauf.abgemeldet) { neu.schliessen(); return; }
      if (neu.art !== "indexeddb") { warteNachOeffnen(versuch + 1); return; }
      WARTE.ablage = neu;
      await warteAuffrischen();
      await warteRetten();
      nachsenden();
    }, [4000, 15000, 60000, 300000][versuch]);
  }

  /** Stand aus der Ablage lesen – beim Start und wenn ein anderes Fenster etwas geändert hat. */
  async function warteAuffrischen() {
    if (!WARTE.ablage) return;
    let liste;
    try { liste = await WARTE.ablage.alle(); } catch { return; }
    const vorher = WARTE.eintraege;
    const neu = new Map(liste.map((e) => [e.id, e]));
    // was dieses Fenster gerade schreibt, aufnimmt oder sendet, kennt es selbst am besten
    for (const e of vorher.values()) if (e.nurHier || schreibtNoch(e.id) || inArbeit(e.id)) neu.set(e.id, e);
    WARTE.eintraege = neu;
    for (const id of [...WARTE.holen.keys()]) if (!neu.has(id)) WARTE.holen.delete(id); // anderswo gelöscht: auch der Ton hier
    for (const id of new Set([...vorher.keys(), ...neu.keys()])) {
      const [a, b] = [vorher.get(id), neu.get(id)];
      if (!a || !b || a.zustand !== b.zustand || a.grund !== b.grund || a.fehlerText !== b.fehlerText) aufnahmeZeichnen(id);
    }
    standZeigen();
    fremdeBeobachten();
  }

  /**
   * In einem anderen Fenster wird gerade gesprochen oder gesendet. Geht es dabei zu (geschlossen, abgestürzt), meldet sich
   * niemand mehr: Solange dort etwas in Arbeit ist, schaut dieses Fenster nach und übernimmt – nicht erst der nächste Start.
   */
  const FREMD_MS = 10000;
  function fremdeBeobachten() {
    clearTimeout(WARTE.fremdUhr);
    const nebenan = [...WARTE.eintraege.values()].some((e) => (e.zustand === "laeuft" ? e.seite !== SEITE : Boolean(e.leihe) && e.leihe.seite !== SEITE));
    if (nebenan) WARTE.fremdUhr = setTimeout(verwaisteRetten, FREMD_MS);
  }
  async function verwaisteRetten() {
    if (!gestartet || !WARTE.ablage || abmeldenLaeuft || verlauf.abgemeldet) return;
    await warteAuffrischen(); // frisch lesen: Wer noch spricht, hat in der letzten Sekunde geschrieben
    if (!WARTE.eintraege.size) return;
    await warteRetten({ nurVerwaiste: true });
    nachsenden();
  }

  /** Liegt die Karte dieser Aufnahme im gespeicherten Gespräch? */
  async function karteImGespraech(e) {
    try { return VERLAUF.kartenVon((await verlauf.ablage.laden(e.gespraechId)) || []).some((k) => k.id === e.id); } catch { return true; }
  }

  /**
   * Beim Start aufräumen: Verworfenes und Aufnahmen gelöschter Gespräche löschen. Eine Aufnahme, deren Fenster mitten im
   * Sprechen verschwand (App weggewischt, Akku leer), gilt ab jetzt als fertig – gesichert ist sie bis auf die letzte
   * Sekunde. Und jede wartende Aufnahme bekommt eine Karte in ihrem Gespräch, damit man sie dort findet.
   * nurVerwaiste: später, für ein Fenster, das inzwischen verschwunden ist (sprach es noch oder kam es nicht mehr zur Karte?).
   */
  async function warteRetten({ nurVerwaiste = false } = {}) {
    const lebende = await lebendeSeiten();
    let gesperrt = [];
    try { gesperrt = JSON.parse(speicher.lesen("lokal", SPERRE()) || "[]"); } catch { gesperrt = []; }
    const geleertAm = geleertAmLesen();
    const verworfen = speicher.lesen("lokal", VERWORFEN());
    if (verworfen && !nurVerwaiste) speicher.loeschen("lokal", VERWORFEN());
    for (const e of [...WARTE.eintraege.values()].sort(WS.nachAlter)) {
      if (nurVerwaiste && (inArbeit(e.id) || !(e.zustand === "laeuft" || e.zustand === "verworfen" || (!e.karte && !e.text)))) continue;
      if (WS.belegt(e, { seite: SEITE, lebende })) continue;
      const gespraechWeg = (Array.isArray(gesperrt) && gesperrt.includes(e.gespraechId)) || e.erstellt <= geleertAm;
      if (gespraechWeg || e.zustand === "verworfen" || e.id === verworfen || (e.zustand === "laeuft" && !WS.lohntSich(e))) { await eintragLoeschen(e.id); continue; }
      let jetzt = e;
      if (e.zustand === "laeuft") {
        jetzt = await eintragAendern(e.id, { zustand: "wartet", abgerissen: true, naechster: 0, leihe: null }, { wenn: (x) => x.zustand === "laeuft" && !WS.belegt(x, { seite: SEITE, lebende }) });
        if (!jetzt) continue;
      }
      if (jetzt.text) { // schon erkannt: Steht der Text im Gespräch, fehlte nur noch das Löschen
        if (await schonImGespraech(jetzt)) { await eintragLoeschen(jetzt.id); continue; }
        if (jetzt.abgegeben) jetzt = (await eintragAendern(jetzt.id, { abgegeben: false, naechster: 0 })) || jetzt; // das Gespräch ging verloren: noch einmal hinein
      }
      // die App ging genau zwischen Karte und Sichern zu, oder das Gerät war voll: noch einmal – ohne Karte sähe sie niemand
      if (jetzt.karte && !(await karteImGespraech(jetzt))) jetzt = (await eintragAendern(jetzt.id, { karte: false })) || jetzt;
      if (!jetzt.karte) await aufnahmeKarte(jetzt.id, { vomLetztenMal: true });
    }
  }

  // ---------- Aufnehmen: jede Sekunde sichern ----------
  function aufnahmeBegonnen({ mime }) {
    const jetzt = Date.now();
    const m = chat.modus ? { ...chat.modus } : null;
    if (m) delete m.beispiel;
    const e = { id: neueId(), zustand: "laeuft", seite: SEITE, gespraechId: chat.gespraech.id, modus: m, mime, erstellt: jetzt, stand: jetzt, dauer: 0, teile: 0, versuche: 0, naechster: 0 };
    WARTE.nimmtAuf = { id: e.id, nr: 0 };
    WARTE.eintraege.set(e.id, e);
    geleertAmLesen(); // wurde die Uhr seit „Alle löschen“ zurückgestellt, gilt das nicht für diese Aufnahme
    // andere Fenster wissen dann Bescheid: Geht dieses hier mittendrin zu, übernehmen sie (fremdeBeobachten)
    if (WARTE.ablage && WARTE.ablage.art === "indexeddb" && !geraetAbgemeldet()) derReiheNach(e.id, () => WARTE.ablage.neu(e)).then(warteSagen, () => nurHier(e.id));
    else nurHier(e.id);
  }
  function aufnahmeStueck(blob, { dauerMs, maxPegel, pegelGemessen }) {
    const a = WARTE.nimmtAuf;
    const e = a && WARTE.eintraege.get(a.id);
    if (!e) return;
    const nr = a.nr++;
    const stand = { stand: Date.now(), dauer: Math.round(dauerMs), maxPegel, pegelGemessen };
    WARTE.eintraege.set(e.id, { ...e, ...stand, teile: nr + 1 });
    if (e.nurHier) return;
    derReiheNach(e.id, async () => WARTE.ablage.stueck(e.id, nr, await blob.arrayBuffer(), stand))
      .then(async (da) => { if (da === false && WARTE.eintraege.has(e.id) && (await lebtHierWeiter(e))) nurHier(e.id); }) // mitten im Sprechen anderswo abgemeldet
      .catch(() => nurHier(e.id));
  }
  /**
   * Losgelassen (oder weggezogen): Eintrag abschließen. Der Modus beim Loslassen zählt – außer man ist beim Sprechen in ein
   * anderes Gespräch geraten (Zurück-Geste): Dann bleibt der vom Anfang, sonst ginge ein Diktat ohne Patient los.
   * Ergebnis: ID oder null (inzwischen gelöscht).
   */
  function aufnahmeBeendet(zustand, { holen, dauerMs }) {
    const a = WARTE.nimmtAuf;
    WARTE.nimmtAuf = null;
    const e = a && WARTE.eintraege.get(a.id);
    if (!e) return null;
    const m = chat.gespraech.id !== e.gespraechId ? e.modus : chat.modus ? { ...chat.modus } : null;
    if (m) delete m.beispiel;
    const felder = { zustand, modus: m, dauer: Math.round(dauerMs), stand: Date.now(), leihe: leihe() };
    WARTE.eintraege.set(a.id, { ...e, ...felder });
    WARTE.holen.set(a.id, holen);
    eintragAendern(a.id, felder);
    standZeigen();
    return a.id;
  }
  /** Nichts daraus geworden (zu kurz, leer, stumm). */
  function aufnahmeWarNichts() {
    const a = WARTE.nimmtAuf;
    WARTE.nimmtAuf = null;
    if (a) eintragLoeschen(a.id);
  }

  /** Fertig aufgenommen (oder „Rückgängig“): sofort schicken, wenn Puls frei und das Netz da ist – sonst wartet sie als Karte. */
  function aufnahmeLosschicken(id) {
    const e = WARTE.eintraege.get(id);
    if (!e) return;
    if (e.gespraechId === chat.gespraech.id && !erkennt && !chat.laeuft && aufnahme.phase === "bereit" && !NETZ.weg) { erkennen(id); return; }
    aufnahmeKarte(id)
      .then(() => (WARTE.aktiv.has(id) ? null : eintragAendern(id, { leihe: null }, { wenn: meins }))) // hier geht gerade nichts raus – ein anderes Fenster darf
      .then(() => nachsenden({ sofort: true }));
  }

  // ---------- Karte im Gespräch ----------
  /**
   * Gespräch einer Aufnahme: das offene, ein gespeichertes – oder, wenn es noch nie gespeichert war (die App verschwand bei der
   * ersten Aufnahme), ein neues mit derselben ID. null: gelöscht · undefined: gerade nicht lesbar (später noch einmal).
   */
  async function gespraechDerAufnahme(e) {
    const id = e.gespraechId;
    if (chat.gespraech.id === id) return verwaist(chat.gespraech) ? null : chat.gespraech;
    if (!id || verlauf.abgemeldet || verlauf.geloescht.has(id)) return null;
    const da = await gespraechHolen(id);
    if (da) return da;
    if (verlauf.eintraege.some((x) => x.id === id)) return undefined;
    if (verlauf.geloescht.has(id)) return null;
    const g = { ...gespraechAnlegen(), id, erstellt: e.erstellt };
    verlauf.inhalte.set(id, g);
    return g;
  }

  function kartenText(e, { vomLetztenMal = false } = {}) {
    const diktat = WS.istDiktat(e);
    const was = diktat ? `Dein Diktat für **${e.modus.kuerzel}**` : "Deine Aufnahme";
    const klein = was.charAt(0).toLowerCase() + was.slice(1);
    const es = diktat ? "es" : "sie";
    if (e.abgerissen) return `${was} brach ab, als ${MARKE.NAME} geschlossen wurde. Gesichert ist alles bis ${WS.mmss(e.dauer)} – ich schicke es von selbst. Bitte prüf danach, ob am Ende etwas fehlt.`;
    if (e.grund === "code") return `${was} ist noch nicht gesendet, weil der Zugangscode nicht mehr galt. Ich schicke ${es} jetzt.`;
    if (e.zustand === "fest" || e.grund === "server") return `${was} ist nicht angekommen.`;
    if (NETZ.weg || e.grund === "netz") return `Kein Netz – ${klein} ist auf diesem Gerät gesichert. Ich schicke ${es}, sobald die Verbindung wieder da ist. Du kannst solange weitermachen.`;
    if (vomLetztenMal) return `${was} war noch nicht angekommen, als ${MARKE.NAME} geschlossen wurde. Ich schicke ${es} jetzt.`;
    if (chat.laeuft) return `${was} ist gesichert und kommt gleich dran.`;
    return `Die Verbindung ist langsam. ${was} ist gesichert und wird weiter gesendet – du kannst solange weitermachen.`;
  }

  /** Hier bleibt etwas liegen: den Browser bitten, seinen Speicher nicht von sich aus zu leeren. Firefox fragte dafür nach – dort nicht. */
  let speicherBehalten = () => {
    speicherBehalten = () => {};
    if (/Firefox/.test(navigator.userAgent) || !navigator.storage || !navigator.storage.persist) return;
    try { navigator.storage.persist().catch(() => {}); } catch { /* nur eine Bitte */ }
  };

  /** Die Karte zur Aufnahme zeigen (einmal je Aufnahme) – in ihrem eigenen Gespräch, auch wenn gerade ein anderes offen ist. */
  async function aufnahmeKarte(id, wie = {}) {
    const e = await eintragAendern(id, { karte: true }, { wenn: (x) => !x.karte }); // zwei Fenster zugleich: nur eines legt sie an
    if (!e) return;
    if (!modus.demo) speicherBehalten();
    const g = await gespraechDerAufnahme(e);
    if (g === null) { await eintragLoeschen(id); return; }
    if (!g || !WARTE.eintraege.has(id)) return;
    if (VERLAUF.kartenVon(g.nachrichten).some((k) => k.id === id)) { aufnahmeZeichnen(id); return; }
    // „ein Diktat = ein Entwurf“: abgegeben ist abgegeben – das nächste Diktat fragt wieder nach dem Patienten
    const m = chat.modus;
    if (g === chat.gespraech && m && e.modus && m.typ === e.modus.typ && m.typ !== "interview" && m.patient_id === e.modus.patient_id && !wie.vomLetztenMal) modusSetzen(null);
    lokaleAntwort(kartenText(e, wie), [{ typ: "aufnahme", id }], g, {}, { ruhig: Boolean(wie.vomLetztenMal) });
    await gespraechMerken(g);
    if ((g !== chat.gespraech || el.chat.hidden) && !wie.vomLetztenMal) {
      toast(`${WS.istDiktat(e) ? `Dein Diktat für ${e.modus.kuerzel}` : "Deine Aufnahme"} ist gesichert und wird gesendet, sobald es geht.`, { dauer: 5000, aktion: { text: "Ansehen", tun: () => { location.hash = chatHash(g); } } });
    }
  }

  /** Karte (falls gerade zu sehen) auf den Stand der Warteschlange bringen. */
  function aufnahmeZeichnen(id) {
    const n = chat.nachrichten.find((x) => (x.karten || []).some((k) => k.typ === "aufnahme" && k.id === id));
    if (n) nachrichtNeuZeichnen(n, { weich: true });
  }
  function aufnahmeAbschliessen(g, id, felder) {
    const n = g.nachrichten.find((x) => (x.karten || []).some((k) => k.typ === "aufnahme" && k.id === id));
    if (!n) return false;
    const k = n.karten.find((x) => x.id === id);
    Object.assign(k, felder);
    nachrichtNeuZeichnen(n, { weich: true });
    if (felder.erledigt) hakenZeichnen(n, k);
    return true;
  }

  // ---------- Schicken ----------
  /** Hochladen erst, wenn die App sichtbar ist (iOS bricht Hintergrund-Uploads gern ab). */
  function sichtbar() {
    if (!document.hidden) return Promise.resolve();
    return new Promise((ok) => {
      const pruefen = () => { if (!document.hidden) { document.removeEventListener("visibilitychange", pruefen); ok(); } };
      document.addEventListener("visibilitychange", pruefen);
    });
  }

  /** Das Gespräch der Aufnahme wurde inzwischen gelöscht (oder abgemeldet): nichts parken, nichts senden, nichts behalten. */
  function aufnahmeVerwaist() {
    toast("Die Aufnahme wurde verworfen – ihr Gespräch ist gelöscht oder du hast dich abgemeldet.", { dauer: 5000 });
  }

  /** Ton als Base64-WAV: frisch aufgenommen aus dem Speicher, sonst aus den gesicherten Stücken. */
  async function tonHolen(e) {
    const frisch = WARTE.holen.get(e.id);
    if (frisch) return frisch();
    let stuecke = [];
    try { stuecke = await WARTE.ablage.stuecke(e.id); } catch { throw Object.assign(new Error("Der Speicher dieses Geräts antwortet gerade nicht."), { status: 503 }); }
    if (!stuecke.length) throw Object.assign(new Error("Der Ton dieser Aufnahme ist nicht mehr auf dem Gerät."), { keineWiederholung: true });
    const { b64, dauerMs, pegel } = await AUFNAHME.lesen(stuecke, e.mime);
    // Zu Ende gesprochene Aufnahmen gehen immer raus – genau wie beim ersten Versuch. Nur ein abgerissenes Stück ohne Ton
    // nicht: Bei Stille erfindet die Spracherkennung Text
    if (e.abgerissen && (dauerMs < WS.MIN_DAUER_MS / 2 || pegel < WS.STUMM_UNTER)) return "";
    return b64;
  }

  /**
   * Eine Aufnahme schicken und ihren Text ins Gespräch bringen – genau einmal. Ergebnis: "da" · "leer" (nichts verstanden) ·
   * "wartet" (kommt später von selbst dran) · "hand" (nur noch auf Wunsch) · "weg" (gelöscht, abgemeldet) · "belegt" (ein
   * anderes Fenster ist dran). vorne(): true, solange die Nutzerin auf „Ich schreibe mit …“ schaut.
   */
  async function eintragSenden(id, { vorne = () => false } = {}) {
    if (!WARTE.eintraege.has(id)) return "weg";
    if (WARTE.aktiv.has(id)) return "belegt";
    const abbruch = new AbortController();
    WARTE.aktiv.set(id, abbruch);
    let uhr = null;
    try {
      const lebende = await lebendeSeiten();
      const anfang = WARTE.eintraege.get(id);
      const frei = (x) => ["wartet", "erkannt", "fest"].includes(x.zustand) && !WS.belegt(x, { seite: SEITE, lebende });
      let e = await eintragAendern(id, { leihe: leihe() }, { wenn: frei, nurVorhanden: !vorne() });
      if (!e) return await nichtMehrMeins(anfang);
      aufnahmeZeichnen(id); // erst jetzt „Wird gesendet …“ – ist ein anderes Fenster dran, flackert hier nichts
      standZeigen();
      uhr = setInterval(() => { eintragAendern(id, { leihe: leihe() }, { wenn: meins }).catch(() => {}); }, WS.LEIHE_MS / 3);
      if (!e.text) {
        const b64 = await tonHolen(e);
        if (document.hidden) {
          if (!vorne()) return "wartet"; // im Hintergrund nicht warten: Ein anderes, sichtbares Fenster soll schicken können
          await sichtbar();
          // solange weg gewesen (Handy gesperrt): Hat inzwischen ein anderes Fenster übernommen?
          if (!abbruch.signal.aborted && !(await eintragAendern(id, { leihe: leihe() }, { wenn: frei }))) return await nichtMehrMeins(e);
        }
        if (abbruch.signal.aborted) return "weg";
        let text = "";
        if (b64) {
          const zweck = WS.istDiktat(e) ? "diktat" : e.modus && e.modus.typ === "interview" ? "antwort" : "frage";
          const demoZusatz = modus.demo ? `?zweck=${zweck}${zweck === "diktat" ? `&patient=${encodeURIComponent(e.modus.kuerzel)}` : ""}` : "";
          // Zeit nach Größe: 5 Minuten Ton sind rund 13 MB – auf langsamer Leitung reichten feste 3 Minuten nie
          abbruch.unterwegs = true;
          const d = await api(`/api/transkribieren${demoZusatz}`, { methode: "POST", text: b64, zeit: Math.max(180000, 60000 + b64.length / 25), signal: abbruch.signal });
          abbruch.unterwegs = false;
          if (!d || typeof d.text !== "string") throw Object.assign(new Error("Die Spracherkennung hat nicht richtig geantwortet."), { status: 502 });
          text = d.text.trim();
        }
        if (abmeldenLaeuft || verlauf.abgemeldet || !WARTE.eintraege.has(id)) return "weg"; // gelöscht oder beim Abmelden: nichts mehr senden
        if (!text) return await aufnahmeLeer(e, { vorne: vorne() });
        // erst sichern, dann ins Gespräch: Bricht es hier ab, muss niemand noch einmal zuhören
        const vorher = e;
        e = await eintragAendern(id, { text, zustand: "erkannt" }, { wenn: meins });
        if (!e) return await nichtMehrMeins(vorher); // inzwischen gelöscht – oder ein anderes Fenster hat übernommen
        WARTE.holen.delete(id);
        aufnahmeZeichnen(id);
      }
      return await textAbliefern(e, { vorne: vorne() });
    } catch (f) {
      const e = WARTE.eintraege.get(id);
      if (!e || abmeldenLaeuft || verlauf.abgemeldet) return "weg";
      if (abbruch.neu) { await eintragAendern(id, { naechster: 0 }); return "wartet"; } // auf dem iPhone eingefroren (unten): gleich noch einmal
      if (f instanceof Abbruch && !f.zugang) return "weg";
      if (f instanceof Abbruch) { // der Zugangscode gilt nicht mehr (401): bleibt liegen, bis jemand den neuen eingibt
        await eintragAendern(id, { zustand: e.text ? "erkannt" : "wartet", grund: "code", naechster: 0 });
        return "wartet";
      }
      const art = WS.einordnen(f);
      const versuche = (Number(e.versuche) || 0) + 1;
      const serverfehler = (Number(e.serverfehler) || 0) + (art === "server" ? 1 : 0);
      const vonSelbst = art === "netz" || (art === "server" && serverfehler < WS.MAX_SERVERFEHLER);
      await eintragAendern(id, {
        zustand: vonSelbst ? (e.text ? "erkannt" : "wartet") : "fest", versuche, serverfehler, grund: art, fehlerText: f.message,
        unlesbar: art === "nein", naechster: WS.naechsterVersuch(art === "server" ? serverfehler + 2 : versuche),
      });
      if (!(WARTE.eintraege.get(id) || {}).nurHier) WARTE.holen.delete(id); // liegt sicher auf dem Gerät: Speicher frei geben
      return vonSelbst ? "wartet" : "hand";
    } finally {
      clearInterval(uhr);
      WARTE.aktiv.delete(id);
      if (WARTE.eintraege.has(id)) await eintragAendern(id, { leihe: null }, { wenn: meins });
      aufnahmeZeichnen(id);
      standZeigen();
    }
  }

  /** Der Eintrag gehört nicht (mehr) diesem Fenster: "belegt" – ein anderes ist dran · "da" – es hat ihn schon abgeliefert · "weg". */
  async function nichtMehrMeins(e) {
    await warteAuffrischen();
    if (e && WARTE.eintraege.has(e.id)) return "belegt";
    return e && (await schonImGespraech(e)) ? "da" : "weg";
  }

  /** Nichts zu verstehen: dieselbe Aufnahme noch einmal zu schicken hilft nicht – sagen und löschen. */
  async function aufnahmeLeer(e, { vorne }) {
    const g = vorne ? null : await gespraechDerAufnahme(e);
    if (g && aufnahmeAbschliessen(g, e.id, { leer: true, fehlerText: "In der Aufnahme habe ich nichts verstanden." })) await gespraechMerken(g);
    else if (vorne) fussHinweis("Ich habe nichts verstanden. Bitte nochmal deutlich sprechen.", { art: "warn" });
    await eintragLoeschen(e.id);
    return "leer";
  }

  /** Der Text ist da: ins Gespräch damit – vorne wie immer, sonst nebenher (die Eingabe bleibt frei). */
  async function textAbliefern(e, { vorne }) {
    const g = await gespraechDerAufnahme(e);
    if (g === undefined) throw Object.assign(new Error("Das Gespräch zu dieser Aufnahme lässt sich gerade nicht öffnen."), { status: 503 });
    if (!g || verwaist(g) || abmeldenLaeuft) { await eintragLoeschen(e.id); return "weg"; }
    const m = e.modus;
    if (m && m.typ === "interview" && BRAIN) { // die Antwort gehört zu einer Frage im Brain – erst muss es da sein
      try { await BRAIN.bereit(); } catch { throw Object.assign(new Error("Das Brain lässt sich gerade nicht laden."), { status: 503 }); }
    }
    const schonDa = () => g.nachrichten.some((n) => n.id === e.id);
    if (!schonDa()) {
      const frei = g === chat.gespraech && !chat.laeuft && aufnahme.phase === "bereit" && (vorne || !erkennt);
      if (vorne) { erkennt = false; el.eingabe.classList.remove("erkennt"); }
      if (modus.demo && vorne) toast("Demo-Modus: Statt deiner Aufnahme steht hier ein Beispieltext.", { dauer: 5000 });
      idDerNaechsten = e.id;
      if (m && m.typ === "interview" && BRAIN) BRAIN.gespraech.interviewNachreichen(e.text, "stimme", m, g, { nebenher: !frei });
      else if (frei && (vorne || !m)) textSenden(e.text, "stimme", m, { beispiel: modus.demo });
      else abwarten(senden({ ...auftragAus(e.text, "stimme", m && m.typ === "interview" ? null : m, { beispiel: modus.demo }), g, nebenher: true }));
      idDerNaechsten = null;
      if (!schonDa()) { await eintragAendern(e.id, { naechster: Date.now() + 5000 }); return "wartet"; } // nicht angenommen – nichts verlieren
    }
    aufnahmeAbschliessen(g, e.id, { erledigt: true });
    let sicher = await gespraechMerken(g); // erst steht der Text im gespeicherten Gespräch …
    if (sicher === false && !(WARTE.eintraege.get(e.id) || {}).nurHier) { // Speicher voll? Der Text ist im Eintrag gesichert – der Ton macht Platz
      await derReiheNach(e.id, () => WARTE.ablage.ohneTon(e.id)).catch(() => {});
      sicher = await gespraechMerken(g);
    }
    if (!vorne && !e.abgegeben) WARTE.gesendet = true;
    // Eine Ersatzablage (localStorage, Arbeitsspeicher) zählt nicht: Der nächste Start liest wieder IndexedDB und fände den Text dort nicht
    const ersatz = WARTE.ablage.art === "indexeddb" && verlauf.ablage.art !== "indexeddb";
    if (sicher === false || ersatz) { // … und solange das Gerät ihn nicht annimmt, bleibt der Eintrag: Nach einem Neustart käme das Diktat sonst nie an
      await eintragAendern(e.id, { zustand: "erkannt", abgegeben: true, naechster: Date.now() + 60000 });
      return "da";
    }
    await eintragLoeschen(e.id); // … dann ist der Ton vom Gerät weg
    return "da";
  }

  /** Frisch gesprochen, Netz da: „Ich schreibe mit …“ – dauert es zu lange, geht es ohne Warten im Hintergrund weiter. */
  async function erkennen(id) {
    let vorne = true;
    const eingabeFrei = () => {
      vorne = false;
      erkennt = false;
      el.eingabe.classList.remove("erkennt");
      el.aufnahmeZeit.textContent = "0:00";
      eingabeAktualisieren();
    };
    erkennt = true;
    el.eingabe.classList.add("erkennt");
    el.eingabe.classList.remove("nimmt-auf");
    el.aufnahmeText.textContent = "Ich schreibe mit …";
    el.aufnahmeZeit.innerHTML = '<span class="drehen"></span>';
    eingabeAktualisieren();
    let uhr = null;
    let fertig = false;
    sichtbar().then(() => { if (!fertig) uhr = setTimeout(() => { if (vorne) { eingabeFrei(); aufnahmeKarte(id); } }, VORNE_MS); });
    let r = "wartet";
    try { r = await eintragSenden(id, { vorne: () => vorne }); } finally {
      fertig = true;
      clearTimeout(uhr);
      const warVorne = vorne;
      eingabeFrei();
      if (warVorne && (r === "wartet" || r === "hand" || r === "belegt")) await aufnahmeKarte(id);
      if (r === "weg" && !abmeldenLaeuft) aufnahmeVerwaist();
    }
    nachsenden();
  }

  /** „Jetzt senden“ / „Nochmal senden“ */
  async function aufnahmeVonHand(id) {
    const e = WARTE.eintraege.get(id);
    if (!e || WARTE.aktiv.has(id)) return;
    if (e.zustand === "fest") await eintragAendern(id, { zustand: e.text ? "erkannt" : "wartet", serverfehler: 0, grund: "" });
    const r = await eintragSenden(id);
    if (r === "wartet" && NETZ.weg) fussHinweis("Noch kein Netz – die Aufnahme bleibt gesichert und geht von selbst raus.");
    else if (r === "belegt") toast("Diese Aufnahme wird gerade in einem anderen Fenster gesendet.");
    else if (r === "weg" && !abmeldenLaeuft && !verlauf.abgemeldet) aufnahmeVerwaist();
    nachsenden();
  }

  // ---------- Nachsenden ----------
  const nachsendenErlaubt = () => gestartet && !abmeldenLaeuft && !verlauf.abgemeldet && (modus.demo || Boolean(zugang)) && !document.hidden && !NETZ.weg && !erkennt && aufnahme.phase === "bereit";
  /**
   * Nur ein Fenster schickt nach. Ohne Web Locks (sehr alte Browser) schützt die Leihe jedes Eintrags.
   * Ein Fenster, das mittendrin eingefroren wurde (iPhone: ein Tab im Hintergrund), gibt die Sperre nicht zurück – sein
   * Lebenszeichen bleibt dann stehen, und nach drei Minuten übernimmt das nächste. f(gilt): gilt() ist falsch, sobald ein
   * anderes übernommen hat. Aufnahmen schützt zusätzlich ihre Leihe.
   */
  const SPERRE_TOT_MS = 180000;
  const SENDER = () => schluessel("nachsenden-stand");
  async function einFenster(f) {
    if (!navigator.locks) { await f(() => true); return true; }
    const name = modus.demo ? "puls-demo-nachsenden" : "puls-nachsenden";
    const alter = Date.now() - Math.max(Number(speicher.lesen("lokal", SENDER())) || 0, WARTE.wartetSeit);
    const uebernehmen = Boolean(WARTE.wartetSeit) && Math.abs(alter) > SPERRE_TOT_MS;
    let dran = false;
    let gilt = true;
    let uhr = null;
    try {
      await navigator.locks.request(name, uebernehmen ? { steal: true } : { ifAvailable: true }, async (sperre) => {
        if (!sperre) return;
        dran = true;
        WARTE.wartetSeit = 0;
        const lebenszeichen = () => { if (gilt) speicher.schreiben("lokal", SENDER(), String(Date.now())); };
        lebenszeichen();
        uhr = setInterval(lebenszeichen, 15000);
        try { await f(() => gilt); } finally { clearInterval(uhr); if (gilt) speicher.loeschen("lokal", SENDER()); }
      });
    } finally { gilt = false; clearInterval(uhr); }
    if (!dran) WARTE.wartetSeit = WARTE.wartetSeit || Date.now();
    return dran;
  }
  /**
   * Alles schicken, was wartet: Aufnahmen (älteste zuerst), dann offene Antworten, dann Entwürfe. Wird gerufen, wenn das Netz
   * zurück ist, beim Start, wenn die App wieder zu sehen ist, nach jeder Aufnahme und Antwort – und von der eigenen Uhr.
   * sofort: nicht erst die Pause abwarten (das Netz ist gerade zurück) – außer nach vielen Fehlversuchen.
   */
  async function nachsenden({ sofort = false } = {}) {
    if (WARTE.laeuft) { WARTE.nochmal = WARTE.nochmal || (sofort ? "sofort" : "ja"); return; }
    clearTimeout(WARTE.uhr);
    if (!nachsendenErlaubt() || !etwasWartet()) return;
    WARTE.laeuft = true;
    let dran = true;
    let belegt = false;
    const dranIst = (x, versuche) => WS.faellig(x) || (sofort && versuche < 5);
    try {
      dran = await einFenster(async (gilt) => {
        const erledigt = new Set(); // jeden Eintrag höchstens einmal je Durchgang
        for (;;) {
          const e = [...WARTE.eintraege.values()].sort(WS.nachAlter).find((x) => (x.zustand === "wartet" || x.zustand === "erkannt") && !erledigt.has(x.id) && !WARTE.aktiv.has(x.id) && dranIst(x.naechster, Number(x.versuche) || 0));
          if (!e) break;
          erledigt.add(e.id);
          if ((await eintragSenden(e.id)) === "belegt") belegt = true;
          if (!nachsendenErlaubt() || !gilt()) return;
        }
        await antwortenNachholen(dranIst, gilt);
        if (nachsendenErlaubt() && gilt()) await entwuerfeNachholen(dranIst, gilt);
      });
    } catch { /* beim nächsten Anlass wieder */ } finally {
      WARTE.laeuft = false;
      standZeigen();
      angekommenSagen();
    }
    const nochmal = WARTE.nochmal;
    WARTE.nochmal = false;
    if (nochmal) nachsenden({ sofort: nochmal === "sofort" });
    else nachsendenPlanen(!dran ? 10000 : belegt ? 5000 : 0); // ein anderes Fenster ist dran: in Ruhe nachsehen
  }
  function nachsendenPlanen(mindestens = 0) {
    clearTimeout(WARTE.uhr);
    if (!etwasWartet() || NETZ.weg) return; // ist das Netz wieder da, meldet sich NETZ
    const wann = [...WARTE.eintraege.values()].filter((e) => e.zustand === "wartet" || e.zustand === "erkannt").map((e) => Number(e.naechster) || 0);
    for (const p of WARTE.pausen.values()) wann.push(p.naechster);
    if (!wann.length) wann.push(Date.now() + 15000);
    WARTE.uhr = setTimeout(() => nachsenden(), Math.max(mindestens, 1000, Math.min(300000, Math.min(...wann) - Date.now())));
  }

  /** Gespräche, in denen eine Antwort oder ein Speichern aussteht – das offene, die hier geladenen, die übrigen laut Liste. */
  async function gespraecheMitOffenem() {
    const offen = (g) => VERLAUF.antwortenOffen(g.nachrichten) + VERLAUF.speichernOffen(g.nachrichten) > 0;
    const liste = new Map();
    for (const g of [chat.gespraech, ...verlauf.inhalte.values()]) if (!verwaist(g) && offen(g)) liste.set(g.id, g);
    for (const m of [...verlauf.eintraege]) {
      if (liste.has(m.id) || verlauf.inhalte.has(m.id) || !(m.antwortenOffen || m.speichernOffen)) continue;
      const g = await gespraechHolen(m.id);
      if (g && offen(g)) liste.set(g.id, g);
      else if (g) { delete m.antwortenOffen; delete m.speichernOffen; }
    }
    return [...liste.values()].sort((a, b) => a.geaendert - b.geaendert);
  }
  /** Pause je Antwort/Entwurf nach einem Fehlversuch (nur in diesem Fenster gemerkt). */
  function pausieren(id) {
    const v = ((WARTE.pausen.get(id) || {}).versuche || 0) + 1;
    WARTE.pausen.set(id, { versuche: v, naechster: WS.naechsterVersuch(v) });
  }

  async function antwortenNachholen(dranIst, gilt) {
    const lebende = await lebendeSeiten();
    for (const g of await gespraecheMitOffenem()) {
      for (const n of [...g.nachrichten]) {
        if (!n.nachsenden || !n.body || n.laeuft) continue;
        netzfehlerBestaetigen(n); // das Netz ist wieder da und die Seite auch – der Fehler kam nicht vom Neuladen
        if (n.unterbrochenVon && n.unterbrochenVon !== SEITE && (!lebende || lebende.has(n.unterbrochenVon))) continue; // dort läuft sie noch
        const p = WARTE.pausen.get(n.id) || { versuche: 0, naechster: 0 };
        if (!dranIst(p.naechster, p.versuche)) continue;
        if (!nachsendenErlaubt() || !gilt() || verwaist(g)) return;
        if (!VERLAUF.istDiktatAntwort(n) && Date.now() - g.geaendert > FRAGE_GILT_MS) { // eine Frage von gestern beantwortet Puls nicht ungefragt
          delete n.nachsenden;
          nachrichtNeuZeichnen(n);
          gespraechMerken(g);
          continue;
        }
        n.nachVersuche = (Number(n.nachVersuche) || 0) + 1;
        await wiederholen(n, { g, nebenher: true });
        if (n.nachsenden) { pausieren(n.id); continue; }
        WARTE.pausen.delete(n.id);
        delete n.nachVersuche;
        if (!n.fehler && !n.abgebrochen) WARTE.gesendet = true;
      }
    }
  }

  async function entwuerfeNachholen(dranIst, gilt) {
    if (!kannEinmalig()) return;
    for (const g of await gespraecheMitOffenem()) {
      for (const n of [...g.nachrichten]) {
        for (const k of n.karten || []) {
          if (!VERLAUF.speichernWartet(k) || k.bearbeiten || k.speichert) continue;
          const p = WARTE.pausen.get(k.id) || { versuche: 0, naechster: 0 };
          if (!dranIst(p.naechster, p.versuche)) continue;
          if (!nachsendenErlaubt() || !gilt() || verwaist(g)) return;
          await abwarten(entwurfSpeichern(n, k, null, g));
          if (k.speichernWartet && !k.gespeichert) { pausieren(k.id); continue; }
          WARTE.pausen.delete(k.id);
          if (k.gespeichert) WARTE.gesendet = true;
        }
      }
    }
  }

  /** Fertig geworden, während man woanders ist (anderes Gespräch, Notizen, weiter oben): einmal sagen, mit „Ansehen“. */
  function angekommenSagen() {
    const neu = WARTE.angekommen.splice(0).filter(({ n, g }) => !verwaist(g) && !n.nachsenden && !n.abgebrochen && g.nachrichten.includes(n) && (g !== chat.gespraech || el.chat.hidden || !nahUnten()));
    if (!neu.length) return;
    const { n, g } = neu[neu.length - 1];
    const aktion = { text: "Ansehen", tun: () => { if (jetzigerHash() !== chatHash(g)) location.hash = chatHash(g); else nachUntenRollen(true); } };
    const frage = g.nachrichten.slice(0, g.nachrichten.indexOf(n)).reverse().find((x) => x.rolle === "nutzer");
    const kuerzel = frage && frage.art === "diktat" ? frage.kuerzel : "";
    if (neu.length === 1 && n.fehler && !karteDerAntwort(n)) {
      toast(kuerzel ? `Dein Diktat für ${kuerzel} ist da, nur der Entwurf hat nicht geklappt.` : `${MARKE.NAME} konnte noch nicht antworten.`, { art: "warn", dauer: 8000, aktion });
      return;
    }
    const entwuerfe = neu.filter((x) => karteDerAntwort(x.n) === "Entwurf").length;
    const text = neu.length > 1 ? (entwuerfe === neu.length ? `${neu.length} Entwürfe sind fertig.` : `${neu.length} Antworten sind da.`)
      : entwuerfe && kuerzel ? `Der Entwurf für ${kuerzel} ist fertig.` : `${MARKE.NAME} hat geantwortet.`;
    toast(text, { art: "erfolg", dauer: 6000, aktion });
  }

  /** Antwort am Netz gescheitert: Puls holt sie von selbst – der Satz auf der Karte. */
  const nachholText = () => (NETZ.weg ? "Kein Netz – ich hole die Antwort von selbst, sobald die Verbindung wieder da ist." : "Die Verbindung war weg – ich hole die Antwort gleich von selbst.");

  // ---------- Der eine Satz unter der Eingabe ----------
  function wartendes() {
    const z = { diktate: 0, aufnahmen: 0, nachrichten: 0, entwuerfe: 0, sendet: false };
    for (const e of WARTE.eintraege.values()) {
      if ((e.zustand !== "wartet" && e.zustand !== "erkannt") || e.abgegeben) continue; // abgegeben: angekommen, nur das Gespräch ließ sich noch nicht sichern
      if (erkennt && WARTE.aktiv.has(e.id) && !e.karte) continue; // „Ich schreibe mit …“ steht schon da
      if (WS.istDiktat(e)) z.diktate += 1; else z.aufnahmen += 1;
      if (WARTE.aktiv.has(e.id)) z.sendet = true;
    }
    const gesehen = new Set();
    for (const g of [chat.gespraech, ...verlauf.inhalte.values()]) {
      if (gesehen.has(g.id) || verwaist(g)) continue;
      gesehen.add(g.id);
      for (const n of g.nachrichten) {
        if (n.laeuft && n.nachVersuche) { z.nachrichten += 1; z.sendet = true; } // wird gerade nachgeholt
        else if (n.nachsenden && !n.laeuft) z.nachrichten += 1;
      }
      z.entwuerfe += VERLAUF.speichernOffen(g.nachrichten);
      if (g.nachrichten.some((n) => (n.karten || []).some((k) => k.speichernWartet && k.speichert))) z.sendet = true;
    }
    for (const m of verlauf.eintraege) if (!gesehen.has(m.id)) { z.nachrichten += Number(m.antwortenOffen) || 0; z.entwuerfe += Number(m.speichernOffen) || 0; }
    return z;
  }
  const etwasWartet = () => { const z = wartendes(); return z.diktate + z.aufnahmen + z.nachrichten + z.entwuerfe > 0 || [...WARTE.eintraege.values()].some((e) => e.abgegeben); };

  let gesendetBis = 0;
  let standUhr = null;
  function standZeigen() {
    if (!gestartet && !WARTE.ablage) return;
    const z = wartendes();
    const summe = z.diktate + z.aufnahmen + z.nachrichten + z.entwuerfe;
    clearTimeout(standUhr);
    // „Alles gesendet.“ nur, wenn wirklich etwas angekommen ist – nicht nach Verwerfen oder einer stummen Aufnahme
    if (!summe && WARTE.gesendet) { WARTE.gesendet = false; gesendetBis = Date.now() + 2500; }
    if (!summe && Date.now() < gesendetBis && !NETZ.weg && gestartet && !abmeldenLaeuft) {
      standSetzen("Alles gesendet.", "ok");
      standUhr = setTimeout(standZeigen, Math.max(50, gesendetBis - Date.now()));
    } else standSetzen(WS.standText({ ...z, netzWeg: NETZ.weg }), summe && z.sendet && !NETZ.weg ? "sendet" : summe ? "wartet" : "netz", WS.standText({ ...z, netzWeg: NETZ.weg }, { kurz: true }));
  }
  NETZ.beiAenderung(() => {
    standZeigen();
    for (const n of chat.nachrichten) if (n.nachsenden || (n.karten || []).some((k) => (k.typ === "aufnahme" && !k.erledigt && !k.verworfen && WARTE.eintraege.has(k.id)) || k.speichernWartet || (k.typ === "auswahl" && !k.gewaehlt && !chat.patienten))) nachrichtNeuZeichnen(n);
  });
  NETZ.beiWieder(() => {
    if (!gestartet) return;
    if (!chat.patienten) patientenLaden().catch(() => {});
    nachsenden({ sofort: true });
  });
  // iPhone in der Tasche: iOS friert die App samt laufender Übertragung ein. Kommt man zurück, ist sie tot – nicht immer
  // meldet Safari das. Dann nicht minutenlang auf die Zeitgrenze warten, sondern gleich neu schicken. (Android und Computer
  // senden im Hintergrund weiter – dort finge eine lange Aufnahme sonst jedes Mal von vorn an.)
  const FRIERT_EIN = window.PulsHuelle.geraet({ ua: navigator.userAgent, beruehrung: navigator.maxTouchPoints || 0 }).art === "iphone";
  let wegSeit = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { wegSeit = Date.now(); return; }
    if (FRIERT_EIN && wegSeit && Date.now() - wegSeit > 60000) for (const a of WARTE.aktiv.values()) if (a.unterwegs) { a.neu = true; a.abort(); }
    wegSeit = 0;
    nachsenden({ sofort: true });
    verwaisteRetten();
  });

  // ---------- Push-to-Talk: gedrückt halten = aufnehmen, loslassen = senden, wegziehen = verwerfen ----------
  // v2.6 – Philipp (12.11. und 09.12.): „Nach dem Loslassen läuft die Aufnahme weiter und lässt sich nicht stoppen.“
  // Ursache: Kam das Loslassen nicht als pointerup/pointercancel beim Mikrofon an – die Freigabe-Abfrage des Browsers,
  // App-Wechsel, Kontrollzentrum oder Mitteilungen nehmen dem Browser den Finger ab –, blieb der Zeiger gemerkt. Dann
  // lief die Aufnahme bis zu 5 Minuten weiter, und JEDER neue Druck aufs Mikrofon wurde ignoriert (zeiger !== null).
  // Kam die Freigabe-Abfrage, startete die Aufnahme sogar erst danach, ohne Finger auf dem Knopf. Jetzt gilt:
  //  1. Loslassen wird überall erkannt: pointerup/pointercancel im ganzen Fenster (Erfassungsphase), lostpointercapture
  //     am Knopf, Fenster verliert den Fokus, Seite verborgen oder verlassen.
  //  2. Läuft eine Aufnahme (oder startet sie gerade), beendet jeder neue Druck aufs Mikrofon sie – nie mehr ignorieren.
  //  3. Not-Aus: der Knopf „Stopp“ in der Aufnahme-Zeile, solange aufgenommen wird.
  //  4. Endet eine Aufnahme (oder startet sie nicht), ist der gemerkte Zeiger vergessen (beiZustand).
  //  5. Losgelassen während das Mikrofon startet (Freigabe-Abfrage): keine Aufnahme, Hinweis „jetzt gedrückt halten“.
  let zeiger = null; // pointerId des haltenden Fingers bzw. der Maus – null: niemand hält
  let startPunkt = null;
  let verwerfen = false;
  let perTaste = false; // Aufnahme per Leertaste/Enter: endet mit keyup, Fokusverlust oder Escape
  const aufnahmeLaeuft = () => aufnahme.phase === "aufnahme" || aufnahme.phase === "startet";
  // clientX/Y zählen ab dem Layout-Viewport. Schließt sich auf dem iPhone die Tastatur (das Textfeld verschwindet während
  // der Aufnahme), verschiebt sich der sichtbare Ausschnitt (visualViewport.offsetTop) – der Finger aber nicht.
  const fingerPunkt = (e) => {
    const vv = window.visualViewport;
    return { x: e.clientX - ((vv && vv.offsetLeft) || 0), y: e.clientY - ((vv && vv.offsetTop) || 0) };
  };
  function zeigerVergessen() {
    zeiger = null;
    startPunkt = null;
    perTaste = false;
    if (verwerfen) { verwerfen = false; el.eingabe.classList.remove("verwirft"); }
  }
  /** Ende des Haltens – egal, wodurch: weggezogen → verwerfen, sonst senden. */
  function loslassen() {
    const weg = verwerfen;
    zeigerVergessen();
    el.eingabe.classList.remove("verwirft");
    if (weg) aufnahme.abbrechen();
    else aufnahme.stopp();
  }
  function aufnahmeBeginnen() {
    if (chat.laeuft || erkennt || abmeldenLaeuft || aufnahme.phase !== "bereit") return false;
    if (mikroGesperrt) {
      lokaleAntwort("Ich komme gerade nicht ans Mikrofon.", [{ typ: "hilfe", id: neueId(), titel: AUFNAHME.BLOCKIERT.titel, text: AUFNAHME.BLOCKIERT.text, schritte: AUFNAHME.HILFE_SCHRITTE }]);
      return false;
    }
    sprechenStoppen();
    verwerfen = false;
    aufnahme.start();
    return true;
  }
  el.mikro.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    // Regel 2: läuft schon eine Aufnahme (das Loslassen kam nie an, Not-Aus übersehen …), beendet dieser Druck sie
    if (aufnahmeLaeuft()) { loslassen(); return; }
    if (zeiger !== null) zeigerVergessen(); // veralteter Zeiger ohne Aufnahme: vergessen statt den Knopf zu sperren
    if (document.activeElement === el.text) el.text.blur(); // Tastatur zu, bevor die Eingabezeile zur Aufnahme wird
    if (!aufnahmeBeginnen()) return;
    if (!aufnahmeLaeuft()) return; // Start sofort gescheitert (z. B. Browser kann nicht aufnehmen) – nichts merken
    zeiger = e.pointerId;
    startPunkt = fingerPunkt(e);
    try { el.mikro.setPointerCapture(e.pointerId); } catch { /* egal */ }
  });
  el.mikro.addEventListener("pointermove", (e) => {
    if (e.pointerId !== zeiger || !startPunkt) return;
    const p = fingerPunkt(e);
    const weit = Math.max(startPunkt.x - p.x, startPunkt.y - p.y) > 140; // deutlich nach links oder oben
    if (weit !== verwerfen) {
      verwerfen = weit;
      el.aufnahmeText.textContent = weit ? "Loslassen zum Verwerfen" : "Loslassen zum Senden";
      el.eingabe.classList.toggle("verwirft", weit);
    }
  });
  // Regel 1: das Loslassen im ganzen Fenster abfangen – auch wenn es (ohne Zeigerbindung) woanders ankommt
  const zeigerEnde = (e) => { if (zeiger !== null && e.pointerId === zeiger) loslassen(); };
  window.addEventListener("pointerup", zeigerEnde, true);
  window.addEventListener("pointercancel", zeigerEnde, true);
  // Zeigerbindung ohne pointerup verloren (Knopf verdeckt, Browser bricht ab): wie Loslassen behandeln
  el.mikro.addEventListener("lostpointercapture", zeigerEnde);
  el.mikro.addEventListener("contextmenu", (e) => e.preventDefault());
  el.mikro.addEventListener("keydown", (e) => {
    if ((e.key === " " || e.key === "Enter") && !e.repeat) {
      e.preventDefault();
      if (aufnahmeLaeuft()) { loslassen(); return; } // Regel 2 auch per Tastatur
      if (aufnahmeBeginnen()) { mikroPerTastatur = true; perTaste = aufnahmeLaeuft(); }
    }
    if (e.key === "Escape" && aufnahmeLaeuft()) { verwerfen = true; loslassen(); }
  });
  el.mikro.addEventListener("keyup", (e) => { if ((e.key === " " || e.key === "Enter") && perTaste) { e.preventDefault(); loslassen(); } });
  el.mikro.addEventListener("blur", () => { if (perTaste && aufnahmeLaeuft()) loslassen(); }); // Fokus woanders: kein keyup mehr
  // Regel 3: Not-Aus – sichtbar, solange aufgenommen wird (CSS .nimmt-auf); beendet und sendet wie Loslassen
  el.notaus.addEventListener("click", () => { if (aufnahmeLaeuft()) loslassen(); });
  // App im Hintergrund (Anruf, Sperrbildschirm, App-Wechsel), Fenster ohne Fokus (Mitteilung, Kontrollzentrum,
  // Freigabe-Abfrage), Seite wird verlassen: Aufnahme sauber beenden und schicken – und den Zeiger vergessen
  document.addEventListener("visibilitychange", () => { if (document.hidden && (aufnahmeLaeuft() || zeiger !== null)) loslassen(); });
  window.addEventListener("blur", () => { if (aufnahmeLaeuft()) loslassen(); });
  window.addEventListener("pagehide", () => { if (aufnahmeLaeuft()) loslassen(); });

  // ==========================================================
  // 8 Notizen
  // ==========================================================
  // Zwischenspeicher: einmal Geladenes erscheint beim nächsten Besuch sofort (ein Render) und wird im Hintergrund
  // aufgefrischt – neu gezeichnet wird nur, wenn sich wirklich etwas geändert hat (ersetzen()).
  const ordner = {
    geaendert: false, bearbeiten: null, suche: "", suchNummer: 0, beschaeftigt: false,
    notizenVon: new Map(), // Patienten-ID → Notizliste
    notizen: new Map(), // Notiz-ID → vollständige Notiz
    akte: new Map(), // v2.6: Patienten-ID → { patient, verordnungen, dokumente, fehlt }
  };
  function ordnerZwischenspeicherLeeren() { ordner.notizenVon.clear(); ordner.notizen.clear(); ordner.akte.clear(); ordner.bearbeiten = null; ordner.geaendert = false; }
  /** Abmelden: nichts aus dem Notizordner bleibt im Tab – Zwischenspeicher, Suchbegriff, gezeigte Notiz, Ansicht. */
  function ordnerLeeren() {
    ordnerZwischenspeicherLeeren();
    clearTimeout(sucheUhr);
    ordner.suche = "";
    ordner.suchNummer += 1; // eine noch laufende Suche zeigt nichts mehr an
    offeneNotiz = null;
    ersetzen(el.notizen, "");
  }
  const SORTIERUNG = "puls.sortierung";
  const sortierung = () => (speicher.lesen("lokal", SORTIERUNG) === "alt" ? "alt" : "neu");
  const sortiert = (liste) => [...liste].sort((a, b) => (sortierung() === "alt" ? 1 : -1) * (a.erstellt_am < b.erstellt_am ? -1 : a.erstellt_am > b.erstellt_am ? 1 : 0));

  /** Höchstens kurz auf Daten warten – so lange bleibt der alte Inhalt stehen; dauert es länger, kommt der Platzhalter. */
  function mitFrist(versprechen, platzhalter, ms = 150) {
    let uhr = null;
    const frist = new Promise((ok) => { uhr = setTimeout(() => ok(false), ms); });
    return Promise.race([versprechen.then(() => true, () => true), frist]).then((rechtzeitig) => {
      clearTimeout(uhr);
      if (!rechtzeitig && platzhalter) platzhalter();
    });
  }

  /** Platzhalter in der Höhe der echten Karten (kein Springen, wenn die Daten kommen). */
  function skelettHtml(anzahl = 3, art = "karte") {
    return `<div class="${art === "notiz" ? "notiz-liste" : "raster"}">${Array.from({ length: anzahl }, () => `<div class="skelett" data-skelett-${art}></div>`).join("")}</div>`;
  }

  function leerHtml({ sym, titel, text, knopf }) {
    return `<div class="leer"><div class="kachel">${symbol(sym)}</div><h2>${esc(titel)}</h2>${text ? `<p>${esc(text)}</p>` : ""}${knopf || ""}</div>`;
  }

  function notizKarteHtml(n, mitKuerzel) {
    const unklar = K.anzahlUnklar(n.strukturiert);
    const vorschau = K.vorschau(n.strukturiert) || "Ohne Stichpunkte";
    return `<a class="notiz-karte" href="#/notizen/n/${esc(n.id)}">
      <div class="notiz-karte-kopf">${mitKuerzel ? `<span class="badge akzent">${esc(n.kuerzel)}</span>` : ""}<strong>${esc(K.wann(n.erstellt_am))}</strong>${n.geaendert_am ? `<span class="stumm">· bearbeitet${n.geaendert_von ? ` von ${esc(n.geaendert_von)}` : ""}</span>` : n.erstellt_von ? `<span class="stumm">· von ${esc(n.erstellt_von)}</span>` : ""}
      ${unklar ? `<span class="badge warn">${unklar} zu prüfen</span>` : ""}</div>
      <p>${K.mitUnklar(vorschau)}</p></a>`;
  }

  function sortierungHtml(platzhalter = false) {
    return `<label class="sortierung${platzhalter ? " skelett" : ""}"><span class="unsichtbar">Sortierung</span><select${platzhalter ? "" : ' id="sortierung"'}>
      <option value="neu"${sortierung() === "neu" ? " selected" : ""}>Neueste zuerst</option>
      <option value="alt"${sortierung() === "alt" ? " selected" : ""}>Älteste zuerst</option></select>${symbol("runter")}</label>`;
  }
  /**
   * Platzhalter der Suche wie das Ergebnis aufgebaut: Kopfzeile (Text + Sortierung, am Handy zweizeilig), dann Karten.
   * Ergebniszeile (nur per CSS, nicht im Text der Seite) und Auswahl stehen unsichtbar darin und geben Breite, Höhe und
   * Umbruch vor – nichts rutscht, wenn die Treffer kommen.
   */
  const suchePlatzhalterHtml = (q) => `<div class="ergebnis-kopf platzhalter" aria-hidden="true"><p class="suche-hinweis skelett" data-text="2 Notizen zu „${esc(q)}“ gefunden"></p>${sortierungHtml(true)}</div>${skelettHtml(2, "notiz")}`;

  /** Wie ersetzen() – stand der Fokus auf der Sortierung (eben umgestellt), bleibt er auf der neuen statt auf body. */
  function ersetzenSortierungBleibt(knoten, html) {
    const a = document.activeElement;
    const hatte = Boolean(a && a.id === "sortierung" && knoten.contains(a));
    const neu = ersetzen(knoten, html);
    if (neu && hatte) fokusSetzen(knoten.querySelector("#sortierung"));
    return neu;
  }

  async function notizenZeigen(hash) {
    const teile = hash.replace(/^#\/notizen\/?/, "").split("/").filter(Boolean);
    if (teile[0] === "p" && teile[1]) return patientZeigen(teile[1]);
    if (teile[0] === "n" && teile[1]) return notizZeigen(teile[1]);
    return uebersichtZeigen();
  }

  const fehlerLadenHtml = (f) => leerHtml({ sym: "offline", titel: "Notizen konnten nicht geladen werden", text: f.message, knopf: `<button class="knopf sekundaer" type="button" data-ordner="neu-laden">${symbol("zuruecksetzen")}Nochmal versuchen</button>` });

  // ---------- Übersicht: Suche + Patienten-Karten ----------
  function geruestHtml() {
    return `<div class="notizen-kopf"><div class="titel-block"><span class="augenbraue">Notizordner</span><h1>Notizen</h1></div>
        <button class="knopf sekundaer klein" type="button" data-ordner="patient-neu">${symbol("person-plus")}Test-Patient</button></div>
      <div class="werkzeugleiste">
        <label class="suche">${symbol("suche")}<span class="unsichtbar">Notizen durchsuchen</span>
          <input id="suche" type="search" placeholder="Notizen durchsuchen …" autocomplete="off" enterkeyhint="search" value="${esc(ordner.suche)}">
          <button class="rund-knopf" type="button" data-ordner="suche-loeschen" aria-label="Suche löschen" ${ordner.suche ? "" : "hidden"}>${symbol("x", "klein")}</button></label>
      </div>
      <div id="ordner-inhalt"></div>`;
  }

  function uebersichtHtml(patienten) {
    if (!patienten.length) {
      return leerHtml({ sym: "person-plus", titel: "Noch keine Test-Patienten", text: "Leg einen Test-Patienten mit Kürzel an (z. B. TP-01) – bitte nur erfundene Testdaten.", knopf: `<button class="knopf primaer" type="button" data-ordner="patient-neu">${symbol("plus")}Test-Patient anlegen</button>` });
    }
    const gesamt = patienten.reduce((s, p) => s + (p.anzahl || 0), 0);
    return `<p class="suche-hinweis">${patienten.length === 1 ? "1 Test-Patient" : `${patienten.length} Test-Patienten`} · ${gesamt === 1 ? "1 Notiz" : `${gesamt} Notizen`}</p>
      <div class="raster">${patienten.map((p) => `<a class="patient-karte" href="#/notizen/p/${esc(p.id)}">
        <span class="patient-kachel">${esc(p.kuerzel.replace(/^[A-Z]+-?/, "") || p.kuerzel.slice(0, 2))}</span>
        <span class="patient-text"><strong>${esc(p.kuerzel)}</strong><span>${esc(kurzName(p) || "Test-Patient")}</span><small>${p.anzahl === 1 ? "1 Notiz" : `${esc(p.anzahl || 0)} Notizen`}</small></span>${symbol("rechts")}</a>`).join("")}
        <button class="patient-karte neu-karte" type="button" data-ordner="patient-neu">${symbol("plus")}Neuer Test-Patient</button></div>`;
  }

  async function uebersichtZeigen() {
    if (!el.notizen.querySelector("#suche")) ersetzen(el.notizen, geruestHtml());
    if (ordner.suche.trim()) return sucheAusfuehren();
    const inhalt = el.notizen.querySelector("#ordner-inhalt");
    const zeigen = (patienten) => { delete inhalt.dataset.suche; ersetzen(inhalt, uebersichtHtml(patienten)); };
    if (chat.patienten) zeigen(chat.patienten); // sofort aus dem Zwischenspeicher
    const frisch = patientenLaden().then((patienten) => {
      if (ordner.suche.trim() || jetzigerHash() !== "#/notizen" || !inhalt.isConnected) return; // inzwischen wird gesucht oder woanders gelesen
      zeigen(patienten); // nur neu, wenn sich etwas geändert hat
    }).catch((f) => {
      if (f instanceof Abbruch || !inhalt.isConnected || inhalt.querySelector(".patient-karte, .leer")) return; // Gezeigtes bleibt stehen
      ersetzen(inhalt, fehlerLadenHtml(f));
    });
    // Platzhalter wie das Ergebnis aufgebaut (Zeile „N Test-Patienten · N Notizen“ + Karten) – nichts rutscht, wenn es kommt
    if (!inhalt.children.length) await mitFrist(frisch, () => { if (inhalt.isConnected && !inhalt.children.length) ersetzen(inhalt, `<div class="skelett skelett-zeile"></div>${skelettHtml(3)}`); });
  }

  let sucheUhr = null;
  async function sucheAusfuehren() {
    if (jetzigerHash() !== "#/notizen") return; // inzwischen woanders hin navigiert
    const inhalt = el.notizen.querySelector("#ordner-inhalt");
    if (!inhalt) return;
    const q = ordner.suche.trim();
    const loeschen = el.notizen.querySelector('label.suche [data-ordner="suche-loeschen"]');
    if (loeschen) loeschen.hidden = !ordner.suche;
    if (!q) { uebersichtZeigen(); return; }
    if (q.replace(/[^\p{L}\p{N}]/gu, "").length < 2) { delete inhalt.dataset.suche; ersetzen(inhalt, '<p class="suche-hinweis">Bitte mindestens 2 Buchstaben eingeben.</p>'); return; }
    const nummer = ++ordner.suchNummer;
    const fertig = api(`/api/notizen?q=${encodeURIComponent(q)}`).then(({ notizen }) => {
      if (nummer !== ordner.suchNummer || !inhalt.isConnected) return; // eine neuere Suche läuft schon
      inhalt.dataset.suche = q;
      ersetzenSortierungBleibt(inhalt, notizen.length
        ? `<div class="ergebnis-kopf"><p class="suche-hinweis">${notizen.length === 1 ? "1 Notiz" : `${notizen.length} Notizen`} zu „${esc(q)}“ gefunden</p>${sortierungHtml()}</div><div class="notiz-liste">${sortiert(notizen).map((n) => notizKarteHtml(n, true)).join("")}</div>`
        : leerHtml({ sym: "suche", titel: "Nichts gefunden", text: `Keine Notiz enthält „${q}“.`, knopf: `<button class="knopf sekundaer" type="button" data-ordner="suche-loeschen">Suche löschen</button>` }));
    }).catch((f) => {
      if (f instanceof Abbruch || nummer !== ordner.suchNummer || !inhalt.isConnected) return;
      inhalt.dataset.suche = q;
      ersetzen(inhalt, leerHtml({ sym: "warn", titel: "Suche fehlgeschlagen", text: f.message }));
    });
    // bisherige Treffer (auch „Nichts gefunden“ zur selben Suche) bleiben stehen, bis die neuen da sind – Platzhalter nur,
    // wenn es länger dauert und noch kein Ergebnis steht
    await mitFrist(fertig, () => {
      if (nummer !== ordner.suchNummer || !inhalt.isConnected || inhalt.querySelector(".notiz-liste") || inhalt.dataset.suche === q) return;
      ersetzen(inhalt, suchePlatzhalterHtml(q));
    });
  }

  el.notizen.addEventListener("input", (e) => {
    if (e.target.id === "suche") {
      ordner.suche = e.target.value;
      clearTimeout(sucheUhr);
      sucheUhr = setTimeout(sucheAusfuehren, 250);
    }
    if (e.target.matches("textarea")) { autoHoehe(e.target); ordner.geaendert = true; }
  });
  el.notizen.addEventListener("keydown", (e) => {
    if (e.target.id === "suche" && e.key === "Escape") { ordner.suche = ""; e.target.value = ""; sucheAusfuehren(); }
  });
  el.notizen.addEventListener("change", (e) => {
    const box = e.target.closest("input[data-pruefpunkt]");
    if (box) { pruefpunktSetzen(box); return; }
    if (e.target.id === "sortierung") {
      speicher.schreiben("lokal", SORTIERUNG, e.target.value);
      notizenZeigen(jetzigerHash());
    }
  });

  // ---------- Patient ----------
  const zurueckZurUebersicht = () => `<a class="zurueck" href="#/notizen">${symbol("links")}Alle Test-Patienten</a>`;

  function patientHtml(p, notizen) {
    const anzahl = notizen ? notizen.length : Number(p.anzahl) || 0;
    const liste = !notizen ? skelettHtml(Math.max(1, Math.min(anzahl, 6)), "notiz")
      : notizen.length ? `<div class="notiz-liste">${sortiert(notizen).map((n) => notizKarteHtml(n, false)).join("")}</div>`
        : leerHtml({ sym: "mikro", titel: `Noch keine Notizen für ${p.kuerzel}`, text: `Diktier die erste Behandlung – ${MARKE.NAME} sortiert sie für dich.`, knopf: `<button class="knopf primaer" type="button" data-ordner="diktieren" data-id="${esc(p.id)}">${symbol("mikro")}Jetzt diktieren</button>` });
    const unter = PRAXIS.hatStammdaten(p) ? PRAXIS.kennung(p) : p.pseudonym || "Test-Patient";
    return `${zurueckZurUebersicht()}<div id="ordner-inhalt"><div class="leser-kopf">
        <div class="leser-titel"><span class="patient-kachel">${esc(p.kuerzel.replace(/^[A-Z]+-?/, "") || p.kuerzel.slice(0, 2))}</span>
          <div class="titel-block"><h1>${esc(p.kuerzel)}</h1><span class="stumm">${esc(unter)} · ${anzahl === 1 ? "1 Notiz" : `${anzahl} Notizen`}</span></div></div>
        <div class="leser-aktionen">
          <button class="knopf primaer klein" type="button" data-ordner="diktieren" data-id="${esc(p.id)}">${symbol("mikro")}Behandlung diktieren</button>
          <button class="knopf sekundaer klein" type="button" data-ordner="bericht" data-id="${esc(p.id)}" ${anzahl ? "" : "disabled"}>${symbol("bericht")}Bericht</button>
        </div></div>${akteHtml(p, ordner.akte.get(p.id))}<div class="akte-notizen-kopf"><h2 class="augenbraue">Behandlungsnotizen</h2>${anzahl > 1 ? sortierungHtml() : ""}</div>${liste}</div>`;
  }

  async function patientZeigen(id) {
    const ziel = `#/notizen/p/${id}`;
    const zeigen = () => {
      const p = (chat.patienten || []).find((x) => x.id === id);
      const notizen = ordner.notizenVon.get(id);
      if (!p || !notizen) return false;
      ersetzenSortierungBleibt(el.notizen, patientHtml(p, notizen));
      return true;
    };
    const schonDa = zeigen(); // schon einmal geladen: sofort, im Hintergrund auffrischen
    const laden = (async () => {
      let patienten = chat.patienten || (await patientenLaden());
      if (!patienten.some((x) => x.id === id)) patienten = await patientenLaden();
      if (!patienten.some((x) => x.id === id)) {
        if (jetzigerHash() === ziel) ersetzen(el.notizen, `${zurueckZurUebersicht()}<div id="ordner-inhalt">${leerHtml({ sym: "warn", titel: "Test-Patient nicht gefunden", knopf: `<a class="knopf sekundaer" href="#/notizen">Zur Übersicht</a>` })}</div>`);
        return;
      }
      const [{ notizen }, akte] = await Promise.all([
        api(`/api/notizen?patient_id=${encodeURIComponent(id)}`),
        api(`/api/patienten/${encodeURIComponent(id)}`).catch((f) => { if (f instanceof Abbruch) throw f; return { patient: null, verordnungen: [], dokumente: [], fehlt: [], fehler: f.message }; }), // v2.6: Akte
      ]);
      ordner.akte.set(id, akte);
      ordner.notizenVon.set(id, notizen);
      if (jetzigerHash() === ziel) zeigen();
    })().catch((f) => {
      if (f instanceof Abbruch || jetzigerHash() !== ziel || ordner.notizenVon.has(id)) return; // Gezeigtes bleibt stehen
      ersetzen(el.notizen, `${zurueckZurUebersicht()}<div id="ordner-inhalt">${fehlerLadenHtml(f)}</div>`);
    });
    if (!schonDa) {
      await mitFrist(laden, () => {
        if (jetzigerHash() !== ziel || ordner.notizenVon.has(id)) return;
        const p = (chat.patienten || []).find((x) => x.id === id);
        ersetzen(el.notizen, p ? patientHtml(p, null) : `${zurueckZurUebersicht()}<div id="ordner-inhalt">${skelettHtml(2, "notiz")}</div>`);
      });
    }
  }

  // ---------- Notiz lesen und bearbeiten ----------
  let offeneNotiz = null;
  function notizAusListen(id) {
    for (const liste of ordner.notizenVon.values()) { const n = liste.find((x) => x.id === id); if (n) return n; }
    return null;
  }
  async function notizZeigen(id) {
    const ziel = `#/notizen/n/${id}`;
    const vorhanden = ordner.notizen.get(id);
    if (vorhanden) { offeneNotiz = vorhanden; ordner.bearbeiten = null; leserZeichnen(); }
    const laden = api(`/api/notizen/${encodeURIComponent(id)}`).then(({ notiz }) => {
      ordner.notizen.set(id, notiz);
      if (jetzigerHash() !== ziel || ordner.bearbeiten === id) return; // nie unter einer laufenden Bearbeitung neu zeichnen
      offeneNotiz = notiz;
      ordner.bearbeiten = null;
      leserZeichnen(); // nur neu, wenn sich etwas geändert hat
    }).catch((f) => {
      if (f instanceof Abbruch || jetzigerHash() !== ziel) return;
      if (f.status === 404) { ordner.notizen.delete(id); offeneNotiz = null; } else if (vorhanden) return; // Gezeigtes bleibt stehen
      const n = notizAusListen(id);
      ersetzen(el.notizen, `<a class="zurueck" href="${n ? `#/notizen/p/${esc(n.patient_id)}` : "#/notizen"}">${symbol("links")}${n ? esc(n.kuerzel) : "Zurück"}</a><div id="ordner-inhalt">${leerHtml({ sym: "warn", titel: f.status === 404 ? "Notiz nicht gefunden" : "Notiz konnte nicht geladen werden", text: f.status === 404 ? "Vielleicht wurde sie gelöscht." : f.message, knopf: `<a class="knopf sekundaer" href="#/notizen">Zur Übersicht</a>` })}</div>`);
    });
    if (!vorhanden) {
      await mitFrist(laden, () => {
        if (jetzigerHash() !== ziel || ordner.notizen.has(id)) return;
        const n = notizAusListen(id);
        // wie die echte Notiz aufgebaut (Kopf mit Datum, dann die Karte) – die Karte beginnt dort, wo sie gleich steht
        ersetzen(el.notizen, `<a class="zurueck" href="${n ? `#/notizen/p/${esc(n.patient_id)}` : "#/notizen"}">${symbol("links")}${n ? esc(n.kuerzel) : "Zurück"}</a>
          <article class="leser"><div class="leser-kopf"><div class="titel-block"><div class="skelett skelett-augenbraue"></div><div class="skelett skelett-titel"></div><div class="skelett skelett-zeile"></div></div></div>
          <div class="skelett" data-skelett-leser></div></article>`);
      });
    }
  }

  /**
   * v2.5: Häkchen einer gespeicherten Notiz setzen – sofort sichtbar, dann auf dem Server (nur dieser eine Punkt, auf dem
   * gespeicherten Stand: zwei Tabs überschreiben sich keine Häkchen). Nacheinander je Notiz; Abmelden wartet darauf.
   */
  let pruefKette = Promise.resolve();
  function pruefpunktSetzen(box) {
    const n = offeneNotiz;
    if (!n || ordner.bearbeiten === n.id) return;
    const punkt = box.dataset.pruefpunkt;
    const erledigt = box.checked;
    offeneNotiz = { ...n, strukturiert: NL.setzen(n.strukturiert || {}, punkt, erledigt) };
    ordner.notizen.set(n.id, offeneNotiz);
    const neuZeichnen = () => {
      if (!offeneNotiz || offeneNotiz.id !== n.id || jetzigerHash() !== `#/notizen/n/${n.id}` || ordner.bearbeiten === n.id) return;
      const hatte = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.pruefpunkt;
      leserZeichnen();
      if (hatte) { const z = [...el.notizen.querySelectorAll("input[data-pruefpunkt]")].find((x) => x.dataset.pruefpunkt === hatte); if (z) fokusSetzen(z); }
    };
    neuZeichnen();
    if (!document.activeElement || !document.activeElement.dataset || !document.activeElement.dataset.pruefpunkt) {
      const z = [...el.notizen.querySelectorAll("input[data-pruefpunkt]")].find((x) => x.dataset.pruefpunkt === punkt);
      if (z) fokusSetzen(z);
    }
    const lauf = pruefKette.then(async () => {
      try {
        const { notiz } = await api(`/api/notizen/${encodeURIComponent(n.id)}`, { methode: "PATCH", body: { pruefpunkt: { punkt, erledigt } } });
        ordner.notizen.set(notiz.id, notiz);
        ordner.notizenVon.delete(notiz.patient_id);
        if (offeneNotiz && offeneNotiz.id === notiz.id && ordner.bearbeiten !== notiz.id) { offeneNotiz = notiz; neuZeichnen(); }
      } catch (f) {
        if (f instanceof Abbruch) { if (f.zugang) toast("Häkchen nicht gespeichert: Der Zugangscode galt nicht mehr.", { art: "fehler", dauer: 8000 }); return; }
        // zurück auf den gespeicherten Stand
        if (offeneNotiz && offeneNotiz.id === n.id) { offeneNotiz = { ...offeneNotiz, strukturiert: NL.setzen(offeneNotiz.strukturiert || {}, punkt, !erledigt) }; ordner.notizen.set(n.id, offeneNotiz); neuZeichnen(); }
        if (f.status === 404) toast("Diese Notiz gibt es nicht mehr.", { art: "warn" });
        else if (f.status === 409) { toast(f.message, { art: "warn", dauer: 6000 }); notizZeigen(n.id); }
        else toast(`Häkchen nicht gespeichert: ${f.message}`, { art: "fehler", dauer: 6000 });
      }
    });
    pruefKette = lauf;
    abwarten(lauf);
  }

  function leserZeichnen() {
    const n = offeneNotiz;
    const s = n.strukturiert || {};
    const bearbeiten = ordner.bearbeiten === n.id;
    const abschnitte = K.ABSCHNITTE.map(([key, titel]) => {
      const liste = K.stichpunkte(s[key]);
      if (bearbeiten) return `<section class="abschnitt"><label class="feld"><span class="augenbraue">${titel}</span><textarea class="eingabefeld" data-abschnitt="${key}" rows="${Math.max(2, liste.length)}" placeholder="Ein Stichpunkt pro Zeile">${esc(liste.join("\n"))}</textarea></label></section>`;
      return `<section class="abschnitt"><h3 class="augenbraue">${titel}</h3>${liste.length ? punkteHtml(liste) : '<p class="abschnitt-leer">Nichts notiert</p>'}</section>`;
    }).join("");
    const unklar = K.stichpunkte(s.unklar);
    const pruefen = !unklar.length ? ""
      : bearbeiten ? pruefenFeld(unklar.join("\n"), unklar.length)
        : prueflisteHtml(s);
    const aktionen = bearbeiten
      ? `<button class="knopf primaer klein" type="button" data-leser="sichern">${symbol("haken")}Speichern</button><button class="knopf leise klein" type="button" data-leser="abbrechen">Abbrechen</button>`
      : `<button class="knopf sekundaer klein" type="button" data-leser="bearbeiten">${symbol("stift")}Bearbeiten</button>
         <button class="knopf sekundaer klein" type="button" data-leser="pdf">${symbol("pdf")}PDF</button>
         <button class="knopf gefahr klein rechts" type="button" data-leser="loeschen">${symbol("muell")}Löschen</button>`;
    const neu = ersetzen(el.notizen, `<a class="zurueck" href="#/notizen/p/${esc(n.patient_id)}">${symbol("links")}${esc(n.kuerzel)}</a>
      <article class="leser">
        <div class="leser-kopf"><div class="titel-block"><span class="augenbraue">Behandlungsnotiz · ${esc(n.kuerzel)}</span><h1>${esc(K.datumLang(n.erstellt_am))}</h1>
          <span class="stumm leser-zeit">${esc(n.pseudonym || "Test-Patient")}${n.erstellt_von ? ` · erfasst von ${esc(n.erstellt_von)}` : ""}${n.geaendert_am ? ` · bearbeitet ${esc(K.wann(n.geaendert_am).replace(/^(Heute|Gestern)\b/, (w) => w.toLowerCase()))}${n.geaendert_von ? ` von ${esc(n.geaendert_von)}` : ""}` : ""}</span></div></div>
        <div class="karte mit-streifen"><div class="abschnitte">${abschnitte}${pruefen}</div></div>
        ${n.rohtext ? `<details class="original"><summary>${symbol("rechts")}Original-Diktat</summary><p>${esc(n.rohtext)}</p></details>` : ""}
        <div class="leser-aktionen">${aktionen}</div>
      </article>`);
    if (neu && bearbeiten) autoHoeheAlle(el.notizen);
  }

  el.notizen.addEventListener("click", async (e) => {
    const o = e.target.closest("[data-ordner]");
    if (o && !o.disabled) {
      const was = o.dataset.ordner;
      if (was === "patient-neu") { const p = await patientAnlegenDialog(); if (p) location.hash = `#/notizen/p/${p.id}`; return; }
      if (was === "suche-loeschen") {
        ordner.suche = "";
        const feld = el.notizen.querySelector("#suche");
        if (feld) { feld.value = ""; feld.focus(); }
        const x = el.notizen.querySelector('label.suche [data-ordner="suche-loeschen"]');
        if (x) x.hidden = true;
        uebersichtZeigen();
        return;
      }
      if (was === "neu-laden") { notizenZeigen(location.hash); return; }
      const p = (chat.patienten || []).find((x) => x.id === o.dataset.id);
      if (!p) return;
      if (was === "diktieren") { if (jetzigerHash() !== chatHash()) location.hash = chatHash(); await route(); diktatStarten(p); return; }
      if (was === "bericht") {
        modusSetzen(null);
        if (jetzigerHash() !== chatHash()) location.hash = chatHash();
        await route();
        berichtAnfordern(p);
        return;
      }
      if (await akteAktion(was, p, o)) return; // v2.6: Stammdaten, Rezepte, Befunde
      return;
    }
    const l = e.target.closest("[data-leser]");
    if (!l || l.disabled || !offeneNotiz || ordner.beschaeftigt) return;
    const n = offeneNotiz;
    const was = l.dataset.leser;
    if (was === "pdf") return pdfSpeichern(n);
    if (was === "bearbeiten") { ordner.bearbeiten = n.id; ordner.geaendert = false; leserZeichnen(); el.notizen.querySelector("textarea")?.focus(); return; }
    if (was === "abbrechen") {
      if (ordner.geaendert && !(await frage("Änderungen verwerfen?", "Deine Änderungen an dieser Notiz gehen verloren.", { ja: "Verwerfen", gefahr: true }))) return;
      ordner.bearbeiten = null; ordner.geaendert = false; leserZeichnen(); return;
    }
    if (was === "sichern") {
      const s = { ...n.strukturiert };
      for (const t of el.notizen.querySelectorAll("textarea[data-abschnitt]")) s[t.dataset.abschnitt] = t.value.split("\n").map((z) => z.trim()).filter(Boolean);
      ordner.beschaeftigt = true;
      l.disabled = true;
      try {
        // v2.5: pruefung_basis = Häkchen beim Laden – der Server führt sie mit Häkchen aus anderen Tabs zusammen
        const { notiz } = await abwarten(api(`/api/notizen/${n.id}`, { methode: "PATCH", body: { strukturiert: s, pruefung_basis: (n.strukturiert && n.strukturiert.pruefung) || [] } })); // Abmelden wartet darauf
        ordner.notizen.set(notiz.id, notiz);
        ordner.notizenVon.delete(notiz.patient_id);
        offeneNotiz = notiz;
        ordner.bearbeiten = null;
        ordner.geaendert = false;
        leserZeichnen();
        toast("Änderungen gespeichert.", { art: "erfolg" });
      } catch (f) {
        if (f instanceof Abbruch) { if (f.zugang) toast("Änderungen an der Notiz nicht gespeichert: Der Zugangscode galt nicht mehr.", { art: "fehler", dauer: 8000 }); }
        else toast(`Nicht gespeichert: ${f.message}`, { art: "fehler", dauer: 6000 });
        l.disabled = false;
      } finally {
        ordner.beschaeftigt = false;
      }
      return;
    }
    if (was === "loeschen") {
      if (!(await frage("Notiz löschen?", `Die Notiz vom ${K.datum(n.erstellt_am)} (${n.kuerzel}) wird endgültig gelöscht.`, { ja: "Löschen", gefahr: true }))) return;
      ordner.beschaeftigt = true;
      try {
        await abwarten(api(`/api/notizen/${n.id}`, { methode: "DELETE" })); // Abmelden wartet darauf
        ordner.notizen.delete(n.id);
        ordner.notizenVon.delete(n.patient_id);
        offeneNotiz = null;
        patientenLaden().catch(() => {});
        toast("Notiz gelöscht.", { art: "erfolg" });
        location.hash = `#/notizen/p/${n.patient_id}`;
      } catch (f) {
        if (f instanceof Abbruch) { if (f.zugang) toast("Notiz nicht gelöscht: Der Zugangscode galt nicht mehr.", { art: "fehler", dauer: 8000 }); }
        else toast(`Nicht gelöscht: ${f.message}`, { art: "fehler" });
      } finally {
        ordner.beschaeftigt = false;
      }
    }
  });

  // ==========================================================
  // 9 Vorlesen, Kopieren, Schutz vor Datenverlust
  // ==========================================================
  const SPRACHE = "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function" ? window.speechSynthesis : null;
  let vorleseId = null;
  function sprechenStoppen() {
    if (!SPRACHE || !vorleseId) return;
    const n = chat.nachrichten.find((x) => x.id === vorleseId);
    vorleseId = null;
    SPRACHE.cancel();
    if (n) nachrichtNeuZeichnen(n);
  }
  /** Nur Stimmen, die auf dem Gerät sprechen (localService) – Online-Stimmen wie „Google Deutsch“ schicken den Text ins Netz. */
  const lokaleDeutscheStimme = () => SPRACHE.getVoices().find((v) => v.localService && /^de(-|_|$)/i.test(v.lang || "")) || null;
  // Stimmen schon beim Start laden: iOS spricht nur direkt im Tipp, nicht nach einer Wartezeit
  let stimmenDa = false;
  if (SPRACHE) {
    const laden = () => { try { stimmenDa = SPRACHE.getVoices().length > 0; } catch { stimmenDa = false; } };
    laden();
    try { SPRACHE.addEventListener("voiceschanged", laden); } catch { /* ältere Browser */ }
  }
  function vorlesen(n) {
    if (!SPRACHE) return;
    if (vorleseId === n.id) { sprechenStoppen(); return; }
    sprechenStoppen();
    const stimme = lokaleDeutscheStimme();
    if (!stimme) {
      toast(stimmenDa
        ? "Vorlesen geht hier nicht: Dieses Gerät hat keine deutsche Stimme, die ohne Internet arbeitet. Der Text bleibt auf dem Gerät."
        : "Die Stimme lädt noch – bitte gleich noch einmal tippen.", { art: "warn", dauer: 6000 });
      return;
    }
    const u = new SpeechSynthesisUtterance(K.ohneFormat(n.text));
    u.voice = stimme;
    u.lang = stimme.lang || "de-DE";
    u.rate = 1.02;
    u.onend = u.onerror = () => { if (vorleseId === n.id) { vorleseId = null; nachrichtNeuZeichnen(n); } };
    vorleseId = n.id;
    nachrichtNeuZeichnen(n);
    SPRACHE.speak(u);
  }

  async function kopieren(text, erfolg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(erfolg, { art: "erfolg", dauer: 2500 });
    } catch {
      const t = document.createElement("textarea");
      t.value = text;
      t.setAttribute("readonly", "");
      t.className = "unsichtbar";
      document.body.append(t);
      t.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      t.remove();
      toast(ok ? erfolg : "Kopieren ging nicht – bitte Text markieren und kopieren.", { art: ok ? "erfolg" : "warn" });
    }
  }

  window.addEventListener("beforeunload", (e) => {
    const nurImFenster = [...WARTE.eintraege.values()].some((x) => x.zustand !== "verworfen" && (x.nurHier || WARTE.ablage.art !== "indexeddb")); // sonst liegt die Aufnahme sicher auf dem Gerät
    if (offeneEntwuerfe().some((k) => !k.speichernWartet) || nurImFenster || ordner.geaendert || aufnahme.phase !== "bereit" || (BRAIN && BRAIN.ungespeichert())) { e.preventDefault(); e.returnValue = ""; }
  });

  // ---------- App-Hülle (v2.12, huelle.js): neue Fassungen ruhig übernehmen ----------
  // Dateiauswahl/Kamera offen: Android versteckt die Seite dabei – ein Neuladen nähme das Foto weg
  let dateiwahlSeit = 0;
  for (const feld of [el.rezeptDatei, el.dokumentDatei, el.thedexDatei].filter(Boolean)) {
    feld.addEventListener("click", () => { dateiwahlSeit = Date.now(); });
    for (const art of ["change", "cancel"]) feld.addEventListener(art, () => { dateiwahlSeit = 0; });
  }
  /** Darf die Seite sich jetzt von selbst neu laden? Nur, wenn nichts läuft, nichts getippt und nichts offen ist. */
  function allesRuhig() {
    if (chat.laeuft || erkennt || aufnahme.phase !== "bereit" || laufend.size || nebenbei.size || WARTE.aktiv.size || abmeldenLaeuft || startLaeuft) return false;
    if ([...WARTE.eintraege.values()].some((e) => e.nurHier || (WARTE.ablage && WARTE.ablage.art !== "indexeddb"))) return false; // läge nur in diesem Fenster
    if (el.text.value.trim() || ordner.geaendert || ordner.beschaeftigt || (BRAIN && BRAIN.ungespeichert())) return false;
    if (chat.modus) return false; // „Diktat für TP-01“ ist gewählt – nach dem Neuladen spräche sie ohne Patient weiter
    if (dateiwahlSeit && Date.now() - dateiwahlSeit < 30 * 60000) return false;
    if (document.querySelector("dialog[open]") || el.zugangCode.value) return false;
    return !entwuerfeVon(chat.gespraech, { nurBearbeitet: true }).length && !rezeptInArbeit.size;
  }
  const HUELLE = window.PulsHuelle.erstelle({ version: VERSION, ruhig: allesRuhig });
  HUELLE.beiAenderung(() => { if (el.einstellungen.open) einstellungenFuellen(); });

  // ---------- Erste Schritte (v2.12, einfuehrung.js): Rundgang, Hilfe, „als App“ ----------
  const EINFUEHRUNG = window.PulsEinfuehrung.erstelle({
    esc, kuerzelGanz: K.kuerzelGanz, symbol, speicher, toast, kopieren, dialogAuf, dialogZu, dialogAnmelden, huelle: HUELLE, wenigBewegung: WENIG_BEWEGUNG,
    // der Hinweis, aus dem heraus geöffnet wurde, ist weg – dann zur ersten Kachel der Startseite statt ins Leere
    fokusAuffangen: () => { if (fokusVerloren()) fokusSetzen([...document.querySelectorAll("#ansicht-chat .vorschlag")].find((k) => k.getClientRects().length)); },
    brain: () => BRAIN_AN, demo: () => modus.demo,
    zumGespraech: async () => { location.hash = chatHash(); await route(); if (!GROB) el.text.focus(); }, // erst zeigen, dann der Fokus
    el: { startHinweis: el.startHinweis, hilfe: el.hilfe },
  });

  // Los geht's
  eingabeAktualisieren();
  start();
})();
