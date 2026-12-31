-- ============================================================
-- Parque Coin: arranque, canje repetido y marca de W.O. de Interparque (M11, M13, ADR-010).
--
-- Qué hace:
--   1. interparque_matches.is_walkover: el partido se ganó por W.O. (no da monedas). Los que ya
--      están cargados quedan en false: del marcador 6-0 6-0 no se puede deducir (OQ-56). Se marca
--      desde el panel de Interparque.
--   2. parque_coin_start: si Parque Coin ya empezó, desde cuándo y quién lo decidió. Tiene una
--      sola fila posible y no se edita ni se borra: empezar no se puede deshacer. Mientras está
--      vacía no se acredita nada. Queda vacía: la escribe el botón "Empezar a acreditar" del panel.
--   3. Reemplaza parque_coin_redeem (038). Cambia solo qué pasa al repetir un pedido de canje:
--      - el mismo pedido y la misma cantidad: un solo canje, como antes;
--      - si ese canje ya se anuló, error PC003 (antes devolvía el anulado como si estuviera hecho);
--      - si era por otra cantidad, error PC004.
--      Los bloqueos, las comprobaciones, el dueño, los permisos y el search_path son los de la 038.
--   4. Índice único en interparque_players (edition_id, player_id): una ficha del club es la de un
--      solo jugador por edición. Si ya hay repetidas, se omite con un NOTICE y el resto sigue:
--      corregirlas desde el panel y volver a correr la 039.
--
-- RLS: activada en parque_coin_start y sin ninguna policy. anon y authenticated no tienen ningún
-- permiso; la service role puede leer y agregar. is_walkover hereda los permisos de su tabla: se
-- lee con la clave pública y la escribe solo la service role.
--
-- Requiere la 038. Se corre después de ella, a mano, en el SQL Editor de Supabase. Idempotente: se
-- puede correr más de una vez. Sin ella el sitio y el panel siguen andando igual; no se puede
-- empezar a acreditar ni guardar la marca de W.O.
--
-- OJO: si después de esta se vuelve a correr la 038, vuelve la función vieja. Hay que correr otra
-- vez la 039.
--
-- Verificación para correr después (tiene que devolver una fila: 1, true, 0, 1, false, false,
-- true, false, true, false, true, 1, 0):
--   select
--     (select count(*) from information_schema.columns
--       where table_schema = 'public' and table_name = 'interparque_matches'
--         and column_name = 'is_walkover' and is_nullable = 'NO') as columna_wo,
--     (select relrowsecurity from pg_class
--       where oid = 'public.parque_coin_start'::regclass) as rls,
--     (select count(*) from pg_policies
--       where schemaname = 'public' and tablename = 'parque_coin_start') as policies,
--     (select count(*) from pg_trigger
--       where not tgisinternal and tgenabled = 'O'
--         and tgrelid = 'public.parque_coin_start'::regclass) as disparador,
--     has_table_privilege('anon', 'public.parque_coin_start', 'select') as anon_lee,
--     has_table_privilege('authenticated', 'public.parque_coin_start', 'select') as cuenta_lee,
--     has_table_privilege('service_role', 'public.parque_coin_start', 'insert') as servidor_agrega,
--     has_table_privilege('service_role', 'public.parque_coin_start', 'update') as servidor_edita,
--     (select prosrc like '%PC003%' from pg_proc
--       where oid = 'public.parque_coin_redeem(uuid, integer, text, text, text, integer, integer, date)'::regprocedure) as canje_nuevo,
--     has_function_privilege('authenticated',
--       'public.parque_coin_redeem(uuid, integer, text, text, text, integer, integer, date)',
--       'execute') as cuenta_canjea,
--     has_function_privilege('service_role',
--       'public.parque_coin_redeem(uuid, integer, text, text, text, integer, integer, date)',
--       'execute') as servidor_canjea,
--     (select count(*) from pg_indexes
--       where schemaname = 'public'
--         and indexname = 'interparque_players_edition_player_uidx') as ficha_unica,
--     (select count(*) from public.parque_coin_start) as empezo;
-- El último número es 0 hasta que se toca "Empezar a acreditar" en el panel; después, 1.
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.parque_coin_movements') is null then
    raise exception 'Falta correr antes la migración 038 (Parque Coin).';
  end if;
end $$;

-- 1. Marca de W.O. de Interparque
alter table public.interparque_matches
  add column if not exists is_walkover boolean not null default false;

-- 2. Arranque: una sola fila posible, que no se edita ni se borra
create table if not exists public.parque_coin_start (
  only_row    boolean      primary key default true check (only_row),
  started_at  timestamptz  not null default now(),
  started_by  text         not null
);

drop trigger if exists parque_coin_start_append_only on public.parque_coin_start;
create trigger parque_coin_start_append_only
  before update or delete or truncate on public.parque_coin_start
  for each statement execute function public.parque_coin_append_only();

alter table public.parque_coin_start enable row level security;
revoke all on table public.parque_coin_start from public, anon, authenticated, service_role;
grant select, insert on table public.parque_coin_start to service_role;

-- 3. Canje: lo mismo que en la 038, salvo el pedido repetido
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
  v_amount      integer;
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

  -- El mismo pedido repetido es un solo canje, salvo que se haya anulado o sea por otra cantidad.
  select id, amount into v_id, v_amount
    from public.parque_coin_movements
   where player_id = any (v_player_ids) and reason = 'redemption' and reference = p_reference
   order by id
   limit 1;
  if found then
    if exists (select 1 from public.parque_coin_movements where reverses_id = v_id) then
      raise exception 'Ese canje ya se anuló.' using errcode = 'PC003';
    end if;
    if v_amount <> -p_coins then
      raise exception 'Ese pedido ya se canjeó por otra cantidad.' using errcode = 'PC004';
    end if;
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

revoke all on function public.parque_coin_redeem(uuid, integer, text, text, text, integer, integer, date)
  from public, anon, authenticated;
grant execute on function public.parque_coin_redeem(uuid, integer, text, text, text, integer, integer, date)
  to service_role;

-- 4. Una ficha por edición de Interparque (player_id lo crea la 024, que la 038 exige)
-- Detectar repetidas:
--   select edition_id, player_id, count(*) from public.interparque_players
--   where player_id is not null group by 1, 2 having count(*) > 1;
do $$
begin
  if exists (
    select 1 from public.interparque_players
    where player_id is not null
    group by edition_id, player_id having count(*) > 1
  ) then
    raise notice 'OMITIDO interparque_players_edition_player_uidx: hay fichas repetidas en una edición (edition_id, player_id).';
  else
    create unique index if not exists interparque_players_edition_player_uidx
      on public.interparque_players (edition_id, player_id)
      where player_id is not null;
  end if;
end $$;

commit;
