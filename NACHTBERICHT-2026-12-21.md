# Nachtbericht 21./22.12.2026 – Branch `nacht/2026-12-21`

> **Nachtrag 22.12.2026, 17:14:** E1 ist erledigt. Julius hat „Ja, live stellen“ gesagt, v2.12 ist seit 17:01 live (Worker und Oberfläche). E4 ist erledigt, die Datenschutz-Antwort in der Hilfe stimmt so. **E3 berichtigt:** Ein normales Konto bei Anthropic speichert ohnehin bis zu 30 Tage ([Anthropic](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data)) und erfüllt die Vorgabe von Opus 5.6 damit schon ([Doku](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)). Zu klären ist das nur, wenn für echte Patientendaten „gar nicht speichern“ vereinbart werden soll. Die Liste für die echten Handys steht noch aus.

**Das Wichtigste in 8 Zeilen**

1. **Puls ist eine App.** Man legt sie auf iPhone und Android auf den Startbildschirm. Sie hat ihr eigenes Fenster und startet auch ohne Netz. Bei langsamem Netz ist sie am nächsten Tag nach 0,2 statt 4,3 Sekunden da (Chrome).
2. **Kein Diktat geht verloren.** Fehlt das Netz, bleibt die Aufnahme auf dem Handy, Puls zeigt „1 Diktat wartet“ und schickt sie später von selbst. Das klappt auch nach dem Neuladen und wenn jemand die App mitten im Diktat wegwischt. Nie doppelt, danach vom Gerät gelöscht.
3. **Neue Kolleginnen** sehen beim ersten Start vier kurze Karten (unter einer Minute zu lesen). Dazu gibt es eine Seite „Hilfe“ mit den zehn häufigsten Fragen.
4. **Wichtigster Fund, heute schon live:** Wer doppelt auf „Behandlung diktieren“ tippt, wählt dabei unbemerkt den Patienten, der gerade unter dem Finger auftaucht. Das Diktat landet dann beim Falschen. In der neuen Fassung behoben.
5. Insgesamt rund 70 Funde behoben, über 20 davon stecken in der heutigen Live-Fassung. Prüfungen im Browser 5.989 → 8.019, Unit-Tests 1.112 → 1.551, alle grün.
6. **Nichts davon ist live:** Die heutige Fassung läuft unverändert, die Datenbank ist unberührt, es gab keine echten KI-Aufrufe. THEDEX und die eigenen Zugänge bleiben aus.
7. **Nicht geprüft: echte Handys.** Alles lief am Rechner in den Browsern von Apple und Google, in Handy-Größe. Deshalb gleich nach dem Livegang zehn Minuten mit einem iPhone und einem Android testen (Liste unten).
8. **Du entscheidest:** neue Fassung live stellen (E1, Empfehlung: ja) und neue KI-Modelle (E2 und E3, Empfehlung: erst vergleichen, dann in zwei Schritten).

---

## Was besser ist (in Worten für Philipp)

Alle Bilder und Videos zeigen Testdaten in einem Testbrowser in Handy-Größe. Die Spracherkennung ist dort nachgebaut, darum steht im Diktat „[Demo ohne Spracherkennung …]“.

### 1. Puls liegt wie jede App auf dem Startbildschirm

- Nach der Anmeldung zeigt die Startseite einen ruhigen Hinweis „Puls als App“. Ein Tipp öffnet die Anleitung, passend zum Handy. Der Hinweis kommt an höchstens drei Tagen und lässt sich wegtippen.
- Danach startet Puls mit eigenem Zeichen, eigenem Startbild und ohne Browserleiste.
- Neue Fassungen kommen von selbst, aber nie, während jemand tippt, spricht oder einen Patienten gewählt hat.
- Für den schnellen Start merkt sich das Handy nur die leere App, nie Notizen, Berichte oder Patientendaten. Deine Gespräche liegen wie bisher auf dem eigenen Gerät, wartende Diktate nur, bis sie gesendet sind (Teil 2).

![Hinweis auf der Startseite, Anleitung am iPhone, Anleitung am Android-Handy](screenshots/nacht-2026-12-21/app-hinweis-und-anleitung.jpg)

