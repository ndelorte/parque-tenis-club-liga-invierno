// Día, hora y sede de un partido sin jugar, como se muestran en la web pública
// (product/circuito-2027-diseno.md, "Día, hora y sede"): un solo formato para torneos
// mensuales, Mid Master y Final Master.

import { dateParts } from "@/lib/dates/dateOnly"
import type { MatchSchedule } from "./matchSchedule"
import { shownSchedule, type MatchSlotRow } from "./scheduleEditor"
import { shownVenue, type Venue } from "./venues"

export interface MatchWhen {
  shortDay: string // "Sáb 9"
  day: string // "Sábado 9"
  time: string | null // "9:00"; null: con día y sin hora
  venue: Venue | null // null: no se pudieron leer las sedes
  spoken: string // "Sábado 9 de enero, 9:00, en Parque Tenis"
}

/** null: no está programado, porque no tiene día (aunque tenga la sede elegida). */
export function matchWhen({ date, time, venueId }: MatchSchedule, venues: readonly Venue[] | null): MatchWhen | null {
  if (!date) return null
  const { weekday, day, month } = dateParts(date)
  const hour = time?.replace(/^0(?=\d)/, "") ?? null
  const venue = shownVenue(venues, venueId)
  return {
    shortDay: `${weekday.slice(0, 3)} ${day}`,
    day: `${weekday} ${day}`,
    time: hour,
    venue,
    spoken: [`${weekday} ${day} de ${month}`, hour, venue && `en ${venue.name}`].filter(Boolean).join(", "),
  }
}

export type WhenByMatch = ReadonlyMap<string, MatchWhen>

/**
 * Los partidos programados de una categoría mensual, por id. `matches` son todos los de la
 * categoría: un pase libre del repechaje se reconoce por la ronda siguiente.
 */
export function categoryWhen(matches: readonly MatchSlotRow[], venues: readonly Venue[] | null): WhenByMatch {
  const scheduled = new Map<string, MatchWhen>()
  for (const match of matches) {
    const schedule = match.winner_id ? null : shownSchedule(match, matches)
    const when = schedule && matchWhen(schedule, venues)
    if (when) scheduled.set(match.id, when)
  }
  return scheduled
}
