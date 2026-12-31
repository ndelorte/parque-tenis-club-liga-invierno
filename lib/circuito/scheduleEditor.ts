// Carga de día, hora y sede de muchos partidos juntos en el panel: qué partidos se
// ofrecen y qué cambios quedan sin guardar. Lógica pura: el componente solo la muestra.

import { hasSchedule, readSchedule, TIME_WITHOUT_DAY, type MatchSchedule, type ScheduleRow } from "./matchSchedule"
import type { MatchScheduleInput } from "./matchScheduleSchema"
import { roundLabel } from "./roundLabel"
import type { DrawFormatKind } from "./types"
import { DEFAULT_VENUE } from "./venues"

/** Lo que tienen los campos: vacío es "". */
export interface ScheduleFields {
  date: string
  time: string
  venueId: string
  /** Escrito a medias con el teclado ("15/02", sin el año): el campo se lee vacío, pero no lo está. */
  incomplete?: { date?: boolean; time?: boolean }
}

export const SAVE_FAILED = "No se pudo guardar. Revisá la conexión y probá de nuevo."

export const EMPTY_FIELDS: ScheduleFields = { date: "", time: "", venueId: DEFAULT_VENUE.id }

export const toFields = ({ date, time, venueId }: MatchSchedule): ScheduleFields => ({
  date: date ?? "",
  time: time ?? "",
  venueId: venueId ?? DEFAULT_VENUE.id,
})

export const toInput = (matchId: string, { date, time, venueId }: ScheduleFields): MatchScheduleInput => ({
  matchId,
  date: date || null,
  time: time || null,
  venueId,
})

export const sameFields = (a: ScheduleFields, b: ScheduleFields) =>
  a.date === b.date &&
  a.time === b.time &&
  a.venueId === b.venueId &&
  !a.incomplete?.date === !b.incomplete?.date &&
  !a.incomplete?.time === !b.incomplete?.time

/** Por qué no se puede guardar, si no se puede. */
export function fieldsError({ date, time, incomplete }: ScheduleFields): string | null {
  if (incomplete?.date) return "Completá el día, o borralo."
  if (incomplete?.time) return "Completá la hora, o borrala."
  return time && !date ? TIME_WITHOUT_DAY : null
}

/** Lo que se está cambiando de un partido. */
export type ScheduleEdit = ScheduleFields & { freePass: boolean }

/**
 * Cambios de partidos que ya no existen, porque el cuadro o el repechaje se volvió a armar.
 * Un pase libre vaciado también deja la lista (scheduleGroups), pero no se perdió nada.
 */
export const lostEdits = (edits: Readonly<Record<string, ScheduleEdit>>, matchIds: readonly string[]): number =>
  Object.entries(edits).filter(([id, edit]) => !matchIds.includes(id) && !(edit.freePass && sameFields(edit, EMPTY_FIELDS))).length

export function pendingLabel(count: number): string {
  if (count === 0) return "Sin cambios pendientes"
  return count === 1 ? "1 partido con cambios sin guardar" : `${count} partidos con cambios sin guardar`
}

// ── Partidos de una categoría mensual ─────────────────────────

export interface MatchSlotRow extends ScheduleRow {
  id: string
  bracket: "main" | "repechaje"
  round_number: number
  position: number
  zone: "A" | "B" | null
  participant_a_id: string | null
  participant_b_id: string | null
  winner_id: string | null
  score: string | null
}

/**
 * Pase libre: un lugar del cuadro que no se juega. En la 1.ª ronda del cuadro, un partido con
 * un solo inscripto; en el repechaje, el de quien ya figura en la ronda siguiente sin jugar.
 * `matches` son los de la misma categoría.
 */
export function isFreePass(match: MatchSlotRow, matches: readonly MatchSlotRow[]): boolean {
  const present = [match.participant_a_id, match.participant_b_id].filter((id) => id !== null)
  if (match.winner_id || match.score || present.length !== 1) return false
  if (match.bracket === "main") return match.round_number === 1
  return matches.some(
    (next) =>
      next.bracket === match.bracket &&
      next.round_number === match.round_number + 1 &&
      (next.participant_a_id === present[0] || next.participant_b_id === present[0]),
  )
}

/**
 * El día, la hora y la sede para mostrar de un partido mensual (web, imagen y cronograma).
 * null: es un pase libre, que nunca se muestra como programado aunque tenga algo cargado de
 * cuando no se sabía quiénes jugaban.
 */
export const shownSchedule = (match: MatchSlotRow, matches: readonly MatchSlotRow[]): MatchSchedule | null =>
  isFreePass(match, matches) ? null : readSchedule(match)

export interface ScheduleItem {
  id: string
  title: string // "Ana vs Por definir"
  played: boolean
  freePass: boolean // no se juega: está solo para poder vaciarlo
  saved: ScheduleFields
}

export interface ScheduleGroup {
  label: string
  matches: ScheduleItem[]
}

/**
 * Los partidos por ronda (y zona), también los que no tienen rivales todavía. Los pases libres
 * no van, salvo los que ya tenían algo cargado: hay que poder vaciarlos.
 */
export function scheduleGroups(
  matches: readonly MatchSlotRow[],
  format: DrawFormatKind | null,
  names: Readonly<Record<string, string>>,
): ScheduleGroup[] {
  const groups = new Map<string, ScheduleGroup>()
  const name = (id: string | null) => (id && names[id]) || "Por definir"
  const totalRounds = (bracket: string) => Math.max(...matches.filter((m) => m.bracket === bracket).map((m) => m.round_number))
  const ordered = matches
    .map((m) => ({ ...m, freePass: isFreePass(m, matches) }))
    .filter((m) => !m.freePass || hasSchedule(readSchedule(m)))
    .sort(
      (a, b) =>
        a.bracket.localeCompare(b.bracket) || // "main" antes que "repechaje"
        a.round_number - b.round_number ||
        (a.zone ?? "").localeCompare(b.zone ?? "") ||
        a.position - b.position,
    )
  for (const m of ordered) {
    const label = roundLabel(m.bracket, m.round_number, totalRounds(m.bracket), format, m.zone)
    const group = groups.get(label) ?? { label, matches: [] }
    groups.set(label, group)
    group.matches.push({
      id: m.id,
      title: `${name(m.participant_a_id)} vs ${name(m.participant_b_id)}`,
      played: !!m.winner_id || !!m.score,
      freePass: m.freePass,
      saved: toFields(readSchedule(m)),
    })
  }
  return [...groups.values()]
}