![App-Zeichen auf iPhone und Android, Startbild hell und dunkel (nachgestellt)](screenshots/nacht-2026-12-21/app-zeichen.jpg)

**Video:** Puls am nächsten Tag öffnen, langsames Netz. Links heute, rechts neu (8 Sekunden).

[![Video: Start am nächsten Tag, vorher und nachher](screenshots/nacht-2026-12-21/film-start-am-naechsten-tag.jpg)](screenshots/nacht-2026-12-21/start-am-naechsten-tag.mp4)

| Wie lange dauert der Start? (Chrome · Safari) | heute live | neu |
|---|---|---|
| Langsames Netz, nächster Tag | 4,3 s · 1,3 s | **0,2 s · 0,25 s** |
| Langsames Netz, allererster Besuch | 7,1 s · 4,0 s | **4,4 s · 4,4 s** |
| Sehr langsames Netz, nächster Tag | 8,1 s · 2,2 s | **0,2 s · 0,2 s** |
| Sehr langsames Netz, allererster Besuch | 17,7 s · 12,2 s | **13,2 s · 13,3 s** |

Langsam heißt 1,5 Mbit/s, sehr langsam 0,4 Mbit/s. Gemessen am Rechner mit gedrosseltem Netz, je drei Läufe. In Safari dauert nur der allererste Besuch etwas länger (0,4 bis 1,1 s), weil einmalig 50 kB mehr geladen werden.

### 2. Kein Diktat geht verloren

- Die Aufnahme liegt vom ersten Ton an auf dem Handy, nicht erst nach dem Loslassen.
- Fehlt das Netz, steht unter der Eingabe „1 Diktat wartet aufs Netz“. Man kann einfach weiterarbeiten und weiter diktieren.
- Ist das Netz wieder da, schickt Puls alles von selbst nach: nach dem Neuladen, nach dem App-Wechsel, nach dem Sperren. Jede Aufnahme genau einmal, danach ist sie vom Gerät gelöscht.
- Das gilt auch für „Speichern“: Eine Notiz, die beim Speichern am Netz scheitert, wartet genauso.
- „Abmelden“ und „Alle Gespräche löschen“ löschen auch, was noch wartet. Puls fragt vorher und nennt die Zahl.

![Ohne Netz wartet das Diktat, mit Netz ist es von selbst gesendet](screenshots/nacht-2026-12-21/diktat-wartet.jpg)

| Diktat ohne Netz: links heute, rechts neu (25 s) | App mitten im Diktat zu und wieder auf (18 s) |
|---|---|
| [![Video: Diktat ohne Netz](screenshots/nacht-2026-12-21/film-diktat-ohne-netz.jpg)](screenshots/nacht-2026-12-21/diktat-ohne-netz.mp4) | [![Video: App mitten im Diktat geschlossen](screenshots/nacht-2026-12-21/film-app-mitten-im-diktat-zu.jpg)](screenshots/nacht-2026-12-21/app-mitten-im-diktat-zu.mp4) |

**Was das Handy nicht erlaubt (ehrlich):**

