import { describe, expect, it } from "vitest"
import { pointsUnder2027Rules } from "@/lib/circuito/tournamentLivePoints"
import {
  americanoAwards,
  interparqueAwards,
  masterAwards,
  monthlyAwards,
  ruleOn,
  type AmericanoCategory,
  type InterparqueResults,
  type MasterCategory,
} from "../awards"
import { coinBalance } from "../balance"
import { missingMovements } from "../reconcile"
import type { CoinRule } from "../types"
import { Draw, Ledger, RULES, totals, tournament } from "./helpers"

const monthly = (...tournaments: ReturnType<typeof tournament>[]) => monthlyAwards(tournaments, RULES)

describe("torneo mensual: jugar y podio (M2, M10, M11)", () => {
  it("campeón en su primer mes 27, finalista 12, el resto 2", () => {
    const t = totals(monthly(tournament(1, [new Draw(8).finish()])))
    expect(t).toEqual({ j1: 27, j2: 12, j3: 2, j4: 2, j5: 2, j6: 2, j7: 2, j8: 2 })
  })

  it("el Grand Slam da lo mismo que un mes común", () => {
    const of = (month: number) => totals(monthly(tournament(month, [new Draw(8).finish()])))
    expect(of(5)).toEqual(of(3))
  })

  it("en dobles cobra cada integrante, y quien no tiene ficha no", () => {
    const draw = new Draw(8, "cat", (i) => [`a${i}`, i === 2 ? null : `b${i}`]).finish()
    expect(totals(monthly(tournament(1, [draw])))).toMatchObject({ a1: 27, b1: 27, a2: 12, a3: 2, b3: 2 })
  })

  it("quien gana el repechaje cobra 2 más", () => {
    const draw = new Draw(8).finish().finish("repechaje")
    expect(totals(monthly(tournament(1, [draw])))).toMatchObject({ j1: 27, j5: 4, j6: 2 })
  })

  it.each([4, 5, 6, 7, 8, 11, 16])("con %i inscriptos el podio es el de los puntos del Ranking", (n) => {
    const draw = new Draw(n).finish()
    const points = [...pointsUnder2027Rules({ ...draw.category(), year: 2027, month: 3 })].sort((a, b) => b[1] - a[1])
    const podium = monthly(tournament(3, [draw])).awards.filter((a) => a.reason === "podium")
    expect(podium.map((a) => [a.playerId, a.amount])).toEqual([[points[0][0], 25], [points[1][0], 10]])
  })

  it("con 5 inscriptos el segundo de la tabla cobra como finalista, recién al terminar", () => {
    const draw = new Draw(5)
    for (const rival of ["p2", "p3", "p4", "p5"]) draw.win("p1", { rival })
    expect(totals(monthly(tournament(1, [draw])))).toEqual({ j1: 2, j2: 2, j3: 2, j4: 2, j5: 2 })
    expect(totals(monthly(tournament(1, [draw.finish()])))).toMatchObject({ j1: 27, j2: 12, j3: 2 })
  })

  it("con un empate de zona a definir todavía no hay podio", () => {
    // p1, p2 y p3 se ganan en ronda, todos 6-0 6-0.
    const draw = new Draw(5).win("p1", { rival: "p2" }).win("p2", { rival: "p3" }).win("p3", { rival: "p1" }).finish()
    const open = monthly(tournament(1, [draw]))
    expect(open.awards.filter((a) => a.reason === "podium")).toEqual([])
    const category = { ...draw.category(), tieChoices: [{ tiedIds: ["p1", "p2", "p3"], pickedIds: ["p3", "p1"] }] }
    expect(totals(monthly(tournament(1, [], { categories: [category] })))).toMatchObject({ j3: 27, j1: 12, j2: 2 })
  })

  it("el podio se cobra recién con la final jugada", () => {
    const draw = new Draw(4)
    for (const [a, b] of [[1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]]) draw.win(`p${a}`, { rival: `p${b}` })
    expect(totals(monthly(tournament(1, [draw])))).toEqual({ j1: 2, j2: 2, j3: 2, j4: 2 })
    expect(totals(monthly(tournament(1, [draw.win("p2", { rival: "p1" })])))).toMatchObject({ j2: 27, j1: 12 })
  })

  it("la misma persona en dos inscripciones de la categoría cobra una vez", () => {
    const draw = new Draw(8, "cat", (i) => [i === 8 ? "j1" : `j${i}`, null]).finish()
    expect(totals(monthly(tournament(1, [draw]))).j1).toBe(27)
  })
})

