// Öffentliche Einstellungen (kein Geheimnis): Adresse der Puls-API (Cloudflare Worker).
// Puls nutzt den bestehenden Worker (seine Adresse ist nur technisch, nie sichtbar; Livegang v2.7, 14.12.2026).
window.PULS_CONFIG = {
  apiUrl: "https://gabi-api.julius-422.workers.dev",
  // Brain (Gedächtnis der Praxis, Bereich „Brain“): im Code AUS. Zum Ausprobieren ?brain=1 an die Adresse hängen
  // oder lokal `cd worker && npm run brain`. Ohne Schalter lädt die App keine Brain-Datei.
  brain: false,
};
