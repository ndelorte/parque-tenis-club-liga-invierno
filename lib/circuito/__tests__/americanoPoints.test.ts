import { describe, expect, it } from "vitest"
import type { CalendarDay } from "@/lib/dates/argentina"
import { isAmericanoInWindow, type CategoryAmericano } from "../americanoPoints"
import type { AmericanoStep } from "../americanos"
import { masterQualifiers } from "../masterQualifiers"
import { buildRace, buildTwelveMonthRanking, type CategoryTournament } from "../ranking12Months"
import { buildRaceTable, buildRankingTable } from "../rankingView"

function americano(date: string, steps: Record<string, AmericanoStep>, id = date): CategoryAmericano {
  return {
    americanoId: id,
    date,
    kind: "single",
    results: Object.entries(steps).map(([playerId, step]) => ({ playerId, playerName: playerId, step })),
  }
}
function tournament(year: number, month: number, points: Record<string, number>): CategoryTournament {
  return {
    editionId: `${year}-${month}`,
    editionName: `Torneo ${month}`,
    year,
    month,
    progress: "finished",
    points: Object.entries(points).map(([id, p]) => ({ playerId: id, playerName: id, points: p })),
  }
}
const day = (key: string): CalendarDay => {
  const [year, month, d] = key.split("-").map(Number)
  return { year, month, day: d }
}
const rankingAt = (today: string, americanos: CategoryAmericano[], tournaments: CategoryTournament[] = []) =>
  buildTwelveMonthRanking({ tournaments, americanos }, day(today)).entries
const pointsAt = (today: string, americanos: CategoryAmericano[], tournaments: CategoryTournament[] = []) =>
  Object.fromEntries(rankingAt(today, americanos, tournaments).map((e) => [e.playerId, e.points]))
const race = (year: number, americanos: CategoryAmericano[], tournaments: CategoryTournament[] = []) =>
  buildRace({ tournaments, americanos }, year).entries

describe("tope: cuentan los 3 mejores (A6)", () => {
  // En orden de fecha: 10, 250, 50, 160 y 100.
  const played = [
    americano("2027-03-26", { ana: "participant" }),
    americano("2027-04-10", { ana: "champion" }),
    americano("2027-05-10", { ana: "quarterfinal" }),
    americano("2027-06-20", { ana: "runner_up" }),
    americano("2027-07-10", { ana: "semifinal" }),
  ]

  it.each([
    [2, 260],
    [3, 310],
    [4, 460],
    [5, 510],
  ])("con %i americanos suma %i, igual en las dos tablas", (count, points) => {
    const some = played.slice(0, count)
    expect(pointsAt("2027-12-01", some)).toEqual({ ana: points })
    expect(race(2027, some)[0].points).toBe(points)
  })

  it("devuelve cada uno con fecha, escalón, puntos y si cuenta, de más a menos puntos", () => {
    expect(rankingAt("2027-12-01", played)[0].americanos).toEqual([
      { americanoId: "2027-04-10", date: "2027-04-10", kind: "single", step: "champion", points: 250, counts: true },
      { americanoId: "2027-06-20", date: "2027-06-20", kind: "single", step: "runner_up", points: 160, counts: true },
      { americanoId: "2027-07-10", date: "2027-07-10", kind: "single", step: "semifinal", points: 100, counts: true },
      { americanoId: "2027-05-10", date: "2027-05-10", kind: "single", step: "quarterfinal", points: 50, counts: false },
      { americanoId: "2027-03-26", date: "2027-03-26", kind: "single", step: "participant", points: 10, counts: false },
    ])
  })

  it("con puntos iguales en el corte cuenta el más reciente, y a igual fecha el de menor id, en cualquier orden de lectura", () => {
    const list = [
      americano("2027-03-01", { ana: "champion" }),
      americano("2027-04-01", { ana: "semifinal" }),
      americano("2027-05-01", { ana: "semifinal" }, "b"),
      americano("2027-05-01", { ana: "semifinal" }, "a"),
    ]
    for (const order of [list, [...list].reverse()]) {
      const [entry] = race(2027, order)
      expect(entry.points).toBe(450)
      expect(entry.americanos!.map((a) => [a.americanoId, a.counts])).toEqual([
        ["2027-03-01", true], ["a", true], ["b", true], ["2027-04-01", false],
      ])
    }
  })

  it("al vencer uno en el Ranking entra el siguiente", () => {
    const four = played.slice(1) // 250 del 10/4, 50, 160 y 100
    expect(pointsAt("2028-04-10", four)).toEqual({ ana: 510 })
    expect(pointsAt("2028-04-11", four)).toEqual({ ana: 310 })
  })

  it("la Carrera es por año calendario: el tope de un año no gasta lugares del otro", () => {
    const list = [...played, americano("2028-03-01", { ana: "round_of_16" })]
    expect(race(2027, list)[0].points).toBe(510)
    expect(race(2028, list)[0].points).toBe(25)
    // En el Ranking comparten la ventana: el de 2028 queda afuera por el tope.
    const [entry] = rankingAt("2028-03-01", list)
    expect(entry.points).toBe(510)
    expect(entry.americanos!.find((a) => a.date === "2028-03-01")).toMatchObject({ points: 25, counts: false })
    expect(race(2026, list)).toEqual([])
  })
})