describe("torneo mensual: W.O. (M4, M12, D35, D55)", () => {
  it("no presentarse al primer partido no da nada, tampoco si después gana el repechaje", () => {
    const draw = new Draw(8).win("p1", { rival: "p8", walkover: true }).finish()
    draw.win("p8", { bracket: "repechaje" })
    draw.win(draw.rows.find((m) => m.bracket === "repechaje" && m.round === 1 && !m.winnerId)!.participantAId!, { bracket: "repechaje" })
    draw.win("p8", { bracket: "repechaje" })
    const { awards } = monthly(tournament(1, [draw]))
    expect(awards.filter((a) => a.playerId === "j8" || a.reason === "repechage")).toEqual([])
    expect(totals({ awards, evaluated: [] }).j1).toBe(27) // ganó el primero por W.O. y después jugó
  })

  it("un W.O. en una ronda posterior no quita nada, y la final por W.O. paga a los dos", () => {
    const draw = new Draw(8)
    for (const p of ["p1", "p2", "p3", "p4"]) draw.win(p)
    draw.win("p1").win("p2").win("p1", { walkover: true })
    expect(totals(monthly(tournament(1, [draw])))).toMatchObject({ j1: 27, j2: 12, j3: 2 })
  })

  it("quien nunca entró a la cancha no cobra por jugar ni cuenta para la racha", () => {
    const outOfCourt = new Draw(8).win("p1", { rival: "p8", walkover: true })
    for (const p of ["p2", "p3", "p4"]) outOfCourt.win(p)
    outOfCourt.win("p4", { rival: "p1", walkover: true }).finish()
    const january = monthly(tournament(1, [outOfCourt]))
    expect(totals(january).j1).toBeUndefined()
    const february = monthly(tournament(1, [outOfCourt]), tournament(2, [new Draw(8, "feb").finish()]))
    expect(february.awards.filter((a) => a.reason === "streak").map((a) => a.playerId).sort()).not.toContain("j1")
  })

  it("en una zona juega quien jugó al menos un partido", () => {
    const draw = new Draw(4)
    draw.win("p1", { rival: "p4", walkover: true }).win("p2", { rival: "p4", walkover: true }).win("p3", { rival: "p4", walkover: true })
    expect(totals(monthly(tournament(1, [draw]))).j4).toBeUndefined()
    const once = new Draw(4)
    once.win("p1", { rival: "p4", walkover: true }).win("p2", { rival: "p4" })
    expect(totals(monthly(tournament(1, [once])))).toEqual({ j2: 2, j4: 2 })
  })
})

