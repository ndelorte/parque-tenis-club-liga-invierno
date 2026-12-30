import { describe, expect, it } from "vitest"
import { calculateRankingPoints, type CircuitoBracketMatchResult } from "../calculateRankingPoints"
import { CIRCUITO_FORMAT_SPEC } from "../formatSpec"
import { generateBracket } from "../generateBracket"
import type { BracketSlotMatch } from "../syncBracketSlots"
import { categoryPoints, pointsUnder2027Rules, type CategoryPointsInput, type TournamentMatch } from "../tournamentLivePoints"
import type { CircuitoParticipant, DrawFormatKind } from "../types"
import { participants, play, sync, toRows } from "./bracketTestUtils"

// Los puntos esperados salen de la tabla de reglas-circuito-del-parque.md,
// escritos a mano: normal 1000/650/400/200/100/50, Grand Slam el doble.
const NORMAL_MONTH = 3
const GRAND_SLAM_MONTH = 5

const RULES = { year: 2027, tieChoices: [] }

const formatOf = (n: number): DrawFormatKind =>
  n === 4 ? "round_robin_with_final" : n === 5 ? "round_robin_pure" : n < 8 ? "groups_then_knockout" : "single_elimination"

// Torneo de `n` inscriptos, cargado resultado por resultado como desde el panel.
class Tournament {
  readonly ps: CircuitoParticipant[]
  rows: BracketSlotMatch[]
  readonly walkovers = new Set<string>()

  constructor(readonly n: number) {
    this.ps = participants(n)
    this.rows = sync(formatOf(n), this.ps, toRows(generateBracket(this.ps, CIRCUITO_FORMAT_SPEC), "main"), RULES)
  }

  // Gana `winner` su partido pendiente de esa ronda (contra `rival`, si se dice).
  win(winner: string, round: number, walkover = false, rival = winner): this {
    const match = this.rows.find((m) => {
      const sides = [m.participantAId, m.participantBId]
      return m.round === round && !m.winnerId && !sides.includes(null) && sides.includes(winner) && sides.includes(rival)
    })
    if (!match) throw new Error(`${winner} no tiene partido en la ronda ${round}`)
    if (walkover) this.walkovers.add(match.id)
    this.rows = sync(formatOf(this.n), this.ps, play(this.rows, match.id, winner), RULES)
    return this
  }

  // Juega todo lo pendiente hasta esa ronda; gana siempre el mejor preclasificado.
  playThrough(round = Infinity): this {
    while (this.pending(round)) this.playNext()
    return this
  }

  playNext(walkover = false): this {
    const { participantAId: a, participantBId: b, round } = this.pending()!
    const [winner, loser] = Number(a!.slice(1)) < Number(b!.slice(1)) ? [a!, b!] : [b!, a!]
    return this.win(winner, round, walkover, loser)
  }

  private pending(round = Infinity) {
    return this.rows
      .filter((m) => m.round <= round && m.participantAId && m.participantBId && !m.winnerId)
      .sort((a, b) => a.round - b.round)[0]
  }

  matches(): TournamentMatch[] {
    return this.rows.map((m) => ({
      bracket: m.bracket,
      round_number: m.round,
      position: m.position,
      zone: m.zone,
      participant_a_id: m.participantAId,
      participant_b_id: m.participantBId,
      winner_id: m.winnerId,
      score: m.score,
      is_walkover: this.walkovers.has(m.id),
    }))
  }

  calculate(overrides: Partial<CategoryPointsInput> = {}) {
    return categoryPoints({
      year: 2027,
      month: NORMAL_MONTH,
      drawSize: this.n,
      participants: this.ps.map((p) => ({ id: p.id, player_id: `j${p.id.slice(1)}`, player_2_id: null })),
      matches: this.matches(),
      savedPoints: new Map(),
      tieChoices: [],
      ...overrides,
    })
  }

