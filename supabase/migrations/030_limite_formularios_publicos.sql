-- ============================================================
-- Límite de envíos de los formularios públicos (X3, temporada 2027).
--
-- Qué hace:
--   - public_form_submissions: una fila por envío reciente de un formulario
--     público, con una huella del origen, para frenar los envíos repetidos.
--     Hoy la usa solo la inscripción online del Circuito.
--
-- Qué NO guarda: ni la dirección IP ni nada de lo escrito en el formulario.
-- origin_hash es un HMAC-SHA256 de la dirección, con una clave que solo tiene el
-- servidor. Las filas viejas se borran solas con cada envío nuevo.
--
-- RLS: activada y sin policies para anon/authenticated (mismo criterio que 029).
-- La lee y escribe solo el servidor con la service role.
--
-- Idempotente: se puede correr más de una vez. Se corre a mano en el SQL
-- Editor de Supabase. Sin ella el formulario funciona igual, pero sin límite
-- de envíos (queda solo el campo trampa).
--
-- Verificación para correr después (tiene que devolver una fila con rls = true,
-- policies = 0 y anon_lee = false):
--   select c.relname, c.relrowsecurity as rls,
--          (select count(*) from pg_policies p
--            where p.schemaname = 'public' and p.tablename = c.relname) as policies,
--          has_table_privilege('anon', c.oid, 'select') as anon_lee
--     from pg_class c
--    where c.relnamespace = 'public'::regnamespace
--      and c.relname = 'public_form_submissions';
-- ============================================================

begin;

create table if not exists public.public_form_submissions (
  id           uuid        primary key default gen_random_uuid(),
  form         text        not null check (char_length(form) between 1 and 60),
  origin_hash  text        not null check (char_length(origin_hash) = 64),
  created_at   timestamptz not null default now()
);

create index if not exists public_form_submissions_origin_idx
  on public.public_form_submissions (form, origin_hash, created_at);
create index if not exists public_form_submissions_created_idx
  on public.public_form_submissions (created_at);

alter table public.public_form_submissions enable row level security;

revoke all on table public.public_form_submissions from public, anon, authenticated;
grant select, insert, delete on table public.public_form_submissions to service_role;

commit;
