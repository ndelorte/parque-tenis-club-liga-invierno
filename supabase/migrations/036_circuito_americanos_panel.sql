-- ============================================================
-- Circuito del Parque: lo que el panel de los americanos necesita guardar (D49).
--
-- Qué hace:
--   1. circuito_registration_categories.player_id y player_2_id: las fichas con las que se
--      confirmó una inscripción a un americano (en dobles y mixto, las dos). Solo van en las
--      inscripciones a americanos: las mensuales siguen con participant_id (031), porque ahí
--      confirmar crea un inscripto.
--   2. circuito_americanos.winner_team: el nombre del equipo que ganó el Aniversario, escrito
--      por el organizador. Solo en el Aniversario; no suma puntos ni apunta a ninguna ficha.
--
-- No cambia ninguna fila: las columnas nuevas quedan vacías.
--
-- RLS y permisos: no cambian, las columnas heredan los de su tabla. Las inscripciones siguen
-- siendo privadas (029) y los americanos se leen con la clave pública y los escribe solo la
-- service role (035).
--
-- Requiere la 035. Se corre después, a mano, en el SQL Editor de Supabase. Idempotente: se
-- puede correr más de una vez. Sin ella el sitio y el panel siguen andando igual; lo único que
-- no se puede es confirmar inscripciones de un americano y guardar el ganador del Aniversario,
-- y el panel lo avisa.
--
-- Verificación para correr después (tiene que devolver una fila: 3, 3, 2, false, false):
--   select
--     (select count(*) from information_schema.columns
--       where table_schema = 'public'
--         and ((table_name = 'circuito_registration_categories'
--                 and column_name in ('player_id', 'player_2_id'))
--              or (table_name = 'circuito_americanos' and column_name = 'winner_team')))
--       as columnas,
--     (select count(*) from pg_constraint
--       where conname in ('circuito_registration_categories_players_americano',
--                         'circuito_registration_categories_players_pair',
--                         'circuito_americanos_winner_team')) as reglas,
--     (select count(*) from pg_indexes
--       where schemaname = 'public'
--         and indexname in ('circuito_registration_categories_player_idx',
--                           'circuito_registration_categories_player_2_idx')) as indices,
--     has_table_privilege('anon', 'public.circuito_registration_categories', 'select')
--       as anon_lee_inscripciones,
--     has_table_privilege('anon', 'public.circuito_americanos', 'update') as anon_escribe;
-- ============================================================

begin;

-- 1. Fichas de una inscripción confirmada a un americano. Sin cascade: una ficha con
--    inscripciones no se puede borrar, igual que una con resultados.
alter table public.circuito_registration_categories
  add column if not exists player_id uuid references public.players(id);
alter table public.circuito_registration_categories
  add column if not exists player_2_id uuid references public.players(id);

create index if not exists circuito_registration_categories_player_idx
  on public.circuito_registration_categories (player_id);
create index if not exists circuito_registration_categories_player_2_idx
  on public.circuito_registration_categories (player_2_id);

-- 2. Equipo ganador del Aniversario
alter table public.circuito_americanos
  add column if not exists winner_team text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'circuito_registration_categories_players_americano') then
    alter table public.circuito_registration_categories
      add constraint circuito_registration_categories_players_americano
      check (americano_category_id is not null or num_nonnulls(player_id, player_2_id) = 0);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'circuito_registration_categories_players_pair') then
    alter table public.circuito_registration_categories
      add constraint circuito_registration_categories_players_pair
      check (player_2_id is null or (player_id is not null and player_id <> player_2_id));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'circuito_americanos_winner_team') then
    alter table public.circuito_americanos
      add constraint circuito_americanos_winner_team
      check (winner_team is null or (kind = 'aniversario' and char_length(btrim(winner_team)) between 1 and 80));
  end if;
end $$;

commit;