  points(overrides?: Partial<CategoryPointsInput>) {
    return Object.fromEntries(this.calculate(overrides).points)
  }

  // Los puntos finales, los que se guardan (terminada, `points` devuelve los guardados).
  final(overrides: Partial<Pick<CategoryPointsInput, "month" | "participants">> = {}) {
    expect(this.calculate().progress).toBe("finished")
    const people = this.ps.map((p) => ({ id: p.id, player_id: `j${p.id.slice(1)}`, player_2_id: null }))
    return Object.fromEntries(
      pointsUnder2027Rules({ year: 2027, tieChoices: [], month: NORMAL_MONTH, drawSize: this.n, participants: people, matches: this.matches(), ...overrides }),
    )
  }
}

describe("en vivo, eliminación simple", () => {
  it("sorteado y sin partidos: ningún inscripto suma", () => {
    const t = new Tournament(8)
    expect(t.calculate().progress).toBe("in_play")
    expect(t.points()).toEqual({})
  })

  it("cuadro de 8: el que pierde suma los de primera ronda y el que gana los de segunda", () => {
    expect(new Tournament(8).win("p1", 1).points()).toEqual({ j1: 400, j8: 200 })
  })

  it("un batacazo se cuenta igual: suma el que ganó", () => {
    expect(new Tournament(8).win("p8", 1).points()).toEqual({ j8: 400, j1: 200 })
  })

  it("cuadro de 16: sube con cada partido ganado", () => {
    const t = new Tournament(16)
    expect(t.win("p1", 1).points()).toEqual({ j1: 200, j16: 100 })
    t.playThrough(1)
    expect(t.win("p1", 2).points()).toMatchObject({ j1: 400, j8: 200, j2: 200, j16: 100 })
    t.playThrough(2)
    expect(t.win("p1", 3).points()).toMatchObject({ j1: 650, j4: 400, j2: 400, j8: 200 })
  })

  it("cuadro de 32: 50 al perder en primera, 100 al ganar", () => {
    expect(new Tournament(32).win("p1", 1).points()).toEqual({ j1: 100, j32: 50 })
  })

  it("Grand Slam: el doble", () => {
    expect(new Tournament(8).win("p1", 1).points({ month: GRAND_SLAM_MONTH })).toEqual({ j1: 800, j8: 400 })
  })

  it("el repechaje no suma ni cuenta como partido jugado", () => {
    const t = new Tournament(8)
    const repechaje: TournamentMatch = {
      bracket: "repechaje",
      round_number: 1,
      position: 0,
      zone: null,
      participant_a_id: "p7",
      participant_b_id: "p8",
      winner_id: "p7",
      score: "6-0 6-0",
      is_walkover: false,
    }
    expect(t.points({ matches: [...t.matches(), repechaje] })).toEqual({})
  })

  it("dobles: suman los dos jugadores; anotado en dos parejas, vale la mejor", () => {
    const t = new Tournament(8).win("p1", 1)
    const pairs = t.ps.map((p) => ({ id: p.id, player_id: `${p.id}a`, player_2_id: p.id === "p8" ? "p1a" : `${p.id}b` }))
    expect(t.points({ participants: pairs })).toEqual({ p1a: 400, p1b: 400, p8a: 200 })
  })
})

