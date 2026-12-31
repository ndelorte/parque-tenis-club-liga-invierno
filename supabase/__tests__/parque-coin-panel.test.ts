import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

// Migración 039: arranque de Parque Coin, canje repetido y marca de W.O. de Interparque. Acá no
// hay Postgres: se lee el SQL.

const read = (file: string) =>
  readFileSync(path.resolve(__dirname, `../migrations/${file}`), "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " ")
const old = read("038_parque_coin.sql")
const sql = read("039_parque_coin_panel.sql")
const redeem = (source: string) => {
  const from = source.indexOf("create or replace function public.parque_coin_redeem(")
  expect(from).toBeGreaterThan(-1)
  return source.slice(from, source.indexOf("$$;", from))
}

it("la marca de W.O. empieza apagada en todos los partidos ya cargados", () => {
  expect(sql).toContain("alter table public.interparque_matches add column if not exists is_walkover boolean not null default false;")
})

it("una ficha por edición: índice único parcial, que se omite con un aviso si ya hay repetidas", () => {
  expect(sql).toContain(
    "if exists ( select 1 from public.interparque_players where player_id is not null group by edition_id, player_id having count(*) > 1 ) then raise notice 'OMITIDO interparque_players_edition_player_uidx:",
  )
  expect(sql).toContain(
    "else create unique index if not exists interparque_players_edition_player_uidx on public.interparque_players (edition_id, player_id) where player_id is not null; end if;",
  )
})

describe("arranque", () => {
  it("tiene una sola fila posible, con cuándo y quién", () => {
    expect(sql).toContain("only_row boolean primary key default true check (only_row)")
    expect(sql).toContain("started_at timestamptz not null default now()")
    expect(sql).toContain("started_by text not null")
  })

  it("no se edita, no se borra y no la ve nadie más que el servidor", () => {
    expect(sql).toContain(
      "before update or delete or truncate on public.parque_coin_start for each statement execute function public.parque_coin_append_only()",
    )
    expect(sql).toContain("alter table public.parque_coin_start enable row level security")
    expect(sql).toContain("revoke all on table public.parque_coin_start from public, anon, authenticated, service_role")
    expect(sql).not.toMatch(/create policy/i)
    expect(sql.match(/grant [^;]*;/g)).toEqual([
      "grant select, insert on table public.parque_coin_start to service_role;",
      "grant execute on function public.parque_coin_redeem(uuid, integer, text, text, text, integer, integer, date) to service_role;",
    ])
  })
})

describe("canje", () => {
  const body = redeem(sql)

  it("fuera del pedido repetido, es la función de la 038", () => {
    // Lo que va entre los bloqueos y la comprobación del saldo es lo único que cambia.
    const around = (source: string) => {
      const locks = "order by id for update;"
      const check = "if (select count(*) from public.parque_coin_movements"
      const text = redeem(source).replace(" v_amount integer;", "")
      return [text.slice(0, text.indexOf(locks)), text.slice(text.indexOf(check))]
    }
    expect(around(sql)).toEqual(around(old))
    expect(body).toContain("security definer set search_path = ''")
    expect(sql).toMatch(/revoke all on function public\.parque_coin_redeem\([^)]*\) from public, anon, authenticated;/)
  })

  it("repetir un pedido anulado o con otra cantidad da su propio error, después de bloquear al jugador", () => {
    const steps = ["for update", "v_player_ids) order by id for update", "reverses_id = v_id", "'PC003'", "v_amount <> -p_coins", "'PC004'", "return v_id", "'PC001'"]
    const at = steps.map((step) => body.indexOf(step))
    expect(at.every((i) => i > -1)).toBe(true)
    expect(at).toEqual(at.toSorted((a, b) => a - b))
  })
})

it("pide la 038, se puede correr dos veces, en una transacción, y no cambia ninguna fila", () => {
  expect(sql.trim()).toMatch(/^begin;.*commit;$/)
  expect(sql).toMatch(/to_regclass\('public\.parque_coin_movements'\) is null then raise exception/)
  expect(sql).not.toMatch(/create table (?!if not exists)/)
  expect(sql).not.toMatch(/add column (?!if not exists)/)
  expect(sql.match(/create trigger/g)).toHaveLength(sql.match(/drop trigger if exists/g)!.length)
  expect(sql).not.toMatch(/insert into public\.(?!parque_coin_movements)/)
  expect(sql).not.toMatch(/\b(update|delete from)\s+public\./i)
  expect(sql).not.toMatch(/drop (table|column|policy|constraint|function)/i)
})
