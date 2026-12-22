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

/** Stummes Mikrofon ohne Gerät: der Rekorder liefert je Sekunde ein Stück. */
export function mikrofon() {
  const w = window;
  try { Object.defineProperty(w, "speechSynthesis", { value: { speak() {}, cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {}, speaking: false }, configurable: true }); } catch { /* egal */ }
  const holen = async () => { const spur = { kind: "audio", readyState: "live", onended: null, addEventListener() {}, stop() { this.readyState = "ended"; } }; return { getTracks: () => [spur], getAudioTracks: () => [spur] }; };
  if (!navigator.mediaDevices) Object.defineProperty(navigator, "mediaDevices", { value: {}, configurable: true });
  if (typeof MediaDevices !== "undefined") Object.defineProperty(MediaDevices.prototype, "getUserMedia", { value: holen, configurable: true, writable: true });
  else navigator.mediaDevices.getUserMedia = holen;
  class Rekorder extends EventTarget {
    constructor() { super(); this.state = "inactive"; this.mimeType = "audio/webm"; }
    static isTypeSupported(m) { return /webm|mp4/.test(m); }
    #stueck() { const e = new Event("dataavailable"); e.data = new Blob([new Uint8Array(3000)], { type: this.mimeType }); this.dispatchEvent(e); if (this.ondataavailable) this.ondataavailable(e); }
    start(ms) { this.state = "recording"; if (ms) this.uhr = setInterval(() => this.#stueck(), ms); }
    requestData() { this.#stueck(); }
    stop() { if (this.state === "inactive") return; this.state = "inactive"; clearInterval(this.uhr); setTimeout(() => { this.#stueck(); const e = new Event("stop"); this.dispatchEvent(e); if (this.onstop) this.onstop(e); }, 15); }
  }
  w.MediaRecorder = Rekorder;
  class Audio {
    constructor() { this.state = "running"; }
    resume() { return Promise.resolve(); }
    close() { this.state = "closed"; return Promise.resolve(); }
    createAnalyser() { return { fftSize: 512, smoothingTimeConstant: 0, connect() {}, getByteTimeDomainData(d) { for (let i = 0; i < d.length; i++) d[i] = 128 + Math.round(Math.sin(i / 2) * 40); } }; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    decodeAudioData(_p, ok) { const b = { length: 32000, duration: 2, numberOfChannels: 1, sampleRate: 16000, getChannelData: () => new Float32Array(32000).fill(0.2) }; if (ok) ok(b); return Promise.resolve(b); }
  }
  w.AudioContext = Audio;
  w.webkitAudioContext = Audio;
}
