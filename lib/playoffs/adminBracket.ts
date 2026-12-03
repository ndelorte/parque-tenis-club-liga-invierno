// Lógica pura del panel de playoffs (components/admin/playoff-manager.tsx):
// armar el cuadro con series ya cargadas, reconocer qué serie es cada
// semifinal o partido por puesto, y el texto de ayuda del formato elegido.

import type { StandingsRow } from "@/lib/tournament/types"
import {
  BRACKET_SIZE,
  generateBracket,
  generateBracketForFormat,
  mergeProvisionalBracketWithScheduledMatches,
} from "./generateProvisionalBracket"
import { matchSemifinalSeries } from "./bracketView"
import type { PlacementMode, PlayoffFormat, ProvisionalBracket } from "./types"

type TeamRef = { id: string; name: string }

export type AdminSeriesLike = {
  id: string
  phase: string
  homeTeam: TeamRef
  awayTeam: TeamRef
  scheduledDate?: string | null
  scheduledTime?: string | null
  status: string
  winnerTeamId: string | null
}

// Cuadro del panel: el formato elegido (o el histórico) con los cuartos ya
// cargados mezclados. Si no alcanzan los equipos, devuelve el mensaje.
export function buildAdminBracket(
  rows: StandingsRow[],
  series: AdminSeriesLike[],
  options: { format?: PlayoffFormat | null; placementMode?: PlacementMode } = {},
): { bracket: ProvisionalBracket } | { error: string } {
  try {
    const generated = generateBracket(rows, options)
    const merged = mergeProvisionalBracketWithScheduledMatches(
      generated,
      series
        .filter((p) => p.phase === "quarterfinal")
        .map((p) => ({
          id: p.id,
          home_team_id: p.homeTeam.id,
          away_team_id: p.awayTeam.id,
          scheduled_date: p.scheduledDate ?? undefined,
          scheduled_time: p.scheduledTime ?? undefined,
          status: p.status,
          winner_team_id: p.winnerTeamId,
        })),
    )
    return { bracket: merged }
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

// Serie cargada de cada semifinal, en el orden de `bracket.semifinals` (SF1,
// SF2). Solo mira las series de fase `semifinal`; el emparejado es el mismo del
// tablero y de la página (`matchSemifinalSeries` de bracketView).
export function adminSemifinalSeries<T extends AdminSeriesLike>(bracket: ProvisionalBracket, series: T[]): (T | undefined)[] {
  return matchSemifinalSeries(
    bracket,
    series.filter((s) => s.phase === "semifinal"),
    (s) => [s.homeTeam.id, s.awayTeam.id],
  )
}

// Serie de partido por puesto entre dos equipos, sin importar el orden.
export function findPlacementSeries<T extends AdminSeriesLike>(
  series: T[],
  teamAId: string,
  teamBId: string,
): T | undefined {
  return series.find(
    (s) =>
      s.phase === "placement" &&
      ((s.homeTeam.id === teamAId && s.awayTeam.id === teamBId) ||
        (s.homeTeam.id === teamBId && s.awayTeam.id === teamAId)),
  )
}

// Ganador y perdedor de una serie ya decidida (null mientras no hay ganador).
export function seriesOutcome<T extends AdminSeriesLike>(
  series: T | undefined,
): { winner: T["homeTeam"] | null; loser: T["homeTeam"] | null } {
  if (!series?.winnerTeamId) return { winner: null, loser: null }
  const homeWon = series.homeTeam.id === series.winnerTeamId
  return {
    winner: homeWon ? series.homeTeam : series.awayTeam,
    loser: homeWon ? series.awayTeam : series.homeTeam,
  }
}

// Cualquier serie de fase final (cuartos, semis, final, 3.er puesto, puestos).
export function hasPlayoffSeries(series: ReadonlyArray<{ phase: string }>): boolean {
  return series.length > 0
}

const PLAYOFF_PHASES = ["quarterfinal", "semifinal", "final", "third_place", "placement"]

// Series de fase final que no quedaron emparejadas con ninguna tarjeta del
// cuadro actual: pasa si cambió la tabla o el formato después de crearlas, o si
// hay una segunda final o un segundo 3.er puesto. Usa los mismos criterios que
// el panel para cada tarjeta (cuartos y partidos por puesto por par de
// equipos, semifinales por `adminSemifinalSeries`, final y 3.er puesto la
// primera que haya).
export function unmatchedPlayoffSeries<T extends AdminSeriesLike>(bracket: ProvisionalBracket, series: T[]): T[] {
  const matched = new Set<T>()
  const quarters = series.filter((s) => s.phase === "quarterfinal")
  const samePair = (s: T, a: string, b: string) =>
    (s.homeTeam.id === a && s.awayTeam.id === b) || (s.homeTeam.id === b && s.awayTeam.id === a)

  for (const qf of bracket.quarterfinals) {
    const found = quarters.find((s) => samePair(s, qf.home.team.id, qf.away.team.id))
    if (found) matched.add(found)
  }
  for (const sf of adminSemifinalSeries(bracket, series)) if (sf) matched.add(sf)
  for (const phase of ["final", "third_place"]) {
    const found = series.find((s) => s.phase === phase)
    if (found) matched.add(found)
  }
  for (const group of bracket.placements) {
    for (const m of group.matches) {
      const found = findPlacementSeries(series, m.home.team.id, m.away.team.id)
      if (found) matched.add(found)
    }
  }
  return series.filter((s) => PLAYOFF_PHASES.includes(s.phase) && !matched.has(s))
}

const pos = (n: number) => `${n}.º`

function fakeRows(count: number): StandingsRow[] {
  return Array.from({ length: count }, (_, i) => {
    const team = { id: `t${i + 1}`, name: `Equipo ${i + 1}`, slug: "", category_id: "", active: true }
    return {
      team_id: team.id, team, played: 0, won: 0, lost: 0, points: 0,
      courts_won: 0, courts_lost: 0, courts_diff: 0, sets_won: 0, sets_lost: 0, sets_diff: 0,
      games_won: 0, games_lost: 0, games_diff: 0, position: i + 1,
    }
  })
}

// El formato elegido no se puede guardar: cambia respecto del guardado, la
// categoría ya tiene fixture regular (los equipos están definidos) y son menos
// de los que pide. Sin fixture regular se puede elegir cualquier formato, y
// guardar solo el modo de partidos por puesto nunca se bloquea.
export function formatNeedsMoreTeams(params: {
  format: PlayoffFormat | null
  savedFormat: PlayoffFormat | null
  teamCount: number
  hasRegularFixture: boolean
}): boolean {
  const { format, savedFormat, teamCount, hasRegularFixture } = params
  return format !== null && format !== savedFormat && hasRegularFixture && BRACKET_SIZE[format] > teamCount
}

// Qué probar cuando el cuadro no se puede armar con los equipos que hay.
export function bracketUnavailableHint(teamCount: number): string {
  if (teamCount < 2) return "Hacen falta al menos 2 equipos para armar la fase final."
  if (teamCount < 4) return "Elegí «Final directa» en Formato de la fase final."
  return "Elegí «Final directa» o «Semifinales» en Formato de la fase final."
}

// Texto de ayuda del formato elegido: cuántos equipos entran y quiénes juegan
// por puesto, según la cantidad actual de equipos de la categoría.
export function playoffFormatHelp(
  format: PlayoffFormat | null,
  placementMode: PlacementMode,
  teamCount: number,
): string {
  if (!format) {
    if (teamCount < 5) {
      return `Con ${teamCount} equipos todavía no se puede armar el cuadro automático: hacen falta 5 o más.`
    }
    if (teamCount === 5) {
      return "Automático con 5 equipos: juegan cuartos 4.º y 5.º, y 1.º, 2.º y 3.º esperan en semifinales. No hay partidos por puesto."
    }
    return `Automático con ${teamCount} equipos: entran los 6 primeros (3.º vs 6.º y 4.º vs 5.º en cuartos; 1.º y 2.º esperan). Los demás no juegan partidos por puesto.`
  }

  const size = BRACKET_SIZE[format]
  if (teamCount < size) return `Este formato necesita ${size} equipos y hay ${teamCount}.`

  const bracket = generateBracketForFormat(fakeRows(teamCount), format, placementMode)
  const parts: string[] = [
    format === "final"
      ? "Entran 1.º y 2.º a la final."
      : format === "quarterfinal_7"
        ? "Entran al cuadro los primeros 7 equipos: el 1.º pasa directo a semifinales y juegan cuartos 2.º vs 7.º, 3.º vs 6.º y 4.º vs 5.º."
        : `Entran al cuadro los primeros ${size} equipos.`,
  ]
  let covered = size
  if (bracket.directThirdPlace) {
    parts.push("3.º y 4.º juegan por el tercer puesto.")
    covered += 2
  }
  if (bracket.placements.length > 0) {
    const groups = bracket.placements.map((g) => (g.teams.length === 3 ? `${g.label} (todos contra todos)` : g.label))
    parts.push(`Juegan por puesto: ${groups.join("; ")}.`)
    covered += bracket.placements.reduce((n, g) => n + g.teams.length, 0)
  }
  if (covered < teamCount) {
    parts.push(
      covered + 1 === teamCount
        ? `El ${pos(teamCount)} queda sin partido.`
        : `Del ${pos(covered + 1)} al ${pos(teamCount)} quedan sin partido.`,
    )
  }
  return parts.join(" ")
}
