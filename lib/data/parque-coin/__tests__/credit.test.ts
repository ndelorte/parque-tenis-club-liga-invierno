import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { MIGRATION_038_MESSAGE, MIGRATION_039_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { Draw, RULES } from "@/lib/parque-coin/__tests__/helpers"
import type { NewCoinMovement } from "@/lib/parque-coin/types"

type Row = Record<string, unknown>
const { db, after } = vi.hoisted(() => ({
  db: {
    tables: {} as Record<string, Row[]>,
    failing: new Set<string>(),
    start: {} as unknown,
    reads: [] as string[],
    ledger: [] as Row[],
    onAdd: (() => {}) as () => void,
    addError: "" as string,
  },
  after: vi.fn(),
}))
vi.mock("next/server", () => ({ after }))

// Las tablas en memoria: cada fila ya trae adentro la edición que la consulta le pide.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (name: string) => {
      const filters: ((r: Row) => boolean)[] = []
      const at = (r: Row, path: string) => path.split(".").reduce<unknown>((v, k) => (v as Row)?.[k], r)
      let range: [number, number] = [0, Infinity]
      const q = {
        select: () => q,
        order: () => q,
        limit: () => q,
        in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
        gte: (k: string, v: string | number) => (filters.push((r) => (at(r, k) as string | number) >= v), q),
        range: (a: number, b: number) => ((range = [a, b]), q),
        then: (res: (v: unknown) => unknown) =>
          Promise.resolve()
            .then(() => {
              db.reads.push(name)
              if (db.failing.has(name)) return { data: null, error: { code: "57014", message: "timeout" } }
              const rows = (db.tables[name] ?? []).filter((r) => filters.every((f) => f(r)))
              return { data: rows.slice(range[0], range[1] + 1), error: null }
            })
            .then(res),
      }
      return q
    },
  }),
}))

vi.mock("../index", () => ({
  getCoinStart: async () => db.start,
  getCoinRules: async () => RULES,
  getCoinLedger: async () => (db.reads.push("libro"), db.ledger.map((m) => ({ ...m }))),
  // Como la base: saltea lo que ya está.
  addCoinMovements: async (movements: NewCoinMovement[]) => {
    db.onAdd()
    if (db.addError) return { ok: false, error: db.addError }
    const key = (m: Row | NewCoinMovement) => [m.playerId, m.reason, m.reference, m.revision].join("|")
    const rows = movements.filter((m) => !db.ledger.some((l) => key(l) === key(m)))
    db.ledger.push(...rows.map((m, i) => ({ ...m, id: db.ledger.length + i + 1, recordedPlayerId: m.playerId })))
    return { ok: true, added: rows.length }
  },
}))

import { creditCoins, creditCoinsLater, getPendingCoins } from "../credit"

const balances = () => {
  const out: Record<string, number> = {}
  for (const m of db.ledger) out[m.playerId as string] = (out[m.playerId as string] ?? 0) + (m.amount as number)
  return out
}

function monthly(id: string, month: number, draw: Draw) {
  const { participants, matches, drawSize } = draw.category()
  db.tables.circuito_categories.push({ id, draw_size: drawSize, circuito_editions: { id: `e${month}`, year: 2027, month } })
  db.tables.circuito_participants.push(...(participants as unknown as Row[]))
  db.tables.circuito_matches.push(...(matches as unknown as Row[]))
}
const interparqueMatch = (id: string, over: Row = {}) => ({
  id, edition_id: "i", match_date: "2027-03-07", status: "completed", player_a_id: "x", player_b_id: "y", winner_player_id: "x", is_walkover: false, ...over,
})

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  after.mockReset()
  db.failing.clear()
  db.start = { migration: null, startedAt: "2027-01-02T12:00:00Z", startedBy: "admin@club" }
  db.reads = []
  db.ledger = []
  db.onAdd = () => {}
  db.addError = ""
  db.tables = {
    circuito_categories: [], circuito_participants: [], circuito_matches: [], circuito_zone_tie_choices: [],
    mid_master_categories: [{ id: "m", mid_master_editions: { slug: "mid-master-2027", year: 2027, status: "finished" } }],
    mid_master_participants: [{ id: "a", category_id: "m", player_id: "j1" }, { id: "b", category_id: "m", player_id: "j2" }],
    mid_master_matches: [{ id: "f", category_id: "m", phase: "final", participant_1_id: "a", participant_2_id: "b", winner_participant_id: "a", status: "played", is_walkover: false }],
    circuito_americanos: [],
    circuito_americano_categories: [{ id: "am", circuito_americanos: { date: "2027-01-29", kind: "doble", status: "finished" } }],
    circuito_americano_results: [{ id: "r", category_id: "am", player_id: "j3", step: "champion" }],
    interparque_editions: [{ id: "i", start_date: "2027-03-07", sundays_count: 4 }],
    interparque_players: [
      { id: "x", edition_id: "i", player_id: "j4", is_champion: false },
      { id: "y", edition_id: "i", player_id: null, is_champion: false },
    ],
    interparque_matches: [interparqueMatch("p")],
  }
  monthly("cat", 1, new Draw(8).finish())
})
afterEach(() => vi.restoreAllMocks())