describe("vencimiento en el Ranking de 12 meses (A5)", () => {
  it.each([
    ["2027-03-23", {}],
    ["2027-03-24", { ana: 250 }],
    ["2028-03-23", { ana: 250 }],
    ["2028-03-24", { ana: 250 }],
    ["2028-03-25", {}],
  ])("el del 24/3/2027, visto el %s", (today, expected) => {
    expect(pointsAt(today, [americano("2027-03-24", { ana: "champion" })])).toEqual(expected)
  })

  it("no lo saca ningún torneo ni americano posterior", () => {
    const list = [americano("2027-03-24", { ana: "champion" }), americano("2028-03-10", { bea: "champion" })]
    expect(pointsAt("2028-03-24", list, [tournament(2028, 3, { bea: 1000 })])).toEqual({ ana: 250, bea: 1250 })
  })

  it("el día no cambia nada de los torneos mensuales, que siguen por mes", () => {
    const list = [tournament(2027, 3, { ana: 1000 })]
    for (const today of ["2028-03-01", "2028-03-31"]) expect(pointsAt(today, [], list)).toEqual({ ana: 1000 })
    expect(pointsAt("2028-04-01", [], list)).toEqual({})
  })

  it("uno jugado el 29 de febrero suma hasta el 28 del año siguiente", () => {
    const at = (today: string) => isAmericanoInWindow("2028-02-29", today)
    expect([at("2028-02-29"), at("2029-02-28"), at("2029-03-01")]).toEqual([true, true, false])
    // Y uno del 28 de febrero, en un año bisiesto, hasta el 28 y no el 29.
    expect(isAmericanoInWindow("2027-02-28", "2028-02-28")).toBe(true)
    expect(isAmericanoInWindow("2027-02-28", "2028-02-29")).toBe(false)
  })
})

