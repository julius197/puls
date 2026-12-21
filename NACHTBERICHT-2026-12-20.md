# Nachtbericht 20./21.12.2026 – Branch `nacht/2026-12-20`

> **Nachtrag 21.12.2026, 15:03:** E1 ist erledigt. Julius hat „Ja, mergen“ gesagt, der Stand ist als v2.10.1 live (Worker und Oberfläche). THEDEX und Zugänge sind aus, die Migration ist nicht eingespielt. „Keine Empfehlung diktiert“ steht nur im PDF nicht mehr doppelt, in der Karte am Bildschirm noch. Einzelheiten: `PULS-LOG.md`, „v2.10.1“.

**Das Wichtigste in 8 Zeilen**

1. **THEORG-Austausch (THEDEX)** ist als Prototyp fertig. Personen kommen aus THEORG-Dateien in Puls, genau wie beim Rezept-Foto: Puls ordnet nichts still zu. Bericht und Sitzungen gehen als Datei zurück an THEORG. Der Schalter ist aus.
2. **Eigene Zugänge** sind fertig. Jede Person hat Name und eigenen Code, oben steht „Angemeldet als …“. Notizen und Brain zeigen „von Anna“. Philipp legt Zugänge an und sperrt sie. Der gemeinsame Code gilt weiter. Der Schalter ist aus.
3. **Der Therapiebericht** passt jetzt auf **eine Seite**. Die Empfehlung steht direkt nach dem Befund, die Belege kommen als Anhang auf Seite 2.
4. Nichts ist live: kein Merge in main, kein Deploy, die echte Datenbank ist unberührt. Die Migration wurde nur in einer Wegwerf-Datenbank geprüft (27/27).
5. Prüfungen **vorher 1046 Unit-Tests, nachher 1086**, dazu drei neue Browser-Prüfungen (THEDEX 444, Zugänge 388, Bericht auf einer Seite). Alle grün, Tabelle unten.
6. Der Klassik-Test (Philipps Team, schnell und ungeduldig) lief nach jedem Punkt, zuletzt mit beiden Schaltern an: 150/150. Gefunden und behoben: **3 echte Fehler** (siehe „Funde“).
7. **Achtung beim Mergen:** Der neue Bericht und zwei kleine Korrekturen hängen **nicht** an einem Schalter. Sie gingen mit einem Merge sofort live. Das ist gewollt, aber eine Entscheidung (Punkt E1).
8. Für Julius offen: 8 Entscheidungen, je eine Zeile mit Empfehlung. Die wichtigste ist E2: THEORG/SOVDWAER die 6 Fragen stellen, sonst bleibt THEDEX ein Prototyp.

---

## Was besser ist (in Worten für Philipp)

### 1. Puls und THEORG reden miteinander (Prototyp)

THEORG kann heute schon kleine Austausch-Dateien schreiben („THEDEX“). Puls kann diese Dateien jetzt lesen:

- **Neue Person aus THEORG:** Puls zeigt eine Karte wie beim Rezept-Foto. Man prüft die Felder und klickt „Übernehmen“. Vorher wird nichts gespeichert.
- **Gibt es die Person schon?** Puls schlägt sie nur vor, wenn Name, Geburtsdatum **und** Adresse passen. Bei zwei „Michael Mustermann“ entscheidet ein Mensch.
- **Umzug oder neue Telefonnummer:** Puls zeigt jede Änderung einzeln („Straße: alt → neu“). Übernommen wird nur, was man abhakt.
- **„Gelöscht“ in THEORG:** Puls sagt, wen es betrifft, und **löscht nichts**.
- **Zurück nach THEORG:** unter dem Therapiebericht „Für THEORG“ (ZIP mit PDF), in der Akte „Sitzungen für THEORG“.

Einschränkung: THEDEX kennt **keine Rezeptdaten**. Das und weitere offene Fragen an THEORG stehen auf einer Seite in
[THEDEX-ERKLAERUNG.md](THEDEX-ERKLAERUNG.md).

| Bekannte Person aus THEORG | Umzug: Änderungen einzeln | Zwei gleiche Namen: Mensch wählt |
|---|---|---|
| ![](screenshots/nacht-2026-12-20/thedex/chromium-handy-light-1-bekannt.png) | ![](screenshots/nacht-2026-12-20/thedex/chromium-handy-light-2-umzug.png) | ![](screenshots/nacht-2026-12-20/thedex/chromium-handy-light-3-doppelt.png) |

### 2. Jede Person im Team hat einen eigenen Zugang

