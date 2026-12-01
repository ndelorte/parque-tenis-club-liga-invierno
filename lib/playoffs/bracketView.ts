import type {
  PlayoffSlot,
  ProvisionalBracket,
  QuarterFinalMatchup,
  SemifinalSide,
} from "./types"
import { resolveSemifinalSide, semifinalCandidateIds, semifinalSideLabel } from "./generateProvisionalBracket"

// Lógica pura para dibujar el cuadro de la fase final (página de categoría y
// tablero de la edición): qué columnas hay, qué tarjetas van en cada una, qué
// serie cargada corresponde a cada semifinal y a cada partido por puesto.

type TeamPair = { home_team_id: string; away_team_id: string }

export function bracketColumns(bracket: ProvisionalBracket) {
  return { quarterfinals: bracket.quarterfinals.length > 0, semifinals: bracket.semifinals.length > 0 }
}

// Empareja las series de semifinal cargadas con las semifinales del cuadro
// (mismo orden que `bracket.semifinals`). Primero por equipos que ambas
// comparten con los candidatos del cruce; si el club cargó otro cruce, por el
// equipo que espera; y lo que sobre, en orden.
export function matchSemifinalSeries<T extends TeamPair>(bracket: ProvisionalBracket, series: T[]): (T | undefined)[] {
  const result: (T | undefined)[] = bracket.semifinals.map(() => undefined)
  const used = new Set<T>()
  const candidates = bracket.semifinals.map((sf) => semifinalCandidateIds(bracket, sf.matchNumber))
  const fixed = bracket.semifinals.map((sf) =>
    [sf.home, sf.away].flatMap((side) => (side.kind === "team" ? [side.slot.team.id] : [])),
  )

  const pass = (belongs: (s: T, index: number) => boolean) => {
    bracket.semifinals.forEach((_, index) => {
      if (result[index]) return
      const found = series.find((s) => !used.has(s) && belongs(s, index))
      if (found) {
        result[index] = found
        used.add(found)
      }
    })
  }
  pass((s, i) => candidates[i].includes(s.home_team_id) && candidates[i].includes(s.away_team_id))
  pass((s, i) => fixed[i].includes(s.home_team_id) || fixed[i].includes(s.away_team_id))
  pass((s, i) => candidates[i].includes(s.home_team_id) || candidates[i].includes(s.away_team_id))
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
// "ganador de 4° vs 5°" mientras el cuarto no tenga ganador.
function opponentText(bracket: ProvisionalBracket, side: SemifinalSide): string {
  const known = resolveSemifinalSide(bracket, side)
  if (known) return known.team.name
  if (side.kind === "quarterfinal") {
    const q = bracket.quarterfinals.find((m) => m.matchNumber === side.matchNumber)
    return q ? `ganador de ${q.home.seed}° vs ${q.away.seed}°` : "ganador de cuartos"
  }
  return semifinalSideLabel(bracket, side)
}

// Cuadros históricos (categorías sin formato elegido) de 5 y 6 equipos: se
// dibujan igual que antes de que existieran los formatos, con sus textos y su
// orden de tarjetas.
export function isLegacyFormat(bracket: ProvisionalBracket): boolean {
  return bracket.format === "five_team" || bracket.format === "six_team"
}

function legacyQuarterItems(bracket: ProvisionalBracket): QuarterColumnItem[] {
  const [first, second, third] = bracket.byes
  const q = bracket.quarterfinals
  if (bracket.format === "five_team") {
    return [
      { kind: "bye", slot: first, note: `Semifinal contra ${second?.team.name ?? "2°"}` },
      { kind: "bye", slot: second, note: `Semifinal contra ${first?.team.name ?? "1°"}` },
      { kind: "quarterfinal", qf: q[0], note: `Ganador contra ${third?.team.name ?? "3°"}` },
      { kind: "bye", slot: third, note: "Semifinal contra ganador de 4° vs 5°" },
    ]
  }
  return [
    { kind: "bye", slot: first, note: "Semifinal contra ganador de 3° vs 6°" },
    { kind: "quarterfinal", qf: q[0], note: `Ganador contra ${first?.team.name ?? "1°"}` },
    { kind: "quarterfinal", qf: q[1], note: `Ganador contra ${second?.team.name ?? "2°"}` },
    { kind: "bye", slot: second, note: "Semifinal contra ganador de 4° vs 5°" },
  ]
}

function legacySemifinals(bracket: ProvisionalBracket): ProjectedSemifinal[] {
  const [first, second, third] = bracket.byes
  const note = "Ganador a la final"
  if (bracket.format === "five_team") {
    return [
      { key: "sf1", homeName: first?.team.name ?? "1°", homeId: first?.team.id, awayName: second?.team.name ?? "2°", awayId: second?.team.id, note },
      { key: "sf2", homeName: third?.team.name ?? "3°", homeId: third?.team.id, awayName: "Ganador de cuartos", note },
    ]
  }
  return [
    { key: "sf1", homeName: first?.team.name ?? "1°", homeId: first?.team.id, awayName: "Ganador 3° vs 6°", note },
    { key: "sf2", homeName: second?.team.name ?? "2°", homeId: second?.team.id, awayName: "Ganador de cuartos", note },
  ]
}

// Tarjetas de la columna de cuartos: cada cuarto y cada equipo que pasa directo
// a semifinal, agrupados por la semifinal a la que van. Con `legacy` conserva
// el orden y los textos del formato histórico. Sin cuartos no hay columna.
export function quarterColumnItems(bracket: ProvisionalBracket, legacy = false): QuarterColumnItem[] {
  if (bracket.quarterfinals.length === 0) return []
  if (legacy && isLegacyFormat(bracket)) return legacyQuarterItems(bracket)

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
        items.push({ kind: "bye", slot: side.slot, note: `Semifinal contra ${opponentText(bracket, other)}` })
        return
      }
      const qf = bracket.quarterfinals.find((m) => m.matchNumber === side.matchNumber)
      const key = `qf-${side.matchNumber}`
      if (!qf || seen.has(key)) return
      seen.add(key)
      items.push({ kind: "quarterfinal", qf, note: `Ganador contra ${opponentText(bracket, other)}` })
    })
  }
  return items
}

// Semifinales proyectadas: ambos lados resueltos o su etiqueta ("Ganador 4° vs 5°").
export function projectedSemifinals(bracket: ProvisionalBracket, legacy = false): ProjectedSemifinal[] {
  if (legacy && isLegacyFormat(bracket)) return legacySemifinals(bracket)
  // Sin cuartos no hay otra columna que muestre la posición de cada equipo.
  const withSeed = bracket.quarterfinals.length === 0
  const describe = (side: SemifinalSide) => {
    const known = resolveSemifinalSide(bracket, side)
    return {
      name: known ? (withSeed ? `${known.seed}° ${known.team.name}` : known.team.name) : semifinalSideLabel(bracket, side),
      id: known?.team.id,
    }
  }
  return bracket.semifinals.map((sf) => {
    const home = describe(sf.home)
    const away = describe(sf.away)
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

export function slotLabel(slot: PlayoffSlot): string {
  return `${slot.seed}° ${slot.team.name}`
}
