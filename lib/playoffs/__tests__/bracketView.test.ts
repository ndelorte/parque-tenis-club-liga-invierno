import { describe, it, expect } from "vitest"
import { generateBracketForFormat, generateBracket } from "../generateProvisionalBracket"
import {
  bracketColumns,
  findPairSeries,
  matchSemifinalSeries,
  placementView,
  projectedSemifinals,
  quarterColumnItems,
  quarterfinalDisplayOrder,
} from "../bracketView"
import type { StandingsRow } from "@/lib/tournament/types"

function standings(n: number): StandingsRow[] {
  return Array.from({ length: n }, (_, i) => {
    const position = i + 1
    const team = { id: `t${position}`, name: `Equipo ${position}`, slug: `t${position}`, category_id: "c", active: true }
    return {
      team_id: team.id, team, played: 0, won: 0, lost: 0, points: 0,
      courts_won: 0, courts_lost: 0, courts_diff: 0, sets_won: 0, sets_lost: 0, sets_diff: 0,
      games_won: 0, games_lost: 0, games_diff: 0, position,
    }
  })
}
const s = (home: string, away: string, extra: object = {}) => ({ home_team_id: home, away_team_id: away, status: "scheduled", ...extra })

describe("columnas", () => {
  it("final directa solo tiene final; semifinales no tiene cuartos; cuartos tiene todo", () => {
    expect(bracketColumns(generateBracketForFormat(standings(8), "final"))).toEqual({ quarterfinals: false, semifinals: false })
    expect(bracketColumns(generateBracketForFormat(standings(8), "semifinal"))).toEqual({ quarterfinals: false, semifinals: true })
    expect(bracketColumns(generateBracketForFormat(standings(8), "quarterfinal_8"))).toEqual({ quarterfinals: true, semifinals: true })
  })
})

describe("columna de cuartos", () => {
  it("histórico de 6: mismo orden y textos de siempre", () => {
    const items = quarterColumnItems(generateBracket(standings(6)), true)
    expect(items.map((i) => (i.kind === "bye" ? `bye${i.slot.seed}` : `qf${i.qf.matchNumber}`))).toEqual(["bye1", "qf1", "qf2", "bye2"])
    expect(items.map((i) => i.note)).toEqual([
      "Semifinal contra ganador de 3° vs 6°",
      "Ganador contra Equipo 1",
      "Ganador contra Equipo 2",
      "Semifinal contra ganador de 4° vs 5°",
    ])
  })
  it("histórico de 5: mismo orden y textos de siempre", () => {
    const items = quarterColumnItems(generateBracket(standings(5)), true)
    expect(items.map((i) => (i.kind === "bye" ? `bye${i.slot.seed}` : `qf${i.qf.matchNumber}`))).toEqual(["bye1", "bye2", "qf1", "bye3"])
    expect(items.map((i) => i.note)).toEqual([
      "Semifinal contra Equipo 2",
      "Semifinal contra Equipo 1",
      "Ganador contra Equipo 3",
      "Semifinal contra ganador de 4° vs 5°",
    ])
  })
  it("cuartos con 8: cuatro cuartos con la nota del rival de semifinal", () => {
    const items = quarterColumnItems(generateBracketForFormat(standings(8), "quarterfinal_8"))
    expect(items.map((i) => i.kind)).toEqual(["quarterfinal", "quarterfinal", "quarterfinal", "quarterfinal"])
    expect(items[0].note).toBe("Ganador contra ganador de 4° vs 5°")
  })
  it("cuartos con 6 elegidos: 1.º espera al ganador de 4.º vs 5.º", () => {
    const items = quarterColumnItems(generateBracketForFormat(standings(6), "quarterfinal_6"))
    expect(items[0]).toMatchObject({ kind: "bye", note: "Semifinal contra ganador de 4° vs 5°" })
  })
  it("sin cuartos no hay columna", () => {
    expect(quarterColumnItems(generateBracketForFormat(standings(8), "semifinal"))).toEqual([])
  })
})

describe("semifinales proyectadas", () => {
  it("histórico de 6 conserva sus textos", () => {
    const sf = projectedSemifinals(generateBracket(standings(6)), true)
    expect(sf.map((c) => [c.homeName, c.awayName])).toEqual([["Equipo 1", "Ganador 3° vs 6°"], ["Equipo 2", "Ganador de cuartos"]])
  })
  it("con semifinales directas muestra posición y nombre", () => {
    const sf = projectedSemifinals(generateBracketForFormat(standings(8), "semifinal"))
    expect(sf.map((c) => [c.homeName, c.awayName])).toEqual([["1° Equipo 1", "4° Equipo 4"], ["2° Equipo 2", "3° Equipo 3"]])
  })
  it("con cuartos resuelve al ganador cuando ya se jugó", () => {
    const b = generateBracketForFormat(standings(8), "quarterfinal_8")
    expect(projectedSemifinals(b)[0].homeName).toBe("Ganador 1° vs 8°")
    const played = { ...b, quarterfinals: b.quarterfinals.map((q) => (q.matchNumber === 1 ? { ...q, winnerTeamId: "t8" } : q)) }
    expect(projectedSemifinals(played)[0]).toMatchObject({ homeName: "Equipo 8", homeId: "t8", awayName: "Ganador 4° vs 5°" })
  })
  it("orden de cuartos para el tablero", () => {
    expect(quarterfinalDisplayOrder(generateBracket(standings(6)))).toEqual([2, 1])
    expect(quarterfinalDisplayOrder(generateBracketForFormat(standings(8), "quarterfinal_8"))).toEqual([1, 2, 3, 4])
  })
})

describe("series de semifinal", () => {
  const b = generateBracketForFormat(standings(8), "quarterfinal_8")
  it("empareja por los equipos de cada mitad del cuadro", () => {
    const a = s("t2", "t3")
    const c = s("t1", "t4")
    expect(matchSemifinalSeries(b, [a, c])).toEqual([c, a])
  })
  it("si el cruce cargado no coincide, usa el equipo que espera y después el orden", () => {
    const six = generateBracketForFormat(standings(6), "quarterfinal_6")
    const a = s("t1", "t3")
    const c = s("t2", "t4")
    expect(matchSemifinalSeries(six, [c, a])).toEqual([a, c])
    expect(matchSemifinalSeries(six, [s("t9", "t8")])).toEqual([expect.anything(), undefined])
  })
  it("sin series devuelve huecos", () => {
    expect(matchSemifinalSeries(b, [])).toEqual([undefined, undefined])
  })
})

describe("partidos por puesto", () => {
  const b = generateBracketForFormat(standings(9), "semifinal", "triangular")
  it("une cada partido con su serie sin importar el orden de local", () => {
    const series = [s("t6", "t5", { winner_team_id: "t6", status: "completed" })]
    const groups = placementView(b, series)
    expect(groups[0].triangular).toBe(false)
    expect(groups[0].matches[0].series).toBe(series[0])
    expect(groups[1].triangular).toBe(true)
    expect(groups[1].matches.map((m) => m.series)).toEqual([undefined, undefined, undefined])
  })
  it("findPairSeries devuelve undefined si no hay", () => {
    expect(findPairSeries([s("a", "b")], "a", "c")).toBeUndefined()
    expect(findPairSeries([s("a", "b")], "b", "a")).toBeDefined()
  })
  it("histórico no tiene partidos por puesto", () => {
    expect(placementView(generateBracket(standings(8)), [])).toEqual([])
  })
})
