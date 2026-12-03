import { describe, it, expect } from "vitest"
import {
  buildBracketOrNull,
  buildPlacementGroups,
  generateBracket,
  generateBracketForFormat,
  parsePlacementMode,
  parsePlayoffFormat,
  resolveSemifinalSide,
  semifinalCandidateIds,
  semifinalSideLabel,
} from "../generateProvisionalBracket"
import type { StandingsRow } from "@/lib/tournament/types"

function standings(n: number): StandingsRow[] {
  // Desordenadas a propósito: el cuadro se arma por `position`.
  return Array.from({ length: n }, (_, i) => {
    const position = n - i
    const team = { id: `t${position}`, name: `Equipo ${position}`, slug: `t${position}`, category_id: "c", active: true }
    return {
      team_id: team.id, team, played: 0, won: 0, lost: 0, points: 0,
      courts_won: 0, courts_lost: 0, courts_diff: 0, sets_won: 0, sets_lost: 0, sets_diff: 0,
      games_won: 0, games_lost: 0, games_diff: 0, position,
    }
  })
}
const pair = (m: { home: { seed: number }; away: { seed: number } }) => `${m.home.seed}-${m.away.seed}`

describe("formato semifinales", () => {
  it("cruza 1.º vs 4.º y 2.º vs 3.º, sin cuartos", () => {
    const b = generateBracketForFormat(standings(8), "semifinal")
    expect(b.format).toBe("four_team")
    expect(b.quarterfinals).toEqual([])
    expect(b.semifinals.map((sf) => [sf.home, sf.away].map((s) => (s.kind === "team" ? s.slot.seed : 0)))).toEqual([[1, 4], [2, 3]])
    expect(semifinalCandidateIds(b, 1)).toEqual(["t1", "t4"])
  })
  it("con 8 equipos: 5.º-6.º y 7.º-8.º por puesto", () => {
    const b = generateBracketForFormat(standings(8), "semifinal")
    expect(b.placements.map((g) => g.label)).toEqual(["5.º y 6.º puesto", "7.º y 8.º puesto"])
    expect(b.placements.map((g) => g.matches.map(pair))).toEqual([["5-6"], ["7-8"]])
  })
  it("con 9 equipos y 'pairs', el 9.º queda sin partido", () => {
    const b = generateBracketForFormat(standings(9), "semifinal", "pairs")
    expect(b.placements.flatMap((g) => g.teams.map((t) => t.seed))).toEqual([5, 6, 7, 8])
  })
  it("con 9 equipos y 'triangular', los últimos tres juegan todos contra todos", () => {
    const b = generateBracketForFormat(standings(9), "semifinal", "triangular")
    expect(b.placements.map((g) => g.label)).toEqual(["5.º y 6.º puesto", "7.º a 9.º puesto"])
    expect(b.placements[1].matches.map(pair)).toEqual(["7-8", "7-9", "8-9"])
  })
  it("con cantidad par afuera, 'triangular' no cambia nada", () => {
    expect(generateBracketForFormat(standings(8), "semifinal", "triangular").placements.map((g) => g.teams.length)).toEqual([2, 2])
  })
  it("con 7 equipos y 'triangular', 5.º a 7.º juegan el triangular", () => {
    expect(generateBracketForFormat(standings(7), "semifinal", "triangular").placements.map((g) => g.label)).toEqual(["5.º a 7.º puesto"])
  })
  it("falla si no alcanzan los equipos", () => {
    expect(() => generateBracketForFormat(standings(3), "semifinal")).toThrow(/4 equipos/)
  })
})

describe("cuartos con 8 equipos", () => {
  const b = generateBracketForFormat(standings(9), "quarterfinal_8", "pairs")
  it("cruza 1-8, 4-5, 3-6 y 2-7, con 1.º y 2.º en mitades opuestas", () => {
    expect(b.quarterfinals.map(pair)).toEqual(["1-8", "4-5", "3-6", "2-7"])
    expect(b.byes).toEqual([])
    expect(semifinalCandidateIds(b, 1).sort()).toEqual(["t1", "t4", "t5", "t8"])
    expect(semifinalCandidateIds(b, 2).sort()).toEqual(["t2", "t3", "t6", "t7"])
  })
  it("el 9.º queda sin partido", () => {
    expect(b.placements).toEqual([])
  })
  it("el lado de la semifinal se resuelve cuando el cuarto tiene ganador", () => {
    const side = b.semifinals[0].home
    expect(resolveSemifinalSide(b, side)).toBeNull()
    expect(semifinalSideLabel(b, side)).toBe("Ganador 1.º vs 8.º")
    const played = { ...b, quarterfinals: b.quarterfinals.map((q) => (q.matchNumber === 1 ? { ...q, winnerTeamId: "t8" } : q)) }
    expect(resolveSemifinalSide(played, side)?.team.id).toBe("t8")
    expect(semifinalSideLabel(played, side)).toBe("Equipo 8")
  })
})

