-- NUR TESTDATEN – alle Personen, Adressen, Telefonnummern und Rezepte sind erfunden. Keine echten Patientendaten.
-- Puls v2.6 – Beispieldaten mit Stammdaten: TP-04 … TP-06 (drei heißen „Michael Mustermann“, zwei mit gleichem Geburtsdatum),
-- ihre Rezepte und der Verlauf von TP-04 (24 Sitzungen). Erst NACH der Migration 20261209_v26_stammdaten_rezepte_befunde.sql
-- im Supabase-Dashboard („SQL Editor“) ausführen. Kann mehrfach laufen (idempotent).
-- Erzeugt mit: cd worker && node dev/seed_erzeugen.mjs (Quelle: demo.js) – bitte nicht von Hand ändern.

begin;

insert into public.patients_test (id, kuerzel, pseudonym, vorname, nachname, geburtsdatum, strasse, plz, ort, telefon) values
  ('7e3c1a52-0004-4000-8000-000000000004'::uuid, 'TP-04', '', 'Michael', 'Mustermann', '1961-04-03'::date, 'Musterweg 12', '90402', 'Nürnberg', '0911 000 0104'),
  ('7e3c1a52-0005-4000-8000-000000000005'::uuid, 'TP-05', '', 'Michael', 'Mustermann', '1985-09-17'::date, 'Beispielstraße 88', '90429', 'Nürnberg', '0911 000 0105'),
  ('7e3c1a52-0006-4000-8000-000000000006'::uuid, 'TP-06', '', 'Michael', 'Mustermann', '1961-04-03'::date, 'Testgasse 5', '90461', 'Nürnberg', '0911 000 0106')
on conflict do nothing;

insert into public.verordnungen_test (id, patient_id, rezeptdatum, diagnose, icd10, diagnosegruppe, leitsymptomatik, heilmittel, anzahl, frequenz, arzt, dringlich, hausbesuch, therapiebericht, quelle)
select v.id::uuid, p.id, v.rezeptdatum, v.diagnose, v.icd10, v.diagnosegruppe, v.leitsymptomatik, v.heilmittel, v.anzahl, v.frequenz, v.arzt, v.dringlich, v.hausbesuch, v.therapiebericht, 'hand'
from (values
  ('7e3c1a52-0401-4000-8000-00000000a401', 'TP-04', (now() at time zone 'Europe/Berlin')::date - 62, 'Bandscheibenvorfall L4/L5 mit Ausstrahlung links', array['M51.2']::text[], 'WS', 'b', 'MT', 10, '2x wöchentlich', 'Dr. med. Erika Beispiel (erfunden)', false, false, false),
  ('7e3c1a52-0402-4000-8000-00000000a402', 'TP-04', (now() at time zone 'Europe/Berlin')::date - 24, 'Bandscheibenvorfall L4/L5', array['M51.2']::text[], 'WS', 'b', 'KG, KG-Gerät', 10, '2x wöchentlich', 'Dr. med. Erika Beispiel (erfunden)', false, false, true),
  ('7e3c1a52-0501-4000-8000-00000000a501', 'TP-05', (now() at time zone 'Europe/Berlin')::date - 13, 'Gonarthrose rechts', array['M17.1']::text[], 'EX', 'a', 'KG', 6, '1-2x wöchentlich', 'Dr. med. Erika Beispiel (erfunden)', false, false, false),
  ('7e3c1a52-0601-4000-8000-00000000a601', 'TP-06', (now() at time zone 'Europe/Berlin')::date - 5, 'Impingement-Syndrom Schulter rechts', array['M75.4']::text[], 'EX', 'a', 'MT', 6, '2x wöchentlich', 'Dr. med. Erika Beispiel (erfunden)', false, false, false)
) as v(id, kuerzel, rezeptdatum, diagnose, icd10, diagnosegruppe, leitsymptomatik, heilmittel, anzahl, frequenz, arzt, dringlich, hausbesuch, therapiebericht)
join public.patients_test p on p.kuerzel = v.kuerzel
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0401-4000-8000-000000000401'::uuid, id, 'LWS, Erstbefund. Diagnose laut Verordnung: Bandscheibenvorfall L4/L5 Erstbefund Pat.: Schmerz LWS mit Ausstrahlung ins linke Bein, NRS 7 FBA 40 cm Lasègue links positiv bei 45° Manuelle Therapie LWS, 20 min Entlastungslagerung Zu Hause: Beckenkippen 3 × 10 Wdh., täglich.',
  '{"befund":["Diagnose laut Verordnung: Bandscheibenvorfall L4/L5","Erstbefund","Pat.: Schmerz LWS mit Ausstrahlung ins linke Bein, NRS 7","FBA 40 cm","Lasègue links positiv bei 45°"],"massnahmen":["Manuelle Therapie LWS, 20 min","Entlastungslagerung"],"verlauf":[],"hausaufgaben":["Beckenkippen 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, erstbefund. diagnose laut verordnung: bandscheibenvorfall l4/l5 erstbefund pat.: schmerz lws mit ausstrahlung ins linke bein, nrs 7 fba 40 cm lasègue links positiv bei 45° manuelle therapie lws, 20 min entlastungslagerung zu hause: beckenkippen 3 × 10 wdh., täglich.
