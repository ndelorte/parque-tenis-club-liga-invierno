-- ============================================================
-- Liga: formato de fase final "cuartos con 7 equipos" (quarterfinal_7).
--
-- El 1.º pasa directo a semifinales; cuartos 2.º-7.º, 3.º-6.º y 4.º-5.º.
-- Suma 'quarterfinal_7' al CHECK de categories.playoff_format (migración 021,
-- constraint creado inline, nombre por defecto categories_playoff_format_check).
--
-- Idempotente. Se corre a mano en el SQL editor de Supabase.
-- ============================================================

alter table public.categories drop constraint if exists categories_playoff_format_check;
alter table public.categories
  add constraint categories_playoff_format_check
  check (playoff_format in ('final', 'semifinal', 'quarterfinal_5', 'quarterfinal_6', 'quarterfinal_7', 'quarterfinal_8'));
