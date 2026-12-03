import { describe, it, expect } from "vitest"
import {
  adminSemifinalSeries,
  buildAdminBracket,
  bracketUnavailableHint,
  findPlacementSeries,
  formatNeedsMoreTeams,
  hasPlayoffSeries,
  playoffFormatHelp,
  seriesOutcome,
  unmatchedPlayoffSeries,
  type AdminSeriesLike,
} from "../adminBracket"
import { generateBracket } from "../generateProvisionalBracket"
import { isCheckViolation, isMissingColumnError, MIGRATION_021_MESSAGE } from "../migration021"
import { MIGRATION_023_MESSAGE } from "../migration023"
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

describe("adminSemifinalSeries", () => {
  it("formato semifinal: reconoce cada semi por sus equipos", () => {
    const b = generateBracket(rows(4), { format: "semifinal" })
    const a = serie("a", "semifinal", 2, 3)
    const c = serie("c", "semifinal", 4, 1)
    expect(adminSemifinalSeries(b, [a, c])).toEqual([c, a])
  })

  it("cuartos con 6: SF1 incluye al 1.º o a los del cuarto 4.º-5.º; SF2 al 2.º o 3.º-6.º", () => {
    const b = generateBracket(rows(6))
    const sf1 = serie("sf1", "semifinal", 1, 5)
    const sf2 = serie("sf2", "semifinal", 6, 2)
    expect(adminSemifinalSeries(b, [sf2, sf1])).toEqual([sf1, sf2])
  })

  it("cuartos con 5: SF1 con el 1.º, SF2 con 2.º y 3.º", () => {
    const b = generateBracket(rows(5))
    const sf1 = serie("sf1", "semifinal", 1, 4)
    const sf2 = serie("sf2", "semifinal", 2, 3)
    expect(adminSemifinalSeries(b, [sf1, sf2])).toEqual([sf1, sf2])
  })

  it("con 5 y 6 equipos sin formato, cualquier orden da la misma SF1 y SF2 (SF1 es la del 1.º)", () => {
    for (const [n, a, b2] of [
      [6, serie("a", "semifinal", 1, 5), serie("b", "semifinal", 6, 2)],
      [5, serie("a", "semifinal", 1, 4), serie("b", "semifinal", 2, 3)],
    ] as const) {
      const bracket = generateBracket(rows(n))
      const direct = adminSemifinalSeries(bracket, [a, b2])
      expect(direct).toEqual([a, b2])
      expect(adminSemifinalSeries(bracket, [b2, a])).toEqual(direct)
      expect([direct[0]?.homeTeam.id, direct[0]?.awayTeam.id]).toContain("t1")
    }
  })

  it("cuartos con 8: las semis salen de los ganadores de cuartos", () => {
    const b = generateBracket(rows(8), { format: "quarterfinal_8" })
    const sf1 = serie("sf1", "semifinal", 1, 4)
    const sf2 = serie("sf2", "semifinal", 3, 2)
    expect(adminSemifinalSeries(b, [sf2, sf1])).toEqual([sf1, sf2])
  })

  it("si una semi no se reconoce, la otra es la serie restante", () => {
    const b = generateBracket(rows(4), { format: "semifinal" })
    const known = serie("k", "semifinal", 1, 4)
    const odd = serie("o", "semifinal", 7, 8)
    expect(adminSemifinalSeries(b, [known, odd])).toEqual([known, odd])
  })

  it("ignora series de otras fases y no hay semis en final directa", () => {
    const direct = generateBracket(rows(4), { format: "final" })
    expect(adminSemifinalSeries(direct, [serie("s", "semifinal", 1, 2)])).toEqual([])
    const b = generateBracket(rows(4), { format: "semifinal" })
    expect(adminSemifinalSeries(b, [serie("f", "final", 1, 2)])).toEqual([undefined, undefined])
  })
})

