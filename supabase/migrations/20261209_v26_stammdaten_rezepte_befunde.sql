-- Puls v2.6 (09.12.2026) – Stammdaten (Pflichtfelder), Rezepte (Verordnungen) und Befunde (Dateien). NUR TESTDATEN.
-- NICHT automatisch ausführen. Livegang nur mit Julius' Freigabe, Reihenfolge:
--   1. diese Migration im Supabase-Dashboard („SQL Editor“) ausführen (idempotent, kann mehrfach laufen),
--   2. optional supabase/seed_v26_test.sql (erfundene Patienten TP-04 … TP-06 mit Rezepten und Verlauf),
--   3. Worker 2.6.0 deployen, 4. Oberfläche 2.6.0 (main).
-- Der Worker 2.6.0 liest die neuen Spalten – ohne diese Migration schlägt die Patientenliste fehl (darum zuerst).
-- Die alte Oberfläche und der alte Worker laufen mit dieser Migration unverändert weiter (nur neue Spalten mit Vorgaben).
-- Datenschutz: echte Patientendaten erst nach AV-Verträgen; bis dahin nur erfundene Testdaten (Tabellen „…_test“).

-- 1) Stammdaten an den Test-Patienten (Pflichtfelder laut Praxis: Vorname, Nachname, Adresse, Geburtsdatum, Telefon)
alter table public.patients_test
  add column if not exists vorname      text not null default '' check (char_length(vorname) <= 60),
  add column if not exists nachname     text not null default '' check (char_length(nachname) <= 60),
  add column if not exists geburtsdatum date,
  add column if not exists strasse      text not null default '' check (char_length(strasse) <= 80),
  add column if not exists plz          text not null default '' check (plz = '' or plz ~ '^[0-9]{5}$'),
  add column if not exists ort          text not null default '' check (char_length(ort) <= 60),
  add column if not exists telefon      text not null default '' check (char_length(telefon) <= 30),
  add column if not exists geaendert_am timestamptz;
-- Zuordnung Rezept → Patient läuft über Name + Geburtsdatum (17 × „Michael Mustermann“)
create index if not exists patients_test_name_geburt on public.patients_test (lower(nachname), lower(vorname), geburtsdatum);

-- 2) Rezepte (Heilmittelverordnungen) – Diagnose und Rezeptdatum sind Pflicht für den Bericht und die Abrechnung
create table if not exists public.verordnungen_test (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid not null references public.patients_test(id) on delete cascade,
  rezeptdatum     date,
  diagnose        text not null default '' check (char_length(diagnose) <= 300),
  icd10           text[] not null default '{}',
  diagnosegruppe  text not null default '' check (char_length(diagnosegruppe) <= 12),
  leitsymptomatik text not null default '' check (char_length(leitsymptomatik) <= 200),
  heilmittel      text not null default '' check (char_length(heilmittel) <= 120),
  anzahl          integer check (anzahl is null or (anzahl > 0 and anzahl < 100)),
  frequenz        text not null default '' check (char_length(frequenz) <= 60),
  arzt            text not null default '' check (char_length(arzt) <= 120),
  dringlich       boolean,
  hausbesuch      boolean,
  therapiebericht boolean,
  quelle          text not null default 'hand' check (quelle in ('hand', 'foto')),
  erstellt_am     timestamptz not null default now()
);
create index if not exists verordnungen_test_patient on public.verordnungen_test (patient_id, rezeptdatum desc nulls last, erstellt_am desc);

-- 3) Befunde, MRT-Berichte, Arztbriefe – Eintrag hier, die Datei im privaten Bucket „dokumente-test“ (Pfad patient/id)
create table if not exists public.dokumente_test (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients_test(id) on delete cascade,
  titel       text not null default '' check (char_length(titel) <= 120),
  art         text not null default 'befund' check (art in ('befund', 'mrt', 'arztbrief', 'rezept', 'sonstiges')),
  datum       date,
  dateiname   text not null default '' check (char_length(dateiname) <= 120),
  typ         text not null check (typ in ('application/pdf', 'image/jpeg', 'image/png')),
  groesse     integer not null check (groesse > 0 and groesse <= 10000000),
  pfad        text not null unique,
  erstellt_am timestamptz not null default now()
);
create index if not exists dokumente_test_patient on public.dokumente_test (patient_id, datum desc nulls last, erstellt_am desc);

-- Zugriff nur über den Worker (geheimer Schlüssel / service_role), wie bei den anderen Tabellen
alter table public.verordnungen_test enable row level security;
alter table public.dokumente_test enable row level security;
revoke all on table public.verordnungen_test from anon, authenticated;
revoke all on table public.dokumente_test from anon, authenticated;
grant select, insert, update, delete on table public.verordnungen_test to service_role;
grant select, insert, update, delete on table public.dokumente_test to service_role;

-- 4) Privater Speicher-Bucket für die Dateien (kein öffentlicher Link; nur der Worker mit service_role liest/schreibt)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dokumente-test', 'dokumente-test', false, 10000000, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Rückweg (NUR nach Rücksprache – löscht Stammdaten, Rezepte und Befund-Einträge; Dateien im Bucket bleiben bis zum
-- Leeren; Test-Patienten aus seed_v26_test.sql bleiben als Kürzel mit ihren Notizen, die entfernt reset_test.sql.
-- Geprüft 09.12.2026 in einer Wegwerf-Datenbank: danach wieder genau das v2.5-Schema, zweimal ausführbar):
--   drop table if exists public.dokumente_test; drop table if exists public.verordnungen_test;
--   drop index if exists patients_test_name_geburt;
--   alter table public.patients_test drop column if exists vorname, drop column if exists nachname,
--     drop column if exists geburtsdatum, drop column if exists strasse, drop column if exists plz,
--     drop column if exists ort, drop column if exists telefon, drop column if exists geaendert_am;
--   (Bucket „dokumente-test“ im Dashboard unter Storage leeren und löschen.)
