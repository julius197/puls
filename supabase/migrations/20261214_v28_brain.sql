-- Puls v2.8 (14.12.2026) – Brain: das GEMEINSAME Gedächtnis der Praxis in Supabase (Region EU / Frankfurt).
-- Livegang mit Julius' Freigabe (14.12.2026, 10:28). Reihenfolge:
--   1. diese Datei im Supabase-Dashboard („SQL Editor“) ausführen (idempotent, kann mehrfach laufen),
--   2. supabase/seed_v28_brain.sql (Grundwissen aus der öffentlichen Website der Praxis),
--   3. Worker 2.8.0 deployen (BRAIN_SPEICHER = "supabase"), 4. Oberfläche 2.8.0 (config.js: brain: true).
--
-- Was diese Datei tut: legt NUR NEUE Tabellen an (brain_nodes, brain_edges, brain_versions, brain_gaps, brain_meta) und
-- zwei Funktionen (Eintrag samt Verlauf in EINEM Schritt schreiben · „von Puls verwendet“ zählen). patients_test, notes,
-- verordnungen_test und dokumente_test bleiben unberührt; die laufende Version (v2.7) merkt davon nichts.
--
-- KEINE Patientendaten: Im Brain steht nur Praxiswissen. Test-Patienten, Notizen und Berichte zeigt die Oberfläche höchstens
-- als abgeleitete Punkte an – gespeichert werden sie hier NIE (Oberfläche und Worker lehnen Einträge mit Patientenbezug ab).
--
-- Wer darf schreiben? Alle mit dem Zugangscode der Praxis (ein gemeinsamer Code, wie für die Notizen). Dafür gibt es je
-- Eintrag die letzten 20 Fassungen, einen Papierkorb (30 Tage) und „Rückgängig“. Rollen (Admin = Praxisinhaber) kommen mit
-- den Benutzerkonten – die Vorlage steht unten, auskommentiert.
--
-- Spalten deutsch wie im bestehenden Schema (Formen der Oberfläche: BRAIN-BAUPLAN.md §2):
--   erstellt/geaendert → erstellt_am/geaendert_am · geloescht (Papierkorb) → geloescht_am · Nutzung → nutzung_anzahl/nutzung_zuletzt

-- ── Knoten ──────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.brain_nodes (
  id              text primary key check (id ~ '^[A-Za-z0-9_-]{4,40}$'),
  art             text not null check (art in ('praxiswissen', 'regel', 'persona', 'frage', 'vorlage')),
  titel           text not null check (char_length(titel) between 2 and 120),
  inhalt          text not null default '' check (char_length(inhalt) <= 20000),
  tags            text[] not null default '{}' check (cardinality(tags) <= 12),
  status          text not null default 'entwurf' check (status in ('bestaetigt', 'entwurf', 'zu_klaeren')),
  quelle          text not null default '' check (char_length(quelle) <= 80),
  erstellt_am     timestamptz not null default now(),
  geaendert_am    timestamptz not null default now(),          -- nur bei inhaltlicher Änderung, nicht bei Nutzung
  geschuetzt      boolean not null default false,
  rev             integer not null default 1 check (rev >= 1), -- zählt bei jedem Schreiben hoch (Schutz bei zwei Geräten)
  geloescht_am    timestamptz,                                 -- Papierkorb (30 Tage); null = aktiv
  seed            text check (seed is null or seed ~ '^[A-Za-z0-9_-]{1,80}$'),  -- stabiler Schlüssel der Seed-Knoten
  nutzung_anzahl  integer not null default 0 check (nutzung_anzahl >= 0),       -- „von Puls verwendet“
  nutzung_zuletzt timestamptz
);

-- Titel eindeutig (ohne Papierkorb) – der Worker meldet einen doppelten Titel mit einem eigenen Satz
create unique index if not exists brain_nodes_titel_eindeutig on public.brain_nodes (lower(titel)) where geloescht_am is null;
create index if not exists brain_nodes_status on public.brain_nodes (status) where geloescht_am is null;
create index if not exists brain_nodes_geaendert on public.brain_nodes (geaendert_am desc);
create index if not exists brain_nodes_tags on public.brain_nodes using gin (tags);

