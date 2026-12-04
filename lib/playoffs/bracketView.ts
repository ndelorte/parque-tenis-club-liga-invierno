import type {
  PlayoffSlot,
  ProvisionalBracket,
  QuarterFinalMatchup,
  SemifinalSide,
} from "./types"
import { resolveSemifinalSide, semifinalCandidateIds, semifinalSideLabel } from "./generateProvisionalBracket"
import { showTeamNames } from "./regularPhase"

// Lógica pura para dibujar el cuadro de la fase final (página de categoría y
// tablero de la edición): qué columnas hay, qué tarjetas van en cada una, qué
// serie cargada corresponde a cada semifinal y a cada partido por puesto.

type TeamPair = { home_team_id: string; away_team_id: string }

export function bracketColumns(bracket: ProvisionalBracket) {
  return { quarterfinals: bracket.quarterfinals.length > 0, semifinals: bracket.semifinals.length > 0 }
}

// Empareja las series de semifinal cargadas con las semifinales del cuadro
// (mismo orden que `bracket.semifinals`). Es la única implementación: la usan
// el panel y el tablero, así que no depende del orden de las series.
// Pasadas, de la más a la menos segura: series con los dos equipos entre los
// candidatos del cruce; si el club cargó otro cruce, por el equipo que espera;
// por cualquier candidato; y lo que sobre, en orden.
// Para series con otra forma (el panel guarda `homeTeam.id`), se pasa cómo
// leer los dos equipos.
export function matchSemifinalSeries<T extends TeamPair>(bracket: ProvisionalBracket, series: T[]): (T | undefined)[]
export function matchSemifinalSeries<T>(
  bracket: ProvisionalBracket,
  series: T[],
  teamIds: (s: T) => readonly [string, string],
): (T | undefined)[]
export function matchSemifinalSeries<T>(
  bracket: ProvisionalBracket,
  series: T[],
  teamIds: (s: T) => readonly [string, string] = (s) => {
    const pair = s as unknown as TeamPair
    return [pair.home_team_id, pair.away_team_id]
  },
): (T | undefined)[] {
  const result: (T | undefined)[] = bracket.semifinals.map(() => undefined)
  const used = new Set<T>()
  const candidates = bracket.semifinals.map((sf) => semifinalCandidateIds(bracket, sf.matchNumber))
  const fixed = bracket.semifinals.map((sf) =>
    [sf.home, sf.away].flatMap((side) => (side.kind === "team" ? [side.slot.team.id] : [])),
  )

  const pass = (belongs: (home: string, away: string, index: number) => boolean) => {
    bracket.semifinals.forEach((_, index) => {
      if (result[index]) return
      const found = series.find((s) => {
        if (used.has(s)) return false
        const [home, away] = teamIds(s)
        return belongs(home, away, index)
      })
      if (found) {
        result[index] = found
        used.add(found)
      }
    })
  }
  pass((h, a, i) => candidates[i].includes(h) && candidates[i].includes(a))
  pass((h, a, i) => fixed[i].includes(h) || fixed[i].includes(a))
  pass((h, a, i) => candidates[i].includes(h) || candidates[i].includes(a))
  pass(() => true)
  return result
}

// Serie entre dos equipos, sin importar quién figura de local.
export function findPairSeries<T extends TeamPair>(series: T[], teamA: string, teamB: string): T | undefined {
  return series.find(
    (s) =>
      (s.home_team_id === teamA && s.away_team_id === teamB) ||
      (s.home_team_id === teamB && s.away_team_id === teamA),
  )
}

export type PlacementMatchView<T> = {
  home: PlayoffSlot
  away: PlayoffSlot
  series?: T
  // Mientras la fase regular está en juego y el partido no tiene serie, solo la posición.
  showNames: boolean
  homeView: SlotView
  awayView: SlotView
}
export type PlacementGroupView<T> = {
  fromPosition: number
  label: string
  // Tres equipos: se juegan todos contra todos. No hay regla para ordenar el
  // triangular, así que nunca se calculan posiciones finales.
  triangular: boolean
  matches: PlacementMatchView<T>[]
}

// Partidos por puesto del cuadro con la serie cargada de cada uno (si hay).
export function placementView<T extends TeamPair>(
  bracket: ProvisionalBracket,
  placementSeries: T[],
  teamsConfirmed = true,
): PlacementGroupView<T>[] {
  return bracket.placements.map((group) => ({
    fromPosition: group.fromPosition,
    label: group.label,
    triangular: group.teams.length === 3,
    matches: group.matches.map((m) => {
      const series = findPairSeries(placementSeries, m.home.team.id, m.away.team.id)
      const showNames = showTeamNames(teamsConfirmed, !!series)
      return { home: m.home, away: m.away, series, showNames, homeView: slotDisplay(m.home, showNames), awayView: slotDisplay(m.away, showNames) }
    }),
  }))
}

