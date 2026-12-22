/* Puls – Erste Schritte (v2.12): der Rundgang beim ersten Start (höchstens vier Karten), die Hilfe-Seite (#/hilfe, zehn
   Fragen) und die Anleitung „als App auf den Startbildschirm“. Nur Texte und Anzeige: Nichts davon geht an den Server,
   gemerkt wird allein auf dem Gerät, was schon gesehen oder weggetippt ist.
   Regeln: Der Rundgang öffnet sich nur nach der ersten Anmeldung auf einem Gerät von selbst, jede Karte lässt sich
   überspringen, und alles steht später in den Einstellungen und in der Hilfe. Nichts schiebt sich nachträglich ins Bild:
   Alle Karten liegen übereinander (gleiche Höhe), der Hinweis auf der Startseite steht schon da, wenn sie erscheint. */
(function (wurzel) {
  "use strict";

  const NAME = (wurzel.PulsMarke || { NAME: "die App" }).NAME;
  const ADRESSE = "puls.automatilabs.de";
  const RUNDGANG = "puls.rundgang"; //      "offen" (angefangen) | "gesehen" | "anbieten" (Gerät weitergegeben)
  const APP_HINWEIS = "puls.app-hinweis"; // "<Tage>|<Datum>", solange er sich zeigt (höchstens drei Tage) · "weg": angetippt, ausgeblendet oder lange genug zu sehen

  // ==========================================================
  // Rundgang: vier Bilder, vier Sätze
  // ==========================================================
  // Die Bilder zeigen die echten Stellen der App in klein. Farben über Klassen (style.css, .bild-…), nie über style="":
  // Die Seite erlaubt keine eingebauten Stile.
  const strich = (x, y, b, klasse = "bild-linie") => `<rect class="${klasse}" x="${x}" y="${y}" width="${b}" height="6" rx="3"/>`;
  const zeichen = (name, x, y, g, klasse) => `<svg class="symbol ${klasse}" x="${x}" y="${y}" width="${g}" height="${g}" viewBox="0 0 24 24"><use href="#i-${name}"/></svg>`;
  const wort = (x, y, t, klasse = "bild-wort") => `<text class="${klasse}" x="${x}" y="${y}">${t}</text>`;
  const bild = (innen) => `<svg class="rundgang-bild" viewBox="0 0 360 200" aria-hidden="true" focusable="false">${innen}</svg>`;

  const wellen = [10, 18, 26, 14, 30, 20, 34, 24, 12, 28, 36, 22, 16, 30, 18, 26, 12, 20];
  const BILDER = { // oben rechts (ab x = 306, bis y = 50) bleibt frei: dort sitzt das „×“
    diktieren: bild(`
      <rect class="bild-karte" x="58" y="14" width="236" height="112" rx="10"/>
      ${wort(74, 37, "TP-01", "bild-titel")}<rect class="bild-marke" x="228" y="24" width="54" height="18" rx="9"/>${wort(255, 36.5, "Entwurf", "bild-klein mitte")}
      ${wort(74, 60, "Befund")}${strich(160, 53, 118)}
      ${wort(74, 78, "Maßnahmen")}${strich(160, 71, 94)}
      ${wort(74, 96, "Verlauf")}${strich(160, 89, 108)}
      ${wort(74, 114, "Hausaufgaben")}${strich(160, 107, 76)}
      <rect class="bild-leiste" x="38" y="143" width="284" height="44" rx="22"/>
      ${wort(56, 169, "0:24", "bild-zeit")}
      ${wellen.map((h, i) => `<rect class="bild-welle" x="${94 + i * 9}" y="${165 - h / 2}" width="4" height="${h}" rx="2"/>`).join("")}
      <circle class="bild-druck" cx="296" cy="165" r="33"/><circle class="bild-knopf" cx="296" cy="165" r="25"/>${zeichen("mikro", 283, 152, 26, "bild-weiss")}`),
    rezept: bild(`
      <g transform="rotate(-4 112 102)"><rect class="bild-papier" x="60" y="28" width="104" height="148" rx="3"/>
        ${wort(70, 46, "Verordnung", "bild-titel klein")}
        <path class="bild-feld" d="M70 55h84v20H70zM70 81h39v16H70zM115 81h39v16h-39zM70 103h84v26H70z"/>
        ${strich(75, 62, 46)}${strich(75, 86, 24)}${strich(120, 86, 25)}${strich(75, 109, 64)}${strich(75, 118, 46)}
        ${strich(70, 141, 50)}${strich(70, 152, 32)}<path class="bild-schrift" d="M112 160c6-12 10-10 9-2s6 4 10-4 6-6 7 0 6 3 10-3"/></g>
      <path class="bild-sucher" d="M42 38V22a6 6 0 0 1 6-6h16M160 16h16a6 6 0 0 1 6 6v16M182 164v16a6 6 0 0 1-6 6h-16M64 186H48a6 6 0 0 1-6-6v-16"/>
      <rect class="bild-karte" x="204" y="56" width="128" height="104" rx="10"/>
      ${wort(218, 79, "TP-03", "bild-titel")}
      ${["Diagnose", "6 × KG", "Rezeptdatum"].map((t, i) => `<circle class="bild-haken-grund" cx="225" cy="${96 + i * 21}" r="7"/><path class="bild-haken" d="M221.8 ${96.2 + i * 21}l2.3 2.3 4.2-4.6"/>${wort(239, 100 + i * 21, t)}`).join("")}`),
    bericht: bild(`
      ${[0, 1, 2].map((i) => `<rect class="bild-karte${i === 2 ? "" : " hinten"}" x="${26 + i * 9}" y="${40 + i * 23}" width="98" height="68" rx="8"/>`).join("")}
      ${wort(54, 106, "Notiz", "bild-titel klein")}${strich(54, 115, 74)}${strich(54, 127, 56)}${strich(54, 139, 66)}
      <path class="bild-pfad" d="M148 118c11 0 9-18 21-18m-6-5 6 5-6 5"/>
      <rect class="bild-papier" x="178" y="12" width="126" height="176" rx="3"/>
      <rect class="bild-balken" x="190" y="25" width="20" height="5" rx="2.5"/>
      ${wort(190, 49, "Therapiebericht", "bild-titel klein")}
      ${strich(190, 58, 102)}${strich(190, 69, 86)}
      <path class="bild-feld" d="M190 84h102v36H190zM190 102h102M237 84v36"/>
      ${wort(194, 96.5, "Schmerz", "bild-klein")}${wort(242, 96.5, "7 → 2", "bild-klein fett")}${wort(194, 114.5, "Beugung", "bild-klein")}${wort(242, 114.5, "90 → 125°", "bild-klein fett")}
      ${strich(190, 131, 98)}${strich(190, 142, 90)}${strich(190, 153, 56)}
      <rect class="bild-knopf tief" x="272" y="158" width="52" height="24" rx="12"/>${wort(298, 173.5, "PDF", "bild-klein weiss mitte")}`),
    brain: bild(`
      <path class="bild-netz" d="M66 116 34 80M66 116 40 158M66 116l40 38M66 116l32-46M34 80l64-10M40 158l66-4M66 116h52"/>
      ${[[34, 80, 8], [40, 158, 9], [106, 154, 7], [98, 70, 9]].map(([x, y, r]) => `<circle class="bild-knoten" cx="${x}" cy="${y}" r="${r}"/>`).join("")}
      <circle class="bild-druck" cx="66" cy="116" r="22"/><circle class="bild-knopf" cx="66" cy="116" r="14"/>
      <path class="bild-frage" d="M136 16h150a14 14 0 0 1 14 14v11a5 5 0 0 1-5 5H136a14 14 0 0 1-14-14v-2a14 14 0 0 1 14-14z"/>${wort(136, 35, "Wann ist Training?", "bild-wort weiss")}
      <rect class="bild-karte" x="122" y="66" width="208" height="108" rx="10"/>
      ${strich(138, 84, 168)}${strich(138, 98, 138)}${strich(138, 112, 154)}
      <rect class="bild-marke" x="138" y="135" width="98" height="23" rx="11.5"/>${wort(187, 150.5, "Quelle: Brain", "bild-klein mitte")}`),
  };

  function karten({ brain }) {
    return [
      { id: "diktieren", titel: "Halten, sprechen, loslassen", text: `Halte das Mikrofon gedrückt und erzähl, was ihr gemacht habt. ${NAME} sortiert es, du liest drüber und speicherst.`, dazu: "Kein Netz? Das Diktat bleibt sicher auf dem Gerät und geht später von selbst raus." },
      { id: "rezept", titel: "Rezept einfach fotografieren", text: `${NAME} liest Name, Diagnose und Verordnung und schlägt vor, zu wem das Rezept gehört.`, dazu: "Gespeichert wird erst, wenn du es bestätigst." },
      { id: "bericht", titel: "Der Bericht kommt aus den Notizen", text: "Sag zum Beispiel „Bericht für TP-01“. Daraus wird eine Seite wie ein Arztbericht, auch als PDF.", dazu: "„Belege zeigen“ verrät zu jeder Angabe die Sitzung, aus der sie stammt." },
      ...(brain ? [{ id: "brain", titel: "Frag das Brain", text: "Zeiten, Standorte, Leistungen, Abläufe: Das Brain ist das gemeinsame Wissen der Praxis. Frag einfach.", dazu: "Weiß es etwas nicht, bring es ihm bei: „Merke\u00a0dir:\u00a0…“" }] : []),
    ];
  }

  // ==========================================================
  // Als App: die Schritte je Gerät und Browser
  // ==========================================================
  const S = (symbol, text) => ({ symbol, text });
  function installation(geraet, { knopf = false } = {}) {
    const { art, browser, inApp, ipad } = geraet;
    if (inApp) {
      const ziel = art === "iphone" ? "Safari" : "Chrome";
      return { titel: `Erst in ${ziel} öffnen`, einleitung: `${NAME} ist gerade in einer anderen App geöffnet. Von hier geht es nicht auf den Startbildschirm.`, kopieren: true,
        schritte: [S("kopieren", "Kopiere die Adresse."), S("suche", `Öffne **${ziel}** und füge sie oben ein.`), S("teilen", `Dort zeigt dir ${NAME}, wie es weitergeht.`)] };
    }
    if (art === "iphone") {
      // Wortlaut wie in Apples Benutzerhandbuch (iOS 18, 26 und 27, gelesen am 22.12.2026). Je nach Anordnung der Leisten
      // steht „Teilen“ gleich da oder erst in dem Menü neben der Adresse.
      const wo = browser === "safari" ? (ipad ? "Tippe oben auf **Teilen**." : "Tippe auf **Teilen**. Siehst du das Zeichen nicht, öffne zuerst das Menü neben der Adresse.") : "Öffne das Menü des Browsers und tippe auf **Teilen**.";
      return { titel: `${NAME} als App`, einleitung: "In drei Schritten auf den Home-Bildschirm.",
        schritte: [S("teilen", wo), S("startbild", "Tippe weiter unten in der Liste auf **Zu Home-Bildschirm hinzufügen**."), S("haken", "Tippe auf **Hinzufügen**. Steht dort „Als Web-App öffnen“, lass es an.")],
        dazu: "Die App fragt einmal neu nach dem Zugangscode. Deine bisherigen Gespräche bleiben hier im Browser." };
    }
    if (art === "android") {
      if (knopf) return { titel: `${NAME} als App`, einleitung: `Ein Tipp genügt, dann startet ${NAME} wie jede andere App.`, installieren: true, schritte: [] };
      const schritte = browser === "samsung" ? [S("menue", "Tippe unten rechts auf **≡**."), S("startbild", "Wähle **Seite hinzufügen zu** und dann **Startbildschirm**."), S("haken", "Bestätige mit **Hinzufügen**.")]
        : browser === "firefox" ? [S("punkte", "Tippe auf die drei Punkte **⋮**."), S("startbild", "Wähle **Zum Startbildschirm hinzufügen**."), S("haken", "Bestätige mit **Hinzufügen**.")]
          : [S("punkte", "Tippe oben rechts auf die drei Punkte **⋮**."), S("startbild", "Wähle **Zum Startbildschirm hinzufügen** oder **App installieren**."), S("haken", "Bestätige mit **Installieren** oder **Hinzufügen**.")];
      return { titel: `${NAME} als App`, einleitung: "In drei Schritten auf den Startbildschirm.", schritte };
    }
    if (knopf) return { titel: `${NAME} als App`, einleitung: `Ein Klick genügt, dann hat ${NAME} ein eigenes Fenster.`, installieren: true, schritte: [] };
    if (browser === "safari") return { titel: `${NAME} als App`, einleitung: `So bekommt ${NAME} ein eigenes Fenster.`, schritte: [S("menue", "Öffne oben im Menü **Ablage**."), S("startbild", "Wähle **Zum Dock hinzufügen**."), S("haken", "Bestätige mit **Hinzufügen**.")] };
    if (browser === "firefox") return { titel: `${NAME} als App`, einleitung: "Firefox kann das am Computer nicht. So geht es trotzdem:", kopieren: true, schritte: [S("kopieren", "Kopiere die Adresse."), S("suche", "Öffne sie in **Chrome**, **Edge** oder **Safari**."), S("startbild", `Öffne dort die Einstellungen von ${NAME} und klicke bei **Als App** auf **So geht’s**.`)] };
    return { titel: `${NAME} als App`, einleitung: `So bekommt ${NAME} ein eigenes Fenster.`, schritte: [S("startbild", "Klick rechts in der Adresszeile auf das Zeichen zum Installieren."), S("haken", "Bestätige mit **Installieren**.")] };
  }

  // ==========================================================
  // Hilfe: die zehn häufigsten Fragen, einfache Sprache
  // ==========================================================
  // Absätze: Text · ["1", "2", …] = nummerierte Schritte · { knopf } = führt dorthin. **fett** = genau so steht es in der App.
  function fragen({ brain, mikroSchritte, iphone, demo }) {
    return [
      { id: "diktieren", frage: "Wie diktiere ich eine Behandlung?", antwort: [
        ["Tippe auf **Behandlung diktieren** und wähle, um wen es geht.", "Halte das Mikrofon gedrückt und erzähl, was ihr gemacht habt. Bis zu fünf Minuten am Stück.", `Lass los. ${NAME} schreibt mit und sortiert nach Befund, Maßnahmen, Verlauf und Hausaufgaben.`, "Lies drüber und tippe auf **Speichern**. Danach steht die Notiz unter **Notizen**."],
        "Verhaspelt? Zieh den Finger beim Halten nach links oder oben weg und lass los. Dann wird nichts gesendet. Tippen statt sprechen geht auch."] },
      { id: "patient", frage: `Woher weiß ${NAME}, um wen es geht?`, antwort: [
        `Über das Kürzel, zum Beispiel TP-01. Du wählst es vor dem Diktat aus oder sagst es einfach mit: „TP-01, Knie rechts, heute …“. Fehlt es, fragt ${NAME} nach.`,
        "Namen brauchst du beim Diktieren nicht. Fehlt jemand in der Liste, tippe unter **Notizen** auf **Neuer Test-Patient**."] },
      { id: "netz", frage: "Was passiert, wenn das Netz weg ist?", antwort: [
        "Dein Diktat geht nicht verloren. Sprich einfach weiter wie immer: Die Aufnahme bleibt auf deinem Gerät, und unter der Eingabe steht zum Beispiel „1 Diktat wartet“. Ist das Netz wieder da, wird sie von selbst gesendet und der Entwurf geschrieben.",
        `${iphone ? "Auf dem iPhone geht das nur, solange" : "Das geht, solange"} ${NAME} offen und zu sehen ist. War die App zu, wird es beim nächsten Öffnen nachgeholt.`,
        "Melde dich erst ab, wenn nichts mehr wartet. Abmelden löscht auch wartende Aufnahmen."] },
      { id: "falsch", frage: `${NAME} hat etwas falsch verstanden. Was nun?`, antwort: [
        "Noch nicht gespeichert: Tippe in der Karte auf **Bearbeiten**, verbessere den Text und tippe auf **Übernehmen**. Schau zuerst auf Stellen mit „(unklar)“ und auf die Liste **Bitte prüfen**.",
        "Schon gespeichert: Öffne die Notiz unter **Notizen** und tippe auf **Bearbeiten**. Oder sag es: „Ändere bei TP-01 die Flexion auf 110 Grad.“"] },
      { id: "rezept", frage: "Wie kommt ein Rezept in die Akte?", antwort: [
        ["Tippe auf **Rezept fotografieren** und nimm das ganze Blatt auf, möglichst gerade und hell.", `Prüf, was ${NAME} gelesen hat, und bestätige, zu wem es gehört.`, "Tippe auf **Speichern**."],
        "Ohne Foto geht es auch: Tippe auf **Rezept fotografieren** und dann auf **Von Hand eintragen**."] },
      { id: "bericht", frage: "Wie bekomme ich einen Therapiebericht?", antwort: [
        "Sag oder tippe zum Beispiel „Bericht für TP-01“. Der Bericht entsteht aus den gespeicherten Notizen und passt auf eine Seite. Mit **Als PDF** sicherst du ihn als Datei, dahinter folgt ein Blatt mit den Belegen.",
        "Was nicht in den Notizen steht, soll auch nicht im Bericht stehen. **Belege zeigen** blendet ein, aus welcher Sitzung eine Angabe stammt. Lies ihn immer selbst, bevor du ihn weitergibst."] },
      ...(brain ? [{ id: "brain", frage: "Was ist das Brain?", antwort: [
        `Das gemeinsame Wissen der Praxis: Zeiten, Standorte, Leistungen, Abläufe. Frag einfach, zum Beispiel „Wann ist jemand am Telefon?“. Solche Fragen beantwortet ${NAME} nur aus dem Brain und nennt die Quelle.`,
        "Weiß es etwas nicht, bring es ihm bei: „Merke\u00a0dir:\u00a0…“. Alle im Team sehen dasselbe. Patientendaten und Passwörter gehören nicht hinein."] }] : []),
      { id: "mikrofon", frage: "Das Mikrofon geht nicht. Was tun?", antwort: [
        `Beim ersten Mal fragt das Gerät, ob ${NAME} das Mikrofon benutzen darf. Erlaube es und halte den Knopf dann noch einmal gedrückt.`,
        "Hast du es einmal abgelehnt, schaltest du es so wieder frei:",
        mikroSchritte] },
      { id: "app", frage: `Wie lege ich ${NAME} auf den Startbildschirm?`, antwort: [
        `Das dauert keine halbe Minute. Danach startet ${NAME} wie jede andere App, auch ohne Netz.`,
        { knopf: "app", text: "Anleitung zeigen" }] },
      { id: "daten", frage: "Wo liegen die Daten, und wer sieht sie?", antwort: demo ? [
        "Das hier ist die Demo: Alles liegt nur in diesem Browser, nichts geht an einen Server. In den Einstellungen kommst du über **Mit Server verbinden** zurück."] : [
        `Notizen, Akten${brain ? " und das Brain" : ""} liegen auf einem Server in Frankfurt. Alle mit dem Zugangscode der Praxis sehen dasselbe. Deine Gespräche werden nur auf diesem Gerät gespeichert.`,
        "Den Ton eines Diktats braucht es nur zum Mitschreiben, danach wird er gelöscht. Zum Mitschreiben geht er an Cloudflare, zum Verstehen gehen Text und Rezept-Fotos an Anthropic in den USA.",
        "Darum gilt, solange „Testversion“ dabeisteht: nur erfundene Daten, keine echten Patienten. Gibst du das Gerät weiter, melde dich in den Einstellungen ab."] },
    ];
  }

  // ==========================================================
  function erstelle(app) {
    const { esc, symbol, speicher, dialogAuf, dialogZu, dialogAnmelden, huelle, toast, el, kuerzelGanz = (html) => html } = app;
    const text = (t) => kuerzelGanz(esc(t)).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    const lesen = (k) => speicher.lesen("lokal", k);
    const merken = (k, v) => speicher.schreiben("lokal", k, v);

    function dialogBauen(id, klasse, html, titel) {
      const d = document.createElement("dialog");
      d.id = id;
      d.className = `dialog ${klasse}`;
      d.setAttribute("aria-labelledby", titel);
      d.innerHTML = html;
      document.body.append(d);
      dialogAnmelden(d, { nurAnsehen: true });
      d.addEventListener("click", (e) => { if (e.target === d) dialogZu(d); }); // daneben getippt
      d.addEventListener("close", () => app.fokusAuffangen());
      return d;
    }

    // ---------- Rundgang ----------
    const DOPPELT_MS = 350; // wer doppelt tippt, überspringt keine Karte
    let rund = null;
    let stelle = 0;
    let gewechselt = 0;
    function rundgangBauen() {
      const liste = karten({ brain: app.brain() });
      const d = dialogBauen("dialog-rundgang", "rundgang", `
        <button class="rund-knopf rundgang-weg" type="button" data-rundgang="zu" aria-label="Rundgang schließen" title="Schließen">${symbol("x")}</button>
        <div class="rundgang-karten">${liste.map((k, i) => `
          <section class="rundgang-karte" aria-labelledby="rundgang-titel-${i}">
            <div class="rundgang-buehne">${BILDER[k.id]}</div>
            <div class="rundgang-text"><h2 id="rundgang-titel-${i}" tabindex="-1">${text(k.titel)}</h2><p>${text(k.text)}</p><p class="rundgang-dazu">${text(k.dazu)}</p></div>
          </section>`).join("")}</div>
        <div class="rundgang-fuss">
          <button class="knopf leise" type="button" data-rundgang="links"></button>
          <div class="rundgang-punkte" role="img">${liste.map(() => "<span></span>").join("")}</div>
          <button class="knopf primaer" type="button" data-rundgang="weiter"></button>
        </div>`, "rundgang-titel-0");
      rund = { d, liste, karten: [...d.querySelectorAll(".rundgang-karte")], punkte: d.querySelector(".rundgang-punkte"), links: d.querySelector('[data-rundgang="links"]'), weiter: d.querySelector('[data-rundgang="weiter"]') };
      d.addEventListener("click", (e) => {
        const k = e.target instanceof Element && e.target.closest("[data-rundgang]");
        if (!k) return;
        const was = k.dataset.rundgang;
        if (was === "zu") { dialogZu(d); return; }
        if (performance.now() - gewechselt < DOPPELT_MS) return;
        const ziel = stelle + (was === "weiter" ? 1 : -1);
        if (ziel < 0 || ziel >= liste.length) dialogZu(d); // „Überspringen“ bzw. „Los geht’s“
        else karteZeigen(ziel, { fokus: true });
      });
      d.addEventListener("keydown", (e) => {
        const ziel = e.key === "ArrowRight" ? stelle + 1 : e.key === "ArrowLeft" ? stelle - 1 : -1;
        if (ziel >= 0 && ziel < liste.length) { e.preventDefault(); karteZeigen(ziel, { fokus: true }); }
      });
      // Wischen: nach links weiter, nach rechts zurück (senkrecht bleibt Scrollen)
      let ab = null;
      d.addEventListener("pointerdown", (e) => { ab = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY, id: e.pointerId }; });
      d.addEventListener("pointerup", (e) => {
        if (!ab || ab.id !== e.pointerId) return;
        const dx = e.clientX - ab.x, dy = e.clientY - ab.y;
        ab = null;
        if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        const ziel = stelle + (dx < 0 ? 1 : -1);
        if (ziel >= 0 && ziel < liste.length) karteZeigen(ziel);
      });
      d.addEventListener("pointercancel", () => { ab = null; });
      d.addEventListener("close", () => merken(RUNDGANG, "gesehen"));
    }
    function karteZeigen(i, { fokus = false } = {}) {
      stelle = i;
      gewechselt = performance.now();
      rund.karten.forEach((k, nr) => { k.classList.toggle("aktiv", nr === i); k.inert = nr !== i; });
      [...rund.punkte.children].forEach((p, nr) => p.classList.toggle("aktiv", nr === i));
      rund.punkte.setAttribute("aria-label", `Karte ${i + 1} von ${rund.liste.length}`);
      rund.links.textContent = i === 0 ? "Überspringen" : "Zurück";
      rund.weiter.textContent = i === rund.liste.length - 1 ? "Los geht’s" : "Weiter";
      rund.d.setAttribute("aria-labelledby", `rundgang-titel-${i}`);
      // Vorlesen lassen, was jetzt dasteht – der Fokus geht auf die Überschrift, nicht auf den Knopf darunter
      if (fokus) rund.karten[i].querySelector("h2").focus({ preventScroll: true, focusVisible: false });
    }
    function rundgangZeigen() {
      if (!rund) rundgangBauen();
      if (rund.d.open) return rund.d;
      karteZeigen(0);
      if (lesen(RUNDGANG) !== "gesehen") merken(RUNDGANG, "offen"); // mittendrin weggewischt: beim nächsten Start noch einmal
      dialogAuf(rund.d);
      gewechselt = performance.now();
      rund.karten[0].querySelector("h2").focus({ preventScroll: true, focusVisible: false });
      return rund.d;
    }
    /**
     * Nach dem Start. Von selbst öffnet sich der Rundgang nur, wenn sich hier gerade jemand zum ersten Mal angemeldet hat
     * (noch kein Gespräch auf dem Gerät) – oder wenn er beim letzten Mal mittendrin abgebrochen ist. Als App auf dem iPhone
     * wird er nur angeboten: Sie hat ihren eigenen Speicher, gesehen wurde er gerade eben in Safari.
     */
    function rundgangFaellig({ neuAngemeldet, gespraeche }) {
      if (app.demo()) return false;
      const stand = lesen(RUNDGANG);
      if (stand === "offen") return true;
      if (stand || !neuAngemeldet || gespraeche) return false;
      if (huelle && huelle.geraet.art === "iphone" && huelle.installiert()) { merken(RUNDGANG, "anbieten"); return false; }
      return true;
    }

    // ---------- Der eine Hinweis auf der Startseite ----------
    /**
     * Höchstens einer: „Neu hier?“ (Gerät weitergegeben), sonst am Handy „als App“. Einmal angetippt oder ausgeblendet kommt
     * er nie wieder – und auch unbeachtet verschwindet er nach drei Tagen. In den Einstellungen steht beides weiter.
     */
    function hinweisArt() {
      if (app.demo()) return "";
      if (lesen(RUNDGANG) === "anbieten") return "rundgang";
      if (!huelle || huelle.geraet.art === "computer" || huelle.installiert()) return "";
      const stand = lesen(APP_HINWEIS) || "";
      if (stand === "weg") return "";
      const heute = new Date().toDateString();
      const [tage, tag] = [Number(stand.split("|")[0]) || 0, stand.split("|")[1] || ""];
      if (tag !== heute) {
        if (tage >= 3) { merken(APP_HINWEIS, "weg"); return ""; }
        merken(APP_HINWEIS, `${tage + 1}|${heute}`);
      }
      return "app";
    }
    /** Einmal je Start, bevor die Startseite erscheint: Er steht von Anfang an da und schiebt später nichts weg. */
    function hinweisZeichnen() {
      const art = hinweisArt();
      const k = el.startHinweis;
      k.dataset.art = art;
      k.hidden = !art;
      if (!art) { k.innerHTML = ""; return; }
      const [bildchen, titel, dazu, knopf] = art === "rundgang"
        ? [`<span class="start-hinweis-symbol">${symbol("hilfe")}</span>`, "Neu hier?", "Das Wichtigste in einer Minute.", "Ansehen"]
        : ['<img src="assets/favicon.svg" width="36" height="36" alt="">', `${esc(NAME)} als App`, huelle.kannInstallieren() ? "Mit einem Tipp" : "In drei Schritten", "So geht’s"];
      k.innerHTML = `${bildchen}<span class="start-hinweis-text"><strong>${titel}</strong><span>${dazu}</span></span><button class="knopf sekundaer" type="button" data-start="${art}">${knopf}</button><button class="rund-knopf" type="button" data-start="weg" aria-label="Hinweis ausblenden" title="Ausblenden">${symbol("x")}</button>`;
    }
    function hinweisWeg() {
      const k = el.startHinweis;
      if (k.dataset.art === "rundgang") merken(RUNDGANG, "gesehen"); else merken(APP_HINWEIS, "weg");
      k.dataset.art = ""; // ab jetzt nimmt er keinen Tipp mehr an
      const fertig = () => { k.hidden = true; k.innerHTML = ""; k.classList.remove("geht"); app.fokusAuffangen(); };
      if (app.wenigBewegung.matches || !k.animate) { fertig(); return; }
      // sanft zusammenklappen (200 ms), damit die Knöpfe darunter nicht springen – der Abstand geht mit
      const abstand = parseFloat(getComputedStyle(k.parentElement).rowGap) || 0;
      const hoehe = `${k.offsetHeight}px`;
      k.classList.add("geht");
      const lauf = k.animate([{ height: hoehe, opacity: 1, marginBottom: "0px" }, { height: "0px", opacity: 0, marginBottom: `${-abstand}px` }], { duration: 200, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" });
      const einmal = () => { lauf.onfinish = lauf.oncancel = null; fertig(); lauf.cancel(); };
      lauf.onfinish = einmal;
      lauf.oncancel = einmal;
      setTimeout(() => { if (!k.hidden) einmal(); }, 400);
    }
    el.startHinweis.addEventListener("click", (e) => {
      const k = e.target instanceof Element && e.target.closest("[data-start]");
      if (!k || el.startHinweis.dataset.art === "") return;
      const was = k.dataset.start;
      hinweisWeg();
      if (was === "rundgang") rundgangZeigen();
      if (was === "app") appZeigen();
    });

    // ---------- Als App ----------
    let appDialog = null;
    function appZeigen() {
      if (!appDialog) {
        appDialog = dialogBauen("dialog-app", "app-anleitung", '<div class="dialog-form" id="app-anleitung"></div>', "app-anleitung-titel");
        appDialog.addEventListener("click", async (e) => {
          const k = e.target instanceof Element && e.target.closest("[data-app]");
          if (!k) return;
          if (k.dataset.app === "zu") dialogZu(appDialog);
          if (k.dataset.app === "kopieren") {
            app.kopieren(`https://${ADRESSE}`, "Adresse kopiert.");
          }
          if (k.dataset.app === "installieren") {
            const r = await huelle.installieren();
            if (r === "ja") { dialogZu(appDialog); toast(`${NAME} liegt jetzt bei deinen Apps.`, { art: "erfolg", dauer: 6000 }); } else if (r === "nein") dialogZu(appDialog);
            else appFuellen(); // der Browser hat es sich anders überlegt: dann die Schritte
          }
        });
      }
      appFuellen();
      dialogAuf(appDialog);
      return appDialog;
    }
    function appFuellen() {
      const da = huelle.installiert();
      const a = da ? { titel: `${NAME} ist schon eine App`, einleitung: "Du benutzt sie gerade so. Mehr ist nicht zu tun.", schritte: [] } : installation(huelle.geraet, { knopf: huelle.kannInstallieren() });
      appDialog.querySelector("#app-anleitung").innerHTML = `
        <div class="app-anleitung-kopf"><img src="assets/favicon.svg" width="52" height="52" alt=""><div><h2 id="app-anleitung-titel">${text(a.titel)}</h2><p>${text(a.einleitung)}</p></div></div>
        ${a.schritte.length ? `<ol class="schritte">${a.schritte.map((s) => `<li><span class="schritt-symbol">${symbol(s.symbol)}</span><span>${text(s.text)}</span></li>`).join("")}</ol>` : ""}
        ${a.kopieren ? `<p class="app-adresse">${ADRESSE}</p>` : ""}
        ${a.dazu ? `<p class="app-dazu">${text(a.dazu)}</p>` : ""}
        <div class="dialog-knoepfe">${a.kopieren ? `<button class="knopf sekundaer" type="button" data-app="kopieren">${symbol("kopieren")}Adresse kopieren</button>` : ""}
          ${a.installieren ? '<button class="knopf leise" type="button" data-app="zu">Später</button><button class="knopf primaer" type="button" data-app="installieren">Installieren</button>' : '<button class="knopf primaer" type="button" data-app="zu">Verstanden</button>'}</div>`;
    }
    /** Für die Einstellungen: was in der Zeile steht. */
    const appStand = () => (!huelle ? null : huelle.installiert() ? { text: "Du benutzt sie gerade als App.", knopf: "" } : { text: huelle.geraet.art === "computer" ? "Eigenes Fenster, startet auch ohne Netz." : `Startet vom ${huelle.geraet.art === "iphone" ? "Home-Bildschirm" : "Startbildschirm"}, auch ohne Netz.`, knopf: "So geht’s" });

    // ---------- Hilfe-Seite ----------
    function hilfeZeigen(adresse) {
      const offen = (/^#\/hilfe\/([a-z]+)$/.exec(adresse) || [])[1] || "";
      if (!el.hilfe.firstElementChild) {
        const A = wurzel.PulsAufnahme;
        const liste = fragen({ brain: app.brain(), mikroSchritte: (A && A.HILFE_SCHRITTE) || ["Öffne die Einstellungen des Browsers.", "Erlaube das Mikrofon für diese Seite."], iphone: Boolean(huelle && huelle.geraet.art === "iphone"), demo: app.demo() });
        const teil = (a) => (Array.isArray(a) ? `<ol>${a.map((x) => `<li>${text(x)}</li>`).join("")}</ol>` : a.knopf ? `<button class="knopf sekundaer" type="button" data-hilfe="${a.knopf}">${text(a.text)}</button>` : `<p>${text(a)}</p>`);
        el.hilfe.innerHTML = `
          <div class="hilfe-kopf"><h1>Hilfe</h1><button class="knopf sekundaer" type="button" data-hilfe="rundgang">Rundgang ansehen</button></div>
          <ul class="hilfe-liste">${liste.map((f) => `
            <li class="hilfe-frage" id="hilfe-${f.id}"><h2><button type="button" aria-expanded="false" aria-controls="hilfe-text-${f.id}" data-hilfe-frage="${f.id}"><span>${text(f.frage)}</span>${symbol("runter")}</button></h2>
              <div class="hilfe-antwort" id="hilfe-text-${f.id}" inert><div>${f.antwort.map(teil).join("")}</div></div></li>`).join("")}</ul>
          <div class="hilfe-mehr"><p>Nicht dabei? Frag ${esc(NAME)} im Gespräch, zum Beispiel „Wie ändere ich eine Notiz?“</p><button class="knopf primaer" type="button" data-hilfe="fragen">${esc(NAME)} fragen</button></div>`;
      }
      if (offen) { const k = el.hilfe.querySelector(`[data-hilfe-frage="${offen}"]`); if (k) aufklappen(k, true); return offen; }
      return "";
    }
    function aufklappen(knopf, auf = knopf.getAttribute("aria-expanded") !== "true") {
      const zeile = knopf.closest(".hilfe-frage");
      knopf.setAttribute("aria-expanded", String(auf));
      zeile.classList.toggle("offen", auf);
      zeile.querySelector(".hilfe-antwort").inert = !auf;
    }
    el.hilfe.addEventListener("click", (e) => {
      const f = e.target instanceof Element && e.target.closest("[data-hilfe-frage]");
      if (f) { aufklappen(f); return; }
      const k = e.target instanceof Element && e.target.closest("[data-hilfe]");
      if (!k) return;
      if (k.dataset.hilfe === "rundgang") rundgangZeigen();
      if (k.dataset.hilfe === "app") appZeigen();
      if (k.dataset.hilfe === "fragen") app.zumGespraech();
    });

    return {
      rundgangZeigen, rundgangFaellig, hinweisZeichnen, appZeigen, appStand, hilfeZeigen,
      /** Gerät weitergegeben (abgemeldet und alles gelöscht): Der nächsten Person den Rundgang anbieten – nicht aufdrängen. */
      anbieten: () => merken(RUNDGANG, "anbieten"),
    };
  }

  const M = { erstelle, karten, installation, fragen };
  wurzel.PulsEinfuehrung = M;
  if (typeof module === "object" && module.exports) module.exports = M;
})(typeof window !== "undefined" ? window : globalThis);
