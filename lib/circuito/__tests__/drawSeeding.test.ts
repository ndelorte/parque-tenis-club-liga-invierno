import { describe, expect, it } from "vitest"
import { buildAnnualRanking } from "../buildAnnualRanking"
import {
  choiceForTie,
  choicesFromSeeds,
  mergeInDrawRanking,
  positionsBeforeDraw,
  resolveSeeding,
  setPick,
  type DrawEntrant,
  type SeedChoice,
} from "../drawSeeding"
import type { CategoryAmericano } from "../americanoPoints"
import type { CategoryTournament } from "../ranking12Months"

const single = (id: string): DrawEntrant => ({ playerId: id, player2Id: null, name: id.toUpperCase() })
const pair = (id: string, id2: string): DrawEntrant => ({ playerId: id, player2Id: id2, name: `${id} / ${id2}` })
const seeding = (entrants: DrawEntrant[], positions: Record<string, number>, choices: SeedChoice[] = []) =>
  resolveSeeding(entrants, { positions, choices }, 8)

function tournament(year: number, month: number, points: Record<string, number>, progress: CategoryTournament["progress"] = "finished") {
  return {
    editionId: `${year}-${month}`,
    editionName: `Torneo ${month}`,
    year,
    month,
    progress,
    points: Object.entries(points).map(([id, p]) => ({ playerId: id, playerName: id, points: p })),
  }
}

describe("Ranking justo antes del sorteo (S1)", () => {
  // Ana ganó en junio de 2026; Bea, en enero de 2027.
  const list = [
    tournament(2026, 3, { caro: 400 }),
    tournament(2026, 6, { ana: 1000, bea: 50 }),
    tournament(2027, 1, { ana: 200, bea: 800 }),
  ]
  const today = { year: 2027, month: 3, day: 1 }
  const before = (tournaments: CategoryTournament[], editionId: string, americanos: CategoryAmericano[] = []) =>
    positionsBeforeDraw({ tournaments, americanos }, editionId, today)

  it("usa el Ranking de 12 meses y no el anual: el orden de Ana y Bea se da vuelta", () => {
    const annual = buildAnnualRanking(
      list.filter((t) => t.year === 2027).flatMap((t) => t.points.map((p) => ({ ...p, editionId: t.editionId, editionName: "", month: t.month }))),
    )
    expect(annual.entries.map((e) => e.playerId)).toEqual(["bea", "ana"])
    const positions = before(list, "2027-3")
    expect(seeding(["ana", "bea", "caro", "dana"].map(single), positions).seeds).toEqual(["ana", "bea", "caro"])
  })

  it("los puntos del mismo mes del año anterior todavía cuentan, también al rehacerlo", () => {
    const first = before([...list, tournament(2027, 3, {}, "not_drawn")], "2027-3")
    const redo = before([...list, tournament(2027, 3, {}, "in_play")], "2027-3")
    expect(first).toEqual({ ana: 1, bea: 2, caro: 3 })
    expect(redo).toEqual(first)
    // Para cualquier otro torneo, con el de marzo ya sorteado, esos puntos salieron.
    expect(before([...list, tournament(2027, 3, {}, "in_play")], "2027-4")).toEqual({ ana: 1, bea: 2 })
  })

  it("los americanos vigentes ese día también cuentan", () => {
    const americano = (date: string): CategoryAmericano => ({
      americanoId: date, date, kind: "single", results: [{ playerId: "dana", playerName: "dana", step: "champion" }],
    })
    expect(before(list, "2027-3", [americano("2026-03-01")])).toEqual({ ana: 1, bea: 2, caro: 3, dana: 4 })
    expect(before(list, "2027-3", [americano("2026-02-28")])).toEqual({ ana: 1, bea: 2, caro: 3 })
  })
})