describe("unmatchedPlayoffSeries", () => {
  const ids = (list: AdminSeriesLike[]) => list.map((s) => s.id)

  it("sin series o con todas emparejadas no hay huérfanas", () => {
    const b = buildAdminBracketOrThrow(rows(8), [], { format: "quarterfinal_8", placementMode: "pairs" })
    expect(unmatchedPlayoffSeries(b, [])).toEqual([])
    const all = [
      serie("q1", "quarterfinal", 1, 8),
      serie("sf", "semifinal", 1, 4),
      serie("f", "final", 1, 2),
      serie("t", "third_place", 3, 4),
    ]
    expect(unmatchedPlayoffSeries(b, all)).toEqual([])
  })

  it("al pasar a final directa, cuartos y semis cargados quedan fuera del cuadro", () => {
    const b = buildAdminBracketOrThrow(rows(8), [], { format: "final", placementMode: "pairs" })
    const series = [
      serie("q", "quarterfinal", 4, 5),
      serie("s1", "semifinal", 1, 4),
      serie("s2", "semifinal", 2, 3),
      serie("f", "final", 1, 2),
    ]
    expect(ids(unmatchedPlayoffSeries(b, series))).toEqual(["q", "s1", "s2"])
  })

  it("un cuarto cuyo par ya no es del cuadro, y las semis de más, quedan sin emparejar", () => {
    const b = buildAdminBracketOrThrow(rows(6), [], {})
    const series = [
      serie("q-ok", "quarterfinal", 3, 6),
      serie("q-old", "quarterfinal", 4, 6),
      serie("s1", "semifinal", 1, 5),
      serie("s2", "semifinal", 6, 2),
      serie("s3", "semifinal", 1, 2),
    ]
    expect(ids(unmatchedPlayoffSeries(b, series))).toEqual(["q-old", "s3"])
  })

  it("segunda final, segundo 3.er puesto y un cuarto repetido quedan sin emparejar", () => {
    const b = buildAdminBracketOrThrow(rows(6), [], {})
    const series = [
      serie("f1", "final", 1, 2),
      serie("f2", "final", 1, 3),
      serie("t1", "third_place", 3, 4),
      serie("t2", "third_place", 5, 6),
      serie("q1", "quarterfinal", 3, 6),
      serie("q2", "quarterfinal", 6, 3),
    ]
    expect(ids(unmatchedPlayoffSeries(b, series))).toEqual(["f2", "t2", "q2"])
  })

  it("partidos por puesto: el par que ya no figura en los grupos queda sin emparejar", () => {
    const b = buildAdminBracketOrThrow(rows(8), [], { format: "semifinal", placementMode: "pairs" })
    const series = [
      serie("p-ok", "placement", 6, 5),
      serie("p-old", "placement", 5, 7),
      serie("p-dup", "placement", 5, 6),
    ]
    expect(ids(unmatchedPlayoffSeries(b, series))).toEqual(["p-old", "p-dup"])
  })

  it("ignora series de la fase regular", () => {
    const b = buildAdminBracketOrThrow(rows(6), [], {})
    expect(unmatchedPlayoffSeries(b, [serie("r", "regular", 1, 2)])).toEqual([])
  })
})

function buildAdminBracketOrThrow(
  r: StandingsRow[],
  series: AdminSeriesLike[],
  options: Parameters<typeof buildAdminBracket>[2],
) {
  const built = buildAdminBracket(r, series, options)
  if (!("bracket" in built)) throw new Error("debería armar el cuadro")
  return built.bracket
}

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

describe("formato cuartos con 7 equipos (ayuda y bloqueo)", () => {
  it("explica el cuadro y avisa si faltan equipos", () => {
    expect(playoffFormatHelp("quarterfinal_7", "pairs", 7)).toBe(
      "Entran al cuadro los primeros 7 equipos: el 1.º pasa directo a semifinales y juegan cuartos 2.º vs 7.º, 3.º vs 6.º y 4.º vs 5.º.",
    )
    expect(playoffFormatHelp("quarterfinal_7", "pairs", 6)).toBe("Este formato necesita 7 equipos y hay 6.")
  })
  it("con 10 equipos suma los partidos por puesto desde el 8.º", () => {
    expect(playoffFormatHelp("quarterfinal_7", "pairs", 10)).toMatch(/Juegan por puesto: 8\.º y 9\.º puesto\. El 10\.º queda sin partido\.$/)
  })
  it("con fixture y menos de 7 equipos no se puede guardar; con 7 sí", () => {
    const base = { format: "quarterfinal_7" as const, savedFormat: null, hasRegularFixture: true }
    expect(formatNeedsMoreTeams({ ...base, teamCount: 6 })).toBe(true)
    expect(formatNeedsMoreTeams({ ...base, teamCount: 7 })).toBe(false)
  })
  it("el mensaje de la migración 023 es legible", () => {
    expect(MIGRATION_023_MESSAGE).toMatch(/migración 023/)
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

describe("formatNeedsMoreTeams", () => {
  const base = { format: "quarterfinal_8" as const, savedFormat: null, teamCount: 6, hasRegularFixture: true }
  it("bloquea un formato nuevo que no alcanza cuando ya hay fixture regular", () => {
    expect(formatNeedsMoreTeams(base)).toBe(true)
  })
  it("sin fixture regular permite cualquier formato", () => {
    expect(formatNeedsMoreTeams({ ...base, hasRegularFixture: false, teamCount: 0 })).toBe(false)
  })
  it("el mismo formato (solo cambia el modo) nunca se bloquea", () => {
    expect(formatNeedsMoreTeams({ ...base, savedFormat: "quarterfinal_8" })).toBe(false)
  })
  it("volver a automático permite", () => {
    expect(formatNeedsMoreTeams({ ...base, format: null, savedFormat: "quarterfinal_8" })).toBe(false)
  })
  it("con equipos suficientes permite", () => {
    expect(formatNeedsMoreTeams({ ...base, teamCount: 8 })).toBe(false)
  })
})

describe("bracketUnavailableHint", () => {
  it("con 4 o más sugiere final directa o semifinales", () => {
    expect(bracketUnavailableHint(4)).toMatch(/Final directa.*Semifinales/)
  })
  it("con 2 o 3 solo final directa", () => {
    for (const n of [2, 3]) {
      expect(bracketUnavailableHint(n)).toMatch(/Final directa/)
      expect(bracketUnavailableHint(n)).not.toMatch(/Semifinales/)
    }
  })
  it("con menos de 2 no sugiere nada", () => {
    expect(bracketUnavailableHint(1)).toBe("Hacen falta al menos 2 equipos para armar la fase final.")
    expect(bracketUnavailableHint(0)).not.toMatch(/Elegí/)
  })
})
