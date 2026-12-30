import { MIGRATION_031_RACE_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createAdminClient } from "@/lib/supabase/admin"
import { createPublicClient } from "@/lib/supabase/public"

// Jugadores que el organizador sacó de la Carrera de una categoría en un año
// (migración 031, I12). `categorySlug` es el de la categoría en el Ranking
// (rankingCategorySlug): la Carrera junta los torneos de todo el año.

/** Los player_id que están afuera. Sin la migración, ninguno; otro error se lanza. */
export async function getRaceExclusions(categorySlug: string, year: number): Promise<string[]> {
  const { data, error } = await createPublicClient()
    .from("circuito_race_exclusions")
    .select("player_id")
    .eq("category_slug", categorySlug)
    .eq("year", year)
    .order("player_id")
  if (isMissingTableError(error)) return []
  if (error || !data) throw new Error(`No se pudo leer quién está fuera de la Carrera (${error?.code || "sin código"}).`)
  return (data as { player_id: string }[]).map((row) => row.player_id)
}

/** Saca a un jugador de esa Carrera o lo devuelve. Repetirlo no cambia nada. */
export async function setRaceExclusion(input: {
  playerId: string
  categorySlug: string
  year: number
  excluded: boolean
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const row = { player_id: input.playerId, category_slug: input.categorySlug, year: input.year }
  const table = createAdminClient().from("circuito_race_exclusions")
  const { error } = input.excluded
    ? await table.upsert(row, { onConflict: "category_slug,year,player_id", ignoreDuplicates: true })
    : await table.delete().match(row)
  if (!error) return { ok: true }
  if (isMissingTableError(error)) return { ok: false, error: MIGRATION_031_RACE_MESSAGE }
  console.error("No se guardó un cambio en la Carrera del Circuito:", error.code || "sin código")
  return { ok: false, error: "No se pudo guardar el cambio en la Carrera. Probá de nuevo." }
}
