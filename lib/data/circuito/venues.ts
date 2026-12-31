import { MIGRATION_034_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { countByVenue, venueList, type Venue, type VenueCount } from "@/lib/circuito/venues"
import { isFreePass, type MatchSlotRow } from "@/lib/circuito/scheduleEditor"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createPublicClient } from "@/lib/supabase/public"
import type { Database } from "@/lib/supabase/types"

// Sedes del Circuito (H1, migración 034). La sede de cada partido viene en su fila
// (venue_id en los mensuales, venueId en los Master) y se resuelve con venueOf.

type VenueRow = Database["public"]["Tables"]["circuito_venues"]["Row"]

export interface VenuesRead {
  venues: Venue[]
  /** Aviso para el panel si todavía no se puede elegir la sede. */
  migrationMessage: string | null
}

/** Las sedes que se pueden elegir. Sin la migración, solo la de siempre; cualquier otro error se lanza. */
export async function getVenues(): Promise<VenuesRead> {
  const { data, error } = await createPublicClient()
    .from("circuito_venues")
    .select("id, name, address, map_url")
    .order("display_order")
    .order("name")
  if (isMissingTableError(error)) return { venues: venueList([]), migrationMessage: MIGRATION_034_MESSAGE }
  if (error || !data) throw new Error(`No se pudieron leer las sedes (${error?.code || "sin código"}).`)
  return {
    venues: venueList((data as VenueRow[]).map((v) => ({ id: v.id, name: v.name, address: v.address, mapUrl: v.map_url }))),
    migrationMessage: null,
  }
}

/**
 * Las sedes para las páginas públicas. null: no se pudieron leer; el día y la hora se
 * muestran igual, sin sede, y la falla queda en el log.
 */
export async function getPublicVenues(): Promise<Venue[] | null> {
  try {
    return (await getVenues()).venues
  } catch (error) {
    console.error("[Circuito] páginas públicas sin sedes:", error)
    return null
  }
}

// Los ids van en la dirección de la consulta: de a pocos, para no pasar el largo máximo.
const CHUNK = 40

/** Los partidos de esas categorías, tal como están en la base. Una falla se lanza. */
export async function readMatches<Row>(table: "circuito_matches" | "mid_master_matches", categoryIds: readonly string[]): Promise<Row[]> {
  const supabase = createPublicClient()
  const chunks: string[][] = []
  for (let i = 0; i < categoryIds.length; i += CHUNK) chunks.push(categoryIds.slice(i, i + CHUNK))
  const results = await Promise.all(
    chunks.map((ids) =>
      // select("*"): venue_id no existe sin la migración. Las tablas mid_master_* no están tipadas.
      fetchAllRows<Row>((from, to) =>
        supabase.from(table as "circuito_matches").select("*").in("category_id", ids).order("id").range(from, to),
      ),
    ),
  )
  return results.flatMap(({ data, error }) => {
    if (error || !data) throw new Error("No se pudieron leer los partidos.")
    return data
  })
}

/**
 * Cuántos partidos de esas categorías hay en cada sede (H4). Cuentan todos los que figuran
 * en el cuadro, el repechaje y las zonas, también sin día o sin rivales; los pases libres no.
 */
export async function getVenueCounts(
  tournament: "monthly" | "master",
  categoryIds: readonly string[],
  venues: readonly Venue[],
): Promise<VenueCount[]> {
  if (tournament === "master") {
    const rows = await readMatches<{ venue_id?: string | null }>("mid_master_matches", categoryIds)
    return countByVenue(venues, rows.map((m) => m.venue_id))
  }
  const rows = await readMatches<MatchSlotRow & { category_id: string }>("circuito_matches", categoryIds)
  const played = categoryIds.flatMap((id) => {
    const matches = rows.filter((m) => m.category_id === id)
    return matches.filter((m) => !isFreePass(m, matches))
  })
  return countByVenue(venues, played.map((m) => m.venue_id))
}
