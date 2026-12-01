import { describe, it, expect } from "vitest"
import {
  buildAdminBracket,
  findPlacementSeries,
  hasPlayoffSeries,
  matchSemifinalSeries,
  playoffFormatHelp,
  seriesOutcome,
  type AdminSeriesLike,
} from "../adminBracket"
import { generateBracket } from "../generateProvisionalBracket"
import { isCheckViolation, isMissingColumnError, MIGRATION_021_MESSAGE } from "../migration021"
import { placementRoundNumber, validatePlacementSpec } from "../validatePlayoffTeams"
import type { StandingsRow } from "@/lib/tournament/types"

function rows(n: number): StandingsRow[] {
  return Array.from({ length: n }, (_, i) => {
    const position = i + 1
    const team = { id: `t${position}`, name: `Equipo ${position}`, slug: "", category_id: "c", active: true }
    return {
      team_id: team.id, team, played: 0, won: 0, lost: 0, points: 0,
      courts_won: 0, courts_lost: 0, courts_diff: 0, sets_won: 0, sets_lost: 0, sets_diff: 0,
      games_won: 0, games_lost: 0, games_diff: 0, position,
    }
  })
}

function serie(id: string, phase: string, home: number, away: number, winner?: number): AdminSeriesLike {
  return {
    id, phase, status: winner ? "completed" : "scheduled",
    homeTeam: { id: `t${home}`, name: `Equipo ${home}` },
    awayTeam: { id: `t${away}`, name: `Equipo ${away}` },
    winnerTeamId: winner ? `t${winner}` : null,
  }
}

describe("buildAdminBracket", () => {
  it("sin formato mantiene el comportamiento histórico (6 equipos: dos cuartos, dos libres)", () => {
    const r = buildAdminBracket(rows(6), [])
    if (!("bracket" in r)) throw new Error("debería armar el cuadro")
    expect(r.bracket.format).toBe("six_team")
    expect(r.bracket.quarterfinals).toHaveLength(2)
    expect(r.bracket.byes.map((b) => b.team.id)).toEqual(["t1", "t2"])
    expect(r.bracket.placements).toEqual([])
  })

  it("con 4 equipos y sin formato devuelve el mensaje de error", () => {
    const r = buildAdminBracket(rows(4), [])
    expect(r).toEqual({ error: expect.stringContaining("al menos 5 equipos") })
  })

  it("formato elegido sin equipos suficientes devuelve error", () => {
    expect("error" in buildAdminBracket(rows(7), [], { format: "quarterfinal_8" })).toBe(true)
  })

  it("mezcla solo series de cuartos en los cuartos", () => {
    const r = buildAdminBracket(rows(8), [serie("q", "quarterfinal", 8, 1, 1), serie("x", "semifinal", 4, 5)], {
      format: "quarterfinal_8",
    })
    if (!("bracket" in r)) throw new Error("debería armar el cuadro")
    const first = r.bracket.quarterfinals.find((q) => q.matchNumber === 1)
    expect(first?.seriesId).toBe("q")
    expect(first?.winnerTeamId).toBe("t1")
    expect(r.bracket.quarterfinals.filter((q) => q.seriesId)).toHaveLength(1)
  })
})

describe("matchSemifinalSeries", () => {
  it("formato semifinal: reconoce cada semi por sus equipos", () => {
    const b = generateBracket(rows(4), { format: "semifinal" })
    const a = serie("a", "semifinal", 2, 3)
    const c = serie("c", "semifinal", 4, 1)
    expect(matchSemifinalSeries(b, [a, c])).toEqual({ 1: c, 2: a })
  })

  it("cuartos con 6: SF1 incluye al 1.º o a los del cuarto 4.º-5.º; SF2 al 2.º o 3.º-6.º", () => {
    const b = generateBracket(rows(6))
    const sf1 = serie("sf1", "semifinal", 1, 5)
    const sf2 = serie("sf2", "semifinal", 6, 2)
    expect(matchSemifinalSeries(b, [sf2, sf1])).toEqual({ 1: sf1, 2: sf2 })
  })

  it("cuartos con 5: SF1 con el 1.º, SF2 con 2.º y 3.º", () => {
    const b = generateBracket(rows(5))
    const sf1 = serie("sf1", "semifinal", 1, 4)
    const sf2 = serie("sf2", "semifinal", 2, 3)
    expect(matchSemifinalSeries(b, [sf1, sf2])).toEqual({ 1: sf1, 2: sf2 })
  })

  it("cuartos con 8: las semis salen de los ganadores de cuartos", () => {
    const b = generateBracket(rows(8), { format: "quarterfinal_8" })
    const sf1 = serie("sf1", "semifinal", 1, 4)
    const sf2 = serie("sf2", "semifinal", 3, 2)
    expect(matchSemifinalSeries(b, [sf2, sf1])).toEqual({ 1: sf1, 2: sf2 })
  })

  it("si una semi no se reconoce, la otra es la serie restante", () => {
    const b = generateBracket(rows(4), { format: "semifinal" })
    const known = serie("k", "semifinal", 1, 4)
    const odd = serie("o", "semifinal", 7, 8)
    expect(matchSemifinalSeries(b, [known, odd])).toEqual({ 1: known, 2: odd })
  })

  it("ignora series de otras fases y no hay semis en final directa", () => {
    const direct = generateBracket(rows(4), { format: "final" })
    expect(matchSemifinalSeries(direct, [serie("s", "semifinal", 1, 2)])).toEqual({ 1: undefined, 2: undefined })
    const b = generateBracket(rows(4), { format: "semifinal" })
    expect(matchSemifinalSeries(b, [serie("f", "final", 1, 2)])).toEqual({ 1: undefined, 2: undefined })
  })
})