-- ── Kanten (nur die von Hand gesetzten; Verweise aus [[Titel]] rechnet die Oberfläche selbst) ──
-- Ohne Fremdschlüssel: Eine Kante darf auch auf einen abgeleiteten Knoten zeigen (Patient, Notiz), der hier nie liegt.
create table if not exists public.brain_edges (
  id          text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  von         text not null check (von ~ '^[A-Za-z0-9_-]{1,80}$'),
  nach        text not null check (nach ~ '^[A-Za-z0-9_-]{1,80}$'),
  art         text not null check (art in ('verweis', 'gehoert_zu', 'notiz_von', 'bericht_zu')),
  erstellt_am timestamptz not null default now()
);
create index if not exists brain_edges_von on public.brain_edges (von);
create index if not exists brain_edges_nach on public.brain_edges (nach);

-- ── Verlauf: je Knoten die letzten 20 Stände (der Stand VOR einer Änderung) ─────────────────────
create table if not exists public.brain_versions (
  knoten_id text not null references public.brain_nodes(id) on delete cascade,
  nr        integer not null check (nr >= 1),                  -- fortlaufend je Knoten, vergibt der Worker
  zeit      timestamptz not null default now(),
  grund     text not null default '' check (char_length(grund) <= 40),  -- bearbeitet | status | wiederhergestellt | import | interview | vorschlag | seed
  art       text not null,
  titel     text not null default '',
  inhalt    text not null default '',
  tags      text[] not null default '{}',
  status    text not null,
  quelle    text not null default '',
  primary key (knoten_id, nr)
);

-- ── Wissenslücken: Fragen, die Puls nicht aus dem Brain beantworten konnte ──────────────────────
create table if not exists public.brain_gaps (
  id         text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  frage      text not null check (char_length(frage) between 1 and 300),
  schluessel text not null default '',                         -- Vergleichsform der Frage (gleiche Frage = ein Eintrag)
  erstmals   timestamptz not null default now(),
  zuletzt    timestamptz not null default now(),
  anzahl     integer not null default 1 check (anzahl >= 1),
  status     text not null default 'offen' check (status in ('offen', 'eingetragen', 'verworfen')),
  knoten     text                                              -- Kennung des Knotens, der daraus entstanden ist
);
create index if not exists brain_gaps_zuletzt on public.brain_gaps (zuletzt desc);

-- ── Einstellungen (z. B. Seed-Stand) ────────────────────────────────────────────────────────────
create table if not exists public.brain_meta (
  schluessel   text primary key check (schluessel ~ '^[A-Za-z0-9_.-]{1,60}$'),
  wert         jsonb not null,
  geaendert_am timestamptz not null default now()
);

-- ── Eintrag schreiben: Stand prüfen, Eintrag und Verlauf in EINEM Schritt (eine Transaktion) ────
-- p_neu       = darf es noch nicht geben
-- p_erwartet  = die rev, auf der die Änderung aufbaut (null = nicht prüfen). Passt sie nicht: { konflikt, aktuell }
-- p_version   = der Stand VOR der Änderung (kommt an den Verlauf; behalten werden die letzten 20)
-- Ergebnis: { ok: true, knoten } oder { konflikt: true, aktuell: <Zeile|null> }. Doppelter Titel: Fehler 23505 (eindeutiger Index).
-- Zeiten: nie in der Zukunft (eine falsch gehende Geräte-Uhr macht sonst aus „heute“ einen Stand von morgen).
create or replace function public.brain_knoten_schreiben(p_knoten jsonb, p_erwartet integer default null, p_neu boolean default false, p_version jsonb default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id   text := p_knoten ->> 'id';
  v_alt  public.brain_nodes%rowtype;
  v_neu  public.brain_nodes%rowtype;
  v_tags text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p_knoten -> 'tags', '[]'::jsonb)) as t(x)), '{}');
  v_zeit timestamptz := least(coalesce((p_knoten ->> 'geaendert_am')::timestamptz, now()), now());
  v_weg  timestamptz := case when p_knoten ->> 'geloescht_am' is null then null else least((p_knoten ->> 'geloescht_am')::timestamptz, now()) end;
  v_nr   integer;
