-- ============================================================
-- Circuito del Parque: el Ranking con el que se sorteó cada categoría (S1 y S2,
-- temporada 2027).
--
-- Qué hace: crea circuito_draw_rankings, una fila por categoría sorteada, con:
--   - positions: el puesto de cada jugador en el Ranking de 12 meses justo antes del
--     sorteo ({"<player_id>": 3, ...}).
--   - choices: a quién eligió el organizador cuando dos o más compartían puesto, o
--     cuando nadie de la categoría tenía puntos
--     ([{"picked": ["<player_id>"], "among": ["<player_id>", ...]}, ...]).
-- Al rehacer el sorteo (agregar, quitar o confirmar a alguien con el cuadro armado)
-- se usan los mismos, así el orden es el de la primera vez.
--
-- No toca puntos ni cuadros. Los torneos de 2026 no la usan.
--
-- RLS: activada y sin policies, sin permisos para anon ni authenticated: la lee y la
-- escribe solo la service role, desde el panel.
--
-- Requiere las tablas circuito_*. Idempotente: se puede correr más de una vez. Se corre
-- a mano en el SQL Editor de Supabase. Sin ella el sorteo anda igual y el panel lo
-- avisa: al rehacerlo se usa el Ranking de ese momento y el orden del sorteo anterior.
--
-- Verificación para correr después (tiene que devolver una fila: 5, true, 0, false, true):
--   select
--     (select count(*) from information_schema.columns
--       where table_schema = 'public' and table_name = 'circuito_draw_rankings') as columnas,
--     (select relrowsecurity from pg_class
--       where oid = 'public.circuito_draw_rankings'::regclass) as rls,
--     (select count(*) from pg_policies
--       where schemaname = 'public' and tablename = 'circuito_draw_rankings') as policies,
--     has_table_privilege('anon', 'public.circuito_draw_rankings', 'select') as anon_lee,
--     has_table_privilege('service_role', 'public.circuito_draw_rankings', 'insert') as servicio_escribe;
-- ============================================================

begin;

create table if not exists public.circuito_draw_rankings (
  category_id  uuid        primary key references public.circuito_categories(id) on delete cascade,
  positions    jsonb       not null check (jsonb_typeof(positions) = 'object'),
  choices      jsonb       not null default '[]'::jsonb check (jsonb_typeof(choices) = 'array'),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.circuito_draw_rankings enable row level security;

revoke all on table public.circuito_draw_rankings from public, anon, authenticated;
grant select, insert, update, delete on table public.circuito_draw_rankings to service_role;

commit;
