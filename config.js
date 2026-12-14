// Öffentliche Einstellungen (kein Geheimnis): Adresse der Puls-API (Cloudflare Worker).
// Puls nutzt den bestehenden Worker (seine Adresse ist nur technisch, nie sichtbar; Livegang v2.7, 14.12.2026).
window.PULS_CONFIG = {
  apiUrl: "https://gabi-api.julius-422.workers.dev",
  // Brain (Gedächtnis der Praxis): an für alle mit dem Zugangscode (v2.8) – gemeinsam auf dem Server, in der Demo im Browser.
  brain: true,
};
