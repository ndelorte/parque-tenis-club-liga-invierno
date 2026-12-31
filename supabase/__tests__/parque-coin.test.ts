import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { COINS_FROM } from "@/lib/parque-coin/awards"
import { AWARD_REASONS, COIN_CONCEPTS, COIN_REASONS } from "@/lib/parque-coin/types"
import { RULES } from "@/lib/parque-coin/__tests__/helpers"

// Migración 038. Las policies de escritura de todas las tablas las cuida
// rls-write-policies.test.ts. Acá no hay Postgres: se lee el SQL.

const file = path.resolve(__dirname, "../migrations/038_parque_coin.sql")
const sql = readFileSync(file, "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " ")
const statement = (start: string) => {
  const from = sql.indexOf(start)
  expect(from, start).toBeGreaterThan(-1)
  return sql.slice(from, sql.indexOf(";", from))
}
const functionBody = (name: string) => {
  const from = sql.indexOf(`create or replace function public.${name}(`)
  expect(from, name).toBeGreaterThan(-1)
  return sql.slice(from, sql.indexOf("$$;", from))
}
const list = (values: readonly string[]) => values.map((v) => `'${v}'`).join(", ")

describe.each(["parque_coin_rules", "parque_coin_movements"])("%s", (table) => {
  it("RLS activada, ninguna policy y ningún permiso para la clave pública ni las cuentas", () => {
    expect(sql).toContain(`alter table public.${table} enable row level security`)
    expect(sql).toContain(`revoke all on table public.${table} from public, anon, authenticated, service_role`)
  })

  it("no se puede editar, borrar ni vaciar", () => {
    expect(sql).toContain(
      `create trigger ${table}_append_only before update or delete or truncate on public.${table} for each statement execute function public.parque_coin_append_only()`,
    )
  })
})

it("no hay policies y la service role solo lee y agrega movimientos", () => {
  expect(sql).not.toMatch(/create policy/i)
  expect(sql.match(/grant [^;]*;/g)).toEqual([
    "grant select on table public.parque_coin_rules to service_role;",
    "grant select, insert on table public.parque_coin_movements to service_role;",
    "grant execute on function public.parque_coin_redeem(uuid, integer, text, text, text, integer, integer, date) to service_role;",
  ])
})

it("el disparador de solo-agregar siempre lanza", () => {
  const body = functionBody("parque_coin_append_only")
  expect(body).toMatch(/begin raise exception/)
  expect(body).not.toMatch(/return (new|old|null)/)
})

describe("libro", () => {
  const table = statement("create table if not exists public.parque_coin_movements")

  it("clave única por jugador, motivo, referencia y revisión, y una sola corrección por movimiento", () => {
    expect(table).toContain("unique (player_id, reason, reference, revision)")
    expect(table).toContain("reverses_id bigint unique references public.parque_coin_movements(id)")
    expect(table).toContain("amount integer not null check (amount <> 0)")
    expect(table).toContain("id bigint generated always as identity primary key")
    expect(table).not.toContain("cascade")
  })

  it("los motivos son los del código", () => {
    expect(table).toContain(`check (reason in (${list(COIN_REASONS)}))`)
    const notAwards = COIN_REASONS.filter((r) => !(AWARD_REASONS as readonly string[]).includes(r))
    expect(table).toContain(`(rule_id is not null) = (reason not in (${list(notAwards)}))`)
  })

  it("al agregar comprueba que una corrección sea la inversa exacta, en la misma ficha, y que un canje entre por su función", () => {
    const check = functionBody("parque_coin_check_insert")
    expect(check).toContain("m.id = new.reverses_id and m.player_id = new.player_id and m.amount = -new.amount and m.reason <> 'correction'")
    expect(check).toContain("new.reason = 'redemption' and current_user = 'service_role'")
    expect(sql).toContain("before insert on public.parque_coin_movements for each row execute function public.parque_coin_check_insert()")
  })
})

describe("reglas", () => {
  it("los conceptos son los del código y cada uno tiene un valor desde el 2027-01-01", () => {
    expect(statement("create table if not exists public.parque_coin_rules")).toContain(`check (concept in (${list(COIN_CONCEPTS)}))`)
    expect(RULES.map((r) => r.concept)).toEqual([...COIN_CONCEPTS])
    expect(new Set(RULES.map((r) => r.validFrom))).toEqual(new Set([COINS_FROM]))
  })

  // reglas-parque-coin.md (M2, M10, M11), escritos a mano. El código no los repite.
  it("los valores son los decididos", () => {
    const coins = Object.fromEntries(RULES.map((r) => [r.concept, r.coins]))
    expect([2, 3, 4, 5].map((n) => coins.monthly_play + coins[`streak_${n}`])).toEqual([3, 4, 5, 6])
    expect(coins).toMatchObject({
      monthly_play: 2, monthly_champion: 25, monthly_runner_up: 10, monthly_repechage: 2,
      master_play: 5, master_champion: 50, master_runner_up: 20,
      americano_play: 2, americano_champion: 10, americano_runner_up: 5,
      interparque_win: 2, interparque_champion: 25,
    })
  })
})

describe("canje", () => {
  const body = functionBody("parque_coin_redeem")

  it("lo ejecuta solo la service role, con search_path fijo en todas las funciones", () => {
    expect(body).toContain("security definer set search_path = ''")
    expect(sql.match(/create or replace function/g)).toHaveLength(sql.match(/set search_path = ''/g)!.length)
    for (const name of ["parque_coin_append_only", "parque_coin_check_insert", "parque_coin_redeem"])
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${name}\\([^)]*\\) from public, anon, authenticated;`))
  })

  it("primero bloquea al jugador, después comprueba el libro y el saldo, y recién ahí agrega", () => {
    const steps = [
      "from public.players where id = p_player_id for update",
      "from public.players where id = any (v_player_ids) order by id for update",
      "is distinct from p_movements_read",
      "p_coins > p_balance",
      "insert into public.parque_coin_movements",
    ].map((step) => body.indexOf(step))
    expect(steps.every((at) => at > -1)).toBe(true)
    expect(steps).toEqual(steps.toSorted((a, b) => a - b))
    expect(body).toContain("using errcode = 'PC001'")
  })

  it("cuenta también lo anotado en las fichas unidas a esa", () => {
    expect(body).toContain("select old_player_id from public.player_redirects where new_player_id = p_player_id")
  })
})

it("se puede correr dos veces, en una transacción, y no cambia ninguna fila", () => {
  expect(sql.trim()).toMatch(/^begin;.*commit;$/)
  expect(sql).not.toMatch(/create table (?!if not exists)/)
  expect(sql).not.toMatch(/create function/)
  expect(sql.match(/create trigger/g)).toHaveLength(sql.match(/drop trigger if exists/g)!.length)
  expect(sql.match(/insert into public\.parque_coin_rules/g)).toHaveLength(1)
  expect(statement("insert into public.parque_coin_rules")).toContain("on conflict (concept, valid_from) do nothing")
  expect(sql).not.toMatch(/\b(update|delete from)\s+public\./i)
  expect(sql).not.toMatch(/drop (table|column|policy|constraint|function)/i)
})