describe("racha (M3)", () => {
  const month = (m: number, over = {}) => tournament(m, [new Draw(8, `c${m}`).finish()], over)
  const ofJ3 = (tournaments: Parameters<typeof monthly>, key: string) =>
    monthly(...tournaments)
      .awards.filter((a) => a.playerId === "j3" && [`circuito-mes:${key}`, `circuito-categoria:c${Number(key.slice(5))}`].includes(a.reference))
      .reduce((sum, a) => sum + a.amount, 0)
  /** Ese mes juegan otros. */
  const others = (m: number, finished = true) => {
    const draw = new Draw(8, `c${m}`, (i) => [`x${i}`, null])
    return tournament(m, [finished ? draw.finish() : draw.win("p1")])
  }

  it("2, 3, 4, 5, 6 y tope 6", () => {
    const year = [1, 2, 3, 4, 5, 6, 7].map((m) => month(m))
    expect([1, 2, 3, 4, 5, 6, 7].map((m) => ofJ3(year, `2027-0${m}`))).toEqual([2, 3, 4, 5, 6, 6, 6])
  })

  it("tercer mes seguido con single y doble: 4 + 2 = 6, sin importar cuál esté primero", () => {
    const [single, doubles] = [new Draw(8, "single").finish(), new Draw(8, "doble").finish()]
    for (const draws of [[single, doubles], [doubles, single]]) {
      const { awards } = monthly(month(1), month(2), tournament(3, draws))
      const ofMarch = awards.filter((a) => a.playerId === "j3" && !["c1", "c2", "2027-02"].some((r) => a.reference.endsWith(r)))
      expect(ofMarch.reduce((sum, a) => sum + a.amount, 0)).toBe(6)
      expect(ofMarch.filter((a) => a.reason === "streak")).toHaveLength(1)
    }
  })

  it("se corta con un mes terminado sin jugar", () => {
    expect(ofJ3([month(1), others(2), month(3)], "2027-03")).toBe(2)
  })

  it("un mes sin terminar, o sin torneo, no la corta", () => {
    expect(ofJ3([month(1), others(2, false), month(3)], "2027-03")).toBe(3)
    expect(ofJ3([month(1), month(3)], "2027-03")).toBe(3)
    expect(ofJ3([month(1), tournament(2, []), month(3)], "2027-03")).toBe(3)
  })

  it("sigue de diciembre a enero y no mira 2026", () => {
    const december2026 = month(12, { year: 2026 })
    const { awards, evaluated } = monthly(december2026, month(1))
    expect(awards.some((a) => a.reason === "streak")).toBe(false)
    expect(evaluated).toEqual(["circuito-categoria:c1", "circuito-mes:2027-01"])
    const january2028 = monthly(month(1, { year: 2028 }), month(12), month(11)) // en cualquier orden
    expect(january2028.awards.find((a) => a.playerId === "j3" && a.reference === "circuito-mes:2028-01")?.amount).toBe(2)
  })

  it("con una categoría sin leer no dice nada de la racha desde ese mes", () => {
    const { awards, evaluated } = monthly(month(1), month(2, { hasUnreadCategories: true }), month(3))
    expect(evaluated).toEqual(["circuito-categoria:c1", "circuito-categoria:c2", "circuito-categoria:c3", "circuito-mes:2027-01"])
    expect(awards.some((a) => a.reason === "streak")).toBe(false)
  })
})

describe("Mid Master y Final Master (M2, M11)", () => {
  const match = (phase: string, a: string, b: string, winner: string | null, is_walkover = false) => ({
    phase, participant_1_id: a, participant_2_id: b, winner_participant_id: winner, status: winner ? "played" : "pending", is_walkover,
  })
  const category: MasterCategory = {
    id: "m", kind: "final", year: 2027, published: true,
    participants: ["a", "b", "c", "d"].map((id) => ({ id, player_id: `${id}1`, player_2_id: `${id}2` })),
    matches: [match("group", "a", "c", "a"), match("group", "b", "d", "b", true), match("semifinal", "b", "c", "b"), match("final", "a", "b", "a", true)],
  }
  const of = (over: Partial<MasterCategory>) => totals(masterAwards([{ ...category, ...over }], RULES))

  it("55 al campeón, 25 al finalista y 5 por jugar, a cada integrante y sin racha", () => {
    expect(of({})).toEqual({ a1: 55, a2: 55, b1: 25, b2: 25, c1: 5, c2: 5 }) // d no jugó ninguno
    expect(of({ kind: "mid" })).toEqual(of({}))
  })

  it("sin la final jugada no hay podio; en borrador o antes de 2027, nada", () => {
    expect(of({ matches: [...category.matches.slice(0, 3), match("final", "a", "b", null)] })).toEqual({ a1: 5, a2: 5, b1: 5, b2: 5, c1: 5, c2: 5 })
    expect(of({ published: false })).toEqual({})
    expect(masterAwards([{ ...category, year: 2026 }], RULES)).toEqual({ awards: [], evaluated: [] })
  })
})

describe("americanos (M2, M11, M12)", () => {
  const category: AmericanoCategory = {
    id: "a", date: "2027-03-26", kind: "single", published: true,
    results: [{ player_id: "j1", step: "champion" }, { player_id: "j2", step: "runner_up" }, { player_id: "j3", step: "semifinal" }, { player_id: "j4", step: "participant" }],
  }
  const of = (...categories: AmericanoCategory[]) => totals(americanoAwards(categories, RULES))

  it("12, 7 y 2, por cada categoría jugada", () => {
    expect(of(category)).toEqual({ j1: 12, j2: 7, j3: 2, j4: 2 })
    expect(of(category, { ...category, id: "b" }).j4).toBe(4)
  })

  it("solo publicados, y el Aniversario nada", () => {
    expect(of({ ...category, published: false })).toEqual({})
    expect(of({ ...category, kind: "aniversario" })).toEqual({})
  })
})

