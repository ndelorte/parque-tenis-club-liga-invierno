import { describe, expect, it } from "vitest"
import { groupRegularFixtureByRound, isSeriesDone, seriesResultLabel } from "../fixtureRounds"

const round = (id: string, round_number: number, series: string[], phase = "regular", name = `Fecha ${round_number}`) => ({
  id,
  phase,
  round_number,
  name,
  series,
})

describe("groupRegularFixtureByRound", () => {
  it("agrupa por fecha en orden de número de fecha", () => {
    const groups = groupRegularFixtureByRound([round("r3", 3, ["c"]), round("r1", 1, ["a", "b"]), round("r2", 2, ["d"])])
    expect(groups.map((g) => [g.roundNumber, g.label, g.series])).toEqual([
      [1, "Fecha 1", ["a", "b"]],
      [2, "Fecha 2", ["d"]],
      [3, "Fecha 3", ["c"]],
    ])
  })

  it("deja afuera los playoffs y las fechas sin series", () => {
    const groups = groupRegularFixtureByRound([round("r1", 1, ["a"]), round("q", 2, ["x"], "quarterfinal"), round("r3", 3, [])])
    expect(groups.map((g) => g.roundId)).toEqual(["r1"])
  })

  it("conserva el orden de las series dentro de la fecha y no muta la entrada", () => {
    const input = [round("r2", 2, ["z", "y"]), round("r1", 1, ["b", "a"])]
    const groups = groupRegularFixtureByRound(input)
    expect(groups[1].series).toEqual(["z", "y"])
    expect(input.map((r) => r.id)).toEqual(["r2", "r1"])
  })

  it("si la fecha no tiene nombre usa Fecha N", () => {
    expect(groupRegularFixtureByRound([round("r4", 4, ["a"], "regular", "  ")])[0].label).toBe("Fecha 4")
  })

  it("sin rondas devuelve una lista vacía", () => {
    expect(groupRegularFixtureByRound([])).toEqual([])
  })
})

describe("isSeriesDone / seriesResultLabel", () => {
  it("jugada o WO cuentan como terminadas", () => {
    expect(isSeriesDone("completed")).toBe(true)
    expect(isSeriesDone("walkover")).toBe(true)
    for (const s of ["scheduled", "rescheduled", "in_progress", "cancelled"]) expect(isSeriesDone(s)).toBe(false)
  })

  it("resultado en canchas o WO", () => {
    expect(seriesResultLabel({ is_general_walkover: false, home_courts_won: 2, away_courts_won: 1 })).toBe("2–1")
    expect(seriesResultLabel({ is_general_walkover: false })).toBe("0–0")
    expect(seriesResultLabel({ is_general_walkover: true, home_courts_won: 3, away_courts_won: 0 })).toBe("WO")
  })
})
