-- ============================================================
-- Circuito del Parque: sedes y sede de cada partido (H1 a H3, temporada 2027).
--
-- Qué hace:
--   1. Crea circuito_venues, la lista de sedes: nombre, dirección y link al mapa. Carga
--      Parque Tenis (la sede por defecto) y Ducilo; si ya están, no las pisa.
--   2. Agrega venue_id a circuito_matches (torneos mensuales) y a mid_master_matches
--      (Mid Master y Final Master). Vacío = Parque Tenis: así quedan todos los partidos
--      que ya existen, jugados o no.
--
-- No toca días, horas, resultados, cuadros ni puntos.
--
-- Para agregar una sede (no hay pantalla), en el SQL Editor:
--   insert into public.circuito_venues (id, name, address, map_url, display_order)
--   values ('nombre-corto', 'Nombre', 'Dirección, Localidad', 'https://...', 3);
-- El id no se cambia después: es lo que guardan los partidos. El nombre, la dirección y
-- el mapa de Parque Tenis salen del código (lib/circuito/venues.ts), no de su fila.
--
-- RLS: de lectura pública (son direcciones para mostrar) y sin policies de escritura:
-- escribe solo la service role.
--
-- Requiere las tablas circuito_* y mid_master_*. Idempotente: se puede correr más de una
-- vez. Se corre a mano en el SQL Editor de Supabase. Sin ella el sitio y el panel siguen
-- andando: se cargan día y hora, y el panel avisa que falta para elegir la sede.
--
-- Verificación para correr después (tiene que devolver una fila: 2, true, 1, true,
-- false, 2, 0):
--   select
--     (select count(*) from public.circuito_venues where id in ('parque-tenis', 'ducilo')) as sedes,
--     (select relrowsecurity from pg_class where oid = 'public.circuito_venues'::regclass) as rls,
--     (select count(*) from pg_policies
--       where schemaname = 'public' and tablename = 'circuito_venues') as policies,
--     has_table_privilege('anon', 'public.circuito_venues', 'select') as anon_lee,
--     has_table_privilege('anon', 'public.circuito_venues', 'insert') as anon_escribe,
--     (select count(*) from information_schema.columns
--       where table_schema = 'public' and column_name = 'venue_id'
--         and table_name in ('circuito_matches', 'mid_master_matches')) as columnas,
--     (select count(*) from public.circuito_matches where venue_id is not null)
--       + (select count(*) from public.mid_master_matches where venue_id is not null) as con_sede;
-- El último número es 0 recién aplicada; después, cuántos partidos tienen otra sede.
-- ============================================================

begin;

create table if not exists public.circuito_venues (
  id             text        primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name           text        not null check (btrim(name) <> ''),
  address        text        not null check (btrim(address) <> ''),
  map_url        text        not null check (map_url ~ '^https://'),
  display_order  integer     not null default 0,
  created_at     timestamptz not null default now()
);

alter table public.circuito_venues enable row level security;

revoke all on table public.circuito_venues from public, anon, authenticated;
grant select on table public.circuito_venues to anon, authenticated;
grant select, insert, update, delete on table public.circuito_venues to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'circuito_venues'
      and policyname = 'public_select_circuito_venues'
  ) then
    create policy "public_select_circuito_venues"
      on public.circuito_venues for select using (true);
  end if;
end $$;

insert into public.circuito_venues (id, name, address, map_url, display_order) values
  ('parque-tenis', 'Parque Tenis', 'Primera junta 726, Quilmes, Buenos Aires', 'https://maps.google.com/?cid=5082199979868569994', 1),
  ('ducilo', 'Ducilo', 'Calle 151 esquina 5, Berazategui', 'https://share.google/QLW68NQqXVd27UCn6', 2)
on conflict (id) do nothing;

alter table public.circuito_matches
  add column if not exists venue_id text references public.circuito_venues(id);
alter table public.mid_master_matches
  add column if not exists venue_id text references public.circuito_venues(id);

commit;
