// Speicher: Supabase (PostgREST) – Zugriff nur hier im Worker mit dem geheimen Schlüssel.
// Dieselbe Schnittstelle gibt es als Arbeitsspeicher-Variante für Tests und den lokalen Modus.

export class SpeicherFehler extends Error {
  constructor(meldung, status = 500) {
    super(meldung);
    this.status = status;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const istUuid = (id) => typeof id === "string" && UUID.test(id);

// v2.6: Stammdaten (Pflichtfelder laut Praxis), Rezepte (Verordnungen) und abgelegte Befunde je Patient
export const PATIENT_SPALTEN = "id,kuerzel,pseudonym,vorname,nachname,geburtsdatum,strasse,plz,ort,telefon,erstellt_am,geaendert_am";
const VERORDNUNG_KURZ = "id,rezeptdatum,diagnose,icd10";
export const VERORDNUNG_SPALTEN = "id,patient_id,rezeptdatum,diagnose,icd10,diagnosegruppe,leitsymptomatik,heilmittel,anzahl,frequenz,arzt,dringlich,hausbesuch,therapiebericht,quelle,erstellt_am";
export const DOKUMENT_SPALTEN = "id,patient_id,titel,art,datum,dateiname,typ,groesse,erstellt_am";
export const DOKUMENT_BUCKET = "dokumente-test";
const NOTIZ_LISTE = "id,patient_id,erstellt_am,geaendert_am,strukturiert,patients_test(kuerzel,pseudonym)";
const NOTIZ_VOLL = "id,patient_id,rohtext,strukturiert,erstellt_am,geaendert_am,patients_test(kuerzel,pseudonym)";
// v2.11-Prototyp: „erfasst / geändert von“ – die Spalten gibt es erst nach Migration 20261220_v211_zugaenge.sql, darum nur
// mit eigenen Zugängen (PULS_ZUGAENGE = "an") lesen
const NOTIZ_VON = ",erstellt_von,geaendert_von";

function flach(n) {
  const p = n.patients_test || {};
  const { patients_test, suchtext, ...rest } = n;
  return { ...rest, kuerzel: p.kuerzel || "", pseudonym: p.pseudonym || "" };
}

export function supabaseSpeicher(env) {
  const url = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const mitVon = env.PULS_ZUGAENGE === "an";
  const LISTE = NOTIZ_LISTE + (mitVon ? NOTIZ_VON : "");
  const VOLL = NOTIZ_VOLL + (mitVon ? NOTIZ_VON : "");
  const schluessel = env.SUPABASE_SECRET_KEY || "";
  const basis = `${url}/rest/v1`;

  async function anfrage(pfad, { methode = "GET", body, prefer } = {}) {
    if (!url || !schluessel) throw new SpeicherFehler("Datenbank ist nicht eingerichtet.", 503);
    const headers = { apikey: schluessel, Accept: "application/json" };
    if (schluessel.startsWith("eyJ")) headers.Authorization = `Bearer ${schluessel}`; // alter service_role-Schlüssel (JWT)
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (prefer) headers.Prefer = prefer;
    let antwort;
    try {
      antwort = await fetch(`${basis}/${pfad}`, { method: methode, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new SpeicherFehler("Datenbank nicht erreichbar.", 502);
    }
    if (antwort.status === 409) throw new SpeicherFehler("Eintrag existiert schon.", 409);
    if (!antwort.ok) {
      console.log(`supabase ${methode} ${pfad.split("?")[0]} -> ${antwort.status}`); // keine Inhalte loggen
      throw new SpeicherFehler(`Datenbank-Fehler (${antwort.status}).`, 502);
    }
    if (antwort.status === 204) return null;
    const text = await antwort.text();
    return text ? JSON.parse(text) : null;
  }

  /** Supabase Storage (privater Bucket): Datei ablegen, holen, löschen – nur mit dem geheimen Schlüssel. */
  async function ablage(pfad, { methode = "GET", body, typ } = {}) {
    if (!url || !schluessel) throw new SpeicherFehler("Datenbank ist nicht eingerichtet.", 503);
    const headers = { apikey: schluessel };
    if (schluessel.startsWith("eyJ")) headers.Authorization = `Bearer ${schluessel}`;
    if (typ) headers["Content-Type"] = typ;
    if (methode === "POST") headers["x-upsert"] = "false";
    let antwort;
    try {
      antwort = await fetch(`${url}/storage/v1/object/${DOKUMENT_BUCKET}/${pfad}`, { method: methode, headers, body });
    } catch {
      throw new SpeicherFehler("Dateiablage nicht erreichbar.", 502);
    }
    if (!antwort.ok) {
      console.log(`supabase storage ${methode} -> ${antwort.status}`); // keine Pfade/Inhalte loggen
      throw new SpeicherFehler(`Dateiablage-Fehler (${antwort.status}).`, antwort.status === 404 ? 404 : 502);
    }
    return methode === "GET" ? new Uint8Array(await antwort.arrayBuffer()) : null;
  }

  return {
    bereit: () => Boolean(url && schluessel),
    async patienten() {
      // v2.6: Stammdaten + das aktuelle Rezept (neuestes Rezeptdatum) je Patient
      const q = `patients_test?select=${PATIENT_SPALTEN},notes(count),verordnungen_test(${VERORDNUNG_KURZ})&order=kuerzel.asc&verordnungen_test.order=rezeptdatum.desc.nullslast,erstellt_am.desc&verordnungen_test.limit=1`;
      const zeilen = await anfrage(q);
      return zeilen.map(({ notes, verordnungen_test, ...p }) => ({ ...p, anzahl: notes?.[0]?.count ?? 0, verordnung: verordnungen_test?.[0] || null }));
    },
    async patient(id) {
      const zeilen = await anfrage(`patients_test?select=${PATIENT_SPALTEN},verordnungen_test(${VERORDNUNG_KURZ})&id=eq.${id}&verordnungen_test.order=rezeptdatum.desc.nullslast,erstellt_am.desc&verordnungen_test.limit=1`);
      if (!zeilen[0]) return null;
      const { verordnungen_test, ...p } = zeilen[0];
      return { ...p, verordnung: verordnungen_test?.[0] || null };
    },
    async neuerPatient(daten) {
      const zeilen = await anfrage(`patients_test?select=${PATIENT_SPALTEN}`, { methode: "POST", body: daten, prefer: "return=representation" });
      return { ...zeilen[0], anzahl: 0, verordnung: null };
    },
    async patientAendern(id, daten) {
      const zeilen = await anfrage(`patients_test?select=${PATIENT_SPALTEN}&id=eq.${id}`, { methode: "PATCH", body: { ...daten, geaendert_am: new Date().toISOString() }, prefer: "return=representation" });
      return zeilen[0] ? this.patient(id) : null;
    },
    async verordnungen(patientId) {
      return anfrage(`verordnungen_test?select=${VERORDNUNG_SPALTEN}&patient_id=eq.${patientId}&order=rezeptdatum.desc.nullslast,erstellt_am.desc`);
    },
    async neueVerordnung(daten) {
      const zeilen = await anfrage(`verordnungen_test?select=${VERORDNUNG_SPALTEN}`, { methode: "POST", body: daten, prefer: "return=representation" });
      return zeilen[0];
    },
    async verordnungLoeschen(id) {
      const zeilen = await anfrage(`verordnungen_test?id=eq.${id}`, { methode: "DELETE", prefer: "return=representation" });
      return Array.isArray(zeilen) && zeilen.length > 0;
    },
    async dokumente(patientId) {
      return anfrage(`dokumente_test?select=${DOKUMENT_SPALTEN}&patient_id=eq.${patientId}&order=datum.desc.nullslast,erstellt_am.desc`);
    },
    async dokument(id) {
      const zeilen = await anfrage(`dokumente_test?select=${DOKUMENT_SPALTEN}&id=eq.${id}`);
      return zeilen[0] || null;
    },
    async neuesDokument(meta, bytes) {
      // erst die Datei in den privaten Bucket, dann der Eintrag – scheitert der Eintrag, wird die Datei wieder entfernt
      const id = crypto.randomUUID();
      const pfad = `${meta.patient_id}/${id}`;
      await ablage(pfad, { methode: "POST", body: bytes, typ: meta.typ });
      try {
        const zeilen = await anfrage(`dokumente_test?select=${DOKUMENT_SPALTEN}`, { methode: "POST", body: { ...meta, id, pfad }, prefer: "return=representation" });
        return zeilen[0];
      } catch (e) {
        await ablage(pfad, { methode: "DELETE" }).catch(() => {});
        throw e;
      }
    },
    async dokumentDatei(id) {
      const zeilen = await anfrage(`dokumente_test?select=${DOKUMENT_SPALTEN},pfad&id=eq.${id}`);
      if (!zeilen[0]) return null;
      const { pfad, ...meta } = zeilen[0];
      return { meta, bytes: await ablage(pfad, { methode: "GET" }) };
    },
    async dokumentLoeschen(id) {
      const zeilen = await anfrage(`dokumente_test?id=eq.${id}`, { methode: "DELETE", prefer: "return=representation" });
      if (!Array.isArray(zeilen) || !zeilen.length) return false;
      await ablage(zeilen[0].pfad, { methode: "DELETE" }).catch(() => console.log("supabase storage DELETE -> Fehler")); // Datei bleibt dann verwaist im Bucket (kein Inhalt im Log)
      return true;
    },
    async notizen({ patientId, woerter = [] } = {}) {
      const q = new URLSearchParams({ select: LISTE, order: "erstellt_am.desc", limit: "200" });
      if (patientId) q.set("patient_id", `eq.${patientId}`);
      if (woerter.length) q.set("and", `(${woerter.map((w) => `suchtext.like.*${w}*`).join(",")})`);
      const zeilen = await anfrage(`notes?${q}`);
      return zeilen.map(flach);
    },
    async notiz(id) {
      const zeilen = await anfrage(`notes?select=${VOLL}&id=eq.${id}`);
      return zeilen[0] ? flach(zeilen[0]) : null;
    },
    async neueNotiz(daten) {
      const zeilen = await anfrage(`notes?select=${VOLL}`, { methode: "POST", body: daten, prefer: "return=representation" });
      return flach(zeilen[0]);
    },
    async notizAendern(id, daten) {
      const zeilen = await anfrage(`notes?select=${VOLL}&id=eq.${id}`, { methode: "PATCH", body: daten, prefer: "return=representation" });
      return zeilen[0] ? flach(zeilen[0]) : null;
    },
    async notizLoeschen(id) {
      const zeilen = await anfrage(`notes?id=eq.${id}`, { methode: "DELETE", prefer: "return=representation" });
      return Array.isArray(zeilen) && zeilen.length > 0;
    },
  };
}

const STAMM_LEER = { vorname: "", nachname: "", geburtsdatum: null, strasse: "", plz: "", ort: "", telefon: "" };
/** Neuestes Rezeptdatum zuerst, ohne Datum zuletzt; bei Gleichstand das zuletzt erfasste. */
export function neuesteVerordnungZuerst(a, b) {
  const x = a.rezeptdatum || "";
  const y = b.rezeptdatum || "";
  if (x !== y) return !x ? 1 : !y ? -1 : y.localeCompare(x);
  return String(b.erstellt_am || "").localeCompare(String(a.erstellt_am || ""));
}

/** Arbeitsspeicher-Variante (Tests, lokaler Modus ohne Supabase). */
export function arbeitsspeicher() {
  const patienten = new Map();
  const notizen = new Map();
  const verordnungen = new Map(); // v2.6
  const dokumente = new Map(); // v2.6: Metadaten
  const dateien = new Map(); // v2.6: Dokument-ID → Bytes
  const aktuelleVerordnung = (pid) => {
    const liste = [...verordnungen.values()].filter((v) => v.patient_id === pid).sort(neuesteVerordnungZuerst);
    return liste[0] ? { id: liste[0].id, rezeptdatum: liste[0].rezeptdatum, diagnose: liste[0].diagnose, icd10: liste[0].icd10 } : null;
  };
  const mitVerordnung = (p) => ({ ...p, verordnung: aktuelleVerordnung(p.id) });
  const jetzt = () => new Date().toISOString();
  const mitPatient = (n) => {
    const p = patienten.get(n.patient_id) || {};
    const { suchtext, ...rest } = n;
    return { ...rest, kuerzel: p.kuerzel || "", pseudonym: p.pseudonym || "" };
  };
  return {
    bereit: () => true,
    async patienten() {
      return [...patienten.values()]
        .sort((a, b) => a.kuerzel.localeCompare(b.kuerzel))
        .map((p) => mitVerordnung({ ...p, anzahl: [...notizen.values()].filter((n) => n.patient_id === p.id).length }));
    },
    async patient(id) {
      const p = patienten.get(id);
      return p ? mitVerordnung({ ...p }) : null;
    },
    async neuerPatient({ kuerzel, pseudonym = "", ...stamm }) {
      if ([...patienten.values()].some((p) => p.kuerzel === kuerzel)) throw new SpeicherFehler("Eintrag existiert schon.", 409);
      const p = { id: crypto.randomUUID(), kuerzel, pseudonym, ...STAMM_LEER, ...stamm, erstellt_am: jetzt(), geaendert_am: null };
      patienten.set(p.id, p);
      return { ...p, anzahl: 0, verordnung: null };
    },
    async patientAendern(id, daten) {
      const p = patienten.get(id);
      if (!p) return null;
      Object.assign(p, daten, { geaendert_am: jetzt() });
      return mitVerordnung({ ...p });
    },
    async verordnungen(patientId) {
      return [...verordnungen.values()].filter((v) => v.patient_id === patientId).sort(neuesteVerordnungZuerst).map((v) => ({ ...v }));
    },
    async neueVerordnung(daten) {
      const v = { id: crypto.randomUUID(), ...daten, erstellt_am: jetzt() };
      verordnungen.set(v.id, v);
      return { ...v };
    },
    async verordnungLoeschen(id) {
      return verordnungen.delete(id);
    },
    async dokumente(patientId) {
      return [...dokumente.values()].filter((d) => d.patient_id === patientId)
        .sort((a, b) => String(b.datum || "").localeCompare(String(a.datum || "")) || b.erstellt_am.localeCompare(a.erstellt_am)).map((d) => ({ ...d }));
    },
    async dokument(id) {
      const d = dokumente.get(id);
      return d ? { ...d } : null;
    },
    async neuesDokument(meta, bytes) {
      const d = { id: crypto.randomUUID(), ...meta, erstellt_am: jetzt() };
      dokumente.set(d.id, d);
      dateien.set(d.id, new Uint8Array(bytes));
      return { ...d };
    },
    async dokumentDatei(id) {
      const d = dokumente.get(id);
      return d ? { meta: { ...d }, bytes: dateien.get(id) } : null;
    },
    async dokumentLoeschen(id) {
      dateien.delete(id);
      return dokumente.delete(id);
    },
    async notizen({ patientId, woerter = [] } = {}) {
      return [...notizen.values()]
        .filter((n) => !patientId || n.patient_id === patientId)
        .filter((n) => woerter.every((w) => n.suchtext.includes(w)))
        .sort((a, b) => b.erstellt_am.localeCompare(a.erstellt_am))
        .map((n) => {
          const { rohtext, ...ohne } = mitPatient(n);
          return ohne;
        });
    },
    async notiz(id) {
      const n = notizen.get(id);
      return n ? mitPatient(n) : null;
    },
    async neueNotiz(daten) {
      if (daten.id && notizen.has(daten.id)) throw new SpeicherFehler("Eintrag existiert schon.", 409); // wie die Datenbank (v2.12)
      const n = { id: crypto.randomUUID(), erstellt_am: jetzt(), geaendert_am: null, ...daten };
      notizen.set(n.id, n);
      return mitPatient(n);
    },
    async notizAendern(id, daten) {
      const n = notizen.get(id);
      if (!n) return null;
      Object.assign(n, daten);
      return mitPatient(n);
    },
    async notizLoeschen(id) {
      return notizen.delete(id);
    },
  };
}

/**
 * Arbeitsspeicher mit den drei erfundenen Test-Patienten (wie in demo.js und supabase/seed_test.sql) – für den
 * Vorab-Version ohne Datenbank (README „Vor dem Livegang …“: PULS_SPEICHER = "arbeitsspeicher"). Die Daten leben nur in der
 * Worker-Instanz und sind nach deren Ende weg; die echte Datenbank wird dabei nie berührt.
 */
export function arbeitsspeicherMitTestdaten() {
  const speicher = arbeitsspeicher();
  for (const [kuerzel, pseudonym] of [["TP-01", "Testfall Knie rechts (fiktiv)"], ["TP-02", "Testfall Schulter links (fiktiv)"], ["TP-03", "Testfall LWS (fiktiv)"]]) {
    speicher.neuerPatient({ kuerzel, pseudonym }).catch(() => {}); // legt sofort an (kein Warten nötig)
  }
  return speicher;
}