describe("final directa", () => {
  it("1.º vs 2.º, 3.º vs 4.º por el tercer puesto y el resto por puesto", () => {
    const b = generateBracketForFormat(standings(8), "final")
    expect(b.format).toBe("two_team")
    expect(b.semifinals).toEqual([])
    expect(pair(b.directFinal!)).toBe("1-2")
    expect(pair(b.directThirdPlace!)).toBe("3-4")
    expect(b.placements.map((g) => g.label)).toEqual(["5.º y 6.º puesto", "7.º y 8.º puesto"])
  })
  it("con 3 equipos no hay partido por el tercer puesto", () => {
    const b = generateBracketForFormat(standings(3), "final")
    expect(b.directThirdPlace).toBeUndefined()
    expect(b.placements).toEqual([])
  })
})

describe("cuartos con 6 y 5 elegidos", () => {
  it("con 8 equipos y cuartos de 6, 7.º y 8.º juegan por puesto", () => {
    const b = generateBracketForFormat(standings(8), "quarterfinal_6")
    expect(b.quarterfinals.map(pair)).toEqual(["3-6", "4-5"])
    expect(b.placements.map((g) => g.label)).toEqual(["7.º y 8.º puesto"])
  })
  it("cuartos de 5: 4.º vs 5.º y 2.º vs 3.º en semifinal", () => {
    const b = generateBracketForFormat(standings(6), "quarterfinal_5")
    expect(b.quarterfinals.map(pair)).toEqual(["4-5"])
    expect(b.byes.map((s) => s.seed)).toEqual([1, 2, 3])
    expect(b.placements).toEqual([])
  })
})

describe("cruce de semifinales con cuartos de 5 y 6 (decidido por el club)", () => {
  // Cada lado: el equipo que ya está o "ganador de cuarto" (con sus dos equipos).
  const sides = (b: ReturnType<typeof generateBracket>) =>
    b.semifinals.map((sf) =>
      [sf.home, sf.away].map((side) => {
        if (side.kind === "team") return `${side.slot.seed}`
        const q = b.quarterfinals.find((m) => m.matchNumber === side.matchNumber)!
        return `ganador ${pair(q)}`
      }),
    )
  const six = [["1", "ganador 4-5"], ["ganador 3-6", "2"]]
  const five = [["1", "ganador 4-5"], ["2", "3"]]

  it("6 equipos: 1.º vs ganador de 4.º-5.º y 2.º vs ganador de 3.º-6.º", () => {
    expect(sides(generateBracketForFormat(standings(6), "quarterfinal_6"))).toEqual(six)
  })
  it("5 equipos: 1.º vs ganador de 4.º-5.º y 2.º vs 3.º", () => {
    expect(sides(generateBracketForFormat(standings(5), "quarterfinal_5"))).toEqual(five)
  })
  it("el automático (sin formato) cruza igual que el elegido", () => {
    expect(sides(generateBracket(standings(6)))).toEqual(six)
    expect(sides(generateBracket(standings(7)))).toEqual(six)
    expect(sides(generateBracket(standings(5)))).toEqual(five)
  })
})

describe("sin formato elegido (histórico)", () => {
  it("con 8 equipos arma cuartos de 6 y no agrega partidos por puesto", () => {
    const b = generateBracket(standings(8))
    expect(b.format).toBe("six_team")
    expect(b.placements).toEqual([])
  })
  it("buildBracketOrNull devuelve null si no alcanzan los equipos", () => {
    expect(buildBracketOrNull(standings(4), [])).toBeNull()
    expect(buildBracketOrNull(standings(4), [], { format: "semifinal" })?.format).toBe("four_team")
  })
  it("una serie de otra fase entre los mismos equipos no marca el cuarto", () => {
    const b = buildBracketOrNull(
      standings(6),
      [{ id: "s", home_team_id: "t3", away_team_id: "t6", status: "completed", winner_team_id: "t3", phase: "placement" }],
    )
    expect(b?.quarterfinals[0].status).toBe("pending")
  })
})

