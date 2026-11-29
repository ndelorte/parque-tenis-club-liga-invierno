// Fixture de la fase regular agrupado por fecha (ronda), para el tablero de la
// edición en celular. Solo agrupa y ordena por número de fecha: no toca el
// orden de las series dentro de cada fecha ni sus datos.

interface RoundLike {
  id: string
  phase: string
  round_number: number
  name: string
  series: readonly unknown[]
}

export interface FixtureRoundGroup<S> {
  roundId: string
  roundNumber: number
  // "Fecha 3": el nombre de la ronda, o "Fecha N" si no tiene.
  label: string
  series: S[]
}

export function groupRegularFixtureByRound<R extends RoundLike>(rounds: readonly R[]): FixtureRoundGroup<R["series"][number]>[] {
  return [...rounds]
    .filter((r) => r.phase === "regular" && r.series.length > 0)
    .sort((a, b) => a.round_number - b.round_number)
    .map((r) => ({
      roundId: r.id,
      roundNumber: r.round_number,
      label: r.name?.trim() || `Fecha ${r.round_number}`,
      series: [...r.series],
    }))
}

const DONE = new Set(["completed", "walkover"])

export function isSeriesDone(status: string): boolean {
  return DONE.has(status)
}

// Resultado de una serie terminada: "2–1", o "WO" si fue W.O. general.
export function seriesResultLabel(series: {
  is_general_walkover: boolean
  home_courts_won?: number | null
  away_courts_won?: number | null
}): string {
  return series.is_general_walkover ? "WO" : `${series.home_courts_won ?? 0}–${series.away_courts_won ?? 0}`
}
