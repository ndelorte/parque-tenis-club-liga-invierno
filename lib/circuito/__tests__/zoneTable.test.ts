import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { PlayedMatchRow } from "../matchTally"
import { buildZoneTable as zoneTable, decidedPlaces, type ZoneTieChoice } from "../zoneTable"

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
const buildZoneTable = (ids: string[], matches: PlayedMatchRow[], tieChoices: ZoneTieChoice[] = [], year = 2027) =>
  zoneTable(ids, matches, { year, tieChoices })

describe("buildZoneTable", () => {
  it("ordena por partidos ganados", () => {
    const { rows, firstPlace, secondPlace, organizerTie } = buildZoneTable(IDS, [
      m("a", "b", "b", "4-6 4-6"),
      m("b", "c", "b", "6-0 6-0"),
      m("a", "c", "c", "0-6 0-6"),
    ])
    expect(rows.map((r) => [r.position, r.id, r.won])).toEqual([[1, "b", 2], [2, "c", 1], [3, "a", 0]])
    expect(firstPlace).toEqual({ kind: "winner", id: "b" })
    expect(secondPlace).toEqual({ kind: "winner", id: "c" })
    expect(organizerTie).toBeNull()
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
    const table = buildZoneTable(IDS, circular)
    expect(table.firstPlace).toEqual({ kind: "tie", ids: ["a", "b", "c"] })
    expect(table.secondPlace).toEqual({ kind: "tie", ids: ["a", "b", "c"] })
    expect(decidedPlaces(table)).toEqual([null, null])
    expect(table.rows.map((r) => r.position)).toEqual([1, 1, 1])
    expect(table.organizerTie).toEqual({ ids: ["a", "b", "c"], places: [1, 2], pickedIds: null })
  })

  it("con la zona en juego no hay empate a definir ni ganador", () => {
    const { firstPlace, secondPlace, organizerTie } = buildZoneTable(IDS, circular.slice(0, 2))
    expect(firstPlace).toEqual({ kind: "in_play" })
    expect(secondPlace).toEqual({ kind: "in_play" })
    expect(organizerTie).toBeNull()
    expect(buildZoneTable([], []).firstPlace).toEqual({ kind: "in_play" })
  })

  // a les gana a todos; b, c y d se ganan en ronda por el mismo marcador.
  const secondTie = [
    m("a", "b", "a", "6-4 6-4"),
    m("a", "c", "a", "6-4 6-4"),
    m("a", "d", "a", "6-4 6-4"),
    m("b", "c", "b", "6-4 6-4"),
    m("c", "d", "c", "6-4 6-4"),
    m("b", "d", "d", "4-6 4-6"),
  ]
  const FOUR = ["a", "b", "c", "d"]

  it("empate de tres en el segundo puesto: hay primero y el segundo queda a definir", () => {
    const table = buildZoneTable(FOUR, secondTie)
    expect(decidedPlaces(table)).toEqual(["a", null])
    expect(table.secondPlace).toEqual({ kind: "tie", ids: ["b", "c", "d"] })
    expect(table.organizerTie).toEqual({ ids: ["b", "c", "d"], places: [2], pickedIds: null })
    expect(table.rows.map((r) => r.position)).toEqual([1, 2, 2, 2])
  })

  it("nunca decide el orden de carga: con otro orden, el mismo resultado", () => {
    for (const ids of [FOUR, FOUR.toReversed(), ["c", "a", "d", "b"]]) {
      expect(decidedPlaces(buildZoneTable(ids, secondTie.toReversed()))).toEqual(["a", null])
    }
  })

  const five = [...secondTie, ...FOUR.map((id) => m("z", id, "z", "6-4 6-4"))]

  it.each<[string, string[], PlayedMatchRow[], ZoneTieChoice[]]>([
    ["sin definir", FOUR, secondTie, []],
    ["con el segundo elegido", FOUR, secondTie, [{ tiedIds: ["b", "c", "d"], pickedIds: ["c"] }]],
    ["del tercero al quinto", ["z", ...FOUR], five, []],
  ])("empate de tres %s: los renglones no dependen del orden en que llegan los inscriptos", (_, ids, matches, choices) => {
    const { rows } = buildZoneTable(ids, matches, choices)
    for (const other of [ids.toReversed(), [...ids.slice(2), ...ids.slice(0, 2)]]) {
      expect(buildZoneTable(other, matches, choices).rows).toEqual(rows)
    }
  })

  it("empate de tres del tercer puesto para abajo: no se pregunta", () => {
    const table = buildZoneTable(["z", ...FOUR], five)
    expect(decidedPlaces(table)).toEqual(["z", "a"])
    expect(table.organizerTie).toBeNull()
    expect(table.rows.map((r) => r.position)).toEqual([1, 2, 3, 4, 5])
  })

  it("empate de exactamente dos: define el partido entre ellos, en cualquier puesto", () => {
    const matches = [
      m("a", "b", "b", "2-6 2-6"),
      m("a", "c", "a", "6-0 6-0"),
      m("a", "d", "a", "6-4 6-4"),
      m("b", "c", "c", "2-6 2-6"),
      m("b", "d", "b", "6-2 6-2"),
      m("c", "d", "d", "4-6 4-6"),
    ]
    const table = buildZoneTable(FOUR, matches)
    const numbers = table.rows.map((r) => [r.won, r.setsWon - r.setsLost, r.gamesWon - r.gamesLost])
    expect(numbers).toEqual([[2, 2, 8], [2, 2, 8], [1, -2, -8], [1, -2, -8]])
    expect(table.rows.map((r) => [r.position, r.id])).toEqual([[1, "b"], [2, "a"], [3, "d"], [4, "c"]])
    expect(decidedPlaces(table)).toEqual(["b", "a"])
    expect(table.organizerTie).toBeNull()
  })

  it("elegidos los dos primeros: ocupan sus puestos y el resto queda debajo", () => {
    const table = buildZoneTable(IDS, circular, [{ tiedIds: ["c", "a", "b"], pickedIds: ["c", "a"] }])
    expect(table.rows.map((r) => [r.position, r.id])).toEqual([[1, "c"], [2, "a"], [3, "b"]])
    expect(decidedPlaces(table)).toEqual(["c", "a"])
    expect(table.organizerTie?.pickedIds).toEqual(["c", "a"])
  })

  it("elegido el segundo puesto", () => {
    const table = buildZoneTable(FOUR, secondTie, [{ tiedIds: ["b", "c", "d"], pickedIds: ["d"] }])
    expect(decidedPlaces(table)).toEqual(["a", "d"])
    expect(table.rows.map((r) => r.position)).toEqual([1, 2, 3, 4])
  })

  it("una elección vieja no se aplica: otros empatados, otra cantidad de puestos o alguien de afuera", () => {
    const pending = (choice: ZoneTieChoice) => buildZoneTable(IDS, circular, [choice]).organizerTie?.pickedIds
    expect(pending({ tiedIds: ["a", "b", "d"], pickedIds: ["a", "b"] })).toBeNull()
    expect(pending({ tiedIds: ["a", "b", "c", "d"], pickedIds: ["a", "b"] })).toBeNull()
    expect(pending({ tiedIds: IDS, pickedIds: ["a"] })).toBeNull()
    expect(pending({ tiedIds: IDS, pickedIds: ["a", "a"] })).toBeNull()
    expect(pending({ tiedIds: IDS, pickedIds: ["a", "z"] })).toBeNull()
  })

  it("el W.O. cuenta como 6-0 6-0 en el desempate", () => {
    const { firstPlace } = buildZoneTable(IDS, [
      m("a", "b", "a", "6-0 6-0", { is_walkover: true }),
      m("b", "c", "b", "6-4 6-4"),
      m("a", "c", "c", "4-6 4-6"),
    ])
    expect(firstPlace).toEqual({ kind: "winner", id: "a" })
  })

  it("un súper tie-break cortado cuenta como un set 7-6 (S6)", () => {
    const cut = { is_retirement: true, third_set_is_super_tiebreak: true }
    const table = buildZoneTable(IDS, [m("a", "b", "a", "6-4 4-6 5-3", cut), ...circular.slice(1)])
    expect(table.rows.find((r) => r.id === "a")).toMatchObject({ setsWon: 2, setsLost: 3, gamesWon: 25, gamesLost: 28 })
    expect(table.rows.map((r) => r.id)).toEqual(["b", "c", "a"])
    expect(table.firstPlace.kind).toBe("winner")
    expect(errors).not.toHaveBeenCalled()
  })

  it("un marcador ilegible deja pendiente el puesto solo si influye, y no pregunta un empate", () => {
    const matters = buildZoneTable(IDS, [m("a", "b", "a", "6-4"), ...circular.slice(1)])
    expect(matters.firstPlace).toEqual({ kind: "score_pending", ids: expect.arrayContaining(IDS) })
    expect(matters.organizerTie).toBeNull()
    const irrelevant = buildZoneTable(IDS, [
      m("a", "b", "a", "6-4"),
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