describe("pase libre y W.O. (S3)", () => {
  it("pase libre: no suma hasta jugar, aunque ya esté en segunda ronda", () => {
    // 12 inscriptos: del 1 al 4 pasan sin jugar.
    const t = new Tournament(12).playThrough(1)
    expect(Object.keys(t.points()).sort()).toEqual(["j10", "j11", "j12", "j5", "j6", "j7", "j8", "j9"])
  })

  it("pase libre que pierde su primer partido: los de la ronda a la que llegó, en vivo y al terminar", () => {
    const t = new Tournament(12).playThrough(1)
    const rival = t.rows.find((m) => m.round === 2 && m.participantAId === "p1")!.participantBId!
    t.win(rival, 2)
    expect(t.points()).toMatchObject({ j1: 200, [`j${rival.slice(1)}`]: 400 })
    expect(t.playThrough().final()).toMatchObject({ j1: 200 })
  })

  it("pase libre que no se presenta a su primer partido: nada, en vivo y al terminar", () => {
    const t = new Tournament(12).playThrough(1)
    const rival = t.rows.find((m) => m.round === 2 && m.participantAId === "p1")!.participantBId!
    expect(t.win(rival, 2, true).points()).not.toHaveProperty("j1")
    expect(t.playThrough().final()).not.toHaveProperty("j1")
  })

  it("W.O. en primera ronda: en vivo ninguno suma; el ganador, cuando juega", () => {
    const t = new Tournament(8).win("p1", 1, true)
    expect(t.points()).toEqual({})
    t.playThrough(1)
    expect(t.points()).not.toHaveProperty("j1")
    expect(t.win("p4", 2).points()).toMatchObject({ j1: 400, j4: 650 })
    expect(t.points()).not.toHaveProperty("j8")
    // Al terminar: el que ganó por W.O., la ronda a la que llegó; el ausente, nada.
    expect(t.playThrough().final()).toEqual({ j2: 1000, j4: 650, j1: 400, j3: 400, j5: 200, j6: 200, j7: 200 })
  })

  it("quien ya jugó y después pierde por W.O. conserva los de la ronda a la que llegó", () => {
    const t = new Tournament(8).playThrough(1).win("p1", 2, true)
    expect(t.points()).toMatchObject({ j1: 650, j4: 400 })
    expect(t.playThrough().final()).toMatchObject({ j1: 1000, j4: 400 })
  })

  it("un 6-0 6-0 sin marcar es un partido jugado: no se deduce el W.O.", () => {
    const t = new Tournament(8).win("p1", 1)
    expect(t.rows.find((m) => m.winnerId)?.score).toBe("6-0 6-0")
    expect(t.points()).toEqual({ j1: 400, j8: 200 })
    expect(t.playThrough().final()).toMatchObject({ j8: 200 })
  })

  it("ganarle a un lugar «A confirmar» es como pasar libre (OQ-43): si después no se presenta, nada", () => {
    const t = new Tournament(8).win("p1", 1, true)
    t.playThrough(1).win("p4", 2, true)
    const people = t.ps.map((p) => ({ id: p.id, player_id: p.id === "p8" ? null : `j${p.id.slice(1)}`, player_2_id: null }))
    t.playThrough()
    expect(t.final({ participants: people })).not.toHaveProperty("j1")
    // Aunque el rival fuera un jugador real: no jugó ninguno.
    expect(t.final()).not.toHaveProperty("j1")
  })

  it("ganó el primero por W.O. y perdió el siguiente también por W.O.: nada, en vivo y al terminar (S3)", () => {
    const t = new Tournament(8).win("p1", 1, true).playThrough(1).win("p4", 2, true)
    expect(t.points()).not.toHaveProperty("j1")
    expect(t.points()).toMatchObject({ j4: 650 })
    expect(t.playThrough().final()).not.toHaveProperty("j1")
  })

  it("el mismo caso habiendo jugado uno: conserva los de la ronda a la que llegó", () => {
    const t = new Tournament(8).playThrough(1).win("p4", 2, true)
    expect(t.points()).toMatchObject({ j1: 400, j4: 650 })
    expect(t.playThrough().final()).toMatchObject({ j1: 400 })
  })

  it("Grand Slam: el doble, también con un ausente", () => {
    const t = new Tournament(8).win("p1", 1, true).playThrough()
    expect(t.final({ month: GRAND_SLAM_MONTH })).toMatchObject({ j1: 2000, j5: 400 })
    expect(t.final({ month: GRAND_SLAM_MONTH })).not.toHaveProperty("j8")
  })
})

