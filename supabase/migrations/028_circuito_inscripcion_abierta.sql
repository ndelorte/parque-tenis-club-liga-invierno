-- ============================================================
-- Circuito del Parque: inscripción abierta por torneo mensual (temporada 2027).
--
-- Qué hace:
--   - circuito_editions.registration_open: true si el torneo tiene la
--     inscripción abierta. Solo decide si la web lo anuncia; la inscripción
--     online (D45) va aparte y no se crea acá.
--
-- No tiene relación con tournaments.registration_open (Liga, migración 013).
--
-- Sin policies ni grants nuevos (la escritura sigue siendo solo con service
-- role, ver 010 y 017).
--
-- Idempotente: se puede correr más de una vez. Se corre a mano en el SQL
-- Editor de Supabase. Sin ella el sitio sigue andando igual: todos los torneos
-- figuran con la inscripción cerrada.
--
-- Verificación para correr después (tiene que devolver una fila:
-- boolean, NO, false):
--   select data_type, is_nullable, column_default
--     from information_schema.columns
--    where table_schema = 'public' and table_name = 'circuito_editions'
--      and column_name = 'registration_open';
-- ============================================================

alter table public.circuito_editions
  add column if not exists registration_open boolean not null default false;
