-- ============================================================
-- Liga: horario del cruce de la fase final, antes de saber los rivales.
--
-- El organizador publica el día y la hora de cuartos, semifinales, final y
-- 3.er puesto cuando todavía no se conocen los equipos. `series` exige los dos
-- equipos (home_team_id / away_team_id NOT NULL), así que NO se toca: el
-- horario se guarda por lugar del cuadro en esta tabla.
--
-- Clave del cruce: (category_id, phase, match_number)
--   quarterfinal → matchNumber de los cuartos del cuadro (1 a 4)
--   semifinal    → 1 o 2
--   final / third_place → siempre 1
-- Cuando el cruce ya tiene una serie cargada, manda la fecha de la serie y este
-- horario se ignora. Los partidos por puesto (placement) quedan fuera a propósito.
--
-- RLS: lectura pública (policy public_select_*), sin policies de escritura; escribe
-- solo el service role desde las server actions (mismo criterio que 017).
--
-- Idempotente. Se corre a mano en el SQL editor de Supabase.
-- ============================================================

create table if not exists public.playoff_slot_schedules (
  id             uuid primary key default gen_random_uuid(),
  category_id    uuid not null references public.categories(id) on delete cascade,
  phase          text not null check (phase in ('quarterfinal', 'semifinal', 'final', 'third_place')),
  match_number   integer not null check (match_number between 1 and 4),
  scheduled_date date,
  scheduled_time time,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (category_id, phase, match_number)
);

alter table public.playoff_slot_schedules enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'playoff_slot_schedules'
      and policyname = 'public_select_playoff_slot_schedules'
  ) then
    create policy "public_select_playoff_slot_schedules"
      on public.playoff_slot_schedules for select
      using (true);
  end if;
end $$;
