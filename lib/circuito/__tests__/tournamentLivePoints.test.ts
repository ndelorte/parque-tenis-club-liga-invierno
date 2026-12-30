import { describe, expect, it } from "vitest"
import { CIRCUITO_FORMAT_SPEC } from "../formatSpec"
import { generateBracket } from "../generateBracket"
import type { BracketSlotMatch } from "../syncBracketSlots"
import { categoryPoints, type CategoryPointsInput, type TournamentMatch } from "../tournamentLivePoints"
import type { CircuitoParticipant, DrawFormatKind } from "../types"
import { participants, play, sync, toRows } from "./bracketTestUtils"

// Los puntos esperados salen de la tabla de reglas-circuito-del-parque.md,
// escritos a mano: normal 1000/650/400/200/100/50, Grand Slam el doble.
const NORMAL_MONTH = 3
const GRAND_SLAM_MONTH = 5

const formatOf = (n: number): DrawFormatKind =>
  n === 4 ? "round_robin_with_final" : n === 5 ? "round_robin_pure" : n < 8 ? "groups_then_knockout" : "single_elimination"

// Torneo de `n` inscriptos, cargado resultado por resultado como desde el panel.
class Tournament {
  readonly ps: CircuitoParticipant[]
  rows: BracketSlotMatch[]
  readonly walkovers = new Set<string>()

  constructor(readonly n: number) {
    this.ps = participants(n)
    this.rows = sync(formatOf(n), this.ps, toRows(generateBracket(this.ps, CIRCUITO_FORMAT_SPEC), "main"))
  }

  // Gana `winner` su partido pendiente de esa ronda.
  win(winner: string, round: number, walkover = false): this {
    const match = this.rows.find(
      (m) => m.round === round && !m.winnerId && m.participantAId && m.participantBId && [m.participantAId, m.participantBId].includes(winner),
    )
    if (!match) throw new Error(`${winner} no tiene partido en la ronda ${round}`)
    if (walkover) this.walkovers.add(match.id)
    this.rows = sync(formatOf(this.n), this.ps, play(this.rows, match.id, winner))
    return this
  }

  // Juega todo lo pendiente hasta esa ronda; gana siempre el mejor preclasificado.
  playThrough(round = Infinity): this {
    for (;;) {
      const next = this.rows
        .filter((m) => m.round <= round && m.participantAId && m.participantBId && !m.winnerId)
        .sort((a, b) => a.round - b.round)[0]
      if (!next) return this
      const [a, b] = [next.participantAId!, next.participantBId!]
      this.win(Number(a.slice(1)) < Number(b.slice(1)) ? a : b, next.round)
    }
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
      ...overrides,
    })
  }

  points(overrides?: Partial<CategoryPointsInput>) {
    return Object.fromEntries(this.calculate(overrides).points)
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

// OQ-63: sin regla. Se comprueba que no se sume de más mientras no la haya.
describe("pase libre y W.O. (sin definir)", () => {
  it("pase libre: no suma hasta jugar, aunque ya esté en segunda ronda", () => {
    // 12 inscriptos: del 1 al 4 pasan sin jugar.
    const t = new Tournament(12).playThrough(1)
    expect(Object.keys(t.points()).sort()).toEqual(["j10", "j11", "j12", "j5", "j6", "j7", "j8", "j9"])
  })

  it("pase libre que después juega: los de la ronda a la que llegó", () => {
    const t = new Tournament(12).playThrough(1)
    const [seeded, rival] = ["p1", t.rows.filter((m) => m.round === 2).find((m) => m.participantAId === "p1")!.participantBId!]
    const points = t.win(rival, 2).points()
    expect(points[`j${seeded.slice(1)}`]).toBe(200)
    expect(points[`j${rival.slice(1)}`]).toBe(400)
  })

  it("W.O. en primera ronda: ninguno suma; el ganador, cuando juega", () => {
    const t = new Tournament(8).win("p1", 1, true)
    expect(t.points()).toEqual({})
    t.playThrough(1)
    expect(t.points()).not.toHaveProperty("j1")
    expect(t.win("p4", 2).points()).toMatchObject({ j1: 400, j4: 650 })
    expect(t.points()).not.toHaveProperty("j8")
  })

  it("W.O. después de haber jugado: vale como un partido ganado", () => {
    expect(new Tournament(8).playThrough(1).win("p1", 2, true).points()).toMatchObject({ j1: 650, j4: 400 })
  })

  it("un 6-0 6-0 sin marcar es un partido jugado", () => {
    const t = new Tournament(8).win("p1", 1)
    expect(t.rows.find((m) => m.winnerId)?.score).toBe("6-0 6-0")
    expect(t.points()).toEqual({ j1: 400, j8: 200 })
  })
})

describe("zonas (sin definir): no suman en vivo", () => {
  it.each([4, 5, 6, 7])("%i inscriptos, con partidos jugados", (n) => {
    const t = new Tournament(n)
    t.win(t.rows[0].participantAId!, 1)
    expect(t.calculate().progress).toBe("in_play")
    expect(t.points({ savedPoints: new Map([["j3", 50]]) })).toEqual({})
  })

  it.each([
    [4, 1],
    [6, 1],
    [7, 2],
  ])("%i inscriptos, con la ronda %i completa: tampoco los eliminados", (n, round) => {
    expect(new Tournament(n).playThrough(round).points({ savedPoints: new Map([["j4", 50]]) })).toEqual({})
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