describe("zonas (S4): se suma en vivo desde semifinales o final", () => {
  it.each([4, 5, 6, 7])("%i inscriptos, durante la zona: nadie", (n) => {
    const t = new Tournament(n)
    const zoneMatches = t.rows.filter((m) => m.round === 1).length
    for (let i = 1; i < zoneMatches; i++) {
      t.playNext()
      expect(t.calculate().progress).toBe("in_play")
      expect(t.points({ savedPoints: new Map([["j3", 50]]) })).toEqual({})
    }
  })

  it("4: con la final definida, los dos que llegan tienen los de subcampeón y los otros dos los de 16avos", () => {
    const t = new Tournament(4).playThrough(1)
    expect(t.points()).toEqual({ j1: 650, j2: 650, j3: 50, j4: 50 })
    expect(t.playThrough().final()).toEqual({ j1: 1000, j2: 650, j3: 50, j4: 50 })
  })

  it.each([6, 7])("%i: con las semifinales definidas suman todos, y los que siguen suben al llegar a la final", (n) => {
    const t = new Tournament(n).playThrough(1)
    const semifinalists = t.rows.filter((m) => m.round === 2).flatMap((m) => [m.participantAId!, m.participantBId!])
    expect(semifinalists).toHaveLength(4)
    const eliminated = Object.fromEntries(Array.from({ length: n - 4 }, (_, i) => [`j${i + 5}`, 50]))
    expect(t.points()).toEqual({ ...Object.fromEntries(semifinalists.map((id) => [`j${id.slice(1)}`, 400])), ...eliminated })

    t.playNext()
    const [semifinal] = t.rows.filter((m) => m.round === 2 && m.winnerId)
    const loser = semifinal.winnerId === semifinal.participantAId ? semifinal.participantBId! : semifinal.participantAId!
    expect(t.points()).toMatchObject({ [`j${loser.slice(1)}`]: 400 })
    t.playNext()
    expect(t.points()).toEqual({ j1: 650, j2: 650, j3: 400, j4: 400, ...eliminated })
    expect(t.playThrough().final()).toEqual({ j1: 1000, j2: 650, j3: 400, j4: 400, ...eliminated })
  })

  it.each([6, 7])("%i: con una sola zona terminada, los eliminados de esa zona todavía no suman", (n) => {
    const t = new Tournament(n)
    const inZoneA = t.rows.filter((m) => m.round === 1 && m.zone === "A")
    for (const m of inZoneA) {
      const [winner, loser] = [m.participantAId!, m.participantBId!].sort()
      t.win(winner, 1, false, loser)
    }
    expect(t.points()).toEqual({})
  })

  it("un empate a definir demora los puntos hasta que lo define el organizador", () => {
    // p1, p2 y p3 se ganan en ronda.
    const t = new Tournament(4)
    t.win("p1", 1, false, "p2").win("p2", 1, false, "p3").win("p3", 1, false, "p1").playThrough(1)
    expect(t.rows.find((m) => m.round === 2)).toMatchObject({ participantAId: null, participantBId: null })
    expect(t.points()).toEqual({})
  })

  it("quien perdió todos los de su zona por W.O. no suma tampoco en vivo", () => {
    const t = new Tournament(4)
    t.win("p1", 1, true, "p4").win("p2", 1, true, "p4").win("p3", 1, true, "p4").playThrough(1)
    expect(t.points()).toEqual({ j1: 650, j2: 650, j3: 50 })
  })

  it("5: suma todo junto al terminar", () => {
    expect(new Tournament(5).playThrough().final()).toEqual({ j1: 1000, j2: 650, j3: 50, j4: 50, j5: 50 })
  })

  it("quien no se presentó a ningún partido de su zona no suma; quien faltó a uno solo, sí", () => {
    const t = new Tournament(4)
    t.win("p1", 1, true, "p4").win("p2", 1, true, "p4").win("p3", 1, true, "p4").win("p1", 1, true, "p3").playThrough()
    expect(t.final()).toEqual({ j1: 1000, j2: 650, j3: 50 })
  })

  it("quien ganó uno de su zona por W.O. y perdió los demás también por W.O. no jugó: no suma, en vivo ni al terminar", () => {
    const t = new Tournament(4)
    t.win("p1", 1, true, "p4").win("p2", 1, true, "p4").win("p4", 1, true, "p3").playThrough(1)
    expect(t.points()).toEqual({ j1: 650, j2: 650, j3: 50 })
    expect(t.playThrough().final()).toEqual({ j1: 1000, j2: 650, j3: 50 })
  })

  it("quien llegó a la final sin haber jugado ninguno no suma hasta jugar", () => {
    const t = new Tournament(4)
    t.win("p1", 1, true, "p2").win("p1", 1, true, "p3").win("p1", 1, true, "p4").playThrough(1)
    expect(t.points()).toEqual({ j2: 650, j3: 50, j4: 50 })
    expect(t.playThrough().final()).toMatchObject({ j1: 1000 })
  })
})