begin
  select * into v_alt from public.brain_nodes where id = v_id for update; -- zwei Geräte gleichzeitig: das zweite wartet hier
  if found then
    if p_neu or (p_erwartet is not null and v_alt.rev <> p_erwartet) then
      return jsonb_build_object('konflikt', true, 'aktuell', to_jsonb(v_alt));
    end if;
    update public.brain_nodes set
      art = p_knoten ->> 'art', titel = p_knoten ->> 'titel', inhalt = coalesce(p_knoten ->> 'inhalt', ''), tags = v_tags,
      status = p_knoten ->> 'status', quelle = coalesce(p_knoten ->> 'quelle', ''), geaendert_am = v_zeit,
      geschuetzt = coalesce((p_knoten ->> 'geschuetzt')::boolean, false), geloescht_am = v_weg, rev = v_alt.rev + 1
    where id = v_id returning * into v_neu; -- erstellt_am, seed und Nutzung bleiben
  else
    if p_erwartet is not null then
      return jsonb_build_object('konflikt', true, 'aktuell', null); -- anderswo endgültig entfernt: nicht wieder anlegen
    end if;
    insert into public.brain_nodes (id, art, titel, inhalt, tags, status, quelle, erstellt_am, geaendert_am, geschuetzt, geloescht_am, seed, rev)
    values (v_id, p_knoten ->> 'art', p_knoten ->> 'titel', coalesce(p_knoten ->> 'inhalt', ''), v_tags, p_knoten ->> 'status',
      coalesce(p_knoten ->> 'quelle', ''), least(coalesce((p_knoten ->> 'erstellt_am')::timestamptz, now()), now()), v_zeit,
      coalesce((p_knoten ->> 'geschuetzt')::boolean, false), v_weg, p_knoten ->> 'seed', 1)
    on conflict (id) do nothing
    returning * into v_neu;
    if v_neu.id is null then -- im selben Augenblick von einem anderen Gerät angelegt
      select * into v_alt from public.brain_nodes where id = v_id;
      return jsonb_build_object('konflikt', true, 'aktuell', to_jsonb(v_alt));
    end if;
  end if;
  if p_version is not null then
    select coalesce(max(nr), 0) + 1 into v_nr from public.brain_versions where knoten_id = v_id;
    insert into public.brain_versions (knoten_id, nr, zeit, grund, art, titel, inhalt, tags, status, quelle)
    values (v_id, v_nr, least(coalesce((p_version ->> 'zeit')::timestamptz, now()), now()), coalesce(p_version ->> 'grund', ''),
      coalesce(p_version ->> 'art', 'praxiswissen'), coalesce(p_version ->> 'titel', ''), coalesce(p_version ->> 'inhalt', ''),
      coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p_version -> 'tags', '[]'::jsonb)) as t(x)), '{}'),
      coalesce(p_version ->> 'status', 'entwurf'), coalesce(p_version ->> 'quelle', ''));
    delete from public.brain_versions where knoten_id = v_id and nr <= v_nr - 20;
  end if;
  return jsonb_build_object('ok', true, 'knoten', to_jsonb(v_neu));
end
$$;

-- ── „Von Puls verwendet“ zählen: ein UPDATE, damit zwei Geräte gleichzeitig beide gezählt werden ─
create or replace function public.brain_nutzung_zaehlen(p_ids text[], p_zeit timestamptz default now())
returns table (id text, nutzung_anzahl integer, nutzung_zuletzt timestamptz)
language sql
security invoker
set search_path = ''
as $$
  update public.brain_nodes as n
     set nutzung_anzahl = n.nutzung_anzahl + 1,
         nutzung_zuletzt = greatest(coalesce(n.nutzung_zuletzt, p_zeit), p_zeit)
   where n.id = any (p_ids)
     and n.geloescht_am is null
  returning n.id, n.nutzung_anzahl, n.nutzung_zuletzt;