// Partidos por puesto de las vistas públicas. Decisión del club (2026-12-04):
// los partidos por puesto no se van a jugar, así que no se anuncian. Solo se
// muestran los que ya tienen una serie jugada (historial de ediciones pasadas).
// El panel admin sigue viendo todos (usa bracket.placements).
export function publicPlacementView<T extends TeamPair & { status: string }>(
  bracket: ProvisionalBracket,
  placementSeries: T[],
  teamsConfirmed = true,
): PlacementGroupView<T>[] {
  return placementView(bracket, placementSeries, teamsConfirmed)
    .map((group) => ({
      ...group,
      matches: group.matches.filter((m) => m.series?.status === "completed" || m.series?.status === "walkover"),
    }))
    .filter((group) => group.matches.length > 0)
}

// ---------------------------------------------------------------------------
// Columna "Cuartos" de la página de categoría
// ---------------------------------------------------------------------------

export type QuarterColumnItem =
  | { kind: "bye"; slot: PlayoffSlot; note: string; showName: boolean }
  | { kind: "quarterfinal"; qf: QuarterFinalMatchup; note: string }

export type ProjectedSemifinal = {
  key: string
  homeName: string
  awayName: string
  homeId?: string
  awayId?: string
  note: string
}

// Texto de un rival en una oración ("Semifinal contra ..."): el equipo, o
// "ganador de 4.º vs 5.º" mientras el cuarto no tenga ganador.
function opponentText(bracket: ProvisionalBracket, side: SemifinalSide, teamsConfirmed: boolean): string {
  // Un equipo que pasa directo muestra solo la posición hasta confirmar equipos;
  // el ganador de un cuarto ya cargado sigue resolviendo su lado.
  if (side.kind === "team") return teamsConfirmed ? side.slot.team.name : positionLabel(side.slot)
  const known = resolveSemifinalSide(bracket, side)
  if (known) return known.team.name
  if (side.kind === "quarterfinal") {
    const q = bracket.quarterfinals.find((m) => m.matchNumber === side.matchNumber)
    return q ? `ganador de ${q.home.seed}.º vs ${q.away.seed}.º` : "ganador de cuartos"
  }
  return semifinalSideLabel(bracket, side)
}

// Tarjetas de la columna de cuartos: cada cuarto y cada equipo que pasa directo
// a semifinal, agrupados por la semifinal a la que van. Sin cuartos no hay columna.
// `semiHasSeries[i]`: la semifinal i ya tiene serie. Desde el hotfix del
// 2026-12-03 no cambia nada: sin la fase regular completa no se muestran equipos.
export function quarterColumnItems(
  bracket: ProvisionalBracket,
  teamsConfirmed = true,
  semiHasSeries: readonly boolean[] = [],
): QuarterColumnItem[] {
  if (bracket.quarterfinals.length === 0) return []

  const items: QuarterColumnItem[] = []
  const seen = new Set<string>()
  for (const [sfIndex, sf] of bracket.semifinals.entries()) {
    const showName = showTeamNames(teamsConfirmed, semiHasSeries[sfIndex] === true)
    const sides = [sf.home, sf.away]
    sides.forEach((side, index) => {
      const other = sides[1 - index]
      if (side.kind === "team") {
        const key = `bye-${side.slot.team.id}`
        if (seen.has(key)) return
        seen.add(key)
        items.push({ kind: "bye", slot: side.slot, showName, note: `Semifinal contra ${opponentText(bracket, other, showName)}` })
        return
      }
      const qf = bracket.quarterfinals.find((m) => m.matchNumber === side.matchNumber)
      const key = `qf-${side.matchNumber}`
      if (!qf || seen.has(key)) return
      seen.add(key)
      items.push({ kind: "quarterfinal", qf, note: `Ganador contra ${opponentText(bracket, other, showName)}` })
    })
  }
  return items
}