describe("los torneos de 2026 no cambian", () => {
  it.each([4, 5, 6, 7, 8, 12, 16])("%i inscriptos: la marca de W.O. no mueve los puntos, con y sin la excepción en vivo", (n) => {
    const t = new Tournament(n)
    while (t.rows.some((m) => m.participantAId && m.participantBId && !m.winnerId)) {
      t.playNext(true)
      const points = (matches: CircuitoBracketMatchResult[], live: boolean) =>
        calculateRankingPoints({ format: formatOf(n), participants: t.ps, matches, isGrandSlam: false, live })
      const marked = t.rows.map((m) => ({ ...m, isWalkover: t.walkovers.has(m.id) }))
      for (const live of [false, true]) expect(points(marked, live)).toEqual(points(t.rows, live))
    }
    // El ausente del primer partido sigue sumando en 2026.
    const all = calculateRankingPoints({ format: formatOf(n), participants: t.ps, matches: t.rows, isGrandSlam: false })
    expect([...all.values()].every((points) => points > 0)).toBe(true)
  })
})

describe("qué puntos valen", () => {
  const saved = new Map([["j1", 1000]])

  it.each([4, 5, 6, 7, 8, 12, 16])("terminada, con %i inscriptos: los guardados", (n) => {
    expect(new Tournament(n).playThrough().calculate({ savedPoints: saved })).toEqual({ progress: "finished", points: saved })
  })

  it("en juego: los calculados, no se suman a los guardados", () => {
    const t = new Tournament(8).win("p1", 1)
    expect(t.points({ savedPoints: new Map([["j1", 400], ["j2", 400]]) })).toEqual({ j1: 400, j8: 200 })
  })

  it("en vivo nunca se pasa de los puntos finales", () => {
    const FINAL: Record<string, number> = { j1: 1000, j2: 650, j3: 400, j4: 400, j5: 200, j6: 200, j7: 200, j8: 200 }
    for (const round of [1, 2]) {
      for (const [player, points] of Object.entries(new Tournament(8).playThrough(round).points()))
        expect(points, `${player}, ronda ${round}`).toBeLessThanOrEqual(FINAL[player])
    }
  })

  it("un torneo de 2026 sin terminar conserva los guardados", () => {
    const t = new Tournament(8).playThrough(2)
    expect(t.calculate({ year: 2026, month: 10, savedPoints: saved })).toEqual({ progress: "in_play", points: saved })
  })

  it("sin partidos: sin sortear, o terminada si tiene puntos de la planilla", () => {
    const t = new Tournament(8)
    expect(t.calculate({ matches: [], drawSize: null }).progress).toBe("not_drawn")
    expect(t.calculate({ matches: [], drawSize: null, year: 2026, savedPoints: saved })).toEqual({
      progress: "finished",
      points: saved,
    })
  })
})
