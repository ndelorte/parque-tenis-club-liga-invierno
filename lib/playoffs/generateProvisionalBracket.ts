import type { StandingsRow } from "@/lib/tournament/types"
import {
  PLACEMENT_MODES,
  PLAYOFF_FORMATS,
  type PlacementGroup,
  type PlacementMode,
  type PlayoffFormat,
  type PlayoffSlot,
  type ProvisionalBracket,
  type QuarterFinalMatchup,
  type SemifinalSide,
} from "./types"

// Cuántos equipos entran al cuadro en cada formato.
export const BRACKET_SIZE: Record<PlayoffFormat, number> = {
  final: 2,
  semifinal: 4,
  quarterfinal_5: 5,
  quarterfinal_6: 6,
  quarterfinal_7: 7,
  quarterfinal_8: 8,
}

export const PLAYOFF_FORMAT_LABEL: Record<PlayoffFormat, string> = {
  final: "Final directa (1.º vs 2.º)",
  semifinal: "Semifinales (4 equipos)",
  quarterfinal_5: "Cuartos con 5 equipos (1.º a 3.º esperan)",
  quarterfinal_6: "Cuartos con 6 equipos (1.º y 2.º esperan)",
  quarterfinal_7: "Cuartos con 7 equipos (1.º espera)",
  quarterfinal_8: "Cuartos con 8 equipos",
}

export function parsePlayoffFormat(value: unknown): PlayoffFormat | undefined {
  return (PLAYOFF_FORMATS as readonly unknown[]).includes(value) ? (value as PlayoffFormat) : undefined
}

export function parsePlacementMode(value: unknown): PlacementMode {
  return (PLACEMENT_MODES as readonly unknown[]).includes(value) ? (value as PlacementMode) : "pairs"
}

function slots(standings: StandingsRow[]): PlayoffSlot[] {
  return [...standings]
    .sort((a, b) => a.position - b.position)
    .map((row, index) => ({ seed: index + 1, team: row.team }))
}

function qf(matchNumber: 1 | 2 | 3 | 4, home: PlayoffSlot, away: PlayoffSlot): QuarterFinalMatchup {
  return { matchNumber, home, away, status: "pending" }
}

const team = (slot: PlayoffSlot): SemifinalSide => ({ kind: "team", slot })
const winnerOf = (matchNumber: 1 | 2 | 3 | 4): SemifinalSide => ({ kind: "quarterfinal", matchNumber })

export function placementLabel(fromPosition: number, size: number): string {
  return size === 3
    ? `${fromPosition}.º a ${fromPosition + 2}.º puesto`
    : `${fromPosition}.º y ${fromPosition + 1}.º puesto`
}

// Partidos por puesto para los equipos que quedan fuera del cuadro, en orden
// de tabla: de a dos (5.º-6.º, 7.º-8.º...). Si son impares, el último queda
// sin partido ("pairs") o los últimos tres juegan un triangular ("triangular").
export function buildPlacementGroups(rest: PlayoffSlot[], mode: PlacementMode): PlacementGroup[] {
  const groups: PlacementGroup[] = []
  const triangular = mode === "triangular" && rest.length >= 3 && rest.length % 2 === 1
  const pairedUntil = triangular ? rest.length - 3 : rest.length - (rest.length % 2)

  for (let i = 0; i < pairedUntil; i += 2) {
    const [a, b] = [rest[i], rest[i + 1]]
    groups.push({ fromPosition: a.seed, label: placementLabel(a.seed, 2), teams: [a, b], matches: [{ home: a, away: b }] })
  }
  if (triangular) {
    const [a, b, c] = rest.slice(-3)
    groups.push({
      fromPosition: a.seed,
      label: placementLabel(a.seed, 3),
      teams: [a, b, c],
      matches: [
        { home: a, away: b },
        { home: a, away: c },
        { home: b, away: c },
      ],
    })
  }
  return groups
}