describe("no cuentan como torneo (A5)", () => {
  it("el desempate no cambia: ni torneos jugados ni ganados", () => {
    // Las dos con 1050 puntos; Ana, con un torneo mensual menos.
    const tournaments = [tournament(2027, 2, { ana: 800, bea: 1000 }), tournament(2027, 4, { bea: 50 })]
    const list = [americano("2027-03-24", { ana: "champion" })]
    for (const entries of [rankingAt("2027-06-01", list, tournaments), race(2027, list, tournaments)]) {
      expect(entries.map((e) => [e.playerId, e.points, e.tournamentsPlayed, e.tournamentsWon])).toEqual([
        ["ana", 1050, 1, 0],
        ["bea", 1050, 2, 1],
      ])
    }
  })

  it("a igual puntaje, quien no jugó ningún torneo mensual va después de quien sí, y no comparten puesto", () => {
    // Ana y Bea, 250 solo con el americano; Caro, 250 en un torneo; Dana, 250 en dos.
    const tournaments = [tournament(2027, 2, { caro: 250, dana: 200 }), tournament(2027, 4, { dana: 50 })]
    const list = [americano("2027-03-24", { ana: "champion", bea: "champion" })]
    for (const entries of [rankingAt("2027-06-01", list, tournaments), race(2027, list, tournaments)]) {
      expect(entries.map((e) => [e.playerId, e.tournamentsPlayed])).toEqual([["caro", 1], ["dana", 2], ["ana", 0], ["bea", 0]])
    }
    expect(rankingAt("2027-06-01", list, tournaments).map((e) => e.position)).toEqual([1, 2, 3, 3])
  })

  it("con más puntos sigue arriba, aunque no haya jugado torneos", () => {
    const entries = race(2027, [americano("2027-03-24", { ana: "champion" })], [tournament(2027, 2, { bea: 200 })])
    expect(entries.map((e) => e.playerId)).toEqual(["ana", "bea"])
  })

  it("en el corte del Master, a igual puntaje entra quien jugó torneos: no es un empate", () => {
    const seven = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`p${i}`, 1000 - i]))
    const entries = race(2027, [americano("2027-03-24", { ana: "champion" })], [tournament(2027, 2, { ...seven, zoe: 250 })])
    const { qualified, tiedAtCut } = masterQualifiers(entries)
    expect([qualified.at(-1)?.playerId, tiedAtCut]).toEqual(["zoe", []])
  })

  it("si con americanos empatan en todo, comparten puesto igual que siempre", () => {
    const tournaments = [tournament(2027, 2, { ana: 200, bea: 200 })]
    const list = [americano("2027-03-24", { ana: "semifinal", bea: "semifinal" })]
    expect(rankingAt("2027-06-01", list, tournaments).map((e) => e.position)).toEqual([1, 1])
  })

  it("quien solo jugó americanos figura con 0 torneos y sin columnas en el desglose", () => {
    const scores = { tournaments: [tournament(2027, 2, { bea: 200 })], americanos: [americano("2027-03-24", { ana: "champion" })] }
    const tables = [
      buildRankingTable(buildTwelveMonthRanking(scores, day("2027-06-01"))),
      buildRaceTable(buildRace(scores, 2027)),
    ]
    for (const { columns, rows } of tables) {
      expect(columns.map((c) => c.id)).toEqual(["2027-2"])
      expect(rows.map((r) => [r.name, r.position, r.points, r.tournaments, r.breakdown])).toEqual([
        ["ana", 1, 250, 0, [null]],
        ["bea", 2, 200, 1, [200]],
      ])
    }
  })

  it("definen a los clasificados de los Master como cualquier otro punto", () => {
    const many = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`p${i}`, 400 - i]))
    const qualified = (americanos: CategoryAmericano[]) =>
      masterQualifiers(race(2027, americanos, [tournament(2027, 2, many)])).qualified.map((e) => e.playerId)
    expect(qualified([])).not.toContain("p8")
    expect(qualified([americano("2027-03-24", { p8: "participant" })])[0]).toBe("p8")
  })
})

it("puestos compartidos y dobles: cada jugador recibe los puntos de su escalón", () => {
  const list = [americano("2027-03-24", { ana: "champion", bea: "champion", caro: "semifinal", dana: "semifinal", eva: "semifinal", fer: "semifinal" })]
  expect(pointsAt("2027-04-01", list)).toEqual({ ana: 250, bea: 250, caro: 100, dana: 100, eva: 100, fer: 100 })
})

it("las tablas de 2026 no cambian por los americanos de 2027", () => {
  const tournaments = [tournament(2026, 3, { ana: 1000, bea: 650 }), tournament(2026, 9, { bea: 400, caro: 2000 })]
  const list = [americano("2027-03-24", { ana: "champion" })]
  expect(buildRace({ tournaments, americanos: list }, 2026)).toEqual(buildRace({ tournaments, americanos: [] }, 2026))
  expect(rankingAt("2026-12-31", list, tournaments)).toEqual(rankingAt("2026-12-31", [], tournaments))
  expect(rankingAt("2026-12-31", list, tournaments).every((e) => !("americanos" in e))).toBe(true)
})
