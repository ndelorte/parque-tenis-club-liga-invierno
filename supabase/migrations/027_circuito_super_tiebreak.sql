-- ============================================================
-- Circuito del Parque: marca de súper tie-break (decisión D44, temporada 2027).
--
-- Qué hace:
--   - circuito_matches.third_set_is_super_tiebreak: true si el tercer set fue
--     un súper tie-break, false si fue un set normal, null si no se sabe o no
--     hubo tercer set.
--
-- Admite null y no tiene valor por defecto a propósito: los partidos ya
-- cargados no traen el dato y no se deduce del puntaje.
--
-- Sin policies ni grants nuevos (la escritura sigue siendo solo con service
-- role, ver 010 y 017).
--
-- Idempotente: se puede correr más de una vez. Se corre a mano en el SQL
-- Editor de Supabase. Sin ella el sitio sigue andando igual: en las zonas el
-- tercer set se toma como súper tie-break, que es lo que dice el reglamento.
--
-- Verificación para correr después (tiene que devolver una fila:
-- boolean, YES, null):
--   select data_type, is_nullable, column_default
--     from information_schema.columns
--    where table_schema = 'public' and table_name = 'circuito_matches'
--      and column_name = 'third_set_is_super_tiebreak';
-- ============================================================

alter table public.circuito_matches
  add column if not exists third_set_is_super_tiebreak boolean;
