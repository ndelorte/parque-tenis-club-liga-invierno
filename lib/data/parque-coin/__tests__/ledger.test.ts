import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { NewCoinMovement } from "@/lib/parque-coin/types"
import { MIGRATION_038_MESSAGE } from "@/lib/circuito/pendingMigrations"

type Row = Record<string, unknown>
const { db } = vi.hoisted(() => ({
  db: {
    tables: {} as Record<string, Row[]>,
    missing: false,
    failing: "" as string,
    rpc: vi.fn(),
    beforeRpc: (() => {}) as () => void,
  },
}))

// Supabase en memoria: select con eq / in / order / range, y upsert que saltea repetidos.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (name: string) => {
      const filters: ((r: Row) => boolean)[] = []
      let range: [number, number] = [0, Infinity]
      let inserted: Row[] | null = null
      const run = () => {
        if (db.missing && name.startsWith("parque_coin")) return { data: null, error: { code: "PGRST205", message: "no table" } }
        if (db.failing === name) return { data: null, error: { code: "57014", message: "timeout" } }
        const rows = inserted ?? (db.tables[name] ?? []).filter((r) => filters.every((f) => f(r)))
        return { data: rows.slice(range[0], range[1] + 1), error: null }
      }
      const q = {
        select: () => q,
        order: () => q,
        eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
        in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
        range: (a: number, b: number) => ((range = [a, b]), q),
        upsert: (rows: Row[], options: { onConflict: string; ignoreDuplicates: boolean }) => {
          expect(options.ignoreDuplicates).toBe(true)
          if (db.missing) return q
          const table = (db.tables[name] ??= [])
          const same = (a: Row, b: Row) => options.onConflict.split(",").every((k) => a[k] === b[k])
          inserted = rows.filter((r) => !table.some((t) => same(t, r))).map((r, i) => ({ ...r, id: table.length + i + 1 }))
          table.push(...inserted)
          return q
        },
        then: (res: (v: ReturnType<typeof run>) => unknown) => Promise.resolve().then(run).then(res),
      }
      return q
    },
    rpc: async (name: string, args: Row) => {
      db.beforeRpc()
      return db.rpc(name, args)
    },
  }),
}))

import { addCoinMovements, getCoinLedger, getCoinRules, redeemCoins } from "../index"

const credit = (playerId: string, amount: number, reference: string): NewCoinMovement => ({
  playerId, amount, reason: "podium", reference, revision: 1, ruleId: 6, reversesId: null,
  creditedAt: "2027-02-10T12:00:00.000Z", expiresOn: "2028-02-10", detail: null, createdBy: null,
})
const redeem = (coins: number) => redeemCoins({ playerId: "keep", coins, reference: "pedido-1", detail: null, createdBy: "admin@club" })

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-03-01T01:00:00Z"), toFake: ["Date"] }) // 28 de febrero a la noche en Argentina
  vi.spyOn(console, "error").mockImplementation(() => {})
  db.tables = { player_redirects: [], parque_coin_movements: [], parque_coin_rules: [] }
  db.missing = false
  db.failing = ""
  db.beforeRpc = () => {}
  db.rpc.mockReset().mockResolvedValue({ data: 77, error: null })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("libro", () => {
  it("agrega sin duplicar", async () => {
    const rows = [credit("j1", 25, "a"), credit("j2", 10, "a")]
    expect(await addCoinMovements(rows)).toEqual({ ok: true, added: 2 })
    expect(await addCoinMovements([...rows, credit("j1", 25, "b")])).toEqual({ ok: true, added: 1 })
    expect((await getCoinLedger()).map((m) => [m.id, m.playerId, m.amount])).toEqual([[1, "j1", 25], [2, "j2", 10], [3, "j1", 25]])
  })

  it("lee más de 1000 movimientos", async () => {
    await addCoinMovements(Array.from({ length: 1203 }, (_, i) => credit("j1", 1, `r${i}`)))
    expect(await getCoinLedger("j1")).toHaveLength(1203)
  })

  it("lo de una ficha unida sale a nombre de la vigente, en el libro entero y en el de un jugador", async () => {
    await addCoinMovements([credit("drop", 25, "a"), credit("keep", 10, "b"), credit("otro", 5, "a")])
    db.tables.player_redirects = [{ old_player_id: "drop", new_player_id: "keep" }]
    expect((await getCoinLedger()).map((m) => [m.playerId, m.recordedPlayerId])).toEqual([["keep", "drop"], ["keep", "keep"], ["otro", "otro"]])
    expect((await getCoinLedger("keep")).map((m) => m.amount)).toEqual([25, 10])
  })

  it("una lectura que falla lanza, nunca devuelve vacío", async () => {
    for (const table of ["parque_coin_movements", "player_redirects"]) {
      db.failing = table
      await expect(getCoinLedger()).rejects.toThrow(/57014/)
    }
    db.failing = "parque_coin_rules"
    await expect(getCoinRules()).rejects.toThrow(/57014/)
  })
})

