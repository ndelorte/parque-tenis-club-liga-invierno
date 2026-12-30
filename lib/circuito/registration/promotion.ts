// Aviso de ascenso (D46): alguien con 2 títulos de torneos mensuales del año en
// una categoría se vuelve a inscribir en la misma. No bloquea: los ascensos los
// hace el organizador a mano.
//
// Cuentan solo los torneos mensuales (circuito_editions). No cuentan el
// repechaje, el Mid Master, el Final Master ni los americanos: quien llama pasa
// nada más que torneos mensuales, y categoryOutcome mira solo el cuadro principal.

import { categoryOutcome, type LandingCategoryInput } from "../tournamentLanding"

export const TITLES_FOR_PROMOTION = 2

export interface MonthlyTournament {
  year: number
  categories: readonly LandingCategoryInput[]
}

/** Títulos del año por categoría (slug) y jugador (player_id). */
export type MonthlyTitles = ReadonlyMap<string, ReadonlyMap<string, number>>

/**
 * En dobles el título es de los dos jugadores, aunque después cambien de pareja.
 * Un campeón sin ficha vinculada no suma: no se sabe quién es.
 */
export function countMonthlyTitles(tournaments: readonly MonthlyTournament[], year: number): MonthlyTitles {
  const titles = new Map<string, Map<string, number>>()
  for (const tournament of tournaments) {
    if (tournament.year !== year) continue
    for (const category of tournament.categories) {
      const { championId } = categoryOutcome(category, year)
      const champion = category.participants.find((p) => p.id === championId)
      if (!champion) continue
      const byPlayer = titles.get(category.slug) ?? new Map<string, number>()
      for (const playerId of new Set([champion.player_id, champion.player_2_id])) {
        if (playerId) byPlayer.set(playerId, (byPlayer.get(playerId) ?? 0) + 1)
      }
      titles.set(category.slug, byPlayer)
    }
  }
  return titles
}

/**
 * De los jugadores de una inscripción, los que ya tienen los títulos del aviso en
 * esa categoría. Recibe fichas ya vinculadas: acá no se adivina quién es quién.
 */
export function playersToPromote(
  titles: MonthlyTitles,
  categorySlug: string,
  playerIds: readonly (string | null)[],
): string[] {
  const byPlayer = titles.get(categorySlug)
  return playerIds.filter((id): id is string => id !== null && (byPlayer?.get(id) ?? 0) >= TITLES_FOR_PROMOTION)
}
