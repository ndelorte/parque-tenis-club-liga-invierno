-- ============================================================
-- Circuito del Parque: empates de zona que resuelve el organizador (S5, temporada 2027).
--
-- Qué hace: crea circuito_zone_tie_choices, una fila por zona con un empate de tres o
-- más en el primero o el segundo puesto que el organizador ya resolvió en el panel:
--   - category_id (torneo mensual) o master_category_id (Mid Master y Final Master):
--     va exactamente una de las dos.
--   - zone: 'A', 'B' o 'unica' (4 y 5 inscriptos).
--   - tied_ids: los inscriptos empatados cuando eligió. Si después cambia un resultado y
--     los empatados son otros, la elección deja de valer y se vuelve a pedir.
--   - picked_ids: quiénes ocupan los puestos en juego, en orden (1.º y 2.º, o solo 2.º).
-- Son ids de circuito_participants o de mid_master_participants.
--
-- No toca resultados, cuadros ni puntos. Los torneos y los Master de 2026 no la usan.
--
-- RLS: de lectura pública (la página del torneo la lee con la clave pública; no tiene
-- datos personales) y sin policies de escritura: escribe solo la service role, desde el
-- panel.
--
-- Requiere las tablas circuito_* y mid_master_*. Idempotente: se puede correr más de una
-- vez. Se corre a mano en el SQL Editor de Supabase. Sin ella el sitio y el panel siguen
-- andando: un empate queda "a definir" y el panel avisa que no se puede guardar quién pasa.
--
-- Verificación para correr después (tiene que devolver una fila: 8, true, 1, true,
-- false, true):
--   select
--     (select count(*) from information_schema.columns
--       where table_schema = 'public' and table_name = 'circuito_zone_tie_choices') as columnas,
--     (select relrowsecurity from pg_class
--       where oid = 'public.circuito_zone_tie_choices'::regclass) as rls,
--     (select count(*) from pg_policies
--       where schemaname = 'public' and tablename = 'circuito_zone_tie_choices') as policies,
--     has_table_privilege('anon', 'public.circuito_zone_tie_choices', 'select') as anon_lee,
--     has_table_privilege('anon', 'public.circuito_zone_tie_choices', 'insert') as anon_escribe,
--     has_table_privilege('service_role', 'public.circuito_zone_tie_choices', 'insert') as servicio_escribe;
-- ============================================================

begin;

create table if not exists public.circuito_zone_tie_choices (
  id                  uuid        primary key default gen_random_uuid(),
  category_id         uuid        references public.circuito_categories(id) on delete cascade,
  master_category_id  uuid        references public.mid_master_categories(id) on delete cascade,
  zone                text        not null check (zone in ('A', 'B', 'unica')),
  tied_ids            uuid[]      not null check (cardinality(tied_ids) >= 3),
  picked_ids          uuid[]      not null check (cardinality(picked_ids) between 1 and 2),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (num_nonnulls(category_id, master_category_id) = 1),
  check (picked_ids <@ tied_ids),
  unique (category_id, zone),
  unique (master_category_id, zone)
);

alter table public.circuito_zone_tie_choices enable row level security;

revoke all on table public.circuito_zone_tie_choices from public, anon, authenticated;
grant select on table public.circuito_zone_tie_choices to anon, authenticated;
grant select, insert, update, delete on table public.circuito_zone_tie_choices to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'circuito_zone_tie_choices'
      and policyname = 'public_select_circuito_zone_tie_choices'
  ) then
    create policy "public_select_circuito_zone_tie_choices"
      on public.circuito_zone_tie_choices for select using (true);
  end if;
end $$;

commit;