describe("puesto compartido (S2)", () => {
  it("sin empate no pregunta nada", () => {
    expect(seeding(["b", "a", "x"].map(single), { a: 1, b: 2 })).toEqual({ seeds: ["a", "b"], ties: [] })
  })

  it("dos con el mismo puesto: devuelve el empate y ningún preclasificado", () => {
    expect(seeding(["a", "b", "c"].map(single), { a: 1, b: 2, c: 2 })).toEqual({
      seeds: [],
      ties: [{ position: 2, firstSeed: 2, slots: 2, entrants: [{ id: "b", name: "B" }, { id: "c", name: "C" }] }],
    })
  })

  it("con la elección completa, ese es el orden", () => {
    const entrants = ["a", "b", "c", "d"].map(single)
    const positions = { a: 1, b: 2, c: 2, d: 2 }
    const among = ["b", "c", "d"]
    expect(seeding(entrants, positions, [{ picked: ["d", "b", "c"], among }]).seeds).toEqual(["a", "d", "b", "c"])
    // A medias no alcanza: falta decir quién va antes entre b y c.
    expect(seeding(entrants, positions, [{ picked: ["d"], among }]).ties).toHaveLength(1)
  })

  const ten = Array.from({ length: 10 }, (_, i) => `j${i + 1}`)
  it("en el corte de los 8 alcanza con decir quiénes entran", () => {
    const positions = Object.fromEntries(ten.map((id, i) => [id, i < 7 ? i + 1 : 8]))
    const [tie] = seeding(ten.map(single), positions).ties
    expect(tie).toMatchObject({ position: 8, firstSeed: 8, slots: 1 })
    expect(tie.entrants).toHaveLength(3)
    expect(seeding(ten.map(single), positions, [{ picked: ["j9"], among: ["j8", "j9", "j10"] }]).seeds.at(-1)).toBe("j9")
  })

  it("un empate después de los 8 no cambia nada: no se pregunta", () => {
    const positions = Object.fromEntries(ten.map((id, i) => [id, i < 8 ? i + 1 : 9]))
    expect(seeding(ten.map(single), positions)).toEqual({ seeds: ten.slice(0, 8), ties: [] })
  })

  it("comparten puesto en el Ranking, pero solo uno se anotó: no hay empate", () => {
    expect(seeding(["a", "c"].map(single), { a: 1, b: 1, c: 3 })).toEqual({ seeds: ["a", "c"], ties: [] })
  })

  it("dobles: cuenta el mejor de la pareja, y ahí también puede haber empate", () => {
    const pairs = [pair("a", "z"), pair("y", "b"), pair("c", "d")]
    expect(seeding(pairs, { a: 5, b: 1, c: 3, d: 4 }).seeds).toEqual(["y", "c", "a"])
    expect(seeding(pairs, { a: 1, b: 1, c: 3 }).ties[0].entrants).toEqual([
      { id: "a", name: "a / z" },
      { id: "y", name: "y / b" },
    ])
  })

  it("«A confirmar» nunca es preclasificado ni entra en un empate", () => {
    const place = { playerId: null, player2Id: null, name: "A confirmar" }
    expect(seeding([place, single("a"), place], { a: 1 })).toEqual({ seeds: ["a"], ties: [] })
  })

  it("al rehacer vale lo ya elegido; si aparece alguien nuevo en ese puesto, se pregunta de nuevo", () => {
    const choices = [{ picked: ["c", "b"], among: ["b", "c"] }]
    const positions = { b: 1, c: 1, d: 1 }
    expect(seeding(["b", "c"].map(single), positions, choices).seeds).toEqual(["c", "b"])
    expect(seeding(["b", "c", "d"].map(single), positions, choices).ties[0].entrants).toHaveLength(3)
    // Vale la última elección.
    const all = [...choices, { picked: ["d", "b", "c"], among: ["b", "c", "d"] }]
    expect(seeding(["b", "c", "d"].map(single), positions, all).seeds).toEqual(["d", "b", "c"])
  })
})

describe("nadie de la categoría tiene puntos", () => {
  const entrants = ["a", "b", "c", "d"].map(single)

  it("sin elegir, no hay preclasificados y no frena el sorteo", () => {
    expect(seeding(entrants, {})).toEqual({ seeds: [], ties: [] })
  })

  it("los elige el organizador, los que quiera; al rehacer siguen siendo esos", () => {
    const choices = [{ picked: ["c", "a"], among: ["a", "b", "c", "d"] }]
    expect(seeding(entrants, { z: 1 }, choices).seeds).toEqual(["c", "a"])
    expect(seeding([...entrants, single("e")], {}, choices).seeds).toEqual(["c", "a"])
    expect(seeding(entrants.slice(0, 2), {}, choices).seeds).toEqual(["a"])
  })

  it("si alguien tiene puntos, manda el Ranking", () => {
    expect(seeding(entrants, { b: 7 }, [{ picked: ["c"], among: ["a", "b", "c", "d"] }]).seeds).toEqual(["b"])
  })
})

it("sin el Ranking guardado, el sorteo anterior define los empates", () => {
  const before = [
    { playerId: "a", seed: 2 },
    { playerId: "b", seed: 1 },
    { playerId: "c", seed: null },
    { playerId: null, seed: null },
  ]
  const choices = choicesFromSeeds(before)
  expect(seeding(["a", "b"].map(single), { a: 1, b: 1 }, choices).seeds).toEqual(["b", "a"])
  expect(seeding(["a", "b", "nuevo"].map(single), { a: 1, b: 1, nuevo: 1 }, choices).ties).toHaveLength(1)
  expect(choicesFromSeeds([{ playerId: "a", seed: null }])).toEqual([])
})

describe("choiceForTie", () => {
  const entrants = ["a", "b", "c"].map((id) => ({ id, name: id }))

  it("está completa cuando se llenaron los lugares; el último sale solo", () => {
    expect(choiceForTie({ slots: 3, entrants }, ["b"])).toBeNull()
    expect(choiceForTie({ slots: 3, entrants }, ["b", "a"])).toEqual({ picked: ["b", "a", "c"], among: ["a", "b", "c"] })
    expect(choiceForTie({ slots: 1, entrants }, ["c"])).toEqual({ picked: ["c"], among: ["a", "b", "c"] })
    expect(choiceForTie({ slots: 2, entrants }, ["c"])).toBeNull()
  })
})

it("setPick: elegir a alguien que estaba más abajo lo saca de ahí; vaciar un lugar vacía los siguientes", () => {
  expect(setPick(["a", "b", "c"], 0, "c")).toEqual(["c", "b"])
  expect(setPick(["a"], 1, "b")).toEqual(["a", "b"])
  expect(setPick(["a", "b", "c"], 1, "")).toEqual(["a"])
})

it("al unificar dos fichas queda el mejor puesto", () => {
  const choices = [{ picked: ["x"], among: ["x", "y"] }]
  expect(mergeInDrawRanking({ positions: { x: 5, y: 5 }, choices }, "k", "x")).toEqual({
    positions: { k: 5, y: 5 },
    choices: [{ picked: ["k"], among: ["k", "y"] }],
  })
  expect(mergeInDrawRanking({ positions: { k: 2 }, choices: [] }, "k", "x").positions).toEqual({ k: 2 })
})
