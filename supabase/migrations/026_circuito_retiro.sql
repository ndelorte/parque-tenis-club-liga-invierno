-- ============================================================
-- Circuito del Parque: marca de retiro (decisión D44, temporada 2027).
--
-- Qué hace:
--   - circuito_matches.is_retirement: true si el partido terminó porque uno se
--     retiró. El que se retiró es el que perdió (winner_id es el rival) y score
--     guarda lo jugado, con el último set cortado (por ejemplo "6-4 2-2").
--     Conserva status = 'played'.
--   - Un partido no puede ser W.O. y retiro a la vez.
--
-- Sin policies ni grants nuevos (la escritura sigue siendo solo con service
-- role, ver 010 y 017).
--
-- Idempotente: se puede correr más de una vez. Se corre a mano en el SQL
-- Editor de Supabase. Sin ella el sitio sigue andando igual: ningún partido
-- figura como retiro.
--
-- Verificación para correr después (tiene que devolver una fila:
-- boolean, NO, false):
--   select data_type, is_nullable, column_default
--     from information_schema.columns
--    where table_schema = 'public' and table_name = 'circuito_matches'
--      and column_name = 'is_retirement';
-- ============================================================

alter table public.circuito_matches
  add column if not exists is_retirement boolean not null default false;

alter table public.circuito_matches
  drop constraint if exists circuito_matches_retirement_check;
alter table public.circuito_matches
  add constraint circuito_matches_retirement_check check (not (is_walkover and is_retirement));
