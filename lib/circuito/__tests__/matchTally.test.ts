import { describe, expect, it } from "vitest"
import { isCompleteSet, isCompleteSuperTiebreak, matchEndingMark, zoneMatchTally, type PlayedMatchRow } from "../matchTally"

const match = (score: string | null, overrides: Partial<PlayedMatchRow> = {}): PlayedMatchRow => ({
  participant_a_id: "a",
  participant_b_id: "b",
  winner_id: "a",
  score,
  is_walkover: false,
  ...overrides,
})
const ok = (setsA: number, setsB: number, gamesA: number, gamesB: number) => ({
  kind: "ok",
  tally: { setsA, setsB, gamesA, gamesB },
})

describe("set completo", () => {
  it.each([[6, 0], [6, 4], [4, 6], [7, 5], [7, 6], [6, 7]])("%i-%i está completo", (a, b) => {
    expect(isCompleteSet(a, b)).toBe(true)
  })
  it.each([[6, 5], [5, 5], [6, 6], [7, 4], [8, 6], [10, 8], [0, 0]])("%i-%i no", (a, b) => {
    expect(isCompleteSet(a, b)).toBe(false)
  })
  it("súper tie-break: a 10 con dos de diferencia", () => {
    for (const [a, b] of [[10, 0], [8, 10], [12, 10], [13, 15]]) expect(isCompleteSuperTiebreak(a, b)).toBe(true)
    for (const [a, b] of [[10, 9], [9, 7], [12, 9], [7, 6]]) expect(isCompleteSuperTiebreak(a, b)).toBe(false)
  })
})

const tally = (m: PlayedMatchRow) => zoneMatchTally(m, { cutSuperTiebreakCounts: true })

describe("zoneMatchTally", () => {
  it("partido en dos sets, gane quien gane", () => {
    expect(tally(match("6-4 7-5"))).toEqual(ok(2, 0, 13, 9))
    expect(tally(match("4-6 6-7", { winner_id: "b" }))).toEqual(ok(0, 2, 10, 13))
  })

  it("W.O.: 6-0 6-0 para el ganador, sin mirar el marcador", () => {
    expect(tally(match("6-0 6-0", { is_walkover: true }))).toEqual(ok(2, 0, 12, 0))
    expect(tally(match(null, { is_walkover: true, winner_id: "b" }))).toEqual(ok(0, 2, 0, 12))
  })

  it("súper tie-break: vale un set 7-6 y no suma sus puntos como games", () => {
    const superTiebreak = { third_set_is_super_tiebreak: true }
    expect(tally(match("6-4 3-6 10-8", superTiebreak))).toEqual(ok(2, 1, 16, 16))
    expect(tally(match("6-4 3-6 13-15", { ...superTiebreak, winner_id: "b" }))).toEqual(ok(1, 2, 15, 17))
    // Registrado como 7-6, la convención del panel.
    expect(tally(match("6-4 3-6 7-6", superTiebreak))).toEqual(ok(2, 1, 16, 16))
  })

  it("el dato manda sobre el puntaje: un tercer set normal suma sus games", () => {
    expect(tally(match("6-4 3-6 6-2", { third_set_is_super_tiebreak: false }))).toEqual(ok(2, 1, 15, 12))
    expect(tally(match("6-4 3-6 10-8", { third_set_is_super_tiebreak: false })).kind).toBe("unreadable")
    expect(tally(match("6-4 3-6 6-2", { third_set_is_super_tiebreak: true })).kind).toBe("unreadable")
  })

  it("sin el dato (migración 027 sin correr) vale el reglamento: en zonas es súper tie-break", () => {
    for (const third of ["7-6", "10-3", "7-3"]) {
      expect(tally(match(`6-4 3-6 ${third}`))).toEqual(ok(2, 1, 16, 16))
      expect(tally(match(`6-4 3-6 ${third}`, { third_set_is_super_tiebreak: null }))).toEqual(ok(2, 1, 16, 16))
    }
  })

  it("retiro: suman los sets completos y todos los games jugados", () => {
    const retired = { is_retirement: true }
    expect(tally(match("6-4 2-2", retired))).toEqual(ok(1, 0, 8, 6))
    // Se retira el que iba ganando.
    expect(tally(match("6-4 5-0", { ...retired, winner_id: "b" }))).toEqual(ok(1, 0, 11, 4))
    expect(tally(match("3-1", retired))).toEqual(ok(0, 0, 3, 1))
    expect(tally(match("6-4", retired))).toEqual(ok(1, 0, 6, 4))
    expect(tally(match(null, retired))).toEqual(ok(0, 0, 0, 0))
    expect(tally(match("6-4 4-6 3-2", { ...retired, third_set_is_super_tiebreak: false }))).toEqual(ok(1, 1, 13, 12))
  })

  it("súper tie-break cortado por retiro: cuenta 7-6 para el que siguió (S6)", () => {
    // 7-6 y 6-7 son puntos parciales: no se leen como un súper tie-break terminado.
    for (const third of ["5-3", "7-6", "6-7", "10-8"]) {
      for (const winner_id of ["a", "b"]) {
        const cut = match(`6-4 4-6 ${third}`, { is_retirement: true, third_set_is_super_tiebreak: true, winner_id })
        const expected = winner_id === "a" ? ok(2, 1, 17, 16) : ok(1, 2, 16, 17)
        expect(tally(cut), third).toEqual(expected)
        expect(tally({ ...cut, third_set_is_super_tiebreak: undefined }), third).toEqual(expected)
        // Hasta 2026 queda sin decidir, como estaba.
        expect(zoneMatchTally(cut, { cutSuperTiebreakCounts: false }), third).toEqual({ kind: "undecided" })
      }
    }
  })

  it("marcadores que no cierran: ilegibles, no se completan", () => {
    for (const score of [null, "", "6-4", "6-4 2-2", "6-4 4-6", "4-6 4-6", "x", "6-4 6-4 6-4 6-4"]) {
      expect(tally(match(score)).kind, String(score)).toBe("unreadable")
    }
    expect(tally(match("2-2 6-4", { is_retirement: true })).kind).toBe("unreadable")
    expect(tally(match("6-4 6-4", { winner_id: "otro" })).kind).toBe("unreadable")
  })
})

describe("matchEndingMark", () => {
  it("W.O. y Ret. van en el renglón del que perdió", () => {
    expect(matchEndingMark(match("6-0 6-0", { is_walkover: true }))).toEqual({ side: "B", label: "W.O." })
    expect(matchEndingMark(match("6-4 2-2", { is_retirement: true, winner_id: "b" }))).toEqual({ side: "A", label: "Ret." })
  })
  it("sin marca en un partido común o sin ganador", () => {
    expect(matchEndingMark(match("6-4 6-4"))).toBeNull()
    expect(matchEndingMark(match(null, { is_walkover: true, winner_id: null }))).toBeNull()
  })
})
