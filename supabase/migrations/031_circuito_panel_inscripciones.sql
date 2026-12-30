-- ============================================================
-- Circuito del Parque: panel de inscripciones (I5, I10, I12 e I13, temporada 2027).
--
-- Qué hace:
--   - circuito_editions.registration_closes_on: fecha de cierre de la
--     inscripción. Solo informativa: la web la muestra y nada se cierra solo
--     (la inscripción la abre y la cierra registration_open, migración 028).
--   - circuito_registration_categories.participant_id: el inscripto que quedó en
--     la categoría al confirmar. Si después se lo quita, queda en null.
--   - circuito_race_exclusions: jugadores que el organizador sacó de la Carrera
--     de una categoría en un año (ascenso a mano, D46). No borra ni traslada
--     puntos; borrar la fila lo devuelve a la Carrera.
--
-- category_slug es el de la categoría en el Ranking (rankingCategorySlug en
-- lib/circuito/ranking12Months.ts): la Carrera junta la misma categoría de todos
-- los torneos del año, y cada torneo tiene su propia fila en circuito_categories.
--
-- RLS: circuito_race_exclusions es de lectura pública (la página de la Carrera la
-- lee con la clave pública; no tiene datos personales) y sin policies de escritura:
-- escribe solo la service role. Las otras dos columnas heredan las de su tabla;
-- circuito_registration_categories sigue siendo privada (029).
--
-- Requiere la 029. Idempotente: se puede correr más de una vez. Se corre a mano
-- en el SQL Editor de Supabase. Sin ella el sitio y el panel siguen andando: no
-- hay fecha de cierre, confirmar inscribe igual pero no guarda el vínculo, y
-- nadie está fuera de una Carrera.
--
-- Verificación para correr después (tiene que devolver una fila: date, uuid,
-- true, 1, true, false):
--   select
--     (select data_type from information_schema.columns
--       where table_schema = 'public' and table_name = 'circuito_editions'
--         and column_name = 'registration_closes_on') as fecha_de_cierre,
--     (select data_type from information_schema.columns
--       where table_schema = 'public' and table_name = 'circuito_registration_categories'
--         and column_name = 'participant_id') as inscripto,
--     (select relrowsecurity from pg_class
--       where oid = 'public.circuito_race_exclusions'::regclass) as rls,
--     (select count(*) from pg_policies
--       where schemaname = 'public' and tablename = 'circuito_race_exclusions') as policies,
--     has_table_privilege('anon', 'public.circuito_race_exclusions', 'select') as anon_lee,
--     has_table_privilege('anon', 'public.circuito_race_exclusions', 'insert') as anon_escribe;
-- ============================================================

begin;

-- 1. Fecha de cierre (informativa)
alter table public.circuito_editions
  add column if not exists registration_closes_on date;

-- 2. Inscripción confirmada → inscripto
alter table public.circuito_registration_categories
  add column if not exists participant_id uuid references public.circuito_participants(id) on delete set null;

create index if not exists circuito_registration_categories_participant_idx
  on public.circuito_registration_categories (participant_id);

-- 3. Fuera de la Carrera de una categoría
create table if not exists public.circuito_race_exclusions (
  id             uuid        primary key default gen_random_uuid(),
  player_id      uuid        not null references public.players(id) on delete cascade,
  category_slug  text        not null check (char_length(category_slug) between 1 and 100),
  year           int         not null check (year between 2026 and 2100),
  created_at     timestamptz not null default now(),
  unique (category_slug, year, player_id)
);

alter table public.circuito_race_exclusions enable row level security;

revoke all on table public.circuito_race_exclusions from public, anon, authenticated;
grant select on table public.circuito_race_exclusions to anon, authenticated;
grant select, insert, update, delete on table public.circuito_race_exclusions to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'circuito_race_exclusions'
      and policyname = 'public_select_circuito_race_exclusions'
  ) then
    create policy "public_select_circuito_race_exclusions"
      on public.circuito_race_exclusions for select using (true);
  end if;
end $$;

commit;
