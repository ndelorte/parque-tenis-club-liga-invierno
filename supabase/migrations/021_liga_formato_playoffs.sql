-- ============================================================
-- Liga: formato de la fase final elegible por categoría y partidos por puesto.
--
-- 1. rounds.phase acepta 'placement': rondas de partidos por puesto entre los
--    equipos que no entran al cuadro (5.º-6.º, 7.º-8.º, o un triangular).
--    No suman a la tabla: standings solo lee la fase 'regular'.
-- 2. categories.playoff_format: desde qué ronda arranca la fase final.
--    null = comportamiento histórico (cuartos con 5 o 6 equipos).
-- 3. categories.placement_mode: si los equipos de afuera son impares, 'pairs'
--    deja al último sin partido y 'triangular' hace jugar a los últimos tres.
--
-- Idempotente. Se corre a mano en el SQL editor de Supabase.
-- ============================================================

alter table public.rounds drop constraint if exists rounds_phase_check;
alter table public.rounds
  add constraint rounds_phase_check
  check (phase in ('regular', 'quarterfinal', 'semifinal', 'final', 'third_place', 'placement'));

alter table public.categories
  add column if not exists playoff_format text
    check (playoff_format in ('final', 'semifinal', 'quarterfinal_5', 'quarterfinal_6', 'quarterfinal_8')),
  add column if not exists placement_mode text not null default 'pairs'
    check (placement_mode in ('pairs', 'triangular'));