- Philipp öffnet die **Einstellungen** und legt unter „Zugänge im Team“ seinen eigenen Zugang an. Er ist der erste und deshalb automatisch Inhaber. Dann folgt je Person ein Zugang mit Name und Rolle (Team oder Inhaber).
- Jede Person bekommt einen **8-stelligen Code**, der **nur einmal** zu sehen ist. Philipp gibt ihn der Person persönlich.
- Wer sich mit dem eigenen Code anmeldet, sieht **„Angemeldet als Anna“**.
- **Notizen** zeigen „erfasst von Anna · bearbeitet … von Philipp“. Das **Brain** zeigt „Zuletzt geändert … von Anna“, auch im Verlauf.
- Philipp kann einen Zugang **sperren**: Der Code gilt sofort nicht mehr, Annas offene Seite meldet sich ab. Er kann auch einen **neuen Code** vergeben oder wieder **entsperren**. Den letzten Inhaber kann man nicht aussperren.
- Der **gemeinsame Praxis-Code gilt weiter**. Er wird erst abgeschaltet, wenn Julius es will (E5).

| Vorher: Einstellungen | Nachher: erster Code für Philipp | Nachher: Liste, Anna gesperrt |
|---|---|---|
| ![](screenshots/nacht-2026-12-20/zugaenge/vorher-einstellungen.png) | ![](screenshots/nacht-2026-12-20/zugaenge/chromium-handy-light-2-erster-code.png) | ![](screenshots/nacht-2026-12-20/zugaenge/chromium-laptop-light-3-liste-gesperrt.png) |

| Notiz: wer hat's geschrieben | Brain: wer hat's geändert | Gesperrt: zurück zur Anmeldung |
|---|---|---|
| ![](screenshots/nacht-2026-12-20/zugaenge/chromium-handy-light-4-notiz-von.png) | ![](screenshots/nacht-2026-12-20/zugaenge/chromium-handy-light-4-brain-von.png) | ![](screenshots/nacht-2026-12-20/zugaenge/chromium-handy-light-5-gesperrt.png) |

### 3. Der Therapiebericht auf einer Seite

Aus Sicht der Ärztin: Sie will in 30 Sekunden wissen, **wer, was, wie geht's jetzt, was empfehlt ihr**.

- Alles, was sie lesen soll, steht jetzt auf **Seite 1**. Die Belege („aus welcher Sitzung stammt das?“) sind nur für Rückfragen da und stehen als **Anhang auf Seite 2**.
- **Patient und Diagnose** stehen in **einem** Kasten oben.
- Die **Empfehlung** kommt direkt nach dem „Befund zum Berichtszeitpunkt“, dann folgen die Eigenübungen. Fehlt die Empfehlung, steht das **einmal** orange an dieser Stelle und nicht mehr doppelt.
- Kurze Maßnahmen stehen in zwei Spalten.
- Die Reihenfolge und die Überschriften ändert man weiter an **einer** Stelle: `BERICHT_ABSCHNITTE` in `praxislogik.js`. Die Prüfungen lesen sie von dort mit.

| Vorher Seite 1 | Vorher Seite 2 | Nachher Seite 1 | Nachher Seite 2 (Anhang) |
|---|---|---|---|
| ![](screenshots/nacht-2026-12-20/bericht/pdf-vorher-1.png) | ![](screenshots/nacht-2026-12-20/bericht/pdf-vorher-2.png) | ![](screenshots/nacht-2026-12-20/bericht/pdf-nachher-1.png) | ![](screenshots/nacht-2026-12-20/bericht/pdf-nachher-2.png) |

---

## Funde

### Behoben (jeder mit eigener Prüfung)

| Fund | Wo | Ursache | Prüfung |
|---|---|---|---|
| THEDEX: „Datei ist leer“ bei jeder Demo-Datei | Safari/Chrome neu | Neue Browser haben an Dateien eine eigene `bytes()`-Funktion, die unser Feld überdeckte | `tests/nacht-thedex.mjs` Schritt 6 |
| Handy: Seitenschublade blieb offen und lag über der neuen Seite, wenn die Adresse von außen wechselte (Zurück, Link, Lesezeichen) | alle Handys | Nur Links **in** der Schublade schlossen sie | `tests/nacht-zugaenge.mjs` „Adresswechsel schließt die Schublade“ |
| Zugänge: eigene Zeile zeigte „noch nie angemeldet“, obwohl man gerade angemeldet ist | Einstellungen | „Hier als … anmelden“ schreibt keine Anmeldezeit | `tests/nacht-zugaenge.mjs` „eigene Zeile jetzt angemeldet“ |
| Datenbank: Supabase gibt dem Server-Schlüssel auf neuen Tabellen auch **Löschen** | Migration | Supabase-Voreinstellung | `worker/dev/zugaenge_db_pruefen.mjs` (Zugänge kann man nur sperren, nie löschen) |
| Bericht: „Keine Empfehlung diktiert“ stand zweimal | PDF | im Abschnitt **und** unter „Offene Punkte“ | `worker/test/v210.test.js` |

