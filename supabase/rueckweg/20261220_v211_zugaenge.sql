-- RÜCKWEG zu supabase/migrations/20261220_v211_zugaenge.sql – stellt den Stand von v2.10 wieder her.
-- Nur von Hand, nach Freigabe, und erst NACHDEM im Worker PULS_ZUGAENGE wieder aus ist (sonst schreibt er in Spalten,
-- die es nicht mehr gibt). Kann mehrfach laufen. Geprüft in worker/dev/zugaenge_db_pruefen.mjs (Wegwerf-Datenbank).
-- Achtung: Die Zugänge (Namen, Rollen) und alle „geändert von“-Angaben sind danach weg. Notizen und Brain bleiben.

-- 1. Eintrag schreiben: genau die Fassung aus 20261214_v28_brain.sql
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
revoke all on function public.brain_knoten_schreiben(jsonb, integer, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.brain_knoten_schreiben(jsonb, integer, boolean, jsonb) to service_role;

-- 2. Spalten und Tabelle
alter table public.brain_versions drop column if exists von;
alter table public.brain_nodes drop column if exists geaendert_von, drop column if exists erstellt_von;
alter table public.notes drop column if exists geaendert_von, drop column if exists erstellt_von;
drop table if exists public.zugaenge;
