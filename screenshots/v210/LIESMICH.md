# v2.10 – Bilder und Prüfprotokolle

Aufgenommen am 17./18.12.2026, Demo-Modus mit Testdaten (TP-04 Michael Mustermann, 24 Sitzungen, zwei Rezepte).
„Vorher“ = v2.9 genau wie live (`de28c3a`), „Nachher“ = Branch `puls-v2-10`. Playwright, Chromium (Handy 390 px, Laptop 1440 px)
und WebKit; PDFs über den echten Knopf „Als PDF“ geladen.

## Gegenüberstellungen
- `bericht-handy-vorher-nachher.png` – der Therapiebericht am Handy
- `bericht-pdf-vorher-nachher.png` – das PDF, Seite 1 und 2
- `von-hand-vorher-nachher.png` – „Von Hand eintragen“ direkt nach dem Tippen (vorher: Nachricht + Absturz der Karte)

## Einzelbilder (`einzeln/`)
Bericht vorher/nachher (Handy hell, Handy dunkel in WebKit, Laptop, mit „Belege zeigen“), beide PDFs und ihre Seiten als Bild,
„Von Hand“ vorher/nachher und die ganze leere Hand-Karte.

## Prüfprotokolle
- `test-gegen-v2.9-rot.log` – `tests/v210.mjs` gegen den alten Stand: der Knopf-Fehler und die Bericht-Fehler sind rot
- `test-gegen-v2.10-gruen.log` – dieselbe Suite gegen den neuen Stand: grün
- `KLASSIK-TEST.md` – Rollen, Wege, Ergebnis (aus `tests/klassik.mjs`)
- `KLASSIK-ZWEIGE.md` – Zufalls-Zweige (aus `tests/klassik-zweige.mjs`)