it("sin la migración 038 lee vacío y al escribir lo dice", async () => {
  db.missing = true
  expect(await getCoinLedger()).toEqual([])
  expect(await getCoinRules()).toEqual([])
  const missing = { ok: false, error: MIGRATION_038_MESSAGE }
  expect(await addCoinMovements([credit("j1", 25, "a")])).toEqual(missing)
  expect(await redeem(1)).toEqual(missing)
  expect(db.rpc).not.toHaveBeenCalled()
})

describe("canje", () => {
  beforeEach(async () => {
    await addCoinMovements([credit("drop", 25, "a"), credit("keep", 10, "b")])
    db.tables.player_redirects = [{ old_player_id: "drop", new_player_id: "keep" }]
  })

  it("le pasa a la base el saldo, cuántos movimientos leyó y el día de Argentina", async () => {
    expect(await redeem(30)).toEqual({ ok: true, movementId: 77 })
    expect(db.rpc).toHaveBeenCalledExactlyOnceWith("parque_coin_redeem", {
      p_player_id: "keep", p_coins: 30, p_reference: "pedido-1", p_detail: null, p_created_by: "admin@club",
      p_balance: 35, p_movements_read: 2, p_day: "2027-02-28",
    })
  })

  it("mayor al saldo no llega a la base", async () => {
    expect(await redeem(36)).toMatchObject({ ok: false, error: expect.stringContaining("disponible es de 35") })
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it("si el libro cambió en el medio vuelve a leer, y con el saldo nuevo ya no alcanza", async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: "PC001", message: "" } })
    db.beforeRpc = () => db.tables.parque_coin_movements.push({ ...db.tables.parque_coin_movements[0], id: 3, amount: -30, reason: "redemption", reference: "otro", expires_on: null })
    expect(await redeem(30)).toMatchObject({ ok: false, error: expect.stringContaining("disponible es de 5") })
    expect(db.rpc).toHaveBeenCalledTimes(1)
  })

  it("si cambia siempre se rinde, y otro error no se reintenta", async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: "PC001", message: "" } })
    expect(await redeem(1)).toMatchObject({ ok: false, error: expect.stringContaining("El saldo cambió") })
    expect(db.rpc).toHaveBeenCalledTimes(3)
    db.rpc.mockClear().mockResolvedValue({ data: null, error: { code: "PGRST202", message: "" } })
    expect(await redeem(1)).toEqual({ ok: false, error: MIGRATION_038_MESSAGE })
    expect(db.rpc).toHaveBeenCalledTimes(1)
  })

  it("el mismo pedido repetido devuelve el canje ya hecho", async () => {
    db.tables.parque_coin_movements.push({ ...db.tables.parque_coin_movements[0], id: 3, amount: -30, reason: "redemption", reference: "pedido-1", expires_on: null })
    expect(await redeem(30)).toEqual({ ok: true, movementId: 3 })
    expect(db.rpc).not.toHaveBeenCalled()
  })
})
