// ¿Una serie ya tiene resultado (o está en juego)? Se usa para decidir si se
// puede borrar el fixture de una categoría para rehacerlo después del sorteo.
// Es conservador: ante cualquier rastro de resultado, la serie cuenta como
// "con resultado".

export type SeriesResultSnapshot = {
  status: string
  is_general_walkover?: boolean | null
  winner_team_id?: string | null
  walkover_winner_team_id?: string | null
  /** Cantidad de filas en court_matches de la serie. */
  courtMatchCount: number
}

const RESULT_STATUSES = ["completed", "walkover", "in_progress"]

export function seriesHasResult(series: SeriesResultSnapshot): boolean {
  return (
    RESULT_STATUSES.includes(series.status) ||
    series.is_general_walkover === true ||
    !!series.winner_team_id ||
    !!series.walkover_winner_team_id ||
    series.courtMatchCount > 0
  )
}
