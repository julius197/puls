-- Puls v2.11 (Prototyp, Nacht 20.12.2026): eigene Zugänge pro Person + „geändert von …“
-- NICHT ausgeführt – weder auf der echten Datenbank noch sonst wo außer in einer Wegwerf-Datenbank
-- (worker/dev/zugaenge_db_pruefen.mjs). Einspielen erst nach Julius' Freigabe, VOR dem Einschalten im Worker
-- (PULS_ZUGAENGE = "an"). Kann mehrfach laufen (idempotent). Rückweg: supabase/rueckweg/20261220_v211_zugaenge.sql
--
-- Was sich ändert:
--   1. neue Tabelle zugaenge: Name, Rolle (inhaber | team), Prüfwert des eigenen Codes, gesperrt seit
--      Der Code selbst wird nie gespeichert – nur ein HMAC-SHA-256 mit einem Geheimnis, das nur der Worker kennt.
--   2. notes: erstellt_von, geaendert_von (Name der Person zum Zeitpunkt der Änderung; leer = gemeinsamer Code)
--   3. brain_nodes: erstellt_von, geaendert_von · brain_versions: von
--   4. brain_knoten_schreiben trägt „geändert von“ im selben Schritt ein (Eintrag + Verlauf)
-- Die laufende Version (v2.10) merkt davon nichts: sie liest und schreibt die neuen Spalten nicht, alle sind optional.

-- ── 1. Zugänge ───────────────────────────────────────────────────────────────────────────────────
create table if not exists public.zugaenge (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (char_length(btrim(name)) between 2 and 40 and name !~ '[<>[:cntrl:]]'),
  rolle             text not null default 'team' check (rolle in ('inhaber', 'team')),
  code_pruefwert    text not null check (code_pruefwert ~ '^[0-9a-f]{64}$'),
  erstellt_am       timestamptz not null default now(),
  erstellt_von      text check (erstellt_von is null or char_length(erstellt_von) <= 40),
  gesperrt_am       timestamptz,
  letzte_anmeldung  timestamptz
);
create unique index if not exists zugaenge_name_eindeutig on public.zugaenge (lower(btrim(name)));
create unique index if not exists zugaenge_code_eindeutig on public.zugaenge (code_pruefwert);

-- ── 2./3. „geändert von“ ───────────────────────────────────────────────────────────────────────
alter table public.notes add column if not exists erstellt_von text check (erstellt_von is null or char_length(erstellt_von) <= 40);
alter table public.notes add column if not exists geaendert_von text check (geaendert_von is null or char_length(geaendert_von) <= 40);
alter table public.brain_nodes add column if not exists erstellt_von text check (erstellt_von is null or char_length(erstellt_von) <= 40);
alter table public.brain_nodes add column if not exists geaendert_von text check (geaendert_von is null or char_length(geaendert_von) <= 40);
alter table public.brain_versions add column if not exists von text check (von is null or char_length(von) <= 40);

-- ── 4. Eintrag schreiben (wie v2.8, dazu erstellt_von / geaendert_von / von) ─────────────────────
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
  v_von  text := nullif(btrim(coalesce(p_knoten ->> 'geaendert_von', '')), ''); -- der Worker setzt es aus der Anmeldung, nie die Oberfläche
begin
  select * into v_alt from public.brain_nodes where id = v_id for update; -- zwei Geräte gleichzeitig: das zweite wartet hier
  if found then
    if p_neu or (p_erwartet is not null and v_alt.rev <> p_erwartet) then
      return jsonb_build_object('konflikt', true, 'aktuell', to_jsonb(v_alt));
    end if;
    update public.brain_nodes set
      art = p_knoten ->> 'art', titel = p_knoten ->> 'titel', inhalt = coalesce(p_knoten ->> 'inhalt', ''), tags = v_tags,
      status = p_knoten ->> 'status', quelle = coalesce(p_knoten ->> 'quelle', ''), geaendert_am = v_zeit,
      geschuetzt = coalesce((p_knoten ->> 'geschuetzt')::boolean, false), geloescht_am = v_weg, rev = v_alt.rev + 1,
      geaendert_von = v_von
    where id = v_id returning * into v_neu; -- erstellt_am, seed und Nutzung bleiben
  else
    if p_erwartet is not null then
      return jsonb_build_object('konflikt', true, 'aktuell', null); -- anderswo endgültig entfernt: nicht wieder anlegen
    end if;
    insert into public.brain_nodes (id, art, titel, inhalt, tags, status, quelle, erstellt_am, geaendert_am, geschuetzt, geloescht_am, seed, rev, erstellt_von, geaendert_von)
    values (v_id, p_knoten ->> 'art', p_knoten ->> 'titel', coalesce(p_knoten ->> 'inhalt', ''), v_tags, p_knoten ->> 'status',
      coalesce(p_knoten ->> 'quelle', ''), least(coalesce((p_knoten ->> 'erstellt_am')::timestamptz, now()), now()), v_zeit,
      coalesce((p_knoten ->> 'geschuetzt')::boolean, false), v_weg, p_knoten ->> 'seed', 1, v_von, v_von)
    on conflict (id) do nothing
    returning * into v_neu;
    if v_neu.id is null then -- im selben Augenblick von einem anderen Gerät angelegt
      select * into v_alt from public.brain_nodes where id = v_id;
      return jsonb_build_object('konflikt', true, 'aktuell', to_jsonb(v_alt));
    end if;
  end if;
  if p_version is not null then
    select coalesce(max(nr), 0) + 1 into v_nr from public.brain_versions where knoten_id = v_id;
    insert into public.brain_versions (knoten_id, nr, zeit, grund, art, titel, inhalt, tags, status, quelle, von)
    values (v_id, v_nr, least(coalesce((p_version ->> 'zeit')::timestamptz, now()), now()), coalesce(p_version ->> 'grund', ''),
      coalesce(p_version ->> 'art', 'praxiswissen'), coalesce(p_version ->> 'titel', ''), coalesce(p_version ->> 'inhalt', ''),
      coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p_version -> 'tags', '[]'::jsonb)) as t(x)), '{}'),
      coalesce(p_version ->> 'status', 'entwurf'), coalesce(p_version ->> 'quelle', ''),
      v_alt.geaendert_von); -- die Fassung VOR der Änderung stammt von dem, der sie zuletzt geändert hat
    delete from public.brain_versions where knoten_id = v_id and nr <= v_nr - 20;
  end if;
  return jsonb_build_object('ok', true, 'knoten', to_jsonb(v_neu));
end
$$;

-- ── Rechte: nur der Worker (service_role). Browser-Schlüssel (anon, authenticated) sehen nichts. ─
alter table public.zugaenge enable row level security;
revoke all on table public.zugaenge from anon, authenticated;
-- Supabase gibt neuen Tabellen von selbst alle Rechte (auch löschen) – darum erst alles weg, dann nur das Nötige
revoke all on table public.zugaenge from service_role;
grant select, insert, update on table public.zugaenge to service_role; -- kein delete: gesperrt wird, gelöscht nie
revoke all on function public.brain_knoten_schreiben(jsonb, integer, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.brain_knoten_schreiben(jsonb, integer, boolean, jsonb) to service_role;
