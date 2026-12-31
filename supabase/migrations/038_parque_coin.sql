-- ============================================================
-- Parque Coin: reglas con vigencia y libro de movimientos (D51 a D56, ADR-010, temporada 2027).
--
-- Qué hace:
--   1. parque_coin_rules: cuántas monedas da cada cosa y desde qué día. Carga los valores de
--      product/reglas-parque-coin.md, vigentes desde el 2027-01-01. Son los únicos: el código no
--      los repite. Cambiar un valor es sumar una fila con la fecha desde la que vale.
--   2. parque_coin_movements: el libro. Cada fila es un ingreso, un canje, un ajuste o una
--      corrección, con signo. El saldo no se guarda en ningún lado: se calcula recorriendo los
--      movimientos en orden de id (lib/parque-coin/balance.ts).
--      - Clave única por jugador + motivo + referencia + revisión: el mismo hecho no se acredita
--        dos veces. La revisión sube solo cuando un hecho se corrigió y se vuelve a acreditar.
--      - Una corrección es la inversa exacta de un movimiento, en la misma ficha, y cada uno se
--        corrige una vez.
--   3. Las dos tablas son solo-agregar: un disparador rechaza editar, borrar y vaciar, también
--      con la service role. Solo el dueño de la base puede sacar el disparador.
--   4. parque_coin_redeem: la única entrada de un canje. Bloquea al jugador, comprueba que el
--      libro sea el mismo con el que la web calculó el saldo y rechaza un canje mayor a ese
--      saldo. La cuenta no se repite acá: hay una sola, la de lib/parque-coin/balance.ts.
--
-- No acredita nada: el libro queda vacío.
--
-- RLS: activada en las dos tablas y sin ninguna policy. anon y authenticated no tienen ningún
-- permiso: el saldo es privado y, hasta que exista el vínculo entre cuenta y ficha, lo lee solo
-- el servidor. La service role puede leer y agregar; reglas nuevas, solo desde el SQL Editor.
--
-- Requiere la 024 (player_redirects: las monedas de una ficha unida a otra cuentan para la que
-- quedó). Se corre después de la 037, a mano, en el SQL Editor de Supabase. Idempotente: se puede
-- correr más de una vez. Sin ella el sitio y el panel siguen andando igual.
--
-- Verificación para correr después (tiene que devolver una fila: 2, 0, 3, 16, false, false,
-- true, false, false, true, 0):
--   select
--     (select count(*) from pg_class
--       where relnamespace = 'public'::regnamespace and relrowsecurity
--         and relname in ('parque_coin_rules', 'parque_coin_movements')) as tablas_con_rls,
--     (select count(*) from pg_policies
--       where schemaname = 'public' and tablename like 'parque_coin_%') as policies,
--     (select count(*) from pg_trigger
--       where not tgisinternal and tgenabled = 'O'
--         and tgrelid in ('public.parque_coin_rules'::regclass,
--                         'public.parque_coin_movements'::regclass)) as disparadores,
--     (select count(*) from public.parque_coin_rules
--       where valid_from = '2027-01-01') as reglas_iniciales,
--     has_table_privilege('anon', 'public.parque_coin_movements', 'select') as anon_lee,
--     has_table_privilege('authenticated', 'public.parque_coin_movements', 'select') as cuenta_lee,
--     has_table_privilege('service_role', 'public.parque_coin_movements', 'insert') as servidor_agrega,
--     has_table_privilege('service_role', 'public.parque_coin_movements', 'update') as servidor_edita,
--     has_function_privilege('authenticated',
--       'public.parque_coin_redeem(uuid, integer, text, text, text, integer, integer, date)',
--       'execute') as cuenta_canjea,
--     has_function_privilege('service_role',
--       'public.parque_coin_redeem(uuid, integer, text, text, text, integer, integer, date)',
--       'execute') as servidor_canjea,
--     (select count(*) from public.parque_coin_movements) as movimientos;
-- El último número es 0 recién aplicada; después, cuántos movimientos hay.
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.player_redirects') is null then
    raise exception 'Falta correr antes la migración 024 (player_redirects).';
  end if;
end $$;

