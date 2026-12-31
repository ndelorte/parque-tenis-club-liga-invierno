-- ============================================================
-- Circuito del Parque: americanos (D49, temporada 2027).
--
-- Qué hace:
--   1. circuito_americanos: cada fecha, con su modalidad, si suma puntos, su estado y los
--      mismos ajustes de inscripción que las ediciones mensuales. Estados: 'upcoming'
--      (próximo; con registration_open, inscripción abierta) y 'finished' (terminado, con
--      los resultados publicados).
--   2. circuito_americano_categories: las categorías de cada uno. category_slug es el de la
--      categoría en el Ranking y en la Carrera.
--   3. circuito_americano_results: el escalón final de cada jugador, sin partidos. Una fila
--      por jugador; en dobles y mixto las dos filas de la pareja comparten pair_id y
--      pair_order dice cuál se nombra primero. Los puntos los calcula el código
--      (lib/circuito/americanos.ts): no se guardan acá ni en circuito_ranking_points.
--   4. Inscripción: circuito_registrations y circuito_registration_categories pueden ser de
--      una edición mensual o de un americano, exactamente uno de los dos. Las inscripciones
--      que ya hay no cambian. Que la categoría sea del mismo americano que el envío lo
--      valida el servidor, igual que con las ediciones.
--
-- No crea ningún americano: el calendario 2027 está en el código y se cargan desde el panel.
--
-- RLS: las tres tablas nuevas tienen RLS y ninguna policy de escritura: escribe solo la
-- service role. Con la clave pública se leen los americanos, sus categorías y los resultados
-- de los terminados; los que se están cargando, no. Las inscripciones siguen siendo privadas.
--
-- Requiere las tablas circuito_* y la 029. Se corre después de la 034, a mano, en el SQL
-- Editor de Supabase. Idempotente: se puede correr más de una vez. Sin ella el sitio y el
-- panel siguen andando igual: no hay americanos y los rankings salen como antes.
--
-- Verificación para correr después (tiene que devolver una fila: 3, 3, 0, true, false,
-- false, 2, 0):
--   select
--     (select count(*) from pg_class
--       where relnamespace = 'public'::regnamespace and relrowsecurity
--         and relname in ('circuito_americanos', 'circuito_americano_categories',
--                         'circuito_americano_results')) as tablas_con_rls,
--     (select count(*) from pg_policies
--       where schemaname = 'public' and cmd = 'SELECT'
--         and tablename like 'circuito_americano%') as policies_de_lectura,
--     (select count(*) from pg_policies
--       where schemaname = 'public' and cmd <> 'SELECT'
--         and tablename like 'circuito_americano%') as policies_de_escritura,
--     has_table_privilege('anon', 'public.circuito_americano_results', 'select') as anon_lee,
--     has_table_privilege('anon', 'public.circuito_americano_results', 'insert') as anon_escribe,
--     has_table_privilege('anon', 'public.circuito_registrations', 'select') as anon_lee_inscripciones,
--     (select count(*) from pg_constraint
--       where conname in ('circuito_registrations_one_event',
--                         'circuito_registration_categories_one_category')) as vinculos,
--     (select count(*) from public.circuito_registrations where americano_id is not null)
--       as inscripciones_a_americanos;
-- El último número es 0 recién aplicada; después, cuántas inscripciones son de americanos.
-- ============================================================

begin;

-- 1. Americanos
create table if not exists public.circuito_americanos (
  id                      uuid        primary key default gen_random_uuid(),
  date                    date        not null check (date >= '2027-01-01'),
  kind                    text        not null check (kind in ('single', 'doble', 'mixto', 'aniversario')),
  awards_points           boolean     not null,
  status                  text        not null default 'upcoming' check (status in ('upcoming', 'finished')),
  registration_open       boolean     not null default false,
  registration_closes_on  date,
  created_at              timestamptz not null default now(),
  unique (date, kind),
  constraint circuito_americanos_aniversario_no_suma check (kind <> 'aniversario' or not awards_points)
);

