import { describe, it, expect } from "vitest"
import { generateBracketForFormat, generateBracket } from "../generateProvisionalBracket"
import {
  bracketColumns,
  findPairSeries,
  matchSemifinalSeries,
  placementView,
  publicPlacementView,
  projectedSemifinals,
  quarterColumnItems,
  quarterfinalDisplayOrder,
  slotDisplay,
  slotLabel,
  matchView,
  finalPhaseViews,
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
  it("automático de 6: 1.º espera al ganador de 4.º vs 5.º y 2.º al de 3.º vs 6.º", () => {
    const items = quarterColumnItems(generateBracket(standings(6)))
    expect(items.map((i) => (i.kind === "bye" ? `bye${i.slot.seed}` : `qf${i.qf.matchNumber}`))).toEqual(["bye1", "qf2", "qf1", "bye2"])
    expect(items.map((i) => i.note)).toEqual([
      "Semifinal contra ganador de 4.º vs 5.º",
      "Ganador contra Equipo 1",
      "Ganador contra Equipo 2",
      "Semifinal contra ganador de 3.º vs 6.º",
    ])
  })
  it("automático de 5: 1.º espera al ganador de 4.º vs 5.º y 2.º juega contra 3.º", () => {
    const items = quarterColumnItems(generateBracket(standings(5)))
    expect(items.map((i) => (i.kind === "bye" ? `bye${i.slot.seed}` : `qf${i.qf.matchNumber}`))).toEqual(["bye1", "qf1", "bye2", "bye3"])
    expect(items.map((i) => i.note)).toEqual([
      "Semifinal contra ganador de 4.º vs 5.º",
      "Ganador contra Equipo 1",
      "Semifinal contra Equipo 3",
      "Semifinal contra Equipo 2",
    ])
  })
  it("cuartos con 8: cuatro cuartos con la nota del rival de semifinal", () => {
    const items = quarterColumnItems(generateBracketForFormat(standings(8), "quarterfinal_8"))
    expect(items.map((i) => i.kind)).toEqual(["quarterfinal", "quarterfinal", "quarterfinal", "quarterfinal"])
    expect(items[0].note).toBe("Ganador contra ganador de 4.º vs 5.º")
  })
  it("sin cuartos no hay columna", () => {
    expect(quarterColumnItems(generateBracketForFormat(standings(8), "semifinal"))).toEqual([])
  })
})

describe("semifinales proyectadas", () => {
  it("los cruces de 5 y 6 equipos (elegidos o automáticos) son los mismos", () => {
    const names = (b: ReturnType<typeof generateBracket>) =>
      projectedSemifinals(b).map((c) => [c.homeName, c.awayName])
    const six = [["Equipo 1", "Ganador 4.º vs 5.º"], ["Ganador 3.º vs 6.º", "Equipo 2"]]
    const five = [["Equipo 1", "Ganador 4.º vs 5.º"], ["Equipo 2", "Equipo 3"]]
    expect(names(generateBracket(standings(6)))).toEqual(six)
    expect(names(generateBracket(standings(6), { format: "quarterfinal_6" }))).toEqual(six)
    expect(names(generateBracket(standings(7)))).toEqual(six)
    expect(names(generateBracket(standings(5)))).toEqual(five)
    expect(names(generateBracket(standings(5), { format: "quarterfinal_5" }))).toEqual(five)
  })
  it("con semifinales directas muestra posición y nombre", () => {
    const sf = projectedSemifinals(generateBracketForFormat(standings(8), "semifinal"))
    expect(sf.map((c) => [c.homeName, c.awayName])).toEqual([["1.º Equipo 1", "4.º Equipo 4"], ["2.º Equipo 2", "3.º Equipo 3"]])
  })
  it("con cuartos resuelve al ganador cuando ya se jugó", () => {
    const b = generateBracketForFormat(standings(8), "quarterfinal_8")
    expect(projectedSemifinals(b)[0].homeName).toBe("Ganador 1.º vs 8.º")
    const played = { ...b, quarterfinals: b.quarterfinals.map((q) => (q.matchNumber === 1 ? { ...q, winnerTeamId: "t8" } : q)) }
    expect(projectedSemifinals(played)[0]).toMatchObject({ homeName: "Equipo 8", homeId: "t8", awayName: "Ganador 4.º vs 5.º" })
  })
  it("orden de cuartos para el tablero", () => {
    expect(quarterfinalDisplayOrder(generateBracket(standings(6)))).toEqual([2, 1])
    expect(quarterfinalDisplayOrder(generateBracketForFormat(standings(8), "quarterfinal_8"))).toEqual([1, 2, 3, 4])
  })
})