-- 1. Reglas con vigencia
create table if not exists public.parque_coin_rules (
  id          bigint      generated always as identity primary key,
  concept     text        not null check (concept in
                ('monthly_play', 'streak_2', 'streak_3', 'streak_4', 'streak_5', 'monthly_champion',
                 'monthly_runner_up', 'monthly_repechage', 'master_play', 'master_champion',
                 'master_runner_up', 'americano_play', 'americano_champion', 'americano_runner_up',
                 'interparque_win', 'interparque_champion')),
  coins       integer     not null check (coins >= 0),
  valid_from  date        not null,
  created_at  timestamptz not null default now(),
  unique (concept, valid_from)
);

-- streak_N es lo que se suma a monthly_play en el N.º mes seguido: 2, 3, 4, 5 y 6 en total.
-- streak_5 vale también para los meses siguientes.
insert into public.parque_coin_rules (concept, coins, valid_from) values
  ('monthly_play',         2,  '2027-01-01'),
  ('streak_2',             1,  '2027-01-01'),
  ('streak_3',             2,  '2027-01-01'),
  ('streak_4',             3,  '2027-01-01'),
  ('streak_5',             4,  '2027-01-01'),
  ('monthly_champion',     25, '2027-01-01'),
  ('monthly_runner_up',    10, '2027-01-01'),
  ('monthly_repechage',    2,  '2027-01-01'),
  ('master_play',          5,  '2027-01-01'),
  ('master_champion',      50, '2027-01-01'),
  ('master_runner_up',     20, '2027-01-01'),
  ('americano_play',       2,  '2027-01-01'),
  ('americano_champion',   10, '2027-01-01'),
  ('americano_runner_up',  5,  '2027-01-01'),
  ('interparque_win',      2,  '2027-01-01'),
  ('interparque_champion', 25, '2027-01-01')
on conflict (concept, valid_from) do nothing;

-- 2. Libro de movimientos. Sin cascade: una ficha con movimientos no se puede borrar.
create table if not exists public.parque_coin_movements (
  id           bigint      generated always as identity primary key,
  player_id    uuid        not null references public.players(id),
  amount       integer     not null check (amount <> 0),
  reason       text        not null check (reason in
                 ('play', 'streak', 'podium', 'repechage', 'interparque_win', 'interparque_champion',
                  'adjustment', 'redemption', 'correction')),
  reference    text        not null check (char_length(reference) between 1 and 200),
  revision     integer     not null default 1 check (revision >= 1),
  rule_id      bigint      references public.parque_coin_rules(id),
  reverses_id  bigint      unique references public.parque_coin_movements(id),
  credited_at  timestamptz not null default now(),
  expires_on   date,
  detail       text,
  created_by   text,
  unique (player_id, reason, reference, revision),
  -- Resta un canje; suma lo ganado; un ajuste o una corrección, según el caso.
  constraint parque_coin_movements_sign check (
    case when reason in ('adjustment', 'correction') then true
         when reason = 'redemption' then amount < 0
         else amount > 0 end),
  -- Lo ganado dice con qué regla.
  constraint parque_coin_movements_rule check (
    (rule_id is not null) = (reason not in ('adjustment', 'redemption', 'correction'))),
  -- Vence todo lo que ingresa. Lo que devuelve un canje anulado conserva su vencimiento.
  constraint parque_coin_movements_expiry check (
    (expires_on is not null) = (amount > 0 and reason <> 'correction')),
  constraint parque_coin_movements_correction check (
    (reverses_id is not null) = (reason = 'correction')
    and (reverses_id is null or reference = reverses_id::text)),
  -- Los manuales dicen quién, y un ajuste también por qué.
  constraint parque_coin_movements_manual check (
    (reason not in ('adjustment', 'redemption') or created_by is not null)
    and (reason <> 'adjustment' or detail is not null))
);

-- 3. Solo-agregar
create or replace function public.parque_coin_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Parque Coin es solo-agregar: % no admite %. Se corrige sumando una fila.', tg_table_name, tg_op;
end;
$$;

