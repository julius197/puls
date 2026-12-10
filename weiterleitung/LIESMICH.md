# Weiterleitung der alten Adresse auf puls.automatilabs.de (v2.7)

Dieser Ordner ist die **künftige Seite der alten Adresse** `gabi.automatilabs.de`. Er gehört NICHT zur App (in
`_config.yml` ausgeschlossen) und kommt in ein **eigenes kleines Repo** mit GitHub Pages, sobald die App auf
`puls.automatilabs.de` umgezogen ist.

Was die Seite tut:
- Sie leitet jede Adresse weiter, mit gleichem Pfad, gleicher Suche und gleichem Anker
  (`…/?demo=1#/notizen` → `https://puls.automatilabs.de/?demo=1#/notizen`). `404.html` = `index.html`, damit auch
  jeder Unterpfad weiterleitet. Ohne JavaScript: Meta-Weiterleitung auf die Startseite.
- **Umzug der Browser-Daten:** Gespräche, Entwürfe, Zugangscode und Einstellungen liegen nur im Browser, und der gehört
  zur Adresse. Die Seite nimmt sie beim ersten Besuch mit (unsichtbares Fenster `puls…/umzug.html` → Paket im
  localStorage der neuen Adresse → Sprung auf `puls…/umzug.html?ziel=…`, dort ausgepackt). Auf der neuen Adresse wird nur
  ergänzt, nie überschrieben. Die alten Daten bleiben als Sicherheitskopie auf der alten Adresse. Danach sagt Puls einmal
  „Puls hat eine neue Adresse: puls.automatilabs.de …“.
- In den mitgenommenen Daten wird der alte Name zu „Puls“ (die echte Praxismanagerin „Gabi Diem“ bleibt). Der
  Zugangscode bleibt Zeichen für Zeichen gleich.
- Getestet: `tests/umzug.mjs` (echte alte Fassung v2.5 legt die Daten an, Chromium + WebKit, Handy + Laptop, dazu
  Sicherheitsfälle).

## Einrichten (Julius, erst beim Livegang – Reihenfolge im Log `PULS-LOG.md`, Abschnitt v2.7)
1. Neues öffentliches Repo anlegen: https://github.com/new?name=puls-weiterleitung&visibility=public
   (ohne README).
2. Die Dateien dieses Ordners hochladen: im neuen Repo „uploading an existing file“ → `index.html`, `404.html`,
   `weiterleitung.js`, `CNAME`, `.nojekyll` (versteckte Datei: im Finder mit ⌘⇧. sichtbar machen) → „Commit changes“.
   Oder im Terminal (vor dem Umbenennen des Projektordners heißt der Pfad noch `~/Desktop/AL/gabi/weiterleitung`):
   ```bash
   mkdir ~/Desktop/AL/puls-weiterleitung && cd ~/Desktop/AL/puls/weiterleitung && cp index.html 404.html weiterleitung.js CNAME .nojekyll ~/Desktop/AL/puls-weiterleitung/ && cd ~/Desktop/AL/puls-weiterleitung && git init -b main && git add -A && git commit -m "Weiterleitung auf puls.automatilabs.de" && git remote add origin https://github.com/julius197/puls-weiterleitung.git && git push -u origin main
   ```
3. https://github.com/julius197/puls-weiterleitung/settings/pages → *Source: Deploy from a branch*, Branch `main`,
   Ordner `/ (root)` → Save. *Custom domain* zeigt `gabi.automatilabs.de` (aus `CNAME`), sonst eintragen und Save.
   Das geht erst, wenn das App-Repo die alte Adresse abgegeben hat (Schritt „Oberfläche“ im Log).
4. Wenn der Haken bei der DNS-Prüfung grün ist: *Enforce HTTPS* anhaken.
5. Test: https://gabi.automatilabs.de/?demo=1 öffnen → landet auf https://puls.automatilabs.de/?demo=1.

DNS muss dafür **nicht** geändert werden: `gabi` zeigt bei IONOS schon auf GitHub Pages.

## Abschalten (frühestens nach einigen Wochen)
Erst den DNS-Eintrag `gabi` bei IONOS löschen, DANN das Repo `puls-weiterleitung` löschen und
`https://gabi.automatilabs.de` aus `ERLAUBTE_ORIGINS` in `worker/wrangler.toml` nehmen. Umgekehrt (Repo zuerst) könnte
eine fremde GitHub-Seite die alte Adresse übernehmen, solange der DNS-Eintrag noch auf GitHub zeigt.
