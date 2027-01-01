// Server-only: lecturas de los perfiles de jugador. Todo con la clave pública y solo columnas que
// el sitio ya publica (X1).
import { cache } from "react"
import { buildTwelveMonthRanking } from "@/lib/circuito/ranking12Months"
import { cachedRead } from "@/lib/data/cachedRead"
import { getPlayerRankingCategories, getRankingScores } from "@/lib/data/circuito/rankingPage"
import { getArgentinaDay } from "@/lib/dates/argentina"
import type { RankingPlace } from "@/lib/players/profiles/view"
import { getPlayerHistory } from "./history"
import { getPlayerBySlug } from "./index"

/** Una sola lectura por visita: la usan los metadatos y la página. */
export const findPlayer = cache(getPlayerBySlug)

/** Unas 25 consultas, también una vez por visita. Las renueva revalidatePlayerProfiles(). */
export const getCachedPlayerHistory = cache(cachedRead("jugador-historial", getPlayerHistory))

/** Su puesto en el Ranking de 12 meses de cada categoría donde figura. */
export async function getRankingPlaces(playerId: string): Promise<RankingPlace[]> {
  const today = getArgentinaDay()
  const categories = await getPlayerRankingCategories(playerId, today.year)
  const places = await Promise.all(
    categories.map(async (category) => {
      const { entries } = buildTwelveMonthRanking(await getRankingScores(category.slug, today.year, today.year), today)
      const entry = entries.find((e) => e.playerId === playerId)
      return entry ? [{ category, position: entry.position, points: entry.points }] : []
    }),
  )
  return places.flat()
}
