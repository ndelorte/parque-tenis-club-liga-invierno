import { describe, expect, it } from "vitest"
import { CIRCUITO_CATEGORIES_2027, CIRCUITO_FIXED_CATEGORIES } from "../fixedCategories"
import { masterQualifiers } from "../masterQualifiers"
import { buildRace, buildTwelveMonthRanking, rankingCategorySlug, type CategoryScores, type CategoryTournament } from "../ranking12Months"

function tournament(
  year: number,
  month: number,
  points: Record<string, number>,
  progress: CategoryTournament["progress"] = "finished",
): CategoryTournament {
  return {
    editionId: `${year}-${month}`,
    editionName: `Torneo ${month}`,
    year,
    month,
    progress,
    points: Object.entries(points).map(([id, p]) => ({ playerId: id, playerName: id, points: p })),
  }
}

// Sin americanos: tienen su propio test (americanoPoints.test.ts).
const scores = (tournaments: CategoryTournament[]): CategoryScores => ({ tournaments, americanos: [] })
const totals = (tournaments: CategoryTournament[], year: number, month: number) =>
  Object.fromEntries(buildTwelveMonthRanking(scores(tournaments), { year, month, day: 1 }).entries.map((e) => [e.playerId, e.points]))
const positions = (tournaments: CategoryTournament[], year: number, month: number) =>
  buildTwelveMonthRanking(scores(tournaments), { year, month, day: 1 }).entries.map((e) => [e.position, e.playerId])

describe("ventana de 12 meses", () => {
  const march2026 = tournament(2026, 3, { ana: 1000 })
  const april2026 = tournament(2026, 4, { ana: 400 })

  it("suma los torneos de los dos años", () => {
    expect(totals([march2026, april2026, tournament(2027, 1, { ana: 200 })], 2027, 2)).toEqual({ ana: 1600 })
  })

  it("los del mismo mes valen hasta que se sortea el cuadro", () => {
    expect(totals([march2026, april2026], 2027, 3)).toEqual({ ana: 1400 })
    expect(totals([march2026, april2026, tournament(2027, 3, {}, "not_drawn")], 2027, 3)).toEqual({ ana: 1400 })
  })

  it("salen al sortearlo, antes de que nadie sume", () => {
    expect(totals([march2026, april2026, tournament(2027, 3, {}, "in_play")], 2027, 3)).toEqual({ ana: 400 })
  })

  it("salen los de todos, también los de quien no se anotó", () => {
    const list = [tournament(2026, 3, { ana: 1000, bea: 650 }), tournament(2027, 3, { bea: 50 }, "in_play")]
    expect(totals(list, 2027, 3)).toEqual({ bea: 50 })
  })

  it("terminado el torneo, solo cuentan los nuevos", () => {
    expect(totals([march2026, tournament(2027, 3, { ana: 200 })], 2027, 3)).toEqual({ ana: 200 })
  })

  it("si no se juega, caen igual al terminar el mes", () => {
    expect(totals([march2026, april2026], 2027, 4)).toEqual({ ana: 400 })
    expect(totals([march2026, tournament(2027, 3, {}, "not_drawn")], 2027, 4)).toEqual({})
  })

  it("un torneo de otro mes no los saca", () => {
    expect(totals([april2026, tournament(2027, 3, {}, "in_play")], 2027, 3)).toEqual({ ana: 400 })
  })

  it("un torneo que sigue en juego al mes siguiente sigue contando", () => {
    const list = [march2026, tournament(2027, 3, { ana: 200 }, "in_play"), april2026]
    expect(totals(list, 2027, 4)).toEqual({ ana: 600 })
  })

  it("sorteado unos días antes de su mes: ya reemplaza al del año anterior", () => {
    const list = [tournament(2026, 1, { ana: 2000 }), tournament(2027, 1, { bea: 200 }, "in_play")]
    expect(totals(list, 2026, 12)).toEqual({ bea: 200 })
  })

  it("no cuenta torneos viejos ni ediciones de prueba de años lejanos", () => {
    const list = [tournament(2025, 12, { ana: 50 }), tournament(2099, 3, { ana: 50 }), tournament(2027, 5, { ana: 50 })]
    expect(totals([...list, march2026], 2027, 1)).toEqual({ ana: 1000 })
  })

  it("quien no tiene puntos en la ventana no aparece", () => {
    expect(buildTwelveMonthRanking(scores([]), { year: 2027, month: 1, day: 1 })).toEqual({ entries: [], tournaments: [] })
    expect(totals([tournament(2027, 1, { ana: 0 })], 2027, 1)).toEqual({})
  })

  it("los torneos van en orden cronológico entre los dos años", () => {
    const { tournaments } = buildTwelveMonthRanking(
      scores([tournament(2027, 1, { ana: 50 }), tournament(2026, 12, { ana: 50 }), tournament(2026, 2, { ana: 50 })]),
      { year: 2027, month: 1, day: 1 },
    )
    expect(tournaments.map((t) => [t.year, t.month])).toEqual([[2026, 2], [2026, 12], [2027, 1]])
  })
})

