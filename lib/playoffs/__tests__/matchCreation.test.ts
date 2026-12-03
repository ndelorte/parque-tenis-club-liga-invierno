import { describe, it, expect } from "vitest"
import {
  BLOCK_NOT_IN_BRACKET,
  BLOCK_PREVIOUS_ROUND,
  BLOCK_REGULAR_PHASE,
  BLOCK_TABLE,
  bracketStandings,
  creationBlockReason,
  evaluateMatchCreation,
  isTableComplete,
  findBracketMatchup,
  matchBlockReason,
  type CreationContext,
} from "../matchCreation"
import { buildAdminBracket, type AdminSeriesLike } from "../adminBracket"
import type { PlacementMode, PlayoffFormat } from "../types"

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`)
const standings = (n: number) => ids(n).map((id, i) => ({ teamId: id, teamName: `Equipo ${i + 1}`, position: i + 1 }))
const teams = (n: number) => ids(n).map((id, i) => ({ id, name: `Equipo ${i + 1}` }))

function serie(id: string, phase: string, home: number, away: number, winner?: number): AdminSeriesLike {
  return {
    id, phase, status: winner ? "completed" : "scheduled",
    homeTeam: { id: `t${home}`, name: `Equipo ${home}` },
    awayTeam: { id: `t${away}`, name: `Equipo ${away}` },
    winnerTeamId: winner ? `t${winner}` : null,
  }
}

function bracketOf(n: number, series: AdminSeriesLike[], format: PlayoffFormat | null = null, mode: PlacementMode = "pairs") {
  const { rows } = bracketStandings(standings(n), teams(n))
  const r = buildAdminBracket(rows, series, { format, placementMode: mode })
  if (!("bracket" in r)) throw new Error(r.error)
  return r.bracket
}

describe("creationBlockReason", () => {
  it("null cuando se cumplen las tres", () => {
    expect(creationBlockReason({ regularPhaseComplete: true, tableComplete: true, teamsKnown: true })).toBeNull()
  })
  it("respeta el orden de prioridad", () => {
    expect(creationBlockReason({ regularPhaseComplete: false, tableComplete: false, teamsKnown: false })).toBe(BLOCK_REGULAR_PHASE)
    expect(creationBlockReason({ regularPhaseComplete: true, tableComplete: false, teamsKnown: false })).toBe(BLOCK_TABLE)
    expect(creationBlockReason({ regularPhaseComplete: true, tableComplete: true, teamsKnown: false })).toBe(BLOCK_PREVIOUS_ROUND)
  })
  it("textos para el admin", () => {
    expect(BLOCK_REGULAR_PHASE).toBe("Este partido se puede crear cuando termine la fase regular.")
    expect(BLOCK_TABLE).toBe(
      "Este partido se puede crear cuando la tabla de posiciones esté completa. Si la fase regular ya terminó, recalculá la tabla desde Resultados (botón «Recalcular tabla»).",
    )
    expect(BLOCK_PREVIOUS_ROUND).toBe("Este partido se puede crear cuando estén los resultados de la ronda anterior.")
  })
})

describe("bracketStandings", () => {
  it("con tantas filas como equipos usa la tabla", () => {
    const rev = standings(6).reverse().map((s, i) => ({ ...s, position: i + 1 }))
    const r = bracketStandings(rev, teams(6))
    expect(r.tableComplete).toBe(true)
    expect(r.rows[0].team_id).toBe("t6")
  })
  it("sin tabla completa usa los equipos en el orden dado y no está completa", () => {
    const r = bracketStandings(standings(4), teams(6))
    expect(r.tableComplete).toBe(false)
    expect(r.rows.map((x) => x.team_id)).toEqual(ids(6))
  })
  it("con una fila de más (equipo que no es activo) o un equipo distinto no está completa", () => {
    const extra = [...standings(6), { teamId: "baja", teamName: "Baja", position: 7 }]
    expect(bracketStandings(extra, teams(6)).tableComplete).toBe(false)
    const swapped = standings(6).map((s, i) => (i === 5 ? { ...s, teamId: "otro" } : s))
    const r = bracketStandings(swapped, teams(6))
    expect(r.tableComplete).toBe(false)
    expect(r.rows.map((x) => x.team_id)).toEqual(ids(6))
  })
  it("con filas repetidas no está completa", () => {
    const dup = [...standings(5), standings(5)[0]]
    expect(bracketStandings(dup, teams(6)).tableComplete).toBe(false)
  })
  it("sin equipos no está completa", () => {
    expect(bracketStandings([], []).tableComplete).toBe(false)
  })
})

describe("isTableComplete", () => {
  it("exige el mismo conjunto de equipos", () => {
    expect(isTableComplete(["a", "b"], ["b", "a"])).toBe(true)
    expect(isTableComplete(["a", "b", "c"], ["a", "b"])).toBe(false)
    expect(isTableComplete(["a", "c"], ["a", "b"])).toBe(false)
    expect(isTableComplete(["a", "a"], ["a", "b"])).toBe(false)
    expect(isTableComplete([], [])).toBe(false)
  })
})

describe("findBracketMatchup con cuartos de 7", () => {
  it("cuartos 2v7, 3v6 y 4v5 coinciden; 1.º no juega cuartos", () => {
    const b = bracketOf(7, [], "quarterfinal_7")
    expect(findBracketMatchup(b, [], "quarterfinal", "t2", "t7")).toBe("match")
    expect(findBracketMatchup(b, [], "quarterfinal", "t6", "t3")).toBe("match")
    expect(findBracketMatchup(b, [], "quarterfinal", "t4", "t5")).toBe("match")
    expect(findBracketMatchup(b, [], "quarterfinal", "t1", "t7")).toBe("mismatch")
    expect(findBracketMatchup(b, [], "quarterfinal", "t2", "t3")).toBe("mismatch")
  })
  it("semifinales: pendientes hasta jugar los cuartos; 1.º vs ganador 4-5 y ganador 2-7 vs ganador 3-6", () => {
    expect(findBracketMatchup(bracketOf(7, [], "quarterfinal_7"), [], "semifinal", "t1", "t4")).toBe("pending")
    const series = [serie("a", "quarterfinal", 2, 7, 7), serie("b", "quarterfinal", 3, 6, 3), serie("c", "quarterfinal", 4, 5, 5)]
    const b = bracketOf(7, series, "quarterfinal_7")
    expect(findBracketMatchup(b, series, "semifinal", "t1", "t5")).toBe("match")
    expect(findBracketMatchup(b, series, "semifinal", "t3", "t7")).toBe("match")
    expect(findBracketMatchup(b, series, "semifinal", "t1", "t7")).toBe("mismatch")
  })
  it("con 9 equipos el 8.º y el 9.º juegan por puesto", () => {
    const b = bracketOf(9, [], "quarterfinal_7")
    expect(findBracketMatchup(b, [], "placement", "t8", "t9")).toBe("match")
    expect(findBracketMatchup(b, [], "placement", "t6", "t7")).toBe("mismatch")
  })
})

describe("findBracketMatchup", () => {
  it("cuartos: el par del cuadro, en cualquier orden", () => {
    const b = bracketOf(6, [])
    // 6 equipos: 3.º vs 6.º y 4.º vs 5.º
    expect(findBracketMatchup(b, [], "quarterfinal", "t3", "t6")).toBe("match")
    expect(findBracketMatchup(b, [], "quarterfinal", "t5", "t4")).toBe("match")
    expect(findBracketMatchup(b, [], "quarterfinal", "t1", "t6")).toBe("mismatch")
  })

  it("semifinal con un lado que viene de cuartos sin jugar: pendiente", () => {
    const b = bracketOf(6, [])
    expect(findBracketMatchup(b, [], "semifinal", "t1", "t4")).toBe("pending")
  })

  it("semifinal con los cuartos jugados: acepta los ganadores", () => {
    const series = [serie("q1", "quarterfinal", 3, 6, 3), serie("q2", "quarterfinal", 4, 5, 5)]
    const b = bracketOf(6, series)
    expect(findBracketMatchup(b, series, "semifinal", "t1", "t5")).toBe("match")
    expect(findBracketMatchup(b, series, "semifinal", "t3", "t2")).toBe("match")
    expect(findBracketMatchup(b, series, "semifinal", "t1", "t2")).toBe("mismatch")
  })

  it("semifinal con un cuarto jugado y otro no: el conocido se acepta, otros quedan pendientes", () => {
    const series = [serie("q1", "quarterfinal", 3, 6, 3)]
    const b = bracketOf(6, series)
    expect(findBracketMatchup(b, series, "semifinal", "t2", "t3")).toBe("match")
    expect(findBracketMatchup(b, series, "semifinal", "t1", "t4")).toBe("pending")
  })

  it("semifinal en formato semifinales: equipos fijos", () => {
    const b = bracketOf(6, [], "semifinal")
    expect(findBracketMatchup(b, [], "semifinal", "t4", "t1")).toBe("match")
    expect(findBracketMatchup(b, [], "semifinal", "t2", "t3")).toBe("match")
    expect(findBracketMatchup(b, [], "semifinal", "t1", "t3")).toBe("mismatch")
  })

  it("final y 3.er puesto con semis jugadas: ganadores y perdedores", () => {
    const series = [serie("s1", "semifinal", 1, 4, 1), serie("s2", "semifinal", 2, 3, 3)]
    const b = bracketOf(6, series, "semifinal")
    expect(findBracketMatchup(b, series, "final", "t3", "t1")).toBe("match")
    expect(findBracketMatchup(b, series, "final", "t1", "t2")).toBe("mismatch")
    expect(findBracketMatchup(b, series, "third_place", "t4", "t2")).toBe("match")
    expect(findBracketMatchup(b, series, "third_place", "t1", "t3")).toBe("mismatch")
  })

  it("final con una semifinal sin jugar: pendiente", () => {
    const series = [serie("s1", "semifinal", 1, 4, 1), serie("s2", "semifinal", 2, 3)]
    const b = bracketOf(6, series, "semifinal")
    expect(findBracketMatchup(b, series, "final", "t1", "t2")).toBe("pending")
    expect(findBracketMatchup(b, [], "final", "t1", "t2")).toBe("pending")
  })

  it("final directa: sale del cuadro, con y sin 3.er puesto", () => {
    const b = bracketOf(6, [], "final")
    expect(findBracketMatchup(b, [], "final", "t2", "t1")).toBe("match")
    expect(findBracketMatchup(b, [], "final", "t1", "t3")).toBe("mismatch")
    expect(findBracketMatchup(b, [], "third_place", "t3", "t4")).toBe("match")
    const small = bracketOf(3, [], "final")
    expect(findBracketMatchup(small, [], "third_place", "t3", "t2")).toBe("mismatch")
  })

  it("partidos por puesto: un par de los grupos", () => {
    const b = bracketOf(8, [], "semifinal")
    expect(findBracketMatchup(b, [], "placement", "t5", "t6")).toBe("match")
    expect(findBracketMatchup(b, [], "placement", "t8", "t7")).toBe("match")
    expect(findBracketMatchup(b, [], "placement", "t5", "t7")).toBe("mismatch")
  })
})

describe("matchBlockReason", () => {
  const ok = { regularPhaseComplete: true, tableComplete: true }
  it("mismatch da el motivo del cuadro y pending el de la ronda anterior", () => {
    expect(matchBlockReason({ ...ok, status: "mismatch" })).toBe(BLOCK_NOT_IN_BRACKET)
    expect(matchBlockReason({ ...ok, status: "pending" })).toBe(BLOCK_PREVIOUS_ROUND)
    expect(matchBlockReason({ ...ok, status: "match" })).toBeNull()
    expect(matchBlockReason({ regularPhaseComplete: false, tableComplete: true, status: "mismatch" })).toBe(BLOCK_REGULAR_PHASE)
  })
})

describe("evaluateMatchCreation", () => {
  const regular = (status: string) => ({ phase: "regular", series: [{ id: "r", status, home_team_id: "t1", away_team_id: "t2", winner_team_id: null }] })
  const base = (over: Partial<CreationContext> = {}): CreationContext => ({
    rounds: [regular("completed")],
    teams: teams(6),
    standings: standings(6),
    playoffFormat: null,
    placementMode: "pairs",
    ...over,
  })

  it("se puede crear un cuarto del cuadro con todo completo", () => {
    expect(evaluateMatchCreation(base(), "quarterfinal", "t3", "t6")).toBeNull()
  })
  it("fase regular sin terminar o sin series", () => {
    expect(evaluateMatchCreation(base({ rounds: [regular("scheduled")] }), "quarterfinal", "t3", "t6")).toBe(BLOCK_REGULAR_PHASE)
    expect(evaluateMatchCreation(base({ rounds: [] }), "quarterfinal", "t3", "t6")).toBe(BLOCK_REGULAR_PHASE)
  })
  it("una serie cancelada cuenta como terminada", () => {
    expect(evaluateMatchCreation(base({ rounds: [regular("cancelled")] }), "quarterfinal", "t3", "t6")).toBeNull()
  })
  it("tabla incompleta", () => {
    expect(evaluateMatchCreation(base({ standings: standings(4) }), "quarterfinal", "t3", "t6")).toBe(BLOCK_TABLE)
  })
  it("par que no es del cuadro", () => {
    expect(evaluateMatchCreation(base(), "quarterfinal", "t1", "t2")).toBe(BLOCK_NOT_IN_BRACKET)
  })
  it("semifinal con un cuarto sin jugar", () => {
    const ctx = base({
      rounds: [
        regular("completed"),
        { phase: "quarterfinal", series: [{ id: "q", status: "scheduled", home_team_id: "t3", away_team_id: "t6", winner_team_id: null }] },
      ],
    })
    expect(evaluateMatchCreation(ctx, "semifinal", "t1", "t4")).toBe(BLOCK_PREVIOUS_ROUND)
  })
  it("semifinal con los cuartos jugados", () => {
    const q = (id: string, h: string, a: string, w: string) => ({ id, status: "completed", home_team_id: h, away_team_id: a, winner_team_id: w })
    const ctx = base({ rounds: [regular("completed"), { phase: "quarterfinal", series: [q("a", "t3", "t6", "t3"), q("b", "t4", "t5", "t4")] }] })
    expect(evaluateMatchCreation(ctx, "semifinal", "t1", "t4")).toBeNull()
  })
  it("si el cuadro no se puede armar, queda pendiente", () => {
    expect(evaluateMatchCreation(base({ teams: teams(3), standings: standings(3) }), "quarterfinal", "t1", "t2")).toBe(BLOCK_PREVIOUS_ROUND)
  })
})
