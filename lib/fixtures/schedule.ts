import { isFreePass } from "@/lib/circuito/scheduleEditor"
import type { ScheduleRow } from "@/lib/circuito/matchSchedule"
import { DEFAULT_VENUE } from "@/lib/circuito/venues"
import type { CircuitoMatchRow } from "@/lib/data/circuito/types"
import type { Database } from "@/lib/supabase/types"

// Sedes y programación de ejemplo. Los días y las horas son inventados; las sedes, las que
// carga la migración 034.

type VenueRow = Database["public"]["Tables"]["circuito_venues"]["Row"]

const OTHER_VENUE = "ducilo"
const venue = (id: string, name: string, address: string, mapUrl: string, order: number): VenueRow => ({
  id,
  name,
  address,
  map_url: mapUrl,
  display_order: order,
  created_at: "2027-01-01T12:00:00.000Z",
})
export const FIXTURE_VENUES: VenueRow[] = [
  venue(DEFAULT_VENUE.id, DEFAULT_VENUE.name, DEFAULT_VENUE.address, DEFAULT_VENUE.mapUrl, 1),
  venue(OTHER_VENUE, "Ducilo", "Calle 151 esquina 5, Berazategui", "https://share.google/QLW68NQqXVd27UCn6", 2),
]

// [días desde el primero, hora, sede]. Sin sede, la de siempre. En orden, para que en cada
// torneo haya de todo: con y sin hora, en las dos sedes, con la sede y sin el día, y sin nada.
const SLOTS: readonly [number | null, string | null, string | null][] = [
  [0, "10:00:00", null],
  [0, "11:30:00", OTHER_VENUE],
  [1, "09:00:00", null],
  [1, null, OTHER_VENUE],
  [null, null, null],
  [2, "20:00:00", OTHER_VENUE],
  [2, null, null],
  [null, null, OTHER_VENUE],
]

/** El turno `index` de la rueda, con los días a partir de `days`. */
export function scheduleSlot(index: number, days: readonly string[]): Required<ScheduleRow> {
  const [day, time, venueId] = SLOTS[index % SLOTS.length]
  return { scheduled_date: day === null ? null : days[day], scheduled_time: time, venue_id: venueId }
}

/**
 * Programa los partidos sin jugar de una categoría mensual, también los que no tienen rivales.
 * En el cuadro no toca los pases libres; en el repechaje sí, porque se programan antes de saber
 * que lo son (y la web no los muestra).
 */
export function scheduleDraw(matches: CircuitoMatchRow[], days: readonly string[], first: number): void {
  matches
    .filter((m) => !m.winner_id && !(m.bracket === "main" && isFreePass(m, matches)))
    .forEach((m, i) => Object.assign(m, scheduleSlot(first + i, days)))
}
