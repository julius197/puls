# Puls ↔ THEORG über THEDEX – auf einer Seite

*Prototyp vom 20.12.2026, nur Testdaten, live ausgeschaltet (Schalter `thedex` in `config.js`).*

**THEDEX** ist der Datei-Austausch, den THEORG schon heute hat. THEORG und andere Programme legen kleine Textdateien
(`.TDX`) in einen gemeinsamen Ordner auf dem Praxis-Server (z. B. `G:\THEDEX\`). Jedes Programm hat dort einen eigenen
Briefkasten-Ordner. Wer eine Datei liest, löscht sie danach. Das steht in der öffentlichen Entwicklerinformation von
SOVDWAER, Version 2.1 vom 15.01.2015. Auf dieser Beschreibung ist der Prototyp gebaut.

## Was der Prototyp kann

| | Was passiert | Sicher? |
|---|---|---|
| **THEORG → Puls: Personen** | Eine oder mehrere `.TDX`-Dateien wählen. Jede Person erscheint als Karte, genau wie beim Rezept-Foto: alle Felder prüfen, Puls schlägt den passenden Patienten vor (nur über **Name + Geburtsdatum + Adresse**). **Gespeichert wird erst nach dem Klick.** Bei zwei gleichen „Michael Mustermann“ wählt ein Mensch. | Format laut Spec |
| **Umzug, neue Nummer** (THEORG „ClientChange“) | Puls zeigt jede Änderung einzeln („Straße: alt → neu“). Übernommen wird nur, was man abhakt. | Format laut Spec |
| **„Gelöscht“ aus THEORG** | Puls sagt, wen es betrifft, und **löscht nichts**. | bewusst so |
| **Puls → THEORG: Therapiebericht** | Unter dem Bericht „Für THEORG“ → ZIP mit PDF + THEDEX-Nachricht + Kurzanleitung. | Format laut Spec |
| **Puls → THEORG: Sitzungen** | In der Akte „Sitzungen für THEORG“ → alle Sitzungen als Text (mit offenen „Bitte prüfen“-Punkten). | Format laut Spec |
| Umlaute | Windows-Zeichensatz (ANSI) und DOS-Zeichensatz (OEM) werden gelesen, geschrieben wird ANSI. | Spec + Annahme 2 |

## Was nur eine Annahme ist (klar markiert, auch im Code)

1. **Rezeptdaten.** THEDEX überträgt **keine** Rezepte (kein Rezeptdatum, kein Heilmittel, keine Anzahl). Nur ein Zusatz
   für ein Trainingsgerät (Cybex) kennt Diagnose und Arzt. Der Prototyp liest deshalb einen **erfundenen Abschnitt
   `[PULS]`** mit Rezeptdaten. Den müsste SOVDWAER vergeben und THEORG schreiben. Ohne ihn zeigt die Karte: „Diagnose und
   Rezeptdatum bitte vom Rezept ergänzen – oder nur die Stammdaten übernehmen.“
2. „OEM“ heißt Codepage 850 (westeuropäisches DOS), nicht 437.
3. Zeilenende CRLF und `;` als Kommentar, wie bei Windows-INI-Dateien.
4. **Sender-Kennung `PULS` mit Prüfnummer `0000`.** Die echte vierstellige Nummer vergibt SOVDWAER, laut Spec
   einmalig und kostenlos.
5. Erst den Anhang (PDF/TXT) in den Ordner legen, dann die `.TDX`. Sonst sucht THEORG die Datei vielleicht vergeblich.
6. Was THEORG mit einem empfangenen Bericht macht (E-Akte? welche Lasche?), hängt vom THEORG-Modul und den Einstellungen
   ab. Das steht nicht in der Spec.
7. Puls kommt heute nicht an den Praxis-Ordner (Puls läuft im Browser, THEORG auf dem Praxis-Server bzw. in der
   IDT-Cloud). Darum geht der Prototyp über **Datei wählen / ZIP speichern**. Ein automatischer Abgleich bräuchte ein
   kleines Programm im Praxisnetz.

## Was wir mit THEORG / SOVDWAER klären müssten

1. Bekommt Puls eine **Sender-Kennung** (8 Zeichen) und eine **Prüfnummer**?
2. Gibt es **Rezeptdaten** per THEDEX, z. B. einen eigenen Abschnitt? Oder einen anderen Weg (Export, Schnittstelle)?
3. Welche **Nachrichten schreibt THEORG** bei PhysioWorks, und wann: bei jeder neuen Person, bei Änderungen, auf Knopfdruck?
4. Wo landet ein **ClientReport mit PDF** in THEORG? Braucht es dafür das E-Akte-Modul?
5. **IDT-Cloud:** Gibt es dort überhaupt einen THEDEX-Ordner, und wie kommt man von außen daran?
6. Ist die **Entwicklerinformation 2.1 (2015)** noch aktuell, oder gibt es eine neuere Fassung?

## Ausprobieren (2 Minuten)

```bash
cd worker && PULS_THEDEX=1 PORT=8796 node dev/lokal.mjs   # im Projektordner von Puls
```

Dann <http://localhost:8796/?demo=1> öffnen. „Rezept“ antippen; unter „Demo: THEORG-Datei wählen“ stehen fünf
erfundene Dateien. Eigene Testdateien liegen in `testdaten/thedex/`. Prüfungen: `worker/test/thedex.test.js` und
`tests/nacht-thedex.mjs`.