Dazu mehrere Fehler in den **neuen Prüfungen selbst** (falsche Adresse, zu früh gemessen). Diese sind in den Prüfungen behoben und keine App-Fehler.

### Offen (aus dem echten Claude-Test vom 20.12., 22:48 – nichts davon in dieser Nacht angefasst)

Grund: Diese Funde betreffen die Bericht-KI mit echtem Claude. Heute Nacht waren nur Test-Attrappen erlaubt, also keine
echten KI-Aufrufe. Ein Prompt-Fix ließe sich nicht prüfen. Volltext:
`~/Documents/Julius Brain/Briefkasten/An Puls-Claude/2026-12-20 2248 – v2.10 Claude-Test.md`.

| # | Fund | Empfehlung |
|---|---|---|
| F1 | Zusammenfassungen von Puls stehen in Anführungszeichen, als hätte der Patient sie gesagt | als Nächstes beheben (Bericht-Prompt: „angabe_patient“ nur bei wörtlichem Zitat) |
| F2 | Ein Befund aus Sitzung 2 steht unter „Befund bei Behandlungsbeginn“ (TP-03) | mit F1 zusammen: Beginn = nur Sitzung 1 |
| F3 | Auf „Geschlecht?“ antwortet Puls „nirgends gespeichert“, obwohl im Diktat „Patient/Patientin“ steht | sammeln, klein |
| F4 | „3. Behandlung“ als Befund, ein Plan als aktueller Befund | mit F1 |
| F5 | falsche Sitzungsnummer („ab Sitzung 21“ statt 17) | mit F1 |

---

## Prüfungen: vorher → nachher

Gemessen gegen frische lokale Server, je Suite ein eigener. Die bestehenden Suiten liefen **mit beiden Schaltern aus**, also so, wie ein Merge live ginge.

| Prüfung | vorher (v2.10) | nachher | |
|---|---|---|---|
| Unit-Tests (`cd worker && npm test`) | 1046 | **1086** | +22 THEDEX, +16 Zugänge, +2 Bericht auf einer Seite |
| v2.10 (Bericht, Rezept von Hand) | 288 | **288** | |
| Klassik-Test | 150 | **150** | auch mit THEDEX an: 150 · mit beiden Schaltern an: 150 |
| Klassik-Zweige (1440 zufällige Schritte) | 0 Befunde | **0 Befunde** | mit THEDEX an; mit beiden an: 0 Befunde |
| Bewegung („nichts ploppt“) | 38 | **38** | mit THEDEX an: 38 · mit beiden an: 38 |
| v2 | 564 | **564** | |
| v2.5 | 134 | **134** | |
| v2.6 Aufnahme / Abläufe | 392 / 324 | **392 / 324** | |
| Einstellungen | 86 | **94** | +8: „Schalter aus → kein Abschnitt Zugänge“ |
| Eingabefelder | alle grün | **alle grün** | |
| Namens-Wächter | 270 | **270** | auch mit beiden Schaltern an: 270 |
| Zwei Geräte (Brain-Server) | 110 | **110** | |
| Brain | 794 | **794** | eine WebKit-Prüfung war einmal rot („Lücke über den Worker“) und danach 2× grün; auf main ebenfalls grün → Wackler, kein Fehler |
| Brain-Thema | 20 | **20** | |
| Design / Design-Leistung | bestanden | **bestanden** | |
| **neu:** THEDEX im Browser | – | **444** | Chromium + WebKit, Handy/Laptop/320 px, hell/dunkel |
| **neu:** Zugänge im Browser | – | **388** | dito, mit eigenem Server je Lauf |
| **neu:** Migration in Wegwerf-Datenbank | – | **27** | einspielen 2×, App dagegen, v2.10 dagegen, Rechte, Rückweg 2×, erneut einspielen |

Hinweis: Die Brain-Suite braucht `PULS_BRAIN_SPEICHER=geraet` am lokalen Server (Stand vor v2.8). Ohne diese Einstellung sind zwei
Prüfungen in Teil 4 rot, auf main genauso. Das ist kein neuer Fehler.

---

## Was Julius entscheiden muss (je eine Zeile, mit Empfehlung)