// Arma el cuadro para un formato elegido. `withPlacements` en false deja
// afuera los partidos por puesto (comportamiento histórico, sin formato elegido).
export function generateBracketForFormat(
  standings: StandingsRow[],
  format: PlayoffFormat,
  placementMode: PlacementMode = "pairs",
  withPlacements = true,
): ProvisionalBracket {
  const all = slots(standings)
  const size = BRACKET_SIZE[format]
  if (all.length < size) {
    throw new Error(`Se necesitan ${size} equipos para generar el cuadro, hay ${all.length}`)
  }
  const s = all.slice(0, size)
  let rest = all.slice(size)

  const base = { byes: [] as PlayoffSlot[], quarterfinals: [] as QuarterFinalMatchup[] }
  let bracket: Omit<ProvisionalBracket, "placements">

  switch (format) {
    case "final": {
      // El 3.er puesto lo juegan 3.º y 4.º de la tabla, si están.
      const third = rest.length >= 2 ? { home: rest[0], away: rest[1] } : undefined
      if (third) rest = rest.slice(2)
      bracket = { ...base, format: "two_team", semifinals: [], directFinal: { home: s[0], away: s[1] }, directThirdPlace: third }
      break
    }
    case "semifinal":
      bracket = {
        ...base,
        format: "four_team",
        byes: s,
        semifinals: [
          { matchNumber: 1, home: team(s[0]), away: team(s[3]) },
          { matchNumber: 2, home: team(s[1]), away: team(s[2]) },
        ],
      }
      break
    case "quarterfinal_5":
      bracket = {
        format: "five_team",
        byes: [s[0], s[1], s[2]],
        quarterfinals: [qf(1, s[3], s[4])],
        semifinals: [
          { matchNumber: 1, home: team(s[0]), away: winnerOf(1) },
          { matchNumber: 2, home: team(s[1]), away: team(s[2]) },
        ],
      }
      break
    case "quarterfinal_6":
      bracket = {
        format: "six_team",
        byes: [s[0], s[1]],
        quarterfinals: [qf(1, s[2], s[5]), qf(2, s[3], s[4])],
        semifinals: [
          { matchNumber: 1, home: team(s[0]), away: winnerOf(2) },
          { matchNumber: 2, home: winnerOf(1), away: team(s[1]) },
        ],
      }
      break
    case "quarterfinal_7":
      // El 1.º pasa directo; cuartos 2.º-7.º (1), 3.º-6.º (2) y 4.º-5.º (3).
      bracket = {
        format: "seven_team",
        byes: [s[0]],
        quarterfinals: [qf(1, s[1], s[6]), qf(2, s[2], s[5]), qf(3, s[3], s[4])],
        semifinals: [
          { matchNumber: 1, home: team(s[0]), away: winnerOf(3) },
          { matchNumber: 2, home: winnerOf(1), away: winnerOf(2) },
        ],
      }
      break
    case "quarterfinal_8":
      bracket = {
        format: "eight_team",
        byes: [],
        quarterfinals: [qf(1, s[0], s[7]), qf(2, s[3], s[4]), qf(3, s[2], s[5]), qf(4, s[1], s[6])],
        semifinals: [
          { matchNumber: 1, home: winnerOf(1), away: winnerOf(2) },
          { matchNumber: 2, home: winnerOf(3), away: winnerOf(4) },
        ],
      }
      break
  }

  return { ...bracket, placements: withPlacements ? buildPlacementGroups(rest, placementMode) : [] }
}

export function generateSixTeamQuarterfinals(standings: StandingsRow[]): ProvisionalBracket {
  return generateBracketForFormat(standings, "quarterfinal_6", "pairs", false)
}

export function generateFiveTeamQuarterfinals(standings: StandingsRow[]): ProvisionalBracket {
  return generateBracketForFormat(standings.slice().sort((a, b) => a.position - b.position).slice(0, 5), "quarterfinal_5", "pairs", false)
}

// Sin formato elegido: cuartos con 5 o 6 según la cantidad de equipos.
export function generateProvisionalBracket(
  standings: StandingsRow[],
  teamsCount: number
): ProvisionalBracket {
  if (teamsCount === 5 && standings.length >= 5) {
    return generateFiveTeamQuarterfinals(standings)
  }
  if (teamsCount >= 6 && standings.length >= 6) {
    return generateSixTeamQuarterfinals(standings)
  }
  throw new Error(`No se puede generar el cuadro: se necesitan al menos 5 equipos (hay ${standings.length})`)
}

