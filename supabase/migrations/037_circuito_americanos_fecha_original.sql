-- ============================================================
-- Circuito del Parque: de qué fecha del calendario viene cada americano (A1).
--
-- Qué hace:
--   1. circuito_americanos.calendar_date: la fecha que tenía en el calendario 2027. No cambia
--      al mover el americano: así la fecha original deja de figurar como "sin crear" y el total
--      de fechas sigue igual. null: no es del calendario.
--   2. Un índice único: dos americanos no pueden ser el mismo del calendario (fecha original y
--      modalidad). Los que no son del calendario no entran.
--   3. Completa la columna de los ya creados, solo si su fecha y su modalidad son las de uno del
--      calendario que nadie ocupa. Los demás quedan en null: de uno que se movió antes de correr
--      esto no se puede saber de dónde venía (operacion.md dice cómo arreglarlo desde el panel).
--
-- El calendario está en lib/circuito/calendar2027.ts; la lista de abajo es una copia para este
-- único paso.
--
-- RLS y permisos: no cambian, la columna hereda los de su tabla: se lee con la clave pública y
-- la escribe solo la service role (035).
--
-- Requiere la 035. Se corre después de la 036, a mano, en el SQL Editor de Supabase. Idempotente:
-- se puede correr más de una vez. Sin ella el sitio y el panel siguen andando igual; al mover un
-- americano del calendario, su fecha original vuelve a figurar sin crear.
--
-- Verificación para correr después (tiene que devolver una fila: 1, 1, 0, false):
--   select
--     (select count(*) from information_schema.columns
--       where table_schema = 'public' and table_name = 'circuito_americanos'
--         and column_name = 'calendar_date') as columna,
--     (select count(*) from pg_indexes
--       where schemaname = 'public' and indexname = 'circuito_americanos_calendar_unique') as indice,
--     (select count(*) from public.circuito_americanos a
--       where a.calendar_date is null
--         and (a.date, a.kind) in (
--           ('2027-03-24', 'doble'), ('2027-03-26', 'single'), ('2027-04-02', 'mixto'),
--           ('2027-05-25', 'doble'), ('2027-06-20', 'single'), ('2027-07-09', 'mixto'),
--           ('2027-08-16', 'doble'), ('2027-10-03', 'aniversario'), ('2027-10-11', 'single'),
--           ('2027-11-20', 'mixto'))
--         and not exists (select 1 from public.circuito_americanos o
--                          where o.kind = a.kind and o.calendar_date = a.date)) as sin_completar,
--     has_table_privilege('anon', 'public.circuito_americanos', 'update') as anon_escribe;
-- ============================================================

begin;

-- 1. Fecha original en el calendario
alter table public.circuito_americanos
  add column if not exists calendar_date date;

-- 2. Uno solo por fecha del calendario y modalidad (los null no chocan entre sí)
create unique index if not exists circuito_americanos_calendar_unique
  on public.circuito_americanos (calendar_date, kind);

-- 3. Los ya creados que están en su fecha del calendario
update public.circuito_americanos a
   set calendar_date = a.date
  from (values
    (date '2027-03-24', 'doble'),
    (date '2027-03-26', 'single'),
    (date '2027-04-02', 'mixto'),
    (date '2027-05-25', 'doble'),
    (date '2027-06-20', 'single'),
    (date '2027-07-09', 'mixto'),
    (date '2027-08-16', 'doble'),
    (date '2027-10-03', 'aniversario'),
    (date '2027-10-11', 'single'),
    (date '2027-11-20', 'mixto')
  ) as c(date, kind)
 where a.calendar_date is null
   and a.date = c.date
   and a.kind = c.kind
   and not exists (
     select 1 from public.circuito_americanos o
      where o.kind = c.kind and o.calendar_date = c.date
   );

commit;
