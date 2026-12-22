/* Puls Brain – Brücke zum Gespräch: Puls bekommt für jede freie Frage den passenden Kontext aus dem Brain, zeigt die
   Quellen als Chips, sammelt Lücken und stellt im Interview die offenen Fragen. Puls schreibt NIE selbst ins Brain:
   Vorschläge sind Karten, gespeichert wird erst nach Tipp auf „Übernehmen“. Wird nur mit aktivem Brain-Schalter geladen.
   Reine Hilfen (Befehle erkennen, Vorschläge ohne KI): brain-interview.js. */
(function (wurzel, fabrik) {
  wurzel.PulsBrainGespraech = fabrik(wurzel);
})(typeof self !== "undefined" ? self : this, function (W) {
  "use strict";

  const HAKEN = '<span class="haken"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>';

  function erstelle(app, ansicht) {
    const IV = W.PulsBrainInterview;
    const { esc, symbol, toast, chat } = app;
    const brain = () => ansicht.brain;
    const artName = (id) => (W.PulsBrain.ARTEN.find((a) => a.id === id) || { name: id }).name;
    const audit = (faehigkeit) => { const b = brain(); if (b) b.auditSchreiben(faehigkeit); };
    let alterServerGesagt = false;
    // Was der Server von einem Eintrag zu sehen bekam (Kontext der letzten Frage oder die laufende Interview-Frage). Ein
    // Änderungsvorschlag ersetzt den GANZEN Inhalt: Hat der Server nur den gekürzten Anfang gesehen (der Kontext kürzt lange
    // Einträge), ginge mit „Übernehmen“ der Rest verloren. Solche Vorschläge werden deshalb nicht angeboten.
    const gesehen = new Map();
    const ganzGesehen = (k) => gesehen.has(k.id) && gesehen.get(k.id) === String(k.inhalt || "").trim();
    const zuLangText = (k) => `**${k.titel}** ist zu lang, um den Eintrag im Gespräch zu ändern – ich sehe hier nur den Anfang und würde den Rest abschneiden. Öffne ihn im Brain und ändere ihn dort.`;
    const INTERVIEW_MAX = 2000; // so viel vom Inhalt einer offenen Frage geht ans Interview mit

    // ==========================================================
    // 1 Kontext für eine Frage
    // ==========================================================
    /**
     * Kontext für eine Nachricht. Bei „Ändere X: Y“ steht der Eintrag, der zu X passt, vorn – und ist sicher dabei, auch
     * wenn der neue Inhalt Y nach etwas anderem klingt („… samstags geschlossen“ ↔ Öffnungszeiten).
     */
    function kontextMitZiel(b, text, g = null) {
      const befehl = IV.befehlErkennen(text);
      if (!befehl || befehl.art !== "aendern") {
        const vor = befehl ? null : vorfrage(g, text);
        return vor ? b.kontextFuer(`${vor.frage} ${text}`, { dazu: vor.quellen }) : b.kontextFuer(text);
      }
      const k = b.kontextFuer(text);
      const ziel = b.kontextFuer(IV.aendernZiel(befehl.text)).knoten[0];
      if (!ziel) return k;
      const knoten = [ziel, ...k.knoten.filter((n) => n.id !== ziel.id)].slice(0, 8);
      let zeichen = knoten.reduce((n, x) => n + x.titel.length + x.inhalt.length, 0);
      while (knoten.length > 1 && zeichen > 6000) { const weg = knoten.pop(); zeichen -= weg.titel.length + weg.inhalt.length; }
      return { ...k, knoten };
    }

    /**
     * Folgefrage? Eine Nachricht mit höchstens einem Inhaltswort („Und am Samstag?“, „Was kostet das?“, „Und Akupunktur?“)
     * steht nicht für sich: Dann sucht die vorige Frage mit, und die Einträge der vorigen Antwort gehen noch einmal mit –
     * sonst bekäme Puls (mit KI) einen leeren oder unpassenden Kontext und hielte das für „steht nicht im Brain“.
     * Ergebnis: { frage, quellen } oder null.
     */
    function vorfrage(g, text) {
      const liste = g && Array.isArray(g.nachrichten) ? g.nachrichten : [];
      const SU = W.PulsBrainSuche;
      if (!SU || liste.length < 3 || SU.frageWoerter(text).such.length > 1) return null;
      // von hinten: [… vorige Frage, vorige Antwort, diese Frage, (Platz für die Antwort)]
      let i = liste.length - 1;
      while (i >= 0 && !(liste[i].rolle === "nutzer" && String(liste[i].text || "").trim() === String(text).trim())) i -= 1;
      const antwort = i > 0 ? liste[i - 1] : null;
      const frage = i > 1 ? liste[i - 2] : null;
      if (!antwort || antwort.rolle !== "puls" || !frage || frage.rolle !== "nutzer") return null;
      const quellen = (antwort.brainQuellen || []).map((q) => q.id).slice(0, 3);
      // nur nach einer Antwort aus dem Brain (oder einer gemerkten Lücke): Notiz-Fragen und Befehle ziehen nichts nach
      if (!quellen.length && !antwort.luecke) return null;
      return { frage: String(frage.text || "").replace(/\s+/g, " ").trim().slice(0, 300), quellen };
    }

    /** Was Puls für diese Frage aus dem Brain mitbekommt – oder null (Brain nicht bereit, Server kennt es nicht). */
    async function kontext(text, g = chat.gespraech) {
      if (!app.serverKannBrain()) {
        if (!alterServerGesagt) { alterServerGesagt = true; toast("Dieser Server kennt das Brain noch nicht – Puls antwortet aus dem eingebauten Wissen.", { art: "warn", dauer: 7000 }); }
        return null;
      }
      // Gemeinsames Brain: Der Server liest es bei jeder Frage selbst und ganz – nichts mitschicken. Hier nur den eigenen Stand
      // nebenher auffrischen: Quellen und Vorschläge beziehen sich dann auf denselben Stand wie die Antwort.
      if (ansicht.gemeinsam()) { ansicht.auffrischen({ maxAlter: 3000 }); return null; }
      try { await ansicht.bereit(); } catch { return null; }
      const b = brain();
      const k = b ? kontextMitZiel(b, text, g) : null;
      gesehen.clear();
      for (const n of (k && k.knoten) || []) gesehen.set(n.id, String(n.inhalt || "").trim());
      return k;
    }

    // ==========================================================
    // 2 Ereignisse aus dem Antwort-Strom
    // ==========================================================
    /**
     * Dem Brain die Test-Patienten nennen (Kürzel und Namen) – aus der Patientenliste, die das Gespräch schon geladen hat (nur
     * die Liste, keine Notizen). So erkennt es Fragen und Vorschläge zu einem bestimmten Test-Patienten auch dann, wenn die
     * Brain-Ansicht nie geöffnet war. false = die Liste ist (noch) nicht da.
     */
    function kuerzelMelden() {
      const b = brain();
      if (!b || !Array.isArray(chat.patienten)) return false;
      b.kuerzelSetzen(chat.patienten); // Kürzel und Namen, nur für den Abgleich
      return true;
    }
    // Ein Vorschlag mit Patientenbezug wird keine Karte: Stattdessen steht dieser Satz da (je Antwort gemerkt) – und der
    // Begleittext zum Vorschlag („Passt das so? …“) entfällt, solange der Satz dasteht.
    const absage = new WeakMap();
    const patientText = (kuerzel) => `Das gehört in eine Notiz, nicht ins Brain: Es geht um **${kuerzel}**. Ins Brain kommt nur, was für die ganze Praxis gilt – nichts über einzelne Test-Patienten.`;

    /**
     * Gemeinsames Brain: Nennt der Server einen Eintrag, den dieses Gerät noch nicht kennt (eben woanders angelegt), erst
     * nachladen und das Ereignis dann verarbeiten. true = wird nachgeholt.
     */
    function erstNachladen(puls, e, g, ids) {
      const b = brain();
      if (!b || e.nachgeladen || !ansicht.gemeinsam() || ids.every((id) => typeof id !== "string" || b.hol(id))) return false;
      ansicht.auffrischen({ maxAlter: 0 }).then(() => { ereignis(puls, { ...e, nachgeladen: true }, g); app.nachrichtNeuZeichnen(puls); app.gespraechMerken(g); });
      return true;
    }

    /** quellen (mit Knoten), luecke, brain_vorschlag. true = verarbeitet (die Nachricht wird neu gezeichnet). */
    function ereignis(puls, e, g) {
      const b = brain();
      if (e.t === "text" && absage.has(puls) && puls.text === absage.get(puls)) return true;
      if (e.t === "quellen" && Array.isArray(e.knoten)) {
        if (!b) return true;
        if (erstNachladen(puls, e, g, e.knoten)) return true;
        const da = new Set((puls.brainQuellen || []).map((q) => q.id));
        const neu = [];
        for (const id of e.knoten.slice(0, 12)) {
          const k = typeof id === "string" ? b.hol(id) : null;
          if (!k || da.has(k.id)) continue;
          da.add(k.id);
          neu.push({ id: k.id, titel: k.titel, art: k.art });
        }
        if (neu.length) {
          puls.brainQuellen = [...(puls.brainQuellen || []), ...neu];
          b.nutzungZaehlen(neu.map((q) => q.id));
          ansicht.aufleuchten(neu.map((q) => q.id));
          audit("praxisfragen");
        }
        return true;
      }
      if (e.t === "luecke") {
        const frage = String(e.frage || "").replace(/\s+/g, " ").trim().slice(0, 200);
        if (!b || !frage || puls.luecke) return true;
        audit("praxisfragen");
        // Fragen zu einem Test-Patienten gehören nicht ins Brain – dann auch kein Hinweis. Dafür braucht das Brain die Kürzel:
        // die Patientenliste des Gesprächs (lädt notfalls nach – nur sie, keine Notizen). Ohne Liste lieber keine Lücke.
        const bekannt = kuerzelMelden();
        if (bekannt && b.nenntPatienten(frage)) return true;
        puls.luecke = { frage };
        (bekannt ? Promise.resolve(true) : app.patienten().then(kuerzelMelden, () => false)).then((ok) => (ok ? b.lueckeMelden(frage) : null)).then((l) => {
          if (!l) delete puls.luecke; else puls.luecke.id = l.id;
          app.nachrichtNeuZeichnen(puls);
          app.gespraechMerken(g);
        });
        return true;
      }
      if (e.t === "brain_vorschlag" && e.vorschlag && typeof e.vorschlag === "object") {
        const v = e.vorschlag;
        // Was einen bestimmten Test-Patienten betrifft, gehört in eine Notiz: Daraus wird keine Karte – Puls sagt es stattdessen.
        kuerzelMelden();
        const patient = b ? b.nenntPatienten(`${v.titel || ""}\n${v.inhalt || ""}`) : "";
        if (patient) { puls.text = patientText(patient); puls.wartet = false; absage.set(puls, puls.text); return true; }
        const typ = v.typ === "aendern" ? "aendern" : "neu";
        if (typ === "aendern" && erstNachladen(puls, e, g, [String(v.id || "")])) return true;
        const alt = typ === "aendern" && b ? b.hol(String(v.id || "")) : null;
        if (typ === "aendern" && (!alt || alt.geschuetzt)) return true; // Ziel gibt es nicht (mehr) oder ist geschützt: kein Vorschlag
        if (typ === "aendern" && !(v.ganz === true || ganzGesehen(alt))) { puls.brainZuLang = { id: alt.id, titel: alt.titel }; return true; } // sonst schnitte „Übernehmen“ den Rest ab
        const m = g === chat.gespraech && chat.modus && chat.modus.typ === "interview" ? chat.modus : null;
        puls.karten.push({
          typ: "brain-vorschlag", id: app.neueId(), art: typ, knoten: alt ? alt.id : "",
          titel: String(v.titel || (alt ? alt.titel : "")).slice(0, 120), inhalt: String(v.inhalt || "").slice(0, 20000),
          vorher: alt ? { titel: alt.titel, inhalt: alt.inhalt, status: alt.status } : null,
          rev: alt ? alt.rev : undefined, // der Stand, auf dem der Vorschlag aufbaut
          grund: String(v.grund || "vorschlag").slice(0, 30), ohneKi: Boolean(v.ohneKi),
          interview: Boolean(m && alt && m.reihe[m.index] === alt.id),
          // die Antwort auf einen offenen Punkt – auch außerhalb des Interviews („Ändere die Öffnungszeiten: …“)
          klaert: Boolean(alt && alt.status === "zu_klaeren"),
          // die offene Lücke, die damit beantwortet ist – „Übernehmen“ schließt sie mit
          ...(typeof v.luecke === "string" && v.luecke.trim() ? { luecke: v.luecke.trim().slice(0, 200) } : {}),
        });
        puls.wartet = true;
        return true;
      }
      return false;
    }

    // ==========================================================
    // 3 Darstellung im Gespräch
    // ==========================================================
    /** Unter Puls’ Antwort: Quellen aus dem Brain und ein Hinweis auf die Lücke. */
    function nachrichtZusatz(n) {
      const teile = [];
      const q = n.brainQuellen || [];
      if (q.length) {
        const alle = q.map((x) => x.id).join(",");
        teile.push(`<div class="quellen brain-quellen"><span class="augenbraue">Aus dem Brain</span>${q.slice(0, 8).map((x) => `<a class="quelle brain-quelle" href="#/brain/${esc(x.id)}" data-brain-quellen="${esc(alle)}"><span class="brain-punkt" data-art="${esc(x.art)}"></span>${esc(x.titel)}</a>`).join("")}</div>`);
      }
      if (n.brainZuLang && !n.laeuft) {
        teile.push(`<div class="brain-luecke-hinweis">${symbol("info")}<span>Kein Vorschlag: „${esc(n.brainZuLang.titel)}“ ist länger als das, was Puls im Gespräch sieht – beim Übernehmen ginge der Rest verloren.</span><a class="knopf sekundaer klein" href="#/brain/${esc(n.brainZuLang.id)}">${symbol("graph")}Im Brain ändern</a></div>`);
      }
      if (n.luecke && !n.laeuft) {
        teile.push(n.luecke.eingetragen
          ? `<div class="karte-zustand ok">${HAKEN}<span>${n.luecke.beantwortet ? "Die Antwort steht jetzt im Brain." : "Als offene Frage ins Brain eingetragen."}</span> <a class="knopf geist klein" href="#/brain/${esc(n.luecke.eingetragen)}">Ansehen</a></div>`
          : `<div class="brain-luecke-hinweis">${symbol("frage")}<span>Das weiß Puls noch nicht. Kennst du die Antwort? Dann bring sie Puls bei.</span><button class="knopf sekundaer klein" type="button" data-aktion="brain-luecke-eintragen">${symbol("funke")}Jetzt beantworten</button></div>`);
      }
      return teile.join("");
    }

    const interviewLaeuftMit = (id) => Boolean(chat.modus && chat.modus.typ === "interview" && chat.modus.reihe[chat.modus.index] === id);

    function karteHtml(n, k) {
      const b = brain();
      if (k.typ === "brain-interview") {
        const an = !k.erledigt && interviewLaeuftMit(k.knoten);
        if (k.erledigt) return "";
        return `<div class="chip-gruppe" data-karte="${esc(k.id)}">
          <button class="chip" type="button" data-aktion="brain-ueberspringen"${an ? "" : " disabled"}>Überspringen</button>
          <button class="chip" type="button" data-aktion="brain-spaeter"${an ? "" : " disabled"}>Später</button></div>`;
      }
      if (k.typ === "brain-gesundheit") {
        // v2.9: keine Prozent-Ringe und Kennzahlen mehr – der Text darüber sagt in Worten, was zu tun ist
        const g = k.stand || {};
        return `<div class="knopf-reihe links brain-gesundheit-knoepfe" data-karte="${esc(k.id)}">${g.zuKlaeren ? `<button class="knopf primaer klein" type="button" data-aktion="brain-interview-start">${symbol("funke")}Fragen beantworten</button>` : ""}<a class="knopf sekundaer klein" href="#/brain">Zum Brain</a></div>`;
      }
      if (k.typ === "brain-treffer") {
        const liste = (k.treffer || []).map((t) => (b && b.hol(t.id)) || null).filter(Boolean);
        if (!liste.length) return "";
        const alle = liste.map((x) => x.id).join(",");
        return `<article class="karte gespraechs-karte brain-karte" data-karte="${esc(k.id)}"><ul class="brain-zeilen">${liste.map((x) => `<li><a class="brain-zeile" href="#/brain/${esc(x.id)}" data-brain-quellen="${esc(alle)}"><span class="brain-punkt" data-art="${esc(x.art)}" data-status="${esc(x.status)}"></span><span class="brain-zeile-text"><strong>${esc(x.titel)}</strong><span class="stumm">${esc(artName(x.art))}${x.status === "zu_klaeren" ? " · offene Frage" : x.status === "entwurf" ? " · Entwurf" : ""}</span></span>${symbol("rechts", "klein")}</a></li>`).join("")}</ul></article>`;
      }
      if (k.typ !== "brain-vorschlag") return "";
      const neu = k.art === "neu";
      const titel = k.bearbeitung && typeof k.bearbeitung.titel === "string" ? k.bearbeitung.titel : k.titel;
      const inhalt = k.bearbeitung && typeof k.bearbeitung.inhalt === "string" ? k.bearbeitung.inhalt : k.inhalt;
      const kopf = `<header class="karte-kopf"><span class="karte-kachel">${symbol("graph")}</span>
        <div class="karte-kopf-text"><span class="karte-titel">${neu ? "Neuer Eintrag fürs Brain" : "Änderung im Brain"}</span><span class="karte-meta">${esc(k.titel)} · ${k.uebernommen ? "übernommen" : k.verworfen ? "verworfen" : "noch nicht gespeichert"}</span></div></header>`;
      if (k.uebernommen) {
        return `<article class="karte gespraechs-karte brain-karte erledigt mit-streifen" data-karte="${esc(k.id)}">${kopf}
          <div class="karte-zustand ok">${HAKEN}<span>Im Brain gespeichert.${k.lueckeZu ? " Die offene Frage ist damit beantwortet." : ""}</span></div>
          <div class="knopf-reihe links"><a class="knopf sekundaer klein" href="#/brain/${esc(k.uebernommen)}" data-brain-quellen="${esc(k.uebernommen)}">${symbol("graph")}Im Brain ansehen</a></div></article>`;
      }
      if (k.verworfen) return `<article class="karte gespraechs-karte brain-karte erledigt verworfen" data-karte="${esc(k.id)}">${kopf}<div class="karte-zustand">Nicht übernommen.</div></article>`;
      const gesperrt = n.laeuft || k.speichert ? " disabled" : "";
      // nur fürs Auge: Verweise ohne [[…]] (gespeichert wird der Text unverändert – beim Bearbeiten stehen die Klammern da)
      const lesbar = (t) => esc(t).replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1");
      const rumpf = k.bearbeiten
        ? `${neu ? `<label class="feld"><span>Titel</span><input class="eingabefeld" data-brain-feld="titel" maxlength="120" autocomplete="off" value="${esc(titel)}"></label>` : ""}
           <label class="feld"><span>${neu ? "Inhalt" : "Neuer Inhalt"}</span><textarea class="eingabefeld" data-brain-feld="inhalt" rows="5" maxlength="20000">${esc(inhalt)}</textarea></label>`
        : `<div class="brain-vorher-nachher${neu ? " einzeln" : ""}">
            ${neu ? "" : `<div><span class="augenbraue">Vorher</span><div class="brain-diff-alt">${lesbar((k.vorher && k.vorher.inhalt) || "") || "(noch kein Inhalt)"}</div></div>`}
            <div><span class="augenbraue">${neu ? "Inhalt" : "Nachher"}</span><div class="brain-diff-neu">${lesbar(inhalt) || "(leer)"}</div></div>
          </div>`;
      const hinweis = `${k.standNeu ? '<p class="karte-meta brain-stand-neu" role="status">Der Eintrag wurde inzwischen geändert – „Vorher“ zeigt den aktuellen Stand. Bitte prüfe den Vorschlag, bevor du ihn übernimmst.</p>' : ""}${k.ohneKi ? '<p class="karte-meta">Ohne KI formuliert – bitte vor dem Übernehmen anpassen.</p>' : ""}${k.interview || k.klaert ? '<p class="karte-meta brain-klaert">Mit „Übernehmen“ ist die Frage beantwortet.</p>' : ""}${k.luecke ? `<p class="karte-meta brain-schliesst">Beantwortet die Frage „${esc(k.luecke)}“.</p>` : ""}`;
      const knoepfe = k.bearbeiten
        ? `<button class="knopf primaer klein" type="button" data-aktion="brain-uebernehmen"${gesperrt}>${symbol("haken")}Übernehmen</button><button class="knopf leise klein" type="button" data-aktion="brain-abbrechen"${gesperrt}>Abbrechen</button>`
        : `<button class="knopf primaer klein" type="button" data-aktion="brain-uebernehmen"${gesperrt}>${k.speichert ? '<span class="drehen"></span>Speichere …' : `${symbol("haken")}Übernehmen`}</button>
           <button class="knopf sekundaer klein" type="button" data-aktion="brain-bearbeiten"${gesperrt}>${symbol("stift")}Bearbeiten</button>
           ${k.interview ? '<span class="brain-umbruch" aria-hidden="true"></span>' : ""}
           <button class="knopf leise klein" type="button" data-aktion="brain-verwerfen"${gesperrt}>${k.interview ? "Überspringen" : "Verwerfen"}</button>
           ${k.interview ? `<button class="knopf leise klein" type="button" data-aktion="brain-spaeter"${gesperrt}>Später</button>` : ""}`;
      return `<article class="karte gespraechs-karte brain-karte mit-streifen" data-karte="${esc(k.id)}">${kopf}${rumpf}${hinweis}<div class="knopf-reihe links brain-vorschlag-knoepfe${k.interview && !k.bearbeiten ? " paare" : ""}">${knoepfe}</div></article>`;
    }

    // Getipptes in einer Vorschlagskarte gleich merken (ein Neuzeichnen der Nachricht nähme es sonst weg)
    let tippUhr = null;
    app.el.nachrichten.addEventListener("input", (e) => {
      const feld = e.target instanceof Element ? e.target.closest("[data-brain-feld]") : null;
      if (!feld) return;
      const knoten = feld.closest(".nachricht");
      const kk = feld.closest("[data-karte]");
      const n = knoten && chat.nachrichten.find((x) => x.id === knoten.dataset.id);
      const k = n && kk ? (n.karten || []).find((x) => x.id === kk.dataset.karte) : null;
      if (!k) return;
      k.bearbeitung = { ...(k.bearbeitung || {}), [feld.dataset.brainFeld]: feld.value };
      const g = chat.gespraech;
      clearTimeout(tippUhr);
      tippUhr = setTimeout(() => app.gespraechMerken(g), 300);
    });

    // ==========================================================
    // 4 Klicks auf Karten und Hinweise
    // ==========================================================
    async function uebernehmen(n, k, g) {
      const b = brain();
      if (!b || k.speichert || k.uebernommen || k.verworfen) return;
      const titel = String((k.bearbeitung && k.bearbeitung.titel) || k.titel).trim();
      const inhalt = String(k.bearbeitung && typeof k.bearbeitung.inhalt === "string" ? k.bearbeitung.inhalt : k.inhalt).trim();
      k.speichert = true;
      app.nachrichtNeuZeichnen(n);
      let r;
      try {
        if (k.art === "neu") r = await b.anlegen({ art: "praxiswissen", titel, inhalt, tags: [], status: "bestaetigt", quelle: "Gespräch" }, { grund: "vorschlag" });
        else {
          const alt = b.hol(k.knoten);
          // Interview oder Änderung an einem offenen Punkt: er ist damit geklärt – aus der Frage wird bestätigtes
          // Praxiswissen (sonst antwortete Puls weiter „das ist im Brain noch offen“, obwohl die Antwort jetzt dasteht)
          const klaert = k.interview || (k.klaert && alt && alt.status === "zu_klaeren");
          const felder = klaert ? { inhalt, status: "bestaetigt", art: alt && alt.art === "frage" ? "praxiswissen" : alt ? alt.art : "praxiswissen", quelle: k.interview ? "Interview" : "Gespräch" } : { inhalt };
          // nur auf dem Stand, den der Vorschlag kannte: wurde der Eintrag inzwischen geändert (im Brain, in einem anderen
          // Fenster), überschreibt ein alter Vorschlag das nicht stillschweigend
          r = await b.aendern(k.knoten, felder, { grund: k.interview ? "interview" : "vorschlag", ...(Number.isInteger(k.rev) ? { erwartet: k.rev } : {}) });
        }
      } finally {
        k.speichert = false;
      }
      if (!r.ok) {
        const text = r.konflikt ? "Der Eintrag wurde inzwischen geändert – bitte den Vorschlag noch einmal prüfen." : Object.values(r.fehler || { x: "Das hat nicht geklappt." })[0];
        if (r.fehler && (r.fehler.titel || r.fehler.inhalt)) k.bearbeiten = true; // gleich zum Anpassen öffnen
        if (r.konflikt) {
          // „Vorher“ zeigt ab jetzt den neuen Stand; erst ein zweites, bewusstes „Übernehmen“ gilt dann für diesen Stand
          const jetzt = b.hol(k.knoten);
          if (jetzt) { k.vorher = { titel: jetzt.titel, inhalt: jetzt.inhalt, status: jetzt.status }; k.rev = jetzt.rev; k.standNeu = true; delete k.bearbeiten; }
        }
        app.nachrichtNeuZeichnen(n);
        toast(text, { art: "warn", dauer: 6000 });
        return;
      }
      k.uebernommen = r.knoten.id;
      k.titel = r.knoten.titel;
      delete k.bearbeiten;
      delete k.bearbeitung;
      if (k.luecke) {
        const l = await b.lueckeErledigen(k.luecke, r.knoten.id);
        if (l) k.lueckeZu = true;
        // der Hinweis weiter oben („Das steht noch nicht im Brain“) stimmt dann auch nicht mehr
        if (l) for (const x of (g && g.nachrichten) || []) if (x.luecke && !x.luecke.eingetragen && x.luecke.id === l.id) { x.luecke = { ...x.luecke, eingetragen: r.knoten.id, beantwortet: true }; app.nachrichtNeuZeichnen(x); }
      }
      app.nachrichtNeuZeichnen(n);
      app.hakenZeichnen(n, k);
      app.gespraechMerken(g);
      audit(k.interview ? "brain-interview" : k.art === "neu" ? "brain-merken" : "brain-aendern");
      ansicht.aufleuchten([r.knoten.id]);
      if (k.interview) weiter(g, k.knoten);
      else toast("Im Brain gespeichert.", { art: "erfolg", aktion: { text: "Ansehen", tun: () => { location.hash = `#/brain/${r.knoten.id}`; } } });
    }

    async function klick(aktion, n, k, knopf, g) {
      const b = brain();
      if (aktion === "brain-luecke-eintragen") {
        if (!b || !n.luecke || n.luecke.eingetragen) return;
        knopf.disabled = true;
        kuerzelMelden(); // auch eine früher gemerkte Frage zu einem Test-Patienten wird kein Eintrag
        let l = n.luecke.id ? b.luecken({ alle: true }).find((x) => x.id === n.luecke.id) : null;
        if (!l) l = await b.lueckeMelden(n.luecke.frage);
        const r = l ? await b.lueckeEintragen(l.id) : { fehler: { allgemein: "Diese Frage lässt sich nicht eintragen." } };
        if (!r.ok) { knopf.disabled = false; toast(Object.values(r.fehler || { x: "Das hat nicht geklappt." })[0], { art: "warn" }); return; }
        n.luecke.eingetragen = r.knoten.id;
        app.nachrichtNeuZeichnen(n);
        app.gespraechMerken(g);
        interviewStarten({ ab: r.knoten.id }); // v2.9: gleich danach fragen – „Jetzt beantworten“
        return;
      }
      if (aktion === "brain-interview-start") { interviewStarten(); return; }
      if (!k) return;
      if (aktion === "brain-uebernehmen") { uebernehmen(n, k, g); return; }
      if (aktion === "brain-bearbeiten") { k.bearbeiten = true; app.nachrichtNeuZeichnen(n); app.gespraechMerken(g); const f = app.el.nachrichten.querySelector(`[data-karte="${CSS.escape(k.id)}"] [data-brain-feld="inhalt"]`); if (f) f.focus(); return; }
      if (aktion === "brain-abbrechen") { delete k.bearbeiten; delete k.bearbeitung; app.nachrichtNeuZeichnen(n); app.gespraechMerken(g); return; }
      if (aktion === "brain-verwerfen") {
        k.verworfen = true;
        delete k.bearbeiten;
        app.nachrichtNeuZeichnen(n);
        app.gespraechMerken(g);
        if (k.interview) weiter(g, k.knoten);
        return;
      }
      if (aktion === "brain-ueberspringen") {
        k.erledigt = true;
        app.nachrichtNeuZeichnen(n);
        app.gespraechMerken(g);
        weiter(g, k.knoten);
        return;
      }
      if (aktion === "brain-spaeter") {
        if (k.typ === "brain-interview") k.erledigt = true;
        else { k.verworfen = true; delete k.bearbeiten; }
        app.nachrichtNeuZeichnen(n);
        interviewEnde(g, "Alles klar – wir machen später weiter. Die offenen Fragen findest du im Brain unter „Was noch fehlt“.");
      }
    }

    // ==========================================================
    // 5 Brain-Interview: eine offene Frage pro Nachricht
    // ==========================================================
    /** Offene Fragen der Reihe nach stellen. { ab }: mit dieser Frage beginnen (Knopf „Beantworten“ an einer Frage). */
    async function interviewStarten(wahl) {
      const ab = wahl && typeof wahl.ab === "string" ? wahl.ab : "";
      if (chat.laeuft) { toast("Einen Moment – Puls ist noch beschäftigt."); return; }
      app.zumGespraech();
      try { await ansicht.bereit(); } catch { toast("Das Brain ließ sich nicht laden.", { art: "warn" }); return; }
      const b = brain();
      let reihe = IV.reihenfolge(b.eigene());
      if (ab && reihe.includes(ab)) reihe = [ab, ...reihe.filter((id) => id !== ab)];
      if (!reihe.length) { app.modusSetzen(null); app.lokaleAntwort("Im Brain ist gerade nichts offen – alle Punkte sind geklärt."); return; }
      app.modusSetzen({ typ: "interview", reihe, index: 0, gesamt: reihe.length });
      audit("brain-interview");
      frageStellen(chat.gespraech);
      app.eingabeFokus();
    }

    function frageStellen(g) {
      const b = brain();
      const m = g === chat.gespraech && chat.modus && chat.modus.typ === "interview" ? chat.modus : null;
      if (!m || !b) return;
      // schon Geklärtes (z. B. im Brain selbst beantwortet) überspringen
      while (m.index < m.reihe.length) {
        const k = b.hol(m.reihe[m.index]);
        if (k && k.status === "zu_klaeren" && !k.geschuetzt) break;
        m.index += 1;
      }
      if (m.index >= m.reihe.length) {
        const s = b.gesundheit();
        interviewEnde(g, s.zuKlaeren ? "Das war’s fürs Erste – danke!" : "Das waren alle offenen Fragen – danke! Puls kann jetzt mehr davon selbst beantworten.");
        return;
      }
      const k = b.hol(m.reihe[m.index]);
      app.modusSetzen({ ...m }); // Pille zeigt die neue Fragennummer
      app.lokaleAntwort(IV.frageText(k, m.index + 1, m.reihe.length), [{ typ: "brain-interview", id: app.neueId(), knoten: k.id }], g);
    }

    function weiter(g, knotenId) {
      const m = g === chat.gespraech && chat.modus && chat.modus.typ === "interview" ? chat.modus : null;
      if (!m) return;
      if (m.reihe[m.index] === knotenId) m.index += 1;
      frageStellen(g);
    }

    function interviewEnde(g, text) {
      if (g === chat.gespraech && chat.modus && chat.modus.typ === "interview") app.modusSetzen(null);
      if (text) app.lokaleAntwort(text, [], g);
    }

    /**
     * Die Antwort auf die laufende Interview-Frage (getippt oder gesprochen). v2.12: g + nebenher – eine Antwort, die erst
     * später ankam (kein Netz): Sie gehört zu IHRER Frage (m.reihe[m.index]), auch wenn das Interview längst weiter ist.
     */
    function interviewAntwort(text, art, m, { g = chat.gespraech, nebenher = false } = {}) {
      const b = brain();
      const k = b ? b.hol(m.reihe[m.index]) : null;
      const sagen = (t) => app.nutzerNachricht(t, art, g);
      if (!k || k.status !== "zu_klaeren") {
        sagen(text);
        app.lokaleAntwort(`${k ? `Die Frage „${k.titel}“` : "Diese Frage"} ist inzwischen geklärt – ich habe nichts geändert.`, [], g, { brain: true });
        if (!nebenher) frageStellen(g);
        return;
      }
      // die Knöpfe der Frage sind damit erledigt
      for (const n of g.nachrichten) for (const karte of n.karten || []) if (karte.typ === "brain-interview" && karte.knoten === k.id && !karte.erledigt) { karte.erledigt = true; app.nachrichtNeuZeichnen(n); }
      if (String(k.inhalt || "").length > INTERVIEW_MAX) {
        // der Vorschlag ersetzte den ganzen Eintrag – mit nur einem Teil davon ginge der Rest verloren
        sagen(text);
        app.lokaleAntwort(`${zuLangText(k)}${nebenher ? "" : " Ich mache mit der nächsten Frage weiter."}`, [{ typ: "brain-treffer", id: app.neueId(), treffer: [{ id: k.id }] }], g, { brain: true });
        weiter(g, k.id);
        return;
      }
      gesehen.clear();
      gesehen.set(k.id, String(k.inhalt || "").trim());
      if (!app.serverKannBrain()) {
        // Server ohne Brain (z. B. ältere Live-Version): der Vorschlag entsteht hier, ohne KI
        sagen(text);
        const v = IV.vorschlagOhneKi({ knoten: { id: k.id, titel: k.titel, inhalt: k.inhalt }, antwort: text });
        const puls = app.lokaleAntwort("Passt das so? Gespeichert wird erst, wenn du auf „Übernehmen“ tippst.", [], g);
        ereignis(puls, { t: "brain_vorschlag", vorschlag: { ...v, ohneKi: true } }, g);
        puls.wartet = false;
        app.nachrichtNeuZeichnen(puls);
        app.gespraechMerken(g);
        return;
      }
      app.senden({ text, senden: `Antwort auf die offene Frage „${k.titel}“: ${text}`, aktion: { typ: "brain_antwort", knoten: { id: k.id, titel: k.titel, inhalt: String(k.inhalt || "") }, antwort: text.slice(0, 4000) }, art, g, nebenher });
    }
    /** v2.12: Text einer gesprochenen Antwort. Läuft das Interview gerade genau bei dieser Frage, geht es normal weiter – sonst nebenher. */
    function interviewNachreichen(text, art, m, g, { nebenher = false } = {}) {
      const jetzt = g === chat.gespraech && chat.modus && chat.modus.typ === "interview" ? chat.modus : null;
      const gleicheFrage = Boolean(jetzt && jetzt.reihe[jetzt.index] === m.reihe[m.index]);
      interviewAntwort(text, art, gleicheFrage ? jetzt : m, { g, nebenher: nebenher || !gleicheFrage });
    }

    // ==========================================================
    // 6 Befehle, die ohne Server beantwortet werden
    // ==========================================================
    /** true = hier erledigt (Interview-Antwort, „Brain füllen“, Gesundheit, „Was weißt du über …?“). */
    function textAbfangen(text, art, m) {
      if (m && m.typ === "interview") { interviewAntwort(text, art, m); return true; }
      const b = brain();
      const befehl = IV.befehlErkennen(text);
      if (!befehl || !b) return false;
      if (befehl.art === "interview") { app.nutzerNachricht(text, art); interviewStarten(); return true; }
      if (befehl.art === "gesundheit") {
        const s = b.gesundheit();
        app.nutzerNachricht(text, art);
        app.lokaleAntwort(IV.gesundheitText(s), [{ typ: "brain-gesundheit", id: app.neueId(), stand: s }], chat.gespraech, { brain: true });
        audit("brain-gesundheit");
        return true;
      }
      if (befehl.art === "offen") {
        const offen = IV.reihenfolge(b.eigene());
        app.nutzerNachricht(text, art);
        if (!offen.length) app.lokaleAntwort("Im Brain ist gerade nichts offen – alle Punkte sind geklärt.", [], chat.gespraech, { brain: true });
        else {
          const mehr = offen.length > 8 ? ` Hier die ersten acht – alle findest du im Brain unter „Was noch fehlt“.` : "";
          app.lokaleAntwort(`Im Brain ${offen.length === 1 ? "ist noch **ein Punkt** offen" : `sind noch **${offen.length} Punkte** offen`}.${mehr} Sag „Fragen beantworten“, dann frage ich sie der Reihe nach ab.`,
            [{ typ: "brain-treffer", id: app.neueId(), treffer: offen.slice(0, 8).map((id) => ({ id })) }], chat.gespraech, { brain: true });
        }
        audit("brain-gesundheit");
        return true;
      }
      if (befehl.art === "wissen") {
        const treffer = b.suchen(befehl.text, { limit: 6, praefix: false }).filter((t) => { const k = b.hol(t.id); return k && !["patient", "notiz", "bericht"].includes(k.art); });
        app.nutzerNachricht(text, art);
        if (!treffer.length) {
          const puls = app.lokaleAntwort("Dazu steht noch nichts im Brain.", [], chat.gespraech, { brain: true });
          ereignis(puls, { t: "luecke", frage: text }, chat.gespraech);
        } else {
          app.lokaleAntwort(`Dazu ${treffer.length === 1 ? "steht ein Eintrag" : `stehen ${treffer.length} Einträge`} im Brain:`, [{ typ: "brain-treffer", id: app.neueId(), treffer: treffer.map((t) => ({ id: t.id })) }], chat.gespraech, { brain: true });
          ansicht.aufleuchten(treffer.map((t) => t.id));
        }
        audit("brain-suche");
        return true;
      }
      if (befehl.art === "aendern" && app.serverKannBrain() && !ansicht.gemeinsam()) { // gemeinsam: der Server sieht den ganzen Eintrag und sagt selbst, wenn er zu lang ist
        // Ziel ist der beste Treffer zur Bitte. Sieht Puls davon nur den gekürzten Anfang, gibt es keinen Vorschlag.
        const erster = kontextMitZiel(b, text).knoten[0];
        const ziel = erster ? b.hol(erster.id) : null;
        if (ziel && String(ziel.inhalt || "").trim() !== erster.inhalt) {
          app.nutzerNachricht(text, art);
          app.lokaleAntwort(zuLangText(ziel), [{ typ: "brain-treffer", id: app.neueId(), treffer: [{ id: ziel.id }] }], chat.gespraech, { brain: true });
          audit("brain-aendern");
          return true;
        }
      }
      return false; // „Merke dir“ und „Ändere“ gehen an Puls – sie antwortet mit einer Vorschlagskarte
    }

    // ==========================================================
    // 7 Start: der Hinweis auf offene Fragen (v2.9: ohne fünften Chip „Brain füllen“ über der Eingabe – der Weg steht als
    //   große Karte im Brain, und „Fragen beantworten“ versteht Puls auch als Satz)
    // ==========================================================
    const MERKER = () => (app.demo() ? "puls.demo.brain.hinweis" : "puls.brain.hinweis");
    const hinweisWeg = () => { try { return localStorage.getItem(MERKER()) === "1"; } catch { return false; } };
    function startZeichnen() {
      let ort = app.el.willkommen.querySelector("#brain-start");
      if (!ort) {
        ort = document.createElement("div");
        ort.id = "brain-start";
        app.el.willkommen.append(ort);
      }
      const b = brain();
      const offen = b ? b.gesundheit().zuKlaeren : 0;
      app.ersetzen(ort, offen && !hinweisWeg() ? `
        <div class="brain-start-hinweis" role="note">
          <span class="kachel">${symbol("funke")}</span>
          <div class="brain-start-hinweis-text"><strong>Puls hat noch Fragen zu eurer Praxis</strong><span>${offen === 1 ? "Eine Frage ist" : `${offen} Fragen sind`} offen – beantworte sie per Sprache oder Text.</span></div>
          <button class="knopf sekundaer klein" type="button" data-brain-start="interview">Fragen beantworten</button>
          <button class="rund-knopf klein" type="button" data-brain-start="zu" aria-label="Hinweis ausblenden">${symbol("x", "klein")}</button>
        </div>` : "");
    }
    document.addEventListener("click", (e) => {
      const k = e.target instanceof Element ? e.target.closest("[data-brain-start]") : null;
      if (!k || k.disabled) return;
      if (k.dataset.brainStart === "zu") { try { localStorage.setItem(MERKER(), "1"); } catch { /* egal */ } startZeichnen(); app.eingabeFokus(); return; }
      interviewStarten();
    });

    /** Was die Modus-Pille im Interview zeigt. */
    const modusText = (m) => `Fragen beantworten · ${Math.min(m.index + 1, m.reihe.length)} von ${m.reihe.length}`;

    return { kontext, ereignis, nachrichtZusatz, karteHtml, klick, textAbfangen, interviewNachreichen, interviewStarten, startZeichnen, modusText };
  }

  return { erstelle };
});
