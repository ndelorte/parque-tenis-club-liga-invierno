-- ============================================================
-- Circuito del Parque: inscripción online (D45, temporada 2027).
--
-- Qué hace:
--   - circuito_registrations: un envío del formulario (quién y su número de
--     contacto) para una edición.
--   - circuito_registration_categories: cada categoría elegida en ese envío,
--     con el compañero si es de dobles, su estado (pendiente, confirmada o
--     rechazada) y la marca de "pagó". Un envío puede tener todas las
--     categorías que quiera, también dos de la misma modalidad.
--
-- El número de contacto es un dato privado: va acá y nunca en
-- circuito_participants ni en players, que son de lectura pública.
--
-- RLS: activada y sin policies para anon/authenticated, ni de lectura ni de
-- escritura (mismo criterio que 013). Todo pasa por el servidor con la service
-- role, también el alta pública de una inscripción pendiente. Además se quitan
-- los permisos de tabla a esos roles.
--
-- Americanos (D49): todavía no tienen tabla. edition_id es not null hasta que
-- existan; la migración que los cree decide cómo se vinculan acá.
--
-- Idempotente: se puede correr más de una vez. Se corre a mano en el SQL
-- Editor de Supabase. Sin ella el sitio sigue andando igual: no hay
-- inscripciones para leer y el alta contesta que no se pudo enviar.
--
-- Verificación para correr después (tiene que devolver dos filas, las dos con
-- rls = true, policies = 0 y anon_lee = false):
--   select c.relname, c.relrowsecurity as rls,
--          (select count(*) from pg_policies p
--            where p.schemaname = 'public' and p.tablename = c.relname) as policies,
--          has_table_privilege('anon', c.oid, 'select') as anon_lee
--     from pg_class c
--    where c.relnamespace = 'public'::regnamespace
--      and c.relname in ('circuito_registrations', 'circuito_registration_categories');
-- ============================================================

begin;

-- 1. Envíos
create table if not exists public.circuito_registrations (
  id             uuid        primary key default gen_random_uuid(),
  edition_id     uuid        not null references public.circuito_editions(id) on delete cascade,
  player_name    text        not null check (char_length(player_name) between 1 and 80),
  contact_phone  text        not null check (char_length(contact_phone) between 8 and 30),
  created_at     timestamptz not null default now()
);

create index if not exists circuito_registrations_edition_idx
  on public.circuito_registrations (edition_id, created_at);

-- 2. Categorías de cada envío
create table if not exists public.circuito_registration_categories (
  id               uuid        primary key default gen_random_uuid(),
  registration_id  uuid        not null references public.circuito_registrations(id) on delete cascade,
  category_id      uuid        not null references public.circuito_categories(id) on delete cascade,
  partner_name     text        check (partner_name is null or char_length(partner_name) between 1 and 80),
  status           text        not null default 'pending'
                               check (status in ('pending', 'confirmed', 'rejected')),
  paid             boolean     not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (registration_id, category_id)
);

create index if not exists circuito_registration_categories_category_idx
  on public.circuito_registration_categories (category_id, status);

-- 3. RLS: activada, sin policies → solo service_role
alter table public.circuito_registrations            enable row level security;
alter table public.circuito_registration_categories  enable row level security;

revoke all on table public.circuito_registrations            from public, anon, authenticated;
revoke all on table public.circuito_registration_categories  from public, anon, authenticated;
grant select, insert, update, delete on table public.circuito_registrations            to service_role;
grant select, insert, update, delete on table public.circuito_registration_categories  to service_role;

commit;
