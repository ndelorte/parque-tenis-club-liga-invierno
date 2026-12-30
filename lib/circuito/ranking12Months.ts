// Ranking de 12 meses con defensa de puntos: define a los preclasificados
// (reglas-circuito-del-parque.md, "Ranking y Carrera", D43). La Carrera, que
// define a los 8 de cada Master, sale de los mismos torneos contados desde enero.
//
// Los puntos son por jugador. Los americanos no están incluidos (OQ-69). Quien no
// tiene puntos en la ventana no aparece: ahí los preclasificados los elige el
// organizador. Lo que falta definir está en OQ-63 y OQ-86.

import {
  buildAnnualRanking,
  type AnnualRanking,
  type AnnualRankingEntry,
  type AnnualRankingTournament,
} from "./buildAnnualRanking"
import { sameLevel } from "./masterQualifiers"
import { usesRules2027 } from "./season"
import type { YearMonth } from "./seasonTournaments"
import type { CategoryProgress } from "./tournamentLivePoints"

/** Una categoría en un torneo mensual, con los puntos de tournamentLivePoints.ts. */
export interface CategoryTournament extends YearMonth {
  editionId: string
  editionName: string
  progress: CategoryProgress
  points: readonly { playerId: string; playerName: string; points: number }[]
}

export interface TwelveMonthEntry extends AnnualRankingEntry {
  position: number // se comparte si el empate sigue después del desempate: 1, 1, 3
}

export interface TwelveMonthRanking {
  entries: TwelveMonthEntry[]
  tournaments: (AnnualRankingTournament & YearMonth)[] // en orden cronológico
}

const monthIndex = (t: YearMonth) => t.year * 12 + t.month

/**
 * Momento en que un torneo saca los puntos del mismo mes del año anterior: cuando
 * empieza, con el cuadro sorteado. Para que sea al terminar, `=== "finished"`.
 */
const replacesLastYear = (progress: CategoryProgress) => progress !== "not_drawn"

/**
 * Ranking de una categoría al mes `today` (hora argentina). No reconstruye
 * rankings pasados: de cada torneo toma cómo está ahora.
 */
export function buildTwelveMonthRanking(
  tournaments: readonly CategoryTournament[],
  today: YearMonth,
): TwelveMonthRanking {
  const now = monthIndex(today)
  // Un torneo se puede sortear unos días antes de su mes. Más adelante no hay
  // torneos reales: la base tiene ediciones de prueba en años lejanos.
  const known = tournaments.filter((t) => monthIndex(t) <= now + 1)
  const replaced = new Set(known.filter((t) => replacesLastYear(t.progress)).map((t) => monthIndex(t) - 12))
  // Sin torneo que los saque, caen al terminar el mes en que cumplen un año.
  const counted = known.filter((t) => monthIndex(t) + 12 >= now && !replaced.has(monthIndex(t)))

  const ranking = buildAnnualRanking(toRows(counted))
  const entries: TwelveMonthEntry[] = []
  for (const [i, entry] of ranking.entries.entries()) {
    const previous = entries[i - 1]
    entries.push({ ...entry, position: previous && sameLevel(previous, entry) ? previous.position : i + 1 })
  }

  const yearOf = new Map(counted.map((t) => [t.editionId, t.year]))
  return {
    entries,
    tournaments: ranking.tournaments
      .map((t) => ({ ...t, year: yearOf.get(t.editionId)! }))
      .sort((a, b) => monthIndex(a) - monthIndex(b)),
  }
}

/** Carrera: los puntos del año desde enero, también los del torneo en juego. */
export function buildRace(tournaments: readonly CategoryTournament[], year: number): AnnualRanking {
  return buildAnnualRanking(toRows(tournaments.filter((t) => t.year === year)))
}

function toRows(tournaments: readonly CategoryTournament[]) {
  return tournaments.flatMap(({ editionId, editionName, month, points }) =>
    points.map((p) => ({ ...p, editionId, editionName, month })),
  )
}

/**
 * En qué Ranking cuenta una categoría de un torneo: los puntos de "+50" de 2026
 * van a +50 Primera. El resto conserva su slug y las nuevas arrancan de cero.
 */
export function rankingCategorySlug(slug: string, year: number): string {
  return slug === "caballeros-mas50-single" && !usesRules2027(year) ? "caballeros-mas50-primera-single" : slug
}