describe("parseo de lo guardado en la base", () => {
  it("valores desconocidos o ausentes caen al histórico", () => {
    expect(parsePlayoffFormat("semifinal")).toBe("semifinal")
    expect(parsePlayoffFormat("octavos")).toBeUndefined()
    expect(parsePlayoffFormat(undefined)).toBeUndefined()
    expect(parsePlacementMode("triangular")).toBe("triangular")
    expect(parsePlacementMode(null)).toBe("pairs")
  })
  it("buildPlacementGroups con menos de dos equipos no arma nada", () => {
    expect(buildPlacementGroups([], "triangular")).toEqual([])
  })
})

describe("formato cuartos con 7 equipos", () => {
  it("1.º pasa directo; cuartos 2v7, 3v6, 4v5 numerados 1, 2, 3", () => {
    const b = generateBracketForFormat(standings(7), "quarterfinal_7")
    expect(b.format).toBe("seven_team")
    expect(b.byes.map((x) => x.seed)).toEqual([1])
    expect(b.quarterfinals.map((q) => [q.matchNumber, pair(q)])).toEqual([[1, "2-7"], [2, "3-6"], [3, "4-5"]])
    expect(b.placements).toEqual([])
    expect(b.directFinal).toBeUndefined()
  })
  it("semifinal 1: 1.º vs ganador 4.º-5.º; semifinal 2: ganador 2.º-7.º vs ganador 3.º-6.º", () => {
    const b = generateBracketForFormat(standings(7), "quarterfinal_7")
    expect(b.semifinals.map((sf) => [sf.home, sf.away].map((x) => (x.kind === "team" ? `t${x.slot.seed}` : `q${x.matchNumber}`)))).toEqual([["t1", "q3"], ["q1", "q2"]])
    expect(semifinalCandidateIds(b, 1)).toEqual(["t1", "t4", "t5"])
    expect(semifinalCandidateIds(b, 2)).toEqual(["t2", "t7", "t3", "t6"])
    expect(semifinalSideLabel(b, b.semifinals[0].away)).toBe("Ganador 4.º vs 5.º")
    expect(semifinalSideLabel(b, b.semifinals[1].home)).toBe("Ganador 2.º vs 7.º")
  })
  it("las semifinales se resuelven al cargar los cuartos", () => {
    const b = generateBracketForFormat(standings(7), "quarterfinal_7")
    const played = {
      ...b,
      quarterfinals: b.quarterfinals.map((q) => ({ ...q, winnerTeamId: q.away.team.id })),
    }
    expect(resolveSemifinalSide(played, played.semifinals[0].away)?.team.id).toBe("t5")
    expect(resolveSemifinalSide(played, played.semifinals[1].home)?.team.id).toBe("t7")
    expect(resolveSemifinalSide(played, played.semifinals[1].away)?.team.id).toBe("t6")
    expect(resolveSemifinalSide(b, b.semifinals[1].home)).toBeNull()
  })
  it("con 8 o más equipos, del 8.º en adelante juegan por puesto", () => {
    const b8 = generateBracketForFormat(standings(8), "quarterfinal_7")
    expect(b8.placements).toEqual([])
    const b9 = generateBracketForFormat(standings(9), "quarterfinal_7", "pairs")
    expect(b9.placements.map((g) => g.label)).toEqual(["8.º y 9.º puesto"])
    const b10 = generateBracketForFormat(standings(10), "quarterfinal_7", "triangular")
    expect(b10.placements.map((g) => g.label)).toEqual(["8.º a 10.º puesto"])
    expect(generateBracketForFormat(standings(10), "quarterfinal_7", "pairs").placements.map((g) => g.label)).toEqual(["8.º y 9.º puesto"])
  })
  it("falla con menos de 7 equipos y se reconoce como formato", () => {
    expect(() => generateBracketForFormat(standings(6), "quarterfinal_7")).toThrow(/7 equipos/)
    expect(parsePlayoffFormat("quarterfinal_7")).toBe("quarterfinal_7")
    expect(buildBracketOrNull(standings(6), [], { format: "quarterfinal_7" })).toBeNull()
  })
})
