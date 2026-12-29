-- ============================================================
-- Jugadores: identidad estable (slug, fichas unidas, vínculo de Interparque).
--
-- Qué hace:
--   - players.slug: identificador legible y estable para la URL de cada
--     jugador. Único y not null. Se completa al insertar (trigger) y NO cambia
--     al editar el nombre.
--   - player_redirects: una ficha unida (lib/players/mergePlayers.ts) sigue
--     llevando a la ficha que quedó.
--   - interparque_players.player_id: vínculo con players (sin backfill).
--
-- Slugificado: se descompone el nombre en NFD con normalize() (nativo desde
-- Postgres 13) y se quitan las marcas diacríticas, así cubre cualquier tilde o
-- diéresis y la ñ -> n. Se prefirió a unaccent (extensión que habría que crear)
-- y a translate (lista fija de letras). Las letras que no se descomponen
-- (ø, ß, ł...) cuentan como separador.
--
-- IMPORTANTE: public.slugify_player_name debe dar lo mismo que
-- slugifyPlayerName de lib/players/slug.ts (casos en
-- lib/players/__tests__/slug.test.ts). Si se cambia una, cambiar la otra.
--
-- RLS: player_redirects con lectura pública y sin policies de escritura (solo
-- service role, mismo criterio que 017).
--
-- Backfill: primero las fichas activas y después las inactivas (dentro de cada
-- grupo, por created_at e id). Así una ficha repetida ya desactivada no le
-- quita el slug sin sufijo a la vigente.
--
-- Funciones: sin execute para public, anon ni authenticated (criterio de 016);
-- solo service_role. El trigger no es security definer: en un insert directo
-- llama a las otras dos como el rol que inserta, por eso service_role necesita
-- execute sobre ellas. En las altas por funciones security definer (016) corre
-- como el dueño, que ya lo tiene.
--
-- Idempotente: se puede correr más de una vez; el backfill no pisa slugs ya
-- puestos. Se corre a mano en el SQL Editor de Supabase. Sin ella el sitio
-- sigue andando igual.
--
-- Verificación para correr después (las dos tienen que dar 0):
--   select count(*) as slugs_nulos from public.players where slug is null;
--   select count(*) as slugs_duplicados from (
--     select slug from public.players group by slug having count(*) > 1
--   ) d;
-- ============================================================

begin;

-- 1. Columna e índice único
alter table public.players
  add column if not exists slug text;

create unique index if not exists players_slug_key
  on public.players (slug);

-- 2. Slugificado y siguiente libre
-- Misma regla que slugifyPlayerName (lib/players/slug.ts).
create or replace function public.slugify_player_name(p_name text)
returns text
language sql
immutable
as $$
  select coalesce(
    nullif(
      btrim(
        regexp_replace(
          lower(regexp_replace(normalize(coalesce(p_name, ''), NFD), '[\u0300-\u036f]', '', 'g')),
          '[^a-z0-9]+', '-', 'g'
        ),
        '-'
      ),
      ''
    ),
    'jugador'
  );
$$;

-- Misma regla que nextAvailableSlug (lib/players/slug.ts): base, base-2, base-3...
create or replace function public.next_player_slug(p_base text)
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  v_slug text := p_base;
  v_n    int := 1;
begin
  while exists (select 1 from public.players where slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := p_base || '-' || v_n;
  end loop;
  return v_slug;
end;
$$;

-- 3. Trigger de alta: cubre panel, inscripción de Liga (función SQL) y scripts.
-- Solo before insert: editar el nombre no cambia la URL.
create or replace function public.players_set_slug()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.slug is null then
    -- Dos altas simultáneas de homónimos no pueden elegir el mismo sufijo.
    perform pg_advisory_xact_lock(hashtext('public.players.slug'));
    new.slug := public.next_player_slug(public.slugify_player_name(new.display_name));
  end if;
  return new;
end;
$$;

revoke all on function public.slugify_player_name(text) from public, anon, authenticated;
grant execute on function public.slugify_player_name(text) to service_role;
revoke all on function public.next_player_slug(text) from public, anon, authenticated;
grant execute on function public.next_player_slug(text) to service_role;
revoke all on function public.players_set_slug() from public, anon, authenticated;
grant execute on function public.players_set_slug() to service_role;

-- Sin altas en el medio del backfill.
lock table public.players in share row exclusive mode;

create or replace trigger players_set_slug
  before insert on public.players
  for each row execute function public.players_set_slug();

-- 4. Backfill determinista (activas primero; después created_at, id) y not null
do $$
declare
  v_player record;
begin
  for v_player in
    select id, display_name from public.players where slug is null order by active desc nulls last, created_at, id
  loop
    update public.players
      set slug = public.next_player_slug(public.slugify_player_name(v_player.display_name))
      where id = v_player.id;
  end loop;
end
$$;

alter table public.players
  alter column slug set not null;

-- 5. Redirecciones de fichas unidas
-- on delete cascade: la redirección no puede impedir borrar un jugador.
create table if not exists public.player_redirects (
  old_player_id uuid        primary key references public.players(id) on delete cascade,
  new_player_id uuid        not null references public.players(id) on delete cascade,
  old_slug      text        unique,
  created_at    timestamptz not null default now(),
  check (old_player_id <> new_player_id)
);

create index if not exists player_redirects_new_player_idx
  on public.player_redirects (new_player_id);

alter table public.player_redirects enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'player_redirects'
      and policyname = 'public_select_player_redirects'
  ) then
    create policy "public_select_player_redirects"
      on public.player_redirects for select
      using (true);
  end if;
end
$$;

-- 6. Vínculo de Interparque
alter table public.interparque_players
  add column if not exists player_id uuid references public.players(id) on delete set null;

create index if not exists interparque_players_player_idx
  on public.interparque_players (player_id);

commit;

-- PostgREST: que vea ya las columnas y la tabla nuevas.
notify pgrst, 'reload schema';