// Semifinales proyectadas: ambos lados resueltos o su etiqueta ("Ganador 4.º vs 5.º").
// `teamsConfirmed`: false oculta los equipos que pasan directo (solo la
// posición), tenga o no serie la semifinal (`semiHasSeries[i]`, ver
// showTeamNames). Un cuarto con ganador cargado resuelve su lado igual.
export function projectedSemifinals(
  bracket: ProvisionalBracket,
  teamsConfirmed = true,
  semiHasSeries: readonly boolean[] = [],
): ProjectedSemifinal[] {
  // Sin cuartos no hay otra columna que muestre la posición de cada equipo.
  const withSeed = bracket.quarterfinals.length === 0
  const describe = (side: SemifinalSide, showNames: boolean) => {
    if (side.kind === "team" && !showNames) return { name: positionLabel(side.slot), id: undefined }
    const known = resolveSemifinalSide(bracket, side)
    return {
      name: known ? (withSeed ? slotLabel(known) : known.team.name) : semifinalSideLabel(bracket, side),
      id: known?.team.id,
    }
  }
  return bracket.semifinals.map((sf, index) => {
    const showNames = showTeamNames(teamsConfirmed, semiHasSeries[index] === true)
    const home = describe(sf.home, showNames)
    const away = describe(sf.away, showNames)
    return { key: `sf${sf.matchNumber}`, homeName: home.name, homeId: home.id, awayName: away.name, awayId: away.id, note: "Ganador a la final" }
  })
}

// Orden en que aparecen los cuartos en el tablero (arriba a abajo): "Ganador CF 1", "CF 2"...
export function quarterfinalDisplayOrder(bracket: ProvisionalBracket): number[] {
  const order: number[] = []
  for (const sf of bracket.semifinals) {
    for (const side of [sf.home, sf.away]) {
      if (side.kind === "quarterfinal" && !order.includes(side.matchNumber)) order.push(side.matchNumber)
    }
  }
  return order
}

export function positionLabel(slot: PlayoffSlot): string {
  return `${slot.seed}.º`
}

// "4.º Equipo", o solo "4.º" cuando los equipos todavía no se muestran.
export function slotLabel(slot: PlayoffSlot, showName = true): string {
  return showName ? `${slot.seed}.º ${slot.team.name}` : positionLabel(slot)
}

// Cómo se muestra un lugar del cuadro en las vistas públicas. Sin nombres no
// hay `teamId` (ni medallas ni links de equipo) y `name` queda en la posición.
export type SlotView = { label: string; name: string; seed: number; teamId?: string; showName: boolean }

export function slotDisplay(slot: PlayoffSlot, showName: boolean): SlotView {
  return {
    label: slotLabel(slot, showName),
    name: showName ? slot.team.name : positionLabel(slot),
    seed: slot.seed,
    teamId: showName ? slot.team.id : undefined,
    showName,
  }
}

export type MatchView = { home: SlotView; away: SlotView; showNames: boolean }

// Un partido del cuadro entre dos lugares de la tabla (cuarto, final directa,
// 3.er puesto directo, partido por puesto): nombres solo con la fase regular
// completa o con serie cargada.
export function matchView(match: { home: PlayoffSlot; away: PlayoffSlot }, teamsConfirmed: boolean, hasSeries: boolean): MatchView {
  const showNames = showTeamNames(teamsConfirmed, hasSeries)
  return { home: slotDisplay(match.home, showNames), away: slotDisplay(match.away, showNames), showNames }
}

// Final y 3.er puesto de la página de categoría. En final directa salen de la
// tabla (enmascarados hasta confirmar equipos); si no, de las semifinales. El
// 3.er puesto se muestra si el cuadro tiene semifinales, si hay 3.º y 4.º directo
// de la tabla (final directa) o si el partido ya está cargado.
export function finalPhaseViews(
  bracket: ProvisionalBracket,
  teamsConfirmed: boolean,
  hasSeries: { final: boolean; thirdPlace: boolean },
): {
  final: { home: string; away: string; homeId?: string; awayId?: string }
  third: { home: string; away: string; homeId?: string; awayId?: string } | null
} {
  const { directFinal, directThirdPlace } = bracket
  const fv = directFinal ? matchView(directFinal, teamsConfirmed, hasSeries.final) : null
  const tv = directThirdPlace ? matchView(directThirdPlace, teamsConfirmed, hasSeries.thirdPlace) : null
  const showThird = !!directThirdPlace || bracket.semifinals.length > 0 || hasSeries.thirdPlace
  return {
    final: {
      home: fv?.home.label ?? "Ganador semifinal 1",
      away: fv?.away.label ?? "Ganador semifinal 2",
      homeId: fv?.home.teamId,
      awayId: fv?.away.teamId,
    },
    third: showThird
      ? {
          home: tv?.home.label ?? "Perdedor semifinal 1",
          away: tv?.away.label ?? "Perdedor semifinal 2",
          homeId: tv?.home.teamId,
          awayId: tv?.away.teamId,
        }
      : null,
  }
}