describe("desempate, contado dentro de los 12 meses", () => {
  it("primero menos torneos jugados", () => {
    const list = [tournament(2026, 6, { ana: 200, bea: 400 }), tournament(2026, 8, { ana: 200 })]
    expect(positions(list, 2027, 1)).toEqual([[1, "bea"], [2, "ana"]])
  })

  it("los torneos que ya cayeron no cuentan como jugados", () => {
    const list = [tournament(2026, 3, { bea: 50 }), tournament(2026, 6, { ana: 200, bea: 400 }), tournament(2026, 8, { ana: 200 })]
    expect(positions(list, 2027, 4)).toEqual([[1, "bea"], [2, "ana"]])
  })

  it("después más torneos ganados, y los que ya cayeron tampoco cuentan", () => {
    // Las dos suman 1050 en dos torneos; Bea fue campeona de uno.
    const list = [tournament(2026, 6, { ana: 650, bea: 1000 }), tournament(2026, 8, { ana: 400, bea: 50 })]
    expect(positions(list, 2027, 1)).toEqual([[1, "bea"], [2, "ana"]])

    const dropped = [tournament(2026, 2, { bea: 1000 }), tournament(2026, 6, { ana: 400, bea: 400 })]
    expect(positions(dropped, 2027, 3)).toEqual([[1, "ana"], [1, "bea"]])
  })

  it("si sigue el empate comparten puesto, y el siguiente no lo ocupa", () => {
    const list = [tournament(2026, 6, { ana: 1000, bea: 400, caro: 400, dana: 400, eva: 200 })]
    expect(positions(list, 2027, 1)).toEqual([[1, "ana"], [2, "bea"], [2, "caro"], [2, "dana"], [5, "eva"]])
  })
})

describe("Carrera", () => {
  const list = [
    tournament(2026, 12, { ana: 1000 }),
    tournament(2027, 1, { ana: 200, bea: 2000 }),
    tournament(2027, 2, { ana: 400 }, "in_play"),
  ]

  it("suma desde enero, también el torneo en juego", () => {
    expect(buildRace(scores(list), 2027).entries.map((e) => [e.playerId, e.points])).toEqual([["bea", 2000], ["ana", 600]])
  })

  it("define a los 8 de los Master", () => {
    const many = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`p${i}`, 1000 - i]))
    expect(masterQualifiers(buildRace(scores([tournament(2027, 1, many)]), 2027).entries).qualified).toHaveLength(8)
  })
})

describe("rankingCategorySlug", () => {
  it("los puntos de +50 de 2026 cuentan en +50 Primera", () => {
    expect(rankingCategorySlug("caballeros-mas50-single", 2026)).toBe("caballeros-mas50-primera-single")
    expect(rankingCategorySlug("caballeros-mas50-single", 2027)).toBe("caballeros-mas50-single")
  })

  it("las demás conservan su Ranking, y ninguna de 2026 alimenta a una categoría nueva", () => {
    const from2026 = CIRCUITO_FIXED_CATEGORIES.map((c) => rankingCategorySlug(c.slug, 2026))
    expect(CIRCUITO_CATEGORIES_2027.map((c) => c.slug).filter((slug) => !from2026.includes(slug))).toEqual([
      "caballeros-mas50-segunda-single",
      "damas-intermedia-single",
      "damas-intermedia-dobles",
      "mixto-primera-dobles",
      "mixto-segunda-dobles",
    ])
    for (const { slug } of CIRCUITO_CATEGORIES_2027) expect(rankingCategorySlug(slug, 2027)).toBe(slug)
  })
})