$$;

-- ── Papierkorb: nach 30 Tagen endgültig weg – nach der Uhr der Datenbank, nie nach der eines Geräts ─
-- (nimmt auch die Verbindungen von Hand mit; der Verlauf hängt per Fremdschlüssel am Eintrag). Ruft der Worker beim Laden auf.
create or replace function public.brain_papierkorb_aufraeumen(p_tage integer default 30)
returns integer
language sql
security invoker
set search_path = ''
as $$
  with weg as (
    delete from public.brain_nodes as n
     where n.geloescht_am is not null and n.geloescht_am < now() - make_interval(days => greatest(p_tage, 1))
    returning n.id
  ), kanten as (
    delete from public.brain_edges as e using weg where e.von = weg.id or e.nach = weg.id
  )
  select count(*)::integer from weg;
$$;

-- ── Zugriff: nur über den Worker (geheimer Schlüssel / service_role), wie bei den anderen Tabellen ──
-- RLS an und KEINE Policy, dazu ausdrücklich keine Rechte für die Browser-Schlüssel (anon, authenticated).
alter table public.brain_nodes enable row level security;
alter table public.brain_edges enable row level security;
alter table public.brain_versions enable row level security;
alter table public.brain_gaps enable row level security;
alter table public.brain_meta enable row level security;
revoke all on table public.brain_nodes, public.brain_edges, public.brain_versions, public.brain_gaps, public.brain_meta from anon, authenticated;
grant select, insert, update, delete on table public.brain_nodes, public.brain_edges, public.brain_versions, public.brain_gaps, public.brain_meta to service_role;
revoke all on function public.brain_knoten_schreiben(jsonb, integer, boolean, jsonb) from public, anon, authenticated;
revoke all on function public.brain_nutzung_zaehlen(text[], timestamptz) from public, anon, authenticated;
revoke all on function public.brain_papierkorb_aufraeumen(integer) from public, anon, authenticated;
grant execute on function public.brain_knoten_schreiben(jsonb, integer, boolean, jsonb) to service_role;
grant execute on function public.brain_nutzung_zaehlen(text[], timestamptz) to service_role;
grant execute on function public.brain_papierkorb_aufraeumen(integer) to service_role;