-- Lo que las restricciones de una fila no pueden ver.
create or replace function public.parque_coin_check_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- parque_coin_redeem corre como el dueño, no como service_role.
  if new.reason = 'redemption' and current_user = 'service_role' then
    raise exception 'Un canje entra solo por parque_coin_redeem.';
  end if;
  if new.reason = 'correction' and not exists (
    select 1 from public.parque_coin_movements m
     where m.id = new.reverses_id and m.player_id = new.player_id
       and m.amount = -new.amount and m.reason <> 'correction'
  ) then
    raise exception 'Una corrección es la inversa exacta de un movimiento de la misma ficha que no sea otra corrección.';
  end if;
  return new;
end;
$$;

drop trigger if exists parque_coin_rules_append_only on public.parque_coin_rules;
create trigger parque_coin_rules_append_only
  before update or delete or truncate on public.parque_coin_rules
  for each statement execute function public.parque_coin_append_only();

drop trigger if exists parque_coin_movements_append_only on public.parque_coin_movements;
create trigger parque_coin_movements_append_only
  before update or delete or truncate on public.parque_coin_movements
  for each statement execute function public.parque_coin_append_only();

drop trigger if exists parque_coin_movements_check_insert on public.parque_coin_movements;
create trigger parque_coin_movements_check_insert
  before insert on public.parque_coin_movements
  for each row execute function public.parque_coin_check_insert();

-- 4. RLS y permisos: lee y agrega solo la service role
alter table public.parque_coin_rules      enable row level security;
alter table public.parque_coin_movements  enable row level security;

revoke all on table public.parque_coin_rules      from public, anon, authenticated, service_role;
revoke all on table public.parque_coin_movements  from public, anon, authenticated, service_role;
grant select on table public.parque_coin_rules              to service_role;
grant select, insert on table public.parque_coin_movements  to service_role;

-- 5. Canje. p_balance es el saldo que calculó la web; p_movements_read y p_day, con cuántos
-- movimientos y para qué día. Si algo de eso cambió, no canjea (PC001) y la web vuelve a leer.
create or replace function public.parque_coin_redeem(
  p_player_id       uuid,
  p_coins           integer,
  p_reference       text,
  p_detail          text,
  p_created_by      text,
  p_balance         integer,
  p_movements_read  integer,
  p_day             date
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_ids  uuid[];
  v_id          bigint;
begin
  if p_coins is null or p_coins <= 0 then
    raise exception 'La cantidad a canjear tiene que ser mayor a 0.';
  end if;

  -- Un canje por vez por jugador. También espera a los movimientos suyos que se están
  -- agregando: la clave foránea del libro toma la misma fila.
  perform 1 from public.players where id = p_player_id for update;
  if not found then
    raise exception 'El jugador no existe.';
  end if;
  if exists (select 1 from public.player_redirects where old_player_id = p_player_id) then
    raise exception 'La ficha fue unida a otra: el canje va en la vigente.';
  end if;
  v_player_ids := array(
    select p_player_id
    union all
    select old_player_id from public.player_redirects where new_player_id = p_player_id
  );
  -- Las fichas unidas también: una corrección se anota en la ficha del movimiento que corrige.
  perform 1 from public.players where id = any (v_player_ids) order by id for update;

  -- El mismo pedido repetido es un solo canje.
  select id into v_id
    from public.parque_coin_movements
   where player_id = any (v_player_ids) and reason = 'redemption'
     and reference = p_reference and amount = -p_coins;
  if found then
    return v_id;
  end if;

  if (select count(*) from public.parque_coin_movements where player_id = any (v_player_ids))
       is distinct from p_movements_read
     or (now() at time zone 'America/Argentina/Buenos_Aires')::date is distinct from p_day then
    raise exception 'El saldo cambió mientras se hacía el canje.' using errcode = 'PC001';
  end if;
  if p_balance is null or p_coins > p_balance then
    raise exception 'El canje es mayor al saldo disponible.' using errcode = 'PC002';
  end if;

  insert into public.parque_coin_movements (player_id, amount, reason, reference, detail, created_by)
  values (p_player_id, -p_coins, 'redemption', p_reference, p_detail, p_created_by)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.parque_coin_append_only()   from public, anon, authenticated;
revoke all on function public.parque_coin_check_insert()  from public, anon, authenticated;
revoke all on function public.parque_coin_redeem(uuid, integer, text, text, text, integer, integer, date)
  from public, anon, authenticated;
grant execute on function public.parque_coin_redeem(uuid, integer, text, text, text, integer, integer, date)
  to service_role;

commit;
