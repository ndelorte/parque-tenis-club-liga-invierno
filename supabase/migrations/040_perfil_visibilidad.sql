-- ============================================================
-- Perfil de jugador: qué muestra cada uno (D9).
--
-- Qué hace:
--   Crea player_profile_visibility, una fila por jugador que oculta algo de su perfil público:
--     - show_record: el récord (total, single y dobles).
--     - show_titles: los títulos y finales, o la mejor ronda si no tiene.
--   Sin fila se ve todo. Nombre, categorías, puesto en el Ranking, cara a cara e historial son
--   públicos siempre y no tienen columna.
--
-- Queda vacía. Hasta que existan las cuentas de jugador, el club oculta a pedido con el SQL de
-- product/operacion.md, "Perfil de jugador".
--
-- RLS: de lectura pública (la página lee con la clave pública; no hay ningún dato personal) y sin
-- policies de escritura: escribe solo la service role.
--
-- Requiere la tabla players. Se corre después de la 039, a mano, en el SQL Editor de Supabase.
-- Idempotente: se puede correr más de una vez. Sin ella el sitio anda igual y se ve todo.
--
-- Verificación para correr después (tiene que devolver una fila: true, 1, true, false, false,
-- true, 0):
--   select
--     (select relrowsecurity from pg_class
--       where oid = 'public.player_profile_visibility'::regclass) as rls,
--     (select count(*) from pg_policies
--       where schemaname = 'public' and tablename = 'player_profile_visibility') as policies,
--     has_table_privilege('anon', 'public.player_profile_visibility', 'select') as anon_lee,
--     has_table_privilege('anon', 'public.player_profile_visibility', 'insert') as anon_escribe,
--     has_table_privilege('authenticated', 'public.player_profile_visibility', 'update') as cuenta_escribe,
--     has_table_privilege('service_role', 'public.player_profile_visibility', 'update') as servidor_escribe,
--     (select count(*) from public.player_profile_visibility) as ocultos;
-- El último número es 0 recién aplicada; después, cuántos jugadores tienen algo guardado.
-- ============================================================

begin;

create table if not exists public.player_profile_visibility (
  player_id    uuid         primary key references public.players (id) on delete cascade,
  show_record  boolean      not null default true,
  show_titles  boolean      not null default true,
  updated_at   timestamptz  not null default now()
);

alter table public.player_profile_visibility enable row level security;

revoke all on table public.player_profile_visibility from public, anon, authenticated;
grant select on table public.player_profile_visibility to anon, authenticated;
grant select, insert, update, delete on table public.player_profile_visibility to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'player_profile_visibility'
      and policyname = 'public_select_player_profile_visibility'
  ) then
    create policy "public_select_player_profile_visibility"
      on public.player_profile_visibility for select using (true);
  end if;
end $$;

commit;
