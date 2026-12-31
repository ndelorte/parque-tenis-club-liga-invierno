import { describe, expect, it } from "vitest"
import type { AnnualRankingRow } from "../buildAnnualRanking"
import { buildAnnualRanking } from "../buildAnnualRanking"
import { buildTwelveMonthRanking, type CategoryTournament } from "../ranking12Months"
import {
  buildRaceTable,
  buildRankingTable,
  rankingCategories,
  resolveRankingTab,
  selectRankingCategory,
} from "../rankingView"

// Carrera con un torneo por mes: puntos de cada jugador en enero (Grand Slam), febrero, …
function race(points: Record<string, (number | null)[]>) {
  const rows: AnnualRankingRow[] = Object.entries(points).flatMap(([id, months]) =>
    months.flatMap((value, i) =>
      value === null
        ? []
        : [{ playerId: id, playerName: `Jugador ${id}`, editionId: `e${i + 1}`, editionName: `Torneo ${i + 1}`, month: i + 1, points: value }],
    ),
  )
  return buildRaceTable(buildAnnualRanking(rows))
}
// n jugadores con puntos distintos, de mayor a menor.
const distinct = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i + 1}`, [null, 1000 - i]]))

describe("resolveRankingTab", () => {
  it("sin parámetros, el Ranking de hoy; ?tabla=carrera, la Carrera del año", () => {
    expect(resolveRankingTab({}, 2027)).toEqual({ tab: "ranking", year: 2027 })
    expect(resolveRankingTab({ tabla: "carrera" }, 2027)).toEqual({ tab: "carrera", year: 2027 })
    for (const tabla of ["", "otra", ["carrera", "carrera"]]) expect(resolveRankingTab({ tabla }, 2027).tab).toBe("ranking")
  })
  it("un año anterior es siempre su Carrera: valen los links viejos ?anio=", () => {
    expect(resolveRankingTab({ anio: "2026" }, 2027)).toEqual({ tab: "carrera", year: 2026 })
    expect(resolveRankingTab({ anio: "2026", tabla: "ranking" }, 2027)).toEqual({ tab: "carrera", year: 2026 })
    expect(resolveRankingTab({ anio: "2099" }, 2027)).toEqual({ tab: "ranking", year: 2027 })
  })
})

describe("categorías del selector", () => {
  const plus50 = { name: "Caballeros +50", slug: "caballeros-mas50-single", type: "single" as const, year: 2026 }
  const tercera = { name: "Caballeros Tercera", slug: "caballeros-tercera-single", type: "single" as const, year: 2026 }
  const damas = { name: "Damas Primera", slug: "damas-primera-single", type: "single" as const, year: 2026 }

  it("cada una una vez, en el orden fijo; +50 de 2026 es +50 Primera", () => {
    const newPlus50 = { ...plus50, name: "Caballeros +50 Primera", slug: "caballeros-mas50-primera-single", year: 2027 }
    const found = [damas, newPlus50, plus50, tercera, { ...tercera, year: 2027 }]
    expect(rankingCategories(found, 2027).map((c) => c.name)).toEqual([
      "Caballeros Tercera",
      "Caballeros +50 Primera",
      "Damas Primera",
    ])
    expect(rankingCategories([plus50], 2027)[0].name).toBe("Caballeros +50 Primera")
  })
  it("en 2026 +50 conserva su nombre y su lugar", () => {
    expect(rankingCategories([damas, plus50, tercera], 2026).map((c) => c.name)).toEqual([
      "Caballeros Tercera",
      "Caballeros +50",
      "Damas Primera",
    ])
  })
  it("una categoría agregada a mano aparece al final", () => {
    const extra = { name: "Caballeros +60", slug: "caballeros-mas60-single", type: "single" as const, year: 2027 }
    expect(rankingCategories([extra, damas], 2027).map((c) => c.slug)).toEqual([damas.slug, extra.slug])
  })
  it("elige la pedida, también con el slug viejo; si no está, la primera", () => {
    const categories = rankingCategories([damas, plus50, tercera], 2027)
    expect(selectRankingCategory(categories, "damas-primera-single")?.slug).toBe("damas-primera-single")
    expect(selectRankingCategory(categories, "caballeros-mas50-single")?.slug).toBe("caballeros-mas50-primera-single")
    for (const requested of [undefined, "no-existe", ["damas-primera-single"]])
      expect(selectRankingCategory(categories, requested)?.slug).toBe("caballeros-tercera-single")
    expect(selectRankingCategory([], "damas-primera-single")).toBeNull()
  })
})

describe("buildRaceTable", () => {
  it("el 1 destacado, del 2 al 8 grandes, del 9 en adelante compacto y el corte debajo del 8", () => {
    const table = race(distinct(10))
    expect(table.rows.map((r) => r.band)).toEqual(["first", ...Array(7).fill("top"), "rest", "rest"])
    expect(table.cut).toEqual({ afterRow: 8, tiedPosition: null })
    expect(table.sharedLead).toBe(false)
  })
  it("con menos de 8, el corte va al final; sin nadie, no hay fila donde ponerlo", () => {
    expect(race(distinct(3)).cut).toEqual({ afterRow: 3, tiedPosition: null })
    expect(race({})).toMatchObject({ rows: [], columns: [], cut: { afterRow: 0 } })
  })
  it("empate total en el corte: comparten puesto, se ven iguales y la línea va debajo de todos", () => {
    const points = { ...distinct(6), a: [null, 50], b: [null, 50], c: [null, 50], d: [null, 40] }
    const table = race(points)
    expect(table.rows.slice(6).map((r) => [r.position, r.band])).toEqual([[7, "top"], [7, "top"], [7, "top"], [10, "rest"]])
    expect(table.cut).toEqual({ afterRow: 9, tiedPosition: 7 })
  })
  it("un empate que no cruza el corte no lo mueve", () => {
    const table = race({ ...distinct(6), a: [null, 50], b: [null, 50], c: [null, 40] })
    expect(table.cut).toEqual({ afterRow: 8, tiedPosition: null })
  })
  it("puesto 1 compartido", () => {
    const table = race({ a: [null, 50], b: [null, 50], c: [null, 40] })
    expect(table.rows.map((r) => [r.position, r.band])).toEqual([[1, "first"], [1, "first"], [3, "top"]])
    expect(table.sharedLead).toBe(true)
  })
  it("desglose: puntos por torneo, null donde no sumó y Grand Slam marcado", () => {
    const table = race({ a: [2000, null, 100], b: [100, 50, null] })
    expect(table.columns).toEqual([
      { id: "e1", month: "Enero", name: "Torneo 1", isGrandSlam: true },
      { id: "e2", month: "Febrero", name: "Torneo 2", isGrandSlam: false },
      { id: "e3", month: "Marzo", name: "Torneo 3", isGrandSlam: false },
    ])
    expect(table.rows.map((r) => [r.tournaments, r.points, r.breakdown])).toEqual([
      [2, 2100, [2000, null, 100]],
      [2, 150, [100, 50, null]],
    ])
  })
})

describe("buildRankingTable", () => {
  it("sin corte, con el año en cada mes y los puestos del cálculo", () => {
    const tournament = (year: number, month: number, points: Record<string, number>): CategoryTournament => ({
      editionId: `${year}-${month}`,
      editionName: `Torneo ${month}`,
      year,
      month,
      progress: "finished",
      points: Object.entries(points).map(([playerId, value]) => ({ playerId, playerName: playerId, points: value })),
    })
    const table = buildRankingTable(
      buildTwelveMonthRanking(
        { tournaments: [tournament(2027, 1, { a: 100, b: 100 }), tournament(2026, 9, { c: 2000 })], americanos: [] },
        { year: 2027, month: 2, day: 1 },
      ),
    )
    expect(table.cut).toBeNull()
    expect(table.columns.map((c) => [c.month, c.isGrandSlam])).toEqual([["Sep 2026", true], ["Ene 2027", true]])
    expect(table.rows.map((r) => [r.name, r.position, r.breakdown])).toEqual([
      ["c", 1, [2000, null]],
      ["a", 2, [null, 100]],
      ["b", 2, [null, 100]],
    ])
  })
})

describe("americanos en el desglose", () => {
  const americano = (date: string, results: Record<string, "champion" | "participant">) => ({
    americanoId: date,
    date,
    kind: "single" as const,
    results: Object.entries(results).map(([id, step]) => ({ playerId: id, playerName: id, step })),
  })
  const table = buildRankingTable(
    buildTwelveMonthRanking(
      {
        tournaments: [
          {
            editionId: "e",
            editionName: "Torneo",
            year: 2027,
            month: 2,
            progress: "finished",
            points: [{ playerId: "a", playerName: "a", points: 50 }],
          },
        ],
        americanos: [
          americano("2027-03-26", { b: "champion" }),
          americano("2027-04-02", { b: "participant" }),
          americano("2027-05-25", { b: "champion" }),
          americano("2027-06-20", { b: "champion" }),
        ],
      },
      { year: 2027, month: 7, day: 1 },
    ),
  )

  it("fecha, escalón y puntos; el que queda afuera por el tope, al final y marcado", () => {
    const row = table.rows.find((r) => r.name === "b")!
    expect([row.points, row.tournaments, row.breakdown]).toEqual([750, 0, [null]])
    expect(row.americanos).toEqual([
      { id: "2027-06-20", points: 250, detail: "20 jun · Campeón", counts: true },
      { id: "2027-05-25", points: 250, detail: "25 may · Campeón", counts: true },
      { id: "2027-03-26", points: 250, detail: "26 mar · Campeón", counts: true },
      { id: "2027-04-02", points: 10, detail: "2 abr · Participó", counts: false },
    ])
  })

  it("quien no jugó ninguno no tiene bloque", () => {
    expect(table.rows.find((r) => r.name === "a")!.americanos).toEqual([])
  })
})
