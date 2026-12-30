import { describe, expect, it } from "vitest"
import { buildAnnualRanking } from "../buildAnnualRanking"
import { masterQualifiers } from "../masterQualifiers"

// Carrera de un solo torneo, con los puntos de cada jugador.
const race = (points: number[]) =>
  buildAnnualRanking(
    points.map((p, i) => ({
      playerId: `p${i + 1}`,
      playerName: `Jugador ${String(i + 1).padStart(2, "0")}`,
      editionId: "e",
      editionName: "Argentina Open",
      month: 2,
      points: p,
    })),
  ).entries
const ids = (entries: { playerId: string }[]) => entries.map((e) => e.playerId)

describe("masterQualifiers", () => {
  it("los 8 primeros de la Carrera", () => {
    const { qualified, tiedAtCut } = masterQualifiers(race([100, 90, 80, 70, 60, 50, 40, 30, 20, 10]))
    expect(ids(qualified)).toEqual(["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"])
    expect(tiedAtCut).toEqual([])
  })

  it("con menos de 8, todos", () => {
    expect(masterQualifiers(race([100, 50])).qualified).toHaveLength(2)
    expect(masterQualifiers([]).qualified).toEqual([])
  })

  it("empate total en el corte: no elige por orden alfabético", () => {
    const { qualified, tiedAtCut } = masterQualifiers(race([100, 90, 80, 70, 60, 50, 30, 30, 30, 10]))
    expect(ids(qualified)).toEqual(["p1", "p2", "p3", "p4", "p5", "p6"])
    expect(ids(tiedAtCut)).toEqual(["p7", "p8", "p9"])
  })

  it("un empate que no cruza el corte no molesta", () => {
    expect(masterQualifiers(race([100, 90, 80, 70, 60, 50, 30, 30, 20])).qualified).toHaveLength(8)
  })
})
