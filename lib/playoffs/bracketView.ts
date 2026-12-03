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

export type PlacementMatchView<T> = { home: PlayoffSlot; away: PlayoffSlot; series?: T }
export type PlacementGroupView<T> = {
  fromPosition: number
  label: string
  // Tres equipos: se juegan todos contra todos. No hay regla para ordenar el
  // triangular, así que nunca se calculan posiciones finales.
  triangular: boolean
  matches: PlacementMatchView<T>[]
}

// Partidos por puesto del cuadro con la serie cargada de cada uno (si hay).
export function placementView<T extends TeamPair>(bracket: ProvisionalBracket, placementSeries: T[]): PlacementGroupView<T>[] {
  return bracket.placements.map((group) => ({
    fromPosition: group.fromPosition,
    label: group.label,
    triangular: group.teams.length === 3,
    matches: group.matches.map((m) => ({
      home: m.home,
      away: m.away,
      series: findPairSeries(placementSeries, m.home.team.id, m.away.team.id),
    })),
  }))
}

// ---------------------------------------------------------------------------
// Columna "Cuartos" de la página de categoría
// ---------------------------------------------------------------------------

export type QuarterColumnItem =
  | { kind: "bye"; slot: PlayoffSlot; note: string }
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
export function quarterColumnItems(bracket: ProvisionalBracket, teamsConfirmed = true): QuarterColumnItem[] {
  if (bracket.quarterfinals.length === 0) return []

  const items: QuarterColumnItem[] = []
  const seen = new Set<string>()
  for (const sf of bracket.semifinals) {
    const sides = [sf.home, sf.away]
    sides.forEach((side, index) => {
      const other = sides[1 - index]
      if (side.kind === "team") {
        const key = `bye-${side.slot.team.id}`
        if (seen.has(key)) return
        seen.add(key)
        items.push({ kind: "bye", slot: side.slot, note: `Semifinal contra ${opponentText(bracket, other, teamsConfirmed)}` })
        return
      }
      const qf = bracket.quarterfinals.find((m) => m.matchNumber === side.matchNumber)
      const key = `qf-${side.matchNumber}`
      if (!qf || seen.has(key)) return
      seen.add(key)
      items.push({ kind: "quarterfinal", qf, note: `Ganador contra ${opponentText(bracket, other, teamsConfirmed)}` })
    })
  }
  return items
}

// Semifinales proyectadas: ambos lados resueltos o su etiqueta ("Ganador 4.º vs 5.º").
// `teamsConfirmed`: false oculta los equipos que pasan directo (solo la
// posición). `semiHasSeries[i]`: la semifinal i ya tiene serie, así que muestra
// los equipos. Un cuarto con ganador cargado resuelve su lado igual.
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

// Texto e id de equipo de un lugar del cuadro. Sin nombres no se pasa el id,
// para que no salgan medallas ni links de equipo.
export function slotDisplay(slot: PlayoffSlot, showName: boolean): { label: string; teamId?: string } {
  return { label: slotLabel(slot, showName), teamId: showName ? slot.team.id : undefined }
}