diagnose laut verordnung: bandscheibenvorfall l4/l5
erstbefund
pat.: schmerz lws mit ausstrahlung ins linke bein, nrs 7
fba 40 cm
lasègue links positiv bei 45°
manuelle therapie lws, 20 min
entlastungslagerung
beckenkippen 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 58 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0402-4000-8000-000000000402'::uuid, id, 'LWS, 2. Behandlung. Pat.: Schmerz LWS NRS 7 Manuelle Therapie LWS, 20 min Entlastungslagerung Zu Hause: Beckenkippen 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 7"],"massnahmen":["Manuelle Therapie LWS, 20 min","Entlastungslagerung"],"verlauf":[],"hausaufgaben":["Beckenkippen 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 2. behandlung. pat.: schmerz lws nrs 7 manuelle therapie lws, 20 min entlastungslagerung zu hause: beckenkippen 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 7
manuelle therapie lws, 20 min
entlastungslagerung
beckenkippen 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 56 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0403-4000-8000-000000000403'::uuid, id, 'LWS, 3. Behandlung. Pat.: Schmerz LWS NRS 7 FBA 37 cm Manuelle Therapie LWS, 20 min Entlastungslagerung Zu Hause: Beckenkippen 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 7","FBA 37 cm"],"massnahmen":["Manuelle Therapie LWS, 20 min","Entlastungslagerung"],"verlauf":[],"hausaufgaben":["Beckenkippen 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 3. behandlung. pat.: schmerz lws nrs 7 fba 37 cm manuelle therapie lws, 20 min entlastungslagerung zu hause: beckenkippen 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 7
fba 37 cm
manuelle therapie lws, 20 min
entlastungslagerung
beckenkippen 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 53 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0404-4000-8000-000000000404'::uuid, id, 'LWS, 4. Behandlung. Pat.: Schmerz LWS NRS 7 Manuelle Therapie LWS, 20 min Entlastungslagerung Zu Hause: Beckenkippen 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 7"],"massnahmen":["Manuelle Therapie LWS, 20 min","Entlastungslagerung"],"verlauf":[],"hausaufgaben":["Beckenkippen 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 4. behandlung. pat.: schmerz lws nrs 7 manuelle therapie lws, 20 min entlastungslagerung zu hause: beckenkippen 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 7
manuelle therapie lws, 20 min
entlastungslagerung
beckenkippen 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 51 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0405-4000-8000-000000000405'::uuid, id, 'LWS, 5. Behandlung. Pat.: Schmerz LWS NRS 6 Manuelle Therapie LWS, 20 min Entlastungslagerung Zu Hause: Beckenkippen 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 6"],"massnahmen":["Manuelle Therapie LWS, 20 min","Entlastungslagerung"],"verlauf":[],"hausaufgaben":["Beckenkippen 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 5. behandlung. pat.: schmerz lws nrs 6 manuelle therapie lws, 20 min entlastungslagerung zu hause: beckenkippen 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 6
manuelle therapie lws, 20 min
entlastungslagerung
beckenkippen 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 48 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0406-4000-8000-000000000406'::uuid, id, 'LWS, 6. Behandlung. Pat.: Schmerz LWS NRS 6 FBA 33 cm Manuelle Therapie LWS, 20 min Entlastungslagerung Zu Hause: Beckenkippen 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 6","FBA 33 cm"],"massnahmen":["Manuelle Therapie LWS, 20 min","Entlastungslagerung"],"verlauf":[],"hausaufgaben":["Beckenkippen 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 6. behandlung. pat.: schmerz lws nrs 6 fba 33 cm manuelle therapie lws, 20 min entlastungslagerung zu hause: beckenkippen 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 6
fba 33 cm
manuelle therapie lws, 20 min
entlastungslagerung
beckenkippen 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 46 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0407-4000-8000-000000000407'::uuid, id, 'LWS, 7. Behandlung. Pat.: Schmerz LWS NRS 6 Manuelle Therapie LWS, 20 min Entlastungslagerung Zu Hause: Beckenkippen 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 6"],"massnahmen":["Manuelle Therapie LWS, 20 min","Entlastungslagerung"],"verlauf":[],"hausaufgaben":["Beckenkippen 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 7. behandlung. pat.: schmerz lws nrs 6 manuelle therapie lws, 20 min entlastungslagerung zu hause: beckenkippen 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 6
manuelle therapie lws, 20 min
entlastungslagerung
beckenkippen 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 43 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0408-4000-8000-000000000408'::uuid, id, 'LWS, 8. Behandlung. Pat.: Schmerz LWS NRS 6 Manuelle Therapie LWS, 20 min Entlastungslagerung Zu Hause: Beckenkippen 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 6"],"massnahmen":["Manuelle Therapie LWS, 20 min","Entlastungslagerung"],"verlauf":[],"hausaufgaben":["Beckenkippen 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 8. behandlung. pat.: schmerz lws nrs 6 manuelle therapie lws, 20 min entlastungslagerung zu hause: beckenkippen 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 6
manuelle therapie lws, 20 min
entlastungslagerung
beckenkippen 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 41 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0409-4000-8000-000000000409'::uuid, id, 'LWS, 9. Behandlung. Pat.: Schmerz LWS NRS 5 FBA 30 cm KG mit Rumpfstabilisation, 25 min Mobilisation ISG links Zu Hause: Vierfüßlerstand 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 5","FBA 30 cm"],"massnahmen":["KG mit Rumpfstabilisation, 25 min","Mobilisation ISG links"],"verlauf":[],"hausaufgaben":["Vierfüßlerstand 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 9. behandlung. pat.: schmerz lws nrs 5 fba 30 cm kg mit rumpfstabilisation, 25 min mobilisation isg links zu hause: vierfüßlerstand 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 5
fba 30 cm
kg mit rumpfstabilisation, 25 min
mobilisation isg links
vierfüßlerstand 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 38 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0410-4000-8000-000000000410'::uuid, id, 'LWS, 10. Behandlung. Pat.: Schmerz LWS NRS 5 KG mit Rumpfstabilisation, 25 min Zu Hause: Vierfüßlerstand 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 5"],"massnahmen":["KG mit Rumpfstabilisation, 25 min"],"verlauf":[],"hausaufgaben":["Vierfüßlerstand 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 10. behandlung. pat.: schmerz lws nrs 5 kg mit rumpfstabilisation, 25 min zu hause: vierfüßlerstand 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 5
kg mit rumpfstabilisation, 25 min
vierfüßlerstand 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 36 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0411-4000-8000-000000000411'::uuid, id, 'LWS, 11. Behandlung. Pat.: Schmerz LWS NRS 5 KG mit Rumpfstabilisation, 25 min Mobilisation ISG links Zu Hause: Vierfüßlerstand 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 5"],"massnahmen":["KG mit Rumpfstabilisation, 25 min","Mobilisation ISG links"],"verlauf":[],"hausaufgaben":["Vierfüßlerstand 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 11. behandlung. pat.: schmerz lws nrs 5 kg mit rumpfstabilisation, 25 min mobilisation isg links zu hause: vierfüßlerstand 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 5
kg mit rumpfstabilisation, 25 min
mobilisation isg links
vierfüßlerstand 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 33 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0412-4000-8000-000000000412'::uuid, id, 'LWS, 12. Behandlung. Pat.: Schmerz LWS NRS 5 FBA 26 cm KG mit Rumpfstabilisation, 25 min Ausstrahlung ins Bein nicht mehr vorhanden Zu Hause: Vierfüßlerstand 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 5","FBA 26 cm"],"massnahmen":["KG mit Rumpfstabilisation, 25 min"],"verlauf":["Ausstrahlung ins Bein nicht mehr vorhanden"],"hausaufgaben":["Vierfüßlerstand 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 12. behandlung. pat.: schmerz lws nrs 5 fba 26 cm kg mit rumpfstabilisation, 25 min ausstrahlung ins bein nicht mehr vorhanden zu hause: vierfüßlerstand 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 5
fba 26 cm
kg mit rumpfstabilisation, 25 min
ausstrahlung ins bein nicht mehr vorhanden
vierfüßlerstand 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 31 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0413-4000-8000-000000000413'::uuid, id, 'LWS, 13. Behandlung. Pat.: Schmerz LWS NRS 4 KG mit Rumpfstabilisation, 25 min Mobilisation ISG links Zu Hause: Vierfüßlerstand 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 4"],"massnahmen":["KG mit Rumpfstabilisation, 25 min","Mobilisation ISG links"],"verlauf":[],"hausaufgaben":["Vierfüßlerstand 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 13. behandlung. pat.: schmerz lws nrs 4 kg mit rumpfstabilisation, 25 min mobilisation isg links zu hause: vierfüßlerstand 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 4
kg mit rumpfstabilisation, 25 min
mobilisation isg links
vierfüßlerstand 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 29 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0414-4000-8000-000000000414'::uuid, id, 'LWS, 14. Behandlung. Pat.: Schmerz LWS NRS 4 KG mit Rumpfstabilisation, 25 min Zu Hause: Vierfüßlerstand 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 4"],"massnahmen":["KG mit Rumpfstabilisation, 25 min"],"verlauf":[],"hausaufgaben":["Vierfüßlerstand 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 14. behandlung. pat.: schmerz lws nrs 4 kg mit rumpfstabilisation, 25 min zu hause: vierfüßlerstand 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 4
kg mit rumpfstabilisation, 25 min
vierfüßlerstand 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 26 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0415-4000-8000-000000000415'::uuid, id, 'LWS, 15. Behandlung. Pat.: Schmerz LWS NRS 4 FBA 22 cm KG mit Rumpfstabilisation, 25 min Mobilisation ISG links Zu Hause: Vierfüßlerstand 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 4","FBA 22 cm"],"massnahmen":["KG mit Rumpfstabilisation, 25 min","Mobilisation ISG links"],"verlauf":[],"hausaufgaben":["Vierfüßlerstand 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 15. behandlung. pat.: schmerz lws nrs 4 fba 22 cm kg mit rumpfstabilisation, 25 min mobilisation isg links zu hause: vierfüßlerstand 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 4
fba 22 cm
kg mit rumpfstabilisation, 25 min
mobilisation isg links
vierfüßlerstand 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 24 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0416-4000-8000-000000000416'::uuid, id, 'LWS, 16. Behandlung. Pat.: Schmerz LWS NRS 4 KG mit Rumpfstabilisation, 25 min Zu Hause: Vierfüßlerstand 3 × 10 Wdh., täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 4"],"massnahmen":["KG mit Rumpfstabilisation, 25 min"],"verlauf":[],"hausaufgaben":["Vierfüßlerstand 3 × 10 Wdh., täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 16. behandlung. pat.: schmerz lws nrs 4 kg mit rumpfstabilisation, 25 min zu hause: vierfüßlerstand 3 × 10 wdh., täglich.
pat.: schmerz lws nrs 4
kg mit rumpfstabilisation, 25 min
vierfüßlerstand 3 × 10 wdh., täglich',
  ((now() at time zone 'Europe/Berlin')::date - 21 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0417-4000-8000-000000000417'::uuid, id, 'LWS, 17. Behandlung. Pat.: Schmerz LWS NRS 3 KG am Gerät, 30 min Rumpfkräftigung Zu Hause: Unterarmstütz 3 × 30 s, täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 3"],"massnahmen":["KG am Gerät, 30 min","Rumpfkräftigung"],"verlauf":[],"hausaufgaben":["Unterarmstütz 3 × 30 s, täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 17. behandlung. pat.: schmerz lws nrs 3 kg am gerät, 30 min rumpfkräftigung zu hause: unterarmstütz 3 × 30 s, täglich.
pat.: schmerz lws nrs 3
kg am gerät, 30 min
rumpfkräftigung
unterarmstütz 3 × 30 s, täglich',
  ((now() at time zone 'Europe/Berlin')::date - 19 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0418-4000-8000-000000000418'::uuid, id, 'LWS, 18. Behandlung. Pat.: Schmerz LWS NRS 3 FBA 18 cm KG am Gerät, 30 min Rumpfkräftigung Zu Hause: Unterarmstütz 3 × 30 s, täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 3","FBA 18 cm"],"massnahmen":["KG am Gerät, 30 min","Rumpfkräftigung"],"verlauf":[],"hausaufgaben":["Unterarmstütz 3 × 30 s, täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 18. behandlung. pat.: schmerz lws nrs 3 fba 18 cm kg am gerät, 30 min rumpfkräftigung zu hause: unterarmstütz 3 × 30 s, täglich.
pat.: schmerz lws nrs 3
fba 18 cm
kg am gerät, 30 min
rumpfkräftigung
unterarmstütz 3 × 30 s, täglich',
  ((now() at time zone 'Europe/Berlin')::date - 16 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0419-4000-8000-000000000419'::uuid, id, 'LWS, 19. Behandlung. Pat.: Schmerz LWS NRS 3 KG am Gerät, 30 min Rumpfkräftigung Zu Hause: Unterarmstütz 3 × 30 s, täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 3"],"massnahmen":["KG am Gerät, 30 min","Rumpfkräftigung"],"verlauf":[],"hausaufgaben":["Unterarmstütz 3 × 30 s, täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 19. behandlung. pat.: schmerz lws nrs 3 kg am gerät, 30 min rumpfkräftigung zu hause: unterarmstütz 3 × 30 s, täglich.
pat.: schmerz lws nrs 3
kg am gerät, 30 min
rumpfkräftigung
unterarmstütz 3 × 30 s, täglich',
  ((now() at time zone 'Europe/Berlin')::date - 14 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0420-4000-8000-000000000420'::uuid, id, 'LWS, 20. Behandlung. Pat.: Schmerz LWS NRS 3 KG am Gerät, 30 min Rumpfkräftigung Pat.: wieder 30 min Gehen ohne Schmerz Zu Hause: Unterarmstütz 3 × 30 s, täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 3"],"massnahmen":["KG am Gerät, 30 min","Rumpfkräftigung"],"verlauf":["Pat.: wieder 30 min Gehen ohne Schmerz"],"hausaufgaben":["Unterarmstütz 3 × 30 s, täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 20. behandlung. pat.: schmerz lws nrs 3 kg am gerät, 30 min rumpfkräftigung pat.: wieder 30 min gehen ohne schmerz zu hause: unterarmstütz 3 × 30 s, täglich.
pat.: schmerz lws nrs 3
kg am gerät, 30 min
rumpfkräftigung
pat.: wieder 30 min gehen ohne schmerz
unterarmstütz 3 × 30 s, täglich',
  ((now() at time zone 'Europe/Berlin')::date - 11 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0421-4000-8000-000000000421'::uuid, id, 'LWS, 21. Behandlung. Pat.: Schmerz LWS NRS 2 FBA 14 cm KG am Gerät, 30 min Rumpfkräftigung Zu Hause: Unterarmstütz 3 × 30 s, täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 2","FBA 14 cm"],"massnahmen":["KG am Gerät, 30 min","Rumpfkräftigung"],"verlauf":[],"hausaufgaben":["Unterarmstütz 3 × 30 s, täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 21. behandlung. pat.: schmerz lws nrs 2 fba 14 cm kg am gerät, 30 min rumpfkräftigung zu hause: unterarmstütz 3 × 30 s, täglich.
pat.: schmerz lws nrs 2
fba 14 cm
kg am gerät, 30 min
rumpfkräftigung
unterarmstütz 3 × 30 s, täglich',
  ((now() at time zone 'Europe/Berlin')::date - 9 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0422-4000-8000-000000000422'::uuid, id, 'LWS, 22. Behandlung. Pat.: Schmerz LWS NRS 2 Lasègue links negativ bei 70° (unklar) KG am Gerät, 30 min Rumpfkräftigung Zu Hause: Unterarmstütz 3 × 30 s, täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 2","Lasègue links negativ bei 70° (unklar)"],"massnahmen":["KG am Gerät, 30 min","Rumpfkräftigung"],"verlauf":[],"hausaufgaben":["Unterarmstütz 3 × 30 s, täglich"],"unklar":["Lasègue: „bei 70 oder 80 Grad“ unklar"]}'::jsonb,
  'tp-04
lws, 22. behandlung. pat.: schmerz lws nrs 2 lasègue links negativ bei 70° (unklar) kg am gerät, 30 min rumpfkräftigung zu hause: unterarmstütz 3 × 30 s, täglich.
pat.: schmerz lws nrs 2
lasègue links negativ bei 70° (unklar)
kg am gerät, 30 min
rumpfkräftigung
unterarmstütz 3 × 30 s, täglich
lasègue: „bei 70 oder 80 grad“ unklar',
  ((now() at time zone 'Europe/Berlin')::date - 7 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0423-4000-8000-000000000423'::uuid, id, 'LWS, 23. Behandlung. Pat.: Schmerz LWS NRS 2 KG am Gerät, 30 min Rumpfkräftigung Zu Hause: Unterarmstütz 3 × 30 s, täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 2"],"massnahmen":["KG am Gerät, 30 min","Rumpfkräftigung"],"verlauf":[],"hausaufgaben":["Unterarmstütz 3 × 30 s, täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 23. behandlung. pat.: schmerz lws nrs 2 kg am gerät, 30 min rumpfkräftigung zu hause: unterarmstütz 3 × 30 s, täglich.
pat.: schmerz lws nrs 2
kg am gerät, 30 min
rumpfkräftigung
unterarmstütz 3 × 30 s, täglich',
  ((now() at time zone 'Europe/Berlin')::date - 4 + time '09:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0424-4000-8000-000000000424'::uuid, id, 'LWS, 24. Behandlung. Pat.: Schmerz LWS NRS 2 FBA 10 cm KG am Gerät, 30 min Rumpfkräftigung Pat.: Büroarbeit ganztags möglich Zu Hause: Unterarmstütz 3 × 30 s, täglich.',
  '{"befund":["Pat.: Schmerz LWS NRS 2","FBA 10 cm"],"massnahmen":["KG am Gerät, 30 min","Rumpfkräftigung"],"verlauf":["Pat.: Büroarbeit ganztags möglich"],"hausaufgaben":["Unterarmstütz 3 × 30 s, täglich"],"unklar":[]}'::jsonb,
  'tp-04
lws, 24. behandlung. pat.: schmerz lws nrs 2 fba 10 cm kg am gerät, 30 min rumpfkräftigung pat.: büroarbeit ganztags möglich zu hause: unterarmstütz 3 × 30 s, täglich.
pat.: schmerz lws nrs 2
fba 10 cm
kg am gerät, 30 min
rumpfkräftigung
pat.: büroarbeit ganztags möglich
unterarmstütz 3 × 30 s, täglich',
  ((now() at time zone 'Europe/Berlin')::date - 2 + time '17:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-04'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0501-4000-8000-000000000501'::uuid, id, 'Knie rechts, Erstbefund. Gonarthrose laut Rezept. Schmerz beim Treppensteigen NRS fünf, Flexion 100 Grad. Krankengymnastik zwanzig Minuten. Zu Hause Quadrizeps anspannen dreimal zehn.',
  '{"befund":["Erstbefund","Pat.: Schmerz beim Treppensteigen NRS 5","Flexion Knie rechts 100°"],"massnahmen":["KG, 20 min"],"verlauf":[],"hausaufgaben":["Quadrizeps anspannen 3 × 10 Wdh."],"unklar":[]}'::jsonb,
  'tp-05
knie rechts, erstbefund. gonarthrose laut rezept. schmerz beim treppensteigen nrs fünf, flexion 100 grad. krankengymnastik zwanzig minuten. zu hause quadrizeps anspannen dreimal zehn.
erstbefund
pat.: schmerz beim treppensteigen nrs 5
flexion knie rechts 100°
kg, 20 min
quadrizeps anspannen 3 × 10 wdh.',
  ((now() at time zone 'Europe/Berlin')::date - 8 + time '11:00') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-05'
on conflict (id) do nothing;

insert into public.notes (id, patient_id, rohtext, strukturiert, suchtext, erstellt_am)
select '7e3c1a52-0502-4000-8000-000000000502'::uuid, id, 'Knie rechts, zweite Behandlung. Flexion 110 Grad, Treppensteigen NRS drei. Krankengymnastik am Gerät. Hausaufgaben weiter.',
  '{"befund":["Flexion Knie rechts 110°","Pat.: Treppensteigen NRS 3"],"massnahmen":["KG am Gerät, 20 min"],"verlauf":[],"hausaufgaben":["Quadrizeps anspannen 3 × 10 Wdh. (weiter)"],"unklar":[]}'::jsonb,
  'tp-05
knie rechts, zweite behandlung. flexion 110 grad, treppensteigen nrs drei. krankengymnastik am gerät. hausaufgaben weiter.
flexion knie rechts 110°
pat.: treppensteigen nrs 3
kg am gerät, 20 min
quadrizeps anspannen 3 × 10 wdh. (weiter)',
  ((now() at time zone 'Europe/Berlin')::date - 3 + time '11:30') at time zone 'Europe/Berlin'
from public.patients_test where kuerzel = 'TP-05'
on conflict (id) do nothing;

commit;