- **Senden geht nur, solange Puls offen ist.** Safari kennt kein Nachsenden im Hintergrund ([Browser-Tabelle von MDN](https://github.com/mdn/browser-compat-data/blob/main/api/SyncManager.json)). Wer im Keller diktiert und das Handy einsteckt, dessen Diktat geht raus, sobald Puls wieder offen ist. Bis dahin liegt es sicher auf dem Gerät.
- **Wird die App mitten im Sprechen geschlossen,** fehlen in Safari die letzten ein bis zwei Sekunden. In Chrome fehlt meist nichts, höchstens die letzte Sekunde. Puls sagt dazu, dass am Ende etwas fehlen kann.
- **Die App auf dem iPhone hat ihren eigenen Speicher** ([web.dev](https://web.dev/learn/pwa/installation)). Dort meldet man sich einmal neu an, alte Gespräche aus Safari sind dort nicht zu sehen.
- **Im normalen Safari** darf Apple Website-Daten nach sieben Nutzungstagen ohne Besuch löschen. Für Apps auf dem Home-Bildschirm rechnet Apple nicht damit ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). Auch deshalb am iPhone die App benutzen.

### 3. Neue Kolleginnen finden sich zurecht

- Beim ersten Start zeigt Puls vier Karten: diktieren, Rezept, Bericht, Brain. Der Rundgang lässt sich jederzeit schließen und später in den Einstellungen wieder öffnen.
- „Hilfe“ beantwortet zehn Fragen in einfachen Worten, zum Beispiel „Was passiert, wenn das Netz weg ist?“. Von dort geht es direkt zur passenden Stelle.
- Man kann Puls auch einfach fragen („Wie lege ich dich auf mein Handy?“). Puls kennt die neuen Funktionen.

![Die vier Karten des Rundgangs](screenshots/nacht-2026-12-21/rundgang.jpg)

| Rundgang (13 s) | Hilfe und Einstellungen |
|---|---|
| [![Video: Rundgang](screenshots/nacht-2026-12-21/film-rundgang.jpg)](screenshots/nacht-2026-12-21/rundgang.mp4) | ![Hilfe-Seite und Einstellungen](screenshots/nacht-2026-12-21/hilfe-und-einstellungen.jpg) |

### 4. Mit einer Hand, auch am kleinen Handy

- **Doppelt getippt zählt einmal.** Wer aus Gewohnheit doppelt tippt, löst nichts Falsches mehr aus.
- **Das Mikrofon bleibt unter dem Daumen.** Bisher sprang es beim Halten zur Seite, und „Stopp“ lag plötzlich unter dem Finger.
- **Jede Tippfläche ist mindestens 44 Pixel groß,** Mikrofon und Senden 48. Vorher waren 21 Arten von Knöpfen kleiner. Einzige Ausnahme sind die Beleg-Nummern mitten im Berichtstext.
- **Mit offener Tastatur** bleibt beim Bearbeiten eines Entwurfs fast der ganze Platz frei: 258 statt 98 Pixel am kleinsten Android-Handy.

| Doppelt getippt (heute · neu) | Mikrofon beim Halten (heute · neu) |
|---|---|
| ![Doppeltipp auf „Behandlung diktieren“](screenshots/nacht-2026-12-21/doppelt-getippt.jpg) | ![Aufnahme-Leiste](screenshots/nacht-2026-12-21/aufnahme-leiste.jpg) |

| Tastatur offen (heute · neu) | Kleines Handy, 320 Pixel (heute · neu) |
|---|---|
| ![Entwurf bearbeiten mit offener Tastatur](screenshots/nacht-2026-12-21/tastatur-offen.jpg) | ![Kleines Handy](screenshots/nacht-2026-12-21/kleines-handy.jpg) |

### 5. Neue KI-Modelle sind vorbereitet, aber nicht an

Welches KI-Modell welche Aufgabe übernimmt, lässt sich jetzt an einer Stelle einstellen (`worker/wrangler.toml`). Heute läuft überall Opus 5.5, und das bleibt so. Lässt sich ein neues Modell nicht nutzen, antwortet automatisch das bisherige.

| Aufgabe | heute | Vorschlag | Warum |
|---|---|---|---|
| Gespräch, Fragen, Suche | Opus 5.5 | **Sonnet 5.6** | kurze Antworten, halber Preis |
| Vorschlag fürs Brain | Opus 5.5 | **Sonnet 5.6** | wenige Sätze, ein Mensch gibt sie frei |
| Diktat → Notiz | Opus 5.5 | **Opus 5.6** | geht in die Akte, gleicher Preis |
| Rezept-Foto | Opus 5.5 | **Opus 5.6** | Ziffern und Handschrift |
| Therapiebericht | Opus 5.5 | **Opus 5.6** | geht an die Arztpraxis |

Die genauen Namen und Preise der Modelle stehen eindeutig in der [Anthropic-Doku](https://platform.claude.com/docs/en/models/overview). Wie gründlich die KI nachdenkt, lässt sich in fünf Stufen einstellen. Ich schlage überall die mittlere vor (`medium`), die Anthropic [als Start empfiehlt](https://platform.claude.com/docs/en/build-with-claude/effort).

**Der Haken:** Opus 5.6 gibt es nur, wenn Anthropic die Daten 30 Tage speichern darf ([Datenspeicherung je Modell](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention)). Sonnet 5.6 und Opus 5.5 verlangen das nicht. Für Gesundheitsdaten ist das eine echte Entscheidung (E3). Ob Sonnet 5.6 auch schneller ist, habe ich nicht gemessen, dafür wären echte Aufrufe nötig.

---

## Funde

### Behoben (die wichtigsten, alle rund 70 stehen in `PULS-LOG.md`, Abschnitt v2.12)

„Live“ heißt: steckt in der heutigen Fassung v2.11. Die übrigen entstanden im neuen Code dieser Nacht und waren nie live.

| Fund | Live? | Prüfung |
|---|---|---|
| Doppeltipp auf „Behandlung diktieren“ wählte unbemerkt den Patienten unter dem Finger (9 von 9 Versuchen in der Demo, 3 von 3 mit 14 Patienten) | **ja** | `tests/doppeltipp.mjs` |
| Wer das Mikrofon losließ, bevor es bereit war, bekam keinen Hinweis und konnte glauben, das Diktat sei gesendet. Jetzt steht dort sofort „Noch nichts aufgenommen“ | **ja** | `tests/v26-aufnahme.mjs` |
| Mikrofon sprang beim Halten 54 Pixel weg, „Stopp“ lag unter dem Daumen | **ja** | `tests/v26-aufnahme.mjs`, `tests/handy.mjs` |
| Nach „Abmelden und Gespräche löschen“ legte ein zweites offenes Fenster den Text wieder auf das Gerät | **ja** | `tests/warteschlange.mjs` |
| „Zurück“ bei offenen Einstellungen wechselte die Seite dahinter, das Fenster blieb liegen | **ja** | `tests/doppeltipp.mjs` |
| iPhones vor iOS 16.4: Demo und Brain-Fragen fielen still aus | **ja** | Unit-Test (kein altes Gerät da) |
| 21 Arten zu kleiner Knöpfe; „Löschen“ am Rezept nur 20 bis 29 Pixel breit | **ja** | `tests/handy.mjs` |
| Tastatur verdeckte den Entwurf; am iPhone quer lagen Notizen unter der Kamera | **ja** | `tests/handy.mjs` |
| Brain am Handy: Wer langsam doppelt auf einen Punkt tippte, landete manchmal bei einem anderen Eintrag. Stockte das Handy, sprang das Bild, statt zu gleiten | **ja** | `tests/brain-r1-graph.mjs` |
| Sprang beim Sortieren eines Diktats oder beim Rezept-Foto das Ersatzmodell der KI ein, kam nur „nicht lesbar“ | **ja** | Unit-Test mit nachgebauter Antwort |
| Handy-Speicher voll: Diktat gesendet, vom Gerät gelöscht und nach dem Neustart nirgends | nein | `tests/warteschlange.mjs` |
| Ein Fenster geht mitten im Diktat zu, ein zweites ist offen: nichts wurde gesendet | nein | `tests/warteschlange.mjs` |
| WLAN verbunden, aber ohne Internet: Diktat wartete bis zu drei Minuten zu lang | nein | `tests/warteschlange.mjs` |
| Abmelden in einem Fenster, das zweite schickte das wartende Diktat trotzdem | nein | `tests/warteschlange.mjs` |
| Neue Fassung, die sich nicht einrichten ließ, hing für immer | nein | `tests/app-huelle.mjs` |

In den letzten Runden waren noch einige Prüfungen rot. Dreimal lag es an Puls: am springenden Bild im Brain, am langsamen Doppeltipp im Brain und am fehlenden Hinweis am Mikrofon. Alle drei sind behoben. Sonst lag es an der Prüfung selbst. Entweder tippte sie schneller als ein Mensch zweimal auf dieselbe Stelle, und das zählt Puls jetzt als einen Tipp. Oder sie schaute auf dem ausgelasteten Rechner zu früh hin.

### Offen

| Punkt | Grund |
|---|---|
| Echtes iPhone und Android nicht geprüft | Hier gibt es kein Gerät. Liste zum Abhaken steht unten |
| Getippter, noch nicht gesendeter Text ist nach dem Wegwischen weg | War schon immer so. Gesprochenes ist sicher, Getipptes wäre ein eigener kleiner Auftrag |
| Anleitung im Samsung-Browser: Wortlaut nicht geprüft | Kein Gerät. Apple und Chrome habe ich nachgelesen |
| Handy-Uhr wird zwischen „Alle löschen“ und dem Diktat zurückgestellt | Behoben, hat aber keine eigene Prüfung (sehr selten) |
| Bildrate beim Scrollen nicht gemessen | Der Rechner war durch andere Programme ausgelastet, auch die heutige Live-Fassung fiel dabei durch. Auf einem ruhigen Rechner nachholen (`tests/design-leistung.mjs`) |
| Ton wird unkomprimiert gesendet, das dauert bei schwachem WLAN | Weniger Daten gehen, das braucht aber einen Test mit echter Spracherkennung |

---

## Prüfungen: vorher → nachher

Gezählt sind einzelne Prüfungen in Chrome und Safari zusammen, in Handy- bis Laptop-Größe, hell und dunkel. **Alle grün**, gezählt ist der jeweils letzte Lauf. Die letzten Korrekturen der Nacht betrafen den Graphen im Brain und die Hinweise am Mikrofon. Danach liefen noch einmal: Klassik-Test, Grundfunktionen, Bewegung, Handy, Warteschlange, Aufnahme, Einstellungen, Bericht und Rezept, Eingabefelder, Namens-Wächter, zwei Geräte, Umzug und alle Unit-Tests. Die übrigen stammen vom Stand kurz davor.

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

- **Zufälliges Herumtippen:** 960 zufällige Schritte, vorher und nachher 0 Fehler.
- **Übergang beim Livegang:** Alte Seite mit neuem Server und neue Seite mit altem Server bestehen den Klassik-Test (je 150 von 150).
- **Umstieg und Rückweg** mit den echten Dateien beider Fassungen: 32 von 32. Anmeldung, Gespräche und offene Entwürfe bleiben erhalten.
- **Auslieferung:** Alle neuen Dateien der App werden ausgeliefert, alle internen Dateien bleiben unerreichbar (404).

---

## Was Julius entscheiden muss (je eine Zeile, mit Empfehlung)

| | Frage | Empfehlung |
|---|---|---|
| E1 | v2.12 live stellen (App, Warteschlange, Rundgang, Handy)? | **Ja, abends nach der Sprechzeit,** und direkt danach die Handy-Liste unten. Philipp testet sonst zwei Wochen mit dem Doppeltipp-Fehler. Zurück geht es in wenigen Minuten, der Rückweg ist mit den echten Dateien geprüft |
| E2 | Gespräch und Brain auf Sonnet 5.6 umstellen? | **Ja, aber erst nach einem Vergleich** mit 20–30 erfundenen Fragen (echte KI-Aufrufe; 14 Berichte und 10 Fragen kosteten am 21.12. geschätzt 2–3,50 US-$) |
| E3 | Notiz, Rezept und Bericht auf Opus 5.6? Das heißt 30 Tage Speicherung bei Anthropic | **Noch nicht.** Erst mit Philipp und dem Datenschutz klären, bis dahin bleibt Opus 5.5 |
| E4 | Datenschutz-Antwort in der Hilfe („Wo liegen die Daten, und wer sieht sie?“) so lassen? | **Bitte vor E1 lesen.** Sie nennt Frankfurt, Cloudflare und Anthropic in den USA |
| E5 | Wer gibt neuen Kolleginnen den Zugangscode? | **Philipp.** Puls sagt auf Nachfrage nur, dass es den Code in der Praxis gibt. Die Hilfe-Seite nennt niemanden |
| E6 | Aufnahme ohne Halten (einmal tippen, frei sprechen)? | **Nein.** Philipp hatte sich über Aufnahmen beschwert, die weiterliefen |
| E7 | Neue Beschreibung von „Behandlung diktieren“ in die echte Datenbank? | **Kann warten,** bis ohnehin eine Datenbank-Änderung ansteht. Betrifft nur die Fähigkeiten-Liste im Brain |

## Meine Annahmen (weil du nicht da warst)

- **Abmelden löscht wartende Diktate immer,** auch wenn man die Gespräche behält. Puls sagt vorher, wie viele es sind.
- **Andere offene Fenster bleiben beim Abmelden angemeldet,** wie du es am 09.11. entschieden hast. Neu: Von dort kommt nichts mehr auf das Gerät, und ein Hinweis sagt es.
- **Gesprochenes wird immer nachgeholt, getippte Fragen nur bis zwölf Stunden.** Eine alte Frage will am nächsten Morgen niemand mehr beantwortet haben.
- **Ohne Netz zeigt die Patientenauswahl nur Kürzel aus den eigenen Gesprächen.** Die ganze Liste bleibt aus Datenschutz nie auf dem Gerät.
- **Nie doppelt ohne Datenbank-Änderung:** Jede Notiz bekommt ihre Nummer schon auf dem Handy. Kommt sie zweimal an, erkennt der Server das. Darum muss beim Livegang zuerst der Worker drankommen.
- **Kein Update, solange ein Patient gewählt ist.** Sonst ginge das nächste Diktat ohne Patient los.
- **Der Rundgang stört niemanden, der Puls schon kennt:** Auf Geräten mit Gesprächen und in der Demo öffnet er nicht von selbst. In der iPhone-App bietet Puls ihn nur an, denn gesehen hat man ihn kurz vorher in Safari.
- **Beim Schreiben in einem Entwurf** rückt die Eingabeleiste am Handy solange aus dem Weg.
- **Ohne Netz fragt Puls mindestens jede Minute nach,** und sofort, wenn jemand auf den Bildschirm tippt.

## In zwei Minuten ansehen

Der Projektordner `~/Desktop/AL/gabi` steht schon auf dem Branch. Im Terminal:

```bash
cd ~/Desktop/AL/gabi/worker && PULS_WLAN=1 npm run lokal
```

1. **Am Mac in Chrome:** <http://localhost:8788> öffnen, Code `test`. Der Rundgang öffnet sich von selbst. Gibt es in diesem Browser schon Gespräche: Einstellungen, „Rundgang“, „Ansehen“.
2. **Diktat ohne Netz:** Entwicklertools öffnen (⌥⌘I), „Netzwerk“, von „Keine Drosselung“ auf „Offline“ stellen. „Behandlung diktieren“, TP-01, Mikrofon halten und sprechen. Dann die Seite neu laden: Das Diktat wartet noch. Zurück auf „Keine Drosselung“: Es geht von selbst raus.
3. **Am Handy im selben WLAN:** Die Adresse steht im Terminal hinter „Am Handy im selben WLAN“. Fragt der Mac nach eingehenden Verbindungen, „Erlauben“ wählen. Ansehen, Rundgang, Hilfe und Tippen gehen. **Mikrofon und Installieren gehen dort nicht,** weil Handys beides nur auf https-Adressen erlauben.
4. Beenden mit Strg+C, zurück zur Live-Fassung mit `git switch main`.

### Liste für die echten Handys (nach dem Livegang, 10 Minuten)

- [ ] Hinweis „Puls als App“ antippen, der Anleitung folgen, von dort starten, neu anmelden
- [ ] Flugmodus an, diktieren, Flugmodus aus: Das Diktat geht von selbst raus
- [ ] Mitten im Diktat die App wegwischen und wieder öffnen: Das Diktat ist da
- [ ] Beim Senden das Handy sperren und wieder entsperren
- [ ] Entwurf bearbeiten, während die Tastatur offen ist
- [ ] Doppelt auf „Behandlung diktieren“ tippen: Es öffnet sich nur die Auswahl
- [ ] Am nächsten Tag Puls öffnen: sofort da, noch angemeldet

## Was ich nicht getan habe

- Kein Merge, kein Deploy, kein Push auf main. Die echte Datenbank ist unberührt. Der Branch liegt nur auf diesem Mac, nicht auf GitHub.
- Kein echtes Claude, keine echte Spracherkennung, keine bezahlten Dienste.
- Die Schalter für THEDEX und Zugänge nicht angefasst, keine Nachrichten verschickt, keine Konten angelegt.
- Nichts gelöscht, was nicht aus dieser Nacht stammt.
