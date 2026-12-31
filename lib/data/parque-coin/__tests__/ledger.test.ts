import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { NewCoinMovement } from "@/lib/parque-coin/types"
import { MIGRATION_038_MESSAGE, MIGRATION_039_MESSAGE } from "@/lib/circuito/pendingMigrations"

type Row = Record<string, unknown>
const { db } = vi.hoisted(() => ({
  db: {
    tables: {} as Record<string, Row[]>,
    missing: false,
    missing039: false,
    failing: "" as string,
    rpc: vi.fn(),
    beforeRpc: (() => {}) as () => void,
  },
}))

// Supabase en memoria: select con eq / in / order / range / limit / maybeSingle, insert de la fila
// única del arranque y upsert que saltea repetidos.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (name: string) => {
      const filters: ((r: Row) => boolean)[] = []
      let range: [number, number] = [0, Infinity]
      let inserted: Row[] | null = null
      let conflict = false
      const run = () => {
        if (db.missing039 && name === "parque_coin_start") return { data: null, error: { code: "42P01", message: "no table" } }
        if (db.missing && name.startsWith("parque_coin")) return { data: null, error: { code: "PGRST205", message: "no table" } }
        if (db.failing === name) return { data: null, error: { code: "57014", message: "timeout" } }
        if (conflict) return { data: null, error: { code: "23505", message: "duplicate" } }
        const rows = inserted ?? (db.tables[name] ?? []).filter((r) => filters.every((f) => f(r)))
        return { data: rows.slice(range[0], range[1] + 1), error: null }
      }
      const q = {
        select: () => q,
        order: () => q,
        eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
        in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
        limit: (n: number) => ((range = [0, n - 1]), q),
        maybeSingle: async () => {
          const { data, error } = run()
          return { data: (data as Row[] | null)?.[0] ?? null, error }
        },
        insert: (row: Row) => {
          if (db.missing || db.missing039) return q
          const table = (db.tables[name] ??= [])
          conflict = table.length > 0
          if (!conflict) table.push({ started_at: "2027-03-01T01:00:00Z", ...row })
          return q
        },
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

import { addCoinMovements, adjustCoins, annulRedemption, getCoinLedger, getCoinRules, getCoinStart, redeemCoins, saveCoinStart } from "../index"

const credit = (playerId: string, amount: number, reference: string): NewCoinMovement => ({
  playerId, amount, reason: "podium", reference, revision: 1, ruleId: 6, reversesId: null,
  creditedAt: "2027-02-10T12:00:00.000Z", expiresOn: "2028-02-10", detail: null, createdBy: null,
})
const redeem = (coins: number) => redeemCoins({ playerId: "keep", coins, reference: "pedido-1", detail: null, createdBy: "admin@club" })

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-03-01T01:00:00Z"), toFake: ["Date"] }) // 28 de febrero a la noche en Argentina
  vi.spyOn(console, "error").mockImplementation(() => {})
  db.tables = { parque_coin_start: [], player_redirects: [], parque_coin_movements: [], parque_coin_rules: [] }
  db.missing = false
  db.missing039 = false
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

  it("un interbloqueo se vuelve a probar", async () => {
    db.rpc.mockResolvedValueOnce({ data: null, error: { code: "40P01", message: "" } })
    expect(await redeem(30)).toEqual({ ok: true, movementId: 77 })
    expect(db.rpc).toHaveBeenCalledTimes(2)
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

  it("el mismo pedido por otra cantidad, o ya anulado, se rechaza", async () => {
    const saved = { ...db.tables.parque_coin_movements[0], id: 3, amount: -30, reason: "redemption", reference: "pedido-1", expires_on: null }
    db.tables.parque_coin_movements.push(saved)
    expect(await redeem(5)).toMatchObject({ ok: false, error: expect.stringContaining("ya se guardó por 30") })
    db.tables.parque_coin_movements.push({ ...saved, id: 4, amount: 30, reason: "correction", reverses_id: 3 })
    expect(await redeem(30)).toMatchObject({ ok: false, error: expect.stringContaining("ya se anuló") })
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it("si el mismo pedido entró a la vez y se anuló, la lectura siguiente lo dice", async () => {
    db.rpc.mockResolvedValue({ data: null, error: { code: "PC003", message: "" } })
    db.beforeRpc = () => {
      const saved = { ...db.tables.parque_coin_movements[0], id: 3, amount: -30, reason: "redemption", reference: "pedido-1", expires_on: null }
      db.tables.parque_coin_movements.push(saved, { ...saved, id: 4, amount: 30, reason: "correction", reverses_id: 3 })
    }
    expect(await redeem(30)).toMatchObject({ ok: false, error: expect.stringContaining("ya se anuló") })
    expect(db.rpc).toHaveBeenCalledTimes(1)
  })

  it("anular devuelve las monedas una sola vez, en la ficha donde se canjeó", async () => {
    db.tables.parque_coin_movements.push({ ...db.tables.parque_coin_movements[0], id: 3, amount: -30, reason: "redemption", reference: "pedido-1", expires_on: null })
    const annul = () => annulRedemption({ playerId: "keep", movementId: 3, detail: "Se equivocó de jugador", createdBy: "admin@club" })
    expect(await annul()).toEqual({ ok: true })
    expect(await annul()).toEqual({ ok: true })
    expect(db.tables.parque_coin_movements.slice(3)).toEqual([
      expect.objectContaining({ player_id: "drop", amount: 30, reason: "correction", reverses_id: 3, detail: "Se equivocó de jugador", created_by: "admin@club" }),
    ])
  })

  it("no anula un movimiento que no es un canje de ese jugador", async () => {
    const input = { movementId: 1, detail: "x", createdBy: "admin@club" }
    expect(await annulRedemption({ ...input, playerId: "keep" })).toMatchObject({ ok: false })
    expect(await annulRedemption({ ...input, playerId: "otro" })).toMatchObject({ ok: false })
    expect(db.tables.parque_coin_movements).toHaveLength(2)
  })
})

describe("ajuste a mano", () => {
  const adjust = (coins: number, reference = "ajuste-1", playerId = "keep") =>
    adjustCoins({ playerId, coins, reference, detail: "Premio del torneo de verano", createdBy: "admin@club" })
  beforeEach(() => addCoinMovements([credit("keep", 10, "b")]))

  it("el que suma vence a los 12 meses, y repetir el pedido no lo duplica", async () => {
    expect(await adjust(5)).toEqual({ ok: true })
    expect(await adjust(5)).toEqual({ ok: true })
    expect(await adjust(6)).toMatchObject({ ok: false, error: expect.stringContaining("ya se guardó por 5") })
    expect(db.tables.parque_coin_movements.slice(1)).toEqual([
      expect.objectContaining({ amount: 5, reason: "adjustment", expires_on: "2028-02-28", detail: "Premio del torneo de verano", created_by: "admin@club" }),
    ])
  })

  it("el que resta no deja el saldo por debajo de 0", async () => {
    expect(await adjust(-11)).toMatchObject({ ok: false, error: expect.stringContaining("es de 10") })
    expect(await adjust(-10)).toEqual({ ok: true })
    expect(await adjust(-1, "ajuste-2")).toMatchObject({ ok: false })
    expect(db.tables.parque_coin_movements).toHaveLength(2)
  })

  it("no va a una ficha que se unió a otra", async () => {
    db.tables.player_redirects = [{ old_player_id: "drop", new_player_id: "keep" }]
    expect(await adjust(5, "ajuste-1", "drop")).toMatchObject({ ok: false, error: expect.stringContaining("se unió a otra") })
  })
})

describe("arranque", () => {
  it("se guarda una vez y queda el primero", async () => {
    expect(await getCoinStart()).toEqual({ migration: null, startedAt: null, startedBy: null })
    expect(await saveCoinStart("admin@club")).toEqual({ ok: true })
    expect(await saveCoinStart("otro@club")).toEqual({ ok: true })
    expect(await getCoinStart()).toEqual({ migration: null, startedAt: "2027-03-01T01:00:00Z", startedBy: "admin@club" })
  })

  it("dice qué migración falta, y un error de lectura lanza", async () => {
    db.missing039 = true
    expect(await getCoinStart()).toEqual({ migration: MIGRATION_039_MESSAGE })
    expect(await saveCoinStart("admin@club")).toEqual({ ok: false, error: MIGRATION_039_MESSAGE })
    db.missing = true
    expect(await getCoinStart()).toEqual({ migration: MIGRATION_038_MESSAGE })
    db.missing = db.missing039 = false
    db.failing = "parque_coin_start"
    await expect(getCoinStart()).rejects.toThrow(/57014/)
  })
})
