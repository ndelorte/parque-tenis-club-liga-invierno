// Día, hora y sede de un partido del Circuito: torneos mensuales (circuito_matches) y
// Mid Master y Final Master (mid_master_matches), que usan las mismas columnas. Son fecha
// y hora de Argentina tal como se cargan: nunca pasan por la zona horaria del servidor.

import { dateParts } from "@/lib/dates/dateOnly"
import type { MatchScheduleInput } from "./matchScheduleSchema"
import { DEFAULT_VENUE } from "./venues"

export interface MatchSchedule {
  date: string | null // "AAAA-MM-DD"
  time: string | null // "HH:MM"
  venueId: string | null // null: la sede por defecto (venueOf)
}

/** Las columnas de un partido. venue_id falta sin la migración 034. */
export interface ScheduleRow {
  scheduled_date?: string | null
  scheduled_time?: string | null
  venue_id?: string | null
}

export const readSchedule = (row: ScheduleRow): MatchSchedule => ({
  date: row.scheduled_date ?? null,
  time: row.scheduled_time?.slice(0, 5) ?? null, // la base la devuelve con segundos
  venueId: row.venue_id ?? null,
})

export const hasSchedule = ({ date, time, venueId }: MatchSchedule) => !!(date || time || venueId)

export const TIME_WITHOUT_DAY = "Para cargar una hora hace falta el día."

/** Las columnas a guardar. La sede por defecto se guarda vacía: una sola forma de decirlo. */
export function scheduleColumns({ date, time, venueId }: MatchScheduleInput) {
  return { scheduled_date: date, scheduled_time: time, venue_id: venueId === DEFAULT_VENUE.id ? null : venueId }
}

// ── Cambios que borrarían lo cargado ──────────────────────────

export const LOST_SCHEDULE_ERROR = "Con este cambio se borra el día, la hora o la sede de partidos ya programados. No se cambió nada."

/** Rehacer un cuadro borraría partidos con día, hora o sede: el panel avisa antes. */
export class LostScheduleError extends Error {
  constructor(readonly matches: string[]) {
    super(LOST_SCHEDULE_ERROR)
    this.name = "LostScheduleError"
  }
}

/** "Viernes 5 de febrero, 18:00 h" */
export function scheduleLabel({ date, time }: MatchSchedule): string {
  if (!date) return "Sin día, con la sede elegida"
  const { weekday, day, month } = dateParts(date)
  return `${weekday} ${day} de ${month}${time ? `, ${time} h` : ""}`
}

/** Los que tienen algo cargado, de los partidos que se van a borrar. */
export const scheduledLabels = (schedules: readonly MatchSchedule[]) => schedules.filter(hasSchedule).map(scheduleLabel)

export function assertNoSchedules(schedules: readonly MatchSchedule[]): void {
  const lost = scheduledLabels(schedules)
  if (lost.length > 0) throw new LostScheduleError(lost)
}

export function lostScheduleMessage(matches: readonly string[]): string {
  const shown = matches.slice(0, 8).map((m) => `- ${m}`)
  if (matches.length > shown.length) shown.push(`- y ${matches.length - shown.length} más`)
  const what = matches.length === 1 ? "1 partido ya programado" : `${matches.length} partidos ya programados`
  return `Con este cambio se borra el día, la hora y la sede de ${what}:\n${shown.join("\n")}\n\nNo se cambió nada todavía. ¿Seguir igual?`
}
