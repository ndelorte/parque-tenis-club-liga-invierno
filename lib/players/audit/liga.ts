import type { Calculable, CourtMatchRow, LigaCategoryRow, SeriesRow, TournamentRow } from "./types"

export function isPlayedCourt(c: CourtMatchRow): boolean {
  return !!c.score || !!c.winner_team_id
}

// Las canchas de la Liga son de dobles: hacen falta los cuatro jugadores.
export function hasAllPlayers(c: CourtMatchRow): boolean {
  return !!(c.home_player_1_id && c.home_player_2_id && c.away_player_1_id && c.away_player_2_id)
}

export interface LigaEditionAudit {
  edition: string
  played: number
  missingPlayers: number
  // De las anteriores, cuántas son walkover de cancha.
  missingPlayersWalkover: number
}

export function auditLiga(input: {
  tournaments: TournamentRow[]
  categories: LigaCategoryRow[]
  series: SeriesRow[]
  courts: CourtMatchRow[]
}) {
  const tournamentOfCategory = new Map(input.categories.map((c) => [c.id, c.tournament_id]))
  const tournamentOfSeries = new Map(input.series.map((s) => [s.id, tournamentOfCategory.get(s.category_id)]))
  const h2h: Calculable = { calculable: 0, total: 0 }

  const byEdition: LigaEditionAudit[] = [...input.tournaments]
    .sort((a, b) => a.season - b.season || a.name.localeCompare(b.name))
    .map((t) => {
      const played = input.courts.filter((c) => tournamentOfSeries.get(c.series_id) === t.id && isPlayedCourt(c))
      const missing = played.filter((c) => !hasAllPlayers(c))
      h2h.total += played.length
      h2h.calculable += played.filter((c) => c.winner_team_id && hasAllPlayers(c)).length
      return {
        edition: `${t.name} (${t.season})`,
        played: played.length,
        missingPlayers: missing.length,
        missingPlayersWalkover: missing.filter((c) => c.is_court_walkover).length,
      }
    })

  return { byEdition, h2h }
}