// j1 a j8 jugaron el mensual (2), j1 lo ganó (25) y j2 fue finalista (10). En el Mid Master,
// 5 + 50 y 5 + 20. j3 ganó un americano (2 + 10) y j4 un partido de Interparque (2).
const EXPECTED = { j1: 82, j2: 37, j3: 14, j4: 4, j5: 2, j6: 2, j7: 2, j8: 2 }

it("acredita lo de los cuatro lados, y correrla otra vez no agrega nada", async () => {
  expect(await creditCoins()).toMatchObject({ ok: true, unread: [] })
  expect(balances()).toEqual(EXPECTED)
  expect(await creditCoins()).toEqual({ ok: true, added: 0, unread: [] })
})

it("dos a la vez no duplican", async () => {
  const [a, b] = await Promise.all([creditCoins(), creditCoins()])
  expect([a.ok, b.ok]).toEqual([true, true])
  expect(balances()).toEqual(EXPECTED)
})

it("no hace nada si falta una migración o si no empezó", async () => {
  db.start = { migration: MIGRATION_039_MESSAGE }
  expect(await creditCoins()).toEqual({ ok: false, error: MIGRATION_039_MESSAGE })
  db.start = { migration: null, startedAt: null, startedBy: null }
  expect(await creditCoins()).toEqual({ ok: true, added: 0, unread: [] })
  expect(db.reads).toEqual([])
  expect(db.ledger).toEqual([])
})

it("lee el libro antes que cualquier resultado", async () => {
  await getPendingCoins()
  expect(db.reads[0]).toBe("libro")
})

describe("lo que no se pudo leer no se evalúa", () => {
  it.each([
    ["circuito_matches", "los torneos mensuales"],
    ["circuito_participants", "los torneos mensuales"],
    ["circuito_categories", "los torneos mensuales"],
    ["mid_master_matches", "el Mid Master y el Final Master"],
    ["circuito_americano_categories", "los americanos"],
    ["circuito_americano_results", "los americanos"],
    ["interparque_matches", "Interparque"],
    ["interparque_players", "Interparque"],
  ])("%s", async (table, what) => {
    await creditCoins()
    db.failing.add(table)
    expect(await creditCoins()).toEqual({ ok: true, added: 0, unread: [what] })
    expect(balances()).toEqual(EXPECTED)
  })

  it("y lo demás se acredita igual", async () => {
    db.failing.add("interparque_editions")
    expect(await creditCoins()).toMatchObject({ ok: true, unread: ["Interparque"] })
    expect(balances()).toEqual({ ...EXPECTED, j4: 2 })
  })
})

it("si un resultado cambia mientras acredita, vuelve a leer y lo corrige", async () => {
  db.onAdd = () => (db.tables.interparque_matches = [])
  expect(await creditCoins()).toMatchObject({ ok: true })
  expect(balances()).toEqual({ ...EXPECTED, j4: 2 })
})

it("si no se puede guardar, lo dice", async () => {
  db.addError = "No se pudo guardar"
  expect(await creditCoins()).toEqual({ ok: false, error: "No se pudo guardar" })
})

it("dice cuántos de Interparque no cobran por no tener ficha", async () => {
  expect((await getPendingCoins()).withoutProfile).toEqual([{ editionId: "i", players: 1 }])
  db.failing.add("interparque_players")
  expect((await getPendingCoins()).withoutProfile).toBeNull()
})

describe("desde una acción del panel", () => {
  it("corre después de responder, y si falla no lanza", async () => {
    creditCoinsLater()
    expect(db.ledger).toEqual([])
    const task = after.mock.calls[0][0] as () => Promise<void>
    await task()
    expect(balances()).toEqual(EXPECTED)
    db.start = null // creditCoins lanza
    await expect(task()).resolves.toBeUndefined()
  })

  it("que falte una migración no se registra como error; una falla real sí", async () => {
    creditCoinsLater()
    const task = after.mock.calls[0][0] as () => Promise<void>
    for (const migration of [MIGRATION_038_MESSAGE, MIGRATION_039_MESSAGE]) {
      db.start = { migration }
      await task()
    }
    expect(console.error).not.toHaveBeenCalled()
    db.start = null // creditCoins lanza
    await task()
    expect(console.error).toHaveBeenCalledTimes(1)
  })

  it("si no se puede programar, la acción sigue", () => {
    after.mockImplementation(() => {
      throw new Error("fuera de un pedido")
    })
    expect(() => creditCoinsLater()).not.toThrow()
  })
})
