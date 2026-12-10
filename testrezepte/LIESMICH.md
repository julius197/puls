# Erfundene Test-Rezepte (Puls v2.6) – NUR TESTDATEN

Alle Personen, Adressen, Krankenkassen und Ärzte sind erfunden; Kassen-, Versicherten-, Betriebsstätten- und Arztnummern
bleiben leer. Zum Testen von „Rezept fotografieren“: ausdrucken (`Testrezepte-zum-Ausdrucken.pdf`) oder am zweiten
Bildschirm zeigen und abfotografieren – oder die `-foto.jpg` direkt hochladen.

| Datei | Erwartung in der App (mit den erfundenen Patienten TP-04 … TP-06) |
|---|---|
| testrezept-1-eindeutig | Michael Mustermann, geb. 17.09.1985 → genau ein Treffer (TP-05), Vorschlag, Mensch bestätigt |
| testrezept-2-mehrdeutig | Michael Mustermann, geb. 03.04.1961, Adresse verwischt → zwei Treffer (TP-04, TP-06), Auswahl nötig |
| testrezept-3-neu | Erika Musterfrau → neuer Patient; Datum verwischt → „Rezeptdatum fehlt“, Telefon fehlt immer |
| testrezept-4-ohne-geburtsdatum | Geburtsdatum verwischt → keine Zuordnung, alle „Michael Mustermann“ zur Auswahl |

Erzeugt mit: `node tests/testrezepte-erzeugen.mjs` (Playwright).
