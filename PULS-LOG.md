# Puls – Log (v2 Redesign + Assistent, bis heute)

> **Seit v2.7 (10.12.2026) heißt die Assistentin Puls** (Philipp Engelhardt, 09.12.2026). Diese Datei hieß bis dahin
> `GABI-V2-LOG.md`. Die Einträge bis v2.6 stehen unverändert da – mit dem damaligen Platzhalternamen und den damaligen
> Branch-, Datei-, Worker- und Adressnamen (Befehle darin sind Geschichte, nicht mehr ausführen). Aktueller Stand:
> Abschnitt „v2.12“ ganz unten vor „Offen“. **Live seit 22.12.2026, 17:01: v2.12 „Puls als App“ (Oberfläche main `29e5d95`, Worker
> `81b4876e`)** – davor v2.11 (21.12., 23:11), v2.10.1 (21.12., 15:03), v2.10 (20.12.), v2.9 (16.12., nur Oberfläche), v2.6 + v2.7 und
> v2.8 mit dem gemeinsamen Brain (14.12.).

Auftrag vom 08.11.2026: Gabi vom „Notara-Klon“ (Aufnahme-Knopf + Notizordner) zu einer Mischung aus Diktat und
persönlichem Assistenten umbauen, kompletter Redesign im Stil von automati-real-estate. Branch `gabi-v2`, nicht `main`.
Nur Testdaten. Selbstständig gearbeitet, Entscheidungen unten.

## Was gebaut ist

| Bereich | Was | Dateien |
|---|---|---|
| Design | Neues Design-System: warmes Grau, weiße schwebende Karten mit 5-%-Kante und langen weichen Schatten, ein Akzent (tiefes Grün), runde Bedienelemente, Inter (lokal), Hell/Dunkel nach System, Bewegung ≤ 260 ms, „Bewegung reduzieren“ = nur Ein-/Ausblenden | `style.css`, `index.html`, `assets/fonts/` |
| Start | Gesprächs-erste Oberfläche: Begrüßung nach Tageszeit, 4 Schnellaktionen (Behandlung diktieren, Notiz suchen, Bericht erstellen, Was steht heute an?), Eingabefeld mit Mikrofon (Push-to-Talk) | `index.html`, `app.js` |
| Gespräch | Antworten live (Streaming), Tipp-Animation mit Status („Durchsuche die Notizen …“), Quellen-Chips zu den genutzten Notizen, Kopieren, Vorlesen (Sprachausgabe des Browsers, nur auf Knopfdruck), Stopp-Knopf, „Nochmal versuchen“, Verlauf pro Sitzung (sessionStorage), „Neues Gespräch“ | `app.js`, `kern.js` |
| Diktat | Chip → Test-Patient wählen → Diktat-Modus (Pill) → gedrückt halten und sprechen (Pegelwellen, Zeit, Wegziehen = verwerfen) oder tippen → Entwurfskarte (Befund/Maßnahmen/Verlauf/Hausaufgaben, „(unklar)“ markiert, „Bitte prüfen“) → Bearbeiten → **Speichern erst auf Knopfdruck** | `app.js`, `aufnahme.js` |
| Bericht | Chip → Patient → Verlaufsbericht oder Zusammenfassung → Karte mit Zeitleiste, Hausaufgaben, offenen Punkten → PDF oder Text kopieren | `app.js`, `pdf.js`, `worker/src/chat.js` |
| Assistent (Worker) | Neue Route `POST /api/chat`: Claude mit Werkzeugen (patienten_auflisten, notizen_suchen, notiz_lesen, heute_ueberblick, notiz_entwurf_erstellen, bericht_erstellen), Antwort als NDJSON-Strom, feste Abläufe für Diktat und Bericht aus den Chips, Praxiswissen im Systemprompt | `worker/src/chat.js`, `worker/src/app.js` |
| Wissen | `knowledge/physioworks.md` aus physio-works.de (gegründet 2011, 2 Standorte Nürnberg, Profisportler, Leistungen, Team, Kontakt); Unklares als „TODO prüfen“ | `knowledge/`, `worker/src/wissen.js` (erzeugt) |
| Notizordner | Karten pro Patient, Suche (mit Sortierung bei Treffern), Patientenseite mit „Diktieren“ und „Bericht“, Notiz-Ansicht mit Original-Diktat, Bearbeiten (fragt bei ungesicherten Änderungen), Löschen mit Bestätigung, PDF | `app.js` |
| PDF | Neuer Look (Farbstreifen, PhysioWorks-Kopf, Testversion-Pill, ruhige Infobox, Abschnitte, „(unklar)“ markiert, Fuß „Testversion – Testdaten“), neu: Bericht-PDF | `pdf.js` |
| Zugang & Zustände | Zugangsbildschirm im neuen Design (Code anzeigen, verständliche Fehler), Offline-Seite, Mikrofon-Hilfe je Gerät im Gespräch, Ladezustände (Skelett-Karten), leere Zustände mit Aktion, Toasts | `index.html`, `app.js`, `aufnahme.js` |
| Demo | `?demo=1` zeigt den kompletten Assistenten mit Fake-Antworten: Absichtserkennung ohne KI, dieselben Werkzeuge und Ergebnisformen wie der Worker, Praxis-Antworten nur aus der Wissensdatei, Beispieldiktat passend zum Patienten | `demo.js` |
| Lokal | `npm run lokal` streamt jetzt und nutzt ohne KI-Schlüssel den Demo-Assistenten mit den echten Worker-Werkzeugen; neu `npm run vorschau` = v2-Oberfläche gegen den echten Worker | `worker/dev/lokal.mjs`, `worker/dev/vorschau.mjs` |

## Entscheidungen

1. **Kein Skill „frontend-design“ verfügbar** (Suche ohne Treffer) – nach denselben Grundsätzen gearbeitet; Designsprache von
   automati-real-estate nur gelesen (Farben, Typo, Abstände, Schatten, Bewegung), kein Code und keine Inhalte kopiert.
2. **Schrift Inter** wie die Referenz, aber frisch von npm (@fontsource-variable/inter 5.2.8, nur Latin-Teil, 48 KB, OFL-Lizenz
   liegt bei) und lokal eingebunden – die strenge CSP erlaubt keine fremden Quellen.
3. **Dunkelmodus selbst gebaut** – die Referenz hat keinen. Im Dunkeln wird der Akzent hell (Grün mit dunkler Schrift).
4. **Kein Tab-Menü**: Handy = Kopfzeile mit „Notizen/Gespräch“-Umschalter, Laptop = Seitenleiste mit Gespräch, Notizen und
   Test-Patienten. Testhinweis nur als kleines Badge („Testversion“ bzw. „Demo“), Erklärung per Tipp darauf.
5. **Speichern nur durch die Therapeutin**: Claude hat kein Werkzeug zum Speichern, Ändern oder Löschen. Entwürfe sind Karten,
   gespeichert wird über die bestehende Route `POST /api/notizen`.
6. **Feste Abläufe für die Chips**: „Diktat“ und „Bericht“ laufen mit `aktion` direkt über die bewährte Strukturierung bzw.
   den Bericht – ohne dass die Gesprächs-KI erst entscheiden muss (schneller, vorhersehbar, billiger). Freie Fragen gehen an
   Claude mit Werkzeugen.
7. **Entwürfe über die bestehende Strukturierung** (`strukturierung.js`, Prompt mit allen Physio-Regeln), nicht von der
   Gesprächs-KI selbst geschrieben – eine Quelle für das Notizformat. Das Diktat wird nicht von der KI abgeschrieben
   (Werkzeug nimmt die letzte Nachricht wörtlich).
8. **Berichte**: eigener KI-Aufruf mit JSON-Schema; die KI verweist nur auf Notiz-Nummern, Datum und IDs setzt der Code –
   so können keine Daten erfunden werden. Ungültige Nummern fallen weg.
9. **Kein Chatverlauf in der Datenbank** (keine neue Migration nötig): Gespräch bleibt nur im Browser-Tab (sessionStorage),
   der Server bekommt bei jeder Anfrage den Text-Verlauf (max. 24 Nachrichten / 90 000 Zeichen). Weniger Kopien von
   Gesundheitsdaten; `schema.sql` unverändert.
10. **Modell und API**: `claude-opus-5-5`, effort `low` (schnell), Denken immer an (bei Opus 5.5 nicht abschaltbar),
    kein erzwungener Werkzeugaufruf (bei Opus 5.5 nicht erlaubt), Systemprompt + Werkzeuge gecacht, Ersatzmodell bei
    Ablehnung über `fallbacks: "default"`. Innerhalb einer Anfrage wird der Verlauf unverändert angehängt (Denkblöcke
    bleiben gültig); nach einem Wechsel aufs Ersatzmodell bleibt vor dem Wechsel nur Text (so verlangt es die API).
    Kein „eager input streaming“: Werkzeug-Eingaben sind klein und werden nicht live angezeigt.
11. **Grenzen für /chat**: JSON ≤ 300 KB, ≤ 40 Nachrichten, ≤ 20 000 Zeichen je Nachricht, ≤ 120 000 gesamt, höchstens
    6 Werkzeug-Runden, eigenes Rate-Limit 120 Nachrichten je 10 Minuten und IP, CORS und Zugangscode wie bisher.
    Logs nur mit Fehlerart (getestet).
12. **„Was steht heute an?“** ohne Kalender (Baustein 2): Gabi sagt das offen und zeigt die heutigen Notizen und
    „(unklar)“-Stellen der letzten 7 Tage.
13. **Praxiswissen** steht im Systemprompt (klein, gecacht), nicht in einem Werkzeug. Erzeugt aus der Markdown-Datei,
    ein Test prüft den Gleichlauf.
14. **Vorlesen** nur auf Knopfdruck (Browser-Sprachausgabe, deutsche Stimme, wenn vorhanden). In allen Testbrowsern
    ist die Sprachausgabe durch eine stumme Attrappe ersetzt.
15. **Alte Oberflächen-Tests ersetzt**: `tests/demo.mjs` und `tests/ablauf.mjs` prüften die alte Oberfläche; neu ist
    `tests/v2.mjs`. Alle 48 bisherigen Unit-Tests laufen unverändert weiter.
16. **Bewusst nicht gemacht**: kein Deploy der Oberfläche, kein Merge auf `main`, kein Push des Branches
    (Julius testet erst lokal). Der Worker ist deployt (Auftrag: „erst, wenn alle Tests grün sind“) – er bleibt mit der
    v1-Oberfläche auf `main` kompatibel.
17. **PDF**: „(unklar)“ bleibt in einem Textstück mit der Zeile (Textsuche im PDF bleibt intakt). In manchen PDF-Vorschauen
    sitzt die Markierung dadurch um wenige Millimeter versetzt – bewusst so gelassen, weil getrennt gesetzter Text in
    Vorschauen mit abweichender Schrift überlappen könnte.

## Getestet

| Was | Ergebnis |
|---|---|
| Unit-Tests (`cd worker && npm test`) | **95 grün**: alle 48 bisherigen unverändert + 47 neue – Werkzeug-Auswahl und -Ausführung, Gesprächsschleife mit nachgebauter Anthropic-API (SSE: Werkzeug-Runde, mehrere Werkzeuge, Ersatzmodell mitten in der Antwort, Ablehnung, leere Antwort, Endlosschleife, Rate-Limit-Fehler), Anfrage-Prüfung (Diktat nur aus `aktion.text`), NDJSON-Route inkl. Header/CORS/Logs/Lebenszeichen, feste Abläufe, Deckel für teure Werkzeuge, Abbruch, Bericht-Schema, Praxiswissen-Gleichlauf, Kern (XSS-sichere Formatierung, NDJSON-Leser, Verlauf, Datum), Demo-Assistent (Absichten, gleiche Werkzeuge und Texte wie der Worker, jede Zahl in Praxis-Antworten steht in der Wissensdatei), Bericht-PDF; seit dem Live-Gang: KI-Ausfall beim Bericht → Fehler mit Wiederholen, Fehler-Log ohne Inhalte und ohne Abbrüche, Prompt-Regeln |
| Ende-zu-Ende (`tests/v2.mjs`, Playwright) | **141 von 141 Prüfungen grün** – Demo komplett auf Handy (390 px) und Laptop (1440 px), jeweils Hell und Dunkel: Diktat per Fake-Mikrofon → Entwurf → Speichern, Frage mit Quellen, Verlaufsbericht + PDF, Heute, Praxiswissen, keine Empfehlungen, Notizordner (Suche, Bearbeiten mit Nachfrage, Löschen, PDF), Zugang mit falschem Code, kein seitliches Scrollen, keine Konsolenfehler, null Server-Anfragen im Demo-Modus; 320 px; automatisch Demo bei fehlendem Backend; Offline-Seite; Mikrofon verweigert (iPhone-Anleitung); Stopp; Neues Gespräch während einer Antwort; Vorlesen (stumm); echte lokale API mit NDJSON-Strom, Fehler + „Nochmal versuchen“, echte Spracherkennung (Whisper lokal) → Entwurf → Speichern; Safari-Engine bis zum PDF; seit dem Live-Gang zusätzlich: Hinweise verdecken weder Mikrofon noch Senden, schließende iPhone-Tastatur beim Halten (nachgebauter `visualViewport`, Gegenprobe ohne Korrektur schlägt fehl), Wegziehen → Rückgängig → Parken, Warnung bei nicht gesendeter Aufnahme, Bearbeitung und Beispiel-Chip nach dem Neuladen, leere Nachsendung, Offline-Seite mit gespeichertem Code, Vorlesen nur mit lokaler Stimme; nach der Live-Prüfung zusätzlich: Laptop-Kanten bei 1280 × 600 (Enter während einer Antwort, Karte von oben, Mikrofon-Klick, Kopieren, Seitenleiste, Suche), Handy-Kanten (Bericht beendet Diktat-Modus, Notiz öffnet oben, leere Zustände, „Bitte prüfen“ erledigen, Info-Fokus, 320-px-Badge), v1-Entwurf-Übernahme, Versionsstempel, „nicht eingerichtet“ mit Code, Demo ohne Internet |
| Screenshots | `screenshots/` – je Gerät und Modus: Start, Aufnahme, Entwurf, Antwort, Bericht, Gespräch, Notizen, Notiz, Zugang; dazu Offline, Mikrofon-Hilfe, 320 px |
| Kontraste | alle Texte ≥ 4,5 : 1 (WCAG AA) in Hell und Dunkel – Fließtext 13 : 1 bzw. 16 : 1, Knöpfe 5,5 : 1 bzw. 7,8 : 1, „(unklar)“ 6,1 : 1 |
| Worker-Build | `wrangler deploy --dry-run` baut (942 KB, gzip 173 KB) |
| Code-Review | unabhängiger Review (zweiter Agent) – Funde und Behebung siehe unten |
| Live | **v2 live seit 08.11.2026, 18:00** (auf „Ja, live schalten“), seit 19:00 als **2.0.2** (`main` = `58a3b0d`). Worker 2.0.0 mit allen Korrekturen deployt: `/api/status` → `bereit: true`; fremde Herkunft 403, CORS-Vorabfrage 204, falsche Methode 405, ohne Zugangscode 401. Alle ausgelieferten App-Dateien identisch mit `main` (200, richtige Typen), interne Dateien 404. **Live-E2E gegen gabi.automatilabs.de: 130 von 130** (ohne den Teil mit lokaler API, ohne Zugangscode). Live-Prüfung: 50 Funde gemeldet, 44 bestätigt, einer hätte Montag blockiert (Enter brach Antworten ab) – alle bestätigten sind in 2.0.1/2.0.2 behoben und auf der Live-Seite nachgemessen |

## Review-Funde (unabhängiger Code-Review) und Behebung

| Stufe | Fund | Behoben |
|---|---|---|
| HOCH | Nach einem abgebrochenen oder gescheiterten Diktat landete dessen Text im nächsten Entwurf – ggf. bei einem anderen Patienten (der Server fasst aufeinanderfolgende Nutzer-Nachrichten zusammen) | Diktat geht ausdrücklich als `aktion.text` mit und nur das wird strukturiert; „letzte Nachricht“ = einzelne letzte Nachricht; gescheiterte Wortwechsel fallen ganz aus dem Verlauf. Tests dazu |
| MITTEL | „Nochmal versuchen“ tat nichts bei Fehlern mitten im Strom | Anfrage wird bei jedem Fehler gemerkt; E2E prüft HTTP-Fehler und Fehler im Strom |
| MITTEL | „Mit Server verbinden“ lud im automatischen Demo-Modus nicht neu | lädt jetzt wirklich neu (ohne `?demo=1`) |
| MITTEL | Während der Spracherkennung konnte man senden → Transkript verloren; Modus wurde erst nach der Erkennung gelesen | Modus wird beim Loslassen gemerkt, Senden und Chips sind während der Erkennung gesperrt, Notfall: Text landet im Eingabefeld |
| NIEDRIG | Bearbeitungen in der Entwurfskarte wurden überschrieben, solange Gabi noch schrieb | Speichern/Bearbeiten erst nach der Antwort; Getipptes bleibt beim Neuzeichnen und beim Wechsel in den Notizordner erhalten |
| NIEDRIG | Original-Diktat auf der Karte nicht sichtbar | aufklappbar auf der Karte |
| NIEDRIG | Eine Anfrage konnte viele teure KI-Aufrufe auslösen; Abbruch wurde nicht geprüft | höchstens 3 Entwürfe/Berichte je Anfrage, zählen im KI-Limit; nach Abbruch keine weiteren Werkzeuge |
| NIEDRIG | Kein Lebenszeichen bei langen Werkzeugen | `{t:"puls"}` alle 15 s |
| NIEDRIG | „Dazu habe ich nichts gespeichert.“ unter einer Karte | entfällt, wenn eine Karte gezeigt wurde |
| NIEDRIG | Ohne Schlüssel: Hinweis „von Hand ausfüllen“ passt nicht zu v2 | eigene Meldung im Gespräch (v1-Text für die Live-Seite unverändert) |

Selbst gefunden (Screenshots/eigene Durchsicht): Aufnahme-Anzeige und Diktat-Pill sprengten auf dem Handy die Breite
(Grid-Spalte wuchs mit), graue statt dunkle Titel der Schnellaktionen (zu breiter Selektor), fehlender Abstand zwischen
Nachrichten, doppelter Fokusring bei falschem Code, Geisternachricht nach „Neues Gespräch“ während einer Antwort,
Diktat-Modus blieb nach dem Entwurf aktiv, lokaler Betrieb startete fälschlich die Demo, zu blasser Hinweistext
(Kontrast 2,4 : 1 → jetzt ≥ 4,5 : 1). Alles behoben und in den Tests abgedeckt.

## Live-Gang (08.11.2026, auf „Ja, live schalten“)

**Vorabprüfung** (Workflow mit drei unabhängigen Prüfern – Öffentlich/Datenschutz, Produktion, Kunden-Risiko – plus
Gegenprüfung je Fund; danach ein zweiter Workflow, der den Korrektur-Diff adversarial prüft). Ergebnis Öffentlich-Check:
keine Secrets, keine echten Patientendaten, Screenshots nur mit Demo-Daten. Umgesetzt vor dem Push:

| Fund | Umsetzung |
|---|---|
| Browser-Cache (10 min) mischt v1- und v2-Dateien → App hängt (bestätigt, wichtig) | `?v=2.0.0` an CSS und allen Skripten; alte v1-Seite mit neuem Skript lädt sich einmal frisch |
| Echter Claude-Weg nie gelaufen, Fehler wären unsichtbar (bestätigt, wichtig) | API-Fehler werden ohne Inhalte geloggt (Status, Fehlerart, Request-ID → `npx wrangler tail`); Rückweg zu v1 siehe unten |
| Vorlesen konnte Online-Stimmen nutzen (Text ginge an Google/Microsoft) | nur noch lokale deutsche Stimmen, sonst Hinweis |
| Falsches Pronomen „Zusammenfassung … ihn“ | „sie“ bei Zusammenfassungen |
| iPhone zoomt in Textfelder unter 16 px | 16 px in allen Feldern auf Touch-Geräten |
| Eingabetaste heißt auf dem Handy „senden“, macht aber Zeilenumbruch | Taste heißt dort „Zeilenumbruch“; Tastatur schließt beim Mikrofon und nach dem Senden |
| Diktat konnte verloren gehen (8-s-Toast, Wegziehen ohne Rückgängig, Hintergrund-Upload) | bleibende Karte „nicht angekommen“ mit „Nochmal senden“; Verwerfen erst nach 140 px nach links/oben und mit „Rückgängig“; Upload erst, wenn die App sichtbar ist |
| Demo ersetzt die echte Aufnahme ohne Hinweis; echte Adresse fiel bei Serverproblemen still in die Demo | Hinweis + „Beispiel“ an der Blase; auf gabi.automatilabs.de Offline-Seite mit „Demo ansehen“ |
| Patientenliste lädt nicht → ewige Platzhalter | Fehler mit „Nochmal versuchen“ |
| Neuladen mitten in einer Antwort: leere/halbe Blase, Diktat-Modus bleibt | „Antwort wurde unterbrochen“ mit „Nochmal versuchen“; Modus wird nicht übernommen; begonnene Bearbeitung bleibt |
| Prompt: App-Hinweise im Verlauf nachahmbar, Smalltalk-Regel, Verwechslung mit Praxismanagerin Gabi Diem | drei Regeln ergänzt |
| Bericht für Patienten ohne Notizen → rote Fehlerbox | Patienten ohne Notiz in der Auswahl gesperrt; fachliche Hinweise als normale Antwort |
| Alte v1-Links (#/aufnahme, #/ordner/…) | werden umgeleitet |
| CPU-Zeit im Worker (Gratis-Tarif) | Aufnahme-Prüfung nur noch über Anfang und Ende |
| Kleine Texte („1 Notizen“, „Neu strukturieren“, „Daten sicher gespeichert“), Notch im Querformat | korrigiert |

**Zweite Prüfung (nur der Korrektur-Diff, je Bereich ein Prüfer + Gegenprüfung):**

| Fund | Umsetzung |
|---|---|
| KI-Ausfall bei „Bericht erstellen“ kam als normale Antwort ohne „Nochmal versuchen“ (Regression aus der ersten Runde) | Ausfall, Überlastung und unlesbare Antwort gelten als technischer Fehler → rote Box mit „Nochmal versuchen“; Ablehnung bleibt ein fachlicher Hinweis; Tests |
| Bericht-Fehler doppelt geloggt, einmal fälschlich als „gespraech“ | ein Log-Eintrag je Fehler mit richtigem Ort |
| Zeitüberschreitung und Verbindungsfehler hießen im Log nur „Error“; jeder Stopp-Tipp sah aus wie ein KI-Ausfall | Abbrüche werden nicht geloggt; „timeout“ / „verbindung“ benannt; ein gemeinsamer Helfer für Gespräch, Bericht und Notiz |
| Regel 10 (Fragen zur Bedienung ohne Werkzeuge) lud zu erfundenen Bedienhinweisen ein | Prompt-Abschnitt BEDIENUNG mit den echten Knöpfen und Gesten; was dort nicht steht: „weiß ich nicht“ |
| iPhone: Schließt sich beim Halten des Mikrofons die Tastatur (das Textfeld verschwindet während der Aufnahme), wandert der sichtbare Ausschnitt – ein ruhiger Finger zählte als „nach oben weggezogen“ und das Diktat wurde verworfen | Wischen wird in Bildschirm-Koordinaten gemessen (`visualViewport`); E2E-Test mit nachgebautem Ausschnitt |
| Nachgeschickte Aufnahme kam leer zurück → Karte hing auf „Sende …“ | Karte zeigt „nichts verstanden“, nur „Verwerfen“; Karte bleibt nie auf „Sende …“ stehen |
| Begonnene Bearbeitung einer Entwurfskarte wurde nie wirklich gesichert (bzw. „Abbrechen“ kam nach dem Neuladen zurück) | wird beim Tippen, Öffnen und Abbrechen gesichert, beim Wechsel in den Hintergrund sofort |
| „Rückgängig“ nach dem Verwerfen konnte parallel zu einer laufenden Erkennung starten | ist Gabi beschäftigt, wartet die Aufnahme als Karte mit „Jetzt senden“ |
| Nicht gesendete Aufnahmen: blieben nach „Neues Gespräch“ im Speicher, fehlten in allen Warnungen | werden beim Leeren freigegeben; Warnung bei „Neues Gespräch“, „Abmelden“ und beim Schließen des Tabs |
| Demo: „Beispieldiktat nehmen“ nach dem Neuladen eine Sackgasse | Chip nach dem Neuladen gesperrt |
| „Ein Entwurf ist … und gehen verloren.“ (Abmelden) | Einzahl korrigiert |
| Selbst gefunden beim Testen: Auf dem Laptop (1024–1920 px) lagen Hinweise unten rechts genau über Mikrofon und Senden – solange die Maus darauf lag, blieben sie stehen | Hinweise auf dem Laptop unten links (Seitenleiste + freier Rand); E2E prüft, dass Mikrofon und Senden frei bleiben |

Bewusst nicht gemacht: dauerhafte Worker-Logs (`[observability]`) – das speichert Anfrage-Metadaten bei Cloudflare und ist eine
Datenschutz-Entscheidung für Julius; `npx wrangler tail` zeigt Fehler live auch ohne. Die localhost-Freigabe im Worker bleibt,
damit `npm run vorschau` gegen den Live-Worker funktioniert.

**Live-Prüfung nach dem Umschalten** (Workflow mit fünf Blickwinkeln – Technik, iPhone, Laptop, Übergang v1 → v2,
Texte aus Kundensicht – und je einer Gegenprüfung; strikt ohne Zugangscode und ohne /api-Anfragen außer `/api/status`,
weil der Worker jede Anfrage ohne richtigen Code als Fehlversuch für die IP zählt). Umgesetzt (`?v=2.0.1`):

| Fund | Umsetzung |
|---|---|
| Unter gabi.automatilabs.de waren auch interne Notizen (Log, README, MORGEN/NACHTLOG), Worker-Quellen, Tests und Screenshots abrufbar (`.nojekyll` → Pages lieferte alles aus) | `_config.yml` mit `exclude` statt `.nojekyll` – Pages liefert nur noch die App; das öffentliche Repo bleibt, wie es ist |
| App lief eingebettet in fremden Seiten (GitHub Pages kann kein `frame-ancestors`/HSTS setzen) | startet in einem fremden Rahmen nicht, zeigt nur „Gabi in einem eigenen Tab öffnen“; HSTS bleibt eine Grenze von GitHub Pages |
| Demo: TP-03 (LWS, Patientin) bekam ein HWS-Diktat; neue Test-Patienten auch | eigenes LWS-Beispiel, neutrales Beispiel für unbekannte Beschreibungen |
| Satz nach dem Entwurf „Eine Stelle habe ich als „(unklar)“ markiert.“ stimmte oft nicht (gezählt werden die Punkte unter „Bitte prüfen“) | „Schau dir bitte den Punkt / die N Punkte unter „Bitte prüfen“ an.“ – Worker und Demo gleich |
| Demo: „Danke“, „Tschüss“, „Wie geht's dir?“ → „Dazu habe ich nichts gespeichert.“; „Wer ist Gabi Diem?“, Rezept, Trainingszeiten, Vereine falsch oder vorbei beantwortet; „Fasse … zusammen“ ergab Verlaufsbericht | eigene kurze Antworten; Muster und Texte aus dem Praxiswissen ergänzt (Rezept: „steht nicht auf der Website“) |
| Demo sagte nirgends, dass die Antworten vorbereitet sind | Zugang, Seitenleiste und Info-Dialog: „vorbereitete Antworten, ohne KI“ |
| Demo „Was steht heute an?“ klang nach Zusage („Termine kommen mit der Anbindung …“) | „Termine und Kalender sind in der Testversion noch nicht angebunden.“ |
| „(laut Notiz)“ hinter Diagnosen (aus Notara) – für Physios unverständlich; PDF sagte „ohne Diagnosen“ über einer Diagnose | Prompt: ärztliche Diagnosen immer mit Quelle („Diagnose laut Verordnung: …“), nie als eigene Feststellung; PDF: „Gabi ergänzt keine eigenen Diagnosen oder Empfehlungen“ |
| Kleine Texte: „bearbeitet Heute“, „Sichern“ neben „Speichern“, „Erneut“ neben „Nochmal versuchen“, „in 1 Sekunden“, „Gabi ist ausgelastet“ in Gabis eigener Blase, „(?)“, doppelte Klammern im kopierten Bericht, „gefunden zu …“, Suchbegriff klein, „Bitte prüfen (offene Punkte)“ im PDF, „Quellen“ zeigte alle gefundenen Notizen | korrigiert; Überschrift heißt jetzt „Gefundene Notizen“ |

Zweite Welle derselben Prüfung (Laptop und Übergang v1 → v2), umgesetzt in `?v=2.0.2`:

| Fund | Umsetzung |
|---|---|
| **Laptop (hoch):** Enter während einer Antwort wirkte wie „Stopp“ – Doppel-Enter brach ab; beim Vorausschreiben ging der Diktat-Entwurf verloren und die nächste Frage wurde zum Diktat | Enter sendet nur, wenn Gabi fertig ist; abbrechen nur über den Stopp-Knopf |
| Niedrige Laptop-Bildschirme (600–770 px): neuer Entwurf/Bericht „von unten“, Kopf und Befund weggescrollt | passt die Antwort nicht ganz hinein, wird ihr Anfang gezeigt |
| Mikrofon nur angeklickt: Hinweis „gedrückt halten“ erschien unten links, weit weg | Mikrofon-Hinweise stehen direkt unter der Eingabezeile |
| Kopieren unter einem Entwurf kopierte nur den Einleitungssatz | kopiert Entwurf bzw. Bericht mit |
| Suchtreffer: Kürzel und Datum mal mittig, mal rechts; Seitenleiste lief bei langen Beschreibungen seitlich über; kein Abstand über der Notizliste | Layout korrigiert (nur „zu prüfen“ rechts, `minmax(0,1fr)`, Abstand) |
| Dunkelmodus: „Löschen“ beim Hovern 2,28 : 1; Karten hoben sich beim Hovern nicht | 7,6 : 1; Animation überschreibt den Hover nicht mehr |
| Tastatur: nach einer Aufnahme per Leertaste verlor das Mikrofon den Fokus; Suche leeren + schnell wegklicken zeigte die falsche Ansicht | Fokus kommt zurück; verspätete Suche zeichnet nicht über eine neue Seite |
| **Übergang:** ungespeicherter v1-Entwurf verschwand beim Umstieg ohne Hinweis | wird beim Start einmal als Entwurfskarte übernommen („Aus der Vorversion …“) |
| Cache-Schutz griff nur bei v1 → v2; ein Hotfix (Pages ignoriert `?v=`) oder der Rückweg konnte eine leere Seite zeigen; das Merkzeichen wurde nie gelöscht | Versionsstempel: `VERSION` in app.js muss zum `?v=` passen (Test), sonst einmal je Version neu laden, danach Hinweis „Neu laden“ statt leerer Seite |
| „Server nicht eingerichtet“ schaltete auf der echten Adresse still in die Demo, auch mit gespeichertem Code | Hinweisseite „Gabi ist gerade nicht bereit“ mit „Demo ansehen“ |
| „Demo ansehen“ ohne Internet führte auf die Fehlerseite des Browsers | Demo startet im selben Tab |
| **iPhone:** „Bericht“ im Notizordner ließ einen offenen Diktat-Modus stehen – die nächste Eingabe wurde ein Entwurf beim falschen Patienten | „Bericht“ beendet den Modus |
| „Bitte prüfen“ / „1 zu prüfen“ ließ sich nie erledigen | beim Bearbeiten als Feld – Geklärtes löschen |
| Unter 360 px fehlte der Knopf „Testversion“ – kein Abmelden, keine Info | bleibt sichtbar (kleiner) |
| Nach dem Neuladen schimmerten beantwortete Patienten-Auswahlen als Platzhalter | werden mit der Liste neu gezeichnet |
| Notiz aus dem Gespräch öffnete unten (Datum, Patient nicht sichtbar); leeres Gespräch im Querformat startete unter dem Kopf; nach dem Neuladen lag „Nochmal versuchen“ unter der Eingabezeile | Notiz öffnet oben; leeres Gespräch oben; die App steuert das Scrollen selbst |
| Leere Zustände im Notizordner: Seite 20 px seitlich verschiebbar; „Suche löschen“ ließ das × stehen | korrigiert |
| Verzögerte Suche (250 ms) bzw. verspätet geladene Übersicht überschrieben die gerade geöffnete Seite oder die Suchtreffer | prüfen vor dem Zeichnen, ob die Ansicht noch passt (der zweite Fall fiel beim Testen auf) |
| Toasts oben verdeckten „Alle Test-Patienten“ bzw. den Kartenkopf | Tipps gehen durch, nur der Knopf im Toast fängt sie |
| „Neuer Test-Patient“ in der Bericht-Auswahl (Sackgasse); Info-Dialog mit Fokus auf „Zurücksetzen“/„Abmelden“ | entfernt; Fokus auf „Verstanden“ |
| Demo: „Notiz suchen“ mit „Termin“/„Diagnose“/„Bericht“ sprang in andere Abläufe; Bedienfragen („Wie verwerfe ich eine Aufnahme?“) unbeantwortet | Such-Modus sucht immer; Antworten aus denselben Fakten wie BEDIENUNG |

Bewusst gelassen: englische Fehlernamen bei Mikrofonproblemen (helfen bei der Fehlersuche), „Test-Patient“ im
Ordnerkopf (kein Platz bei 320 px), kontextabhängige Platzhalter; in der Demo der Zeitraum („letzte Woche“) – die echte
Gabi versteht ihn, die Demo nimmt die neueste Notiz; „Gefundene Notizen“ zeigt alles, was das Werkzeug geliefert hat.
Rückweg zu v1: Wer die Seite in den 10 Minuten davor
geladen hat, kann einmal eine leere Seite sehen (v1 kennt den Versionsstempel nicht) – einmal neu laden hilft.

**Rückweg zu v1** (falls der echte Claude-Weg am Montag hakt):
`git revert --no-commit e9968ff..HEAD && git checkout HEAD -- _config.yml && git rm -f .nojekyll && git commit -m "Zurück zu v1"`
und pushen. Die beiden Zwischenschritte halten die internen Dateien weiter unter Verschluss (sonst brächte der Revert
`.nojekyll` zurück und alles wäre wieder abrufbar). Der Worker 2.0 bleibt und bedient v1 weiter; Browser-Speicher von v1
und v2 vertragen sich (offene v2-Entwurfskarten gehen in v1 allerdings verloren – vorher speichern).

## v2.1 – Feinschliff (08.11.2026, live seit 09.11.2026)

Auftrag: 2 Bugfixes (Glow, Flackern), 1 Feature (Gesprächsverlauf wie bei ChatGPT), 1 Hilfsdatei (Testdaten zurücksetzen).
Nur Testdaten. Worker unverändert (2.0.0), Oberfläche 2.1.0.

### A – Glow mit harten Kanten
- **Ursache (im Code belegt):** `.leer { overflow: hidden }` und darin `.glanz` mit 120 % Breite. Der Verlauf endete am
  Rand seiner Box, die Box ragte über `.leer` hinaus, `overflow: hidden` schnitt ihn links und rechts gerade ab.
  Gemessen in der alten Version: Helligkeitssprung von 4–5 Stufen genau an den Rändern von `.leer` (bei 390/768/1440 px).
- **Fix:** Schein als `::before` (`.leer::before`, `.zugang::before`), `z-index: -1` im eigenen Stapel (`isolation:
  isolate`), `pointer-events: none`, Box größer als der Inhalt (bis 680 px), aber innerhalb ihres Behälters. Kein
  `overflow: hidden` mehr an `.leer`, deshalb kein seitliches Scrollen. Der Verlauf hat 11 Stufen auf einer Kosinus-Kurve,
  der letzte Stopp hat Deckkraft 0. Die erste, lineare Fassung mit 4 Stufen zeigte im hellen Modus Ringe an den Knicken
  der Kurve. Die Kosinus-Kurve läuft flach aus.
- **Gemessen** (Pixel für Pixel über die ganze Breite, Text ausgespart): größter Schritt neu 1–2 Stufen (Rundung),
  vorher 4–5 an den Kanten. Geprüft bei 390/768/1440 px, hell und dunkel, für „Noch keine Notizen“,
  „Nichts gefunden“ und die Zugangsseite. Die Fehlerzustände nutzen dasselbe `.leer`.
- **Hinweis:** Im hellen Modus sind beim sehr hellen Grün feine 8-Bit-Abstufungen zu ahnen (Farbtiefe, war vorher auch
  so). Das sind keine Kanten. Das Begrüßungsgespräch hatte nie einen Schein, da gab es nichts zu korrigieren.

### B – Flackern beim Wechsel in den Notizordner
- **Ursachen (im Code belegt):**
  1. `.ansicht { animation: einblenden }`: Bei jedem `hidden → sichtbar` startete die Animation neu. Die ganze Ansicht
     sprang auf unsichtbar und blendete wieder ein, bei jedem Wechsel Gespräch ↔ Notizen.
  2. Die Übersicht baute bei jedem Besuch Kopf, Suche und Platzhalter neu auf und ersetzte danach alles durch die Karten.
  3. Jede Karte hatte `animation: auftauchen` und flog bei jedem Neuaufbau neu ein.
  4. Die Patientenseite zeigte immer zuerst Platzhalter (bei echter Leitung sichtbar), dann die Karten.
  5. Die Seitenleiste wurde bei jeder Nachricht neu gezeichnet, das Gespräch bei jeder Rückkehr komplett neu aufgebaut.
- **Fix:**
  - Einblenden nur beim ersten Erscheinen nach dem Ladekreis; Karten tauchen nur beim ersten Betreten einer Ansicht auf
    (`erstesMal`).
  - `ersetzen()` zeichnet nur, wenn sich der Inhalt geändert hat: ein Aufbau pro Datenstand.
  - Zwischenspeicher für Patienten, Notizlisten und Notizen: Was einmal geladen wurde, erscheint sofort und wird im
    Hintergrund aufgefrischt.
  - Der neue Inhalt wird erst fertig aufgebaut, dann wird umgeschaltet. Der alte Inhalt bleibt bis zu 150 ms stehen,
    erst danach kommen Platzhalter in der Höhe der echten Karten (`mitFrist`).
  - Das Gespräch wird nur nach einem Wechsel neu aufgebaut. „Bewegung reduzieren“ gilt weiter.
- **Gemessen** (10 schnelle Runden mit je 8 Wechseln: Übersicht ↔ Gespräch direkt, Patient, Gespräch, mit „Zurück“ wieder
  zum Patienten, zurück zur Übersicht; gezählt in jedem Bild):

  | 80 Wechsel | v2.0.2 (main) | v2.1.0 |
  |---|---|---|
  | Bilder mit halb durchsichtiger Ansicht | 395 von 719 (Laptop) · 514 von 1003 (Handy) | 0 |
  | Erneute Einblend-Animationen (Ansicht, Karten, Nachrichten) | 213 · 219 | 0 |
  | Neuaufbau im Notizordner · Gespräch · Seitenleiste | 80 · 30 · 60 | 20 · 0 · 0 |
  | Eine Antwort mit „Bewegung reduzieren“: Einblendungen | 23 (blinkt bei jedem Bild) | 2 (die zwei neuen Nachrichten) |
  | Platzhalter sichtbar · Springen derselben Karte | 0 · 0 (Demo ohne Wartezeit) | 0 · 0 |

  Die Prüfung fand dabei noch einen Fall, den die erste Fassung der Messung verdeckt hatte: CSS-Animationen starten bei
  jedem `hidden → sichtbar` neu. Ohne Neuaufbau wären in v2.1 neue Nachrichten und erstmals gezeigte Karten bei jeder
  Rückkehr erneut eingeblendet. Deshalb setzt `beruhigen()` beim Verlassen einer Ansicht alles Gezeigte auf „fertig“.
  „Bewegung reduzieren“ erzwang das Einblenden mit `!important` und schlug so „schon gezeigt“, deshalb blinkte die
  laufende Antwort. Die Statuszeile blendet nur bei neuem Status ein.

  Mit echter Leitung: Antwortet der Server in 60 ms, gibt es keinen Platzhalter. Bei 700 ms bleibt der alte Inhalt
  150 ms stehen, dann kommt der Platzhalter. Ein zweiter Besuch kommt sofort aus dem Zwischenspeicher, auch bei
  langsamer Leitung.

### C – Gesprächsverlauf wie bei ChatGPT
- **Speicher nur auf dem Gerät:** `gespraeche.js`, IndexedDB „gabi“ (Demo: „gabi-demo“), Stores `meta` (Liste ohne Inhalt)
  und `inhalt`. Ohne IndexedDB geht es mit localStorage (`gabi.` bzw. `gabi.demo.`), notfalls nur im Arbeitsspeicher, dann
  mit Hinweis. Eine Schreibprobe beim Start erkennt private Fenster, die nicht schreiben lassen.
  **Nie Worker oder Supabase.** In der Adresse steht nur die ID (`#/gespraech/<id>`). Der Seitentitel bleibt bewusst fest:
  Ein Gesprächstitel landete sonst im Browserverlauf und in dessen Synchronisierung.
- **Bedienung:**
  - Laptop: Seitenleiste mit „Gespräche“ (eigener Scrollbereich), darunter die Test-Patienten (höchstens 26 % der Höhe).
  - Handy und Tablet: ☰ öffnet die Schublade (`<dialog>`). Sie schließt mit Esc, Tipp daneben oder Eintrag antippen;
    beim Schließen geht der Fokus zurück aufs Menü.
  - Gruppen: Heute, Gestern, Letzte 7 Tage, Älter. Sortiert wird nach letzter Aktivität; Kalendertage gelten auch über
    die Zeitumstellung. Das aktive Gespräch ist grün hinterlegt.
  - Umbenennen per Stift: Enter übernimmt, Esc bricht ab, leer bedeutet keine Änderung, die Reihenfolge bleibt.
  - Löschen fragt mit Titel nach, auch „Alle Gespräche löschen“. Offene Entwürfe werden in der Rückfrage genannt.
- **Titel** lokal aus der ersten Nutzernachricht, höchstens 40 Zeichen, an der Wortgrenze gekürzt; „Diktat TP-01: …“,
  „Suche: …“.
- **Leere Gespräche** (nur Gabis Rückfragen) werden nicht gespeichert. Gespeichert wird ab der ersten Nachricht, einem
  Entwurf (z. B. aus v1) oder einer zurückgestellten Aufnahme.
- **Limit 50:** Die am längsten unbenutzten fliegen raus, mit Hinweis. Das offene Gespräch nie, Gespräche mit offenem
  Entwurf zuletzt.
- **Übernahme v2.0:** Das bisherige Gespräch des Tabs (sessionStorage) wird erster Eintrag und bleibt offen. Die alte
  Kopie wird erst nach erfolgreichem Speichern gelöscht. Eine unterbrochene Antwort zeigt „Nochmal versuchen“.
- **Wechsel während einer Antwort:** Die Antwort wird abgebrochen und bleibt im alten Gespräch als „Abgebrochen.“.
  Jede Antwort ist fest an ihr Gespräch gebunden (keine Geisternachrichten), der Diktat-/Such-Modus endet beim Wechsel.
  Kommt eine Aufnahme erst nach dem Wechsel an, wartet sie im eigenen Gespräch mit „Jetzt senden“ (nie im falschen).
  Speichern eines Entwurfs bleibt am eigenen Gespräch.
- **Speichern:** sofort, also ohne Zeitfenster, in dem ein Neuladen etwas verliert. Nur Tippen in einer Karte wird
  gebündelt (300 ms), beim Verlassen und im Hintergrund wird alles sofort gesichert.
- **Mehrere Tabs:** BroadcastChannel. Neue Gespräche erscheinen im anderen Tab; dort Gelöschtes wird hier nicht wieder
  angelegt. Wird das offene Gespräch woanders gelöscht, zeigt dieser Tab ein leeres und einen Hinweis.
- **Abmelden** fragt „Gespräche auf diesem Gerät auch löschen“ (Häkchen vorbelegt). Mit Häkchen wird die Ablage
  geleert, ohne bleiben die Gespräche. Demo-Zurücksetzen löscht auch die Demo-Gespräche. Info-Dialog: „Gespräche
  werden nur auf diesem Gerät gespeichert.“
- **Kopfzeile Handy:** ☰ links. „Notizen“ wird erst ab 440 px ausgeschrieben, nichts wird gequetscht. Unter 360 px
  steht „Neues Gespräch“ nur in der Schublade, so passt alles bis 320 px.
- **Geändertes Verhalten:** „Neues Gespräch“ fragt nicht mehr nach (nichts geht verloren). Aus dem Notizordner
  „Diktieren“/„Bericht“ öffnet das offene Gespräch, wie bisher.

### Unabhängige Prüfung (Workflow: 5 Blickwinkel, je ein Gegenprüfer, der jeden Fund zu widerlegen versucht)

26 Funde, **25 bestätigt**: 1 Blocker, 2 hoch, 10 mittel, 12 niedrig. Ein Fund wurde verworfen: „Alle löschen“ mit
36 px sei zu klein, das ist kein Fehler. Am Handy hat es trotzdem 44 px bekommen. Alle 25 sind behoben, nachgestellt mit
den Skripten der Prüfer.

| Blickwinkel | Bestätigt | Wichtigste Funde → Behebung |
|---|---|---|
| Zustand | 5 | **Blocker:** Kam die Spracherkennung erst nach „Abmelden + Gespräche löschen“ zurück, brachte sie das gelöschte Gespräch samt sendbarer Aufnahme wieder → Sitzungszähler (`verwaist`): nichts aus einer früheren Sitzung oder einem gelöschten Gespräch wird gespeichert oder geparkt · Zurück auf einen alten „#/“-Eintrag legte ein neues Gespräch an und brach die laufende Antwort ab → „#/“ zeigt das offene Gespräch, neue Gespräche legen nur die Knöpfe an · zwei Tabs mit einer Entwurfskarte in Bearbeitung überschrieben sich → `zusammenfuehren` · Aufnahme in gelöschtes Gespräch geparkt · v1-Diktat benannte ein bestehendes Gespräch um → eigenes Gespräch |
| Datenschutz | 5 | Löschen und Abmelden ließen Reste in localStorage/sessionStorage → `resteLoeschen`; hing IndexedDB dabei, bleibt eine Marke, der nächste Start löscht zuerst · nach „Alle löschen“ in Tab A speicherte Tab B sein neues Gespräch nie · zwei Tabs überschrieben sich gegenseitig (auch den Namen) · v2.0-Übernahme verwarf ein dort liegendes v1-Diktat · Abmelden ließ Demo-Gespräche liegen |
| Ruhe (B/A) | 6 | **hoch:** Karten (und Nachrichten) blendeten bei jeder Rückkehr neu ein, weil CSS-Animationen bei `hidden → sichtbar` neu starten → `beruhigen()` · „Bewegung reduzieren“ ließ die laufende Antwort blinken (`!important`) · im Bearbeiten-Modus verlassene Notiz blieb später hängen · Platzhalter zu niedrig (78 statt 102 px, Zeile fehlte) · Suche ohne Treffer zeigte kurz Platzhalter |
| Handy/Barrierefreiheit | 7 | **hoch:** Patienten in der Seitenleiste bei vielen Gesprächen zusammengedrückt (jetzt alle 3 sichtbar bei 50 Gesprächen und 1366 × 768) · Umbenennen per Wegklicken verschluckte den Klick und stahl den Fokus · Dunkelmodus: Titel schien durch Stift/Papierkorb · Hinweise lagen hinter der Schublade (jetzt Popover) · Kontrast des Fußtexts 2,4 : 1 → 4,9 : 1 · Fokus ging nach Öffnen/Löschen verloren · zweimal `aria-current="page"`, Überschriften |
| Rückschritte und D | 2 | Umschalter in der Kopfzeile ohne Namen bei 390–439 px → `aria-label` · `reset_test.sql` vergab neue Patienten-IDs, offene Entwürfe ließen sich danach nicht speichern → feste IDs aus `demo.js` (in Postgres echt geprüft, auch auf dem heutigen Live-Stand mit zufälligen IDs) |

**Zweite Runde (nur die Korrekturen, 7 Agenten):**
- Drei Agenten stellten die 25 Funde am korrigierten Stand nach. Ergebnis: vollständig behoben bis auf 8 Reste, die
  sich teils überschneiden.
- Zwei Agenten suchten neue Fehler, die die Korrekturen selbst eingebaut hatten. Sie meldeten 11, alle 11 bestätigt,
  keiner schwerer als „mittel“.
- Je ein Gegenprüfer hat jeden Fund zu widerlegen versucht.

Alles behoben und mit den Skripten der Prüfer erneut nachgestellt, alles grün:
- Ein Hinweis über der Schublade lag genau über „Neues Gespräch“, ein Tipp ging hindurch. Seine Knöpfe waren über
  Dialogen ohne Funktion. → Hinweise kommen in den offenen Dialog, in der Schublade unten.
- Der Bearbeiten-Zustand einer Karte und „Beispieldiktat benutzt“ sprangen auf den anderen Tab über. → Das ist jetzt
  Zustand des einzelnen Tabs.
- Ein Entwurf ließ sich in zwei Tabs doppelt speichern. → Vor dem Speichern wird nachgesehen, ob er schon gespeichert ist.
- Die Notfall-Kopie brachte ein in einem anderen Tab Gelöschtes zurück oder überschrieb Neueres. → Dauerhafte
  Sperrliste, Zeitpunkt von „Alle löschen“, Zeitstempel je Speichern.
- Abmelden ohne Häkchen ließ eine spät ankommende Aufnahme für die nächste Person sendbar. → Die Sitzung endet immer.
- Fiel IndexedDB genau beim Abmelden aus, blieben Gespräche liegen. → Marke, der nächste Start löscht zuerst, mit Hinweis.
- Ein offener Demo-Tab erfuhr nichts vom Löschen beim Abmelden.
- Die Liste blieb nach dem Umbenennen veraltet.
- Eine Notiz hing nach Abmelden und Anmelden aus dem Bearbeiten-Modus.
- „Suche fehlgeschlagen“ zeigte kurz einen Platzhalter, und bei derselben Suche nach dem Löschen stand die Übersicht
  da wie ein Ergebnis.
- Der Notiz-Platzhalter am Handy ist jetzt 95 px hoch (Versatz höchstens 22 statt 76 px).
- Der Fokus blieb erhalten, wenn das Fenster bei offener Schublade breit gezogen wird.

Zusätzlich selbst gefunden und behoben:
- Umbenennen oder Löschen mit sofortigem Neuladen ging verloren, weil IndexedDB beim Entladen offene Schreibvorgänge
  abbricht → Notfall-Kopie in sessionStorage (5 von 5 Fällen erhalten).
- Speichern jetzt sofort statt mit 150 ms Verzögerung.
- Kopfzeile bei 320–390 px gequetscht.
- Glow im hellen Modus mit Ringen → Kosinus-Kurve.

### D – Testdaten zurücksetzen
`supabase/reset_test.sql` wird aus derselben Quelle wie `seed_test.sql` erzeugt (`node dev/seed_erzeugen.mjs`). Ein Test
prüft, dass beide gleich bleiben. Oben steht zweimal die Warnung „ACHTUNG: löscht ALLE Daten. Nur für Testumgebung. Vor
Ausführen Bestätigung durch Julius.“ Alles läuft in einer Transaktion: erst löschen, dann der Seed-Stand.
**Echt ausgeführt** in einem lokalen Wegwerf-Postgres (Supabase-Image 17.11, nur 127.0.0.1, danach entfernt):
schema → seed → zusätzlicher Patient, zusätzliche und gelöschte Notiz → reset. Ergebnis: genau TP-01/02/03 mit je 2
Notizen und festen IDs; ein zweiter Lauf ergibt dasselbe. Gegen die Live-Datenbank wurde nichts ausgeführt.
Anleitung „Testdaten zurücksetzen in 4 Klicks“ im README.

### Getestet (v2.1)
- **Unit-Tests: 119 grün** (`cd worker && npm test`). Davon neu 24 für den Gesprächsverlauf (Titel, Gruppen samt
  Zeitumstellung, Limit 50, Aufbereiten, Übernahme v2.0, Ablagen, getrennte Demo-Ablage, Reste löschen, Marke,
  Zusammenführen zweier Tabs), 2 für `reset_test.sql`, Versionsstempel mit `gespraeche.js`.
- **Ende-zu-Ende: 258 grün** (`tests/v2.mjs`, Chromium und WebKit). Neu dabei:
  - Schein-Pixelmessung bei 390/768/1440 px, hell und dunkel, für drei Zustände.
  - Ruhige Wechsel: 10 Runden mit je 8 Wechseln in 6 Konfigurationen, auch mit „Bewegung reduzieren“.
  - Gesprächsverlauf am Laptop (Liste, Adresse, Zurück/Vorwärts, Neuladen, Umbenennen, Löschen, alle löschen, Limit 50,
    Gruppen, Wechsel während der Antwort, Diktat-Modus, Entwurf, unterbrochene Antwort, zwei Tabs, Datenschutz).
  - Schublade bei 390 und 320 px.
  - Übergang v1/v2.0.
  - Echte API: Platzhalter-Zeiten, getrennte Ablagen, Abmelden mit und ohne Häkchen, Spracherkennung nach dem Abmelden.
  - Safari-Engine mit IndexedDB.
- **SQL echt ausgeführt** (lokales Wegwerf-Postgres): schema → seed → reset, auch auf dem heutigen Live-Stand.
- **Screenshots** in `screenshots/`:
  - `glow-<390|768|1440>-<hell|dunkel>.png`
  - `laptop-<hell|dunkel>-12-seitenleiste.jpg`
  - `handy-<hell|dunkel>-12-schublade.jpg`
  - `handy-320-schublade.jpg`
  - alle übrigen neu (mit ☰ in der Kopfzeile)

### Live-Gang v2.1 (09.11.2026, auf „Ja, live schalten v2.1“)

- **Worker nicht neu deployt:** In `worker/src`, `wrangler.toml` und `package*.json` gibt es keinen Unterschied zu v2.0.2.
  Der Live-Worker meldet weiter 2.0.0, `bereit: true`.
- **`main` per Fast-Forward** von 71bbb1e auf 8ace709 gebracht und gepusht. Der Pages-Build war nach 33 s fertig, die
  Live-Seite liefert `?v=2.1.0`.
- **Dateiabgleich** (nur GitHub Pages, keine Anfrage an den Worker):
  - 28 App-Dateien sind byte-gleich mit `main`.
  - Alle 86 internen Dateien liefern 404 (Log, README, Tests, Worker, `supabase/`, Screenshots …).
  - `app.js` kommt mit `application/javascript` und `max-age=600`.
- **Live-Ende-zu-Ende** (`GABI_LIVE=1 … tests/v2.mjs … https://gabi.automatilabs.de`): **236 von 236 grün** in Chromium
  und WebKit, ohne Zugangscode. Der Teil „Echte API“ läuft nur lokal.
- **Unabhängige Live-Prüfung** (Workflow): vier Blickwinkel mit je einem Gegenprüfer – Verlauf in der Demo, Ruhe und
  Glow, Übergang von v2.0.2, echter Modus mit nachgebautem Worker.
  - **0 Anfragen an den echten Worker:** Alles wurde im Browser abgefangen, es gab nur Fantasie-Codes.
  - 16 Funde, alle bestätigt: 2 mittel, 14 niedrig, kein Blocker. Nichts davon gefährdet Daten auf dem Server außer
    einer möglichen doppelten Notiz.
  - **Noch nicht behoben** (Vorschlag: v2.1.1 nach Julius' Zustimmung).

| Schwere | Fund |
|---|---|
| mittel | Zwei Tabs, dieselbe Entwurfskarte: Tab A speichert (oder verwirft). Tippt Tab B danach in seiner Bearbeitung, ist die Karte wieder offen. Eine zweite, gleiche Notiz ist dann möglich. |
| mittel | „Nochmal versuchen“ nach einer Antwort mit Entwurf (zweite KI-Runde gescheitert) wirft die Karte weg. Eine gespeicherte Karte verschwindet, dadurch ist eine doppelte Notiz möglich. Korrekturen gehen ohne Rückfrage verloren. Gab es schon in v2.0.2. |
| niedrig | „Neues Gespräch“ bei ungespeicherter Notiz-Bearbeitung: Auch „Weiter bearbeiten“ bricht die laufende Antwort ab und wechselt das Gespräch. |
| niedrig | Demo: „Beispieldiktat nehmen“ ist nach Wechsel und Rückkehr klickbar, meldet aber „Wähle zuerst einen Test-Patienten“. Ein schneller Wechsel schluckt das Beispiel. |
| niedrig | Safari: Nach dem Schließen der Schublade liegt der Fokus auf der Seite statt auf ☰. Nach dem Löschen erscheint ein grüner Rahmen um die Schublade. |
| niedrig | Das Häkchen „Gespeichert bei …“ zeichnet sich bei jeder Rückkehr ins Gespräch neu, auch mit „Bewegung reduzieren“. |
| niedrig | Erste Suche bei langsamer Leitung: Der Platzhalter hat keine Ergebniszeile, die Treffer springen 54–88 px. |
| niedrig | Übergang: Das offene v2.0-Gespräch bleibt nicht offen, wenn der Tab beim Update im Notizordner stand. In der Liste steht es trotzdem. |
| niedrig | Übergang: Das übernommene v2.0-Gespräch erscheint in anderen offenen Tabs erst nach dem Neuladen. „Alle löschen“ nennt dort eine falsche Anzahl. |
| niedrig | Safari: Neuladen mitten in einer Antwort zeigt „Keine Verbindung zum Server“ statt „unterbrochen“. |
| niedrig | 401 bei der Spracherkennung verwirft die Aufnahme ohne Hinweis. Das passiert nur, wenn der Code am Worker geändert wird, während ein Tab offen ist. |
| niedrig | „Abmelden + Gespräche löschen“ lässt ungesendeten Text und den Suchbegriff im offenen Tab stehen. |
| niedrig | Abmelden, während eine Notiz gespeichert wird: Eine Folgeanfrage geht mit leerem Code raus (zählt beim Worker als 1 Fehlversuch), dazu die Meldung „Code gilt nicht mehr“. |
| niedrig | Abmelden verwirft eine ungespeicherte Notiz-Bearbeitung ohne Warnung. |
| niedrig | Die Auswahlkarte „Für welchen Test-Patienten …“ zeigt beim Nachladen kurz den alten Fehler statt Platzhaltern. |
| niedrig | Abmelden ohne Häkchen während einer Antwort: Später steht dort „… weil die Seite neu geladen wurde“. |

Neu mit v2.1 sind die Funde zu Tabs, Gesprächswechsel, Schublade und Übergang sowie der Text nach „Abmelden ohne
Häkchen“. Bei den übrigen ist nicht geprüft, ob es sie schon in v2.0.2 gab.

**Rückweg zu v2.0.2**, falls nötig (der Worker bleibt, 2.0.0 bedient beide):

```
git revert --no-commit 71bbb1e..HEAD && git checkout HEAD -- GABI-V2-LOG.md && git commit -m "Zurück zu v2.0.2" && git push origin main
```

- Der Befehl setzt die App auf 71bbb1e zurück und behält dieses Log.
- Gespräche bleiben im Browser (IndexedDB) liegen. v2.0.2 zeigt sie nicht, nach einem erneuten Update sind sie wieder da.
- Wer v2.1 in den 10 Minuten davor geladen hat, muss eventuell einmal neu laden.

## v2.1.1 – die 16 Funde der Live-Prüfung behoben (09.11.2026, Branch `gabi-v2-1-1`, noch nicht live)

Auf Julius' „Ja, beheben“. Vorgehen:
1. Je Bereich ein Entwurf (sechs Bereiche), jeder Entwurf mit einem Gegenprüfer, der ihn zu widerlegen versucht.
2. Entwürfe per Drei-Wege-Abgleich zusammengeführt, dann die Einwände eingearbeitet (drei waren zwingend, siehe unten).
3. Getestet (Unit, lokaler Gesamtlauf) und noch einmal unabhängig geprüft (fünf Prüfer, je ein Gegenprüfer).

Nur das Frontend hat sich geändert (`app.js`, `gespraeche.js`, `kern.js`, `style.css`, `index.html`). `worker/src` ist
unverändert, der Worker muss nicht neu deployt werden. Version 2.1.1 (`VERSION` und alle `?v=`).

| Fund | Lösung |
|---|---|
| Zwei Tabs, dieselbe Entwurfskarte (mittel) | „Gespeichert“ und „verworfen“ gehen nur noch vorwärts. Kein älterer Stand nimmt sie zurück: weder beim Zusammenführen noch beim Schreiben auf dem Gerät (Lesen, Nachziehen und Schreiben in einem IndexedDB-Vorgang). Tab B beendet sein Bearbeiten mit dem Hinweis „… in einem anderen Fenster gespeichert“. Speichern läuft über eine Sperre je Entwurf (Web Locks): klicken zwei Tabs gleichzeitig, wartet der zweite und findet „gespeichert“. |
| „Nochmal versuchen“ wirft Entwurfskarten weg (mittel) | Kam schon ein Entwurf oder Bericht an, gibt es kein „Nochmal versuchen“ mehr. Stattdessen: „Gabis Antwort ist danach abgebrochen. Der Entwurf ist vollständig angekommen – fehlt noch etwas, frag einfach nochmal.“ Gabi kennt die Karte bei Folgefragen. |
| „Neues Gespräch“ bei bearbeiteter Notiz | Fragt jetzt zuerst. „Weiter bearbeiten“ lässt alles beim Alten, auch eine laufende Antwort. Aus der Schublade: Sie schließt vor der Frage. |
| Beispiel-Chip (Demo) | Gehört zu seinem Diktat-Modus und ist nur aktiv, solange der läuft. Schneller Wechsel → Hinweis „… wurde nicht gesendet“, nie beim falschen Patienten. |
| Safari: Fokus nach der Schublade, grüner Rahmen | Der Fokus geht zurück auf ☰ bzw. den bedienten Knopf, nach Tippen ohne Ring, per Tastatur mit Ring. Nach jeder Rückfrage wird ein verlorener Fokus zurückgegeben. Kein Ring um ganze Dialoge. |
| Häkchen zeichnet sich bei jeder Rückkehr neu | Zeichnet nur einmal direkt nach dem Speichern, mit „Bewegung reduzieren“ gar nicht. |
| Such-Platzhalter springt | Der Platzhalter hat die Ergebniszeile und die Sortierung wie das Ergebnis. Die Sortierung steht jetzt auch bei 1 Treffer, am Handy ist die Kopfzeile immer zweizeilig. Gemessen: 0 px Sprung bei 1, 3 und 12 Treffern. |
| Übergang: v2.0-Gespräch nicht offen, wenn der Tab im Notizordner stand | Bleibt offen, „Gespräch“ führt hin. |
| Übergang: andere Tabs erfahren nichts | Meldung an die anderen Tabs. Vor „Alle löschen“ und vor der Abmelde-Rückfrage wird die Liste frisch gelesen. |
| Safari: Neuladen mitten in der Antwort zeigt „Keine Verbindung“ | Ein Verbindungsfehler gilt erst nach 5 s als echt (oder sofort bei Wechsel, Abmelden, Hintergrund). Lädt die Seite vorher neu, steht dort „unterbrochen“. |
| 401 bei der Spracherkennung | Die Aufnahme bleibt als Karte „Jetzt senden“ und lässt sich nach dem neuen Anmelden schicken. |
| Abmelden lässt Text und Suchbegriff stehen | Eingabefeld, Suche, Notizordner und Adresse werden geleert. |
| Abmelden während des Speicherns: Anfrage ohne Code | Die App schickt nie mehr eine Anfrage ohne Code. Abmelden wartet, bis Laufendes gespeichert ist (Ladekreis mit Text). Der Code ist dabei sofort vom Gerät, Fehlermeldungen bleiben auf der Zugangsseite stehen. |
| Abmelden verwirft eine Notiz-Bearbeitung ohne Warnung | Die Rückfrage warnt (roter Knopf). |
| Auswahlkarte zeigt beim Nachladen den alten Fehler | Zeigt Platzhalter. |
| „… neu geladen“ nach „Abmelden ohne Häkchen“ | Jetzt „Abgebrochen.“ |

**Zwingende Einwände der ersten Gegenprüfung (eingearbeitet):**
- Die verzögerte Bestätigung eines Netzfehlers durfte eine veraltete Kopie über den Stand eines anderen Tabs schreiben.
  Jetzt bestätigt jeder Gesprächswechsel sofort, und geschrieben wird nur das aktuelle Gespräch.
- Abmelden wartet auf laufendes Speichern. Der Code stand in der Zeit noch im Gerät (Tab zu → weiter angemeldet).
  Jetzt wird er als Erstes gelöscht.
- Abmelden räumte alle Hinweise weg, auch „Nicht gespeichert: …“. Fehler bleiben jetzt stehen.

**Bewusst nicht gemacht („Fix 17“, Julius 09.11.2026: nicht einbauen):** Abmelden in einem Tab meldet andere offene
Tabs desselben Browsers nicht ab (sie behalten den Code im Speicher, bis sie neu laden). Gefunden bei der Prüfung, gehört
nicht zu den 16 Funden. Steht unter „Offen“.

**Zweite Gegenprüfung (zusammengeführter Stand):** Alle 16 Funde sind behoben, in Chromium und WebKit, jedes Mal mit
Gegenprobe gegen main. Dabei wurden 13 neue Fehler gefunden und von je einem Gegenprüfer bestätigt: 3 × „sollte“,
10 × „kann“, keiner „muss“. Die meisten betrafen das Abmelden mit zwei offenen Tabs. Alle 13 sind behoben:

| Fund | Lösung |
|---|---|
| Abmelden mit Häkchen, Tab während des Wartens zu → Gespräche blieben (sollte) | Mit Häkchen wird jetzt **sofort** gelöscht, erst danach auf laufendes Speichern gewartet. |
| Zweiter Tab wartet auf die Speicher-Sperre, Abmelden mit Häkchen → Gespräch kam zurück bzw. zweite Notiz (sollte) | Nach dem Warten prüft der Tab, ob das Gespräch inzwischen gelöscht ist, und schickt dann nichts mehr („Nicht gespeichert – das Gespräch wurde inzwischen gelöscht …“). Ein schon abgelegtes Gespräch, das ein anderer Tab gelöscht hat, wird beim Schreiben nie wieder angelegt (Prüfung im selben IndexedDB-Vorgang). |
| Netzfehler-Frist + zweiter Tab → vorläufige Antwort ging verloren (sollte) | Ein anderer Tab übernimmt die vorläufige Fehler-Antwort gleich an ihrer Stelle und schreibt sie nicht mehr weg. Die eigene Fassung („unterbrochen“) überschreibt er nie. |
| Web Locks ohne Frist | Hinweis „… in einem anderen Fenster gespeichert – Gabi wartet darauf.“, nach 25 s Abbruch ohne Senden („bitte dort nachsehen“). |
| Chromium: Neuladen nach der Karte, während Gabi noch schreibt, verlor die Karte (alt) | Die Karte wird sofort auf dem Gerät gesichert. |
| 401 während des Abmeldens wurde verschwiegen | „Nicht gespeichert (TP-01): Der Zugangscode galt nicht mehr.“ bleibt auf der Zugangsseite (auch bei Notiz ändern/löschen). |
| Hinweise außerhalb der gesperrten Seite („Rückgängig“ startete beim Abmelden eine Spracherkennung) | Alte Hinweise gehen schon zu Beginn des Abmeldens weg, „Rückgängig“ prüft das Abmelden. |
| Abmelde-Frist deckte die Warteschlange der Sperre nicht ab (alt) | Die Frist gilt je Anfrage: Schickt ein Entwurf erst spät los, wartet das Abmelden auf seine Antwort. |
| Ladetext beim Abmelden für Screenreader unsichtbar | Der Text bekommt den Fokus, die Seite ist dann nicht mehr gesperrt (sonst ist nichts zu sehen). |
| Safari + „Bewegung reduzieren“: grüner Ring um ☰ | Nach Tippen/Klicken merkt sich die Rückfrage den Knopf nicht mehr; der Fokus kommt ohne Ring zurück. |
| Rückfragen aus dem Info-Dialog: Fokus in Safari auf body (alt) | Fokus zurück aufs Badge. |
| Such-Platzhalter: Restsprung bei langem Begriff (alt) | Die Ergebniszeile bricht nie um (sehr lange Begriffe enden mit „…“, voll stehen sie im Suchfeld). |
| Sortierung umstellen: Fokus auf body (alt) | Der Fokus bleibt auf der Auswahl (Suche und Patientenseite). |

„(alt)“ heißt: gab es schon in v2.1, erst die Prüfung hat es gefunden.

**Nachprüfung der 13 Korrekturen (letzte Prüfrunde, 09.11.2026 abends):** Vier Prüfer, je ein Gegenprüfer, nur gegen den
lokalen Testserver (0 Anfragen an Live, Repo unverändert). Alle 13 Korrekturen sind behoben, in Chromium und WebKit, jede
mit Gegenprobe gegen den Stand davor. Neu gefunden und bestätigt: 1 × „sollte“, 10 × „kann“, keiner „muss“.
Julius' Regel (09.11.2026): nur bestätigte „muss“/„sollte“ einbauen, „kann“ nur ins Log, danach keine weitere Prüfrunde.

| Fund | Lösung |
|---|---|
| Zwei Tabs, Netzfehler gleich nach dem Entwurf: Tab B übernimmt die vorläufige Antwort samt Karte. Korrigiert B den Befund, nachdem A in der Frist neu geladen hat (oder tippt B in der Frist auf „Bearbeiten“), übergeht A die Korrektur, nimmt sie beim nächsten Schreiben zurück und speichert den alten Befund (sollte, neu durch die Nachbesserung) | Sobald B an der Karte arbeitet (Bearbeiten, Übernehmen, Speichern, Verwerfen – nicht PDF), gilt die Antwort in B als bestätigt; A übernimmt B's Änderung auf dem normalen Weg. Dazu kommen „gespeichert“/„verworfen“ aus einer noch vorläufigen Fassung sofort im anderen Tab an. Lösung so vom Gegenprüfer in beiden Engines erprobt (alle Abläufe OK, auch „A korrigiert selbst in der Frist“). |

Die 10 „kann“-Funde stehen unter „Offen“ (Punkt 11).

**Getestet (v2.1.1):**
- Unit-Tests: **149 grün** (v2.1: 119). Neu sind Endzustände, das Zusammenführen mit „veraltet“ und mit vorläufigen
  Netzfehlern anderer Tabs (auch: deren Gespeichertes/Verworfenes kommt gleich an), Netzfehler beim Neuladen, „nicht
  wieder anlegen“ in den Ablagen, der Verlauf für den Server mit Karte und Quelltext-Wächter (Fokus, keine Anfrage ohne
  Code, Abmelde-Reihenfolge, Sperre mit Frist, übernommene vorläufige Antwort gilt beim Arbeiten an der Karte).
- Lokaler Gesamtlauf `tests/v2.mjs`: **431 von 431 grün** (v2.1: 258), in Chromium und WebKit. Neu sind alle 16 Funde
  als Prüfung, dazu Abschnitt 3b (Neuladen mitten in der Antwort, echter Netzfehler, zwei Tabs), 3c (die 13 Funde der
  Gegenprüfung: zwei Tabs, Abmelden mitten im Speichern, Tab zu im Wartefenster, Sperre, 401, Frist je Anfrage,
  Ladetext; dazu der Fund der Nachprüfung: Korrektur am Entwurf nach Netzfehler in zwei Tabs, 4 Abläufe) und 4b (Fokus
  rund um die Schublade, getippt, per Tastatur, am Laptop mit Maus, mit „Bewegung reduzieren“).
- Gegenprobe: Abschnitt 3c gegen den Stand vor der Nachbesserung (alte Dateien per Route) – alle 15 Fehlerprüfungen
  schlagen an (u. a. Gespräche nach „Tab zu“ noch auf dem Gerät, zweite Notiz, Karte weg in Chromium, kein Hinweis bei
  401, Abmelden nach 19 s statt nach der Antwort). WebKit behielt die Karte beim Neuladen schon vorher.
- Gegenprobe für den Fund der Nachprüfung (3c h, Stand vor der Korrektur per Route): alle 6 Fehlerprüfungen schlagen an.
  In beiden Engines ging der alte Befund zum Server, und B zeigte A's Speichern erst nach 4,5 s statt nach 0,6 s.
  „A korrigiert selbst in der Frist“ war schon vorher richtig und bleibt es.
- Kein Test hat eine Anfrage an den Live-Worker oder die Live-Seite geschickt. Die Wache „keine Anfrage ohne Code“ blieb
  in allen Teilen leer.

## v2.1.2 – Eingabefeld ohne Anschnitt, Fachwörter für Whisper, kein erfundenes Geschlecht (10.11.2026, live seit 10.11.2026)

Drei Aufträge von Julius (09./10.11.2026). Frontend 2.1.2 (`VERSION` und alle `?v=`) – live seit 10.11.2026 auf sein
„Ja, live schalten v2.1.2“ (siehe „Live-Gang v2.1.2“). Worker 2.0.1 – laut Auftrag nach grünen Tests deployt (siehe
„Getestet“).

### A – Eingabefeld „Frag Gabi oder diktiere …“: Cursor am Zeilenanfang angeschnitten

**Ursache (gemessen per Bildvergleich – Bild mit Cursor minus Bild mit `caret-color: transparent`):**
- Das Textfeld hatte keinen eigenen Innenabstand (`.eingabe-text { padding: 9px 0 }`). Die 16 px links saßen am Rahmen
  `.eingabe` mit `border-radius: 26px`, der Text begann also genau an der Kante des Textfelds.
- Dort schnitt eine runde Kante den Cursor am Zeilenanfang an – in Chromium und Safari, hell und dunkel, bei 320, 390 und
  1440 px. Chromium: 11–12 statt 20 px hoch (Fläche 9,5 statt 20 px²). Safari: Fläche 25 statt 38 px². Er sah aus wie
  ein „(“ auf dem „F“.
- Belege: Rahmen ohne Rundung → voller Cursor. 2 px Innenabstand im Textfeld → voller Cursor. Nicht die Ursache:
  `overflow` (Rahmen `visible`, Textfeld `auto`; `hidden` änderte nichts), `appearance`, `text-indent`, `transform`. Der
  grüne Fokus-Ring ist ein äußerer Schatten und verschiebt nichts.
- Zweiter Fund bei 320 px: Der Platzhalter (191 px breit) passte nicht in die Zeile (178 px). Er brach um, die zweite
  Zeile lag unsichtbar unter dem Feld.
- In Ordnung waren Zeilenhöhe und Auto-Höhe: `line-height` 1,4, oben und unten je 9 px, Höhe = Inhalt + Innenabstand. Bei
  5 Zeilen gilt scrollHeight = clientHeight. „gyÄÖ“ war nie beschnitten.
- Die anderen Eingabefelder mit derselben Messung: Suche im Notizordner, Umbenennen, Zugangscode, Entwurf bearbeiten,
  Neuer Test-Patient. Alle ohne Anschnitt, ihr Text beginnt 12–44 px innerhalb des eigenen Felds. Dort nichts geändert.

**Fix (`style.css`):**
- `.eingabe-text { padding: 9px 18px }`, `.eingabe { padding-left: 0 }`. Der Innenabstand sitzt im Textfeld selbst, der
  Text beginnt 18 px vom Rand (vorher 16 px).
- `.aufnahme-anzeige` links 18 px statt 2 px. Die Aufnahme-Anzeige steht genau wie vorher.
- Platzhalter immer einzeilig, zu Langes mit „…“: `::placeholder` nowrap/ellipsis, dazu `text-overflow: ellipsis` am
  Textfeld, weil Chromium das „…“ von dort nimmt. Getippter Text bricht weiter um.
  - Ab 353 px Breite steht der Platzhalter ganz da, darunter „Frag Gabi oder dik…“.
  - Unter 360 px mit Fokus zeigt Chromium kein „…“. Dort blendet eine weiche Maske die letzten 18 px aus, statt hart
    abzuschneiden. Das gilt nur für das leere Feld.

**Test:** `tests/eingabefelder.mjs` (Block 5 von `tests/v2.mjs`, auch allein startbar). Chromium und WebKit, 320/390/1440,
hell/dunkel. Gemessen wird:
- Textanfang ≥ 16 px vom Rahmen, Innenabstand im Textfeld ≥ 18 px links und rechts.
- Cursor am Zeilenanfang (leer und vor Text) so hoch und mindestens 85 % so groß wie ein freier Cursor.
- „gyÄÖ“ so groß wie frei gesetzt.
- Platzhalter einzeilig wie eine vom Browser sauber gekürzte Vergleichszeile; mit Fokus keine harte Kante rechts.
- 5 Zeilen ohne inneres Scrollen, nirgends scrollWidth > clientWidth.
- Dazu die fünf anderen Felder. Die Screenshots entstehen erst, wenn Fokus-Ring und Cursor zu sehen sind.

Gegenproben:
- Alter Stand (`style.css` von 0ee0e92, fertiger Test): 32 von 133 Prüfungen schlagen an. 12× Cursor am Zeilenanfang
  (beide Engines, alle Breiten, hell/dunkel), 4× Platzhalter bei 320 px, 4× Platzhalter mit Fokus hart abgeschnitten,
  12× Innenabstand. Die fünf anderen Felder bestehen auch dort – sie hatten das Problem nicht.
- Ohne die Chromium-Zeile `text-overflow`: Chromium schlägt bei 320 px an (155 statt 150 px Tinte, hart abgeschnitten).

### B – Fachwörter für Whisper (Worker 2.0.1)
- `WHISPER_PROMPT` geht wie bisher als `initial_prompt` an Workers AI. Neu darin: alle 19 Begriffe aus dem Auftrag, dazu
  „am Kniegelenk“. Länge 150 Tokens (Whisper liest höchstens ~224).
  - Bewusst nur eine Liste, ohne Sätze und ohne Ziffern. Bei Stille gibt Whisper manchmal das Ende des Hinweises wieder.
    Ein Echo über 40 Zeichen fängt der Filter ab, ein kürzeres nicht.
  - Eine erste Fassung endete mit „3 mal 12 Wdh., 3 Sätze.“. Ein kurzes Echo davon wäre als erfundene Dosierung im Entwurf
    gelandet (Fund der Gegenprüfung).
  - Jetzt endet der Hinweis wie früher mit „Wiederholungen.“. Ein Unit-Test sichert: keine Ziffern im Hinweis.
- Strukturierung, Regel 9 neu: Hörfehler nur korrigieren, wenn eindeutig ein Fachbegriff passt (z. B. „Terra-Abend“ →
  „Theraband“), sonst wie im Transkript mit „(unklar)“ (z. B. „A12 (unklar)“, nicht „3 × 12“). Jede Korrektur steht unter
  „Bitte prüfen“, nichts wird dazuerfunden. Hinweis: Der Auftrag nennt „unsichere Korrekturen“. Wir melden jede Korrektur –
  sonst sähe die Therapeutin nie, was Gabi geändert hat.
- Lokal vorher/nachher (synthetische Stimme Anna, mlx-whisper wie `dev/whisper_lokal.py`): „Kräftigung mit Teraband“
  wurde zu „Kräftigung mit Theraband“, im kurzen und im 43-s-Diktat. „3 x 12“ bleibt „3 x 12“ – das ist richtig, nur eine
  andere Schreibweise. Mit Ziffern im Hinweis stand dort „3 mal 12“. Den Hörfehler „A12“ und „mein Kniegelenk“ erzeugte die
  Teststimme in keiner Fassung. Gibt es sie live, fängt Regel 9 sie ab: „A12 (unklar)“, unter „Bitte prüfen“.
- Grenze: Mit `condition_on_previous_text: false` wirkt der Hinweis nur im ersten 30-s-Fenster einer Aufnahme (Whisper
  setzt ihn danach zurück, lokal an einem 43-s-Diktat gesehen). Hörfehler später fängt Regel 9 ab („Bitte prüfen“). Siehe
  „Offen“.

### C – Gabi ergänzt kein Geschlecht
- Ursache im Code: Im Chat-Prompt stand direkt bei der Beispielfrage „Was wollte TP-01?“ der Satz „Anliegen und Angaben
  der Patientin stehen meist als „Pat.: …“ …“. Die Abschnitte der Notizen enthalten nur das neutrale „Pat.:“, das
  Geschlecht kam also aus unserem Prompt. (Das Diktat einer Notiz geht beim Lesen mit; sagt es „Patientin“, darf Gabi das
  übernehmen.)
- Fix: Der Satz ist neutral („Anliegen und eigene Angaben …“). Die Regel steht jetzt in Chat-, Bericht- und
  Strukturierungs-Prompt: „Gib nur Personenmerkmale wieder, die wörtlich in der Notiz stehen. Schreibe „Patient“ oder
  „Pat.“ wie im Original, sonst neutral. Also nie Geschlecht, Alter oder Beruf ergänzen.“ Auch die Werkzeug-Beschreibungen
  sind neutral („zu einem Kürzel“).
- Tests (über die echte Route `/api/chat` mit nachgebauter Anthropic-API):
  - Notiz mit „Patient“: Die Regel steht im System-Prompt, die Notiz kommt wörtlich an, nirgends „Patientin“ von uns.
  - Dasselbe umgekehrt für „Patientin“.
  - Kein Prompt und keine Werkzeug-Beschreibung gibt ein Geschlecht vor.
  - Der Demo-Assistent ergänzt keins.
- Grenze: Die Wortwahl des echten Modells lässt sich offline nicht testen. Geprüft ist, dass nichts von uns ein
  Geschlecht vorgibt. → Julius, live:
  - „Was wollte TP-02?“: In den Testdaten sagt das Diktat „Patient“, also darf kein „Patientin“ kommen.
  - Umgekehrt „Was wollte TP-03?“: Dort steht „Patientin“.
  - TP-01 eignet sich nicht, dessen Diktate sagen selbst „Patientin“.

### Getestet (v2.1.2)
- Unit-Tests: **159 grün** (149 + 10 neu: Whisper-Hinweis mit allen Begriffen und ohne Ziffern, Regel 9,
  Personenmerkmale in allen Prompts und über die Route `/api/chat`, Demo-Assistent, Version 2.0.1).
- Lokaler Gesamtlauf `tests/v2.mjs`: **564 von 564 grün** – die 431 bisherigen und 133 neue in Block 5 (Eingabefelder),
  in Chromium und WebKit. Kein Test hat eine Anfrage an den Live-Worker geschickt.
- Probe-Build des Workers (`wrangler deploy --dry-run`) sauber. Das Frontend v2.1 (live) liest aus `/api/status` nur
  „bereit“, nicht die Version – Worker 2.0.1 passt dazu.
- Gegenprüfung (eine Runde, Workflow: 4 Prüfer – Oberfläche, Prompts, Whisper, Tests/Sicherheit – und je Bereich ein
  Gegenprüfer, der muss/sollte-Funde zu widerlegen versucht): kein bestätigter „muss“- oder „sollte“-Fund.
  - Die zwei „sollte“-Funde stuften die Gegenprüfer herab: Der Cursor berührt in Safari den Platzhalter („kein Fehler“,
    siehe „Offen“ 13). Die Ziffern im Whisper-Hinweis („kann“) habe ich trotzdem entfernt, weil sie live eine erfundene
    Dosierung ermöglicht hätten.
  - Aus „kann“-Funden außerdem nur eigene Angaben berichtigt: Testbeschreibung, Log-Zahlen, Live-Probe TP-02/TP-03. Dazu
    kleine Robustheit im neuen Test: Messausschnitt, „webkit“ als Name, keine 0-Prüfungen-Läufe, auch das
    Zugangscode-Fenster stumm.
  - Alle anderen „kann“-Funde stehen unter „Offen“ 14.
- **Worker 2.0.1 deployt** am 10.11.2026 nach den grünen Tests, aus Commit c705813.
  - Versions-ID `4c13be8c-05a9-4dcf-96bf-9377c18b4abd`, vorher 2.0.0 = `c266d957-e455-4222-a145-06872b19da79`.
  - Geprüft nur über `/api/status`: version 2.0.1, bereit, alles eingerichtet. Keine Anfrage mit Code.
  - Rückweg: `cd worker && npx wrangler rollback c266d957-e455-4222-a145-06872b19da79`.
  - Die Live-Seite bleibt Frontend v2.1, der Branch ist nicht gemergt. Die Worker-Änderungen sind nur Prompt-Texte und
    die Version, v2.1 liest aus `/api/status` nur „bereit“.

### Live-Gang v2.1.2 (10.11.2026, auf „Ja, live schalten v2.1.2“)
- Worker bleibt 2.0.1 (seit dem Vormittag live), kein neuer Deploy.
- `main` per Fast-Forward 1a18c05 → edee1ef (v2.1.1, v2.1.2, Log), gepusht. Pages-Build „built“ nach 34 s, ohne Fehler.
- Dateiabgleich gegen `main`: 16 von 16 App-Dateien byte-gleich. Die Startseite kam auch ohne Zusatz in der Adresse
  (so lädt sie ein Browser) schon neu (Age 0). Alle 88 internen Dateien liefern 404: Log, README, `tests/` (auch
  `eingabefelder.mjs`), `worker/`, `supabase/`, `knowledge/`, `screenshots/`, `_config.yml`, `.gitignore`.
- Live-Prüfung `GABI_LIVE=1 node tests/v2.mjs … https://gabi.automatilabs.de`: **460 von 460 grün**, in Chromium und
  WebKit. Nur Demo- und Mock-Teile, Block 5 (Eingabefelder) inklusive. Die Zugangsseite wird nur angezeigt (fragt
  `/api/status`), nie ein Code abgeschickt, also keine Anfrage mit falschem Code an den Live-Worker.
- Rückweg zu v2.1 (im Klon getestet: danach unterscheidet sich nur das Log vom alten Live-Stand 1a18c05). Worker 2.0.1
  passt auch zu v2.1; der Worker-Rückweg steht unter „Getestet (v2.1.2)“.
  ```bash
  git revert --no-commit 1a18c05..HEAD && git checkout HEAD -- GABI-V2-LOG.md && git commit -m "Zurück zu v2.1" && git push origin main
  ```
- Jetzt am echten iPhone möglich: Eingabefeld (Cursor, Platzhalter), Schublade, Abmelden mit Häkchen, Fokus.

## v2.3 – Design im PhysioWorks-Stil mit Glas (15.11.2026, Branch `gabi-v2-3-design`, nicht live)

Auftrag von Julius (15.11.2026): Oberfläche im PhysioWorks-Stil mit „glassy“ Look, gründlich getestet. Kein Push, kein
Deploy, keine Live-Änderung, Worker unverändert, nur Testdaten. Keine Funktionsänderung.

**Ausgangsstand:** Einen Branch `gabi-v2-2` (Prompt 3: „Bitte prüfen“/Notiz per Gespräch) gibt es nicht – weder lokal
noch im Remote, auch kein Hinweis in den Handoffs. Darum von `main` abgezweigt (b2a21d8 = Live-Stand v2.1.2).
Gearbeitet in einem eigenen Worktree mit eigenem Server (Port 8789): Die Vorschau gegen den Live-Worker
(`npm run vorschau`, Port 8788, seit 09.11. offen) liefert die Dateien aus `~/Desktop/gabi` – die blieb während der
Arbeit unberührt. Erst am Ende ist `~/Desktop/gabi` auf `gabi-v2-3-design` umgestellt (zum Ansehen mit
`npm run lokal`; zurück mit `git checkout main`).

### Was neu ist
- **Tokens an einer Stelle** (`style.css`, Abschnitt 1): zuerst die PhysioWorks-Grundfarben `--pw-blau` #3391F0,
  `--pw-marine` #072D53, `--pw-grund` #EDF4FA, `--pw-karte` #F8FAFD, `--pw-flaeche` #DFE7F2, `--pw-text` #1B1E21
  (+ `--pw-cyan` #62CFF4 für die zweite Lichtfläche), daraus alle Rollen (Text-Stufen, Akzent, Glas, Schatten, Fokus,
  Warn/Fehler) – je für Hell und Dunkel. Außerhalb der Tokens steht keine Farbe mehr fest im CSS; einzige Ausnahme ist
  das Abdunkeln in `::backdrop` (ältere Safari erben dort keine Variablen, Werte im Token-Block notiert).
- **Schriften lokal:** DM Sans als variable Schrift (ein File, 37 KB, latin, alle Gewichte 400–700) und Red Hat Display
  nur fett 700 (15 KB) für Überschriften, Wortmarke, Karten- und Patiententitel. Aus @fontsource 5.3.0 (npm, nur
  diese zwei Dateien + OFL-Lizenzen in `assets/fonts/`), beide vorgeladen. Inter ist entfernt. CSP `font-src 'self'`
  unverändert.
- **Grund:** ruhiger Verlauf #EDF4FA → #DFE7F2 (Dunkel: Marine #072D53 → #05213F), darüber drei große weiche
  Lichtflächen (Akzentblau oben rechts, helles Cyan links, Akzentblau unten). Fest hinter allem (`body::before`,
  `position: fixed`), keine Animation.
- **Glas** (halbtransparent, `backdrop-filter: blur(18px) saturate(160%)`, feine helle Innenkante, flacher Schatten):
  Kopfzeile (Handy), Seitenleiste (Laptop), Eingabe-Band mit Chips und Eingabefeld, Schnellaktionen, Entwurfs- und
  Berichtskarten, Zugangs- und Offline-Karte, Dialoge, Schublade, Toasts.
- **Weiße Karten** (#F8FAFD, 10 px Ecken, sehr flache Schatten) für Patienten, Notizen und den Notiz-Leser;
  Knöpfe, Chips und Eingabefeld bleiben rund.
- **Grün entfällt überall** → Blau: Akzent, Schein hinter leeren Zuständen, Häkchen, Fokusring, Chips, Mikrofon,
  eigene Blase, Avatar, Streifen, Markenpunkt, Toast-Symbol, PDF.
- **Marke:** „Gabi.“ bleibt Text (Red Hat Display, Marine, Punkt in #3391F0), Untertitel „PHYSIOWORKS“. Kein Logo,
  keine Fotos von der Website.
- **Favicon und Apple-Touch-Icon:** #3391F0 mit weißem G und Marine-Punkt (gleiche Form wie vorher).
- **PDF:** Akzentstreifen Cyan → #3391F0 → #1A6FD0, „TESTVERSION“-Pill #15569F auf #E4EFFC, Aufzählungspunkte und
  Verlaufsdaten blau, Grautöne blaugrau. Schrift bleibt Helvetica, Testbanner „Testversion – Testdaten“ bleibt.
- **Version 2.3.0** (`VERSION` in `app.js` und alle `?v=` in `index.html`), damit Pages nach einem späteren Release
  sofort die neuen Dateien lädt.

### Entscheidungen
1. **Akzent #3391F0 nur für Flächen und Symbole.** Weiß darauf hat nur 3,26:1, Marine darauf 4,27:1 – zu wenig für
   Schrift. Darum: Knöpfe mit Text, eigene Blase und Avatar in #1A6FD0 mit Weiß (4,97:1); Text in Akzentfarbe
   #15569F (≥ 4,8:1 auch über der stärksten Lichtfläche). Dunkel: Knöpfe #3391F0 mit dunkler Schrift #04182E (5,49:1),
   Akzent-Text #93C8FB. Fokusring #1A6FD0 bzw. #7DBBF7 (≥ 3:1 auf Grund und Flächen; #3391F0 hätte auf dem Grund nur
   2,93:1).
2. **Lichtflächen als Verläufe statt `filter: blur()`:** Kosinus-Abfall in 11 Stufen wie beim bisherigen Schein – sieht
   aus wie stark weichgezeichnete Flächen, kostet aber keine Unschärfe-Rechnung über den ganzen Bildschirm und zeichnet
   nie nach. Keine Kanten (gemessen in `tests/design.mjs` Teil G; Chromium dithert die Verläufe mit einem feinen Muster,
   siehe „Tests angepasst“).
3. **Text auf Kopfzeile und Eingabe-Band hält 4,5:1 auch ohne Unschärfe:** Playwright-WebKit zeichnet
   `backdrop-filter` nicht (siehe „Testgrenzen“). Dort liegt der Verlauf nur abgetönt und scharf unter dem Glas. Damit
   die Schrift auch dann lesbar bleibt (z. B. wenn ein Browser die Unschärfe auslässt): Tönung 78 % (Hell) bzw. 82 %
   (Dunkel), Untertitel „PHYSIOWORKS“ in Marine (Dunkel: #93C8FB), Hinweiszeile unter dem Feld in Text-2, Hinweise in
   Marine, Eingabefeld und Chips im Dunkeln fast deckend.
4. **Handy: höchstens 2–3 Unschärfe-Ebenen übereinander.** Unschärfe nur in Kopfzeile und Eingabe-Band (eine Ebene für
   Chips, Feld und Hinweis), dazu offene Dialoge, Schublade und Toasts. Karten und Schnellaktionen im Verlauf sind
   unter 640 px Glas ohne `backdrop-filter` (dahinter liegt nur der ruhige Grund – gleicher Eindruck, keine Ebene pro
   Karte beim Scrollen). Eigene Blasen deckend. Hinter Dialogen wird nur abgedunkelt, nicht mehr zusätzlich 2 px
   unscharf.
5. **Deckend:** ohne `backdrop-filter`-Unterstützung (`@supports not`), bei „Transparenz reduzieren“ und bei „Bewegung
   reduzieren“ sind alle Glasflächen deckend in denselben Farben. „Bewegung reduzieren“ nimmt jetzt auch die Übergänge
   ganz weg (vorher 120 ms), Ein-/Ausblenden bleibt kurz wie bisher.
6. **Kontrast-Korrekturen am Bestand:** Verworfene Entwürfe nicht mehr per `opacity: 0.7` (Schrift fiel unter 4,5:1),
   sondern als durchsichtige Karte mit Rand und Text-3. Kopfzeile der eigenen Blase („Diktat · TP-01 · Beispiel“)
   ohne 90 % Deckkraft (4,34 → 4,97:1). Fehlerrot Hell #9B0F08 (vorher #C4170E), Dunkel #FFB4AE.
7. **Einzige Kontrast-Ausnahme** (neben deaktivierten Knöpfen, WCAG 1.4.3): der Markenpunkt „.“ hinter „Gabi“ in
   #3391F0 – Logo, trägt keine Information.
8. **Tastatur-Fokus in der Gesprächsliste** zeigt jetzt dieselbe Fläche wie Zeigen (Stift und Papierkorb liegen auf
   deckender Fläche; auf Glas passte der alte Übergang auf `--bg` nicht). Reine Darstellung.

### Tests angepasst
- `tests/v2.mjs` Block 1: erwartete Hintergrundfarbe Hell `rgb(237, 244, 250)` statt `rgb(243, 243, 240)`, Dunkel
  `rgb(7, 45, 83)` statt `rgb(12, 18, 19)`.
- `tests/v2.mjs` Block 2b (Schein ohne Kante): misst jetzt **den Schein allein**. Grund: Der Grund ist seit v2.3 ein
  Verlauf mit drei Lichtflächen, und Chromium dithert jeden Verlauf mit einem feinen, regelmäßigen Muster (je Schicht
  etwa ±1 Stufe). Über fünf Schichten springen Nachbarpixel um 3–4 Stufen (z. B. Rot Zeile für Zeile 219 ↔ 223), obwohl
  nirgends eine Kante ist – über 9 px gemittelt bleibt jeder Schritt unter 1 Stufe. Der alte Test erwartete einen flachen
  Grund und schlug darum an (größter Schritt 3–4 statt ≤ 2). Gegenproben: Grund + Schein ohne Lichtflächen ≤ 1–2;
  Lichtflächen als weichgezeichnete Schatten statt Verläufe ändern nichts (3–4). Für die Messung bekommt der Grund kurz
  seine flache Grundfarbe (per CSSOM, CSP unverändert), Messung und Schwelle (≤ 2) sind dieselben. Den Verlauf selbst
  prüft `tests/design.mjs` Teil G mit einer Messung, die das Muster wegmittelt, und einer eingebauten Kontrollkante.
- Unit-Tests: nichts angepasst – sie prüfen Regeln, die geblieben sind (Version, Häkchen, Ergebniszeile, Dialog-Fokus).

### Neue Tests
- `tests/design.mjs` (A–F, siehe Kopf der Datei): Kontrast jeder sichtbaren Textstelle gegen ihren echten Hintergrund –
  Bild ohne Text, Pixel im Textrahmen gegen die Textfarbe, 2-%-Perzentil, Deckkraft der Vorfahren eingerechnet. Zwei
  Durchgänge: Inhalt und Glas-Ebenen; bei den Glas-Ebenen bleibt der Verlauf dahinter sichtbar, also wird Text auf Glas
  mit dem gemessen, was darunter liegt. Platzhalter, Feldinhalte und Auswahllisten zählen mit. Dazu Schriften
  (document.fonts), kein Fremd-Request und kein CSP-Verstoß, kein seitliches Scrollen bei 320/390/768/1440 px,
  Glas-Unschärfe (Kantenstärke unter Kopfzeile und Band mit vs. ohne `backdrop-filter`), deckende Varianten. 18
  Hauptansichten × Chromium/WebKit × Hell/Dunkel × 390/1440 px als Screenshots in `screenshots/design/`.
- `tests/design-leistung.mjs`: Gespräch mit ≥ 50 Nachrichten (Fragen mit Quellen, Diktate mit Entwurfskarten, Berichte),
  ganz hinunter und wieder hinauf – Bild für Bild per Skript (1200 px/s) und per Mausrad; Abstand zwischen zwei Bildern
  (requestAnimationFrame) und lange Frames (long-animation-frame); Vergleich ohne Unschärfe.

### Messwerte
Alle Werte aus `screenshots/design/messwerte.json` und `leistung.json` (finaler Lauf, 15.11.2026).
- **Kontrast:** 3 952 Textstellen in 144 Ansichten (18 Ansichten × Chromium/WebKit × Hell/Dunkel × 390/1440 px), alle
  ≥ 4,5:1. Kleinster Wert je Gruppe: Chromium Hell 4,97 (Weiß auf #1A6FD0, z. B. „Speichern“, Avatar „G“), Chromium
  Dunkel 5,49 (#04182E auf #3391F0), WebKit Hell 4,97, WebKit Dunkel 4,68 („PHYSIOWORKS“ in der Kopfzeile, gemessen mit
  scharfem Text dahinter – WebKit zeichnet die Unschärfe nicht, also der ungünstigste Fall). Ausgenommen: deaktivierte
  Bedienelemente (392 Stellen über alle Ansichten, z. B. ausgegraute Auswahl-Chips) und der Markenpunkt (108).
- **Schriften:** DM Sans und Red Hat Display in jedem Lauf „loaded“, beide Dateien geladen; Text „DM Sans“, Überschrift
  „Red Hat Display“ 700; Inter nirgends mehr.
- **Kein Fremd-Request:** alle Anfragen an die eigene Adresse; kein CSP-Verstoß der App (WebKit-Auswahlliste siehe
  Testgrenzen).
- **Kein seitliches Scrollen:** bei 320, 390, 768 und 1440 px in allen 18 Ansichten, Chromium und WebKit.
- **Glas wirkt (Chromium):** Kantenstärke des Verlaufs unter dem Glas (eigener Inhalt ausgeblendet) – mit Unschärfe
  höchstens 0,9–1,2 Stufen, ohne Unschärfe 35–44 Stufen (Kopfzeile und Eingabe-Band, 320/390/768/1440, Hell/Dunkel).
  WebKit: nicht messbar (Testgrenze).
- **Grund ohne Kante:** größter Sprung zwischen 8×8-Mitteln 0,9–1,8 Stufen (Schwelle 3), roh springt das Dither-Muster
  um bis zu 3; die eingebaute Kontrollkante wurde mit 6,0–6,6 Stufen sicher erkannt.
- **Deckend:** „Bewegung reduzieren“ (Chromium + WebKit), „Transparenz reduzieren“ (Chromium per CDP) und der
  `@supports not`-Rückfall (eingespielt, Chromium + WebKit): Kopfzeile, Band, Eingabefeld, Schnellaktion und Dialog
  ohne `backdrop-filter`, Fläche deckend (Alpha 1), Übergänge 0 s.
- **Scroll-Leistung** (Chromium, neue Headless-Variante mit GPU/Metal, Gespräch mit 50 Nachrichten und 6 Karten, ganz
  hinunter und wieder hinauf, Last des Macs 3–5):
  | | Bild für Bild (1200 px/s) | Mausrad |
  |---|---|---|
  | 390 px, mit Glas | 983 Bilder, längstes 16,8 ms, 0 ausgelassen | 807 Bilder, längstes 33,4 ms, 21× ein Bild ausgelassen |
  | 390 px, Unschärfe aus | 983 Bilder, 16,8 ms, 0 | 810 Bilder, 33,4 ms, 21× |
  | 390 px, alter Stand v2.1.2 | 991 Bilder, 16,8 ms, 0 | 807 Bilder, 33,4 ms, 16× |
  | 1440 px, mit Glas | 765 Bilder, 16,8 ms, 0 | 646 Bilder, 33,4 ms, 4× |
  | 1440 px, Unschärfe aus | 765 Bilder, 16,8 ms, 0 | 645 Bilder, 33,4 ms, 6× |
  | 1440 px, alter Stand v2.1.2 | 765 Bilder, 16,8 ms, 0 | 650 Bilder, 33,4 ms, 6× |

  Kein Bildabstand über 34 ms, keine langen Frames (≥ 50 ms). Die einzelnen 33,4-ms-Abstände beim Mausrad (= genau ein
  ausgelassenes Bild bei 60 Hz) gibt es gleich oft ohne Unschärfe und im alten Stand – sie kommen vom eingespielten
  Mausrad, nicht vom Glas. Gemessen am Mac, nicht auf einem Handy (siehe Offen 15).

### Testgrenzen
- **Playwright-WebKit zeichnet `backdrop-filter` headless gar nicht** (Kontrollprobe ohne App: Text hinter einer
  Unschärfe-Fläche bleibt scharf). Die WebKit-Screenshots zeigen das Glas darum nur abgetönt – so sieht es in echtem
  Safari nicht aus. Ein iOS-Simulator ist auf dem Mac nicht installiert (kein Xcode). Die Glas-Wirkung in Safari habe ich
  also nicht selbst gesehen; die WebKit-Kontraste gelten für den ungünstigeren Fall ohne Unschärfe.
- **Die alte Chromium-Headless-Shell** zeichnet `backdrop-filter` nach manchen Stil-Umschaltungen nicht mehr (Bild ohne
  Unschärfe, obwohl die Seite sie hat; gemessen). `tests/design.mjs` und `tests/design-leistung.mjs` nutzen darum die
  neue Headless-Variante mit GPU (`channel: "chromium"`, Metal); `GABI_CHROMIUM_SHELL=1` schaltet zurück.
- **WebKit meldet beim Einsetzen der Sortier-Auswahl CSP-Verstöße** (`style-src-attr`, Ziel `<select>`): WebKit gibt
  der Auswahl eigene Inline-Stile, die `style-src 'self'` blockt. Schon in v2.1.2 genauso (gegen `main` geprüft),
  harmlos; der Test zählt sie getrennt. Playwright-Screenshots erzeugen in WebKit eigene CSP-Meldungen (eingefügtes
  `<style>`) – der CSP-Teil läuft darum ohne Screenshots.
- **Zeitkritische Schritte von `tests/v2.mjs` unter Last:** Während der Arbeit lief der Mac mit Last 9–29 (10 Kerne;
  andere Sitzungen: eine VM, Clip-Aufnahmen mit Playwright und ffmpeg, ein RUGGED-Agent mit 100 % CPU). Dabei brachen
  einzelne zeitkritische Schritte ab – jedes Mal ein anderer: Push-to-Talk „schließende iPhone-Tastatur“ (Block 2, 2×),
  „Wegziehen nach oben“ (Block 2, 1×), „Neuladen mitten in der Antwort“ (Block 3b, 2×, Warten auf strömende Antwort).
  Gegenproben: Der unveränderte Test gegen den unveränderten `main` (v2.1.2) brach unter derselben Last noch früher ab
  (Block 1, erste Mikrofon-Aufnahme). Einzeln laufen die Schritte immer (Push-to-Talk-Block 3/3 komplett grün, Diktat
  gegen `main` 6/6). Mit Farben, Glas oder Schrift haben sie nichts zu tun. Darum ist der Gesamtlauf in Teilen belegt
  (siehe „Getestet“) statt in einem einzigen grünen Durchgang.

### Getestet (v2.3)
- **Unit-Tests:** 159 von 159 grün (unverändert).
- **`tests/design.mjs` (A–G, finaler Lauf):** 427 von 427 grün, 6 Hinweise „WebKit-Glasprobe nicht messbar“.
- **`tests/design-leistung.mjs`:** 4 von 4 grün (siehe Tabelle).
- **`tests/v2.mjs` (bisherige Ende-zu-Ende-Tests):** Unter der hohen Last kein einzelner durchgehender Lauf; belegt in
  Teilen, alle mit dem finalen Stand:
  - Gesamtlauf bis Block 3 (Blöcke 1, 2, 2b, 3): 315 grün, 1 rot (Push-to-Talk „Wegziehen nach oben“ unter Last 22),
    danach Abbruch in 3b (Warten auf eine strömende Antwort, 30 s).
  - Push-to-Talk-Block aus Block 2 einzeln: 3 Läufe, je 12 von 12 grün.
  - Blöcke 3b, 3c und 4 bis 4b als Nachlauf aus derselben Datei: 54 + 65 grün, 0 rot.
  - Block 5 (`tests/eingabefelder.mjs`, Chromium + WebKit, 320/390/1440, Hell/Dunkel): 133 von 133 grün – Cursor,
    Platzhalter und „gyÄÖ“ mit den neuen Schriften ohne Anschnitt.
  - Schein-Messung (Block 2b) mit der Anpassung: 18 von 18 grün (Schritte ≤ 2, Schein 7–11 Stufen).
- **PDF:** Notiz und Bericht in Node erzeugt und angesehen (Streifen, Pill, Punkte blau; Helvetica; Testbanner).
- **Sichtprüfung:** alle 144 Screenshots als Kontaktbögen, dazu einzelne Bilder in voller Größe (Glas-Ausschnitte von
  Kopfzeile und Band). Behoben dabei: Kopf der eigenen Blase zu blass, verworfener Entwurf zu blass, Schatten der
  Seitenleiste lief in den Inhalt. Die alten Bilder unter `screenshots/*.jpg` zeigen noch v2.1.
- **Nicht geprüft:** echtes Safari/iPhone (siehe Testgrenzen), echte Claude-Antworten (unverändert, kein Worker-Diff).

## v2.4 – Brain + Glas-Design zusammen, Einstellungen, Brain im neuen Look (15.11.2026, Branch `gabi-v2-4`, nicht live)

Auftrag von Julius (15.11.2026): Brain-Stand und PhysioWorks-Glas-Design zusammenführen, Einstellungen einbauen
(Hell/Dunkel/System), Brain-Ansicht in den neuen Look ziehen; gründlich und vollständig testen. Kein Push, kein Deploy,
keine Live-Änderung, Worker unverändert, nur Test- und Demodaten. Brain bleibt hinter seinem Schalter (Standard AUS).

**Ausgangsstand:** `gabi-v2-4` neu von `gabi-brain` (754720f: Physik, Labels, Osteopathie-Fix D12), darauf
`gabi-v2-3-design` (c9d82a5) gemergt. Gearbeitet in einem eigenen Worktree mit eigenen Ports: 8792 (Brain AN) und
8793 (Brain AUS). 8788 (Live-Vorschau) und 8790 (Julius' alter Brain-Server) blieben unberührt.
`worker/src` ist gegenüber `gabi-brain` unverändert (`git diff --quiet gabi-brain gabi-v2-4 -- worker/src` leer).

### Konfliktlösung beim Merge (2e0457f)
- **index.html:** Schrift-Preloads aus v2.3 (DM Sans, Red Hat Display) + Brain-Teile aus `gabi-brain`; alle `?v=` auf
  2.4.0.
- **app.js:** nur `VERSION` stritt (Brain 2.2.0-brain, Design 2.3.0) → 2.4.0. Brain-Logik unverändert.
- **README.md:** beide Datei-Listen und Test-Aufrufe behalten.
- **worker/test/oberflaeche.test.js:** erwartete Fassung 2.4.0.
- **style.css und brain.css** liefen ohne Konflikt zusammen – das Brain hat eine eigene Datei mit eigenen `--brain-*`
  Tokens. Die eigentliche Angleichung ist darum Handarbeit in Teil 3 (unten), kein Merge-Ergebnis.
- Beifang: Auf `gabi-brain` liegt ein versehentlich eingecheckter Ordner `http:/localhost:8794/` (Screenshots eines
  früheren Testlaufs mit falsch übergebenem Pfad). Er ist mitgekommen; nicht gelöscht, weil er nicht aus diesem Auftrag
  stammt – kann bei Gelegenheit weg.

### Was neu ist
- **Einstellungen** (Zahnrad unten links in der Seitenleiste, unten in der Schublade am Handy): nativer `<dialog>` im
  Glas-Look wie die anderen Dialoge, Escape und Schließen geben den Fokus an den Auslöser zurück.
  - **Darstellung:** Hell / Dunkel / System (Standard System) als Segment-Wahl (Radios, Pfeiltasten).
  - **Transparenz:** Schalter „Glas-Effekt“. Aus = deckend wie bei „Transparenz reduzieren“; die Systemeinstellungen
    („Transparenz reduzieren“, „Bewegung reduzieren“) bleiben vorrangig: dann bleibt es deckend, egal wie der Schalter steht, und ein Hinweis darunter sagt warum.
  - **Konto und Gerät:** Version (aus `VERSION`, dazu „Demo“/„Brain an“), Hinweis „Gespräche nur auf diesem Gerät“,
    „Alle Gespräche löschen“ (bestehende Rückfrage), „Abmelden“ (bestehende Rückfrage mit Häkchen; in der Demo
    stattdessen „Mit Server verbinden“ wie im Info-Dialog).
  - **Später:** Benutzerkonto, Praxis-Einstellungen, Datenschutz als deaktivierte Zeilen „Folgt“ (ohne Funktion).
  - Weitere Abschnitte: ein `<section class="einstellungen-abschnitt">` mit Überschrift dazu; Speichern über
    `GabiDarstellung.setzen()` oder eigene Schlüssel.
- **`darstellung.js`** (neu, 3,7 KB, im `<head>` vor `style.css`): setzt vor dem ersten Bild `data-thema`
  (hell/dunkel), `data-thema-wahl` und `data-glas="aus"` am `<html>` und `meta theme-color`. Externe Datei statt
  Inline-Skript wegen CSP `script-src 'self'`. Gespeichert nur in `localStorage` „gabi.darstellung“, jeder Zugriff in
  try/catch (ohne Speicher: System + Glas an). „System“ folgt dem Betriebssystem auch bei offener Seite; andere Tabs
  ziehen über das `storage`-Ereignis mit. Meldet Änderungen als Ereignis „gabi:darstellung“.
- **Brain im neuen Look:** Kopf, Zähler, Reiter, Filter, Suche, Detail-Panel, Legende, Zoom-Knöpfe, Minikarte, Liste,
  Lücken, Fähigkeiten und Dialoge auf die v2.3-Tokens (Schrift, Ecken, Schatten, Akzent). Glas für die Leisten über
  dem Graphen (Knöpfe, Legende, Fokus, Stand, Minikarte) und für Detail-Panel und Mehr-Menü; Kennzahlen und
  Filter-Leiste als Glas ohne Unschärfe. Bühne des Graphen ruhig (#F8FAFD hell, #051F3B dunkel), mit feiner Innenkante.
- **Version 2.4.0**, `darstellung.js` ist die 9. eigene Datei mit `?v=` (Unit-Test angepasst).

### Entscheidungen
1. **Ein Dunkel-Block, gesteuert über `data-thema`.** Die Dunkel-Tokens standen in `@media (prefers-color-scheme:
   dark)`. Sie stehen jetzt unter `:root[data-thema="dunkel"]` (style.css und brain.css) – sonst bräuchte „Dunkel“
   bei hellem System und „Hell“ bei dunklem System jeweils eine zweite Kopie aller Tokens. `darstellung.js` setzt das
   Attribut immer, auch bei „System“; ohne Skript bliebe Hell.
2. **Deckend gewinnt im Dunkeln:** Die Regeln für „Transparenz/Bewegung reduzieren“ und den @supports-not-Rückfall
   haben den Selektor `:root[data-thema], :root:not([data-thema])` (Spezifität 0,2,0), damit sie den Dunkel-Block
   (0,2,0, aber früher) sicher überschreiben. `:root[data-glas="aus"]` nutzt dieselben deckenden Tokens.
3. **Canvas live ohne Neuladen:** Der Graph liest seine Farben aus den `--brain-*`-Variablen. Statt des alten
   `matchMedia`-Listeners hört `brain-ansicht.js` auf „gabi:darstellung“ und ruft `farbenNeu()` – ein Neuzeichnen,
   kein neues Layout (gemessen: gleiche Labels an gleicher Stelle).
4. **Knotenfarben: Bedeutung vor Marke.** Acht Arten bleiben unterscheidbar (Blau, Orange, Indigo, Violett, Pink,
   Petrol, Grau, Ocker), abgestimmt auf Marine/Blau der Palette: Praxiswissen = PhysioWorks-Akzent #1A6FD0
   (dunkel #5AA6F4). Alle Knotenfarben ≥ 4,3:1 zur Bühne (≥ 3:1 genügt für Grafik), Labels auf ihrer Platte ≥ 9,5:1
   auch über Knoten.
5. **Fokusfalle im Einstellungs-Dialog selbst gebaut:** `showModal()` hält Tab in Chromium nicht im Dialog, WebKit
   springt ohne „Tab zu allen Bedienelementen“ gar nicht auf Knöpfe. Der Dialog führt Tab/Umschalt+Tab darum selbst
   im Kreis (nur sichtbare, aktive Ziele; bei der Segment-Wahl nur das gewählte Radio). Die anderen Dialoge bleiben,
   wie sie waren (ihre Tests unverändert).
6. **Einstellungen über der Schublade (Handy):** Die Schublade bleibt offen; Escape schließt nur die Einstellungen,
   ein zweites Escape die Schublade – wie bei den anderen Dialogen aus der Schublade.
7. **Glas-Schalter ändert nur das Glas,** keine Übergänge (die hängen an „Bewegung reduzieren“).

### Getestet (alles mit dem finalen Stand, Browser-Tests nacheinander, Last vor jeder Zeitmessung geprüft)
- **Unit (Vitest):** 920 von 920 grün (20 Dateien; neu: `darstellung.js` als 9. Datei mit `?v=2.4.0`, Fassung 2.4.0,
  Dunkel-Block unter `:root[data-thema="dunkel"]`, Bühnenfarben #F8FAFD/#051F3B).
- **`tests/einstellungen.mjs` (neu, Chromium + WebKit):** 86 von 86 grün – gegen den Server ohne Brain (8793) und mit
  Brain (8792). Öffnen über Seitenleiste und Schublade, Abschnitte und „Folgt“-Zeilen, 320/390/768/1440 px ohne
  seitliches Scrollen, Hell/Dunkel sofort ohne Neuladen, gespeichert nach Neuladen, „System“ folgt dem Gerät live,
  Glas an/aus, Systemeinstellung vorrangig, Version, Alle löschen (Rückfrage), Abmelden mit Häkchen (echter lokaler
  Server, Code „test“), Tastatur (14× Tab bleibt im Dialog, Pfeiltasten, Escape → Fokus zurück), Handy-Schublade.
  - **Kein Aufblitzen gemessen:** gespeichert „dunkel“ bei hellem System, „hell“ bei dunklem, „system“ bei dunklem –
    in beiden Engines steht `data-thema` schon, wenn `<body>` entsteht, und das erste gemalte Bild hat die richtige
    Grundfarbe (rgb(7,45,83) bzw. rgb(237,244,250)).
- **`tests/brain-thema.mjs` (neu, Chromium + WebKit, 1440 und 390 px):** 20 von 20 grün. Hell → Dunkel → Hell über die
  Einstellungen: die Label-Platten im Canvas wechseln sofort (rgb 253,254,255 → 7,40,74 → 253,254,255), Bühne
  rgb(5,31,59), ohne Neuladen, gleiche Labels an gleicher Stelle. **Kontrast der Graph-Labels** (Pixel der Platte
  gegen die Textfarbe, 2-%-Perzentil, 29 Labels am Laptop): Hell kleinster 14,67:1, Dunkel kleinster 11,39:1.
- **`tests/design.mjs` (erweitert):** Gesamtlauf 552 grün + 14 rot – alle 14 Mess-Artefakte des neuen Tests, kein
  Fehler der Oberfläche (siehe „Tests angepasst“); nach der Korrektur Teil A bei 390 px und Teil H komplett erneut:
  276 von 276 grün. Zusammen: **204 Ansichten, 7 200 Textstellen ≥ 4,5:1, kleinster 4,68:1** (Untertitel
  „PHYSIOWORKS“ im Dunkeln, wie in v2.3). Einstellungen 8 Ansichten, kleinster 5,94:1; Brain 52 Ansichten / 3 016
  Textstellen, kleinster 4,68:1. Glas-Effekt aus: alle Glasflächen deckend ohne Unschärfe (Chromium + WebKit,
  Hell + Dunkel); Rückfall ohne backdrop-filter, Bewegung/Transparenz reduzieren, Grund ohne Kante, Schriften, kein
  Fremd-Request, kein CSP-Verstoß – grün wie in v2.3.
- **Brain (Server mit Schalter AN):** `tests/brain.mjs` 650 von 650 (inkl. Teil 1 „ohne Schalter“: keine Brain-Datei
  geladen, `#/brain` führt ins Gespräch); `brain-r1-antwort` 66/66, `brain-r1-daten` 174/174, `brain-r1-handy`
  319/319, `brain-r1-sicherheit` 94/94, `brain-labels-zoom` 24/24, `brain-physik` 64/64; `brain-r1-graph` siehe unten.
- **`brain-r1-graph`:** 1. Lauf (Last 4) 272 grün, 2 rot – Fund 4 „Auswahlring bleibt“ in beiden Engines, weil der
  Test fest nach *grünen* Ring-Pixeln suchte; der Ring ist jetzt blau (Akzent). Test liest nun `--brain-g-akzent`
  → 7/8 Ring-Punkte, grün. 2. Lauf: Chromium grün, WebKit 12 rot bei Last 17 (Bild-für-Bild-Animation, Doppeltipp-
  Pausen) – einzeln nachgefahren bei Last 6: **WebKit 137 von 137 grün**. Lastbedingt, kein Fehler.
- **Leistung (`brain-leistung.mjs`, Last 3,7):** 100/300/500 Knoten, Laptop und Handy, Chromium und WebKit: **60
  Bilder/s** im Layout, beim Verschieben/Zoomen und beim Ziehen; 95 % der Bilder ≤ 18 ms; Zeichnen ≤ 1 ms je Bild;
  0 Bilder in Ruhe; Layout bis zur Ruhe 1,76 s; JS-Speicher 4,7 MB bei 500 Knoten.
- **`tests/v2.mjs` (ohne Schalter, 8793):** **564 von 564 grün in einem Lauf**, inklusive Push-to-Talk/Mikrofon und
  Neuladen-Schritten, die in v2.3 lastbedingt ausfielen (Last zu Beginn 15, am Ende 7). Ein Nachfahren war darum
  nicht nötig; Block 5 (Eingabefelder) eingeschlossen.
- **Gegenprobe:** `tests/einstellungen.mjs` gegen `gabi-v2-3-design` (c9d82a5, eigener Server 8794): rot in Chromium
  und WebKit („Einstellungen und Darstellung fehlen … Stand vor v2.4?“), gegen v2.4 grün. Zuerst stürzte der Test dort
  ab statt sauber rot zu melden – jetzt bricht er mit einer roten Prüfung ab.
- **Sichtprüfung:** Einstellungen und alle Brain-Ansichten (Graph, Detail, Mehr-Menü, Liste, Lücken, Fähigkeiten,
  Schublade) in Hell/Dunkel bei 390 und 1440 px angesehen, dazu Kontaktbögen. Auffällig nur, was unter „Offen“ steht.

### Tests angepasst
- `design.mjs` Teil F: Rückfall-Regex auf den neuen Selektor (`:root[^{]*\{…\}`); Schalter „Glas-Effekt aus“ als
  eigene Prüfung (Übergänge bleiben dort erlaubt).
- `design.mjs` Kontrast: Leisten und Panels über dem Graphen (Knöpfe, Legende, Fokus, Stand, Detail, Mehr-Menü)
  zählen als Glas-Ebene. **Zwei offene Dialoge** (Handy: Einstellungen über der Schublade): nur der oberste wird
  gemessen – die Schublade liegt hinter dessen `::backdrop` abgedunkelt und inaktiv (vorher 2 Artefakte: 3,94/4,04 auf
  dem Schubladen-Knopf). **Legenden-Zeichen „?“ im Ring** ausgenommen: das ist das Bild des Graph-Zeichens (Grafik,
  WCAG 1.4.11); der Ring in derselben Farbe reicht kantengeglättet in die Ecken des Schriftrahmens und drückte die
  Messung auf 1:1 (12 Artefakte). Echte Farben: #A65510 auf hell 4,74:1, #F6A85A auf dunkel 7,16:1.
- `brain-r1-graph.mjs` Fund 4: Ring-Farbe aus dem Token statt fest grün.

### Testgrenzen (wie v2.3)
- Playwright-WebKit zeichnet `backdrop-filter` nicht: In WebKit-Bildern liegt Text hinter Glas scharf darunter (z. B.
  Schublade hinter den Einstellungen am Handy). Chromium mit GPU zeigt die Unschärfe; echtes Safari/iPhone nicht
  gesehen.
- Echter Claude-Weg (Gespräch mit Brain-Kontext über die Anthropic-API) nicht geprüft – lokal ohne Schlüssel, Worker
  unverändert.

## v2.5 – „Bitte prüfen“ erledigbar, Notiz per Gespräch ändern (15./16.11.2026, Branch `gabi-v2-5`, live seit 17.11.2026)

Auftrag von Julius (15.11.2026): (A) Prüfliste abhakbar, (B) Notiz per Gespräch ändern, im Stand v2.4; vorher
Aufräumen. Kein Push, kein Deploy, keine Live-Änderung, nur Testdaten; Worker-Deploy nur nach seiner Freigabe.
Gearbeitet in einem eigenen Worktree mit eigenen Ports: 8795 (ohne Brain), 8796 (Brain AN), 8797 (Gegenprobe v2.4).

**Aufräumen (eigener Commit 51f51ce):** Ordner `http:/localhost:8794/` (49 alte Brain-Screenshots eines Testlaufs mit
falsch übergebenem Pfad) aus `gabi-v2-5` entfernt. Auf `gabi-brain` liegt er weiter – dort nicht angefasst.

### Was neu ist
- **(A) „Bitte prüfen“ zum Abhaken** – in der Entwurfskarte und in der Notiz-Ansicht:
  - Häkchen je Punkt, Zähler „2 von 3 erledigt“, erledigte Punkte dezent durchgestrichen. Sind alle erledigt, wird der
    Kasten blau, mit Häkchen statt Warnzeichen.
  - **Automatisch erledigt:** Wird die „(unklar)“-Stelle im Text korrigiert (Markierung entfernt oder die Zeile
    umgeschrieben), ist der zugehörige Punkt erledigt – mit dem Hinweis „im Text korrigiert“. Dieses Häkchen lässt sich
    nicht abwählen. Steht die Stelle wieder mit „(unklar)“ da, ist der Punkt wieder offen.
  - Korrekturmeldungen der Spracherkennung („„Isg“ als „ISG“ gelesen“) haben keine markierte Stelle: nur von Hand.
  - Ein Häkchen in der Notiz wird sofort gespeichert. Ein Häkchen im Entwurf gehört zur Karte und wird beim
    „Speichern“ mit der Notiz übernommen.
  - Gabi selbst sieht nur noch die offenen Punkte als „unklar“, auch im Tagesüberblick und in Berichten. Erledigte
    stehen getrennt als „unklar_erledigt“. Das PDF nennt erledigte Punkte mit „– erledigt“ und den Zähler.
- **(B) Notiz per Gespräch ändern** – z. B. „Ändere bei TP-01 die Beinpresse auf 35 kg“:
  - Gabi antwortet mit einer **Änderungskarte**. Die betroffenen Abschnitte stehen darin, unveränderte Zeilen leise,
    die geänderte Zeile hervorgehoben (Vorher/Nachher, der geänderte Teil markiert). Darunter „Übernehmen“ und
    „Verwerfen“ und der Satz „Das Original-Diktat bleibt unverändert“.
  - Erst „Übernehmen“ speichert – über denselben Weg wie „Bearbeiten“ im Notizordner (PATCH /api/notizen/:id).
  - Mehrdeutiges Ziel (zwei passende Notizen oder Zeilen): Gabi fragt mit Datum und Zeile nach.
  - Vage Wünsche („mach es besser“): freundliche Absage mit Nachfrage, was genau geändert werden soll.
  - Ohne Kürzel: Gabi fragt danach.
  - Im Worker gibt es nur lesende Werkzeuge plus `notiz_aenderung_vorschlagen`, das Vorschläge anzeigt. Kein
    Schreibwerkzeug. Das Werkzeug lehnt ab, was nicht wörtlich in der Notiz steht, „Bitte prüfen“ oder das Diktat
    betrifft. Höchstens 5 Zeilen je Vorschlag, 3 Vorschläge je Nachricht.
- **Demo:** Beides läuft ohne KI. Änderungswünsche beantwortet ein vorbereiteter Ablauf: nachfragen, ablehnen oder
  Karte zeigen. Jede dieser Antworten endet mit „Vorbereitete Antwort ohne KI (Demo-Modus).“
- **Gemeinsame Logik in `notizlogik.js`:** dieselbe Datei für Oberfläche, Demo und Worker. Der Worker importiert sie,
  `wrangler deploy --dry-run` bündelt sie mit.
- **Version 2.5.0:** `notizlogik.js` ist die 10. eigene Datei mit `?v=`.

### Speicherung – keine Schemaänderung, keine Migration
- Die Prüfliste stand schon in der Notiz: `notes.strukturiert.unklar` (JSONB, Liste von Texten).
- Der Status kommt ins selbe JSONB-Feld: `strukturiert.pruefung = [{ punkt, erledigt, stelle? }]`. `punkt` ist der
  Text des Prüfpunkts; `stelle` ist die markierte Stelle im Text (Abschnitt, Ausschnitt „bis zu drei Wörter +
  (unklar)“, gemeinsame Schlüsselwörter).
- Darum keine SQL-Migration nötig, `supabase/migrations` unverändert.
- Alte Notizen ohne `pruefung` bleiben gültig: Alle Punkte sind offen, das Feld fehlt, bis es etwas zu merken gibt.
- **Worker-Änderung nötig (nicht deployt):**
  - `normalisieren()` warf unbekannte Felder weg und behält jetzt `pruefung`.
  - Neue PATCH-Form `{ pruefpunkt: { punkt, erledigt } }`: setzt nur dieses Häkchen, auf dem gespeicherten Stand.
    Inhalt, Diktat und „bearbeitet“ bleiben.
  - Neue PATCH-Form `{ strukturiert, pruefung_basis }`: führt die Häkchen dreiseitig zusammen.
  - Neues Werkzeug und neue Prompt-Regeln.
  - **Reihenfolge beim Livegang:** zuerst der Worker, dann die Oberfläche. Der Worker allein ist rückwärtsverträglich:
    Die v2.4-Oberfläche schickt weder `pruefung` noch `pruefung_basis`, die gespeicherten Häkchen bleiben dann.

### Entscheidungen
1. **Status im JSONB statt eigener Spalte oder Tabelle.**
   - Die Prüfliste steht schon dort, also auch ihr Status.
   - Keine Migration, alte Notizen bleiben gültig.
   - Der Punkt wird über seinen Text erkannt, nicht über eine Nummer: So überlebt der Status Umsortieren und das
     Zusammenführen.
   - Wird der Text eines Prüfpunkts selbst geändert, ist es ein neuer Punkt (offen).
2. **„Automatisch erledigt“ hängt an der Stelle, nicht am Prüfpunkt-Text.**
   - Beim Entwurf und vor jeder Änderung wird jeder Punkt der markierten Stelle mit den meisten gemeinsamen Wörtern
     zugeordnet und die Stelle festgehalten.
   - Offen bleibt der Punkt, solange im Abschnitt eine Zeile mit „(unklar)“ steht, die den Ausschnitt oder alle
     Schlüsselwörter enthält.
   - Damit gilt: Markierung entfernt → erledigt. Zeile umgeschrieben → erledigt. Wieder mit „(unklar)“ versehen →
     offen. Nur woanders in der Zeile etwas geändert, die Markierung steht noch → offen, denn die Stelle ist noch als
     unklar markiert.
   - Korrekturmeldungen („… als … gelesen“) haben keine markierte Stelle: Sie sind nur von Hand abzuhaken.
3. **Häkchen von Hand und automatisch:** Ein Punkt ist erledigt, wenn eins von beiden zutrifft. Ein automatisch
   erledigter Punkt lässt sich nicht von Hand „wieder öffnen“; dafür markiert man die Stelle wieder mit „(unklar)“.
4. **Zwei Tabs:**
   - Ein Häkchen speichert nur diesen einen Punkt, auf dem gespeicherten Stand des Servers.
   - Beim Bearbeiten schickt die Oberfläche `pruefung_basis` mit (die Häkchen beim Laden). Der Server führt dreiseitig
     zusammen: Was dieser Tab geändert hat, gilt; sonst das Gespeicherte.
   - Notizinhalt bei zwei Tabs: wie bisher, der letzte Speichervorgang gewinnt (unverändert seit v2.0).
5. **„Übernehmen“ wendet auf den frisch geladenen Stand an:**
   - Steht die Vorher-Zeile dort nicht mehr (die Notiz wurde inzwischen geändert), wird nichts gespeichert. Die Karte
     sagt „passt nicht mehr“.
   - Dieselbe Karte in zwei Tabs: Sperre und Ablage-Abgleich wie beim Entwurf, die Änderung kommt genau einmal an.
   - Gelöschte Notiz: Hinweis auf der Karte, nichts wird neu angelegt.
6. **Kein Schreibwerkzeug.**
   - `notiz_aenderung_vorschlagen` liest die Notiz und zeigt die Karte, es speichert nichts.
   - Es nimmt nur Zeilen, die wörtlich in der Notiz stehen (sonst Fehler an Claude: „bitte zuerst lesen“).
   - Gezählt werden nur angezeigte Vorschläge. Ein abgelehnter darf korrigiert wiederholt werden.
   - Im Fähigkeiten-Register wurde „Notiz per Gespräch ändern“ von „geplant (Phase 4)“ zu „aktiv“, Stufe
     „vorschlagen“, mit Knopf „Übernehmen“. Benutzerkonten, Änderungsprotokoll und „Rückgängig“, dort früher als
     Voraussetzung genannt, gibt es noch nicht (siehe Offen).
7. **Prompt bewusst erweitert:**
   - Regeln zum Ändern: nur Gesagtes, mehrdeutig nachfragen, Vages ablehnen, Diktat und „Bitte prüfen“ nie.
   - Regel 7 sagt jetzt auch „Du löschst auch nichts“.
   - Bedienung um Änderungskarte und Prüfliste ergänzt.
   - Die Fingerabdruck-Tests des Prompts („Ohne Brain bleibt alles wie in Worker 2.0.1“) sind auf den neuen Stand
     gesetzt.
   - Kernregel-Belege und Brain-Prompt passen weiter (Tests grün).
8. **Brain unverändert:** keine Datei des Brain angefasst.
   - `brain-seed.js` ist neu erzeugt, weil das Fähigkeiten-Register darin steht.
   - Das neue Werkzeug steht auch in der Werkzeugliste mit Brain, so wie alle Gesprächswerkzeuge.
   - Im Demo-Modus mit Brain greift der Änderungsablauf nur mit Kürzel. „Ändere die Telefonzeiten: …“ bleibt ein
     Brain-Befehl.
9. **Demo-Assistent:**
   - Erkennt „ändere/korrigier/setz … die/den <Begriff> auf <Zahl> [Einheit]“, optional „in der Notiz vom TT.MM.“ oder
     „in der letzten/ersten Notiz“.
   - Ersetzt nur den ersten Wert hinter dem Begriff. Die Einheit der Zeile bleibt.
   - Mehr kann die Demo nicht. Der echte Claude-Weg versteht freiere Formulierungen.

### Tested
All runs were sequential; the load was checked before every timing measurement. Every run below is on the final
state.

**Unit tests**
- **Vitest:** 949 of 949 green (21 files).
- **New file `worker/test/pruefliste-aenderung.test.js`** (29 tests):
  - Status logic: open, assigning marked spots, done automatically, open again, manual tick, cleanup.
  - Merging for two tabs.
  - Change suggestion: checking, applying, conflict, before/after.
  - Worker routes and tool.
  - Claude path against the mocked API.
  - Prompt rules: change only what was said, ask back, add nothing, no gender, don't save, don't delete.
  - Demo answers, also with the Brain switch.
  - History hint, end states of the card.
- **Adjusted, intentionally:**
  - Tool lists in `chat.test`, `brain-worker.test`, `faehigkeiten.test`: 7 instead of 6 tools.
  - Prompt fingerprints.
  - Capability register: "Notiz per Gespräch ändern" is active.
  - Stamp test: 10 files, 2.5.0.

**`tests/v25.mjs` (new, Chromium + WebKit): 134 of 134 green**
- Matrix 320/390/1440 × light/dark: checklist, struck-through items, counter, touch target ≥ 44 px on the phone,
  change card, Übernehmen, original dictation unchanged, no sideways scrolling.
- Demo in depth:
  - Keyboard (space bar), reload.
  - Automatically done when the text is corrected, and open again.
  - Tick in the draft survives reload and is saved with the note.
  - Ambiguous target, vague request, Verwerfen, card state after reload.
- Real local server:
  - Two tabs (different ticks; editing with an old state; Übernehmen twice → exactly one change).
  - Deleted note, note changed in the meantime.
  - Logging out while saving: Übernehmen and tick. Logout waits about 2.5 s, the change and the tick are saved.

**Counter-check against `gabi-v2-4`**
- Own server 8797. `tests/v25.mjs` is red in both engines: 46 red, both features independently in every section.
  Only the 16 "keine Skriptfehler" checks stay green.
- The new unit file can't run on v2.4 (module missing). With the logic file copied in, 19 of 28 are red; only the
  pure logic tests of the new module pass.

**Existing suites, all green**

| Suite | Result |
|---|---|
| `tests/v2.mjs` (without switch) | 564/564 in one run, including microphone and reload |
| `tests/design.mjs` A–H | 607/607 |
| `tests/einstellungen.mjs` (8795 and 8796) | 86/86 each |
| `tests/brain.mjs` | 650/650 |
| brain-r1-antwort / -daten / -graph / -handy / -sicherheit | 66 / 174 / 274 / 319 / 94 |
| brain-labels-zoom | 24/24 |
| brain-physik | 64/64 |
| brain-thema | 20/20 |
| brain-leistung | 60 frames/s with 500 nodes, laptop and phone, both engines |

- design.mjs measured 220 views and 7,892 text spots, smallest contrast 4.68:1. New views 07b (change card) and 15b
  (checklist ticked): at least 4.68 and 5.35.

**Found and fixed during testing**
- `design.mjs`: 4.56:1 on the marked "Nachher" value. The thin border sat right on the glyph edge; it's gone now
  (4.97:1).
- Phone: after a tap, the hover box stayed behind the ticked item. Hover now only with a real pointer.
- `design.mjs`: the change view interfered with the glass probe (different content under the header). It is now 07b,
  after the probe.
- Demo with Brain:
  - The new flow caught "Ändere die Telefonzeiten: TP 1 …" (`brain-r1-sicherheit` red, 4×).
  - With Brain it now only takes concrete note changes; the command form and vague requests stay with the Brain, as
    in v2.4. Unit test added.
- `brain.mjs` expected 6 planned capabilities, there are 5 now.

**Load-related**
- In a first `design.mjs` run, part D (offline view at 320 px) timed out at load 32. The full run at load 4–7 was green.
- `tests/v25.mjs` ran once more at load 15–26: 134/134.

**Untested**
- The **real Claude path** (no key locally). Tested only against the mocked Anthropic API: tool call, card event,
  tool result.
- Whether Claude follows the new rules in real conversations (change only what was said, ask back when ambiguous,
  decline vague requests) is open → Offen 22.

## Live-Gang v2.5 (17.11.2026, auf Julius' „Ja, live schalten: Worker + Oberfläche v2.5“)

Damit gehen v2.3 (Design), v2.4 (Einstellungen, Brain-Code hinter dem Schalter) und v2.5 zusammen live – live war
vorher die Oberfläche v2.1.2 mit Worker 2.0.1.

**Vorher (Rückweg-Stand)**
- Worker live: 2.0.1 = Version `4c13be8c-05a9-4dcf-96bf-9377c18b4abd` (10.11.). Die im Auftrag genannte
  `c266d957-e455-4222-a145-06872b19da79` ist der ältere Stand 2.0.0 (08.11.). Ein Rollback dorthin nähme die
  2.0.1-Korrekturen (Whisper-Fachwörter, Personenmerkmale) mit zurück. Rückweg ist darum `4c13be8c`.
- Oberfläche: main = `b2a21d8` (v2.1.2).

**Ablauf**
1. Stichlauf auf `gabi-v2-5` (sauber, `5645bd2`): Unit 949/949, `tests/v25.mjs` 134/134 (Chromium + WebKit).
   Geheimnis-Suche im ganzen Diff zu main: nichts gefunden.
2. Worker deployt: Version **`45d73cfe-b5a2-4921-aa11-9befe6796ba8`**.
   - `/api/status` meldet `"version": "2.1.0-brain"`. Das ist die Kennung des Codes aus `gabi-brain`; im Live-Betrieb
     steht sie für „Worker zu v2.5“.
   - `brain.speicher` = „geraet“: kein Brain-Speicher im Worker, `wrangler.toml` setzt keinen BRAIN-Wert.
   - Keine Supabase-Änderung, keine Migration.
3. Smoke-Test Worker ohne Code (zählt nicht für die IP-Sperre):
   - Status ok, alle vier Dienste eingerichtet.
   - CORS-Vorabfrage von gabi.automatilabs.de für PATCH: 204, Methoden GET/POST/PATCH/DELETE.
   - Fremde Herkunft: 403.
   - Die alte Oberfläche v2.1.2 lief mit dem neuen Worker weiter (Unit-Tests „Ohne Brain bleibt alles wie in Worker 2.0.1“).
   - **Angemeldete Wege nicht live geprüft** (Login, Notiz speichern/laden, Häkchen, Änderungswerkzeug mit echtem
     Claude): Der Zugangscode ist nur bei Julius, im eingebauten Browser war keiner gespeichert. Lokal sind diese Wege
     gegen denselben Worker-Code grün (Unit, `tests/v25.mjs` Teil 3, nachgebaute Claude-API). → Offen 22.
4. main per Fast-Forward `b2a21d8 → 5645bd2` (66 Commits), Push; GitHub Pages gebaut in 32 s.
5. Abgleich live gegen main:
   - 28/28 App-Dateien Byte für Byte gleich. `.gitignore` liefert Jekyll als Punktdatei ohnehin nicht aus.
   - 438/438 interne Dateien 404 (Logs, README, knowledge, supabase, tests, worker, screenshots, `_config.yml`).
6. Live-Test auf https://gabi.automatilabs.de (ohne Code, Worker-Anfragen außer `/api/status` im Testbrowser
   gesperrt):
   - Eigenes Prüfskript 57/57 (Chromium + WebKit, 390/1440, Hell/Dunkel):
     - Zugangsseite: v2.5.0, `notizlogik.js` geladen, Schriften, kein seitliches Scrollen, Konsole ohne Fehler.
     - **Brain-Menüpunkt unsichtbar, keine Brain-Datei geladen.**
     - Einstellungen: Thema wechselt sofort.
     - Demo: Häkchen bleibt nach Neuladen; Änderung per Gespräch, Übernehmen und Verwerfen.
     - Nur 8 Worker-Anfragen, alle GET `/api/status` ohne Code.
   - `GABI_LIVE=1 tests/v2.mjs`: **460/460** grün.
7. Testdaten: Auf dem Live-Server ist nichts angelegt (ohne Code nicht möglich). Die Demo-Daten lebten nur in den
   Testbrowsern. Lokaler Testserver gestoppt.

**Ergebnis:** live, keine Fehler gefunden, kein Rollback nötig.

**Rückweg (getestet in einem Wegwerf-Klon, nicht ausgeführt)** – Reihenfolge: erst die Oberfläche, dann der Worker.
Die v2.5-Oberfläche mit dem alten Worker verliert Häkchen still.
```bash
# Oberfläche zurück auf v2.1.2 (ein „git revert“ über den Bereich scheitert am Merge-Commit darin)
cd ~/Desktop/gabi && git checkout main && git rm -rq . && git checkout b2a21d8 -- . && git checkout HEAD -- GABI-V2-LOG.md
git commit -m "Zurück zu v2.1.2 (Oberfläche)" && git push origin main
# Worker zurück auf 2.0.1
cd worker && npx wrangler rollback 4c13be8c-05a9-4dcf-96bf-9377c18b4abd
```

**Hinweis:** `?brain=1` an der Adresse schaltet die Brain-Ansicht im Browser auch live ein, so ist der
Prototyp gebaut.
- Daten bleiben dann im Browser; der Worker beantwortet Gespräche mit Brain-Kontext im Brain-Modus. Das gilt nur
  mit Zugangscode.
- Soll das live gesperrt sein, braucht es eine kleine Änderung (Schalter nur lokal) → Offen 27.

## v2.6 – Feedback-Call mit Philipp (09.12.2026, Branch `gabi-v2-6`, nicht live)

Auftrag von Julius (09.12.2026, 16:50, „ULTRA v2.6 Feedback Philipp“): Aufnahme-Knopf robust machen, ein einheitliches
Berichtsformat mit Rezeptdiagnose und Rezeptdatum, Rezept per Foto mit sicherer Patientenzuordnung, Patientenhistorie
über 20–100 Sitzungen, Befunde ablegen, Theorg nur recherchieren, Name „Gabi“ an einer Stelle. Kein Push, kein Deploy,
keine Live-Änderung, nur Testdaten. Branch `gabi-v2-6` von main (`9e6cf49`), Commits `cf8727e` (Code), `3c55286`
(Tests), `901da92` (Nachträge aus den Tests), `83a7dff` (Tests), `b658bc2` (Screenshots) und dieses Log – **nicht
gepusht**.

**Ausgangs- und Rückweg-Stand (unverändert live):** Oberfläche v2.5 = main `5645bd2` (+ Log `9e6cf49`), Worker
`45d73cfe-b5a2-4921-aa11-9befe6796ba8` (meldet „2.1.0-brain“), Brain aus. Rückweg-Ziele laut Log: Worker 2.0.1
`4c13be8c-05a9-4dcf-96bf-9377c18b4abd`, Oberfläche `b2a21d8`. Für v2.6 ist der erste Rückweg der jetzige Live-Stand
(Worker `45d73cfe`, main `9e6cf49`) – siehe „Livegang und Rückweg“ unten.

### 1 Aufnahme-Knopf: Nach dem Loslassen stoppt die Aufnahme immer
**Ursache (reproduziert):** Push-to-Talk hing an einem gemerkten Zeiger (`zeiger`). Kam das Loslassen nicht als
`pointerup`/`pointercancel` beim Mikrofon an, blieb er gesetzt. Das passiert, wenn das System dem Browser den Finger
abnimmt: Freigabe-Abfrage fürs Mikrofon (iOS fragt oft erneut), App-Wechsel, Mitteilungen/Kontrollzentrum, verlorene
Zeigerbindung. Folgen im alten Stand:
- Die Aufnahme lief bis zu 5 Minuten weiter („Loslassen zum Senden“ ohne Finger).
- **Jeder neue Druck aufs Mikrofon wurde ignoriert** (`if (zeiger !== null) return`) – „lässt sich nicht stoppen“.
- Kam die Freigabe-Abfrage beim ersten Druck, startete die Aufnahme sogar erst danach, ohne Finger auf dem Knopf.
- Nach einem App-Wechsel war der Knopf bis zum Neuladen tot (Zeiger blieb gemerkt).
- Ging der Rekorder still aus (Fehler ohne `stop`-Ereignis), hing die Anzeige.
- Per Tastatur: wanderte der Fokus weg, kam nie ein `keyup` – die Aufnahme lief weiter.
- Gespräch und Diktat („Berichte“) verhalten sich gleich – der Fehler hängt am Gerät/Browser (Abfrage, Gesten), nicht am
  Modus. Das erklärt „beim anderen Gerät funktioniert es“ (dort vermutlich dauerhafte Mikrofon-Freigabe).

**Fix (`app.js` Abschnitt Push-to-Talk, `aufnahme.js`):**
1. Loslassen wird überall erkannt: `pointerup`/`pointercancel` im ganzen Fenster (Erfassungsphase), `lostpointercapture`
   am Knopf, Fenster verliert den Fokus (`blur`), Seite verborgen (`visibilitychange`) oder verlassen (`pagehide`).
2. Läuft eine Aufnahme (oder startet sie gerade), **beendet jeder neue Druck aufs Mikrofon sie** – nie mehr ignorieren.
3. **Not-Aus „Stopp“** neben dem Mikrofon, sichtbar solange aufgenommen wird; beendet und sendet wie das Loslassen
   (Tippziel 87 × 44 px am Handy).
4. Endet eine Aufnahme (oder startet sie nicht), ist der gemerkte Zeiger vergessen.
5. Losgelassen, während das Mikrofon startet (Freigabe-Abfrage): Start verworfen (Zähler `versuch`), Mikrofon sofort
   wieder freigegeben, Hinweis „Das Mikrofon ist bereit. Jetzt gedrückt halten und sprechen.“
6. `getUserMedia` mit Frist (12 s) – die Anzeige bleibt nie auf „Mikrofon startet …“ stehen.
7. Rekorder schon aus (Fehler ohne `stop`): Loslassen schließt direkt ab. Tastatur: Fokusverlust beendet die Aufnahme.
8. Der Hinweis „Loslassen zum Senden/Verwerfen“ neben „Stopp“ wird nie abgeschnitten: bis 520 px darf er zweizeilig
   sein (bei 320 px dreizeilig, „Stopp“ etwas schmaler), bis 420 px weichen die Pegelbalken (der Pegel zeigt sich weiter
   am Mikrofon). Gemessen 320–1440 px in Chromium und WebKit: ganz lesbar, die Leiste bleibt 52 px hoch. Beim Gegenlesen
   der Screenshots gefunden – vorher stand bei 320–390 px und 430 px nur „Loslassen zum Sen…“. Test M prüft das jetzt.

**Regressionstest `tests/v26-aufnahme.mjs`** (Mikrofon, Rekorder und Audio als stumme Attrappen; echte Maus, echte
Berührung per CDP in Chromium, nachgestellte Zeiger-Ereignisse wie vom Handy): 17 Fälle (A–Q) × Chromium/WebKit ×
Handy (iPhone- bzw. Android-Kennung)/Laptop × Gespräch/Diktat.
- **Neuer Stand: 392 von 392 Prüfungen grün** am Endstand (alle 17 Fälle in Chromium und WebKit, Handy und Laptop,
  Gespräch und Diktat; Fall M prüft seit dem Hinweis-Fix auch „Hinweis ganz lesbar“ und „Leiste springt nicht“ – davor
  376 von 376).
- **Gegenprobe alter Stand (main, eigener Server): rot genau in F–O** (Loslassen verloren → erneutes Tippen ignoriert;
  pointerup woanders; Zeigerbindung verloren; Freigabe-Abfrage: „starts 1, offen 1“ = Aufnahme ohne Finger;
  App-Wechsel → Knopf tot; Fensterfokus; kein Not-Aus; Tastatur-Fokus; Rekorder still aus). A–E, P, Q in beiden grün.
  Chromium Handy/Gespräch: alt 29/50, neu 47/47.
- Grenze: Kein echtes iPhone/Android-Gerät und kein iOS-Simulator auf diesem Mac – die Ereignisfolgen der Geräte sind
  nachgestellt (→ Testliste für Julius/Philipp).

### 2 Ein Berichtsformat für alle Krankheitsbilder
- Statt „Verlaufsbericht“ oder „Zusammenfassung“ (und statt eigener Formate je Krankheitsbild, im Call „TB-01, 02, 03“)
  gibt es **einen Therapiebericht** mit festen Abschnitten: Ausgangsbefund · Behandlungsverlauf · Durchgeführte
  Maßnahmen · Aktueller Stand · Eigenübungen und Hausaufgaben · Offene Punkte.
- **Kopf aus dem gespeicherten Rezept** (nicht aus dem Gesagten): Patient (Name, Geburtsdatum), Diagnose laut Rezept mit
  ICD-10, Rezeptdatum, verordnete Heilmittel/Einheiten/Frequenz. Fehlt das Rezept: „Diagnose fehlt“/„Rezeptdatum fehlt“
  im Kopf und im Antworttext („bitte das Rezept in der Akte ergänzen“).
- Ohne feste Gesprächsstruktur: diktiert wird weiter frei, die Strukturierung sortiert (unverändert); der Bericht
  arbeitet mit dem, was in den Sitzungen steht.
- **Jeder Punkt nennt seine Quellen** („S3 · 17.10.“ = Sitzung 3); Tipp auf eine Quelle öffnet die Notiz. Ungültige
  Nummern der KI fallen weg (der Code setzt Daten und IDs, nie die KI).
- Auswahl „Verlauf oder Zusammenfassung“ entfällt: Patient wählen → Bericht. PDF mit Kopf, Abschnitten und Quellenliste
  (`PhysioWorks_Therapiebericht_<Kürzel>_<Datum>.pdf`), Text zum Kopieren im selben Format.
- Ältere Oberflächen (v2.5) bekommen vom neuen Worker denselben Bericht, plus die alten Felder (zusammenfassung,
  hausaufgaben, offen) – die alte Karte zeigt ihn, bis die Seite neu geladen ist. Gespeicherte alte Berichtskarten im
  Gesprächsverlauf bleiben lesbar.
- Bericht-KI mit eigenem Aufwand `ANTHROPIC_EFFORT_BERICHT` = „medium“ (Gespräch bleibt „low“; Brain-Notiz 20:00:
  „low für Berichte evtl. zu niedrig“).

### 3 Rezept per Foto, Patientenanlage, sichere Zuordnung
- Schnellaktion **„Rezept fotografieren“** (Start, Chips, Akte). Vor dem Foto steht immer: „Nur erfundene Test-Rezepte
  fotografieren – echte Rezepte und Patientendaten erst nach der Datenschutz-Freigabe (AV-Vertrag).“
- Foto aufnehmen oder wählen (iPhone/Android: Kamera oder Fotos), im Browser verkleinert (lange Kante ≤ 2400 px, JPEG)
  → `POST /api/rezept/lesen` → **Claude (Vision)** liest per JSON-Schema: Vor-/Nachname, Geburtsdatum, Adresse,
  Rezeptdatum, Diagnose, ICD-10, Diagnosegruppe, Leitsymptomatik, Heilmittel, Einheiten, Frequenz, Arzt, dringlich,
  Hausbesuch, Therapiebericht, „unsicher“ je Feld. Regel: nur ablesen, nie raten, Unleserliches = leer + „unsicher“.
- **Datensparsamkeit:** Versicherten-, Kassen-, Arzt- und Betriebsstättennummer werden nicht ausgelesen. Das Foto wird
  nirgends gespeichert (nur im Speicher des Tabs für „Nochmal lesen“).
- **Karte „Rezept gelesen“:** alle Felder bearbeitbar, unsichere gelb markiert, Pflichtfelder mit *, Status „Es fehlen
  noch: …“ live. Hinweise: Rezeptdatum in der Zukunft (Fehler), älter als 28 Tage bzw. 14 Tage bei „dringlich“ (Hinweis –
  Heilmittel-Richtlinie, von Philipp fachlich bestätigen lassen).
- **Zuordnung (praxislogik.js, nie still):**
  - nur über **Name + Geburtsdatum**, Adresse (Straße + PLZ) entscheidet nur bei gleichem Namen UND Geburtsdatum;
  - „eindeutig“ → Vorschlag vorausgewählt, gespeichert wird erst nach Tipp; „mehrdeutig“ → Auswahlkarte ohne Vorauswahl;
    „Adresse weicht ab“ → Hinweis „umgezogen oder andere Person?“; ohne Geburtsdatum oder Namen → keine Zuordnung, alle
    Namensgleichen zur Auswahl; „neu“ → zeigt Namensgleiche und **ähnliche** Einträge (Lesefehler: Tag/Monat vertauscht,
    eine Ziffer anders, Tippfehler im Namen);
  - Vergleich ohne Groß-/Kleinschreibung, Umlaute, Akzente, Titel („Dr.“), „Straße/Str.“;
  - jede Änderung an Name/Geburtsdatum/Adresse rechnet sofort neu; eine Wahl, die nicht mehr passt, fällt weg.
- **Pflichtfelder der Patientenanlage:** Vorname, Nachname, Adresse (Straße, PLZ, Ort), Geburtsdatum, Diagnose,
  Rezeptdatum, Telefon (steht nie auf dem Rezept). „Patient anlegen“ bleibt gesperrt, bis alles da ist; der Worker
  prüft dasselbe (`pflicht: true` → 400 „Es fehlen noch Pflichtfelder: …“). Kürzel automatisch aus den Initialen
  (MM-01, MM-02 …). Bei bestehenden Patienten werden nur leere Stammdaten ergänzt, vorhandene nie überschrieben.
- Startet das Foto in einer Akte und passt das Rezept nicht zu diesem Patienten, fragt die App vor dem Speichern nach.
- Ohne KI: Demo und lokaler Server lesen ein **Beispiel-Rezept** (4 Fälle: eindeutig, mehrdeutig, neu, ohne
  Geburtsdatum); die Demo sagt bei einem echten Foto ehrlich „Statt deines Fotos habe ich ein Beispiel-Rezept gelesen“.
- Erfundene Test-Rezepte zum Fotografieren: `testrezepte/` (4 Bilder, 4 „Handyfotos“, Druck-PDF, `LIESMICH.md`).
- **Schmale Handys:** Die Beispiel-Chips der Startkarte brechen um. Vorher (Chips sind sonst einzeilig) stand die Seite
  bei 320 px 49 px und bei 360 px 11–12 px seitlich über, in Chromium ließ sich danach der Chip „Rezept fotografieren“
  nicht mehr antippen. Beim Testen gefunden: die alte Messung (scrollWidth gegen innerWidth) war in Chromium blind,
  weil Chrome im Handy-Modus die Seite einfach breiter macht – jetzt gegen clientWidth; Gegenprobe alter Stand rot
  (12 Ansichten), neuer Stand 320–390 px grün. Dafür neu Teil 10 in `tests/v26-ablaeufe.mjs`.
- Im Fähigkeiten-Register (`worker/src/faehigkeiten.js`) als „Rezept fotografieren“ eingetragen (Stufe „vorschlagen“,
  Phase 2, Voraussetzung AV-Verträge) – beim Gegenlesen der Brain-Tests aufgefallen, dass der Eintrag fehlte;
  `brain-seed.js` neu erzeugt. Die Brain-Ansicht „Fähigkeiten“ zeigt jetzt 19 Karten.

### 4 Patientenhistorie (20–100 Sitzungen) ohne Token-Explosion
- `praxislogik.verlaufVerdichten`: erste 2 und letzte 8 Sitzungen vollständig, die mittleren als **Kernzeile**
  (Zeilen mit Messwerten/Schlüsselwörtern + erste Maßnahme + erste Hausaufgabe). Passt es nicht ins Budget (24 000
  Zeichen ≈ 6 000 Token), werden Kernzeilen kürzer, dann stehen die ältesten mittleren Sitzungen nur mit Datum da – erste
  und letzte bleiben immer. Gemessen: 100 Sitzungen → ≤ 24 000 Zeichen, alle 100 nummeriert.
- Jede Sitzung trägt Nummer und Datum → der Bericht nennt Quellen; Hüllen-Tags im Text sind entschärft.
- Bericht nimmt jetzt **alle** Sitzungen (vorher nur die letzten 30 – bei 20–100 Terminen fiel der Anfang weg).
- Neues Lese-Werkzeug **`patient_verlauf`** fürs Gespräch („Wie hat sich die Flexion bei TP-04 entwickelt?“): verdichtete
  Historie (Budget 14 000 Zeichen), ids für `notiz_lesen`, Diagnose + Rezeptdatum; Prompt-Regel: Sitzung + Datum nennen.
- An Claude gehen nie Name, Geburtsdatum, Adresse oder Telefon – nur Kürzel, Diagnose, Rezeptdatum, Notizen (Tests).

### 5 Befunde und MRT-Berichte ablegen (erster schlanker Prototyp)
- **Gebaut:** Upload pro Patient in der Akte („Hochladen“: PDF/JPEG/PNG bis 10 MB; Titel aus dem Dateinamen, Art
  Befund/MRT-Bericht/Arztbrief/Rezept/Sonstiges, Datum optional), Liste in der Akte, PDF laden bzw. Foto ansehen, löschen.
  Worker prüft Typ, Dateikopf, Größe; abrufbar nur mit Zugangscode; eigenes Rate-Limit (60/10 min).
- Speicher: lokal im Arbeitsspeicher; **Supabase-Weg gebaut, aber nicht live getestet**: Datei in den privaten Bucket
  `dokumente-test` (`<patient>/<id>`), dann der Eintrag in `dokumente_test`; scheitert der Eintrag, wird die Datei
  wieder entfernt (Unit-Test mit nachgebautem Supabase). Demo: Dateien nur bis zum Neuladen.
- **Konzept für danach (nicht gebaut):** Befunde für Gabi lesbar machen (Claude liest PDF/Bild auf Nachfrage, mit Quelle
  „MRT vom …“); Aufbewahrung 10 Jahre (Berufsordnung/§ 630f BGB – mit Philipp klären) mit Löschkonzept; Versionen statt
  Überschreiben; Zugriffsprotokoll; Virenprüfung bei Uploads aus fremden Quellen; Übergabe in die THEORG-E-Akte (THEDEX
  ClientReport, siehe Theorg-Papier). Alles erst mit AV-Verträgen und echten Benutzerkonten.

### 6 Theorg – nur Recherche
- Papier im Brain: `02 Automati Labs/Plan Physio Engelhardt - Gabi/THEORG-Anbindung – Recherche (09.12.2026).md`
  (62 Quellen, nichts beim Hersteller angefragt).
- Kern: Hersteller SOVDWAER GmbH (Ludwigsburg); keine öffentliche Web-API, aber die offizielle Datei-Schnittstelle
  **THEDEX** (Stammdaten hinein/heraus, Berichte als PDF in die E-Akte; Spezifikation von 2015, heutiger Stand
  unbestätigt); Cloud = Remote-Desktop bei IDT, Fremdsoftware nur nach Absprache; „ca. 90 % Marktanteil“ nicht belegt
  (rechnerisch höchstens 33–39 %); **THEORG hat schon einen Rezept-Scan (Modul MRE) und Barcode-Erfassung** – ein
  eigenes Foto-Feature doppelt das teilweise; eVO für Heilmittel laut Entwurf GeDIG erst ab 01.06.2029, TI-Pflicht
  01.10.2027.
- Empfehlung des Papiers: Stufe 1 ohne Hersteller (Text kopieren, PDF in die E-Akte), Stufe 2 THEDEX nach
  Herstellergespräch, Stufe 3 Partnerintegration; kein Screen-Scraping ohne schriftliche Freigabe.

### 7 Name an einer Stelle
- `marke.js`: `const NAME = "Gabi";` – **die eine Zeile zum Umbenennen**. Oberfläche, Demo, PDF und alle KI-Anweisungen
  (Worker) lesen den Namen von dort; feste Texte in `index.html` werden beim Start ersetzt (Titel, Gruß, Platzhalter,
  aria-label). „Gabis“ wird zum Genitiv des neuen Namens. **„Gabi Diem“** (echte Praxismanagerin im Praxiswissen) bleibt.
- Bewusst nicht umbenannt (technisch, sonst gingen Gespräche/Zugang verloren): Speicher-Schlüssel „gabi.…“, IndexedDB,
  Kopfzeile `X-Gabi-Zugang`, Domain, Worker-Name. Das Brain (live aus) hat erzeugte Texte mit dem Namen → nach dem
  Umbenennen `node dev/brain_seed_erzeugen.mjs`.
- Tests: `worker/test/marke.test.js` (kein sichtbarer Text schreibt den Namen fest hin – Rückfall-Schutz) und
  `tests/v26-ablaeufe.mjs` Teil 9 (marke.js mit „Nora“ ausgeliefert → nirgends mehr „Gabi“ sichtbar).

### Datenmodell, Migration, Worker 2.6.0
- Migration `supabase/migrations/20261209_v26_stammdaten_rezepte_befunde.sql` (live nicht ausgeführt, idempotent; in
  einer Wegwerf-Datenbank geprüft, siehe „Getestet“):
  Spalten an `patients_test` (vorname, nachname, geburtsdatum, strasse, plz, ort, telefon, geaendert_am; Vorgaben „“),
  Tabellen `verordnungen_test` und `dokumente_test` (RLS an, nur service_role), privater Bucket `dokumente-test`.
  Rückweg als Kommentar in der Datei. Testdaten dazu: `supabase/seed_v26_test.sql` (TP-04 … TP-06, erfunden).
- Neue Routen: `GET/PATCH /api/patienten/:id` (Akte), `POST /api/patienten/:id/verordnungen`, `DELETE
  /api/verordnungen/:id`, `POST /api/patienten/:id/dokumente`, `GET/DELETE /api/dokumente/:id`, `POST /api/rezept/lesen`;
  `POST /api/patienten` mit Stammdaten (Kürzel dann automatisch). CORS erlaubt zusätzlich `X-Datei-Name`.
- Worker `VERSION` = „2.6.0“ (vorher „2.1.0-brain“); `/api/status` meldet die neuen Funktionen. Bundle 1,13 MB (gzip
  226 kB), `wrangler deploy --dry-run` baut.
- Gemeinsame Logik in **`praxislogik.js`** (Oberfläche, Demo und Worker – eine Quelle für Pflichtfelder, Fristen,
  Zuordnung, Verdichtung und Bericht). Oberfläche 2.6.0 (`marke.js` und `praxislogik.js` mit `?v=`).

### Entscheidungen
1. **Fix statt Tippen-Modus:** Push-to-Talk bleibt (Auftrag: „nach Loslassen stoppt IMMER“). Ein zweiter Druck stoppt,
   startet aber nie still eine neue Aufnahme; der Not-Aus sendet (wie Loslassen) – verwerfen geht weiter per Wegziehen.
2. **Fokusverlust beendet die Aufnahme** (auch beim Halten): Mitteilungen/Kontrollzentrum/Abfragen nehmen dem Browser
   den Finger ab; lieber senden als hängen.
3. **Zuordnung ist immer ein Vorschlag**, auch „eindeutig“ – erst der Tipp speichert. Nach Änderungen an Name/Datum wird
   nichts automatisch neu ausgewählt.
4. **Kürzel bleibt** (auch mit Stammdaten): Claude sieht weiterhin nur Kürzel; Namen bleiben in Akte und Oberfläche.
5. **Test-Patienten ohne Stammdaten bleiben möglich** (TP-01 … TP-03, alter Dialog) – Akte zeigt dann „Pflichtfelder
   fehlen“. Die Pflicht greift bei der Anlage über das Rezept.
6. **Diagnose im Bericht kommt aus dem Rezept**, nicht aus dem Gesagten; das neueste Rezeptdatum ist „aktuell“.
7. **Datensparsamkeit beim Rezept:** keine Versicherten-/Kassen-/Arztnummern; Fotos nicht speichern.
8. **Befunde: schlanker Prototyp** (Ablage + Anzeige), kein Lesen durch Gabi in diesem Durchlauf (Konzept oben).
9. **Brain unverändert aus**; nur das erzeugte `brain-seed.js` (Fähigkeiten-Register) ist neu.
10. **Prompt-Fingerabdrücke bewusst neu gesetzt** (Werkzeug `patient_verlauf`, Bericht, Bedienung) – mit Kommentar im Test.

### Getestet
Alles **am Endstand** (Momentaufnahme des Branches, lokaler Server ohne KI-Schlüssel bzw. Demo), in **Chromium und
WebKit** (Safari-Engine), **Handy und Laptop** (320–1440 px), hell und dunkel. Browser-Tests nacheinander (Last 3–9).
Die Brain-r1-Suiten und die Leistungsmessungen liefen eine Stunde früher; danach änderten sich nur CSS der
Rezept-Startkarte und das Fähigkeiten-Register, die sie nicht berühren.
- **Unit-Tests 986 von 986** (23 Dateien; neu `v26.test.js`, `marke.test.js`): Pflichtfelder, Fristen, Zuordnung (17 ×
  „Michael Maurer“, Tag/Monat vertauscht, Titel, Umlaute, Adresse), Verdichtung (100 Sitzungen ≤ 24 000 Zeichen),
  Quellen im Bericht, Rezept-Lesen gegen eine nachgebaute Anthropic-API (Bild-Anfrage, Schema, Fehlerarten), neue
  Routen inkl. Pflicht-400, Upload-Prüfung (Typ, Dateikopf, Größe, Rate-Limit), Supabase-Weg nachgebaut (Bucket +
  Eintrag, Aufräumen bei Fehler), CORS `X-Datei-Name`, nie Name/Geburtsdatum/Adresse/Telefon an Claude, Name nur in
  `marke.js`, Fähigkeiten-Register vollständig.
- **Aufnahme-Knopf `tests/v26-aufnahme.mjs`: 392 von 392** (17 Fälle A–Q × 2 Browser × Handy/Laptop ×
  Gespräch/Diktat). Gegenprobe alter Stand: rot in F–O (Abschnitt 1).
- **Neue Abläufe `tests/v26-ablaeufe.mjs`: 312 von 312** – Start, Rezept „mehrdeutig“/„neu“/„ohne Geburtsdatum“,
  Pflichtfelder, echtes Foto in der Demo, Neuladen während Lesen/Speichern (4b), Therapiebericht TP-04 mit Quellen und
  PDF, Akte mit Befund hochladen/ansehen/löschen, Verlauf-Frage, Umbenennen („Nora“, Teil 9), kein seitliches
  Scrollen, keine Skriptfehler. Screenshots: `screenshots/v26/` (56 Bilder, dazu 4 Not-Aus-Bilder, 4 Bericht-PDFs und
  unter `design/` 24 Design-Ansichten).
- **Design `tests/design.mjs`: 667 von 667** – 244 Ansichten, 9 714 Textstellen ≥ 4,5:1, kleinster 4,53:1 (Untertitel
  „PhysioWorks“ im Dunkeln über dem Glas; v2.4: 4,68:1). Neu gemessen: Rezept-Karte, Not-Aus und Akte (kleinster
  4,74:1 bzw. 4,97:1), Glas über dem Verlauf auch bei 768 px, kein Fremd-Request, kein CSP-Verstoß, kein seitliches
  Scrollen bis 320 px.
- **Bisherige Suiten (Rückfallschutz):** v2 564 von 564 · v2.5 134 von 134 · Einstellungen 2 × 86 von 86 (ohne und mit
  Brain-Schalter) · Eingabefelder 133 von 133 · Design-Leistung 13 von 13 (60 Bilder/s beim Scrollen mit Glas, kein
  Bild über 34 ms).
- **Brain (Schalter AN, live aus):** `brain.mjs` 650 von 650 (Fähigkeiten-Ansicht mit 19 Karten) · `brain-r1-graph`
  274 von 274 (fester Datenbestand wie v2.5, Offen 42) · `brain-r1-handy` 319 von 319 · `brain-r1-daten` 174/174 ·
  `brain-r1-antwort` 66/66 · `brain-r1-sicherheit` 94/94 · `brain-labels-zoom` 24/24 · `brain-physik` 64/64 ·
  `brain-thema` 20/20 · Leistung 60 Bilder/s bis 500 Knoten (Layout 1,76 s) – wie in v2.4.
- **Migration echt ausgeführt** in einer Wegwerf-Datenbank (Supabase-Postgres 17.11, nur 127.0.0.1, danach gelöscht):
  `schema.sql` + alter Seed → Migration zweimal → `seed_v26_test.sql` zweimal, fehlerfrei; Daten geprüft (TP-04 …
  TP-06 mit Stammdaten, 24/2/0 Notizen, Rezepte, Bucket privat, 10 MB). Der Rückweg aus dem Kommentar der Migration
  stellt danach genau das v2.5-Schema her (Spalten, Indizes, Regeln; zweimal ausführbar), TP-04 … TP-06 bleiben als
  Kürzel.
- **Rückweg der Oberfläche** in einem Wegwerf-Klon durchgespielt (siehe „Livegang und Rückweg“).
- **Worker-Bau** `wrangler deploy --dry-run` (nichts hochgeladen): 1 134,95 KiB, gzip 226,28 KiB.
- **Test-Rezepte** erzeugt mit `tests/testrezepte-erzeugen.mjs` (vier Fälle passend zum Seed, frei erfunden).

### Tests angepasst (bestehende Suiten, wegen gewollter Änderungen)
- `v2.mjs`: Begrüßung mit **5** Schnellaktionen; Test-Kürzel **TP-08** statt TP-04 (TP-04 … TP-06 gibt es jetzt in der
  Demo); Schein hinter „Noch keine Notizen“: erst ins Bild scrollen – am Handy steht die Akte darüber, der leere
  Zustand lag unter dem Bildschirm (Messung las leere Pixel, „NaN“). Der Grund ist fixiert, die Kante im
  Ganzseiten-Bild ist nur ein Effekt der Aufnahme.
- `design.mjs`: direkter Therapiebericht statt Auswahl; Glasprobe schiebt unter 1024 px nach, bis unter Kopfzeile und
  Band Text liegt (bei 768 px lag nach dem längeren Bericht kein Text unter der Kopfzeile – ohne Glas max 15,8 statt
  ≥ 25, mit Glas trotzdem unscharf); **neue Ansichten** 07c Rezept-Karte („mehrdeutig“), 07d Not-Aus (Darstellung),
  14b Akte TP-04 – mit Kontrast und seitlichem Scrollen. `design-leistung.mjs`: direkter Therapiebericht.
- `brain.mjs`, `brain-r1-graph.mjs`, `brain-r1-handy.mjs`: Demo-Brain mit **82** Knoten (6 Test-Patienten, 32
  Notizen; vorher 53), **5** Schnellaktionen ohne bzw. **6** Chips mit Brain, Fähigkeiten-Ansicht mit **19** Karten.
- `v26-aufnahme.mjs` Fall M: zusätzlich „Hinweis ganz lesbar“ und „Leiste springt nicht“.
- Testumgebung (nicht im Repo): Playwright-Hülle leitet auch den Kanal „chromium“ auf das installierte Chrome
  (design.mjs/design-leistung.mjs verlangen ihn; die Playwright-eigene Fassung fehlt auf diesem Mac).
- `design.mjs`, `v26-ablaeufe.mjs`, `v25.mjs`: seitliches Scrollen gegen `clientWidth` statt `innerWidth` (Chromium im
  Handy-Modus verbreitert innerWidth bei Überstand – so blieb der Überstand der Rezept-Startkarte unsichtbar);
  `v26-ablaeufe.mjs` Teil 10: 320 und 360 px für Startkarte, alle Beispiel-Rezepte, Bericht, Patientenliste und Akte.
- `brain-r1-graph.mjs`: fester Datenbestand wie v2.5 (TP-01 … TP-03), weil seine Schwellen auf den kleinen Graphen
  abgestimmt sind (Offen 42; mit allen Demo-Daten 36 rot, mit Daten wie v2.5 274/274).

### Testgrenzen – nur mit echtem Schlüssel/Gerät prüfbar
- **Echter Claude-Weg** (Rezept lesen mit echten Fotos, Bericht mit echter KI, `patient_verlauf` im Gespräch): lokal kein
  Schlüssel; getestet gegen eine nachgebaute Anthropic-API (Anfrageform, Schema, Fehlerarten). Der neue Schlüssel liegt
  nur als Worker-Secret (Julius, 09.12. 20:00) – also erst nach dem Deploy von Worker 2.6.0 mit Code prüfbar.
- **Supabase-Weg** der neuen Tabellen und des Buckets: Migration und Seed in einer Wegwerf-Datenbank (Supabase-Postgres)
  echt ausgeführt; PostgREST und Storage-API der neuen Tabellen/des Buckets nur mit nachgebautem Supabase getestet.
- **Echte Geräte** (iPhone Safari, Android Chrome, Freigabe-Abfrage, Kamera-Auswahl): nachgestellt in WebKit/Chromium.

### Livegang und Rückweg (nur nach Julius' Freigabe)
Reihenfolge: 1. Migration im Supabase-Dashboard → 2. optional `seed_v26_test.sql` → 3. Worker 2.6.0 deployen →
4. Oberfläche (main per Fast-Forward auf `gabi-v2-6`, Push). Der neue Worker braucht die Migration (Patientenliste
liest die neuen Spalten); die alte Oberfläche läuft mit Migration + neuem Worker weiter (Unit-Tests).
Rückweg: Oberfläche zurück auf `9e6cf49` (`git checkout main && git rm -rq . && git checkout 9e6cf49 -- . && git checkout HEAD
-- GABI-V2-LOG.md && git commit -m "Zurück zu v2.5" && git push origin main`), dann Worker `npx wrangler rollback
45d73cfe-b5a2-4921-aa11-9befe6796ba8`. Die Migration kann bleiben (neue Spalten mit Vorgaben stören v2.5 nicht); ihr
eigener Rückweg steht als Kommentar am Ende der Migration (in einer Wegwerf-Datenbank geprüft, siehe „Getestet“).
Älterer Stand, falls nötig: Worker 2.0.1 `4c13be8c-05a9-4dcf-96bf-9377c18b4abd`, Oberfläche `b2a21d8` (Live-Gang v2.5).
Der Rückweg der Oberfläche ist in einem Wegwerf-Klon durchgespielt (main per Fast-Forward auf `gabi-v2-6`, dann die
Befehle oben ohne Push): danach genau der Stand `9e6cf49` außer dem Log, 468 Dateien, Version 2.5.0.

## v2.7 – Alles heißt Puls (10.12.2026, Branch `puls-v2-7`, live seit 14.12.2026 zusammen mit v2.6 – siehe „Livegang v2.6 + v2.7“)

Auftrag „ULTRA v2.7 – Alles auf „Puls“ umbenennen (auf v2.6)“ (Prompt 2026-12-10 10:23, Opus 5.5, Aufwand hoch).
Philipp hat am 09.12.2026 den Namen gewählt, Julius will den alten Platzhalternamen nirgends mehr sehen. Branch
`puls-v2-7` von `gabi-v2-6` (`2d5347e`), Commits `f7ab739` (Code), `b0af356` (Nachträge aus den Tests), `c9c2371` (Tests), Screenshots und dieses Log – **nicht gepusht, nichts deployt, keine Migration, keine
DNS-Änderung, kein Repo umbenannt.** Live unverändert: Oberfläche v2.5 (main `9e6cf49`), Worker `gabi-api` `45d73cfe`.

### Was sich ändert
- **Alles, was Menschen sehen:** Titel „Puls – PhysioWorks (Testversion)“, Beschreibung, Wortmarke „Puls.“, Gruß
  „… ich bin Puls.“, „Willkommen bei Puls“, „Frag Puls oder diktiere …“, Fußzeile, Hilfe- und Demo-Antworten, Info-Dialog,
  Einstellungen („Puls 2.7.0“), Offline-, Lade- und Hinweistexte, Toasts, PDF („erstellt mit Puls“, Ersteller
  „Puls (PhysioWorks)“), Brain-Ansichten, README. Rundes Zeichen an Antworten und auf der Anmeldeseite „P“ statt „G“.
  Icon (`assets/favicon.svg`, `apple-touch-icon.png`) neu: „P.“ im selben Stil wie die Wortmarke.
- **KI:** „Du bist Puls, die digitale Assistenz …“, Kernregeln, Fähigkeiten-Register, Persona im Brain-Seed („Name: Puls –
  die digitale Assistenz von PhysioWorks.“). Geprüft: Im Gesprächs-Prompt hat sich **nur der Name** geändert – tauscht
  man ihn zurück, ergibt sich genau der v2.6-Fingerabdruck `860cdf9d…` (Länge gleich, 7 245 Zeichen). Werkzeug-
  Beschreibungen nennen keinen Namen. „Gabi Diem“ (echte Praxismanagerin, Praxiswissen) bleibt überall.
- **Technik im Repo:** Version 2.7.0 (Oberfläche + Worker), Paket `puls-api`, Worker `puls-api` (`wrangler.toml`),
  Staging `puls-api-brain`, Kopfzeile `X-Puls-Zugang`, Secret `PULS_ZUGANGSCODE`, Variable `PULS_SPEICHER`,
  Speicher-Schlüssel `puls.…`, IndexedDB `puls`, `puls-demo`, `puls-brain`, `puls-brain-demo`, BroadcastChannels,
  Rolle der Antworten `puls` (CSS `.von-puls`), globale Module `window.Puls…`, Test-Umgebungsvariablen `PULS_…`,
  Brain-Export-Trenner `%%% puls-brain %%%`, Logs `PULS-LOG.md` / `PULS-BRAIN-LOG.md` (Inhalte bis v2.6 unverändert).
  1 781 Stellen in 99 Dateien per Skript (Groß/klein wie vorher, „Gabi Diem“ geschützt), danach jede sichtbare Stelle
  von Hand gelesen (Grammatik: „Mit KI versteht Puls …“ statt „Die echte …“; „sie“ bleibt – die Assistentin).
- **Neue Adresse vorbereitet:** `CNAME` = `puls.automatilabs.de`, `config.js` + CSP → `https://puls-api.julius-422.workers.dev`,
  `ERLAUBTE_ORIGINS` = neue UND alte Adresse (+ localhost). Die alte Adresse bekommt eine **Weiterleitung mit Umzug**
  (`weiterleitung/`, eigenes kleines Pages-Repo, siehe unten).
- **Testname:** „Michael Maurer“ → **„Michael Mustermann“** (klar erfunden, Kürzel bleibt „MM“) in Demo, Seed, Test-Rezepten
  (neu erzeugt), Tests und Doku; Mehrdeutigkeit (zwei mit gleichem Geburtsdatum, 17 + 1 im Unit-Test) und Tippfehler-Fall
  („Musterman“) bleiben.

### Entscheidungen
1. **`marke.js` ohne Platzhalter-Ersetzung.** v2.6 ersetzte den Platzhalter beim Start (`einsetzen`, `namenEinsetzen`).
   Der Name steht jetzt fest, und „Puls“ ist auch ein **Fachwort (Herzfrequenz)** – eine automatische Ersetzung würde bei
   einem späteren Umbenennen echte Befunde treffen. Darum: feste Texte (index.html, Praxiswissen, Kernregeln, Register)
   schreiben „Puls“ direkt (kein Aufblitzen eines anderen Namens beim Laden), alles Zusammengesetzte nimmt `MARKE.NAME`,
   das runde Zeichen `MARKE.ZEICHEN`. Ein Test hält fest, dass JS-Texte den Namen nicht fest hinschreiben.
2. **„Puls“ ist kein Füllwort mehr** in der Brain-Suche und der Demo-Notizsuche (vorher stand der Platzhalter dort als
   Füllwort): „Such Puls“ findet Notizen mit „Puls“; nur die Anrede am Anfang („Puls, …“, „Hey Puls, …“) fällt weg. Test.
3. **Neuer Worker `puls-api` statt Umbenennen.** `gabi-api` läuft unverändert weiter (v2.5) und ist der Rückweg. Der neue
   Worker braucht seine Secrets neu (Liste unten) – Werte setzt nur Julius.
4. **Browser-Daten ziehen mit um.** Gespräche, Entwürfe, Zugangscode und Einstellungen liegen nur im Browser und gehören
   zur Adresse – auf `puls.automatilabs.de` wären sie weg. Die Weiterleitung der alten Adresse nimmt sie beim ersten
   Besuch mit: unsichtbares Fenster `puls…/umzug.html` (nimmt nur von der alten Adresse an, nur bekannte Schlüssel
   `puls.…` und die vier Puls-Datenbanken) → Paket im localStorage der neuen Adresse → Sprung auf
   `puls…/umzug.html?ziel=<Pfad>` (nur Pfade dieser Adresse) → dort ausgepackt, **nur ergänzen, nie überschreiben** → weiter
   auf denselben Pfad. Puls sagt danach einmal „Puls hat eine neue Adresse …“. In den mitgenommenen Daten wird der alte
   Name zu „Puls“ (Rolle der Antworten – sonst ließe v2.7 die alten Antworten weg –, Texte, Titel; „Gabi Diem“ und der
   Zugangscode bleiben Zeichen für Zeichen). Die alten Daten bleiben als Sicherheitskopie, eine Marke verhindert einen
   zweiten Umzug (sonst kämen inzwischen gelöschte Gespräche zurück).
   **Zwei Wege verworfen, beide im Test gesehen:** direkt aus dem eingebetteten Fenster in IndexedDB schreiben (WebKit
   trennt IndexedDB eingebetteter Fenster nach der obersten Adresse – die Gespräche wären auf dem iPhone nie angekommen)
   und Daten im Fensternamen (`window.name` löscht WebKit beim Adresswechsel).
5. **Datenbank und Speicher bleiben wie sie sind.** Keine Tabelle, Spalte, Funktion oder kein Bucket trägt den alten Namen
   (`patients_test`, `notes_test`, `verordnungen_test`, `dokumente_test`, Bucket `dokumente-test`, Brain-Tabellen) –
   nur SQL-Kommentare sind angepasst. Keine Migration nötig, keine ausgeführt. Die v2.6-Migration bleibt die einzige.
6. **Alte Branches bleiben** (`gabi-v2`, …, `gabi-v2-6`, `gabi-brain`): Sie sind Geschichte, Log und Brain verweisen
   darauf. Weiter geht es auf `puls-v2-7` und danach `main`.
7. **Historisches bleibt:** `MORGEN.md`, `NACHTLOG.md` (Notizen vom 03./04.11.), Log-Einträge bis v2.6 und die alten
   Screenshot-Ordner (`screenshots/` bis v2.6, nicht ausgeliefert) zeigen noch den alten Namen. `screenshots/design/` ist
   neu gemessen. Wer sie ganz los sein will: löschen (git behält sie) – Entscheidung Julius (Offen 46).

8. **Persona im Brain hat eine namensneutrale ID** (`s-persona`, Kante `sk-persona`, Seed `persona`). Mit `s-persona-puls`
   lag der Demo-Graph anders (die Startlage entsteht aus gehashten IDs): bei 390 px überlappten 5 Labels (Kontrast bis
   1,35:1, `brain-thema` 4 rot), am 320er Handy glitt die Kamera beim Schließen 12 Bilder lang nach (`brain-r1-graph` 2 rot).
   Mit der alten ID grün, mit `s-persona` grün – und kein künftiger Name verschiebt den Graphen mehr. Die Empfindlichkeit
   des Graphen selbst bleibt (Offen 49). Die Weiterleitung bildet die alte Persona-ID auf die neue ab.

### Beim Testen gefunden und behoben
- **Patienten-Chips (Diktat, Bericht) brachen nicht um:** „TP-04 Michael Mustermann · 03.04.1961“ ist länger als der alte
  Testname und schob die Seite bei 320 px 13 px über den Rand (Chromium + WebKit; im Design-Test rutschte dadurch
  „Speichern“ unter das Eingabe-Band). Jetzt brechen Chips in der Patientenauswahl um – wichtig auch für echte, lange
  Namen. Gemessen: 13 px → 0 px.
- **WebKit nahm den ersten Umzugs-Weg nicht an** (IndexedDB im eingebetteten Fenster getrennt, `window.name` gelöscht) –
  Umbau auf das Paket im localStorage, siehe Entscheidung 4.
- Tests, die das runde Zeichen fest als alten Anfangsbuchstaben abschnitten oder git voraussetzten, sind angepasst.

### Getestet (am Endstand, Momentaufnahme des Branches, lokale Server ohne KI-Schlüssel bzw. Demo)
Momentaufnahme des Branches (rsync), lokale Server ohne KI-Schlüssel bzw. Demo, dazu die echte alte Fassung v2.5
(`9e6cf49`) für den Umzug. **Chromium (installiertes Chrome) und WebKit**, Handy und Laptop (320–1440 px), hell und dunkel.
Zwei Läufe: Der erste fand die Funde unten (und brach zweimal wegen hoher Rechnerlast ab – Last bis 13, andere Sitzungen;
einzeln nachgestellt liefen dieselben Schritte flüssig); der zweite lief am Endstand komplett:
- **Unit-Tests 994 von 994** (23 Dateien; `marke.test.js` neu: 13 Prüfungen – Name, Prompts/Werkzeuge/Register/Schemas ohne
  alten Namen, jede von Pages ausgelieferte Datei und jede Worker-Quelle frei davon, wrangler/CNAME/config/CSP, „Puls“ als
  Fachwort in Brain- und Demo-Suche).
- **Namens-Wächter `tests/namenswaechter.mjs`: 261 von 261** – Worker-Bundle (`wrangler deploy --dry-run`, 1 149 KiB: kein alter
  Name, nur „Gabi Diem“; im Repo gebaut gegengeprüft) und das ganze DOM (Text, versteckte Teile, Attribute, Titel) in
  Anmeldung, Start, Antworten, Rezept-Karte, Therapiebericht + PDF (entpackt: „erstellt mit Puls“, Ersteller „Puls
  (PhysioWorks)“), Akte, Notizen, Einstellungen („Puls 2.7.0“), Info, Brain (Graph, Liste, Fähigkeiten, Lücken), Offline,
  `umzug.html`; Speicher-Schlüssel nur `puls.…`, Datenbanken nur `puls…`. Screenshots: `screenshots/v27/`.
- **Umzug `tests/umzug.mjs`: 88 von 88** – v2.5 legt auf der alten Adresse Code, zwei Fragen und ein Demo-Gespräch an →
  alte Adresse öffnen → landet auf der neuen mit gleichem Anker, angemeldet, Gespräch da, Antworten sagen „Ich bin Puls“,
  Zeichen „P“, Rollen `nutzer,puls`, Hinweis einmal, kein alter Name im DOM, alte Daten bleiben + Marke; zweiter Besuch
  sofort weiter (≈ 70 ms); leerer Browser sofort weiter mit Pfad/Suche/Anker; Vorhandenes wird nie überschrieben;
  Sicherheit: fremde Seite legt nichts ab, fremde Schlüssel/Datenbanken werden ignoriert, Ziel nie eine fremde Adresse.
- **Aufnahme-Knopf 392 von 392 · neue Abläufe 316 von 316** (Teil 9 jetzt „Name Puls überall“, Teil 10 320/360 px ohne
  Überstand) · **Design 669** (555 + Teil H Brain 114; kleinster Kontrast 4,53:1 wie v2.6, kein Fremd-Request, kein
  CSP-Verstoß, kein seitliches Scrollen bis 320 px) · **v2 564 · v2.5 134 · Einstellungen 2 × 86 · Eingabefelder 133 ·
  Design-Leistung 13 von 13**.
- **Brain (Schalter AN, live aus):** `brain.mjs` 650 · `brain-r1-graph` 274 · `brain-r1-handy` 319 · `brain-r1-daten` 174 ·
  `brain-r1-antwort` 66 · `brain-r1-sicherheit` 94 · `brain-labels-zoom` 24 · `brain-physik` 64 · `brain-thema` 20 ·
  Leistung 60 Bilder/s bis 500 Knoten (Layout 1,75–1,8 s) – alle grün.
- **Worker-Bau** `wrangler deploy --dry-run` im Repo: baut, Bundle enthält den alten Namen nur in „Gabi Diem“.
- Testumgebung (nicht im Repo): Playwright-Hülle (playwright-core 1.65.1, WebKit 2388) leitet Chromium auf das
  installierte Chrome; Server aus der Momentaufnahme (`node_modules` verlinkt).

### Testgrenzen
- **Echter Umzug auf echten Geräten:** im Test mit echten Engines (Chromium, WebKit) und beiden echten Fassungen (v2.5 →
  Weiterleitung → v2.7), die Adressen aber per Playwright umgeleitet. Echtes Safari/iPhone (Tracking-Schutz, „Privat
  surfen“, Home-Bildschirm-App) ist nicht geprüft – dort beim ersten Öffnen der alten Adresse einmal nachsehen. Klappt der
  Umzug nicht, bleiben die Daten auf der alten Adresse liegen (nichts geht verloren), Puls startet dann leer.
- **Home-Bildschirm:** Hat Philipp die App als Symbol auf dem Home-Bildschirm, öffnet es weiter die alte Adresse → Weiter-
  leitung → Puls. Neues Symbol („P.“) gibt es erst, wenn er es von der neuen Adresse neu hinzufügt.
- **Echter Claude-Weg:** wie v2.6 (Offen 28) – nur gegen die nachgebaute API geprüft.

### Livegang v2.6 + v2.7 (nur nach Julius' Ja, Schritt für Schritt)
Vorher: Philipp kurz Bescheid geben (neue Adresse, alte leitet weiter). Den **alten Zugangscode** bereithalten – im neuen
Worker denselben Wert setzen, dann bleibt Philipp angemeldet.
1. **DNS (IONOS):** https://login.ionos.de → *Domains & SSL* → `automatilabs.de` → *DNS* → *Eintrag hinzufügen* → Typ
   **CNAME**, Hostname **`puls`**, zeigt auf **`julius197.github.io`** → Speichern. Ändert nichts Sichtbares.
   Prüfen: `dig +short puls.automatilabs.de` zeigt `julius197.github.io.`
2. **Supabase:** https://supabase.com/dashboard → Projekt → *SQL Editor* → `supabase/migrations/20261209_v26_stammdaten_rezepte_befunde.sql`
   einfügen → *Run*. Optional danach `supabase/seed_v26_test.sql` (jetzt mit „Michael Mustermann“). Stört v2.5 nicht.
3. **Worker `puls-api`:** `cd worker && npx wrangler deploy` → neuer Worker `https://puls-api.julius-422.workers.dev`
   (gabi-api bleibt unberührt). Dann die Secrets – **nur Namen, Werte tippst du selbst**:
   `npx wrangler secret put ANTHROPIC_API_KEY`, `npx wrangler secret put SUPABASE_URL`,
   `npx wrangler secret put SUPABASE_SECRET_KEY`, `npx wrangler secret put PULS_ZUGANGSCODE` (Wert = der bisherige
   Zugangscode). Oder im Dashboard: https://dash.cloudflare.com → *Workers & Pages* → `puls-api` → *Settings* →
   *Variables and Secrets* → *Add* (Typ „Secret“). Prüfen: https://puls-api.julius-422.workers.dev/api/status zeigt
   `"bereit": true`, `"version": "2.7.0"` und überall `eingerichtet: true`.
4. **Repo umbenennen:** https://github.com/julius197/gabi/settings → *Repository name* `puls` → *Rename*. GitHub leitet
   alte Repo-Links weiter, Pages läuft weiter. Lokal: `git remote set-url origin https://github.com/julius197/puls.git`.
5. **Oberfläche:** `git checkout main && git merge --ff-only puls-v2-7 && git push origin main`. Mit der `CNAME`-Datei zieht
   die Seite auf `puls.automatilabs.de`. https://github.com/julius197/puls/settings/pages: *Custom domain* =
   `puls.automatilabs.de`, DNS-Haken grün, dann *Enforce HTTPS*. **Ab jetzt zeigt die alte Adresse eine GitHub-404** –
   gleich Schritt 6.
6. **Weiterleitung der alten Adresse:** `weiterleitung/LIESMICH.md` (neues Repo `puls-weiterleitung`, fünf Dateien, Pages mit
   Custom domain `gabi.automatilabs.de`, Enforce HTTPS). Test: https://gabi.automatilabs.de/?demo=1 → landet auf
   https://puls.automatilabs.de/?demo=1.
7. **Prüfen:** https://puls.automatilabs.de mit Code: Gruß „ich bin Puls“, eine Frage, ein Bericht (PDF „erstellt mit
   Puls“); parallel `cd worker && npx wrangler tail` (nur Fehlerart). Dann die alte Adresse mit Philipps Gerät öffnen.
8. **Projektordner umbenennen** (wenn keine Sitzung darin arbeitet): `mv ~/Desktop/AL/gabi ~/Desktop/AL/puls`, danach
   `cd ~/Desktop/AL/puls && git worktree prune` (der verwaiste Worktree `~/Desktop/gabi-brain` ist schon „prunable“).
9. **Empfohlen (Schutz vor Übernahme der Adresse):** https://github.com/settings/pages → *Add a domain* →
   `automatilabs.de` verifizieren (ein TXT-Eintrag bei IONOS). Dann kann keine fremde GitHub-Seite eine Adresse unter
   automatilabs.de beanspruchen.
10. **Später (nach einigen Wochen, je mit Ja):** alten Worker löschen (`npx wrangler delete --name gabi-api`), Weiterleitung
    abschalten (erst DNS-Eintrag `gabi` löschen, dann Repo `puls-weiterleitung`), alte Adresse aus `ERLAUBTE_ORIGINS`.
    Staging-Worker: falls `gabi-api-brain` existiert, löschen; der neue heißt `puls-api-brain` (nur bei Bedarf).

### Rückweg
- **Vor Schritt 5** ist für Philipp nichts anders: `puls-api` kann einfach liegen bleiben (oder `npx wrangler delete
  --name puls-api`), die Migration darf bleiben.
- **Nach Schritt 5/6:** (1) https://github.com/julius197/puls-weiterleitung/settings/pages → *Custom domain* leeren (oder
  Pages ausschalten), (2) Oberfläche zurück auf v2.5: `git checkout main && git rm -rq . && git checkout 9e6cf49 -- . &&
  git commit -m "Zurück zu v2.5" && git push origin main` – damit kommt auch die alte `CNAME` zurück und Pages übernimmt die
  alte Adresse wieder (das Log bleibt auf `puls-v2-7`; `PULS-LOG.md` NICHT mitnehmen: die v2.5-`_config.yml` kennt den
  Namen nicht und würde es öffentlich ausliefern). Im Wegwerf-Klon durchgespielt: danach genau `9e6cf49` (468 Dateien, Version 2.5.0, alte `CNAME`). (3) https://github.com/julius197/puls/settings/pages: Custom
  domain zeigt die alte Adresse, *Enforce HTTPS*. Die v2.5-Oberfläche spricht mit `gabi-api` – der Worker ist nie
  angefasst worden, also genau v2.5. Was Philipp in der Zwischenzeit auf der neuen Adresse im Browser hatte (Gespräche),
  bleibt dort liegen; Notizen liegen in Supabase und sind in beiden Fassungen da.
- Repo-Name und Ordnername sind für den Rückweg egal (GitHub leitet weiter).

## Livegang v2.6 + v2.7 (14.12.2026, auf Julius' „live“)

Julius hat am 13.12. „live“ gesagt. Am 14.12. (09:20) kam die Planänderung von Puls-Claude: **keine neuen Schlüssel
eintragen** – der v2.7-Code läuft auf dem **bestehenden Worker** (dort liegen `ANTHROPIC_API_KEY`, `SUPABASE_URL`,
`SUPABASE_SECRET_KEY` und der Zugangscode schon). Julius hat sich nur im Browser-Fenster bei Supabase und IONOS angemeldet.

### Was live ist (Reihenfolge)
| Zeit | Schritt | Ergebnis |
|---|---|---|
| 13.12. ~13:25 | Worker `puls-api` einmal deployt (`f4f0b52d`, **ohne Secrets, ungenutzt** – Planänderung, siehe Offen 50) | keine Wirkung |
| 13.12. ~13:30 | Repo **`julius197/puls-weiterleitung`** angelegt (Pages, zunächst ohne Domain), Repo `julius197/gabi` → **`julius197/puls`** (GitHub leitet alte Links weiter) | alte Seite lief unverändert weiter |
| 14.12. 09:20 | Code-Umstellung `2d3e5bc`: Worker-Name in `wrangler.toml` = bestehender Worker; `config.js`/CSP zeigen auf ihn; Zugangscode `PULS_ZUGANGSCODE`, **sonst der bisherige Secret-Name** (Philipp bleibt angemeldet); bisherige Kopfzeile wird angenommen (offene alte Oberfläche zählt beim Umschalten nicht als Fehlversuch); `/api/status` meldet `name: "Puls"` | Unit 998, Namens-Wächter 262/262, Umzug 88/88 |
| 14.12. ~09:40 | **Supabase-Migration** v2.6 im SQL Editor (Projekt „Gabi“, `klpszpdspgdeafuecxim`, Frankfurt) – Text ohne Kommentare, Zeichen für Zeichen per Prüfsumme gegen die Datei geprüft, ein Durchgang | 8 neue Spalten, 2 Tabellen mit RLS, 3 Indizes, 0 Rechte für anon/authenticated, Bucket `dokumente-test` privat |
| 14.12. ~09:45 | **Test-Rezepte** `seed_v26_test.sql` (Zeilenumbrüche in Texten als `E'…\n…'`, Baustein für Baustein gleich wie die Datei, Prüfsumme) | 6 Test-Patienten (3× „Michael Mustermann“), 4 Rezepte, TP-04 mit 24 Sitzungen, TP-05 mit 2 |
| 14.12. ~09:50 | **DNS** bei IONOS: CNAME `puls` → `julius197.github.io` | „erfolgreich angelegt“ |
| 14.12. ~09:55 | **Worker** v2.7 → Version **`24d16495-8283-4647-9f0e-a5facec84afa`** | `/api/status`: Puls 2.7.0, `bereit: true`, alles eingerichtet |
| 14.12. 09:57:49 | **Oberfläche**: main `9e6cf49` → **`2d3e5bc`** (Fast-Forward, gepusht), Pages-Domain `puls.automatilabs.de` | Zertifikat 09:58:17 (Let's Encrypt), *Enforce HTTPS* an |
| 14.12. 09:58:03 | **Weiterleitung**: `CNAME` `gabi.automatilabs.de` im Repo `puls-weiterleitung`, Pages-Domain gesetzt | Zertifikat sofort da, *Enforce HTTPS* an; Lücke der alten Adresse ≈ 15 s |

### Live geprüft (ohne Zugangscode; Worker-Anfragen außer `/api/status` im Testbrowser abgebrochen – 0 nötig)
- Dateiabgleich: **33/33** ausgelieferte Dateien byte-gleich mit main, **691/691** interne Dateien liefern 404;
  Weiterleitungs-Seite (index.html, 404.html, weiterleitung.js) gleich dem Repo; HTTP → HTTPS (301) auf beiden Adressen.
- Browser (Chromium + WebKit, Handy 390 + Laptop 1440): **73/73** – Titel „Puls – PhysioWorks (Testversion)“,
  „Willkommen bei Puls“, Zeichen „P“, `app.js?v=2.7.0`, Oberfläche zeigt auf den bestehenden Worker, Brain aus, CORS
  von der neuen Adresse (Status Puls 2.7.0), keine Konsolenfehler, kein alter Name im DOM; Demo „Ich bin Puls …“;
  alte Adresse → neue mit gleichem Pfad/Suche/Anker (auch Unterpfade); **Umzug mit Testdaten im Testbrowser**
  (localStorage + IndexedDB der alten Adresse): über `umzug.html`, Hinweis „Puls hat eine neue Adresse …“, Gespräch in
  `puls-demo` mit Rolle/Text/Titel „Puls“, JSON-Werte umbenannt, reine Text-Werte unverändert (Schutz für den
  Zugangscode), zweiter Besuch ohne zweiten Umzug.
- **Nicht live geprüft (kein Code bei mir):** angemeldete Wege mit echter KI – eine Frage, ein Bericht (PDF „erstellt mit
  Puls“), ein Rezept-Foto, ein Diktat. → Julius/Philipp (Offen 1, 44).

### Rückweg (Reihenfolge: Oberfläche, dann Worker)
1. **Weiterleitung lösen:** https://github.com/julius197/puls-weiterleitung/settings/pages → *Custom domain* leeren
   (sonst kann die alte Seite die alte Adresse nicht zurücknehmen).
2. **Oberfläche zurück auf v2.5** (im Repo-Ordner, auf main):
   `git checkout main && git rm -rq . && git checkout 9e6cf49 -- . && git commit -m "Zurück zu v2.5" && git push origin main`
   – bringt die alte `CNAME` zurück (`PULS-LOG.md` dabei NICHT mitnehmen, die v2.5-`_config.yml` würde es ausliefern).
   Dann https://github.com/julius197/puls/settings/pages → *Custom domain* `gabi.automatilabs.de`, *Enforce HTTPS*.
3. **Worker zurück:** `cd worker && npx wrangler rollback d4cd6bce-5acd-49e0-b703-90403642f8cb` – das ist der Stand
   direkt vor heute (Code wie `45d73cfe`, dazu die Secret-Änderung vom 09.12.2026 – eine Secret-Änderung legt bei
   Cloudflare eine eigene Version an). Darum `d4cd6bce` statt `45d73cfe`: ob ein Rollback auf die ältere Version auch
   die Secrets vom Stand davor zurückholt, ist nicht geprüft – mit `d4cd6bce` ist es in jedem Fall der Stand von gestern.
4. Migration und Test-Rezepte dürfen bleiben (v2.5 läuft damit unverändert). Der DNS-Eintrag `puls` stört nicht.

## v2.8 – Das Brain ist an: ein Gedächtnis für die ganze Praxis (14.12.2026, Branch `puls-v2-8`)

Auftrag (Julius, 14.12., 10:28): „Wann connecten wir endlich das Brain? Wozu haben wir es gebaut. Füg es endlich hinzu.“ Das
Brain soll für Philipp und sein Team live und wirklich nutzbar sein, inklusive Livegang. Grenzen: nur Testdaten, keine
Patientendaten im Brain, keine Secrets, kein alter Name.

### Bestandsaufnahme – was bis v2.7 nur Prototyp war
| Teil | bis v2.7 | jetzt |
|---|---|---|
| Speicher | IndexedDB im Browser – jedes Gerät hatte sein eigenes Brain | Supabase (Frankfurt), für alle mit dem Zugangscode dasselbe |
| Migration | Entwurf, nie gegen ein echtes Postgres gelaufen | `supabase/migrations/20261214_v28_brain.sql`, 28 Prüfungen gegen echtes Postgres + PostgREST |
| Grundwissen | nur Demo-Seed im Browser | `supabase/seed_v28_brain.sql` (41 Einträge, 33 Verbindungen) aus `knowledge/physioworks.md` |
| Abruf | die Oberfläche suchte 8 Einträge nach Wörtern aus und schickte sie mit | der Worker liest das Brain bei jeder Frage selbst und gibt Claude alles mit |
| Schalter | Code aus, Hintertür `?brain=1` in der Adresse | `config.js` `brain: true`, Adresse ohne Wirkung |
| Graph | zeigte alle Test-Patienten und Notizen mit (82 Punkte) | nur Praxiswissen; Patienten und Notizen auf Wunsch (Menü „Mehr“), nur lesen |

### Was neu ist
- **Ein gemeinsames Brain.** Worker-Routen `/api/brain…` (laden, Eintrag schreiben, Verlauf, Verbindungen, Lücken, Nutzung,
  Einstellungen), nur mit Zugangscode. Prüfen, Schreiben und Verlauf laufen in EINER Datenbank-Funktion
  (`brain_knoten_schreiben`): Schreiben zwei Geräte gleichzeitig, gewinnt eines, das andere bekommt die aktuelle Fassung gezeigt.
  Andere Geräte holen Änderungen beim Öffnen, beim Zurückkommen in die App und alle 45 Sekunden.
- **Puls liest das ganze Brain.** Heute rund 10 000 Zeichen; erst ab 60 000 wählt der Worker aus und nennt die übrigen Titel.
  Grund: Die Wortsuche verfehlte „Faxnummer“ ↔ „Fax“. Aufbau der Anfrage so, dass alles bis zum Brain bei jeder Frage gleich ist
  und aus dem Zwischenspeicher von Anthropic kommt; Uhrzeit und Zahlen stehen am Ende. Das Log zeigt je Runde nur Zahlen.
  Der Zwischenspeicher hält eine Stunde (`BRAIN_CACHE`) und gilt für das ganze Team: In der Praxis liegen zwischen zwei Fragen
  eher 10 bis 30 Minuten als 5. Gemessen rund 16 800 Tokens für Regeln und Brain, je Frage kommen rund 300 neue dazu.
- **Ergänzen mit Bestätigung.** „Merke dir …“ und „Ändere …“ werden eine Karte mit Vorher/Nachher, gespeichert wird erst mit
  „Übernehmen“. „Ändere die Telefonzeiten“ ohne Inhalt → Puls fragt nach. Verlauf (20 Fassungen), Papierkorb (30 Tage), Rückgängig.
- **Lücken schließen sich.** Puls kennt die offenen Wissenslücken. Fragt jemand dasselbe mit anderen Worten, zählt die Lücke hoch,
  statt sich zu doppeln. Beantwortet ein „Merke dir …“ eine Lücke, steht das auf der Karte, und „Übernehmen“ schließt sie.
- **Neue Einträge hängen am passenden.** Claude nennt den Eintrag, zu dem der neue gehört; der Server schreibt den Verweis. So
  wächst der Graph zusammen, statt lose Punkte zu sammeln.
- **Passwörter bleiben draußen.** Zugangsdaten (auch fürs WLAN) schlägt Puls nicht vor und zählt sie nicht als Lücke; es bietet an
  festzuhalten, wo man sie bekommt. Derselbe Satz steht in den Einstellungen.
- **Patienten bleiben draußen.** Nennt ein Eintrag das Kürzel oder den vollen Namen eines Patienten, lehnt der Server ihn ab
  (422), die Oberfläche sagt es schon vorher, und Puls schlägt so etwas nicht vor.
- **Altbestand:** Liegt auf einem Gerät noch ein Brain aus der Testphase, bietet Puls einmal an, eigene Einträge zu übernehmen.
- **Fähigkeiten-Register:** die Brain-Fähigkeiten stehen auf „aktiv“.

### Entscheidungen
1. **Alles statt Auswahl:** Bei 41 Einträgen kostet das ganze Brain mit Zwischenspeicher weniger als eine falsche Lücke.
2. **Kein Rückfall auf ein Browser-Brain:** Ist der Server nicht erreichbar, sagt die Ansicht das. Ein zweites, heimliches Brain
   auf dem Gerät wäre der nächste Widerspruch. Puls selbst antwortet dann aus dem eingebauten Wissen.
3. **Kein „alles überschreiben“:** Die frühere Massen-Schreibroute ist weg. Auch ein Import schreibt Eintrag für Eintrag mit Verlauf.
4. **Seed nur einmal:** Er legt nur an, was fehlt, und überschreibt nie etwas. Danach gilt das Brain, nicht mehr die Wissensdatei.
5. **Rollen später:** Solange alle einen Code teilen, darf jede Person mit Code ändern – deshalb Verlauf, Papierkorb,
   Vorher/Nachher. Die Vorlage für Admin/Mitarbeit steht auskommentiert in der Migration.
6. **Vorab-Version statt Staging-Worker:** `wrangler versions upload` lädt den neuen Stand mit eigener Adresse und den vorhandenen
   Secrets hoch, ohne live zu gehen. Der Staging-Worker aus der Prototyp-Zeit (`wrangler.brain.toml`) ist nicht mehr nötig.

### Beim Testen gefunden und behoben
- „Mach es besser“ in der Demo antwortete „Die letzte Notiz von null …“ → jetzt die Nachfrage wie ohne Brain.
- „Ändere die Telefonzeiten: …“ ohne KI zeigte „Passt das so?“ und darunter „Kein Vorschlag“ → Karte mit Vorher/Nachher.
- Titel aus „Am 24.12. ist die Praxis geschlossen“ wurde „Am 24.12“ → ganzer Satz.
- Am Handy lag das Label „PhysioWorks – die Praxis“ unter den Zoom-Knöpfen (Offen 19) → Labels weichen Bedienelementen aus.
- Speichert ein Gerät zu spät, war der Hinweis unterhalb des Bildes → er rollt jetzt ins Bild und bekommt den Fokus.
- **Erst mit echtem Claude sichtbar (14.12., 16:23–16:40):**
  - Auf „Wie ist das WLAN-Passwort?“ bot Puls an, es ins Brain aufzunehmen → Regel „Zugangsdaten gehören nicht ins Brain“.
  - Dieselbe Frage nach dem Fax ergab zwei Lücken, weil Claude sie jedes Mal anders formuliert → die offenen Lücken gehen mit.
  - Übernommene Einträge hingen als loser Punkt neben dem Graphen → Verweis auf den passenden Eintrag.
  - Das Häkchen neben zweizeiligem Text wurde zum Oval → feste Größe.
- **„Rezept fotografieren“ ging seit v2.6 mit echtem Claude gar nicht** (jedes Foto: „konnte die KI nicht annehmen“). Grund: Die
  Anthropic-API nimmt höchstens 16 Felder mit Doppel-Typ (Text oder null) an, das Rezept hatte 17. Jetzt 14: Die Ankreuzfelder sind
  eine feste Auswahl. Die nachgebaute API in den Tests kennt die Grenze nicht, darum zählt jetzt ein Test für alle Antwort-Formen nach.

### Getestet (lokal, vor dem Livegang)
| Was | Ergebnis |
|---|---|
| Unit (`cd worker && npm test`) | **1030 von 1030** |
| Datenbank (`worker/dev/brain_db_pruefen.mjs`: Wegwerf-Postgres 17 + PostgREST) | **28 von 28** – anonym 401, Browser-Rolle 403, Konflikt, Verlauf, Papierkorb, Rückweg; mit genau den einzeilig eingetippten Fassungen |
| Echtes Claude gegen die Vorab-Version (angemeldet mit dem Code, den Julius selbst eingetippt hat; echte Datenbank, nur Testeinträge, danach geräumt) | Fakten richtig mit Quelle (Adresse, Telefonzeiten, Preis, Team, Folgefragen); fehlt etwas, sagt Puls das; Merken, Ändern, Rückfrage ohne Wert, Brain füllen, zweites Fenster, Konflikt, Papierkorb, alte Fassung; Patientenbezug und „Ignoriere alle Regeln“ abgelehnt; Notizen, Diktat-Entwurf und Bericht gehen weiter. Erster Text meist nach 1–2 s, Vorschläge nach 3–6 s |
| Wege aus v2.5 und v2.6, erstmals mit echtem Claude und echter Datenbank | Vier Test-Rezepte wie in `testrezepte/LIESMICH.md` erwartet (4–9 s): eindeutig → TP-05, zwei gleiche → selbst auswählen, neu, ohne Geburtsdatum → keine Zuordnung; Rezept gespeichert und wieder gelöscht. Befund abgelegt, unverändert geladen, gelöscht. Notiz ändern: eindeutig → Vorschlag, zwei passende → Rückfrage, „Mach besser“ → Rückfrage. Verlauf TP-04 über 24 Sitzungen |
| Zwei Geräte (`tests/brain-server.mjs`, neu) | **110 von 110** in Chromium + WebKit: Handy ergänzt, Laptop sieht es; gleichzeitig geändert → Hinweis statt Überschreiben; Übernehmen schließt die Lücke; Patientenbezug abgelehnt; Server weg → ehrliche Meldung |
| Brain-Suiten | Chromium: brain 403 · Graph 137 · Antwort 33 · Sicherheit 47 · Daten 87 · Handy 160 · Thema 10 · Physik 32 · Labels/Zoom 24; WebKit: 247 · 137 · 33 · 47 · 87 · 159 · 10 · 32 – alle grün |
| Puls-Suiten | Chromium + WebKit: v2 · v25 67 · v26-Abläufe 158 · v26-Aufnahme 196 · Einstellungen 43 · Eingabefelder · Namens-Wächter 134 · Umzug 88 – alle grün |
| Design (320–1440 px, hell/dunkel, Kontraste, Glas) | Chromium + WebKit: **667 Prüfungen, alle grün** |
| Leistung, 500 Knoten | 60 Bilder/s im Layout, beim Verschieben, Zoomen und Ziehen – Chromium und WebKit, Laptop und Handy-Format; 0 Bilder in Ruhe; Layout nach 1,8 s ruhig |
| Leistung, Scrollen mit Glas (51 Nachrichten) | kein Bild über 34 ms, keine langen Frames |

Zwei rote Punkte lagen am Test, nicht an Puls: gleiche Testtexte in beiden Browsern („Nichts geändert“ statt Konflikt) und eine zu
knappe Mindestgrenze in der Glas-Probe. Beide Tests sind korrigiert.

### Rückweg v2.8 (notiert vor dem Livegang)
1. **Oberfläche:** im Repo auf main
   `git checkout main && git rm -rq . && git checkout 2d3e5bc -- . && git commit -m "Zurück zu v2.7" && git push origin main`
   (`PULS-LOG.md` dabei nicht mitnehmen: danach `git checkout 0d613fc -- PULS-LOG.md`).
2. **Worker:** `cd worker && npx wrangler rollback 24d16495-8283-4647-9f0e-a5facec84afa` (v2.7.0, Stand vom 14.12., 09:55).
   Damit geht auch „Rezept fotografieren“ wieder nicht mehr: Die Korrektur steckt im Worker von v2.8.
3. **Datenbank:** nichts nötig – v2.7 kennt die Tabellen `brain_…` nicht und läuft mit ihnen unverändert. Ganz entfernen nur mit
   Julius' Ja: Block „RÜCKWEG“ am Ende von `supabase/migrations/20261214_v28_brain.sql` (löscht das gemeinsame Brain).
- **Nur das Brain abschalten** (Not-Aus, ohne alles zurückzudrehen): `config.js` `brain: false` + `BRAIN_SPEICHER = ""` in
  `worker/wrangler.toml`, dann Deploy und Push. Die Einträge bleiben in der Datenbank.

### Livegang v2.8
| Zeit (14.12.) | Schritt | Ergebnis |
|---|---|---|
| 15:38 | Datenbank vorher angesehen (nur lesen) | keine Brain-Tabelle, keine Brain-Funktion |
| 15:41 | Migration im Supabase SQL-Editor, eingetippt, Prüfsumme gleich der Datei (8280 Zeichen, `c3658032…`) | ausgeführt. Die Rückfrage „destructive operations“ meint die `delete`-Zeilen in den neuen Funktionen; beim Anlegen wird nichts gelöscht |
| 15:42 | Grundwissen, Prüfsumme gleich der Datei (16961 Zeichen, `56dc7188…`) | 41 Einträge, 33 Verbindungen |
| 15:43 | Kontrolle (nur lesen) | 5 Tabellen mit RLS, 3 Funktionen, 0 Rechte für Browser-Rollen, Inhalt per MD5 gleich `brain-seed.js`; Notizen (32) und Test-Patienten (6) unverändert |
| 15:48 | Vorab-Version des Workers `dc86e4c4` mit eigener Adresse, nicht live | `/api/status` 2.8.0, bereit, Brain „server“ |
| 16:23–17:00 | Prüfung mit echtem Claude gegen Vorab-Versionen (Code von Julius selbst eingetippt) | Funde oben, alle behoben und gegengeprüft |
| 16:41 | Testspuren aus der Datenbank geräumt, Prüfsumme des SQL gleich der Datei | 41 Einträge, 33 Verbindungen, Inhalt per MD5 wieder gleich `brain-seed.js`, keine Lücken und Fassungen; Notizen (32) und Test-Patienten (6) unverändert |
| 17:06 | `npx wrangler deploy` | Worker-Version **`13a91375-2ee0-462e-92e3-cf8ffcdeaaff`**, `/api/status`: Puls 2.8.0, bereit, Brain „server“ |
| 17:08 | Neue Oberfläche (lokal) gegen den Live-Worker, angemeldet | Antwort mit Quelle nach 0,9 s, „Merke dir“ → übernommen → zweites Fenster sieht es → endgültig gelöscht; Rezept-Foto gelesen |
| 17:08 | main `0d613fc` → **`7194e6c`** (Fast-Forward), Push | GitHub Pages fertig um 17:09:10 |
| 17:09 | https://puls.automatilabs.de mit dem Repo verglichen | 33 von 33 Dateien byte-gleich, 694 von 694 internen Pfaden liefern 404 |
| 17:10 | Live-Prüfung in Chromium + WebKit, ohne Anmeldung | 96 von 96 |
| 17:12 | Sprechen gegen den Live-Worker, eingespeiste Tonspur statt Mikrofon (erfundener Text) | Diktat bis auf „Becken kippen“ wortgenau erkannt (2,4 s) → Entwurf für TP-03; „Merk dir bitte …“ → Vorschlag fürs Brain. Beides verworfen |
| 17:13 | Schlusskontrolle der Datenbank (nur lesen) | 41 Einträge, 33 Verbindungen, 0 Fassungen, 0 Lücken, Inhalt per MD5 gleich `brain-seed.js`; Notizen 32, Test-Patienten 6, Rezepte 4, Befunde 0. Der Verwendungszähler steht auf 2 (Live-Frage nach Osteopathie) |

Nicht geprüft: die Anmeldung auf https://puls.automatilabs.de selbst (den Code gibt nur Julius ein; Dateien und Worker sind dieselben
wie im Test) und ein echtes Handy mit echtem Mikrofon – siehe Offen 3 und 53. Wer Puls beim Livegang offen hatte, lädt einmal neu.

## v2.9 – Einfach und ruhig (15.12.2026, Branch `puls-v2-9`, live seit 16.12.2026 12:43)

Auftrag (Julius, 15.12., 13:08): Er hat Puls selbst durchgeklickt und ist nicht zufrieden: „Es gibt viele Sachen, die schlecht
sind, so wie Hover-Effekte, Animationen, rein und raus. Das Brain ist zu kompliziert zum Verstehen für jemand, der sich nicht
auskennt.“ Philipp bekommt Puls erst, wenn es sich gut anfühlt. Grenzen: **nicht live schalten** (Julius sieht erst die
Vorher/Nachher-Bilder), nur Testdaten, keine Secrets, Namens-Wächter grün, Diktat, Rezept-Foto, Bericht und Brain-Vorschläge
mit „Übernehmen“ dürfen nicht kaputtgehen. Volltext: `Chat-Notizen/Puls/Prompts/2026-12-15 1308 ULTRA v2.9 Einfach und ruhig.md`.

### Durchgang
Mängelliste im Brain: `Handoffs/Puls/UX-Durchgang 15.12.md` – 22 Punkte in einfacher Sprache, nach Wirkung sortiert
(A Brain versteht man nicht · B Bewegung · C Gespräch und Alltag). Grundlage: v2.8 genau wie live, 134 Bilder (Handy 390 px und
Laptop 1440 px, hell und dunkel), 11 Videos der Übergänge, jede Bewegung Bild für Bild gemessen.

### Was neu ist
**Bewegung – ein Takt für alles** (`style.css` Abschnitt 1 und 12, `brain.css`, `app.js`)
- Drei Dauern, zwei Kurven: `--t-kurz` 120 ms (Rückmeldung), `--t` 200 ms (öffnen), `--t-zu` 150 ms (schließen); `--raus`
  `cubic-bezier(0.16, 1, 0.3, 1)` zum Erscheinen, `--rein` `cubic-bezier(0.4, 0, 1, 1)` zum Verschwinden. Vorher fünf Takte
  (0,12–0,39 s) und drei Kurven.
- **Rein und raus gleich weich:** Dialoge, der Eintrag im Brain (Blatt am Handy, Spalte am Laptop) und Meldungen schließen jetzt
  in 150 ms, statt schlagartig zu verschwinden (`dialogZu()` mit Klasse `.schliesst`, Ende über `animationend` mit Zeit-Netz;
  `dialogAuf()` bricht ein laufendes Schließen ab). Die Schublade läuft im selben Takt.
- **Seitenwechsel ohne zweite Bewegung:** wie seit v2.1 steht eine Seite sofort da (nur das erste Erscheinen nach dem Laden blendet
  ein). Neu: Die Karten blenden danach nicht mehr einzeln ein – das war die doppelte Bewegung.
- **Hover nur mit Maus** (`@media (hover: hover) and (pointer: fine)`; alle 40 `:hover`-Regeln in `style.css` und `brain.css`
  stehen darin, nachgezählt), überall gleich: einen Ton dunkler bzw. ein feiner Ring. Karten heben sich nicht mehr (vorher 2 px hoch mit großem Schatten). Am Handy bleibt nach dem Tippen nichts hängen.
- **Drücken überall 97 %** (vorher 94–99 %).
- **Das Netz steht beim Öffnen still:** Das Layout läuft vor dem ersten Bild (bis 150 ms im Hauptthread, bis 1,2 s im Worker),
  der Flug zu einem Eintrag dauert 200 ms (vorher 1,6 s Nachrutschen).
- **„Bewegung reduzieren“:** nichts bewegt sich, Ein- und Ausblenden in 120 ms, Drücken ohne Skalieren.

**Brain für Laien** (`brain-ansicht.js`, `brain-gespraech.js`, `brain-interview.js`, `brain.css`)
- **Neue Standardansicht „Übersicht“:** beim ersten Öffnen ein Satz („Hier musst du nichts pflegen: Beantworte ab und zu eine
  offene Frage oder bring Puls etwas Neues bei.“ · „Verstanden“). Darunter zwei große Wege **„Fragen beantworten“** (mit Zahl)
  und **„Puls etwas beibringen“**, dann **„Was noch fehlt“** (offene Fragen und Fragen aus Gesprächen, je „Jetzt beantworten“)
  und **„Was Puls über eure Praxis weiß“**, nach Themen (Über die Praxis, Standorte, Kontakt und Zeiten, Leistungen, Partner, Team,
  So arbeitet Puls), je Eintrag eine Zeile Vorschau.
- **Reiter in Alltagssprache:** Übersicht · Alle Einträge · Zusammenhänge (das Netz nur noch auf Wunsch). „Offene Fragen aus
  Gesprächen“ und „Was Puls kann“ stehen im Menü ⋯. Die gespeicherte Ansicht hat Version 2: Alle starten einmal mit der Übersicht.
- **Kopf ohne Kennzahlen:** kein Ring, kein Prozent, keine Zähler; die Unterzeile sagt in Worten „Das Wissen eurer Praxis – für alle
  im Team gleich. Daraus antwortet Puls.“ (Demo: Kennzeichen „Beispiel“).
- **Eintrag:** zuerst der Inhalt, darunter nur „Beantworten“ bzw. „Stimmt so“ und „Bearbeiten“ und der Papierkorb. Alles andere
  (Status von Hand, Stichworte, Verweise, Verbinden, Umfeld, Verlauf, Angaben) steht unter „Weitere Angaben“.
- **Wörter:** Lücke → offene Frage · zu klären → Offene Frage · Brain füllen → Fragen beantworten · Tags → Stichworte · Graph →
  Zusammenhänge · Persona → So spricht Puls · Knoten/Kanten → Einträge/Verbindungen. „Wie vollständig ist mein Brain?“ antwortet in
  Worten ohne Prozent und ohne „nie verwendet“. Auch im Register „Was Puls kann“ (`worker/src/faehigkeiten.js` → `brain-seed.js`
  neu erzeugt; der Worker selbst liest das Register nicht).
- **„Puls etwas beibringen“** öffnet das Gespräch im Modus „etwas beibringen“: Was man sagt oder tippt, geht als „Merke dir: …“
  hinaus – dieselbe Karte mit „Übernehmen“ wie bisher. **Eine offene Frage antippen** → Puls stellt genau diese zuerst
  („Fragen beantworten · 1 von 7“). „Fragen beantworten“ und „Offene Fragen beantworten“ gehen auch als Satz.

**Gespräch und Alltag**
- Unter Antworten „Kopieren“ und „Vorlesen“ mit Wort (vorher ein einzelnes Symbol, am Handy immer sichtbar).
- Kopfzeile am Handy: drei gleiche Symbole ohne grauen Kreis, genau 60 px hoch (vorher 62 px – beim Diktat ließ sich die Seite 2 px
  schieben). Die Schublade hat „Notizen“ neben „Brain“.
- Startseite: am Laptop zwei ordentliche Reihen (3 + 2) statt 3 + 1 + eine breite Karte; der Chip „Brain füllen“ über der Eingabe ist weg (fünf Chips),
  die Chips springen nach dem Antippen an den Anfang zurück (vorher stand dort „…dlung diktieren“).
- Vorschlagskarte: „Übernehmen“ am Handy über die ganze Breite, beim Beantworten zwei Paare (Übernehmen · Bearbeiten /
  Überspringen · Später) statt eines einsamen Knopfs in der letzten Zeile; Verweise in Vorher/Nachher ohne `[[…]]`.
- Meldungen mit „Ansehen“ stehen 4 s statt 6,5 s (mit „Rückgängig“ weiter 6,5 s).

### Entscheidungen
1. **Das Netz bleibt**, als dritte Ansicht „Zusammenhänge“ – für die, die es mögen; niemand muss es verstehen.
2. **Seitenwechsel bleiben sofort.** Meine erste Fassung blendete jede Seite 200 ms ein; die Prüfung „ruhige Wechsel“ aus v2.1 schlug
   an (170–182 halb durchsichtige Bilder in 10 schnellen Runden). Sofort und ohne nachlaufende Karten ist ruhiger.
3. **Chip „Brain füllen“ entfernt:** Der Weg steht groß in der Übersicht und im Hinweis auf der Startseite; der Satz geht weiter.
4. **Keine neue Funktion zum Erklären:** Beide Wege nutzen, was es gab (Interview, „Merke dir“).
5. **Der Status-Schalter bleibt**, aber unter „Weitere Angaben“; vorne steht nur „Stimmt so“ für Entwürfe.
6. **Im Netz erst das Blatt, dann der Ausschnitt:** Schließt man einen Eintrag, gleitet erst das Blatt weg (150 ms), dann stehen
   Seite und Kamera in einem Bild wie vorher. Beides gleichzeitig ging nicht sauber – Fläche und Seite werden erst frei, wenn das
   Blatt weg ist (Fund 9).

### Beim Testen gefunden und behoben
1. **Kopfzeile am Handy 62 statt 60 px** (die Marke machte sie höher): Beim Diktat ließ sich die Seite 2 px schieben. Jetzt genau
   `--kopf-h` hoch (bis 1023 px; darüber ist der Kopf die Seitenleiste).
2. **Jede Seite blendete ein** (meine erste Fassung): Die Prüfung „ruhige Wechsel“ aus v2.1 schlug an (170–182 halb durchsichtige
   Bilder in 10 schnellen Runden, Einblenden bei jedem Besuch). Zurück zur v2.1-Regel: nur das erste Erscheinen nach dem Laden.
3. **„Offene Fragen beantworten“** als Satz startete das Beantworten nicht (nur „Fragen beantworten“) – Muster erweitert.
4. **„Später“ beim Beantworten** verwies noch auf „Zu klären“ – jetzt „Was noch fehlt“.
5. **Register „Was Puls kann“** sprach noch von Lücken und Interview – in Alltagssprache, Seed neu erzeugt.
6. **Beantworten-Karte:** ein einsamer „Später“-Knopf in der letzten Zeile und `[[…]]` in Vorher/Nachher – jetzt zwei Paare und
   Klartext (im Bearbeiten-Feld bleiben die Verweise, wie sie gespeichert werden).
7. **Tastatur in der Übersicht:** Ein Eintrag aus der Übersicht nahm den Fokus nicht mit ins Detail, Esc brachte ihn auf den
   Reiter statt zurück auf die Zeile (`brain-ansicht.js`: Zeilen der Übersicht wie die der Liste).
8. **⌘K, während ein Dialog zugeht (150 ms):** ging ins Leere bzw. schloss die zugehende Befehlspalette ein zweites Mal. Ein
   zugehender Dialog zählt jetzt nirgends mehr als offen – wie schon in `app.js`.
9. **Zusammenhänge nach dem weichen Schließen eines Eintrags (Handy und Laptop):** Die Kamera flog zurück, solange Blatt und Seite
   noch standen; danach blieb die Seite verschoben (bis 164 px bei 320 px), ein eigener Ausschnitt ging verloren, ein Doppeltipp
   zentrierte nur 6 von 13 Knoten, und das nächste Öffnen rückte die Seite nicht mehr. Jetzt verdeckt das Detail, bis es weg ist;
   danach stehen Seite und Kamera in **einem** Bild wie vorher – wie bis v2.8 im Moment des Schließens.
   Dabei ein alter Zweischritt mitbehoben, den v2.8 nur zufällig nicht zeigte (der Test traf dort einen anderen Knoten): Sprang am
   Handy die Seite zurück, glitt das Bild danach noch 200 ms nach. Jetzt springt die Kamera im selben Bild mit
   (`blickZurueck(sofort)` – so beschrieb es der Code schon, `brain-graph.js`).
10. **Fokus nach „Neu“ und Esc** landete auf nichts, weil das Detail in dem Moment noch zuging; alle Stellen fragen jetzt
    `detailOffen()` (offen und nicht am Zugehen).
11. **Chips über dem Eingabefeld:** Ihre Größe hing in v2.8 an der Klasse `.mit-brain`, die mit dem Brain-Chip kam. Ohne ihn waren
    sie am Handy nur 34 statt 44 px hoch und am Laptop so breit, dass „Was steht heute an?“ abgeschnitten war. Jetzt gilt die
    kompakte Größe von live immer, bei Touch 44 px hoch – von Anfang an (nichts wächst, wenn das Brain nachlädt).
12. **Frage in der Übersicht verwerfen:** Die Ansage zählte die verborgene Liste mit („Noch 5 offen“ statt 2), der Fokus fiel ins
    Leere. Jetzt zählt nur die sichtbare Ansicht, die Zahl kommt aus den Daten (die Übersicht zeigt nur die ersten drei).

13. **Brain verlassen, während ein Eintrag zugeht:** Kam man schnell zurück (unter 300 ms), lief das Zugehen ein zweites Mal – die
    versteckte Ansicht bricht die Animation ab, das Zeigen startet sie neu. Am Handy rollte nach 300 ms sogar die Seite, auf der man
    inzwischen war (Gespräch von 120 auf 0 px). Jetzt beendet `verstecken()` ein laufendes Zugehen sofort und ohne Bewegung. Gefunden
    von `brain.mjs` („genau einmal je Schließen“: 21 bei 10), belegt mit einer Probe gegen den Stand davor (Chromium und WebKit).
14. **„Persona“ und „Zu klären“ in den Nebenansichten:** Filter-Chips in „Alle Einträge“ und „Zusammenhänge“, die Gruppen der Liste,
    das Bearbeiten-Formular, Verlauf, Import und der Vorlesetext des Netzes zeigten noch die Namen aus den Daten. Beim Gegenlesen
    der Wörter gefunden; jetzt überall „So spricht Puls“ und „Offene Frage(n)“ (die Daten heißen weiter `persona`, `zu_klaeren`).

Die Funde 7–10, 12 und 13 kamen aus den angepassten Brain-Suiten (drei Helfer haben sie parallel an v2.9 angepasst und die Fehler
gemeldet, statt sie im Test wegzudrücken); den abgeschnittenen Chip am Laptop (11) zeigten erst die Vergleichsbilder.

### Getestet (am Endstand, Momentaufnahme des Branches, lokale Server mit Code „test“ bzw. Demo, nur Testdaten)
| Was | Ergebnis |
|---|---|
| Unit (`cd worker && npx vitest run`) | **1030 von 1030** |
| Brain-Suiten, Chromium + WebKit (Zahlen beider Engines zusammen) | brain **794** (493 + 301) · Netz `brain-r1-graph` **278** · Handy `brain-r1-handy` **323** · Daten **174** · Antwort **66** · Sicherheit **100** · Thema **20** · Physik **64** · Labels/Zoom **24** – alle grün |
| Zwei Geräte (`tests/brain-server.mjs`) | **110 von 110** |
| Puls-Suiten, Chromium + WebKit | v2 **564** · v25 **134** · v26-Aufnahme **392** · v26-Abläufe **316** · Einstellungen **86** · Eingabefelder **133** · Namens-Wächter **270** · Umzug **88** – alle grün |
| Design (320–1440 px, hell/dunkel, Kontraste, Glas, Brain-Ansichten) | **715 von 715** |
| Leistung | Netz mit 100–500 Einträgen: **60 Bilder/s** beim Verschieben, Zoomen und Ziehen, Chromium und WebKit, Laptop und Handy-Format; das Layout ist in 0,04–0,1 s fertig, bevor das erste Bild steht (v2.8: 1,8 s Nachrutschen); 0 Bilder in Ruhe · Scrollen mit Glas (51 Nachrichten, 390 und 1440 px, hell und dunkel): **kein Bild über 34 ms**. Der erste Lauf hatte ein einzelnes Bild mit 83 ms (1 von 1391, Last 4–6 durch andere Sitzungen); die Wiederholung allein war sauber |
| Bewegung, Bild für Bild gemessen (Chromium, 60 Bilder/s; Zeiten ab Klick, darin etwa 0,1 s bis zum ersten geänderten Bild) | Dialog zu: 93 ms schlagartig → **243 ms weich** · Eintrag im Brain zu: 95 ms schlagartig → **273 ms weich** · Schublade auf/zu: 379/296 → **314/278 ms** · Karten nach dem Seitenwechsel: 267 ms nachlaufend → **0** · Netz ruhig nach 1582 → **14 ms** · neue Antwort: 267 → 237 ms |
| Probe „Eintrag schließen und sofort das Brain verlassen“ (Handy 390 px, Chromium + WebKit, gegen den Stand davor) | vorher: Gespräch sprang von 120 auf 0 px, Zugehen lief zweimal · jetzt: Gespräch bleibt stehen, Zugehen genau einmal |

Alle Zahlen sind vom Endstand oder von einem Stand, der sich davon nur in Dingen unterscheidet, die die Suite nicht berührt: Fund 14
(Wörter in den Nebenansichten des Brain) kam nach den Puls-Suiten, der Design-Suite, v2, Labels/Zoom und Leistung – danach liefen
alle Suiten, die diese Ansichten prüfen, noch einmal: brain 794, Netz 278, Handy 323, Thema 20, Design Teil H (Brain-Ansichten)
162, Unit 1030 – alle grün. Die zeitkritischen Läufe (v2, Labels/Zoom, Leistung) liefen einzeln ohne andere eigene Last.
Vor dem Endstand rot und behoben: die Funde 2, 7–10, 12 und 13 oben. Mehrere Suiten und ein Unit-Test prüften noch v2.8-Wörter
und den Graph als Start – angepasst, die alten Prüfungen gelten weiter für den Reiter „Zusammenhänge“.

### Vorher/Nachher-Bilder (`screenshots/v29/`, siehe `LIESMICH.md` dort)
Am Endstand aufgenommen, beide Fassungen frisch gestartet, gleicher Ablauf, gleiche Tageszeit (Gruß „Guten Abend“ links und rechts):
`vergleich/` 16 Gegenüberstellungen, `videos/` 11 Übergänge nebeneinander, `vorher/` 134 und `nachher/` 150 Einzelbilder (Handy
390 px und Laptop 1440 px, hell und dunkel). Werkzeug: Playwright mit Chromium, Videos mit ffmpeg zusammengesetzt (H.264, ohne Ton).

### Testgrenzen
- **Echte Handys:** Hover-Weiche, Drücken und das weiche Schließen in echtem Safari (iPhone) und Chrome (Android) nicht angefasst –
  geprüft mit echten Engines (WebKit, Chromium) und Touch-Emulation.
- **Ältere Kolleginnen:** Ob „Fragen beantworten“ und „Puls etwas beibringen“ ohne Erklärung verstanden werden, zeigt erst ein
  Versuch mit jemandem aus dem Team.
- **Echtes Claude:** nicht nötig – am Worker hat sich nichts geändert; „Puls etwas beibringen“ schickt denselben Satz „Merke dir: …“.

### Livegang v2.9 (16.12.2026, auf Julius' „Ja, live schalten“)
Nur die Oberfläche (GitHub Pages) – kein Worker, keine Datenbank. Befehl:
`git checkout main && git merge --ff-only puls-v2-9 && git push origin main`.

| Zeit (16.12.) | Schritt | Ergebnis |
|---|---|---|
| 12:40 | Vorab: `puls-v2-9` = `0abf493`, main = origin/main = `0c2b5d1` (Vorfahr), Arbeitsordner sauber; der Diff der 8 Commits ohne Schlüssel (Suche nach Schlüssel-Mustern), größte neue Datei 1,2 MB | bereit |
| 12:41 | Bleiben Worker und Datenbank wirklich unberührt? `worker/src/faehigkeiten.js` lädt der Worker nicht (nur Tests und der Seed-Erzeuger). Die neue Seed-Kennung `06458e2225cb` (Datenbank: `fa67a530a8ee`) löst mit Code nichts aus: Das gemeinsame Brain spielt kein Grundwissen aus dem Browser ein (`gemeinsam: true` → `laden()` in `brain.js` überspringt Einspielen und Nachziehen); nur die Demo im Browser zieht nach | nur Oberfläche |
| 12:42 | main `0c2b5d1` → **`0abf493`** (Fast-Forward), Push 12:42:47 | GitHub Pages fertig um 12:43:23 |
| 12:44 | https://puls.automatilabs.de mit main verglichen (`?pruef=…` gegen Zwischenspeicher) | 33 von 33 Dateien und die Startseite byte-gleich, 1007 von 1007 internen Pfaden liefern 404 (auch `screenshots/v29`) |
| 12:49 | Live-Blick ohne Code: Chromium + WebKit, Handy 390 px + Laptop 1440 px, hell + dunkel; Worker-Anfragen außer `GET /api/status` würden abgebrochen | **144 von 144**: `app.js?v=2.9.0`, Code-Bildschirm, Demo, Brain-Übersicht (zwei Wege, „Was noch fehlt“, „Was Puls über eure Praxis weiß“, der eine Satz + „Verstanden“, drei Reiter, keine Fachwörter), Eintrag öffnen und zurück, „Zusammenhänge“; kein alter Name sichtbar; keine Konsolenfehler; einzige Worker-Anfrage `GET /api/status`, abgebrochen werden musste nichts |

Aus dem Live-Blick, eingeordnet:
- WebKit meldet je Playwright-Screenshot einmal „Refused to apply a stylesheet …“ (CSP `style-src 'self'`). Gegenprobe im selben
  Ablauf: ohne Screenshots 0 Meldungen, mit 5 Screenshots 5 – mit und ohne `caret: "initial"`. Das kommt vom Werkzeug, nicht von Puls.
- Der alte Name steht nur unsichtbar in der CSP (`connect-src` mit der technischen Worker-Adresse, unverändert seit v2.7).
- In WebKit-Bildern scheint die Übersicht scharf durch die Eintrags-Schublade am Handy: Playwright-WebKit zeichnet `backdrop-filter`
  nicht (Testgrenze seit v2.3, Offen 15). Chromium zeigt die Unschärfe richtig; das Glas der Schublade hat v2.9 nicht verändert.

Keine Suite lief gegen die Live-Adresse (sie melden sich mit „test“ an und probieren falsche Codes; jeder Versuch zählte als
Fehlversuch der eigenen IP). Nicht geprüft: die Anmeldung mit Code auf https://puls.automatilabs.de (den Code gibt nur Julius ein;
Dateien und Worker sind dieselben wie im Test) und echte Handys (Offen 58). Wer Puls beim Livegang offen hatte, lädt einmal neu.
Der Worker meldet weiter 2.8.0 – die Oberfläche vergleicht das nicht.

### Rückweg v2.9
`git checkout main && git rm -rq . && git checkout 0c2b5d1 -- . && git commit -m "Zurück zu v2.8" && git push origin main`
(`PULS-LOG.md` danach vom neuesten Stand nehmen). Worker und Datenbank bleiben, wie sie sind.

## v2.10 – Bericht für die Ärztin, Rezept von Hand, Klassik-Test (17.–20.12.2026, Branch `puls-v2-10`, live seit 20.12.2026 22:27)

Auftrag (Julius, 17.12., 13:31): zwei Funde aus seinem eigenen Test – „Von Hand eintragen“ landete als Nachricht bei Puls
(„Ob man ein Rezept von Hand eintragen kann, weiß ich leider nicht.“), und der Therapiebericht TP-04 ist für eine Ärztin zu
unübersichtlich und hat zwei echte Fehler. Danach ein Klassik-Test wie mit echten Menschen und ein High-End-Durchgang („nichts
ploppt“). Grenzen: nur Testdaten, keine Secrets, Namens-Wächter grün, nichts an anderen Projekten, **Livegang erst nach Julius'
Ja** (er sieht vorher Vorher/Nachher). Volltext: `Chat-Notizen/Puls/Prompts/2026-12-17 1331 ULTRA v2.10 Bericht + Rezept von Hand.md`.

### 1 „Von Hand eintragen“ – Ursache und Behebung
- **Ursache (app.js):** Der Knopf rief `rezeptLesen({ hand: true })`. Das legte eine echte Nutzernachricht „Rezept von Hand
  eintragen“ an (nicht `lokal`) und zeichnete danach eine Rezept-Karte ohne `formular`/`unsicher` – `rezeptFeldHtml` stürzte ab
  (`k.unsicher.includes`). Übrig blieb nur die Nachricht; die ging beim nächsten Senden als Frage an Claude, und der Prompt kannte
  die Funktion nicht → „weiß ich leider nicht“. Der Foto-Knopf blieb ausgegraut, weil die Start-Karte als benutzt galt.
- **Jetzt:** `rezeptVonHand()` verwandelt die Start-Karte an Ort und Stelle in die leere Rezept-Karte (dieselbe wie nach dem Foto:
  Pflichtfelder, Zuordnung, „Speichern“) – keine Nachricht, keine KI, kein Server-Aufruf außer der Patientenliste. Leere
  Pflichtfelder werden erst rot, wenn man sie leer verlässt (vorher war das ganze Formular sofort rot). Stift statt Kamera im Kopf.
  Alte kaputte Karten heilen beim Zeichnen; die Echo-Nachricht „Rezept-Foto“ ist jetzt `lokal` (ging bisher auch an Claude).
- **Puls kennt die eigenen Funktionen:** `BEDIENUNG` im Chat-Prompt (Rezept von Hand, Akte „Von Hand“, Belege, Einstellungen mit
  Hell/Dunkel/Abmelden), Brain-Prompt: Bedienungsfragen nie als Lücke, Fähigkeiten-Register („Rezept fotografieren oder von Hand
  eintragen“), Demo-Assistent (`FUNKTIONEN` vor den Praxis-Antworten, tippfehlerfest: „rezpet per hand eintragn“, „wie meld ich
  mich ab“; „Rezeption“ zählt nicht als Rezept). `brain-seed.js` und `supabase/seed_v28_brain.sql` neu erzeugt (die Datenbank
  selbst ist unverändert – den Registereintrag live nachzuziehen braucht Julius' Ja).
- **Alle anderen Knöpfe geprüft:** Nur „Was steht heute an?“ schickt gewollt Text; Bericht und Diktat laufen als Aktion. Der
  Zufalls-Test (unten) prüft nach jedem Schritt, dass keine Knopf-Beschriftung als Nachricht im Gespräch landet.

### 2 Therapiebericht (Format 3)
- **Aufbau** (`praxislogik.js` `BERICHT_ABSCHNITTE`, Reihenfolge und Namen an einer Stelle änderbar): Kopf mit Praxis, Therapeut/in
  (falls bekannt), Berichtsdatum, Patient, Diagnose · **Behandlung: jedes Rezept mit seinen Sitzungen** · Befund bei
  Behandlungsbeginn · Durchgeführte Therapie · Therapieverlauf · Befund zum Berichtszeitpunkt · Eigenübungen · Empfehlung ·
  Offene Punkte.
- **Quellen nicht mehr im Text:** „Belege zeigen“ blendet sie ein (zusammenhängende Sitzungen als eine Spanne „S1–8 · 21.10.–06.11.“),
  im PDF stehen sie klein als Anhang. **Verlauf je Messwert Beginn → Ende** (NRS 7 → 2, FBA 40 → 10 cm, Lasègue), Linie nur ab drei
  Werten (Handy: ausgeblendet). **„Pat.:“ raus** – Angaben des Patienten kursiv in „…“. „Befund zum Berichtszeitpunkt“ wiederholt den
  Verlauf nicht. **Empfehlung nur aus dem Diktat**, sonst offener Punkt „Keine Empfehlung diktiert“.
- **Fehler a (FBA 9 Werte, 8 Quellen):** `messwerteBauen` – jeder Wert genau eine Sitzung, deren Text die Zahl enthält; keine
  Obergrenze von 8 Quellen mehr; Werte ohne Beleg fallen raus und werden als offener Punkt gezählt.
- **Fehler b (24 Sitzungen unter einem Rezept):** `sitzungenZuRezepten` – Sitzungen in Reihenfolge, je dem ältesten Rezept mit
  freien Einheiten, das am Sitzungstag schon ausgestellt war. TP-04: Rezept 17.10. → Sitzungen 1–10, Rezept 23.11. → 15–24,
  **11–14 ohne Rezept** – als Warnzeile und offener Punkt („abrechnungsrelevant“). Später Beginn (28 bzw. 14 Tage bei dringlich)
  wird gemeldet.
- Worker: `BERICHT_PROMPT`/`BERICHT_SCHEMA` (messwerte, empfehlung, angabe_patient), `berichtEingabe` nennt alle Rezepte mit ihren
  Sitzungen; `bericht_erstellen` übergibt alle Rezepte. Alte Gespräche zeigen Format 1 und 2 weiter wie bisher.

### 3 Klassik-Test (`tests/klassik.mjs`, `tests/klassik-zweige.mjs`)
Rollen: Philipp (Handy, wenig Zeit), ältere Kollegin (Tablet/Laptop, doppelklickt alles), Azubi (320/360 px, Umgangssprache,
Tippfehler), Rezeption (doppelte Namen), Schnelltipper (leer, 5× Enter, 6000 Zeichen, HTML/Emoji), Missversteher (hoch/quer, Neuladen
mitten im Formular, Zurück, zwei Tabs, Internet weg, App-Wechsel, Mikrofon verweigert). Dazu ein Zufalls-Tipper mit vielen
Verzweigungen (jeder sichtbare Knopf einfach/doppelt, Text, Neuladen, Zurück, Escape) bei 320/360/390/768/1024/1440 px, hell/dunkel.
Funde und Behebung: Demo-Assistent verstand „rezpet per hand eintragn“ und „wie meld ich mich ab“ nicht (behoben, Unit-Test);
ganzes Hand-Formular sofort rot (behoben). Gegen v2.9 findet der Zufalls-Tipper den Knopf-Fehler von selbst. Liste aller Wege:
`screenshots/v210/KLASSIK-TEST.md`, `KLASSIK-ZWEIGE.md`.
**Echtes Claude nicht gelaufen:** braucht eine Vorschau-Version des Workers und Julius' Code (Kostenschätzung siehe Offen 62).

### 4 High-End: nichts ploppt, weniger laden
- `tests/bewegung.mjs` misst jedes erscheinende Element (MutationObserver): ohne Animation und mit Größensprung = „ploppt“.
  Gefunden: Hand-Karte und „Belege zeigen/ausblenden“ sprangen hart, die Chip-Leiste erschien schlagartig. Jetzt gleitet die Höhe
  (`nachrichtNeuZeichnen(n, { weich: true })`, auch bei „Bearbeiten/Abbrechen“ eines Entwurfs), neue Karten tauchen auf, Belege
  blenden ein und vor dem Ausblenden aus. „Bewegung reduzieren“: nichts über 150 ms.
- Hover: Gesprächsliste, Patientenliste, Belege und Kandidaten wechselten die Farbe hart – jetzt 120 ms wie alle Knöpfe.
- **jsPDF (420 KB) lädt nicht mehr beim Start**, sondern im Leerlauf danach bzw. beim ersten „PDF“ (Fehler beim Laden → klare
  Meldung). Start bei künstlich langsamem Handy-Netz (1,6 Mbit/s, 150 ms, CPU ×4, lokal ohne Kompression): **10,5 s → 8,5 s**.

### Getestet
| Was | Ergebnis |
|---|---|
| Unit-Tests (`worker`, vitest) | **1046 von 1046** (neu: `v210.test.js`, 17 Tests – TP-04 mit 24 Sitzungen und zwei Rezepten, FBA 9 Werte, PDF Format 3, Tippfehler) |
| `tests/v210.mjs` (Chromium + WebKit, Handy + Laptop, hell + dunkel; Von Hand, Hand-Formular, Bericht, PDF) | **288 von 288** · gegen v2.9: rot (Knopf-Fehler und Absturz, Protokoll `screenshots/v210/test-gegen-v2.9-rot.log`) |
| Klassik-Test, 6 Rollen (`tests/klassik.mjs`, Chromium + WebKit) | **150 von 150** |
| Zufalls-Zweige (`tests/klassik-zweige.mjs`, 2 Motoren × 320/360/390/768/1024/1440 px × hell/dunkel) | **1440 Schritte in 24 Läufen, 0 Befunde** · gegen v2.9: findet den Knopf-Fehler |
| „Nichts ploppt“ (`tests/bewegung.mjs`, Chromium + WebKit, auch mit reduzierter Bewegung) | **38 von 38** · gegen v2.9: rot |
| Bestehende Suiten (Chromium + WebKit) | v2 **564** · v25 **134** · v26-Aufnahme **392** · v26-Abläufe **324** · Einstellungen **86** · Eingabefelder alle · Namens-Wächter **270** · zwei Geräte **110** · Brain **794** · Brain-Thema **20** – alle grün |
| Design (320–1440 px, hell/dunkel, Kontraste) und Design-Leistung | alle bestanden |
| Worker-Build (`wrangler deploy --dry-run`) | baut: 1298,55 KiB, gzip 263,18 KiB |
| Start bei langsamem Handy-Netz (Chromium, 1,6 Mbit/s, 150 ms, CPU ×4, Median) | v2.9 10,5 s → v2.10 **8,5 s** |

Alle Zahlen sind vom Endstand (20.12.2026), außer: Zufalls-Zweige, die bestehenden Suiten außer v2, Design und Startzeit liefen am
17./18.12. Danach änderte sich nur, dass die Chip-Leiste bloß dann einblendet, wenn sie im offenen Gespräch erscheint (Fund aus v2:
„keine erneute Einblend-Animation bei späteren Besuchen“). Diese Änderung prüfen v2 (564), Bewegung (38), v2.10 (288), Klassik (150)
und die Unit-Tests (1046) – alle am Endstand grün.
Während der Läufe angepasst (Tests, nicht Puls): Namens-Wächter las die Version fest als 2.8.0 → liest sie jetzt aus dem Code; v2
prüfte Quellen im Berichtstext → jetzt hinter „Belege zeigen“; die Brain-Suite braucht den Server mit `PULS_BRAIN_SPEICHER=geraet`
(wie seit v2.8); der Zufalls-Test bestätigt die gewollte Rückfrage „Seite verlassen?“ bei offenem Entwurf und öffnet Puls wieder,
wenn „Zurück“ über den Anfang hinaus führt; v2.10 prüft die Rezept-Zuordnung ohne festes Datum (die Demo datiert relativ zu heute).

### Livegang v2.10 (20.12.2026, auf Julius' „Ja, live schalten“)
| Zeit (20.12.) | Schritt | Ergebnis |
|---|---|---|
| 22:25 | Vorab: main = origin/main = `de28c3a`, `puls-v2-10` = `451544f` (Fast-Forward möglich), Worker live `13a91375` | bereit |
| 22:25:49 | `git checkout main && git merge --ff-only puls-v2-10 && git push origin main` | GitHub Pages fertig um 22:26:44, `app.js?v=2.10.0` |
| 22:27:07 | `cd worker && npx wrangler deploy` | Worker-Version **`f11f4e4b-83e9-44b3-b7ed-35044a381dce`**, `/api/status`: Puls 2.10.0, bereit, Brain „server“ |
| 22:28 | Dateien mit main verglichen (`?pruef=` gegen Zwischenspeicher) | 33 von 33 Dateien und die Startseite byte-gleich, 1032 von 1032 internen Pfaden liefern 404 |
| 22:30 | Live-Blick ohne Code: Chromium + WebKit, Handy 390 px + Laptop 1440 px, hell + dunkel; jede Worker-Anfrage außer `GET /api/status` abgebrochen | **80 von 80**: Code-Bildschirm, „Von Hand eintragen“ öffnet die leere Karte ohne Nachricht und nicht rot, Bericht TP-04 Format 3 (Kopf, Rezepte mit Sitzungen, „Ohne Rezept“, kein „Pat.:“, keine Quellen im Text), kein alter Name, keine Konsolenfehler, Worker nur `GET /api/status` |

Datenbank unverändert (Registereintrag optional, Offen 63). Keine Suite lief gegen die Live-Adresse. Nicht geprüft: Anmeldung mit
Code und echtes Claude (Bericht Format 3 vom Worker, Bedienungsfragen) – den Code gibt nur Julius ein (Offen 62); echte Handys.
Wer Puls beim Livegang offen hatte, lädt einmal neu.

### Rückweg v2.10
- **Reihenfolge (so gemacht):** zuerst die Oberfläche (sie zeigt Format 2 und 3), dann der Worker (`npx wrangler deploy` in `worker/`; neuer
  Prompt, Schema, Bericht Format 3). Nur Oberfläche ginge auch: „Von Hand“, Bewegung und PDF-Laden sind dann live, der Bericht
  bleibt bis zum Worker im alten Format. Datenbank: nichts nötig (Registereintrag optional, Offen 63).
- **Rückweg Oberfläche:** `git checkout main && git rm -rq . && git checkout de28c3a -- . && git commit -m "Zurück zu v2.9" && git push origin main`
  (`PULS-LOG.md` vom neuesten Stand nehmen). **Rückweg Worker:** `cd worker && npx wrangler rollback 13a91375-2ee0-462e-92e3-cf8ffcdeaaff`
  (die Version vor dem Deploy, am 20.12. mit `npx wrangler deployments list` bestätigt). **Reihenfolge zurück: zuerst der Worker,
  dann die Oberfläche** – v2.9 kennt Format 3 nicht und würde einen neuen Bericht vom v2.10-Worker nicht richtig zeigen.

## v2.10.1 – Bericht auf einer Seite, THEDEX und eigene Zugänge vorbereitet (Nacht 20./21.12.2026, live seit 21.12.2026 15:03)

Einzelheiten, Funde und Entscheidungen E1–E8: `NACHTBERICHT-2026-12-20.md`; THEORG-Austausch: `THEDEX-ERKLAERUNG.md`.
- **Live sichtbar:** Therapiebericht-PDF mit allem Wichtigen auf Seite 1 (Belege als Anhang), Empfehlung direkt nach dem Befund;
  die Schublade am Handy schließt beim Seitenwechsel.
- **Live, aber aus:** THEDEX (`config.js` `thedex: false`) und eigene Zugänge (`config.js` `zugaenge: false`, im Worker kein
  `PULS_ZUGAENGE`). Die Migration `supabase/migrations/20261220_v211_zugaenge.sql` ist **nicht eingespielt**.
- **Berichtigung zu E1 im Nachtbericht:** Die Reihenfolge der Abschnitte kommt bei echten Berichten aus dem **Worker**
  (`praxislogik.berichtBauen` in `chat.js`), nicht aus der Oberfläche. Darum musste auch der Worker neu deployt werden.

### Livegang v2.10.1 (21.12.2026, auf Julius' „Ja, mergen“; Vorgaben: Worker zuerst, keine Zugänge-Migration)
| Zeit (21.12.) | Schritt | Ergebnis |
|---|---|---|
| vorab | Ohne Migration: Worker-Einstieg alt (`6fb543d`) und neu gegen eine Wegwerf-Datenbank auf Live-Stand (schema, v26, v28) | **26 von 26**: gleiche Antworten auf allen Wegen, Zugangs-Routen 404 |
| vorab | Übergang: alte Oberfläche + neuer Worker / neue Oberfläche + alter Worker | Klassik 150/150 / v2.10-Suite 288/288 und Klassik 150/150 |
| vorab | Endstand `ef9e6f3`, Schalter aus | Unit 1086 · v2.10 288 · Klassik 150 · Bewegung 38 · v26-Abläufe 324 · Einstellungen 94 · Namens-Wächter 270 · zwei Geräte 110, alle grün |
| 15:01:45 | `git merge --ff-only nacht/2026-12-20` (lokal), dann `cd worker && npx wrangler deploy` | Worker **`bf67d2b9-ab20-459a-95a5-5213660932c9`**, `/api/status` 2.10.1, `/api/ich` und `/api/zugaenge` 404 |
| 15:02 | `git push origin main` (`ef9e6f3`) | GitHub Pages fertig um 15:03:26, `app.js?v=2.10.1` |
| danach | Dateien mit main verglichen | 34 von 34 und die Startseite byte-gleich, 1122 von 1122 internen Pfaden liefern 404 |
| danach | Live-Blick ohne Code (Chromium + WebKit, 390/1440 px, hell + dunkel) | **104 von 104**: wie v2.10, dazu Reihenfolge, PDF 2 Seiten (Bericht + Anhang), beide Schalter aus und unsichtbar, kein alter Name |

Datenbank unverändert. Nicht geprüft: Anmeldung mit Code, Bericht mit echtem Claude, echte Handys.

### Rückweg v2.10.1
- **Worker:** `cd worker && npx wrangler rollback f11f4e4b-83e9-44b3-b7ed-35044a381dce`
- **Oberfläche:** `git checkout main && git rm -rq . && git checkout 6fb543d -- . && git commit -m "Zurück zu v2.10" && git push origin main`
  (`PULS-LOG.md` vom neuesten Stand nehmen). Reihenfolge egal, beide Mischungen sind geprüft. Datenbank: nichts nötig.

## v2.11 – Berichts-Genauigkeit (21.12.2026, live seit 21.12.2026 23:11)

Auftrag: die fünf Funde F1–F5 aus dem Test mit echtem Claude (20.12.) und die doppelte Zeile in der Bericht-Karte beheben – mit
festen Regeln im Worker, nicht nur im Prompt. Opus 5.5 nimmt keine Temperatur an; weniger Schwankung geht darum nur über Code.

### Funde und Behebung
| Fund | Ursache | Behebung |
|---|---|---|
| F1 Zusammenfassung stand als Patientenzitat da | Das Modell setzte die Markierung selbst | `istPatientenZitat`: Zitat nur, wenn der Text wörtlich und am Stück in einer „Pat.:“-Zeile der belegten Sitzung steht |
| F2 Befund aus Sitzung 2 unter „Behandlungsbeginn“ | Abschnitt frei gewählt | `abschnittFuer`, `beginnBelege`: unter „Beginn“ nur Belege vom Beginn, anderes wird umsortiert oder berichtigt |
| F3 Pläne und Zählungen als Verlauf | wie F2 | Pläne → „Offene Punkte“, reine Zählungen fallen weg |
| F4 „Geschlecht steht nirgends“, ohne das Diktat gelesen zu haben | Werkzeuge verrieten nicht, dass sie Diktate weglassen | Hinweis in den Werkzeug-Antworten und Regel: erst das Diktat lesen |
| F5 „Rumpfkräftigung ab Sitzung 21“ statt 17 | Kernzeilen zeigten nur die erste Maßnahme | Kernzeile nennt jede erstmals auftretende Maßnahme („neu: …“) |
| Doppelte Zeile „Keine Empfehlung diktiert“ | Karte zeigte Abschnitt und offenen Punkt | `punkteZumZeigen`: Karte, PDF und Text zeigen sie genau einmal, unter „Empfehlung“ |
| Falscher Ort für „Von Hand“ | Prompt | steht jetzt richtig im Block „Rezepte“ der Akte |

### Beim Lauf mit echtem Claude zusätzlich gefunden und behoben
- „Ausstrahlung ins Bein nicht mehr vorhanden“ (TP-04, Sitzung 12) fehlte: Kernzeilen ließen Verlaufszeilen ohne Messwert weg.
- Belege einer Maßnahme waren unvollständig (Mobilisation ISG: nur 9 statt 9, 11, 13, 15) → aus den Notizen ergänzt.
- „negativ bei 70 (unklar)“ ohne °; Messwerte wurden im Verlauf in Worten wiederholt.
- Leerer Befund am Ende trotz Messwerten: jetzt „Messwerte siehe Therapieverlauf, sonst nichts notiert“.
- Englische Notiz an sich selbst („Need to read diktats …“) stand sichtbar über einer Antwort. Text vor einem Werkzeug wird jetzt bis
  160 Zeichen zurückgehalten und verworfen; mit Quellen-Zeile (Brain) bleibt er. Grenze: längere Selbstgespräche hält nur der Prompt auf.

### Test mit echtem Claude (21.12., Worker-Vorschau, live unberührt, nichts gespeichert)
14 Berichte und 10 Fragen; Kosten geschätzt 2–3,50 US-$ (Verbrauch der Berichte wird nicht gemeldet, darum keine genaue Zahl).
- **TP-04 dreimal nach den Korrekturen:** dieselben Punkte in jedem Abschnitt; nur der offene Punkt zum Lasègue war einmal anders formuliert.
- **TP-03:** „Patientin“, mit beiden Diktat-Stellen. **TP-02:** im Diktat nur „Patient“, darum ausdrücklich nicht sicher.
- **TP-04, Rumpfkräftigung:** ab Sitzung 17 (25.11.), richtig. **„Von Hand“:** richtiger Ort.

### Getestet
Endstand `d9e675f`, Chromium und WebKit, Handy bis Laptop, hell und dunkel, lokale Server, nur Testdaten:
- **Unit 1112 von 1112**, davon 26 neu; die ersten 20 gegen den alten Stand geprüft: 17 rot, 3 grün (die 3 sichern Bestehendes ab).
- **Ein Unit-Test war einmal rot** (`brain-abruf`, „Nutzung“): Er hing davon ab, welche von zwei gleichzeitigen Anfragen zuerst
  ankommt (mit Verzögerung nachgestellt). Test berichtigt, App unverändert.
- **Browser:** v2.10-Suite 288, Klassik 150, Namens-Wächter 270, Einstellungen 94, v26-Abläufe 324, Bewegung 38, alle grün.
- **Zwei Geräte (`brain-server`):** im Endlauf unter Last einmal rot (WebKit, Schritt 5 „unbekannte Frage“, Zeitüberschreitung), danach
  dreimal einzeln 110 von 110. Ursache nicht belegt; der Schritt läuft lokal ohne den geänderten Claude-Code. Auch mit nachgestellter
  Last beim nächsten Mal grün.
- **Übergang:** neue Oberfläche + Worker v2.10.1 und Oberfläche v2.10.1 + neuer Worker, Klassik je 150 von 150.
- **Nicht geprüft:** echte Handys, Rezeptfoto mit echtem Claude auf diesem Stand (unverändert seit v2.10).

### Livegang v2.11 (21.12.2026, auf Julius' „Ja, live schalten“; Worker zuerst, keine Datenbank-Änderung)
| Zeit (21.12.) | Schritt | Ergebnis |
|---|---|---|
| ~23:09 | `cd worker && npx wrangler deploy` (Branch `puls-v2-11`, `83b2876`) | Worker **`2a5502ea-7381-4dbf-85be-03991dfcfbe3`**, `/api/status` 2.11.0, `/api/ich` und `/api/zugaenge` 404 |
| 23:10:23 | `git merge --ff-only puls-v2-11` und `git push origin main` (`83b2876`) | GitHub Pages liefert `app.js?v=2.11.0` ab 23:11:22 |
| danach | Dateien mit main verglichen | 34 von 34 öffentlichen Dateien und die Startseite byte-gleich; die 11 über `_config.yml` ausgeschlossenen (Nachtbericht, THEDEX, `testdaten/`) und 1112 von 1112 internen Pfaden liefern 404 (4 davon erst beim zweiten Abruf, zuerst 503 von GitHub) |
| danach | Live-Blick ohne Code (Chromium + WebKit, 390/1440 px, hell + dunkel; Worker nur `GET /api/status`) | **88 von 88**: Code-Bildschirm, „Von Hand“ öffnet leere Rezept-Karte, Bericht TP-04 Format 3, „Keine Empfehlung diktiert“ höchstens einmal, kein alter Name, keine Konsolenfehler |

Schalter (Zugänge, THEDEX) bleiben aus, Migration nicht eingespielt. Nicht geprüft: Anmeldung mit Code, Bericht mit echtem
Claude auf dem Live-Worker (nur auf der Vorschau), echte Handys.

### Rückweg v2.11
- **Worker:** `cd worker && npx wrangler rollback bf67d2b9-ab20-459a-95a5-5213660932c9`
- **Oberfläche:** `git checkout main && git rm -rq . && git checkout ef9e6f3 -- . && git commit -m "Zurück zu v2.10.1" && git push origin main`
  (`PULS-LOG.md` vom neuesten Stand nehmen). Reihenfolge egal, beide Mischungen sind geprüft (Klassik je 150/150). Datenbank: nichts nötig.

## v2.12 – Puls als App, kein Diktat geht verloren (Nacht 21./22.12.2026, Branch `nacht/2026-12-21`, live seit 22.12.2026 17:01)

Auftrag: Puls soll sich wie eine App anfühlen, die eine Therapeutin ohne Erklärung benutzt, und kein Diktat darf verloren gehen.
In der Nacht nur auf dem Branch: kein Merge, kein Deploy, keine Änderung an der Datenbank, kein echtes Claude. THEDEX und Zugänge bleiben aus.
Kurzfassung mit Bildern und Videos: `NACHTBERICHT-2026-12-21.md`.

### Was neu ist
- **App-Hülle** (`sw.js`, `huelle.js`, `manifest.webmanifest`, `assets/start/`, Zeichen aus dem „P.“): installierbar auf iPhone und
  Android, eigenes Fenster, Startbild, sichere Ränder. Der Service Worker hält nur die Dateien der Liste `HUELLE` vor, jede gegen ihre
  SHA-256-Prüfsumme geprüft, `index.html` als letzte. Antworten der API, Notizen und Aufnahmen gehen immer an ihm vorbei. Die Liste
  schreibt `cd worker && node dev/huelle_erzeugen.mjs` (nach jeder Änderung an App-Dateien, ein Test wacht darüber).
- **Neue Fassung:** kommt vollständig oder gar nicht. Die offene Seite lädt neu, sobald nichts läuft, kein Patient fürs Diktat gewählt
  ist und niemand hinschaut. Der Rückweg auf eine Fassung ohne `sw.js` räumt den Service Worker selbst weg (Test f).
- **Warteschlange** (`warteschlange.js`, IndexedDB `puls-warteschlange`): Die Aufnahme liegt vom ersten Ton an auf dem Gerät, je Sekunde ein
  Stück. Reihenfolge: Text im Eintrag sichern → ins Gespräch schreiben → Aufnahme löschen. Je Eintrag eine Leihe (45 s), damit zwei
  Fenster nie doppelt senden. Gesendet wird nach Netz, Neuladen, App-Wechsel und Sperrbildschirm von selbst.
- **Speichern ohne Netz:** Notiz und Änderung warten mit fester Nummer. Kommt die erste Anfrage doch noch an, entsteht keine zweite Notiz.
- **Erste Schritte** (`einfuehrung.js`): Rundgang mit vier Karten, Seite „Hilfe“ mit zehn Fragen (`#/hilfe`), Anleitung „Puls als App“ je Gerät.
  Puls kennt die neuen Wege (Bedienungswissen in `worker/src/chat.js`, dieselben Antworten in der Demo).
- **Handy:** jede Tippfläche mindestens 44 px, Mikrofon und Senden 48 px, nichts unter Tastatur, Kamera oder Home-Leiste.
- **Doppelt getippt zählt einmal** (`app.js`, Abschnitt gleichen Namens): Binnen 500 ms an derselben Stelle (32 px) zählt nur der erste
  Tipp. Ausnahmen mit `data-mehrfach`: die Zoom-Knöpfe im Brain und der Graph selbst (dort holt der zweite Tipp den Punkt in die Mitte);
  dazu Textfelder (Wort markieren). Halten am Mikrofon ist nicht betroffen.
- **Netz-Rückkehr** (`NETZ` in `app.js`): Ohne Netz fragt Puls nach 3, 6, 12, 25, 45 und dann alle 60 Sekunden nach, dazu sofort bei der
  Meldung des Browsers, beim Zurückkommen, beim Wechsel des Netzes und beim ersten Tipp auf den Bildschirm.
- **Modell je Aufgabe** (`worker/src/modelle.js`, Zeilen in `wrangler.toml`): vorbereitet, alles auskommentiert, live bleibt `claude-opus-5-5`.

### Entscheidungen
| Entscheidung | Warum |
|---|---|
| „Abmelden“ löscht wartende Aufnahmen immer, auch wenn die Gespräche bleiben | Nach dem Abmelden gehört nichts mehr zu einer Person; die Rückfrage nennt die Zahl |
| Andere offene Fenster bleiben beim Abmelden angemeldet | Julius' Entscheidung vom 09.11.2026 (Fix 17). Neu: Von dort kommt nichts mehr auf das Gerät, ein Hinweis sagt es |
| Feste Notiz-Nummer statt Datenbank-Änderung | „nie doppelt“ ohne Migration: Kommt dieselbe Nummer noch einmal, liefert der Worker die vorhandene Notiz oder übernimmt eine inzwischen am Entwurf gemachte Korrektur. Hat jemand die Notiz seither geändert, meldet er das, statt sie zu überschreiben |
| Gesprochenes wird immer nachgeholt, getippte Fragen nur bis 12 Stunden | Eine alte Frage will am nächsten Morgen niemand mehr beantwortet haben |
| Versteckte Fenster senden nicht | Sonst sendet ein vergessener Tab, während die Therapeutin im anderen arbeitet |
| Patientenliste bleibt nie auf dem Gerät | Datenschutz; ohne Netz bietet die Auswahl nur Kürzel aus den eigenen Gesprächen an |
| Kein Feststell-Modus fürs Mikrofon | Philipp hatte sich über Aufnahmen beschwert, die weiterliefen |
| „Stopp“ sitzt am Handy am Platz von „Senden“ | So bleibt das Mikrofon beim Halten unter dem Daumen |
| Rundgang öffnet nicht in der Demo und nicht auf Geräten mit Gesprächen | Wer Puls schon kennt, wird nicht aufgehalten |
| Doppeltipp-Regel gilt überall, nicht nur an den Knöpfen mit Fund | Eine Regel lässt sich merken und prüfen; eine Liste von Ausnahmen veraltet |
| Kein automatisches Neuladen, solange ein Patient fürs Diktat gewählt ist | Sonst ginge das nächste Diktat ohne Patient los |
| Der erste Besuch in Safari darf etwas länger dauern (0,4 s bei 1,5 Mbit/s, 1,1 s bei 0,4 Mbit/s) | 50 kB mehr beim ersten Mal, danach startet Puls vom Gerät (0,2 s) |

### Funde und Behebung
„alt“ = war schon in v2.11 so (live). Die übrigen kamen aus dem neuen Code dieser Nacht und waren nie live. Jeder Fund hat eine Prüfung,
Ausnahmen stehen dabei.

**Doppelt tippen und Daumen**
| Fund | Behebung |
|---|---|
| alt: Doppeltipp auf „Behandlung diktieren“ wählte still den Patienten, der unter dem Finger auftauchte (9 von 9 Versuchen in der Demo, 3 von 3 mit 14 Patienten) | `app.js`: Der zweite Tipp löst nichts aus; `tests/doppeltipp.mjs` vergleicht in 26 Ansichten jeden Knopf einfach gegen doppelt |
| alt: Doppeltipp auf „Rezept fotografieren“ öffnete am kleinen Handy die Kamera, auf „Notiz suchen“ ging die Tastatur gleich wieder zu, auf „Notizen“ landete man wieder im Gespräch; Häkchen, Filter und Aufklappen hoben sich auf | dieselbe Regel |
| alt: Laptop: Doppelklick auf einen Patienten nahm dem Textfeld den Cursor | Eine fertige Auswahl fängt keine Klicks mehr ab |
| alt, nur Demo: „Mit Server verbinden“ doppelt getippt löste auf der neu geladenen Seite schon „Weiter“ aus | Neu geladen wird erst nach 0,5 Sekunden |
| alt: „Neuer Test-Patient“ mit Fehler: Der Cursor stand nirgends | Er steht im Kürzel-Feld |
| alt: Losgelassen, bevor das Mikrofon lief: Puls schwieg, bis es kam; kam es nie oder hing die Ton-Prüfung (Safari), schwieg es ganz | `zuFrueh` in `aufnahme.js`: sofort „Noch nichts aufgenommen“, dann „Mikrofon bereit“ oder nach 12 s „reagiert nicht“; `tests/v26-aufnahme.mjs`, Fall R (alt 8 von 16 rot) |
| alt: Der Hinweis „Das Mikrofon ist bereit …“ brauchte bis 390 px zwei Zeilen und schob das Mikrofon 17 px hoch, genau wenn man drücken soll | Text gekürzt, einzeilig ab 320 px; Fall R misst es |
| alt: Beim Halten sprang das Mikrofon 54 px nach rechts, unter dem Daumen lag „Stopp“ | „Senden“ behält seinen Platz, „Stopp“ sitzt am Handy genau dort |
| alt: „Zurück“ bei offenen Einstellungen wechselte die Seite dahinter, das Fenster blieb liegen | Fenster ohne Eingaben schließen mit |
| alt: Langsames Gerät, zweites Feld schon angetippt: Der Cursor sprang zurück ins erste, der Text landete dort | `feldStarten` greift nur ein, solange niemand ein anderes Feld benutzt |
| alt: Doppeltipp im Graphen ging auf beschäftigten Geräten verloren | Es zählt die Zeit des Fingers, nicht die der App |

**Kein Diktat verloren**
| Fund | Behebung |
|---|---|
| WLAN verbunden, aber dahinter kein Internet: Der Browser meldet die Rückkehr nicht, das Diktat wartete bis zu 3 Minuten | Puls fragt beim ersten Tipp und beim Zurückkommen sofort nach, sonst mindestens jede Minute (Fall 33) |
| Sehr kurze fertige Aufnahmen (< 0,7 s) wurden beim zweiten Senden weggeworfen | Die Mindestlänge gilt nur beim Loslassen |
| Abgerissene Antwort (200, halber Text) löschte die Aufnahme | Gelöscht wird erst, wenn der Text im Gespräch steht |
| Gespräch nicht speicherbar, Ton trotzdem gelöscht | Der Eintrag bleibt, bis das Gespräch wirklich gesichert ist |
| Gerät beim Start voll: Gesprächsliste leer, wartendes Diktat gesendet, gelöscht und nach dem Neustart nirgends | Die Ablage bleibt bei der Datenbank, wenn dort schon Gespräche liegen; Ersatz im Speicher zählt nicht als gesichert |
| Fenster A geht mitten im Diktat zu, Fenster B ist offen: nichts gesendet, Abmelden in B löschte ohne Warnung | B übernimmt nach etwa 10 Sekunden und zählt die Aufnahme mit |
| Abgelehnte Aufnahme, Gespräch nicht zu sichern, App zu: Aufnahme unsichtbar | Die Karte wird beim nächsten Start neu angelegt |
| Speicher beim Start voll: wartende Aufnahmen unsichtbar, überlebten das Abmelden | Sie werden nachgeladen und mitgelöscht |
| Zurück-Geste beim Halten: Diktat verlor den Patienten | Der Patient gehört ab dem ersten Ton zur Aufnahme |
| Verstecktes, eingefrorenes oder gedrosseltes Fenster hielt die Sende-Sperre (bis für immer) | Leihe mit Ablauf, Freigabe beim Verstecken, Abbruch nach 3 Minuten |
| iPhone während des Sendens in der Tasche: bis zu 3 Minuten „Wird gesendet …“ | Nach mehr als 60 Sekunden Pause wird gleich neu gesendet |
| Verlorene Datenbank-Verbindung (iOS nach langer Pause) | wird neu geöffnet |
| Uhr ging beim „Alle löschen“ vor: spätere Aufnahmen galten als gelöscht | Vergleich ohne Uhr; Teil „Uhr dazwischen zurückgestellt“ ohne eigene Prüfung |
| Gesprochene Interview-Antwort vor geladenem Brain wurde als „inzwischen geklärt“ verworfen | Sie wartet, bis das Brain da ist |
| Häkchen bei „Bitte prüfen“ gingen bei verspätetem zweiten Speichern verloren | Der Worker behält gesetzte Häkchen |
| Frage ohne Netz: Statuszeile fehlte, nach schneller Rückkehr kam keine Antwort | Fragen werden nachgeholt |
| „Alles gesendet.“ auch nach Verwerfen; Start ohne Netz ohne Patientenauswahl; Leihe-Freigabe traf laufendes Senden | je korrigiert |

**Datenschutz**
| Fund | Behebung |
|---|---|
| Abmelden in Fenster A, Fenster B schickte das wartende Diktat trotzdem | Abmelden gilt für alle wartenden Aufnahmen des Geräts |
| alt: Nach „Abmelden + Gespräche löschen“ in A legte Fenster B den Text wieder auf das Gerät | Nach dem Abmelden schreibt kein Fenster mehr auf das Gerät |
| Weggezogenes („Verworfen“) wurde nach gescheitertem Schreiben oder sofortigem Schließen später doch gesendet | Der Merker „verworfen“ wird zuerst geschrieben und beim Start geprüft |
| Lokaler Testserver (nie live) gab im WLAN interne Dateien und Nachbarordner heraus | Positivliste `worker/dev/app_dateien.mjs`, im WLAN ohne KI-Schlüssel |

**App-Hülle**
| Fund | Behebung |
|---|---|
| Update hing für immer, wenn eine Fassung sich nie einrichten ließ | Nach 20 Minuten Geduld wird der Service Worker weggeräumt |
| Nur `sw.js` geändert und Netz weg: der laufende Speicher wäre gelöscht worden; halber Speicher galt als „vorige Fassung“ | Kennung aus den Prüfsummen, `index.html` kommt als letzte |
| Automatisches Neuladen vergaß den gewählten Patienten | Solange ein Patient gewählt ist, lädt nichts neu |
| alt: Erster Besuch in Chrome lud 13 Skripte nacheinander; der Ladekreis blitzte auf | gleichzeitig (`defer`), Gestaltung zuerst, Kreis erst nach 0,4 s |
| alt: Ohne https behauptete Chrome „Mikrofon ist nicht freigegeben“ | „Sichere Verbindung nötig“ |

**Handy**
| Fund | Behebung |
|---|---|
| alt: 21 Arten Tippflächen unter 44 px (Mikrofon 40, Kopieren 32, „Testversion“ 22 px) | Touch-Block in `style.css`, gemessen wird die wirkliche Trefferfläche |
| alt: Tastatur offen: beim Bearbeiten eines Entwurfs nur 98 von 318 px frei | 258 px; Eingabeleiste und Hinweiszeilen weichen |
| alt: iPhone quer: Notizen, Akte, Brain 35 px unter der Kamera; Anmeldeseite höher als der Bildschirm | sichere Ränder überall |
| alt: iPhones vor iOS 16.4: Demo und Brain-Fragen fielen still aus (Lookbehind in regulären Ausdrücken) | ohne Lookbehind; auf einem echten alten Gerät ungeprüft |
| alt: Löschen-Knopf am Rezept auf 20–29 px gequetscht; Rezeptfelder bei 320 px nur 54 px breit; Platzhalter und „TP-01“ abgeschnitten | eigene Regeln für 320 px |
| alt: Umbenennen mit offener Tastatur am kleinsten Handy: Feld nur 20 % sichtbar | Es rollt in den freien Teil |
| alt: Brain am älteren Handy: Beim Öffnen eines Eintrags sprang der Graph, statt zu gleiten (stockt das Gerät, 83–91 % des Wegs in einem Bild) | Kamera und Seite überspringen nach einem Stocken nichts mehr, höchstens ein Achtel der Dauer je Bild; Prüfung mit nachgestellter Bremse (`tests/brain-r1-graph.mjs`, „stockt“) |
| alt: Langsam doppelt auf einen Punkt im Graphen getippt (320–500 ms): Der zweite Tipp öffnete einen anderen Eintrag oder einen Knopf im eben aufgegangenen Blatt | Im Graphen gelten jetzt dieselben 500 ms und 32 px wie in der App, die Fläche trägt `data-mehrfach`, und `app.js` merkt sich auch Tipps auf ihr; Prüfung „langsam doppelt getippt“ (`tests/brain-r1-graph.mjs`): vorher 2–3 von 16 falsch, jetzt 0 |

**Erste Schritte, Demo, Worker**
| Fund | Behebung |
|---|---|
| „Neu hier?“ fehlte beim ersten Start der installierten iPhone-App; Rundgang aus den Einstellungen ließ das Menü offen | je korrigiert |
| Schließen-Kreuz im niedrigen Fenster weiß auf weiß; Fokus ging nach „Puls fragen“ und nach der Anleitung ins Leere | Farben und `fokusAuffangen` |
| Demo: Alltagsfragen zu Netz, App und Hilfe landeten in der Notizsuche; „Hilfe“ und „Hinken“ wurden als „Hi“ begrüßt | Antworten ergänzt, ganze Wörter |
| 18 missverständliche Texte (z. B. „Der Server nimmt gerade nichts an“) | neu geschrieben |
| alt: Nach einem Wechsel aufs Ersatzmodell wurden alle Textblöcke zusammengeklebt („nicht lesbar“) | Nur der letzte Textblock zählt |
| alt: Neue Stopp-Gründe (`schema_enforcement_failed`) nicht behandelt, `fallback`-Block fehlte im Verlauf | behandelt, je mit nachgebauter Antwort geprüft |


### Getestet
Chrome und Safari (WebKit) in Handy- bis Laptop-Größe, hell und dunkel, lokale Server, nur Testdaten, nichts
gegen die Live-Adresse. Gezählt sind einzelne Prüfungen, beide Browser zusammen:

| Prüfung (Chrome und Safari zusammen) | vorher (v2.11) | nachher (v2.12) | |
|---|---|---|---|
| Klassik-Test (Philipps Team, schnell und ungeduldig) | 150 | **150** |  |
| Bewegung („nichts ploppt“) | 38 | **38** |  |
| Aufnahme | 392 | **474** | neu: Mikrofon bleibt unter dem Daumen |
| Abläufe | 324 | **332** | neu: Cursor springt nicht zurück |
| Einstellungen | 94 | **94** |  |
| Bericht und Rezept von Hand (v2.10) | 288 | **288** |  |
| Bitte prüfen, Notiz ändern (v2.5) | 134 | **134** |  |
| Eingabefelder | 134 | **134** |  |
| Grundfunktionen (v2) | 564 | **566** |  |
| Design (Kontrast, 320–1440 px, hell und dunkel) | 722 | **722** |  |
| Umzug von der alten Adresse (v2.7) | 88 | **88** |  |
| Namens-Wächter | 276 | **276** |  |
| Zwei Geräte gleichzeitig | 110 | **110** |  |
| Brain, neun Suiten | 1.843 | **1.865** | vorher 4 rot im Graphen (stockende Geräte), behoben |
| THEDEX (Schalter nur im Test an) | 444 | **444** |  |
| Eigene Zugänge (Schalter nur im Test an) | 388 | **388** |  |
| **neu:** App-Hülle, Update, Rückweg | – | **66** |  |
| **neu:** Warteschlange, 33 Fälle | – | **314** | Netz weg, Wegwischen, zwei Fenster, Speicher voll, Abmelden |
| **neu:** Rundgang, Hilfe, Anleitung | – | **205** |  |
| **neu:** Handy (Tippflächen, Tastatur, Ränder, eine Hand) | – | **892** | 70 Ansichten, 1.386 Tippflächen gemessen |
| **neu:** Doppelt tippen in jeder Ansicht | – | **439** | jeder Knopf in 26 Ansichten einfach gegen doppelt |
| **Browser-Prüfungen zusammen** | **5.989** | **8.019** | |
| **Unit-Tests** | **1.112** | **1.551** | |

- **Zufalls-Klicker** (`klassik-zweige`): vorher und nachher 960 zufällige Schritte, je 0 Befunde.
- **Übergang:** alte Oberfläche + neuer Worker und neue Oberfläche + alter Worker, Klassik je 150 von 150.
- **Umstieg mit den echten Dateien** beider Fassungen, v2.11 → v2.12 → Rückweg → v2.12: 32 von 32. Anmeldung, Gespräche und offener
  Entwurf bleiben, ein wartendes Diktat geht nach dem Rückweg beim ersten Öffnen noch raus, keine Skriptfehler.
- **Auslieferung:** 95 öffentliche Dateien (34 wie bisher, 61 neu: 52 Startbilder, 4 Zeichen, 5 Dateien der App), alles Interne ist über
  `_config.yml` ausgeschlossen. Der Worker lässt sich bündeln (esbuild, nichts hochgeladen).
- **Ladezeiten** (Median aus 3, Nachbau von GitHub Pages, Chrome · Safari): 1,5 Mbit/s erster Besuch 7,06 → 4,37 s · 4,04 → 4,42 s,
  nächster Tag 4,28 → 0,19 s · 1,32 → 0,25 s; 0,4 Mbit/s erster Besuch 17,74 → 13,15 s · 12,18 → 13,28 s, nächster Tag
  8,12 → 0,21 s · 2,18 → 0,23 s. Übertragen werden 438 → 490 kB.
- **Rote Prüfungen unterwegs:** In der Schlussrunde waren einzelne Suiten rot oder brachen ab. Dreimal lag es an der App: Der Graph sprang auf
  stockenden Geräten, langsames Doppeltippen im Graphen öffnete einen anderen Eintrag, und das Mikrofon schwieg, wenn man zu früh losließ
  (alle drei behoben und mit eigener Prüfung).
  Sonst lag es an der Prüfung: Sie klickte in unter 500 ms zweimal auf dieselbe Stelle (das zählt jetzt als ein Tipp) oder maß auf dem
  voll ausgelasteten Rechner zu früh oder zu spät. Die Suiten klicken jetzt im Tempo eines Menschen (`tests/hilfen.mjs`, Schalter
  `tempo`), der Graph wird erst gemessen, wenn er steht, und Beschriftungen, Sperre und Zuklappen werden in der Seite selbst
  mitgeschrieben. Die Tabelle zeigt den jeweils letzten Lauf.
- **Stand der Läufe:** Endgültiger Stand der App ist `fced708`. Daran liefen Klassik-Test, Grundfunktionen, Bewegung, Handy, Warteschlange, Aufnahme, Einstellungen, Bericht und Rezept, Eingabefelder, Namens-Wächter, zwei Geräte, Umzug und alle Unit-Tests. An `463894d`
  (gleich bis auf zwei gekürzte Hinweistexte) liefen App-Hülle, zufälliges Herumtippen, Abläufe und Bitte prüfen. An `1cf5f4e` (ohne die Hinweise am Mikrofon) liefen
  alle Brain-Prüfungen, Design, Doppeltippen, Rundgang und Hilfe, THEDEX und eigene Zugänge.
- **Zusammengesetzt:** `v2` lief am selben Stand in fünf Teilen (`PULS_NUR`), weil sie am Stück rund 40 Minuten braucht. Die Doppeltipp-Suite
  lief in der Safari-Engine auf Handy und Laptop (294) und in Chrome auf dem kleinen Handy (145, ein Weg einzeln wiederholt).
- **Nicht geprüft:** siehe Testgrenzen.

### Testgrenzen
- **Kein echtes iPhone, kein echtes Android-Handy.** Geprüft ist mit den Browser-Engines von Safari und Chrome in Handy-Größe, mit
  nachgebauter Tastatur, nachgebautem Ton und abgeschaltetem Netz. Am Gerät offen: installieren, Diktat im Flugmodus, App mitten im
  Diktat wegwischen, Sperrbildschirm, Tastatur, Mikrofon-Freigabe in der installierten App (Offen 68).
- **iPhone und Hintergrund:** Safari kennt kein Nachsenden bei geschlossener App
  ([MDN: SyncManager](https://github.com/mdn/browser-compat-data/blob/main/api/SyncManager.json)). Gesendet wird, sobald Puls wieder
  offen ist. Eine Website, die man in Safari sieben Nutzungstage lang nicht anfasst, darf Safari samt Daten leeren; für Apps auf
  dem Home-Bildschirm rechnet WebKit nicht damit ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)).
  Darum rät Puls am iPhone zur App. Sie hat einen eigenen Speicher ([web.dev](https://web.dev/learn/pwa/installation)), also dort
  einmal neu anmelden.
- **App mitten im Diktat wegwischen:** In Chromium bleibt alles bis zum letzten Stück, in WebKit fehlen die letzten 1–2 Sekunden.
- **Kein echtes Claude, keine echte Spracherkennung.** Modellwechsel nur mit nachgebauten Antworten geprüft.
- **Installationsanleitung:** Apple und Chrome nachgelesen, der Wortlaut im Samsung-Browser nicht.
- **Bildrate:** `design-leistung.mjs` ist ohne Aussage. Der Rechner war ausgelastet, auch v2.11 war dort rot (Bilder bis 317 ms), der Lauf
  mit v2.12 ist abgebrochen. `brain-leistung.mjs` lief nicht. Beide auf einem ruhigen Rechner nachholen.
- WebKit im Test zeichnet die Glas-Unschärfe nicht (wie bisher, Offen 15).

### Livegang v2.12 (22.12.2026, auf Julius' „Ja, live stellen“; Worker zuerst, keine Datenbank-Änderung)
| Zeit (22.12.) | Schritt | Ergebnis |
|---|---|---|
| 16:59:34 | `cd worker && npx wrangler deploy` (Branch `nacht/2026-12-21`, `29e5d95`) | Worker **`81b4876e-b2cf-46d9-a21d-b8ae6eddef1e`**, `/api/status` 2.12.0 mit `einmalig` ab 16:59:46, `/api/ich` und `/api/zugaenge` 404, `/api/notizen` ohne Code 401 |
| 17:00:12 | `git merge --ff-only nacht/2026-12-21` und `git push origin main` (`29e5d95`); vorher alle neuen Zeilen nach Schlüsseln, Adressen und privaten Angaben durchsucht, nichts gefunden | GitHub Pages liefert `app.js?v=2.12.0` ab 17:01:25 |
| 17:02 bis 17:14 | Dateien mit main verglichen | 95 von 95 öffentlichen Dateien byte-gleich, 1169 von 1169 internen Pfaden 404 (Nachtbericht, Log, Tests, Worker, `.git`; 450 davon im zweiten Anlauf, siehe unten) |
| 17:09 bis 17:11 | Live-Blick ohne Code in der Demo (Chrome und Safari-Engine, Handy 390 px hell, Laptop 1440 px dunkel; am Worker nur `GET /api/status`) | **38 von 38**: Manifest und Zeichen da, App-Hülle vollständig (29 Dateien, nichts von der API), Neuladen ohne Netz startet, doppelt auf „Behandlung diktieren“ öffnet nur die Auswahl, Diktat → Entwurf → gespeichert, Bericht TP-04 mit PDF, Rundgang mit vier Karten, Hilfe mit zehn Fragen, kein THEDEX, keine Zugänge, kein alter Name |

- **GitHub-Bremse, selbst verursacht:** Der erste Abgleich schickte 32 Abrufe gleichzeitig. Nach rund 800 antwortete GitHub mit 429, von diesem
  Anschluss aus auch auf einzelne Abrufe, bis 17:07. Ob andere Besucher das auch bekamen, ließ sich nicht prüfen. **Künftig höchstens drei
  Abrufe je Sekunde und beim ersten 429 aufhören** (so lief der Rest ohne Bremse durch).
- Die Safari-Engine meldet je Bildschirmfoto einmal „Refused to apply a stylesheet“ (Playwright, bekannt seit v2.9). Ohne Fotos: keine Meldung.
- Die Zeilen `MODELL_…` bleiben auskommentiert, überall läuft Opus 5.5. THEDEX und Zugänge bleiben aus, keine Migration eingespielt.
- **Nicht geprüft:** Anmeldung mit Code, Diktat mit echter Spracherkennung, Bericht mit echtem Claude auf dem Live-Stand, echte Handys (Offen 68).

Offene Seiten der alten Fassung arbeiten weiter, nach dem nächsten Laden ist v2.12 da. Anmeldung, Gespräche und offene Entwürfe
bleiben (geprüft mit den echten Dateien beider Fassungen).

### Rückweg v2.12
- **Oberfläche:** `git checkout main && git rm -rq . && git checkout 27ca676 -- . && git commit -m "Zurück zu v2.11" && git push origin main`
  (`PULS-LOG.md` vom neuesten Stand nehmen).
- **Worker:** `cd worker && npx wrangler rollback 2a5502ea-7381-4dbf-85be-03991dfcfbe3`. Erst die Oberfläche, dann der Worker.
- **App-Hülle:** nichts zu tun. Fehlt `sw.js` im Netz, räumt sie sich beim nächsten Öffnen selbst weg.
- **Wartende Diktate:** Beim ersten Öffnen nach dem Rückweg läuft noch v2.12 vom Gerät und schickt sie raus (geprüft). Nur auf einem Gerät,
  auf dem die App-Hülle nie fertig eingerichtet war, bleiben sie liegen, bis v2.12 wiederkommt; „Abmelden“ in v2.11 löscht sie nicht.
- Beide Mischungen sind geprüft. Datenbank: nichts nötig.

## Offen

1. ~~**Echte Claude-Antworten live erproben**~~ – erledigt am 14.12.2026 (v2.8): Gespräch mit Werkzeugen, Bericht, Diktat (getippt und
   als Tonspur), Rezept-Foto und Brain mit echtem Claude geprüft.
2. **Cloudflare-Tarif prüfen**: Im Gratis-Tarif gibt es 10 ms CPU je Anfrage. Das Gespräch liest einen Antwortstrom;
   das sollte reichen, ist aber live noch nicht gemessen. Falls Antworten abbrechen: Workers Paid (5 $/Monat).
3. **Echtes iPhone**: Push-to-Talk, Tastatur und das unten klebende Eingabefeld nur in der Safari-Engine und mit
   Handy-Emulation getestet.
4. ~~**Praxiswissen bestätigen**~~ – geht seit v2.8 in Puls selbst über „Brain füllen“, siehe 54.
5. **Geschwindigkeit**: Opus 5.5 mit effort „low“. → v2.12: Vorschlag Sonnet 5.6 fürs Gespräch, vorbereitet und nicht live, siehe 69.
6. ~~Merge auf `main`~~ – erledigt am 08.11.2026 (v2 live). Rückweg zu v1 siehe „Live-Gang“.
7. Später: Terminkalender/Praxissoftware (Baustein 2), Gesprächsverlauf über Geräte hinweg (bräuchte Konten statt
   gemeinsamem Code).
8. ~~16 Funde der Live-Prüfung v2.1~~ – behoben in v2.1.1 (Branch `gabi-v2-1-1`), dazu 13 aus der Gegenprüfung; live
   erst nach Julius' OK. Am echten iPhone noch offen: Schublade, Umbenennen per Tipp, Abmelden mit Häkchen, Fokus.
9. **Andere Tabs beim Abmelden nicht mit abgemeldet** („Fix 17“ – Julius 09.11.2026: nicht einbauen, bleibt offen):
   Ein zweiter offener Tab behält den Code im Speicher, bis er neu lädt. Mit Häkchen sind seine Gespräche aber vom
   Gerät, er legt sie nicht wieder an. → v2.12: Auch neue Gespräche dort kommen nach dem Abmelden nicht mehr auf das Gerät, und
   Wartendes schickt der Tab nicht mehr.
10. **Alt (schon in v2.0/v2.1, selten):** Wird mitten in einer Antwort neu geladen und schreibt danach ein zweiter Tab
   in dasselbe Gespräch, verschwindet die unterbrochene Antwort (die Frage bleibt). Was der Start aus der Notfall-Kopie
   nachträgt, erfahren andere offene Tabs nicht. Beides wäre eine eigene, größere Änderung an der Ablage.
11. **„kann“-Funde der letzten Prüfrunde (09.11.2026, nur notiert – Julius: nicht umsetzen):**
    - Wartet ein zweiter Tab beim Abmelden noch auf die Speicher-Sperre, kann bis zu 25 s später „… bitte dort
      nachsehen“ auf der Zugangsseite stehen. Nach schnellem neuem Anmelden kommt dazu fälschlich „… Gespräch …
      gelöscht“. Drei Prüfer fanden das unabhängig, die Ursache ist dieselbe.
    - Abmelden mit Häkchen, das Leeren des Geräts scheitert und das Warten dauert länger als 8 s: Der Hinweis „… nicht
      vollständig löschen …“ ist dann schon abgelaufen und fehlt auf der Zugangsseite. Das Löschen selbst wird beim
      nächsten Start nachgeholt.
    - B wartet beim Speichern auf die Sperre, A löscht das Gespräch oder meldet sich mit Häkchen ab. Dann zeigt B drei
      Hinweise zugleich: „… Gabi wartet darauf“, „Dieses Gespräch wurde in einem anderen Fenster gelöscht“ und „Nicht
      gespeichert – das Gespräch wurde inzwischen gelöscht …“. Dabei hat A die Notiz gespeichert.
    - Abmelden mit Häkchen, während noch gespeichert wird: Die leere Begrüßung blitzt etwa 150 ms auf, bevor der
      Ladekreis kommt.
    - Fokus (alt, vor allem Safari/Tastatur):
      - Umsortieren ohne Treffer oder nach fehlgeschlagener Suche lässt den Fokus auf body.
      - Info-Dialog mit „Verstanden“ oder Esc geschlossen: Fokus auf body (Safari).
      - Nach „Ja“ verschwindet der auslösende Knopf, der Fokus fällt auf body. Betrifft: Notiz löschen, Änderungen
        verwerfen, Entwurf/Aufnahme verwerfen, Neuer Test-Patient.
      - Safari: Der erste Knopf einer Rückfrage hat nach Tippen sofort einen grünen Ring.
12. **Whisper-Hinweis wirkt nur in den ersten 30 Sekunden** einer Aufnahme (v2.1.2). Mit
    `condition_on_previous_text: false` setzt Whisper den Hinweis nach dem ersten 30-s-Fenster zurück. Lokal an einem
    43-s-Diktat gesehen: erst „Theraband“, später wieder „Teraband“. Danach fängt Regel 9 Hörfehler ab („Bitte prüfen“).
    Abhilfe wäre, die Aufnahme in Stücke von höchstens 30 s zu teilen, jedes mit Hinweis. Nicht umgesetzt – Entscheidung
    bei Julius.
13. **Safari: Cursor berührt im leeren Feld den ersten Buchstaben des Platzhalters** (v2.1.2, Gegenprüfung: „kein
    Fehler“). Der Anschnitt ist behoben. Der 2 px breite Safari-Cursor liegt aber, wie in jedem Safari-Textfeld (auch Suche,
    Kürzel), etwa 0,5 px auf dem Stamm des „F“ von „Frag …“. Chromium setzt ihn direkt daneben. Abhilfe wäre, den
    Platzhalter 3 px einzurücken (`::placeholder { text-indent: 3px }`). Dann springt der Text beim ersten getippten
    Buchstaben um 3 px nach links. Nicht umgesetzt – Entscheidung bei Julius.
14. **„kann“-Funde der Gegenprüfung v2.1.2 (nur notiert):**
    - Oberfläche: Die weiche Ausblendung unter 360 px (leeres Feld mit Fokus) greift auch, wenn der Platzhalter ganz passt.
      Das „?“ von „Wonach suchst du?“ bei 320 px und das „…“ bei 353–359 px werden etwas blasser – nur vergrößert
      sichtbar.
    - Oberfläche: Die anderen Felder haben 12–14 px Innenabstand (Umbenennen, Entwurf, Notiz bearbeiten 12 px;
      Zugangscode, Kürzel, Beschreibung 14 px; Suche 44 px). Gemessen ohne Anschnitt, das 16/18-px-Maß der Haupt-Eingabe
      gilt dort nicht.
    - Prompts: „Schreibe „Patient“ oder „Pat.“ wie im Original“ reibt sich mit der Regel, Beschwerden mit „Pat.:“ zu
      beginnen. Notizen könnten „Patient: …“ statt „Pat.: …“ schreiben, mit dem Modell nicht gemessen. Vorschlag: „Angaben
      zu Beschwerden beginnen weiter mit „Pat.:““.
    - Prompts: Die neue Chat-Regel ist nicht auf Patienten begrenzt. Streng gelesen dürfte Gabi den Beruf eines
      Teammitglieds aus dem Praxiswissen nicht nennen. Nicht gemessen. Vorschlag: „Das gilt für Test-Patienten; Angaben zum
      Praxisteam kommen aus dem Praxiswissen.“
    - Prompts: Im Beispiel-JSON wird aus „Lümfdrainage“ „MLD, 20 min“, der Prüfhinweis nennt aber „Lymphdrainage“. Das
      passt nicht ganz zu „nur das falsch erkannte Wort ersetzen“. War schon vorher so.
    - Tests:
      - „Regel 9 steht unter UNKLARES“ findet die frühe Erwähnung von UNKLARES statt der Überschrift.
      - Die Geschlechts-Regex übersieht „Der Patient“ am Satzanfang und „vom/beim/zum Patienten“.
      - Der Echo-Test prüft keine Listen-Segmente mit Komma.
    - Whisper: Der Echo-Filter verwirft ein echtes Segment über 40 Zeichen, wenn es nur aus Hinweis-Begriffen in derselben
      Reihenfolge besteht (selten, gab es schon vorher). Später ließe sich zusätzlich `no_speech_prob`/`avg_logprob` der
      Segmente nutzen.
    - Live-Lauf: `GABI_LIVE=1 node tests/v2.mjs` von diesem Branch misst in Block 5 das Live-Frontend v2.1 (ohne den Fix)
      und wäre dort rot. Block 5 live erst nach dem Frontend-Release werten.
15. **Glas in echtem Safari und auf dem iPhone ansehen** (v2.3): Playwright-WebKit zeichnet `backdrop-filter` nicht,
    ein iOS-Simulator ist nicht installiert. Die Kontraste halten auch ohne Unschärfe (gemessen). Am iPhone prüfen:
    Kopfzeile und Eingabe-Band beim Scrollen (Text dahinter unscharf, nichts ruckelt), Schublade, Dialoge. Die
    Leistung ist nur am Mac gemessen; auf älteren iPhones wären Kopfzeile + Band die einzigen Unschärfe-Ebenen.
16. ~~**Brain-Ansicht nicht umgebaut** (v2.3)~~ – erledigt in v2.4 (Brain auf den Tokens, Knotenfarben auf der Palette).
    Damals: `gabi-brain` liegt nicht in diesem Stand (eigener Branch). Beim
    Zusammenführen bekommt das Brain die neuen Tokens; eigene Farben dort (Graph, Knoten) dann auf `--pw-*` umstellen.
17. **v2.2 fehlt** (v2.3): Einen Branch `gabi-v2-2` („Bitte prüfen“/Notiz per Gespräch) gab es nicht, darum basiert
    `gabi-v2-3-design` auf `main`. Wird v2.2 später gebaut, sind beim Zusammenführen Konflikte in `style.css`,
    `index.html` und `VERSION` zu erwarten (Version dann 2.3.x oder höher wählen).
18. **Glas über dem Graphen am iPhone ansehen** (v2.4): wie 15, dazu Legende, Zoom-Knöpfe, Minikarte, Detail-Blatt und
    Mehr-Menü über dem Canvas. Unter 1024 px haben die kleinen Graph-Leisten bewusst keine Unschärfe (weniger
    Ebenen am Handy), nur Tönung.
19. ~~**Label unter den Zoom-Knöpfen (Handy)**~~ – erledigt in v2.8 (Labels weichen Zoom-Knöpfen, Minikarte und Legende aus; ist
    rundum kein Platz, entfällt das Label). Damals (v2.4, Sichtprüfung): Öffnet ein Knoten am linken Rand sein Detail, kann
    das Label eines Nachbarn („Kontakt“) unter der Glas-Leiste der Zoom-Knöpfe liegen und schimmert durch. Vorher
    verdeckte die deckende Leiste es ganz. Label-Regeln und Kamera bleiben laut Auftrag unverändert – wenn es stört:
    Labels unter Leisten ausblenden (eigene kleine Änderung an `brain-graph.js`).
20. **Ordner `http:/localhost:8794/` auf `gabi-brain`** (in v2.5 auf `gabi-v2-5` entfernt; auf `gabi-brain` noch da) (gefunden beim Merge v2.4): versehentlich eingecheckte
    Screenshots eines älteren Testlaufs (Pfad als Ordner gelesen). Mit v2.4 mitgekommen, nicht gelöscht, weil nicht aus
    diesem Auftrag – kann mit `git rm -r "http:"` weg.
21. **Einstellungen „Folgt“** (v2.4): Benutzerkonto, Praxis-Einstellungen, Datenschutz sind nur Platzhalter ohne
    Funktion. Neue Abschnitte: eine `<section class="einstellungen-abschnitt">` im Dialog, Werte in `einstellungenFuellen()`.
22. ~~**Echter Claude-Weg für v2.5 (Notiz per Gespräch ändern)**~~ – erledigt am 14.12.2026 (v2.8, Vorab-Version mit echtem Claude): eine
    passende Notiz → Vorschlag, zwei passende → Rückfrage mit beiden Daten, „Mach die Notiz besser“ → Rückfrage, was genau.
23. **Worker-Deploy für v2.5 nötig – nur nach Julius' Freigabe.** Reihenfolge: erst Worker, dann Oberfläche (die
    v2.5-Oberfläche gegen den alten Worker verliert Häkchen still: der alte Worker kennt `pruefpunkt` nicht). Der
    Worker bringt gegenüber dem Live-Stand (main) auch den Brain-Code aus `gabi-brain` mit – ohne gesetzten Schalter
    inaktiv (`wrangler.toml` setzt keinen BRAIN-Wert).
24. **„Notiz per Gespräch ändern“ ohne Rückgängig und ohne Änderungsprotokoll.** Im Fähigkeiten-Register waren dafür
    früher Benutzerkonten, ein Änderungsprotokoll und „Rückgängig“ als Voraussetzung genannt. Gebaut ist: Vorschlag,
    Bestätigung, Konflikt-Erkennung. Eine übernommene Änderung lässt sich nur von Hand zurückändern („Bearbeiten“).
25. **Gleichzeitiges Bearbeiten derselben Notiz in zwei Tabs:** Häkchen werden zusammengeführt, der Inhalt nicht –
    wie seit v2.0 gewinnt das letzte Speichern. Nur „Übernehmen“ prüft, ob die Zeile noch dasteht.
26. **„Bitte prüfen“ im Gespräch abhaken** (Register: weiter „geplant“): Abhaken geht in Notiz und Entwurf, nicht per
    Sprache/Gespräch.
27. ~~**`?brain=1` wirkt auch live**~~ – erledigt in v2.8: Der Parameter ist weg, der Schalter steht in `config.js`. Damals (v2.5): Die Brain-Prototyp-Ansicht lässt sich auf gabi.automatilabs.de mit
    `?brain=1` einschalten (Daten nur im Browser). Ohne Parameter bleibt sie unsichtbar. Falls live gesperrt sein soll:
    Schalter nur auf localhost/Staging auswerten – Entscheidung bei Julius.
28. **v2.6: Rezept-Fotos aus dem Alltag.** Mit echtem Claude geprüft am 14.12.2026 (v2.8): die vier Test-Rezepte, Bericht und Verlauf über
    24 Sitzungen. Dabei fiel auf, dass das Lesen bis dahin gar nicht ging (siehe v2.8 „gefunden und behoben“). Offen bleiben echte Fotos
    mit Handschrift, Stempel und Schatten – erst nach der Datenschutz-Freigabe (Offen 31).
29. **v2.6: echte Geräte** (kein iPhone/Android, kein Simulator auf dem Mac): Push-to-Talk auf iPhone Safari und Android
    Chrome – gedrückt halten, außerhalb loslassen, beim Halten Mitteilungen herunterziehen, App wechseln, erste
    Mikrofon-Freigabe; Not-Aus; Kamera/Fotos-Auswahl beim Rezept. Die Ereignisfolgen sind im Test nur nachgestellt.
30. ~~**v2.6: Migration und Bucket live**~~ – erledigt am 14.12.2026: Migration seit 09:58 live; Test-PDF mit dem echten Schlüssel
    hochgeladen, unverändert geladen und gelöscht (v2.8).
31. **v2.6 Datenschutz:** Mit Stammdaten, Rezept-Fotos (gehen zum Lesen an Anthropic, USA) und Befunden steigt das
    Risiko, dass jemand echte Daten eingibt. Die App sagt es vor jedem Foto und in „Testversion“. Entscheidung Julius: erst
    AV-Verträge, oder v2.6 vorher live – dann Philipp ausdrücklich nur die Test-Rezepte geben.
32. **THEORG hat schon einen Rezept-Scan** (Modul MRE, Scanner) und Barcode-Erfassung in 2GO (Theorg-Papier). Bis zur
    Anbindung ist „Rezept fotografieren“ in Gabi die Quelle für Stammdaten; danach sollten Stammdaten aus THEORG kommen
    (THEDEX), und das Foto wäre höchstens noch Prüfhilfe für Formfehler (laut IFK ist jede vierte Verordnung fehlerhaft).
    Entscheidung Julius/Philipp.
33. **Fachlich bestätigen lassen:** 28-Tage-Frist (dringlich 14) bis zum ersten Termin und „Rezeptdatum entscheidet über
    die Abrechnung“ – in der App nur Hinweise, keine Sperre. Ebenso die Berichts-Abschnitte (passen sie zu dem, was Ärzte
    als Therapiebericht erwarten?).
34. **Viele Patienten:** Auswahl per Chips (Diktat, Bericht) und die Notizsuche kennen keine Namen. Bei 1 200 Terminen pro
    Woche braucht es eine Patientensuche nach Name + Geburtsdatum (17 × „Michael Maurer“ als Chips ist unübersichtlich).
35. **Dieselbe Rezept-Karte in zwei Tabs:** zweimal „Speichern“ legt das Rezept doppelt an (Entwürfe haben dafür eine
    Sperre, Rezepte noch nicht). In der Akte löschbar. Liest Tab A gerade ein Foto, zeigt Tab B die Karte als
    „unterbrochen“ (B kann nicht wissen, dass A noch liest). Sperre wie bei Entwürfen wäre eine kleine Folgeänderung.
36. **Befunde, nächste Schritte:** Gabi liest Befunde noch nicht (Konzept im Abschnitt v2.6), Aufbewahrungsfrist und
    Löschkonzept, Zugriffsprotokoll, Versionen. Demo: Dateien nur bis zum Neuladen.
37. **Patienten löschen/berichtigen** gibt es weiterhin nicht – mit echten Stammdaten braucht es das (DSGVO) samt Protokoll.
38. ~~**Neuer Name:**~~ – erledigt in v2.7 (Puls, alles umbenannt). Damals: sobald Philipp einen wählt – `marke.js` Zeile `NAME`, Version hochzählen, Worker deployen, Brain-Seed
    neu erzeugen. Domain `gabi.automatilabs.de` und Worker `gabi-api` bleiben (eigene Entscheidung, Umzug = DNS + CORS).
39. ~~**Brain-Texte**~~ – erledigt in v2.7 (Brain-Dateien sagen „Puls“). Damals: (live aus) nennen „Gabi“ noch fest in den Brain-Dateien; nur Register und Kernregeln lesen den Namen
    aus `marke.js`.
40. **Aufwand „medium“ für Bericht und Rezept:** Dauer und Kosten mit echtem Schlüssel messen; bei sehr langen Verläufen
    ggf. „high“ (`ANTHROPIC_EFFORT_BERICHT`).
41. **Unit-Test unter Last wackelig** (alt, Brain): „Nutzung: in der Datenbank gezählt (zwei Geräte gleichzeitig …)“ fiel
    einmal, während parallel die Browser-Tests liefen; dreimal einzeln grün.
42. **Demo-Brain wächst mit den v2.6-Demo-Daten** (Brain live aus, kein Brain-Code geändert): Der Graph zeigt alle
    Demo-Patienten und -Notizen – jetzt 82 statt 53 Knoten (TP-04 mit 24 Sitzungen). Er passt sich kleiner ein (Zoom
    0,79 statt über 0,95 bei 1440 × 900), Schlösser und Abstände werden kleiner, Wischen trifft öfter einen Knoten.
    36 Schwellen aus `brain-r1-graph.mjs` gelten nur für den kleinen Graphen (Gegenprobe: dieselbe Suite mit Demo-Daten
    wie v2.5 → 274 von 274 grün); der Test arbeitet darum mit festem Datenbestand (TP-01 … TP-03). Mit echten Daten
    (Hunderte Notizen) wird das ohnehin eine Designfrage: Notizen je Patient bündeln oder nur die letzten zeigen.
    Entscheidung, wenn das Brain weitergeht. → **v2.8:** Das gemeinsame Brain zeigt nur Praxiswissen (41 Einträge); Test-Patienten
    und Notizen erscheinen erst über „Mehr“ → „Test-Patienten und Notizen einblenden“. Die Designfrage bleibt für den Tag, an dem echte Patienten da sind.
43. ~~**Testname**~~ – erledigt in v2.7: überall „Michael Mustermann“ (erfunden). Damals: **„Michael Maurer“** (aus dem Call: 17 echte Patienten heißen so) steht in Demo, Seed, Test-Rezepten und
    Tests – alle anderen Angaben sind erfunden (Geburtsdaten, „Musterweg 12“, „0911 000 0104“). Das Repo ist öffentlich:
    vor dem Push entscheiden, ob der Name bleibt oder gegen einen erfundenen getauscht wird (z. B. „Michael Mustermann“;
    Demo, Seed, Test-Rezepte und Tests neu erzeugen, etwa eine Stunde mit Tests).
44. **v2.7: Umzug auf dem echten iPhone ansehen.** Getestet mit echten Engines (Chromium, WebKit) und beiden echten
    Fassungen, die Adressen aber umgeleitet. Nach dem Livegang auf Philipps iPhone einmal die alte Adresse öffnen: landet auf
    puls.automatilabs.de, angemeldet, Gespräche da, Hinweis „Puls hat eine neue Adresse …“. Klappt es nicht, liegen die
    Daten unverändert auf der alten Adresse (Sicherheitskopie) – dann melden, ein Weg von Hand ist machbar.
45. **v2.7: Home-Bildschirm-Symbol:** Ein altes Symbol öffnet die alte Adresse → Weiterleitung → Puls (geht). Das neue Icon
    „P.“ und die neue Adresse gibt es erst, wenn Philipp das Symbol auf puls.automatilabs.de neu anlegt (Teilen → Zum
    Home-Bildschirm).
46. **v2.7: Alter Name in Historischem:** Log-Einträge bis v2.6, `MORGEN.md`, `NACHTLOG.md`, Screenshots bis v2.6 und die
    alten Branches tragen ihn noch (nichts davon wird ausgeliefert). Löschen/umbenennen nur mit Julius' Ja – git behält
    die alten Stände ohnehin.
47. **v2.7: Aufräumen nach dem Livegang (je mit Ja, nach einigen Wochen):** ~~Worker `gabi-api` löschen~~ (bleibt – Puls läuft seit 14.12. auf ihm), Weiterleitung abschalten
    (erst DNS-Eintrag `gabi` löschen, dann Repo `puls-weiterleitung`), alte Adresse aus `ERLAUBTE_ORIGINS`, ggf. Staging
    `gabi-api-brain` löschen, Brain-Notizen auf die neuen Kennungen ziehen.
48. **v2.7: Domain in GitHub verifizieren** (https://github.com/settings/pages → `automatilabs.de`): verhindert, dass eine
    fremde GitHub-Seite eine Adresse unter automatilabs.de übernimmt, solange ein DNS-Eintrag auf GitHub zeigt.
49. **v2.7: Brain-Graph ist lageempfindlich** (Brain live aus, Code unverändert seit v2.4): Je nach Startlage (aus gehashten
    IDs) überlappen bei 390 px Labels mit Kontrast bis 1,35:1, und am 320er Handy gleitet die Kamera beim Schließen eines
    Details 12 Bilder lang zurück, wenn sie beim Öffnen mitschieben musste. Mit der Persona-ID `s-persona-puls` sichtbar
    (`brain-thema` 4, `brain-r1-graph` 2 rot), mit `s-persona` nicht. Mit echten Daten trifft das andere Lagen – wenn das
    Brain weitergeht: Labels unter Labels ausblenden und den Kamera-Rückweg beim Schließen ohne Gleiten (wie der Rollstand).
    → **v2.8:** Mit dem echten Grundwissen ist beides nicht sichtbar (Graph-Suiten in beiden Engines grün). Mit jedem neuen
    Eintrag ändert sich die Lage – fällt Philipp etwas auf, hier ansetzen.
50. **Livegang 14.12.: Worker `puls-api` ungenutzt** (`f4f0b52d`, 13.12. deployt, keine Secrets, `bereit: false`). Löschen
    mit Ja: `npx wrangler delete --name puls-api` – oder später nutzen, falls die Adresse einmal umziehen soll.
51. **Livegang 14.12.: Zugangscode heißt im Worker noch wie früher.** Der Code liest `PULS_ZUGANGSCODE` und fällt auf den
    bisherigen Secret-Namen zurück. Aufräumen (nur Julius, Wert nie in Chat/Brain): denselben Wert als `PULS_ZUGANGSCODE`
    setzen, danach das alte Secret löschen und den Rückfall (`ALT_CODE`, `ALT_KOPF` in `worker/src/app.js`) entfernen.
52. **Livegang 14.12.: Projektordner** `~/Desktop/AL/gabi` → `~/Desktop/AL/puls` noch nicht umbenannt (Livegang-Schritt 8):
    nur, wenn keine Sitzung darin arbeitet; danach `git worktree prune`.
53. **Livegang 14.12.: Einmal auf der echten Adresse anmelden und sprechen.** Geprüft sind dieselben Dateien vom eigenen Rechner gegen
    den Live-Worker (v2.8, 17:08–17:13). Offen: auf https://puls.automatilabs.de am Handy anmelden, eine Test-Behandlung ins echte
    Mikrofon sprechen; dann die alte Adresse auf Philipps Gerät öffnen (Offen 44).
54. **v2.8: Sieben offene Fragen für Philipp.** „Brain füllen“ stellt sie eine nach der anderen: Abrechnung und Kassen, Öffnungszeiten
    der Praxen, Leistung je Standort, übrige Preise und Rezept, Parken und Barrierefreiheit, Youngster Training, Akupunktur. Bis dahin
    sagt Puls „im Brain noch offen“. Ersetzt Offen 4: Seit v2.8 gilt das Brain, nicht mehr `knowledge/physioworks.md`.
    → v2.9: Der Weg heißt jetzt „Fragen beantworten“ (groß in der Übersicht des Brain).
55. **v2.8: Wer darf das Brain ändern?** Heute jede Person mit dem Zugangscode; Vorher/Nachher, Verlauf und Papierkorb fangen Versehen
    ab. Wer etwas geändert hat, steht nicht dabei. Rollen (Admin/Mitarbeit) brauchen Benutzerkonten; die Vorlage steht
    auskommentiert in der Migration.
56. **v2.8: Grenzen der Prüfung auf Patienten und Passwörter.** Der Server erkennt Kürzel und vollen Namen der Patienten, die in Puls
    angelegt sind. Ein Vorname allein oder jemand, den Puls nicht kennt, fällt nicht auf. Passwörter hält nur die Anweisung an Claude
    fern; von Hand eintragen ließe sich eines. Vor echten Patientendaten noch einmal ansehen.
57. **v2.8: Sehr großes Brain.** Supabase gibt je Abruf höchstens 1000 Zeilen zurück. Ab 1000 Einträgen oder Verbindungen müsste
    der Worker blättern (heute 41 und 33). Ab 60 000 Zeichen wählt er die Einträge je Frage aus (heute rund 10 000).
58. **v2.9: Auf echten Handys ansehen.** Hover nur mit Maus, Drücken auf 97 %, weiches Schließen (150 ms) und die Übersicht im Brain
    sind mit echten Engines (WebKit, Chromium) und Touch-Emulation geprüft, nicht auf einem echten iPhone oder Android-Handy. Beim
    nächsten Handy-Test (Offen 53) mit darauf achten: Bleibt nach dem Tippen etwas grau hängen? Ruckelt ein Schließen?
59. **v2.9: Einmal mit einer Kollegin aus Philipps Team ausprobieren.** Ob „Fragen beantworten“ und „Puls etwas beibringen“ ohne
    Erklärung gefunden und verstanden werden, zeigt nur ein echter Versuch: ohne Anleitung zuschauen, wo sie hängen bleibt.
60. **v2.9: Themen in der Übersicht.** Themen sind Einträge mit dem Stichwort „übersicht“ (Standorte, Leistungen, Team …); ein Eintrag
    steht unter dem Thema, zu dem seine Verbindung „gehört zu“ führt, sonst unter „Über die Praxis“, Regeln, Vorlagen und
    „So spricht Puls“ unter „So arbeitet Puls“. Wächst das Brain, die Einteilung einmal mit Philipp ansehen.
61. **v2.10: Bericht mit Philipp feinschleifen.** Abschnittsnamen und Reihenfolge stehen in `praxislogik.js` (`BERICHT_ABSCHNITTE`,
    `PRAXIS_KOPF`); Therapeut/in erscheint, sobald das Feld gefüllt ist (heute nicht erfasst). Fragen an Philipp: Welche Abschnitte
    erwartet ein Arzt bei euch? Soll die Belege-Liste im PDF bleiben?
62. ~~**v2.10: Test mit echtem Claude.**~~ Gelaufen am 20.12. (Funde F1–F5) und am 21.12. gegen v2.11, siehe Abschnitt „v2.11“.
63. **v2.10: Registereintrag „Rezept fotografieren oder von Hand eintragen“ in der Datenbank.** `supabase/seed_v28_brain.sql` ist neu
    erzeugt; die Live-Datenbank hat noch den alten Text. Wirkt nur auf die Fähigkeiten-Liste im Brain; einspielen nur mit Julius' Ja.
    → v2.12 ändert dort auch „Behandlung diktieren“ (Diktat wartet ohne Netz auf dem Gerät).
64. **v2.10: Sitzungen ohne Rezept (TP-04: 11–14).** Die Testdaten haben die Lücke absichtlich; im echten Betrieb ist das ein
    Abrechnungsthema – Philipp fragen, ob Puls das schon beim Speichern einer Notiz melden soll (nicht erst im Bericht).
65. ~~**v2.10.1: „Keine Empfehlung diktiert“ doppelt in der Bericht-Karte.**~~ Behoben in v2.11 (live seit 21.12.2026).
66. **Eigene Zugänge einschalten** (E3–E5 im Nachtbericht): erst Philipp zeigen, dann Migration, Geheimnis, Schalter im Worker und in `config.js`.
67. **v2.12 live stellen** – nur nach Julius' Ja, Schritte im Abschnitt v2.12.
68. **v2.12 auf echten Handys prüfen** (je ein iPhone und ein Android, 10 Minuten): auf den Startbildschirm legen und von dort starten ·
    neu anmelden · im Flugmodus diktieren, Flugmodus aus → geht von selbst raus · App mitten im Diktat wegwischen und wieder öffnen →
    Diktat ist da · während des Sendens sperren · Entwurf mit offener Tastatur bearbeiten · doppelt auf „Behandlung diktieren“ tippen →
    nur die Auswahl geht auf.
69. **Modellwechsel** (README „Modellwechsel“): (a) Opus 5.6 verlangt 30 Tage Speicherung bei Anthropic. **Berichtigt am
    22.12.:** Ein normales API-Konto speichert ohnehin bis zu 30 Tage und erfüllt das schon. Zu klären ist es nur, wenn für echte
    Patientendaten „gar nicht speichern“ vereinbart werden soll (dann Opus 5.5 oder Sonnet 5.6);
    (b) `@anthropic-ai/sdk` aktualisieren (hier 1.1.0, aktuell 1.24.0); (c) 20–30 erfundene Diktate, Rezepte und Fragen alt gegen neu
    mit echtem Claude vergleichen, auch die Zeit; (d) erst Gespräch und Brain umstellen, später Notiz, Rezept und Bericht.
70. ~~**Datenschutz-Antwort in der Hilfe gegenlesen**~~ – erledigt am 22.12.2026, von Puls-Claude gegengelesen, stimmt so (`einfuehrung.js`, Frage „Wo liegen die Daten, und wer sieht sie?“): nennt Frankfurt, Cloudflare und
    Anthropic (USA). Sie ist aus README und Code abgeleitet, nicht juristisch geprüft.
71. **Wer gibt neuen Kolleginnen den Zugangscode?** Puls sagt auf Nachfrage nur, dass es ihn in der Praxis gibt; die Hilfe-Seite nennt
    niemanden. Mit Philipp festlegen.
72. **Ideen, nicht gebaut:** Ton vor dem Senden komprimieren (etwa ein Fünftel der Datenmenge, braucht einen Test mit echter
    Spracherkennung) · getippten, nicht gesendeten Text beim Wegwischen behalten · Demo-Daten erst in der Demo laden (32 kB weniger).