-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- VORLAGE FÜR SPÄTER – bleibt auskommentiert, bis es Benutzerkonten gibt (Supabase Auth) und Julius freigibt.
--
-- Rollen: Admin = Praxisinhaber (darf im Brain alles: anlegen, ändern, bestätigen, löschen, Regeln und Persona).
--         Mitarbeit = alle anderen (lesen; vorschlagen = Entwürfe anlegen und eigene Entwürfe ändern;
--                     nie bestätigen, nie löschen, nie Regeln oder Persona).
-- Solange der Worker mit dem geheimen Schlüssel arbeitet, greifen diese Policies nicht (service_role umgeht RLS) –
-- sie gelten, sobald die Oberfläche mit dem Konto der angemeldeten Person liest oder der Worker deren Sitzung weiterreicht.
-- ════════════════════════════════════════════════════════════════════════════════════════════════
--
-- create table if not exists public.brain_rollen (
--   nutzer_id uuid primary key references auth.users(id) on delete cascade,
--   rolle     text not null check (rolle in ('admin', 'mitarbeit')),
--   seit      timestamptz not null default now()
-- );
-- alter table public.brain_rollen enable row level security;
-- create policy brain_rollen_eigene on public.brain_rollen for select to authenticated using (nutzer_id = auth.uid());
--
-- -- Rolle der angemeldeten Person (security definer, damit die Policies unten sie lesen dürfen)
-- create or replace function public.brain_rolle() returns text
-- language sql stable security definer set search_path = public as $$
--   select rolle from public.brain_rollen where nutzer_id = auth.uid()
-- $$;
--
-- alter table public.brain_nodes add column if not exists erstellt_von uuid references auth.users(id);
-- alter table public.brain_nodes add column if not exists geaendert_von uuid references auth.users(id);
-- alter table public.brain_versions add column if not exists von uuid references auth.users(id);
--
-- -- Knoten lesen: alle Mitglieder der Praxis
-- create policy brain_nodes_lesen on public.brain_nodes for select to authenticated
--   using (public.brain_rolle() in ('admin', 'mitarbeit'));
-- -- Admin: alles
-- create policy brain_nodes_admin on public.brain_nodes for all to authenticated
--   using (public.brain_rolle() = 'admin') with check (public.brain_rolle() = 'admin');
-- -- Mitarbeit: vorschlagen = Entwürfe anlegen (nie bestätigt, nie Regel oder Persona) …
-- create policy brain_nodes_vorschlagen on public.brain_nodes for insert to authenticated
--   with check (public.brain_rolle() = 'mitarbeit' and erstellt_von = auth.uid()
--               and status in ('entwurf', 'zu_klaeren') and art in ('praxiswissen', 'frage', 'vorlage') and not geschuetzt);
-- -- … und eigene Entwürfe ändern, solange sie nicht bestätigt sind
-- create policy brain_nodes_eigene_entwuerfe on public.brain_nodes for update to authenticated
--   using (public.brain_rolle() = 'mitarbeit' and erstellt_von = auth.uid() and status <> 'bestaetigt' and not geschuetzt)
--   with check (status in ('entwurf', 'zu_klaeren') and art in ('praxiswissen', 'frage', 'vorlage') and not geschuetzt);
--
-- -- Kanten und Verlauf: lesen alle, schreiben nur der Admin
-- create policy brain_edges_lesen on public.brain_edges for select to authenticated using (public.brain_rolle() in ('admin', 'mitarbeit'));
-- create policy brain_edges_admin on public.brain_edges for all to authenticated using (public.brain_rolle() = 'admin') with check (public.brain_rolle() = 'admin');
-- create policy brain_versions_lesen on public.brain_versions for select to authenticated using (public.brain_rolle() in ('admin', 'mitarbeit'));
-- create policy brain_versions_admin on public.brain_versions for all to authenticated using (public.brain_rolle() = 'admin') with check (public.brain_rolle() = 'admin');
--
-- -- Wissenslücken: lesen und melden alle, erledigen oder verwerfen nur der Admin
-- create policy brain_gaps_lesen on public.brain_gaps for select to authenticated using (public.brain_rolle() in ('admin', 'mitarbeit'));
-- create policy brain_gaps_melden on public.brain_gaps for insert to authenticated with check (public.brain_rolle() in ('admin', 'mitarbeit') and status = 'offen');
-- create policy brain_gaps_admin on public.brain_gaps for all to authenticated using (public.brain_rolle() = 'admin') with check (public.brain_rolle() = 'admin');
--
-- -- Einstellungen: nur der Admin
-- create policy brain_meta_admin on public.brain_meta for all to authenticated using (public.brain_rolle() = 'admin') with check (public.brain_rolle() = 'admin');

-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- RÜCKWEG (macht alles aus dieser Datei rückgängig – löscht das gemeinsame Brain! Nur von Hand, nach Freigabe. Für den
-- Rückweg der App NICHT nötig: v2.7 läuft mit diesen Tabellen unverändert weiter):
--   drop function if exists public.brain_knoten_schreiben(jsonb, integer, boolean, jsonb);
--   drop function if exists public.brain_nutzung_zaehlen(text[], timestamptz);
--   drop function if exists public.brain_papierkorb_aufraeumen(integer);
--   drop table if exists public.brain_versions, public.brain_edges, public.brain_gaps, public.brain_meta, public.brain_nodes;
-- ════════════════════════════════════════════════════════════════════════════════════════════════