describe("findPlacementSeries", () => {
  const series = [serie("p", "placement", 6, 5), serie("q", "semifinal", 5, 6)]
  it("reconoce el par en cualquier orden y solo en la fase placement", () => {
    expect(findPlacementSeries(series, "t5", "t6")?.id).toBe("p")
    expect(findPlacementSeries(series, "t6", "t5")?.id).toBe("p")
    expect(findPlacementSeries(series, "t5", "t7")).toBeUndefined()
  })
})

describe("seriesOutcome", () => {
  it("devuelve ganador y perdedor, o null si no hay ganador", () => {
    expect(seriesOutcome(serie("a", "semifinal", 1, 4, 4))).toEqual({
      winner: { id: "t4", name: "Equipo 4" },
      loser: { id: "t1", name: "Equipo 1" },
    })
    expect(seriesOutcome(serie("a", "semifinal", 1, 4))).toEqual({ winner: null, loser: null })
    expect(seriesOutcome(undefined)).toEqual({ winner: null, loser: null })
  })
})

describe("hasPlayoffSeries", () => {
  it("es true con cualquier serie de fase final", () => {
    expect(hasPlayoffSeries([])).toBe(false)
    expect(hasPlayoffSeries([{ phase: "placement" }])).toBe(true)
  })
})

describe("playoffFormatHelp", () => {
  it("automático según la cantidad de equipos", () => {
    expect(playoffFormatHelp(null, "pairs", 4)).toMatch(/hacen falta 5 o más/)
    expect(playoffFormatHelp(null, "pairs", 5)).toMatch(/4\.º y 5\.º/)
    expect(playoffFormatHelp(null, "pairs", 6)).toMatch(/primeros/)
  })
  it("avisa si faltan equipos", () => {
    expect(playoffFormatHelp("quarterfinal_8", "pairs", 6)).toBe("Este formato necesita 8 equipos y hay 6.")
  })
  it("final directa con 4 equipos: 3.º y 4.º por el tercer puesto", () => {
    expect(playoffFormatHelp("final", "pairs", 4)).toBe(
      "Entran 1.º y 2.º a la final. 3.º y 4.º juegan por el tercer puesto.",
    )
  })
  it("final directa con 6 equipos suma 5.º y 6.º por puesto", () => {
    expect(playoffFormatHelp("final", "pairs", 6)).toBe(
      "Entran 1.º y 2.º a la final. 3.º y 4.º juegan por el tercer puesto. Juegan por puesto: 5.º y 6.º puesto.",
    )
  })
  it("semifinales con 9 equipos: pairs deja al 9.º sin partido; triangular los suma", () => {
    expect(playoffFormatHelp("semifinal", "pairs", 9)).toBe(
      "Entran al cuadro los primeros 4 equipos. Juegan por puesto: 5.º y 6.º puesto; 7.º y 8.º puesto. El 9.º queda sin partido.",
    )
    expect(playoffFormatHelp("semifinal", "triangular", 9)).toBe(
      "Entran al cuadro los primeros 4 equipos. Juegan por puesto: 5.º y 6.º puesto; 7.º a 9.º puesto (todos contra todos).",
    )
  })
  it("cuartos con 8 y 8 equipos: nadie queda afuera", () => {
    expect(playoffFormatHelp("quarterfinal_8", "pairs", 8)).toBe("Entran al cuadro los primeros 8 equipos.")
  })
})

describe("migración 021", () => {
  it("detecta columna inexistente (Postgres y PostgREST) y check de fase", () => {
    expect(isMissingColumnError({ code: "42703" })).toBe(true)
    expect(isMissingColumnError({ code: "PGRST204" })).toBe(true)
    expect(isMissingColumnError({ code: "23505" })).toBe(false)
    expect(isMissingColumnError(null)).toBe(false)
    expect(isCheckViolation({ code: "23514" })).toBe(true)
    expect(isCheckViolation({ code: "42703" })).toBe(false)
    expect(MIGRATION_021_MESSAGE).toMatch(/migración 021/)
  })
})

describe("validatePlacementSpec", () => {
  it("acepta puestos 3..40 y grupos de 2 o 3", () => {
    expect(validatePlacementSpec({ fromPosition: 5, size: 2 })).toBeNull()
    expect(validatePlacementSpec({ fromPosition: 3, size: 3 })).toBeNull()
    expect(validatePlacementSpec({ fromPosition: 40, size: 2 })).toBeNull()
  })
  it("rechaza lo demás", () => {
    expect(validatePlacementSpec(undefined)).not.toBeNull()
    expect(validatePlacementSpec({ fromPosition: 2, size: 2 })).not.toBeNull()
    expect(validatePlacementSpec({ fromPosition: 41, size: 2 })).not.toBeNull()
    expect(validatePlacementSpec({ fromPosition: 5.5, size: 2 })).not.toBeNull()
    expect(validatePlacementSpec({ fromPosition: "5", size: 2 })).not.toBeNull()
    expect(validatePlacementSpec({ fromPosition: 5, size: 4 })).not.toBeNull()
  })
  it("el número de ronda es 110 + puesto", () => {
    expect(placementRoundNumber(5)).toBe(115)
  })
})
