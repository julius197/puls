// Gemeinsames für die Browser-Suiten.
// v2.12: Nach der ersten Anmeldung auf einem Gerät öffnet sich der Rundgang von selbst, am Handy steht dazu ein Hinweis auf
// der Startseite. Suiten, die etwas anderes prüfen, tun so, als wäre beides schon gesehen (tests/erste-schritte.mjs prüft es).
//   const browser = schonGesehen(await chromium.launch());
// { umleiten: true } für Suiten, die Anfragen abfangen (page.route): In WebKit greift das nicht, sobald der Service Worker die
// Seite steuert – darum bleibt er dort aus. Den Service Worker selbst prüfen app-huelle, klassik und zweige.
export function schonGesehen(browser, { umleiten = false } = {}) {
  const neu = browser.newContext.bind(browser);
  browser.newContext = async (optionen = {}) => {
    const ctx = await neu(umleiten ? { serviceWorkers: "block", ...optionen } : optionen);
    await ctx.addInitScript(() => {
      try {
        if (!localStorage.getItem("puls.rundgang")) localStorage.setItem("puls.rundgang", "gesehen");
        if (!localStorage.getItem("puls.app-hinweis")) localStorage.setItem("puls.app-hinweis", "weg");
      } catch { /* privates Fenster o. ä. */ }
    });
    return ctx;
  };
  return browser;
}