| | Frage | Empfehlung |
|---|---|---|
| E1 | Branch mergen? Der **Bericht auf einer Seite** und die zwei kleinen Korrekturen (Schublade, „jetzt angemeldet“) gehen dann **sofort live**. THEDEX und Zugänge bleiben aus. | **Ja**, nachdem du den Bericht (Bilder oben) gesehen hast. Ich habe ihn als Verbesserung gebaut, Philipp hat ihn noch nicht gesehen. |
| E2 | THEORG/SOVDWAER die 6 Fragen aus `THEDEX-ERKLAERUNG.md` stellen (Sender-Kennung, Rezeptdaten, IDT-Cloud …)? | **Ja, zuerst.** Ohne Antworten bleibt THEDEX ein Prototyp. |
| E3 | Eigene Zugänge einschalten? | **Erst Philipp zeigen** (lokal, 2 Minuten, siehe unten). Danach in dieser Reihenfolge: Migration einspielen, Geheimnis setzen (E4), Schalter im Worker und in `config.js` an. |
| E4 | Eigenes Geheimnis `PULS_ZUGANG_GEHEIMNIS` im Worker setzen? | **Ja, vor E3.** Ohne eigenes Geheimnis nimmt Puls den gemeinsamen Code. Ändert man den, gelten alle eigenen Codes nicht mehr. |
| E5 | Gemeinsamen Code abschalten (`PULS_GEMEINSAMER_CODE=aus`)? | **Später**, etwa 2 Wochen nachdem alle ihren eigenen Code haben. Es wirkt ohnehin erst, wenn es einen Inhaber gibt. |
| E6 | Rezepte und Patienten auch mit „von …“? (Heute haben nur Notizen und Brain das, wie bestellt.) | **Nein, vorerst.** Erst sehen, ob das Team es bei Notizen nutzt. |
| E7 | THEDEX-Rezepte bekommen als Quelle weiter „von Hand“? | **Ja, bis zum echten Anschluss.** Eine eigene Quelle „THEORG“ kommt erst dann. |
| E8 | F1–F5 aus dem Claude-Test beheben (braucht echte KI-Aufrufe zum Prüfen)? | **Ja, als nächster Auftrag**, F1 zuerst. |

## Meine Annahmen (weil du nicht da warst)

- **Code-Länge:** 8 Ziffern. Lang genug gegen Raten (zusätzlich Bremse nach 20 Fehlversuchen) und am Handy schnell getippt. Gespeichert wird nur ein Prüfwert (HMAC), nie der Code.
- **Anmeldung:** dasselbe Feld wie heute. Puls erkennt selbst, ob es der gemeinsame oder ein eigener Code ist.
- **„Von“:** Gespeichert wird der Name zum Zeitpunkt der Änderung. Benennt Philipp Anna später um, bleibt bei alten Notizen „Anna“.
- **Zugänge werden nie gelöscht, nur gesperrt.** So bleibt nachvollziehbar, wer was geändert hat.
- **Die Demo (`?demo=1`) hat keine Zugänge.** Sie zeigt nur, wie es heute ist. Die Zugänge probiert man am lokalen Server aus.
- Höchstens 50 Zugänge, Namen 2–40 Zeichen, keine doppelten Namen.
- **Bericht:** Die Empfehlung ist vor die Eigenübungen gerückt, weil die Ärztin sie als Nächstes sucht. Das ist eine Änderung an einer Stelle und lässt sich jederzeit zurückdrehen.

## In zwei Minuten ansehen

Im Projektordner von Puls (Terminal):

```bash
git switch nacht/2026-12-20
```

```bash
cd worker && PULS_THEDEX=1 PULS_ZUGAENGE=1 PORT=8788 node dev/lokal.mjs
```

- **THEDEX:** <http://localhost:8788/?demo=1>, dann „Rezept“ antippen. Unter „Demo: THEORG-Datei wählen“ stehen erfundene Dateien.
- **Zugänge:** <http://localhost:8788/> (ohne demo), Code `test`, dann Einstellungen → „Zugänge im Team“ → eigenen Namen eintragen.
- **Bericht:** in der Demo TP-04 öffnen, Bericht erstellen, „Als PDF“.
- Zurück zu main: `git switch main`.

## Was ich nicht getan habe

- Kein Merge, kein Push auf main, kein `wrangler deploy`, keine Änderung an der echten Datenbank, keine echte KI und keine bezahlten Dienste, keine Nachrichten an Menschen.
- Die Migration `supabase/migrations/20261220_v211_zugaenge.sql` ist **nicht eingespielt**. Rückweg: `supabase/rueckweg/20261220_v211_zugaenge.sql`.
