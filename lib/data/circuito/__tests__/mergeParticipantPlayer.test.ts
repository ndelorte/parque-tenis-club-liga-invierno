import { beforeEach, describe, expect, it, vi } from "vitest"

type Row = Record<string, unknown>
const db: Record<string, Row[]> = {}

// Supabase en memoria mínimo (select / eq / or).
function table(name: string) {
  const filters: Array<(r: Row) => boolean> = []
  let single = false
  const q: Record<string, unknown> = {
    select: () => q,
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
    or: (expr: string) => {
      const conds = expr.split(",").map((c) => c.split(".eq."))
      filters.push((r) => conds.some(([k, v]) => r[k] === v))
      return q
    },
    maybeSingle: () => ((single = true), q),
    then: (res: (v: unknown) => unknown) => {
      const hit = (db[name] ?? []).filter((r) => filters.every((f) => f(r)))
      return Promise.resolve({ data: single ? (hit[0] ?? null) : hit, error: null }).then(res)
    },
  }
  return q
}

const merge = vi.fn<(...args: unknown[]) => Promise<object>>(async () => ({}))
const recalc = vi.fn<(categoryId: string) => Promise<void>>(async () => {})
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: table }) }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: table }) }))
vi.mock("@/lib/players/mergePlayers", () => ({ mergePlayers: (...a: unknown[]) => merge(...a) }))
vi.mock("../ranking", () => ({ recalculateAndPersistCircuitRanking: (id: string) => recalc(id) }))

import { mergeParticipantIntoExistingPlayer } from "../participants"

// uuid: participants.ts valida los ids que interpola en los filtros .or() (SEC-13).
const TYPO = "11111111-1111-4111-8111-111111111111"
const REAL = "22222222-2222-4222-8222-222222222222"

beforeEach(() => {
  db.circuito_categories = []
  merge.mockClear()
  recalc.mockClear()
  db.players = [{ id: TYPO }, { id: REAL }, { id: "p3" }]
  db.circuito_participants = [
    { id: "x", category_id: "c1", player_id: TYPO, player_2_id: null },
    { id: "y", category_id: "c1", player_id: "p3", player_2_id: null },
    { id: "z", category_id: "c0", player_id: TYPO, player_2_id: null }, // mes anterior
  ]
})

describe("mergeParticipantIntoExistingPlayer", () => {
  it("unifica la ficha mal escrita con la existente y recalcula el ranking de sus categorías", async () => {
    await mergeParticipantIntoExistingPlayer("x", 0, REAL)
    expect(merge).toHaveBeenCalledWith(expect.anything(), REAL, TYPO)
    expect(recalc.mock.calls.map((c) => c[0]).sort()).toEqual(["c0", "c1"])
  })

  it("dobles: usa el jugador del lugar indicado", async () => {
    db.circuito_participants = [{ id: "d", category_id: "c1", player_id: "p3", player_2_id: TYPO }]
    await mergeParticipantIntoExistingPlayer("d", 1, REAL)
    expect(merge).toHaveBeenCalledWith(expect.anything(), REAL, TYPO)
  })

  it("si la jugadora existente ya está en la categoría, no hace nada", async () => {
    db.circuito_participants.push({ id: "w", category_id: "c1", player_id: REAL, player_2_id: null })
    await expect(mergeParticipantIntoExistingPlayer("x", 0, REAL)).rejects.toThrow(/ya está inscripta/)
    expect(merge).not.toHaveBeenCalled()
  })

  it("si las dos fichas jugaron el mismo single en otro torneo, son personas distintas: no unifica", async () => {
    db.circuito_categories = [{ id: "c0", name: "Caballeros Intermedia", type: "single", circuito_editions: { name: "Paris Open" } }]
    db.circuito_participants.push({ id: "w", category_id: "c0", player_id: REAL, player_2_id: null })
    await expect(mergeParticipantIntoExistingPlayer("x", 0, REAL)).rejects.toThrow(/No son la misma persona.*Paris Open/)
    expect(merge).not.toHaveBeenCalled()
  })

  it("en dobles sí puede figurar dos veces (cambió de compañero): unifica", async () => {
    db.circuito_categories = [{ id: "c0", name: "Damas Segunda", type: "dobles", circuito_editions: { name: "Paris Open" } }]
    db.circuito_participants.push({ id: "w", category_id: "c0", player_id: "p3", player_2_id: REAL })
    await mergeParticipantIntoExistingPlayer("x", 0, REAL)
    expect(merge).toHaveBeenCalledWith(expect.anything(), REAL, TYPO)
  })

  it("rechaza jugadora inexistente o la misma ficha", async () => {
    await expect(mergeParticipantIntoExistingPlayer("x", 0, "nadie")).rejects.toThrow(/No se encontró/)
    await expect(mergeParticipantIntoExistingPlayer("x", 0, TYPO)).rejects.toThrow(/Ya es esa/)
    expect(merge).not.toHaveBeenCalled()
  })
})
