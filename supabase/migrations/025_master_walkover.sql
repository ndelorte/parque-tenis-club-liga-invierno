-- ============================================================
-- Mid Master y Final Master: marca de WO (decisión D37).
--
-- Qué hace:
--   - mid_master_matches.is_walkover: true si el rival no se presentó. El WO
--     conserva score (6-0 6-0 / 0-6 0-6), ganador y status = 'played': no
--     cambia tablas de posiciones ni clasificados.
--
-- Las tablas mid_master_* ya existen en producción (no tienen migración de
-- creación en el repo): acá solo se agrega la columna. Sin policies ni grants
-- nuevos (la escritura sigue siendo solo con service role, ver 017).
--
-- Idempotente: se puede correr más de una vez. Se corre a mano en el SQL
-- Editor de Supabase. Sin ella el sitio sigue andando igual; solo no se puede
-- guardar un WO.
--
-- Verificación para correr después (tiene que devolver una fila:
-- boolean, NO, false):
--   select data_type, is_nullable, column_default
--     from information_schema.columns
--    where table_schema = 'public' and table_name = 'mid_master_matches'
--      and column_name = 'is_walkover';
-- ============================================================

alter table public.mid_master_matches
  add column if not exists is_walkover boolean not null default false;
