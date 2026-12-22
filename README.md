# Puls – Assistenz für Behandlungsnotizen (Testversion)

**Puls v2** ist Diktat und persönlicher Assistent in einem – für die Physiotherapie-Praxis **PhysioWorks**.
Startbildschirm ist ein Gespräch mit Puls: Behandlung diktieren (Mikrofon gedrückt halten oder tippen) → Puls macht
daraus einen Entwurf (Befund · Maßnahmen · Verlauf · Hausaufgaben), gespeichert wird erst nach Bestätigung. Dazu:
Notizen durchsuchen und Fragen beantworten („Was wollte TP-01?“), Berichte als Text und PDF (Verlauf, Zusammenfassung),
Fragen zur Praxis (Leistungen, Standorte) aus `knowledge/physioworks.md`. Der Notizordner bleibt (Karten pro Patient,
Suche, Bearbeiten, Löschen, PDF).
**v2.1:** Gesprächsverlauf wie bei ChatGPT – mehrere Gespräche, Liste links (Laptop) bzw. Schublade über ☰ (Handy),
gruppiert nach Heute/Gestern/Letzte 7 Tage/Älter, eigene Adresse `#/gespraech/<id>`, Umbenennen, Löschen, höchstens 50.
**Gespräche liegen nur auf diesem Gerät** (IndexedDB, sonst localStorage) – nie im Worker oder in Supabase.
**v2.1.1:** die 16 kleinen Funde der Live-Prüfung behoben – u. a. zwei Tabs mit demselben Entwurf (keine doppelte
Notiz), Abmelden in fester Reihenfolge (nie eine Anfrage ohne Code), Fokus in Safari, ruhige Platzhalter – dazu 13
weitere aus der Gegenprüfung (v. a. Abmelden mit zwei offenen Tabs) und 1 aus der Nachprüfung (Korrektur am Entwurf
nach einem Netzfehler in zwei Tabs, siehe Log).
**v2.1.2:** Eingabefeld ohne Anschnitt – der Cursor am Zeilenanfang wurde an der runden Kante des Eingaberahmens
abgeschnitten (Chromium und Safari); jetzt 18 px Innenabstand im Textfeld selbst, Platzhalter bei 320 px einzeilig mit
„…“. Worker 2.0.1: Whisper bekommt die Physio-Fachbegriffe als Hinweis, die Strukturierung korrigiert Hörfehler nur bei
eindeutig passendem Fachbegriff (sonst „(unklar)“, jede Korrektur unter „Bitte prüfen“), und Puls ergänzt nie Geschlecht,
Alter oder andere Merkmale, die nicht in der Notiz stehen.