describe("cuartos con 7 equipos en las vistas", () => {
  const b = generateBracketForFormat(standings(7), "quarterfinal_7")
  it("columnas y orden de aparición", () => {
    expect(bracketColumns(b)).toEqual({ quarterfinals: true, semifinals: true })
    expect(quarterfinalDisplayOrder(b)).toEqual([3, 1, 2])
  })
  it("sin fase regular terminada solo muestra posiciones", () => {
    const items = quarterColumnItems(b, false)
    expect(items.map((i) => (i.kind === "bye" ? `bye${i.slot.seed}` : `qf${i.qf.matchNumber}`))).toEqual(["bye1", "qf3", "qf1", "qf2"])
    expect(items.map((i) => i.note)).toEqual([
      "Semifinal contra ganador de 4.º vs 5.º",
      "Ganador contra 1.º",
      "Ganador contra ganador de 3.º vs 6.º",
      "Ganador contra ganador de 2.º vs 7.º",
    ])
    expect(items[0]).toMatchObject({ kind: "bye", showName: false })
    const q = items[2]
    if (q.kind !== "quarterfinal") throw new Error("se esperaba un cuarto")
    expect(matchView(q.qf, false, false)).toMatchObject({ showNames: false, home: { label: "2.º" }, away: { label: "7.º" } })
    expect(projectedSemifinals(b, false).map((c) => [c.homeName, c.awayName])).toEqual([
      ["1.º", "Ganador 4.º vs 5.º"],
      ["Ganador 2.º vs 7.º", "Ganador 3.º vs 6.º"],
    ])
  })
  it("con fase regular terminada muestra los nombres", () => {
    const items = quarterColumnItems(b, true)
    expect(items.map((i) => i.note)).toEqual([
      "Semifinal contra ganador de 4.º vs 5.º",
      "Ganador contra Equipo 1",
      "Ganador contra ganador de 3.º vs 6.º",
      "Ganador contra ganador de 2.º vs 7.º",
    ])
    expect(projectedSemifinals(b, true)[0].homeName).toBe("Equipo 1")
    expect(matchView(b.quarterfinals[0], true, false).home.label).toBe("2.º Equipo 2")
  })
  it("empareja las series de semifinal por mitad del cuadro", () => {
    const a = s("t2", "t3")
    const c = s("t1", "t4")
    expect(matchSemifinalSeries(b, [a, c])).toEqual([c, a])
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
  it("con 5 y 6 equipos sin formato, el orden de las series no cambia SF1 y SF2 (SF1 es la del 1.º)", () => {
    const cases: Array<[number, ReturnType<typeof s>, ReturnType<typeof s>]> = [
      [6, s("t1", "t5"), s("t6", "t2")],
      [5, s("t1", "t4"), s("t2", "t3")],
      // una serie cargada con candidatos de las dos mitades: la completa gana
      [6, s("t4", "t1"), s("t3", "t2")],
    ]
    for (const [n, sf1, sf2] of cases) {
      const auto = generateBracket(standings(n))
      expect(matchSemifinalSeries(auto, [sf1, sf2])).toEqual([sf1, sf2])
      expect(matchSemifinalSeries(auto, [sf2, sf1])).toEqual([sf1, sf2])
      expect(sf1.home_team_id === "t1" || sf1.away_team_id === "t1").toBe(true)
    }
  })
  it("acepta series con otra forma si se indica cómo leer los equipos", () => {
    const six = generateBracket(standings(6))
    const sf1 = { homeTeam: { id: "t1" }, awayTeam: { id: "t5" } }
    const sf2 = { homeTeam: { id: "t6" }, awayTeam: { id: "t2" } }
    const ids = (x: typeof sf1) => [x.homeTeam.id, x.awayTeam.id] as const
    expect(matchSemifinalSeries(six, [sf2, sf1], ids)).toEqual([sf1, sf2])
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
  it("vista pública: solo los partidos por puesto ya jugados", () => {
    expect(publicPlacementView(b, [])).toEqual([])
    expect(publicPlacementView(b, [s("t5", "t6", { status: "scheduled" })])).toEqual([])
    const played = publicPlacementView(b, [s("t6", "t5", { winner_team_id: "t6", status: "completed" })])
    expect(played.map((g) => g.matches.length)).toEqual([1])
    expect(played[0].matches[0].series?.status).toBe("completed")
  })
  it("histórico no tiene partidos por puesto", () => {
    expect(placementView(generateBracket(standings(8)), [])).toEqual([])
  })
})

describe("máscara de nombres (fase regular sin terminar)", () => {
  it("cuartos de 6: los que pasan directo muestran solo la posición", () => {
    const items = quarterColumnItems(generateBracket(standings(6)), false)
    expect(items.map((i) => i.note)).toEqual([
      "Semifinal contra ganador de 4.º vs 5.º",
      "Ganador contra 1.º",
      "Ganador contra 2.º",
      "Semifinal contra ganador de 3.º vs 6.º",
    ])
  })
  it("cuartos de 5: la nota del bye no nombra equipos", () => {
    const items = quarterColumnItems(generateBracket(standings(5)), false)
    expect(items.map((i) => i.note)).toEqual([
      "Semifinal contra ganador de 4.º vs 5.º",
      "Ganador contra 1.º",
      "Semifinal contra 3.º",
      "Semifinal contra 2.º",
    ])
  })
  it("semifinales proyectadas: 1.º vs Ganador 4.º vs 5.º, sin ids", () => {
    const sf = projectedSemifinals(generateBracket(standings(6)), false)
    expect(sf.map((c) => [c.homeName, c.awayName])).toEqual([["1.º", "Ganador 4.º vs 5.º"], ["Ganador 3.º vs 6.º", "2.º"]])
    expect(sf.every((c) => c.homeId === undefined && c.awayId === undefined)).toBe(true)
  })
  it("semifinales directas sin nombres: solo posiciones", () => {
    const sf = projectedSemifinals(generateBracketForFormat(standings(8), "semifinal"), false)
    expect(sf.map((c) => [c.homeName, c.awayName])).toEqual([["1.º", "4.º"], ["2.º", "3.º"]])
  })
  it("un cuarto con ganador cargado sigue resolviendo su lado, el bye queda enmascarado", () => {
    const b = generateBracketForFormat(standings(8), "quarterfinal_8")
    const played = { ...b, quarterfinals: b.quarterfinals.map((q) => (q.matchNumber === 1 ? { ...q, winnerTeamId: "t8" } : q)) }
    expect(projectedSemifinals(played, false)[0]).toMatchObject({ homeName: "Equipo 8", homeId: "t8", awayName: "Ganador 4.º vs 5.º" })
  })
  it("una semifinal con serie cargada tampoco muestra los equipos si la regular no terminó", () => {
    const sf = projectedSemifinals(generateBracketForFormat(standings(8), "semifinal"), false, [true, false])
    expect(sf.map((c) => [c.homeName, c.awayName])).toEqual([["1.º", "4.º"], ["2.º", "3.º"]])
    expect(sf[0].homeId).toBeUndefined()
  })
  it("slotLabel y slotDisplay", () => {
    const slot = generateBracket(standings(6)).byes[0]
    expect(slotLabel(slot)).toBe("1.º Equipo 1")
    expect(slotLabel(slot, false)).toBe("1.º")
    expect(slotDisplay(slot, false)).toMatchObject({ label: "1.º", name: "1.º", teamId: undefined, showName: false })
    expect(slotDisplay(slot, true)).toMatchObject({ label: "1.º Equipo 1", name: "Equipo 1", teamId: "t1", showName: true })
  })
})

const hasNoTeam = (v: { label: string; name: string; teamId?: string }) => {
  expect(v.teamId).toBeUndefined()
  expect(v.label).not.toMatch(/Equipo/)
  expect(v.name).not.toMatch(/Equipo/)
}

describe("máscara con la fase regular en juego: ni nombre ni teamId", () => {
  const final8 = generateBracketForFormat(standings(8), "final")

  it("final directa y 3.er puesto directo", () => {
    const fv = matchView(final8.directFinal!, false, false)
    const tv = matchView(final8.directThirdPlace!, false, false)
    for (const v of [fv.home, fv.away, tv.home, tv.away]) hasNoTeam(v)
    expect([fv.home.label, fv.away.label, tv.home.label, tv.away.label]).toEqual(["1.º", "2.º", "3.º", "4.º"])
  })
  it("con serie cargada sigue sin nombre ni teamId; con la regular completa salen", () => {
    const fv = matchView(final8.directFinal!, false, true)
    hasNoTeam(fv.home); hasNoTeam(fv.away)
    expect(matchView(final8.directFinal!, true, false).away.teamId).toBe("t2")
  })
  it("partidos por puesto", () => {
    const groups = placementView(final8, [], false)
    expect(groups.length).toBeGreaterThan(0)
    for (const g of groups) for (const m of g.matches) { hasNoTeam(m.homeView); hasNoTeam(m.awayView); expect(m.showNames).toBe(false) }
    expect(groups[0].matches[0].homeView.label).toBe("5.º")
    const first = groups[0].matches[0]
    const withSeries = placementView(final8, [s(first.home.team.id, first.away.team.id)], false)
    expect(withSeries[0].matches[0].series).toBeDefined()
    hasNoTeam(withSeries[0].matches[0].homeView)
    expect(withSeries[1].matches[0].homeView.teamId).toBeUndefined()
    expect(placementView(final8, [], true)[0].matches[0].homeView.teamId).toBe(first.home.team.id)
  })
  it("byes y cuartos", () => {
    const b = generateBracket(standings(6))
    const items = quarterColumnItems(b, false)
    for (const i of items) {
      if (i.kind === "bye") { expect(i.showName).toBe(false); hasNoTeam(slotDisplay(i.slot, i.showName)) }
      else { const mv = matchView(i.qf, false, false); hasNoTeam(mv.home); hasNoTeam(mv.away); expect(i.note).not.toMatch(/Equipo/) }
    }
  })
  it("un bye no muestra el nombre aunque su semifinal ya tenga serie", () => {
    const b = generateBracket(standings(6))
    const items = quarterColumnItems(b, false, [true, false])
    for (const i of items) {
      if (i.kind === "bye") expect(i.showName).toBe(false)
      expect(i.note).not.toMatch(/Equipo/)
    }
  })
  it("un cuarto con serie tampoco muestra los equipos", () => {
    const b = generateBracket(standings(6))
    const mv = matchView(b.quarterfinals[0], false, true)
    hasNoTeam(mv.home); hasNoTeam(mv.away)
  })
})

describe("final y 3.er puesto de la página de categoría", () => {
  it("con semifinales el 3.er puesto se muestra siempre, aun sin serie", () => {
    const v = finalPhaseViews(generateBracketForFormat(standings(8), "semifinal"), false, { final: false, thirdPlace: false })
    expect(v.third).toMatchObject({ home: "Perdedor semifinal 1", away: "Perdedor semifinal 2" })
    expect(v.final).toMatchObject({ home: "Ganador semifinal 1", away: "Ganador semifinal 2" })
    expect(finalPhaseViews(generateBracket(standings(6)), true, { final: false, thirdPlace: false }).third).not.toBeNull()
  })
  it("final directa: posiciones sin teamId hasta confirmar equipos; con la regular completa, nombres", () => {
    const b = generateBracketForFormat(standings(8), "final")
    const masked = finalPhaseViews(b, false, { final: false, thirdPlace: false })
    expect(masked.final).toEqual({ home: "1.º", away: "2.º", homeId: undefined, awayId: undefined })
    expect(masked.third).toMatchObject({ home: "3.º", away: "4.º", homeId: undefined })
    const open = finalPhaseViews(b, true, { final: false, thirdPlace: false })
    expect(open.final).toMatchObject({ home: "1.º Equipo 1", homeId: "t1" })
  })
  it("final directa de 2 equipos sin 3.er puesto no lo dibuja", () => {
    const b = generateBracketForFormat(standings(3), "final")
    if (!b.directThirdPlace) expect(finalPhaseViews(b, false, { final: false, thirdPlace: false }).third).toBeNull()
  })
})