describe("Interparque (M2, M6, M11)", () => {
  const match = (id: string, over: Partial<InterparqueResults["matches"][number]> = {}) => ({
    id, match_date: "2027-03-07", status: "completed", player_a_id: "x", player_b_id: "y", winner_player_id: "x", isWalkover: false, ...over,
  })
  const data = (matches: InterparqueResults["matches"], start_date = "2027-03-07"): InterparqueResults => ({
    editions: [{ id: "e", start_date, sundays_count: 2 }],
    players: [
      { id: "x", edition_id: "e", player_id: "j1", is_champion: true },
      { id: "y", edition_id: "e", player_id: "j2", is_champion: false },
      { id: "z", edition_id: "e", player_id: null, is_champion: true },
    ],
    matches,
    hasUnreadMatches: false,
  })
  const awardsOf = (results: InterparqueResults, ledger = new Ledger()) => interparqueAwards(results, RULES, ledger.movements)

  it("2 por partido ganado, 0 por W.O. y 25 al campeón", () => {
    const result = awardsOf(data([match("1"), match("2", { isWalkover: true }), match("3", { winner_player_id: "y" })]))
    expect(totals(result)).toEqual({ j1: 27, j2: 2 })
    expect(result.evaluated).toContain("interparque-partido:2")
  })

  it("cuenta desde el 2027-01-01: el partido por su fecha y el campeón por el último domingo", () => {
    const result = awardsOf(data([match("1", { match_date: "2026-12-27" }), match("2", { match_date: "2027-01-03" })], "2026-12-27"))
    expect(totals(result)).toEqual({ j1: 27 })
    expect(totals(awardsOf(data([], "2026-12-20")))).toEqual({})
  })

  it("un partido ganado sin fecha queda sin evaluar, aunque ya esté en el libro; uno sin resultado, no", () => {
    const ledger = new Ledger()
    ledger.put("2027-03-08", 2, "interparque_win", "interparque-partido:1")
    const result = awardsOf(data([match("1", { match_date: null }), match("2", { match_date: null, status: "scheduled", winner_player_id: null })]), ledger)
    expect(result.evaluated).toEqual(["interparque-partido:2", "interparque-edicion:e"])
  })

  describe("un partido acreditado que después se borra", () => {
    const now = new Date("2027-03-10T15:00:00Z")
    const reconcile = (ledger: Ledger, results: InterparqueResults) => {
      const missing = missingMovements(awardsOf(results, ledger), ledger.movements, now)
      ledger.add(missing)
      return missing.map((m) => [m.playerId, m.reason, m.amount])
    }
    const credited = () => {
      const ledger = new Ledger()
      reconcile(ledger, data([match("1"), match("2")]))
      return ledger
    }

    it("se revierte una sola vez, y vuelto a cargar se paga una vez", () => {
      const ledger = credited()
      expect(reconcile(ledger, data([match("2")]))).toEqual([["j1", "correction", -2]])
      expect(reconcile(ledger, data([match("2")]))).toEqual([])
      expect(reconcile(ledger, data([match("2"), match("3")]))).toEqual([["j1", "interparque_win", 2]])
      expect(coinBalance(ledger.movements, "2027-03-10").available).toBe(29) // 25 de campeón y dos partidos
    })

    it("si no se leyeron todos los partidos no se toca nada", () => {
      expect(reconcile(credited(), { ...data([match("2")]), hasUnreadMatches: true })).toEqual([])
      expect(reconcile(credited(), { ...data([]), hasUnreadMatches: true })).toEqual([])
    })
  })
})

describe("reglas con vigencia (M1)", () => {
  const changed: CoinRule[] = [...RULES, { id: 99, concept: "monthly_champion", coins: 30, validFrom: "2027-03-01" }]

  it("cada torneo usa la de su mes", () => {
    const of = (month: number) => monthlyAwards([tournament(month, [new Draw(8).finish()])], changed).awards.find((a) => a.playerId === "j1" && a.reason === "podium")
    expect(of(2)).toMatchObject({ amount: 25 })
    expect(of(3)).toMatchObject({ amount: 30, ruleId: 99 })
  })

  it("sin reglas lanza: no puede parecer que no corresponde nada", () => {
    expect(() => ruleOn(RULES, "monthly_play", "2026-12-31")).toThrow(/no hay una regla/)
    expect(() => monthlyAwards([tournament(1, [new Draw(8).finish()])], [])).toThrow(/no hay una regla/)
  })
})
