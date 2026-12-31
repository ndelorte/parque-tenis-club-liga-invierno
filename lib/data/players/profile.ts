// Server-only: lecturas de los perfiles de jugador. Todo con la clave pública y solo columnas que
// el sitio ya publica (X1).
import { cache } from "react"
import { buildTwelveMonthRanking } from "@/lib/circuito/ranking12Months"
import { cachedRead } from "@/lib/data/cachedRead"
import { getPlayerRankingCategories, getRankingScores } from "@/lib/data/circuito/rankingPage"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { getArgentinaDay } from "@/lib/dates/argentina"
import { isMissingColumnError } from "@/lib/playoffs/migration021"
import { profilesEnabled } from "@/lib/players/profiles/enabled"
import type { ProfileDirectory } from "@/lib/players/profiles/links"
import type { RankingPlace } from "@/lib/players/profiles/view"
import { createPublicClient } from "@/lib/supabase/public"
import { getPlayerHistory } from "./history"
import { getPlayerBySlug } from "./index"

/** Una sola lectura por visita: la usan los metadatos y la página. */
export const findPlayer = cache(getPlayerBySlug)

// Unas 25 consultas. Las renueva revalidatePlayerProfiles().
export const getCachedPlayerHistory = cachedRead("jugador-historial", getPlayerHistory)

interface DirectoryRow {
  id: string
  slug: string
  display_name: string
}

async function readDirectory(): Promise<DirectoryRow[]> {
  const { data, error } = await fetchAllRows<DirectoryRow>((from, to) =>
    createPublicClient().from("players").select("id, slug, display_name").order("id").range(from, to),
  )
  if (isMissingColumnError(error)) return [] // sin la migración 024 no hay perfiles
  if (error || !data) throw new Error(`Error leyendo los jugadores: ${error?.message ?? "sin datos"}`)
  return data
}

const cachedDirectory = cachedRead("jugadores-perfiles", readDirectory)

/**
 * Nombre y dirección del perfil de cada jugador. Con los perfiles apagados, o si no se pudo leer,
 * null: los nombres quedan sin enlace y la página se ve igual. Apagados no consulta nada.
 */
export const getProfileDirectory = cache(async (): Promise<ProfileDirectory | null> => {
  if (!profilesEnabled()) return null
  try {
    const rows = await cachedDirectory()
    return new Map(rows.map((r) => [r.id, { slug: r.slug, name: r.display_name }]))
  } catch (error) {
    console.error("[players] getProfileDirectory:", error)
    return null
  }
})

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
