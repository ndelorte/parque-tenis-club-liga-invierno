import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { PlayedMatchRow } from "../matchTally"
import { buildZoneTable } from "../zoneTable"

let errors: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

const m = (a: string, b: string, winner: string | null, score: string | null, extra: Partial<PlayedMatchRow> = {}): PlayedMatchRow => ({
  participant_a_id: a,
  participant_b_id: b,
  winner_id: winner,
  score,
  is_walkover: false,
  ...extra,
})
const IDS = ["a", "b", "c"]

describe("buildZoneTable", () => {
  it("ordena por partidos ganados", () => {
    const { rows, firstPlace, ties } = buildZoneTable(IDS, [
      m("a", "b", "b", "4-6 4-6"),
      m("b", "c", "b", "6-0 6-0"),
      m("a", "c", "c", "0-6 0-6"),
    ])
    expect(rows.map((r) => [r.position, r.id, r.won])).toEqual([[1, "b", 2], [2, "c", 1], [3, "a", 0]])
    expect(firstPlace).toEqual({ kind: "winner", id: "b" })
    expect(ties).toEqual([])
    expect(rows[0]).toMatchObject({ played: 2, lost: 0, setsWon: 4, setsLost: 0, gamesWon: 24, gamesLost: 8 })
  })

  it("a igual partidos ganados decide la diferencia de sets", () => {
    const { rows, firstPlace } = buildZoneTable(IDS, [
      m("a", "b", "a", "6-0 0-6 7-6"),
      m("b", "c", "b", "7-6 7-6"),
      m("a", "c", "c", "6-0 0-6 6-7"),
    ])
    expect(rows.map((r) => r.id)).toEqual(["b", "a", "c"])
    expect(firstPlace).toEqual({ kind: "winner", id: "b" })
  })

  it("a igual diferencia de sets decide la de games, aunque haya perdido con el otro", () => {
    const { rows } = buildZoneTable(IDS, [
      m("a", "b", "a", "7-6 7-6"),
      m("b", "c", "b", "6-0 6-0"),
      m("a", "c", "c", "4-6 4-6"),
    ])
    expect(rows.map((r) => r.id)).toEqual(["b", "a", "c"])
  })

  const circular = [m("a", "b", "a", "6-4 6-4"), m("b", "c", "b", "6-4 6-4"), m("a", "c", "c", "4-6 4-6")]

  it("empate en el primer puesto con la zona terminada: a definir, no pasa nadie", () => {
    const { rows, firstPlace, ties } = buildZoneTable(IDS, circular)
    expect(firstPlace).toEqual({ kind: "tie", ids: ["a", "b", "c"] })
    expect(rows.map((r) => r.position)).toEqual([1, 1, 1])
    expect(ties).toEqual([["a", "b", "c"]])
  })

  it("con la zona en juego no hay empate a definir ni ganador", () => {
    const { firstPlace, ties } = buildZoneTable(IDS, circular.slice(0, 2))
    expect(firstPlace).toEqual({ kind: "in_play" })
    expect(ties).toEqual([])
    expect(buildZoneTable([], []).firstPlace).toEqual({ kind: "in_play" })
  })

  it("empate en otro puesto: hay primero, y el grupo se informa sin resolver", () => {
    const { rows, firstPlace, ties } = buildZoneTable(["a", "b", "c", "d"], [
      m("a", "b", "a", "6-4 6-4"),
      m("a", "c", "a", "6-4 6-4"),
      m("a", "d", "a", "6-4 6-4"),
      m("b", "c", "b", "6-4 6-4"),
      m("c", "d", "c", "6-4 6-4"),
      m("b", "d", "d", "4-6 4-6"),
    ])
    expect(firstPlace).toEqual({ kind: "winner", id: "a" })
    expect(ties).toEqual([["b", "c", "d"]])
    expect(rows.map((r) => r.position)).toEqual([1, 2, 3, 4])
  })

  it("el W.O. cuenta como 6-0 6-0 en el desempate", () => {
    const { firstPlace } = buildZoneTable(IDS, [
      m("a", "b", "a", "6-0 6-0", { is_walkover: true }),
      m("b", "c", "b", "6-4 6-4"),
      m("a", "c", "c", "4-6 4-6"),
    ])
    expect(firstPlace).toEqual({ kind: "winner", id: "a" })
  })

  it("un súper tie-break cortado deja el primer puesto pendiente solo si influye", () => {
    const cut = { is_retirement: true, third_set_is_super_tiebreak: true }
    const matters = buildZoneTable(IDS, [m("a", "b", "a", "6-4 4-6 5-3", cut), ...circular.slice(1)])
    expect(matters.firstPlace).toEqual({ kind: "score_pending", ids: expect.arrayContaining(IDS) })
    const irrelevant = buildZoneTable(IDS, [
      m("a", "b", "a", "6-4 4-6 5-3", cut),
      m("b", "c", "b", "6-4 6-4"),
      m("a", "c", "a", "6-4 6-4"),
    ])
    expect(irrelevant.firstPlace).toEqual({ kind: "winner", id: "a" })
    expect(errors).toHaveBeenCalled()
  })

  it("ignora un partido con alguien de afuera de la zona, sin romper", () => {
    const { rows } = buildZoneTable(IDS, [m("a", "z", "a", "6-4 6-4"), m("a", "b", "z", "6-4 6-4")])
    expect(rows.every((r) => r.played === 0)).toBe(true)
    expect(errors).toHaveBeenCalledTimes(2)
  })
})