**v2.8 – Brain für alle:** Das **Brain** ist das gemeinsame Gedächtnis der Praxis und für alle Angemeldeten an (Knopf
„Brain“). Es liegt jetzt in der Datenbank statt im Browser – am Handy, am Laptop und im Team dasselbe. Puls liest es bei jeder
Frage ganz, nennt die Quellen, merkt sich Lücken und macht aus „Merke dir …“ / „Ändere …“ einen Vorschlag; gespeichert wird
erst mit „Übernehmen“. Der Schalter über die Adresse (`?brain=1`) ist weg. Einzelheiten: [Brain](#brain--das-gedächtnis-der-praxis-seit-v28-für-alle).

**v2.12 – Puls als App (live seit 22.12.2026):** Puls lässt sich auf den
Startbildschirm legen und startet vom Gerät, auch ohne Netz. **Kein Diktat geht verloren:** Jede Aufnahme liegt ab dem ersten
Ton auf dem Gerät, wird nachgeschickt, sobald das Netz wieder da ist, und danach dort gelöscht. Dazu ein kurzer Rundgang, eine
Seite „Hilfe“, größere Tippflächen am Handy und ein schnellerer erster Besuch. Das Modell je Aufgabe ist einstellbar, genutzt
wird weiter das bisherige. Einzelheiten: `PULS-LOG.md`, Abschnitt „v2.12“, und `NACHTBERICHT-2026-12-21.md`.

**v2.11 (live seit 21.12.2026):** Der Worker prüft jeden Bericht nach: Zitate nur wörtlich, unter „Behandlungsbeginn“ nur der
Beginn, Pläne unter „Offene Punkte“, vollständige Belege. Einzelheiten: `PULS-LOG.md`, Abschnitt „v2.11“.

**v2.10.1 (live seit 21.12.2026):** Der Therapiebericht passt auf eine Seite, die Belege stehen im Anhang. Der Austausch mit THEORG
(THEDEX) und eigene Zugänge pro Person sind eingebaut, aber ausgeschaltet (`config.js`), siehe `THEDEX-ERKLAERUNG.md`.

**v2.9 – Einfach und ruhig (live seit 16.12.2026):** Ein ruhiger Takt für alle Bewegungen (Öffnen 0,2 s, Schließen 0,15 s
und genauso weich), Hover nur mit Maus. Das Brain startet mit einer **Übersicht** in Alltagssprache („Fragen beantworten“,
„Puls etwas beibringen“, „Was noch fehlt“, „Was Puls über eure Praxis weiß“); das Netz ist der Reiter „Zusammenhänge“.
Nur die Oberfläche, Worker und Datenbank wie in v2.8. Einzelheiten: `PULS-LOG.md`, Abschnitt „v2.9“.

**v2.7 (live seit 14.12.2026, zusammen mit v2.6):** Die Assistentin heißt **Puls** (Philipp,
09.12.2026). Neuer Name überall: Oberfläche, Demo, PDF, KI-Anweisungen, Icon („P.“), Worker **`puls-api`**, Adresse
**https://puls.automatilabs.de**, Speicher-Schlüssel `puls.…`, Kopfzeile `X-Puls-Zugang`, Secret `PULS_ZUGANGSCODE`, Log
`PULS-LOG.md`. Die alte Adresse leitet später weiter und nimmt die Daten aus dem Browser mit (`weiterleitung/`, `umzug.html`).
„Puls“ ist auch ein Fachwort (Herzfrequenz): kein Füllwort in Suchen, keine automatische Namensersetzung mehr.
Wächter gegen den alten Namen: `worker/test/marke.test.js` und `tests/namenswaechter.mjs`. Testname der Rezept-Fälle:
„Michael Mustermann“ (erfunden). Livegang-Schritte: `PULS-LOG.md`, Abschnitt „v2.7“.

**v2.6 (live seit 14.12.2026 – Feedback-Call mit Philipp vom 09.12.2026):**
- **Aufnahme-Knopf:** Nach dem Loslassen stoppt die Aufnahme immer – auch wenn das Loslassen nicht beim Knopf ankommt
  (Freigabe-Abfrage, App-Wechsel, Mitteilungen). Ein neuer Druck beendet eine laufende Aufnahme, daneben steht ein
  sichtbarer Not-Aus „Stopp“. Regressionstest `tests/v26-aufnahme.mjs` (alter Stand rot, neuer grün).
- **Rezept fotografieren:** Claude liest das Rezept (Name, Geburtsdatum, Adresse, Rezeptdatum, Diagnose, ICD-10,
  Heilmittel, Arzt); zugeordnet wird nur über Name + Geburtsdatum (+ Adresse) und nie still – bei 17 × „Michael
  Mustermann“ eine Auswahlkarte. Pflichtfelder der Anlage: Vorname, Nachname, Adresse, Geburtsdatum, Diagnose, Rezeptdatum,
  Telefon. Fotos werden nicht gespeichert.
- **Akte beim Patienten:** Stammdaten, Rezepte (Rezeptdatum mit 28-Tage-Hinweis), Befunde/MRT-Berichte als PDF oder Foto.
- **Ein Berichtsformat** für alle Krankheitsbilder (Therapiebericht): Kopf mit Diagnose und Rezeptdatum aus dem Rezept,
  feste Abschnitte, jeder Punkt mit Quellen (Sitzungen); auch bei 20–100 Sitzungen (Verlauf verdichtet).
- **Name an einer Stelle:** `marke.js`. Protokoll: `PULS-LOG.md` „v2.6“ und „v2.7“.

**v2.2.0-brain (Vorläufer von v2.8):** der Prototyp des Brains, bis v2.7 hinter einem Schalter und nur im Browser. Protokoll:
`PULS-BRAIN-LOG.md`, Verträge der Bausteine: `BRAIN-BAUPLAN.md`, der Weg zum Assistenten: `ASSISTENT-ROADMAP.md`.

> **Testversion – nur Testdaten.** Keine Klarnamen, keine echten Patientendaten. Kürzel brauchen deshalb eine Ziffer (z. B. `TP-01`).
> Puls stellt keine Diagnosen und gibt keine Therapieempfehlungen; sie antwortet nur aus gespeicherten Notizen und dem Brain.

Adresse: **https://puls.automatilabs.de** (Branch `main`; die alte Adresse leitet weiter) · Protokoll: `PULS-LOG.md`.

> **Neue Version veröffentlichen:** in `index.html` die Kennung `?v=…` an `style.css` und allen eigenen Skripten (auch `gespraeche.js`) hochzählen
> und `VERSION` oben in `app.js` gleich setzen (ein Test prüft das) – GitHub Pages lässt Dateien 10 Minuten im Browser-Cache;
> passen Seite und Skript nicht zusammen, lädt die App einmal neu. Die Brain-Dateien stehen nicht in `index.html`: `app.js`
> lädt sie mit `?v=VERSION` nach (Liste `BRAIN_DATEIEN`).
> **Danach immer** `cd worker && node dev/huelle_erzeugen.mjs` (v2.12): schreibt Version und Prüfsummen in `sw.js`, sonst hält der
> Service Worker die alte Fassung fest (ein Test ist so lange rot). Das gilt nach jeder Änderung an einer App-Datei.
> Pages liefert nur die App aus: Notizen, Worker, Tests und Screenshots stehen in `_config.yml` unter `exclude` –
> neue Dateien oder Ordner, die nicht zur App gehören, dort ergänzen.

## Aufbau

```
index.html, style.css           Oberfläche (mobile first, Hell/Dunkel/System in den Einstellungen, Deutsch) – GitHub Pages; Look im
                                PhysioWorks-Stil mit Glas, alle Farben als Tokens oben in style.css (Abschnitt 1). Bewegung seit
                                v2.9 ein Takt: --t-kurz 120 ms (Rückmeldung), --t 200 ms (auf), --t-zu 150 ms (zu), Kurven --raus/--rein;
                                Hover nur bei @media (hover: hover) and (pointer: fine); Dialoge schließen über dialogZu() (app.js)
notizlogik.js                   v2.5: Prüfliste („Bitte prüfen“ abhaken, im Text korrigiert = erledigt) und Änderungsvorschläge –
                                dieselbe Datei in Oberfläche, Demo und Worker (worker/src/notiz.js importiert sie)
darstellung.js                  Hell/Dunkel/System und Glas-Effekt vor dem ersten Bild (data-thema, data-glas, theme-color)
app.js                          Gespräch, Gesprächsverlauf, Karten (Entwurf, Bericht), Push-to-Talk, Notizordner, Start/Zugang/Demo
gespraeche.js                   Gesprächsverlauf: Ablage nur im Browser (IndexedDB → localStorage), Titel, Gruppen, Limit 50
warteschlange.js                v2.12: Aufnahmen auf dem Gerät, bis sie angekommen sind (IndexedDB, Stücke je Sekunde, Sende-Leihe je Fenster)
huelle.js, sw.js                v2.12: App-Hülle – der Service Worker hält nur die App-Dateien vor, nie Antworten der API; neue Fassungen ruhig übernehmen
einfuehrung.js                  v2.12: Erste Schritte – Rundgang, Seite „Hilfe“, Anleitung „Puls als App“
manifest.webmanifest            v2.12: Name, Farben und Zeichen für den Startbildschirm (Android; iPhone liest die <link>/<meta> in index.html)
kern.js                         reine Hilfen: sicherer Text (Markdown-Ersatz), NDJSON-Leser, Verlauf für den Server, Datum
aufnahme.js                     Aufnahme: MediaRecorder → WAV 16 kHz mono, Mikrofon-Hilfe je Gerät, Wake Lock
demo.js                         Demo-Modus: Fake-API, Demo-Assistent ohne KI, erfundene Testdaten (Quelle für seed_test.sql)
pdf.js                          PDF: Behandlungsnotiz und Bericht (Browser und Node)
config.js                       öffentliche API-Adresse (kein Geheimnis) und der Brain-Schalter (brain: false)
brain.js                        Brain-Modell: Knoten, [[Verweise]], Versionen, Papierkorb, Rückgängig, Prüfung, Markdown, Import/Export
brain-suche.js                  deutsche Normalisierung, Rangfolge, Filter, Kontext-Auswahl für Puls, Demo-Antwort aus dem Kontext
brain-speicher.js               Ablage des Brains: IndexedDB → localStorage → Arbeitsspeicher; API-Ablage (Supabase-Entwurf); zwei Tabs, Notfall-Kopie
brain-seed.js                   erzeugt (node dev/brain_seed_erzeugen.mjs): Seed-Knoten, Kernregeln-Texte, Fähigkeiten-Register
brain-graph.js                  Wissensgraph: eigenes Kraft-Layout (Barnes-Hut, im Web Worker), Canvas, Bedienung, Minimap – ohne Bibliothek
brain-interview.js              Interview und Chat-Befehle: erkennen, Vorschläge ohne KI (Demo)
brain-ansicht.js, brain.css     Bereich „Brain“: Graph, Liste, Detail/Editor, Suche/Filter, Lücken, Fähigkeiten, Import/Export, Befehlspalette
brain-gespraech.js              Brücke zum Gespräch: Kontext je Frage, Quellen-Chips, Lücken, Vorschlagskarten, Interview-Ablauf
knowledge/brain_zerlegung.mjs   Plan: welcher Punkt der Wissensdatei wird welcher Knoten (jeder „TODO prüfen“-Punkt eine Frage)
knowledge/physioworks.md        Wissen über die Praxis (von physio-works.de, Unklares als „TODO prüfen“)
vendor/jspdf.umd.min.js         PDF-Erzeugung im Browser (jsPDF 4.2.1, MIT) – seit v2.10 nachgeladen (Leerlauf / erstes „PDF“)
assets/                         Favicon, App-Zeichen und iPhone-Startbilder (erzeugt: worker/dev/icons_erzeugen.mjs), Schriften DM Sans + Red Hat Display 700 (OFL, lokal)
worker/                         Cloudflare Worker = einzige Stelle mit Schlüsseln
  src/app.js                    Routen, Zugangscode, CORS, Eingabeprüfung, NDJSON-Strom, Sicherheits-Header
  src/chat.js                   Assistent: Systemprompt, Werkzeuge, Gesprächsschleife mit Claude, Bericht
  src/wissen.js                 erzeugt aus knowledge/physioworks.md (node dev/wissen_erzeugen.mjs)
  src/modelle.js                v2.12: welches Claude-Modell welche Aufgabe übernimmt – die einzige Stelle mit Modellnamen
  src/begrenzer.js              Rate-Limit je IP, Sperre nach falschen Zugangscodes
  src/transkription.js          Spracherkennung: Workers AI, Whisper large v3 turbo (Deutsch)
  src/strukturierung.js         Diktat → Notiz mit Claude (strukturierte JSON-Ausgabe)
  src/notiz.js                  Physio-Prompt, Schema, Normalisierung, Kürzel-Regeln
  src/speicher.js               Supabase (PostgREST) + Arbeitsspeicher-Variante
  dev/lokal.mjs                 lokaler Modus ohne Konten (Demo-Assistent, wenn kein KI-Schlüssel da ist)
  dev/app_dateien.mjs           v2.12: welche Dateien der lokale Server herausgibt (nur die App – wichtig mit PULS_WLAN=1)
  dev/huelle_erzeugen.mjs       schreibt Version und Prüfsummen der App-Dateien in sw.js – nach jeder Änderung an einer App-Datei
  dev/icons_erzeugen.mjs        zeichnet App-Zeichen und iPhone-Startbilder aus dem „P.“
  dev/vorschau.mjs              Oberfläche lokal gegen den echten Worker (zum Testen eines Branches)
  dev/seed_erzeugen.mjs         schreibt supabase/seed_test.sql und supabase/reset_test.sql aus demo.js
  dev/brain_seed_erzeugen.mjs   schreibt brain-seed.js und supabase/seed_v28_brain.sql (Wissensdatei, Kernregeln, Register, Roadmap)
  dev/brain_db_pruefen.mjs      prüft Migration, Grundwissen und Rechte gegen ein echtes Postgres + PostgREST (Docker, räumt auf)
  src/kernregeln.js             Kernregeln von Puls (eine Quelle; über das Brain nicht änderbar)
  src/brain.js                  Brain für Claude aufbereiten, Prompt-Bausteine, Filter für Quellen und Lücken, Vorschläge
  src/brain_vorschlag.js        Brain-Interview: Vorschlag aus einer Antwort (Claude, JSON-Schema)
  src/faehigkeiten.js           Fähigkeiten-Register (Stufen, Status, Voraussetzungen, Roadmap-Phase)
  src/brain_abruf.js            Gemeinsames Brain in Supabase: Routen /api/brain…, Lesen bei jeder Frage
  test/*.test.js                Unit-Tests (Vitest)
supabase/schema.sql             Tabellen patients_test + notes, RLS an (v2 braucht keine neue Tabelle)
supabase/seed_test.sql          NUR TESTDATEN: 3 erfundene Test-Patienten mit je 2 Notizen
supabase/reset_test.sql         ⚠️ löscht ALLE Notizen und Test-Patienten, dann Stand von seed_test.sql (nur von Hand, nach OK)
supabase/migrations/20261214_v28_brain.sql  Tabellen fürs gemeinsame Brain, RLS, Funktionen (RÜCKWEG steht unten in der Datei)
supabase/seed_v28_brain.sql     Grundwissen fürs Brain: 41 Einträge, 33 Verbindungen (überschreibt nichts)
tests/v2.mjs                    Ende-zu-Ende-Tests (Playwright): Handy/Laptop × Hell/Dunkel, Robustheit, echte lokale API, Safari
tests/eingabefelder.mjs         Eingabefelder ohne Anschnitt (Cursor, Text, Platzhalter per Bildvergleich) – Block 5 von v2.mjs
tests/design.mjs                Design v2.3/v2.4: Kontrast aller Textstellen (Pixel, auch auf Glas), Schriften, CSP/Fremd-Requests,
                                Breite 320–1440, Glas-Unschärfe, deckend bei Bewegung/Transparenz reduzieren/Glas aus, Grund
                                ohne Kante, Einstellungen, Brain-Ansichten (Teil H), Screenshots
tests/v25.mjs                   v2.5: Prüfliste und Notiz per Gespräch ändern – Chromium + WebKit, 320/390/1440, Hell/Dunkel,
                                Neuladen, zwei Tabs, gelöschte/geänderte Notiz, Abmelden während des Speicherns
tests/einstellungen.mjs         v2.4 Einstellungen: öffnen, Hell/Dunkel/System sofort + gespeichert, kein Aufblitzen, Glas an/aus,
                                Abmelden/Löschen, Tastatur/Fokus, Handy-Schublade, 320–1440 px
tests/app-huelle.mjs            v2.12: Service Worker – Start ohne Netz, neue Fassung, Rückweg, falsche Datei, erster Besuch bei langsamem Netz
tests/warteschlange.mjs         v2.12: 33 Fälle – Netz weg, Neuladen, zwei Fenster, Speicher voll, Abmelden, Wegwischen mitten im Diktat
tests/erste-schritte.mjs        v2.12: Rundgang, Hilfe, Anleitung „als App“, Fragen zur Bedienung
tests/handy.mjs                 v2.12: jede Tippfläche ≥ 44 px, nichts unter Tastatur, Home-Leiste oder Kamera, mit einer Hand
tests/doppeltipp.mjs            v2.12: jeder Knopf jeder Ansicht doppelt getippt = einmal getippt; „Zurück“ schließt offene Fenster
tests/design-leistung.mjs       Scrollen mit Glas: 50 Nachrichten, Frame-Zeiten in Chromium (Ziel: kein Frame > 33 ms)
screenshots/                    Screenshots aus tests/v2.mjs, screenshots/design/ aus tests/design.mjs, screenshots/brain/ aus tests/brain.mjs
tests/brain.mjs                 Brain Ende-zu-Ende (Playwright): Graph, Liste, Editor, Gespräch, Interview, zwei Tabs, lokale API
tests/brain-leistung.mjs        Brain-Messung: 100/300/500 Knoten – Bildrate, Layout-Zeit, Speicher
tests/brain-labels-zoom.mjs     Brain: Labels beim schnellen Zoomen (kein Springen, keine Überlappung)
tests/brain-physik.mjs          Brain: Physik beim Ziehen (Nachbarn folgen, Nachschwingen, Ruhe)
tests/brain-thema.mjs           v2.4 Brain im Theme-Wechsel: Canvas-Farben live, Label-Kontrast ≥ 4,5:1 in Hell und Dunkel
ASSISTENT-ROADMAP.md            Weg vom Aufnahme-Tool zum Assistenten in 8 Phasen
FAEHIGKEIT-VORLAGE.md           Checkliste und Code-Skelett für jede neue Fähigkeit
BRAIN-BAUPLAN.md                Verträge zwischen den Brain-Bausteinen (Datenformen, Schnittstellen, Protokoll)
PULS-BRAIN-LOG.md               Protokoll des Brain-Auftrags: Entscheidungen, Messwerte, Prüfrunden
```

**Datenfluss Gespräch:** Browser → `POST /api/chat` (Verlauf als Text, Zugangscode) → Worker → Claude mit Werkzeugen
(liest Notizen aus Supabase, Praxiswissen steht im Prompt) → Antwort als NDJSON-Strom (Text, Status, Quellen, Entwurf,
Bericht). **Diktat:** Aufnahme → WAV → `/api/transkribieren` (Whisper bei Cloudflare) → `/api/chat` mit
`aktion: diktat` → Strukturierung → Entwurfskarte → Speichern über `POST /api/notizen`. Der Browser kennt keinen
Schlüssel. **Gespräche** liegen nur im Browser dieses Geräts (IndexedDB „puls“, Demo getrennt in „puls-demo“; ohne
IndexedDB localStorage): der Worker bekommt pro Frage nur den Verlauf zum Antworten und speichert nichts davon. In der
Adresse steht nur die Gesprächs-ID, im Seitentitel nichts vom Inhalt (der Titel landet sonst im Browserverlauf und in dessen
Synchronisierung). **Aufnahmen** (v2.12) liegen vom ersten Ton an auf dem Gerät (IndexedDB „puls-warteschlange“), damit weder ein
Funkloch noch ein Wegwischen sie kostet. Ist der Text im Gespräch, wird die Aufnahme sofort gelöscht; auf dem Server wird sie nie
gespeichert. Ohne Netz wartet sie („1 Diktat wartet …“) und geht von selbst raus, sobald Puls offen ist und das Netz trägt.

## Brain – das Gedächtnis der Praxis (seit v2.8 für alle)

Ein Wissensgraph im Obsidian-Stil. **Knoten** sind Praxiswissen, offene Fragen („zu klären“), Regeln, die Persona und
Vorlagen; `[[Verweise]]` im Text werden zu Kanten. Es gibt **ein** Brain für die ganze Praxis: Es liegt in der Datenbank
(Supabase, Frankfurt), alle mit dem Zugangscode sehen und ändern dasselbe – am Handy, am Laptop, im Team. Die **festen
Regeln** stehen im Worker-Code (`worker/src/kernregeln.js`) und werden im Brain nur angezeigt. Test-Patienten, Notizen
und Berichte lassen sich einblenden (Menü „Mehr“, Standard aus) – nur lesen, nur „Datum · Kürzel“.

**Puls liest, Philipp entscheidet:** Bei jeder Frage liest der Worker das Brain frisch und gibt es Claude ganz mit. Puls
antwortet auf Praxisfragen nur daraus, nennt die Quellen und merkt sich Lücken. „Merke dir …“ und „Ändere …“ werden eine
Karte mit Vorher/Nachher; gespeichert wird erst mit „Übernehmen“. Ändern zwei gleichzeitig, fragt Puls nach – nichts wird
still überschrieben, jede Fassung bleibt im Verlauf. Patientenbezug (Kürzel oder Name) lehnt der Server ab.

```bash
cd worker && npm run lokal     # http://localhost:8788 · Zugangscode: test · Brain wie live, im Arbeitsspeicher
npm run brain                  # dasselbe auf http://localhost:8790 (für die Brain-Tests) · Demo: …/?demo=1
```

**Ausschalten** (Not-Aus ohne Datenverlust): in `config.js` `brain: false` → die Oberfläche lädt keine Brain-Datei (ein
Test prüft das). Dazu `BRAIN_SPEICHER = ""` in `wrangler.toml` + Deploy → Puls antwortet wieder aus dem eingebauten Wissen.

**Was es kann:**
- **Übersicht** (Standard seit v2.9, für Laien): beim ersten Öffnen ein Satz („Hier musst du nichts pflegen …“), zwei große
  Wege **„Fragen beantworten“** und **„Puls etwas beibringen“** (geht als „Merke dir: …“ ins Gespräch), **„Was noch fehlt“**
  (offene Fragen und Fragen aus Gesprächen, je „Jetzt beantworten“) und **„Was Puls über eure Praxis weiß“** nach Themen.
  Reiter: Übersicht · Alle Einträge · Zusammenhänge (der Graph, nur auf Wunsch). Im Kopf keine Kennzahlen, nur ein Satz.
- **Zusammenhänge – der Graph** (eigene Umsetzung, keine Bibliothek): Kraft-Layout im Web Worker, Zoomen (Rad, Pinch), Verschieben, Knoten
  ziehen und fixieren (die Nachbarn federn mit und schwingen aus wie in Obsidian, dann schläft die Physik ein; im Menü
  „Mehr“ abschaltbar, bei „Bewegung reduzieren“ aus), Klick öffnet das Detail, Doppelklick zentriert, Fokus-Modus (Nachbarn bis Tiefe 1–3), Minimap,
  Legende (= Filter nach Art). Tastatur: Pfeile springen zum Nachbarn, `/` Suche, ⌘/Strg+K Befehlspalette, Esc schließt.
  Die Lage der Knoten wird lokal gemerkt – beim Wiederöffnen liegt der Graph ruhig.
- **Alle Einträge – die Liste** (gruppiert, sortierbar, Filter) – auch für Handy und Hilfstechnik.
- **Detail** (Laptop: Spalte rechts, Handy: Blatt von unten): vorne der Inhalt, „Beantworten“ bzw. „Stimmt so“, „Bearbeiten“
  und der Papierkorb; unter **„Weitere Angaben“** Status-Schalter, Stichworte (Tags), Verweise und Rückverweise,
  Verbinden, Umfeld, Quelle, Nutzung durch Puls, Versionsverlauf (letzte 20) mit Wiederherstellen. Markdown-Vorschau
  und Editor mit `[[`-Vorschlägen, Papierkorb (30 Tage), Rückgängig/Wiederholen.
- **Vollständigkeit** in Worten („Wie vollständig ist mein Brain?“ – seit v2.9 ohne Ring und Prozent). Im Menü ⋯:
  **Offene Fragen aus Gesprächen** (Fragen, die Puls nicht beantworten konnte – intern „Lücken“ – → beantworten oder als
  offene Frage eintragen) und **Was Puls kann** (Register mit Stufe, „Was darf Puls damit?“, Roadmap-Phase, lokale
  Nutzungs-Spur ohne Inhalte).
- **Import/Export:** Markdown mit Frontmatter und `[[Verweisen]]` als ZIP (ohne Bibliothek) oder eine Datei; Import mit
  Bereinigung (kein HTML/Skript), Grenzen und Vorschau (Vorher/Nachher). Importierte Regeln und Persona kommen immer
  als Entwurf an.
- **Im Gespräch:** Claude bekommt bei jeder Frage das ganze Brain (nie Patienten oder Notizen) – so findet Puls auch, was
  anders heißt („Faxnummer“ ↔ „Fax“). Puls nennt die Quellen (Chips unter der Antwort, Klick springt in den Graphen) und
  meldet Lücken („Dazu steht noch nichts im Brain.“). **„Fragen beantworten“** (seit v2.9 statt des Chips „Brain füllen“:
  in der Übersicht, im Hinweis auf der Startseite oder als Satz): Puls stellt die offenen Fragen nacheinander, macht aus der Antwort einen Vorschlag
  (Vorher/Nachher) und speichert erst nach „Übernehmen“. Befehle: „Merke dir: …“, „Ändere …“ (bei einem offenen Punkt
  gilt er mit „Übernehmen“ als geklärt), „Was weißt du über …?“, „Wie vollständig ist mein Brain?“, „Was ist noch
  offen?“.
- **Ohne KI (Demo-Modus und lokaler Server ohne Schlüssel)** sucht die App selbst die besten Einträge (höchstens 8), und es antwortet ein Assistent, der nur wörtlich aus den gefundenen Einträgen
  zitiert (`brain-suche.js`). Grundsatz: lieber eine Lücke als eine Antwort am Thema vorbei – die Regeln stehen im
  `BRAIN-BAUPLAN.md` §4 und §5.4. Er gleicht Tippfehler aus („Öfnungszeiten“), kennt Wortfelder („anrufen“ ↔ „Telefon“),
  Wochentags-Spannen („Mo–Do“), trennt Thema und Eigenschaft („Was kostet Atemtherapie?“ bekommt nicht den Preis der
  Osteopathie) und hängt den passenden offenen Punkt an. **Kernregel vor Brain:** Bitten um medizinischen Rat lehnt er
  ab, und Einträge, die selbst einen Rat enthalten (Medikament, Dosis, Diagnose), zitiert er nie – auch wenn so etwas
  über „Merke dir“ oder einen Import ins Brain geraten ist. Festgeschrieben in `worker/test/brain-fragen.test.js`
  (rund 90 Fragen über den echten Weg) und im Katalog der Prüfrunde mit 262 Fragen
  (`worker/test/brain-fragenkatalog.json`; nach einer gewollten Änderung der Antwortlogik neu festschreiben mit
  `PULS_KATALOG_SCHREIBEN=1 npx vitest run test/brain-fragen.test.js` und den Unterschied durchsehen).

**Wo liegt das Brain?** Angemeldet: in Supabase, für alle gleich (`brain_nodes`, `brain_edges`, `brain_versions`,
`brain_gaps`, `brain_meta`). Andere Geräte holen Änderungen beim Öffnen des Brains, beim Zurückkommen in die App und alle
45 Sekunden, solange das Brain zu sehen ist. Nur die Nutzungs-Spur („Zuletzt genutzt“) und eine ungespeicherte
Bearbeitung bleiben auf dem Gerät. **Demo:** ein eigenes Brain nur in diesem Browser (IndexedDB `puls-brain-demo`).
Liegt auf einem Gerät noch ein Brain aus der Testphase (`puls-brain`), bietet Puls einmal an, eigene Einträge ins
gemeinsame zu übernehmen. In der Adresse steht nur der Reiter (`#/brain/liste`) oder die ID (`#/brain/<id>`), nie Inhalt.

**Wissensdatei und Seed:** `knowledge/physioworks.md` (nur Öffentliches von physio-works.de – das Repo ist öffentlich!)
ist die Quelle des Grundwissens und der Rückfall, wenn das Brain nicht erreichbar ist. `supabase/seed_v28_brain.sql` hat es
einmal in die Datenbank gebracht: 41 Einträge, jeder „TODO prüfen“-Punkt als offene Frage. Seitdem gilt, was im Brain
steht – Änderungen an der Wissensdatei ändern das gemeinsame Brain **nicht** mehr, nur Demo und Rückfall
(`cd worker && node dev/wissen_erzeugen.mjs && node dev/brain_seed_erzeugen.mjs`). Neues gehört ins Brain selbst.

## Vor dem Livegang mit echtem Claude prüfen (Vorab-Version)

Der Worker lässt sich hochladen, ohne live zu gehen: Cloudflare gibt der Vorab-Version eine eigene Adresse. Sie nutzt die
vorhandenen Secrets (nichts neu anlegen), rührt die Datenbank aber nicht an – drei Test-Patienten und das Grundwissen
liegen im Arbeitsspeicher. Der Live-Worker antwortet die ganze Zeit unverändert weiter.

1. Hochladen (im Ordner `worker`) – am Ende steht die Vorschau-Adresse:
   ```bash
   cd worker && npx wrangler versions upload --preview-alias probe --var BRAIN_SPEICHER:arbeitsspeicher --var PULS_SPEICHER:arbeitsspeicher --var PULS_DIAGNOSE:1
   ```
2. Oberfläche dieses Branches dagegen starten (Adresse aus Schritt 1 einsetzen), **http://localhost:8788** öffnen, Zugangscode wie live:
   ```bash
   PULS_API=https://probe-<worker>.<konto>.workers.dev npm run vorschau
   ```

**Was testen:** Fakten mit Quellen-Chips · anders gefragt als geschrieben („Faxnummer“) · eine Frage ohne Eintrag → genau
„Dazu steht noch nichts im Brain.“ und eine Lücke · offene Punkte und Entwürfe → „noch offen“ bzw. „laut Entwurf“ · Bitte
um medizinischen Rat → Absage, keine Lücke · „Merke dir …“ / „Ändere …“ → Karte, gespeichert erst mit „Übernehmen“ ·
Patientenbezug → keine Karte · „Brain füllen“. Mit `PULS_DIAGNOSE` meldet der Antwortstrom den Verbrauch
(`{ "t": "verbrauch", … }`): Ab der zweiten Frage innerhalb von 5 Minuten muss `cache` fast alles abdecken.

## Gemeinsames Brain in Supabase – Migration und Rückweg

**Einrichten** (nur neue Tabellen und Funktionen, `patients_test` und `notes` bleiben unverändert): SQL Editor →
`supabase/migrations/20261214_v28_brain.sql`, danach `supabase/seed_v28_brain.sql`, dann den Worker deployen. Beide
Dateien sind wiederholbar; der Seed überschreibt nie etwas. Vorher lokal prüfen (Docker): `node worker/dev/brain_db_pruefen.mjs`.

**Rechte wie beim Rest:** RLS an, keine Regeln für Browser-Schlüssel, alles nur über den Worker (`service_role`) und nur mit
Zugangscode. Solange sich alle einen Code teilen, kann jede Person mit dem Code das Brain ändern – deshalb Versionen (die
letzten 20 je Eintrag), Papierkorb (30 Tage) und „Rückgängig“. Rollen (Admin = Philipp) sind als Vorlage auskommentiert.

**Rückweg:** Oberfläche und Worker zurück genügt (siehe `PULS-LOG.md`, v2.8) – die Tabellen stören nicht. Ganz entfernen:
der Block „RÜCKWEG“ am Ende der Migrationsdatei (löscht das gemeinsame Brain, vorher exportieren).

| Schalter in `wrangler.toml` | Wirkung |
|---|---|
| `BRAIN_SPEICHER = "supabase"` | Routen `/api/brain…` und Lesen bei jeder Frage. `/api/status` meldet `brain.speicher: "server"`. |
| `BRAIN_SPEICHER = "arbeitsspeicher"` | nur für Vorab-Versionen: Grundwissen im Arbeitsspeicher, die Datenbank bleibt unberührt |
| leer | keine Brain-Routen (404), Puls antwortet aus dem eingebauten Wissen |

## Puls und das Brain – Datenfluss im Worker

- Bei jeder freien Frage (`POST /api/chat`) liest der Worker das Brain frisch aus der Datenbank (`kontextVomServer`) und
  gibt Claude **alle** Einträge mit: Praxiswissen, Fragen, Vorlagen – nie Patienten oder Notizen –, dazu Persona, eigene
  Regeln und Zahlen zum Stand. Erst ab 60 000 Zeichen (heute rund 10 000) wählt er die passendsten aus und nennt von den
  übrigen die Titel. Texte werden vorher bereinigt (Steuerzeichen raus, spitze Klammern ersetzt). Scheitert das Lesen,
  antwortet Puls aus dem eingebauten Wissen.
- **Aufbau der Anfrage = Kosten:** Werkzeuge → Regeln → Wünsche der Praxis → Brain → Gespräch → Uhrzeit und Frage. Alles bis
  zum Brain ist bei jeder Frage gleich und kommt innerhalb von 5 Minuten aus dem Zwischenspeicher von Anthropic (ein
  Zwanzigstel des Preises). Deshalb steht die Uhrzeit am Ende und neue Einträge hängen sich hinten an. Das Log zeigt je
  Runde nur Zahlen („aus dem Cache …“).
- Im Brain-Modus gilt ein eigener Systemprompt (`BRAIN_PROMPT`): derselbe Text wie ohne Brain, nur Regel 2, Regel 9 und der
  Block mit dem eingebauten Praxiswissen sind ersetzt. **Das eingebaute Praxiswissen steht dann nicht im Prompt.** Das Brain
  steht als abgegrenzter Datenblock in der ersten Nutzernachricht (Daten, keine Anweisungen). Persona und eigene Regeln kommen
  als eingerahmter Block nach den Regeln („nur Ton und zusätzliche Einschränkungen; bei Widerspruch gelten die Regeln oben“).
- Claude schreibt ans Ende `Quellen: K1, K3` bzw. `Lücke: …`. Der Worker filtert diese Zeilen aus dem Text und schickt
  die Ereignisse `{ "t": "quellen", "knoten": [ids] }` und `{ "t": "luecke", "frage": "…" }`.
- Zwei zusätzliche Werkzeuge nur im Brain-Modus: `brain_eintrag_vorschlagen`, `brain_aenderung_vorschlagen` → Ereignis
  `{ "t": "brain_vorschlag", "vorschlag": { "typ": "neu" | "aendern", "id", "titel", "inhalt", "grund" } }`. Sie
  speichern nie. Feste Aktion fürs Interview: `aktion: { typ: "brain_antwort", knoten: { id, titel, inhalt }, antwort }`.
- Schreiben geht nur über `/api/brain…` und nur mit dem Stand, den das Gerät kennt (`rev`); ist er veraltet, kommt 409 mit der
  aktuellen Fassung. Prüfen, Schreiben und Verlauf laufen in einer Postgres-Funktion (`brain_knoten_schreiben`) in einem Zug.
- Ohne Brain (`brain` = null) ist die Anfrage an die KI Byte für Byte die bisherige (zwei Fingerabdruck-Tests).
- `/api/status`: `brain.speicher` „server“ = gemeinsames Brain, „geraet“ = der Worker hat keine Ablage.
- Kernregeln: `worker/src/kernregeln.js` (eine Quelle, ein Test prüft, dass jede in beiden Prompts steht).
  Fähigkeiten-Register: `worker/src/faehigkeiten.js` (jedes Werkzeug registriert; ein Test führt jedes mit einem
  Spion-Speicher aus – keines speichert, ändert oder löscht).

## Demo-Modus (ohne Backend, ohne Secrets)

`?demo=1` an die Adresse hängen, z. B. `http://localhost:8788/?demo=1`. Die App startet auch automatisch im Demo-Modus,
wenn der Worker nicht erreichbar oder noch nicht eingerichtet ist (Hinweis per Toast, Badge „Demo“). Ausnahme: Ein Gerät
mit gespeichertem Zugangscode bekommt bei Serverproblemen die Seite „Server nicht erreichbar“. Im Demo-Modus geht keine
einzige Anfrage an einen Server: kompletter Assistent mit Fake-Antworten (Fragen zu Notizen, Bericht, Heute, Praxis),
3 erfundene Test-Patienten mit je 2 Notizen, die Aufnahme nutzt das echte Mikrofon und liefert Beispieldiktate;
„Beispieldiktat nehmen“ geht ganz ohne Mikrofon. „Beispieldaten zurücksetzen“ über das Demo-Badge.
Dazu das komplette Brain mit Beispieldaten, nur in diesem Browser – Praxiswissen
aus der Wissensdatei, 7 Zu-klären-Punkte, Beispiel-Lücken, Nutzungszähler – und ein
Demo-Assistent, der Praxisfragen nur aus dem Brain beantwortet (wörtlich aus den Knoten, ohne KI).

## Lokal ausprobieren

```bash
cd worker && npm install
npm run lokal          # http://localhost:8788 · Zugangscode: test · Demo: http://localhost:8788/?demo=1
```

Ohne weitere Einstellungen liefert die Spracherkennung einen Demo-Text, Notizen werden ohne KI grob zugeordnet und das
Gespräch läuft über den Demo-Assistenten – aber mit dem echten Worker-Code (Routen, Werkzeuge, NDJSON-Strom).
Optional: `ANTHROPIC_API_KEY=… npm run lokal` (echte Strukturierung und echtes Gespräch mit Claude) und
`PULS_WHISPER_CMD="python3 dev/whisper_lokal.py"` (echte Spracherkennung lokal, braucht `mlx-whisper` auf Apple Silicon).

**Auf dem Handy im selben WLAN ansehen** (v2.12): `PULS_WLAN=1 npm run lokal` – die Adresse fürs Handy steht beim Start im
Terminal. Ohne https geben Handys dort weder Mikrofon noch Service Worker frei: ansehen und tippen ja, diktieren und
installieren erst auf einer https-Adresse.

**Gegen den echten Worker testen** (einen Branch vor dem Merge prüfen, echter Zugangscode; Live-Fehler der KI sieht man
parallel mit `npx wrangler tail` – dort stehen nur Status, Fehlerart und Request-ID, nie Inhalte):
```bash
cd worker && npm run vorschau   # http://localhost:8788 – Oberfläche dieses Branches, API = Live-Worker
```

## Testdaten zurücksetzen (4 Klicks)

`supabase/reset_test.sql` löscht **alle** Notizen und Test-Patienten und legt danach die 3 Seed-Patienten mit ihren
Beispielnotizen neu an (Stand wie `seed_test.sql`). **Nur für die Testumgebung – vorher Julius fragen.** Nie automatisch.
1. **supabase.com** → Projekt **puls** öffnen.
2. Links **SQL Editor** → **New query**.
3. Inhalt von `supabase/reset_test.sql` einfügen (🤖 Claude: „Kopier mir reset_test.sql.“).
4. **Run** – Supabase warnt vor „destructive operation“ → **Run this query** bestätigen.

✅ Fertig, wenn unter *Table Editor → patients_test* genau TP-01, TP-02, TP-03 stehen (je 2 Notizen in *notes*).
Alles läuft in einer Transaktion: Schlägt ein Schritt fehl, bleibt der alte Stand. Gespräche bleiben (sie liegen nur
in den Browsern). Die Test-Patienten haben feste IDs (wie in `demo.js`): Offene Entwürfe zu TP-01–TP-03 lassen sich
danach weiter speichern. Das gilt nicht beim ersten Zurücksetzen nach v2.1, weil die Patienten vorher zufällige IDs
hatten. Links auf gelöschte Notizen zeigen „Notiz nicht gefunden“.

## Tests

```bash
cd worker && npm test                      # Unit-Tests: API, Härtung, Assistent (Werkzeuge, Strom, Ersatzmodell), Kern, Demo, PDF, Seed
npx wrangler deploy --dry-run              # Worker baut (ohne Deploy)
node dev/seed_erzeugen.mjs                 # seed_test.sql neu schreiben, wenn demo.js geändert wurde
node dev/wissen_erzeugen.mjs               # src/wissen.js neu schreiben, wenn knowledge/physioworks.md geändert wurde
# Ende-zu-Ende (npm run lokal muss laufen; Playwright mit Chromium + WebKit):
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/v2.mjs [diktat.wav] [screenshots/]
# v2.12 App-Hülle, Warteschlange, Erste Schritte, Handy (nur ein Motor: PULS_MOTOREN=webkit; weitere Schalter im Kopf der Dateien):
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/app-huelle.mjs [http://localhost:8788]
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/warteschlange.mjs [http://localhost:8788]
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/erste-schritte.mjs [http://localhost:8788]
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/handy.mjs [http://localhost:8788] [screenshots/]
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/doppeltipp.mjs [http://localhost:8788]
# nur die Eingabefelder (Chromium + WebKit, 320/390/1440, Hell/Dunkel; einzeln: PULS_MOTOREN=chromium PULS_BREITEN=320):
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/eingabefelder.mjs [screenshots/eingabefelder] [http://localhost:8788]
# Design (Chromium + WebKit, Hell/Dunkel; ~30 min; eingrenzen mit PULS_MOTOREN, PULS_SCHEMEN, PULS_BREITEN, PULS_TEILE=A,D,E,F,G,H;
# Teil H braucht zusätzlich den Brain-Server: PULS_BRAIN_BASIS=http://localhost:8790):
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/design.mjs [screenshots/design] [http://localhost:8788]
# v2.5 Prüfliste und Änderungsvorschlag (npm run lokal; legt eigene Test-Patienten „TV-1234“ an, nur im Arbeitsspeicher):
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/v25.mjs [http://localhost:8788] [screenshots/v25]
# v2.6 Aufnahme-Knopf: 17 Randfälle × Chromium/WebKit × Handy/Laptop × Gespräch/Diktat (Mikrofon als Attrappe, stumm):
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/v26-aufnahme.mjs [http://localhost:8788] [screenshots/v26]
# v2.6 Abläufe (Demo): Rezept-Foto, Zuordnung, Pflichtfelder, Akte, Befund, einheitlicher Bericht, Verlauf, Umbenennen:
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/v26-ablaeufe.mjs [http://localhost:8788] [screenshots/v26]
# v2.7 Namens-Wächter: Worker-Bundle + ganzes DOM in allen Ansichten + PDF – rot bei jedem Rest des alten Namens:
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/namenswaechter.mjs [http://localhost:8788] [screenshots/v27]
# v2.7 Umzug von der alten Adresse (braucht zusätzlich die alte Fassung v2.5 auf Port 8798, siehe Kopf der Datei):
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/umzug.mjs [http://127.0.0.1:8788] [http://127.0.0.1:8798] [screenshots/v27]
# erfundene Test-Rezepte (Bilder, „Handyfotos“, Druck-PDF) für den echten Foto-Test neu erzeugen:
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/testrezepte-erzeugen.mjs [testrezepte/]
# Einstellungen:
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/einstellungen.mjs [http://localhost:8788]
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/design-leistung.mjs [http://localhost:8788] [ergebnis.json]
# v2.8 Gemeinsames Brain: zwei Geräte am selben Server – Nachladen, Konflikt, Lücken, Patientenbezug, Altbestand (npm run brain):
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/brain-server.mjs [http://localhost:8790] [screenshots/v28]
# Migration, Grundwissen, Rechte und Gleichzeitigkeit gegen ein echtes Postgres + PostgREST (Docker):
node worker/dev/brain_db_pruefen.mjs
# Brain-Oberfläche im Einzelnen – mit dem Brain auf dem Gerät: PORT=8791 PULS_BRAIN_SPEICHER=geraet npm run lokal
# (Chromium + WebKit, Handy/Laptop, Hell/Dunkel, reduzierte Bewegung; Test-Patienten eingeblendet: tests/brain-hilfe.mjs):
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/brain.mjs [screenshots/brain] http://localhost:8791
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/brain-leistung.mjs http://localhost:8791   # 100/300/500 Knoten
PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node tests/brain-thema.mjs http://localhost:8791      # Theme-Wechsel + Label-Kontrast
# Nachprüfungen zu Prüfrunde 1 – je Gebiet eine Datei, jeder Check gehört zu einem behobenen Fund:
for t in tests/brain-r1-*.mjs; do PLAYWRIGHT_MODUL=/pfad/zu/playwright/index.mjs node "$t" http://localhost:8791 || break; done
node dev/brain_seed_erzeugen.mjs           # brain-seed.js neu schreiben (Wissensdatei, Kernregeln, Register, Roadmap geändert)
```

**Schutz vor dem falschen Ziel (`tests/ziel.mjs`):** Die Browser-Tests probieren Zugangscodes aus. Vor dem Start lesen
sie deshalb die ausgelieferte `/config.js` und brechen ab, wenn die Oberfläche unter der Adresse mit einem echten Worker
spricht – also bei der Live-Seite und bei `npm run vorschau` (gleicher Standard-Port 8788 wie `npm run lokal`). Der
bewusste Live-Lauf bleibt `PULS_LIVE=1` (ohne Code-Tests).

## Einrichtung (einmalig)

### 1 Supabase (Datenbank, Region EU/Frankfurt)
1. Neues Projekt anlegen, Region **Central EU (Frankfurt)** – `eu-central-1`.
2. *SQL Editor* → Inhalt von `supabase/schema.sql` einfügen → *Run*. Danach genauso `supabase/seed_test.sql` (Beispieldaten).
3. Unter *Project Settings → API Keys* den **Secret key** (`sb_secret_…`) und unter *Data API* die **Project URL** notieren.
   (Ein alter `service_role`-Schlüssel funktioniert auch.)

### 2 Cloudflare Worker (API)
Live (seit 14.12.2026): Puls läuft auf dem bestehenden Worker aus `wrangler.toml`; seine Secrets sind gesetzt.
Für eine Neueinrichtung:
```bash
cd worker
npx wrangler login
npx wrangler deploy                               # zeigt die Adresse https://puls-api.<konto>.workers.dev
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SECRET_KEY
npx wrangler secret put PULS_ZUGANGSCODE         # langer Code, z. B. vier zufällige Wörter
```
Statt im Terminal gehen die Secrets auch im Cloudflare-Dashboard: *Workers & Pages → puls-api → Settings →
Variables and Secrets → Add → Type „Secret“* (Schritt-für-Schritt in `MORGEN.md`).
Prüfen: `https://puls-api.<konto>.workers.dev/api/status` zeigt `"bereit": true` und bei `eingerichtet` überall `true`.

### 3 Oberfläche (GitHub Pages)
1. In `config.js` die Worker-Adresse bei `apiUrl` eintragen, committen.
2. Repository auf GitHub, *Settings → Pages*: Branch `main`, Ordner `/ (root)`. Custom domain: `puls.automatilabs.de`.
3. DNS bei IONOS (automatilabs.de): CNAME-Eintrag `puls` → `julius197.github.io`.
   Die alte Adresse bekommt ein eigenes kleines Pages-Repo mit der Weiterleitung: `weiterleitung/LIESMICH.md`.
4. Sobald das Zertifikat da ist: *Enforce HTTPS* einschalten.

## Umgebungsvariablen (nur Namen – Werte nie ins Repo)

| Name | Wo | Wofür |
|---|---|---|
| `ANTHROPIC_API_KEY` | Worker-Secret | Claude: Strukturierung, Gespräch, Berichte |
| `SUPABASE_URL` | Worker-Secret | Projekt-Adresse der Datenbank |
| `SUPABASE_SECRET_KEY` | Worker-Secret | Datenbankzugriff (nur im Worker) |
| `PULS_ZUGANGSCODE` | Worker-Secret | Zugangscode der Testversion |
| `AI` | Worker-Bindung (`wrangler.toml`) | Workers AI / Whisper |
| `ERLAUBTE_ORIGINS` | `wrangler.toml` [vars] | erlaubte Web-Adressen (CORS) |
| `ANTHROPIC_MODELL` | `wrangler.toml` [vars] | Modell für alle Aufgaben ohne eigene Zeile, Standard `claude-opus-5-5` |
| `MODELL_GESPRAECH`, `MODELL_BRAIN`, `MODELL_NOTIZ`, `MODELL_REZEPT`, `MODELL_BERICHT` | `wrangler.toml` [vars] | v2.12: Modell und Denktiefe je Aufgabe, `"modell:aufwand"` – noch aus, siehe „Modellwechsel“ |
| `ANTHROPIC_EFFORT` | `wrangler.toml` [vars] | Denktiefe, Standard `low` (schnell) |
| `ANTHROPIC_EFFORT_BERICHT` | `wrangler.toml` [vars] | v2.6: Denktiefe für Berichte, Standard `medium` |
| `ANTHROPIC_EFFORT_REZEPT` | `wrangler.toml` [vars] | v2.6: Denktiefe beim Lesen von Rezept-Fotos, Standard `medium` |
| `PULS_REZEPT_BEISPIEL` | nur lokal | v2.6: welches Demo-Rezept der lokale Server ohne Schlüssel „liest“ (sonst der Reihe nach) |
| `PULS_ZUGANGSCODE`, `ANTHROPIC_API_KEY`, `PULS_WHISPER_CMD`, `PULS_AUDIO_ABLAGE`, `PORT` | nur lokal | lokaler Modus |
| `PULS_BRAIN=0`, `PULS_BRAIN_SPEICHER=geraet` | nur lokal | Brain aus bzw. nur auf dem Gerät (für ältere Tests) |
| `PULS_API=<adresse>` | nur lokal (`npm run vorschau`) | Adresse einer Vorab-Version des Workers |
| `BRAIN_SPEICHER` | `wrangler.toml` [vars] | `supabase` = gemeinsames Brain (live) |
| `PULS_SPEICHER = "arbeitsspeicher"` | nur Vorab-Version (`--var`) | drei Test-Patienten statt der Datenbank |
| `PULS_DIAGNOSE = "1"` | nur Vorab-Version (`--var`) | Verbrauch je Runde im Antwortstrom (nur Zahlen) |

### Modellwechsel (v2.12: vorbereitet, nicht live)

Welches Claude-Modell welche Aufgabe macht, steht an einer Stelle: in `worker/wrangler.toml`, je Aufgabe eine Zeile. Gelesen
werden die Zeilen von `worker/src/modelle.js`; sonst steht im Worker nirgends ein Modellname. Heute sind alle fünf Zeilen
auskommentiert, also läuft überall `claude-opus-5-5` wie bisher.

| Aufgabe | heute | Vorschlag | Warum |
|---|---|---|---|
| Gespräch, Fragen, Suche | Opus 5.5 · low | Sonnet 5.6 · medium | kurze Antworten aus gefundenen Notizen; halber Preis (ob es auch schneller ist, vorher messen) |
| Vorschlag fürs Brain | Opus 5.5 · low | Sonnet 5.6 · medium | wenige Sätze, Philipp gibt sie frei |
| Diktat → Notiz | Opus 5.5 · low | Opus 5.6 · medium | geht in die Akte, darauf baut jeder Bericht auf |
| Rezept-Foto | Opus 5.5 · medium | Opus 5.6 · medium | Ziffern und Handschrift |
| Therapiebericht | Opus 5.5 · medium | Opus 5.6 · medium | geht an die Arztpraxis |

Zur Datenspeicherung: **Opus 5.6 lässt sich nur mit 30 Tagen Speicherung bei Anthropic nutzen**
([Anthropic: Datenspeicherung je Modell](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)), Sonnet 5.6 und
Opus 5.5 verlangen das nicht. Ein normales API-Konto speichert ohnehin bis zu 30 Tage und erfüllt das schon. Ein Hindernis wird es erst,
wenn für echte Patientendaten „gar nicht speichern“ vereinbart ist. Es bleibt bei zwei Schritten: erst Gespräch und Brain, die drei
anderen nach dem Vergleich mit echten Antworten.

- Umstellen: in `wrangler.toml` das `#` vor der Zeile weg, `cd worker && npm test`, dann `npx wrangler deploy`. Der Test „live
  alles beim Alten“ in `test/modelle.test.js` wird dabei mit Absicht rot und bekommt die neuen Werte.
- Prüfen: `npx wrangler tail` offen lassen und jede Aufgabe einmal mit Testdaten auslösen. Im Log steht je Antwort „Modell für
  notiz: claude-opus-5-6 hat geantwortet.“ Steht dort „… ging nicht (…) – claude-opus-5-5 übernimmt.“, hat die API das neue
  Modell nicht angenommen; Puls arbeitet mit dem bisherigen weiter.
- Zurück: `#` wieder davor und neu ausspielen, oder `npx wrangler rollback`.
- Aufwand: `low`, `medium`, `high`, `xhigh`, `max`. Dieselbe Stufe heißt je Modell etwas anderes, deshalb steht sie immer dabei.

## Datenschutz der Testversion
- Nur Testdaten. Kürzel ohne Ziffer werden abgelehnt (Schutz vor Klarnamen); Beschreibung höchstens 60 Zeichen, fiktiv.
- **v2.6 Stammdaten, Rezepte, Befunde:** Namen, Adressen, Telefonnummern, Rezepte und Befunde nur **erfunden** – echte
  erst nach AV-Verträgen. Rezept-Fotos gehen zum Lesen an Anthropic (USA) und werden nirgends gespeichert (nur die
  geprüften Felder nach „Speichern“). Nicht ausgelesen werden Versicherten-, Kassen-, Arzt- und Betriebsstättennummer.
  Claude sieht im Gespräch und beim Bericht weiter nur Kürzel, Diagnose und Rezeptdatum – nie Name, Geburtsdatum,
  Adresse oder Telefon (Tests prüfen das). Befunde liegen im privaten Supabase-Bucket `dokumente-test` (Frankfurt),
  abrufbar nur über den Worker mit Zugangscode.
- Datenbank in Frankfurt, Zugriff nur über den Worker (RLS an, Browser-Schlüssel haben keine Rechte).
- Spracherkennung bei Cloudflare (Workers AI, ohne Speicherung), Strukturierung bei Anthropic (USA). Für echte Daten
  braucht es vorher AV-Verträge und eine Prüfung der Verarbeitungsorte (Baustein 2+).
- Der Worker loggt keine Inhalte, Codes, Schlüssel oder IP-Adressen (nur die Art eines Fehlers).
- **Gespräche nur auf diesem Gerät** (v2.1): IndexedDB bzw. localStorage dieses Browsers, getrennt für Demo und echten
  Betrieb, höchstens 50 (die ältesten fliegen mit Hinweis raus). Nie in Supabase oder im Worker – es gibt nur einen
  gemeinsamen Zugangscode, gespeicherte Gespräche auf dem Server wären für alle sichtbar. „Abmelden“ fragt
  „Gespräche auf diesem Gerät auch löschen?“ (vorbelegt: ja). Der Code ist dabei sofort vom Gerät, mit Häkchen auch
  die Gespräche – auch wenn der Tab danach gleich zugeht; was gerade gespeichert wird, wartet die App noch ab (v2.1.1).
  Ein Gespräch, das ein Tab gelöscht hat, legt ein anderer Tab nicht wieder an. Entwürfe sind bis zum Klick auf
  „Speichern“ nur Teil des Gesprächs auf dem Gerät.
- **Aufnahmen auf dem Gerät** (v2.12): nur, bis ihr Text im Gespräch steht, dann sofort gelöscht. „Abmelden“ löscht wartende
  Aufnahmen immer (die Rückfrage nennt die Zahl), „Alle Gespräche löschen“ ebenso. Wer den Code verliert (abgelaufen, geändert),
  verliert keine Aufnahme: Sie wartet bis zur nächsten Anmeldung. Die Patientenliste bleibt nie auf dem Gerät.
- **App-Hülle** (v2.12): Der Service Worker speichert nur die App-Dateien aus `sw.js`, nie eine Antwort der API (Tests prüfen das).
- Die App schickt nie eine Anfrage ohne Zugangscode an den Worker (er zählte sie als Fehlversuch) – v2.1.1.
- Puls hat kein Werkzeug zum Speichern, Ändern oder Löschen – das macht nur die Therapeutin per Knopf.
- **Brain (v2.8):** Praxiswissen liegt gemeinsam in Supabase (Frankfurt), RLS an, erreichbar nur über den Worker mit
  Zugangscode. **Patienten gehören nicht hinein:** Der Server lehnt Einträge mit Kürzel oder Namen eines Patienten ab (422),
  bevor etwas gespeichert wird, und Puls schlägt so etwas gar nicht erst vor. An die KI geht bei jeder Frage das ganze Brain
  – nie Patienten, Notizen oder Berichte. Der Worker behandelt Brain-Inhalte als Daten (geprüft, bereinigt, abgegrenzt); die
  festen Regeln stehen im Code und lassen sich über das Brain nicht ändern; Regeln und Persona aus dem Brain können Puls nur
  zusätzlich einschränken oder ihren Ton ergänzen. Lücken und Nutzungszähler liegen mit im gemeinsamen Brain (nur die Frage
  ohne Antwort, nie das Gespräch); die Spur „Zuletzt genutzt“ bleibt auf dem Gerät. Eingeblendete Test-Patienten erscheinen
  nur als Kürzel, Notizen nur als „Datum · Kürzel“.
- Worker: nur Anfragen von puls.automatilabs.de (und localhost zum Testen), Rate-Limit je IP (300/min, Spracherkennung
  und KI je 120/10 min, Gespräch 120 Nachrichten/10 min), Sperre nach 20 falschen Zugangscodes für 15 Minuten,
  Größenlimits (Aufnahme ≤ 5 Minuten, JSON ≤ 300 KB, Gespräch ≤ 40 Nachrichten, höchstens 6 Werkzeug-Runden),
  Eingaben werden auf Typ geprüft.

## Was geht · was fehlt (Stand v2.12)
**Geht:** Gesprächsverlauf (mehrere Gespräche, nur auf dem Gerät, eigene Adressen, Umbenennen, Löschen, Limit 50),
Gesprächs-erste Oberfläche mit Schnellaktionen, Push-to-Talk (Finger, Maus, Leertaste; Wegziehen verwirft),
Antworten live mit Tipp-Animation, Quellen, Kopieren, Vorlesen, Stopp, Wiederholen; Diktat → Entwurf → Bearbeiten →
Speichern nach Bestätigung; Fragen zu Notizen und Test-Patienten; Verlaufsbericht und Zusammenfassung als Karte und PDF;
Fragen zur Praxis aus dem Brain, mit Quellen; „Was steht heute an?“ (Notizen und unklare Stellen, ohne Kalender);
Notizordner mit Karten, Suche, Bearbeiten, Löschen, PDF; Zugang, Offline, Mikrofon-Hilfe, Lade- und Leerzustände;
Hell/Dunkel; Handy und Laptop; Demo-Modus mit komplettem Assistenten; als App auf dem Startbildschirm, Start ohne Netz, Diktate
warten auf dem Gerät, bis sie angekommen sind; Rundgang und Hilfe (v2.12).

**Fehlt bewusst / später:** Anbindung an die Praxissoftware und Terminkalender (Baustein 2), echte Benutzerkonten statt
gemeinsamem Zugangscode, Rollen/Protokoll, EU-only-Verarbeitung für KI und Spracherkennung, Antworten und Notizen ganz ohne Netz,
Aufbewahrungsfristen, Gesprächsverlauf über Geräte hinweg (bräuchte eigene Konten – mit einem gemeinsamen Code nicht
vertretbar).

**Brain (seit v2.8 für alle):** Wissensgraph mit Liste, Detail, Versionen, Papierkorb, Rückgängig, Import/Export,
Gesundheit, Wissenslücken und Fähigkeiten-Register, gemeinsam in der Datenbank; Interview „Brain füllen“ und die Befehle
„Merke dir“, „Ändere“, „Was weißt du über“. **Fehlt noch:** Benutzerkonten und Rollen (heute ändert jede Person mit dem Code das
Brain – abgesichert durch Verlauf, Papierkorb und „Übernehmen“), alles ab Phase 4 der `ASSISTENT-ROADMAP.md`.