-- 2. Categorías de cada uno
create table if not exists public.circuito_americano_categories (
  id             uuid        primary key default gen_random_uuid(),
  americano_id   uuid        not null references public.circuito_americanos(id) on delete cascade,
  category_slug  text        not null check (char_length(category_slug) between 1 and 100),
  created_at     timestamptz not null default now(),
  unique (americano_id, category_slug)
);

-- 3. Resultados. Sin cascade: una categoría con resultados no se puede borrar.
create table if not exists public.circuito_americano_results (
  id           uuid        primary key default gen_random_uuid(),
  category_id  uuid        not null references public.circuito_americano_categories(id),
  player_id    uuid        not null references public.players(id),
  step         text        not null check (step in
                 ('champion', 'runner_up', 'semifinal', 'quarterfinal', 'round_of_16', 'participant')),
  pair_id      uuid,
  pair_order   smallint    check (pair_order in (1, 2)),
  created_at   timestamptz not null default now(),
  unique (category_id, player_id),
  unique (category_id, pair_id, pair_order),
  constraint circuito_americano_results_pair check ((pair_id is null) = (pair_order is null))
);

create index if not exists circuito_americano_results_player_idx
  on public.circuito_americano_results (player_id);

-- 4. RLS: lectura pública, escritura solo de la service role
alter table public.circuito_americanos            enable row level security;
alter table public.circuito_americano_categories  enable row level security;
alter table public.circuito_americano_results     enable row level security;

revoke all on table public.circuito_americanos            from public, anon, authenticated;
revoke all on table public.circuito_americano_categories  from public, anon, authenticated;
revoke all on table public.circuito_americano_results     from public, anon, authenticated;
grant select on table public.circuito_americanos            to anon, authenticated;
grant select on table public.circuito_americano_categories  to anon, authenticated;
grant select on table public.circuito_americano_results     to anon, authenticated;
grant select, insert, update, delete on table public.circuito_americanos            to service_role;
grant select, insert, update, delete on table public.circuito_americano_categories  to service_role;
grant select, insert, update, delete on table public.circuito_americano_results     to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'circuito_americanos'
      and policyname = 'public_select_circuito_americanos'
  ) then
    create policy "public_select_circuito_americanos"
      on public.circuito_americanos for select using (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'circuito_americano_categories'
      and policyname = 'public_select_circuito_americano_categories'
  ) then
    create policy "public_select_circuito_americano_categories"
      on public.circuito_americano_categories for select using (true);
  end if;

  -- Los resultados se leen recién con el americano terminado.
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'circuito_americano_results'
      and policyname = 'public_select_circuito_americano_results'
  ) then
    create policy "public_select_circuito_americano_results"
      on public.circuito_americano_results for select using (
        exists (
          select 1
          from public.circuito_americano_categories c
          join public.circuito_americanos a on a.id = c.americano_id
          where c.id = circuito_americano_results.category_id and a.status = 'finished'
        )
      );
  end if;
end $$;

-- 5. Inscripción a una edición mensual o a un americano
alter table public.circuito_registrations
  add column if not exists americano_id uuid references public.circuito_americanos(id) on delete cascade;
alter table public.circuito_registrations
  alter column edition_id drop not null;

-- Sin cascade: una categoría con inscripciones no se puede borrar.
alter table public.circuito_registration_categories
  add column if not exists americano_category_id uuid references public.circuito_americano_categories(id);
alter table public.circuito_registration_categories
  alter column category_id drop not null;

create index if not exists circuito_registrations_americano_idx
  on public.circuito_registrations (americano_id, created_at);
create index if not exists circuito_registration_categories_americano_idx
  on public.circuito_registration_categories (americano_category_id, status);
create unique index if not exists circuito_registration_categories_americano_unique
  on public.circuito_registration_categories (registration_id, americano_category_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'circuito_registrations_one_event') then
    alter table public.circuito_registrations
      add constraint circuito_registrations_one_event check (num_nonnulls(edition_id, americano_id) = 1);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'circuito_registration_categories_one_category') then
    alter table public.circuito_registration_categories
      add constraint circuito_registration_categories_one_category
      check (num_nonnulls(category_id, americano_category_id) = 1);
  end if;
end $$;

commit;