export type BracketOptions = { format?: PlayoffFormat | null; placementMode?: PlacementMode }

// Con formato elegido usa ese; si no, el histórico.
export function generateBracket(standings: StandingsRow[], options: BracketOptions = {}): ProvisionalBracket {
  return options.format
    ? generateBracketForFormat(standings, options.format, options.placementMode ?? "pairs")
    : generateProvisionalBracket(standings, standings.length)
}

// Equipos que pueden jugar una semifinal del cuadro: los que ya están o los
// dos de cada cuarto que la alimenta. Sirve para reconocer qué serie cargada
// corresponde a cada semifinal.
export function semifinalCandidateIds(bracket: ProvisionalBracket, matchNumber: 1 | 2): string[] {
  const sf = bracket.semifinals.find((m) => m.matchNumber === matchNumber)
  if (!sf) return []
  return [sf.home, sf.away].flatMap((side) => {
    if (side.kind === "team") return [side.slot.team.id]
    const q = bracket.quarterfinals.find((m) => m.matchNumber === side.matchNumber)
    return q ? [q.home.team.id, q.away.team.id] : []
  })
}

// Equipo de un lado de la semifinal, si ya se conoce (directo o ganador del cuarto).
export function resolveSemifinalSide(bracket: ProvisionalBracket, side: SemifinalSide): PlayoffSlot | null {
  if (side.kind === "team") return side.slot
  const q = bracket.quarterfinals.find((m) => m.matchNumber === side.matchNumber)
  if (!q?.winnerTeamId) return null
  return q.home.team.id === q.winnerTeamId ? q.home : q.away
}

// Texto de un lado todavía sin definir: "Ganador 4.º vs 5.º".
export function semifinalSideLabel(bracket: ProvisionalBracket, side: SemifinalSide): string {
  const known = resolveSemifinalSide(bracket, side)
  if (known) return known.team.name
  if (side.kind === "team") return side.slot.team.name
  const q = bracket.quarterfinals.find((m) => m.matchNumber === side.matchNumber)
  return q ? `Ganador ${q.home.seed}.º vs ${q.away.seed}.º` : "Ganador de cuartos"
}

type ScheduledSeriesStub = {
  id: string
  home_team_id: string
  away_team_id: string
  scheduled_date?: string
  scheduled_time?: string
  status: string
  winner_team_id?: string | null
  phase?: string
}

export function mergeProvisionalBracketWithScheduledMatches(
  bracket: ProvisionalBracket,
  playoffSeries: ScheduledSeriesStub[]
): ProvisionalBracket {
  const enrichedQFs = bracket.quarterfinals.map((qf) => {
    const match = playoffSeries.find(
      (s) =>
        (s.home_team_id === qf.home.team.id && s.away_team_id === qf.away.team.id) ||
        (s.home_team_id === qf.away.team.id && s.away_team_id === qf.home.team.id)
    )
    if (!match) return qf

    const status: QuarterFinalMatchup["status"] =
      match.status === "completed"
        ? "completed"
        : match.status === "walkover"
        ? "walkover"
        : match.status === "scheduled" || match.status === "rescheduled"
        ? "scheduled"
        : "pending"

    return {
      ...qf,
      seriesId: match.id,
      scheduledDate: match.scheduled_date,
      scheduledTime: match.scheduled_time,
      status,
      winnerTeamId: match.winner_team_id ?? undefined,
    }
  })

  return { ...bracket, quarterfinals: enrichedQFs }
}

// Arma el bracket a partir de standings + series de playoff ya cargadas, o
// devuelve null si todavía no hay suficientes equipos/resultados. Evita
// repetir el try/catch en cada página que renderiza el cuadro.
export function buildBracketOrNull(
  standings: StandingsRow[],
  playoffSeries: ScheduledSeriesStub[],
  options: BracketOptions = {},
): ProvisionalBracket | null {
  try {
    const generated = generateBracket(standings, options)
    // Solo los cuartos: una serie de otra fase entre los mismos equipos no
    // tiene que marcar el cuarto como jugado.
    const quarterfinals = playoffSeries.filter((s) => !s.phase || s.phase === "quarterfinal")
    return mergeProvisionalBracketWithScheduledMatches(generated, quarterfinals)
  } catch {
    return null
  }
}
