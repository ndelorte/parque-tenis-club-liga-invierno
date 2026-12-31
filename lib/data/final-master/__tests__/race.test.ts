import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ excluded: [] as string[], fails: "", americanos: [] as object[] }))
const points: Record<string, number> = { ana: 100, bea: 300, cata: 200 }

vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({}) }))
vi.mock("@/lib/data/circuito/ranking12Months", () => ({
  getCategoryScores: async (slug: string) => {
    if (state.fails === "torneos") throw new Error("sin datos")
    const tournaments = [
      {
        editionId: "e", editionName: "Argentina Open", month: 2, year: 2027, slug,
        points: Object.entries(points).map(([playerId, p]) => ({ playerId, playerName: playerId, points: p })),
      },
      // El año anterior no cuenta en la Carrera.
      { editionId: "v", editionName: "Paris Open", month: 11, year: 2026, points: [{ playerId: "ana", playerName: "ana", points: 900 }] },
    ]
    return { tournaments, americanos: state.americanos }
  },
}))
vi.mock("@/lib/data/circuito/raceExclusions", () => ({
  getRaceExclusions: async () => {
    if (state.fails === "fuera") throw new Error("sin datos")
    return state.excluded
  },
}))
vi.mock("@/lib/data/circuito/ranking", () => ({
  getAnnualCircuitRanking: async () => ({ tournaments: [], entries: [{ playerId: "ana", points: 5 }, { playerId: "bea", points: 3 }] }),
}))

import { getMasterRace, rankFinalMasterEntries } from "@/lib/data/final-master"

const entrants = ["ana", "bea", "cata"].map((id, i) => ({
  id: `i-${id}`, category_id: "c", name: id, group_name: null, player_id: id, player_2_id: null, display_order: i + 1,
}))
const order = async (year: number) => (await rankFinalMasterEntries(entrants, "damas-primera-single", year)).map((e) => [e.name, e.rankingPoints])

beforeEach(() => Object.assign(state, { excluded: [], fails: "", americanos: [] }))

describe("orden de los inscriptos de un Master (S8)", () => {
  it("desde 2027 sale de la Carrera del año", async () => {
    expect(await order(2027)).toEqual([["bea", 300], ["cata", 200], ["ana", 100]])
  })

  it("también cuentan los americanos de ese año", async () => {
    const results = [{ playerId: "ana", playerName: "ana", step: "champion" }]
    state.americanos = ["2027-03-26", "2026-10-11"].map((date) => ({ americanoId: date, date, kind: "single", results }))
    expect(await order(2027)).toEqual([["ana", 350], ["bea", 300], ["cata", 200]])
  })

  it("no cuentan los puntos de quien el organizador sacó de la Carrera", async () => {
    state.excluded = ["bea"]
    expect((await getMasterRace("damas-primera-single", 2027)).map((e) => e.playerId)).toEqual(["cata", "ana"])
    expect(await order(2027)).toEqual([["cata", 200], ["ana", 100], ["bea", 0]])
  })

  it.each(["torneos", "fuera"])("si no se puede leer (%s), falla: no se ordena como si nadie tuviera puntos", async (what) => {
    state.fails = what
    await expect(order(2027)).rejects.toThrow()
  })

  it("en 2026 sigue saliendo del ranking anual", async () => {
    expect(await order(2026)).toEqual([["ana", 5], ["bea", 3], ["cata", 0]])
  })
})
