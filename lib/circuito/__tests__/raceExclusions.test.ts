import { describe, expect, it } from "vitest"
import type { AnnualRanking } from "../buildAnnualRanking"
import { buildRaceControl, raceWithout } from "../raceExclusions"

const race = (...points: number[]): AnnualRanking => ({
  tournaments: [],
  entries: points.map((p, i) => ({
    playerId: `p${i + 1}`,
    playerName: `Jugador ${i + 1}`,
    points: p,
    tournamentsPlayed: 1,
    tournamentsWon: 0,
    pointsByEdition: {},
  })),
})
const ten = race(100, 90, 80, 70, 60, 50, 40, 30, 20, 10)
const ids = (rows: { playerId: string }[]) => rows.map((r) => r.playerId)

describe("sacar a alguien de la Carrera", () => {
  it("clasifica el siguiente y los puntos de los demás no cambian", () => {
    const control = buildRaceControl(ten, ["p3"])
    expect(ids(control.qualifiers)).toEqual(["p1", "p2", "p4", "p5", "p6", "p7", "p8", "p9"])
    expect(control.qualifiers.map((q) => q.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(control.qualifiers.at(-1)).toMatchObject({ points: 20, tied: false })
    expect(control.excluded).toEqual([{ playerId: "p3", name: "Jugador 3", points: 80 }])
  })

  it("al devolverlo vuelve a su lugar", () => {
    expect(raceWithout(ten, [])).toBe(ten)
    expect(ids(buildRaceControl(ten, []).qualifiers)).toEqual(["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"])
  })

  it("no modifica la Carrera que recibe", () => {
    const before = structuredClone(ten)
    raceWithout(ten, ["p1"])
    expect(ten).toEqual(before)
  })

  it("un empate en el corte muestra a todos los empatados, sin clasificar a ninguno", () => {
    const tied = race(100, 90, 80, 70, 60, 50, 40, 30, 30, 10)
    const { qualifiers } = buildRaceControl(tied, [])
    expect(qualifiers).toHaveLength(9)
    expect(ids(qualifiers.filter((q) => q.tied))).toEqual(["p8", "p9"])
  })

  it("alguien afuera que no tiene puntos en el año no se lista", () => {
    expect(buildRaceControl(ten, ["otro"]).excluded).toEqual([])
  })
})
