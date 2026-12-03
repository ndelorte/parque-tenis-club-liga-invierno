import { z } from "zod"

// Horario de un cruce de la fase final antes de que se sepan los rivales
// (tabla playoff_slot_schedules, migración 022). Lógica pura.
//
// Clave del cruce: fase + número. Cuartos usa el matchNumber de
// `bracket.quarterfinals` (1 a 4), semifinal el de `bracket.semifinals` (1 o 2);
// final y 3.er puesto siempre 1. Los partidos por puesto quedan fuera.

export const SLOT_PHASES = ["quarterfinal", "semifinal", "final", "third_place"] as const
export type SlotPhase = (typeof SLOT_PHASES)[number]

const MAX_MATCH_NUMBER: Record<SlotPhase, number> = { quarterfinal: 4, semifinal: 2, final: 1, third_place: 1 }

export type PlayoffSlotSchedule = {
  phase: SlotPhase
  matchNumber: number
  scheduledDate: string | null
  scheduledTime: string | null
}

export function isValidSlotMatchNumber(phase: SlotPhase, matchNumber: number): boolean {
  return Number.isInteger(matchNumber) && matchNumber >= 1 && matchNumber <= MAX_MATCH_NUMBER[phase]
}

export function findSlotSchedule(
  schedules: readonly PlayoffSlotSchedule[] | undefined,
  phase: SlotPhase,
  matchNumber: number,
): PlayoffSlotSchedule | undefined {
  return schedules?.find((s) => s.phase === phase && s.matchNumber === matchNumber)
}

type DateTimeLike = { scheduled_date?: string | null; scheduled_time?: string | null }
type CamelDateTimeLike = { scheduledDate?: string | null; scheduledTime?: string | null }

// Día y hora a mostrar: si el cruce ya tiene serie manda la serie (aunque no
// tenga fecha todavía); si no, el horario del cruce.
export function resolveDisplayedSchedule(
  series: DateTimeLike | CamelDateTimeLike | undefined,
  slot: PlayoffSlotSchedule | undefined,
): { date: string | null; time: string | null } {
  if (series) {
    const s = series as DateTimeLike & CamelDateTimeLike
    return { date: s.scheduled_date ?? s.scheduledDate ?? null, time: s.scheduled_time ?? s.scheduledTime ?? null }
  }
  return { date: slot?.scheduledDate ?? null, time: slot?.scheduledTime ?? null }
}

// Precarga de un campo del formulario de la serie con el horario del cruce:
// si el campo todavía tiene lo último que se precargó (no lo tocó el admin),
// pasa al nuevo valor, incluido vacío (horario corregido o borrado); si el
// admin escribió otra cosa, se respeta.
export function nextPrefill({ current, lastDefault, nextDefault }: { current: string; lastDefault: string; nextDefault: string }): string {
  return current === lastDefault ? nextDefault : current
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

function isRealDate(value: string): boolean {
  const m = DATE_PATTERN.exec(value)
  if (!m) return false
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(Date.UTC(year, month - 1, day))
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
}

export const slotScheduleInputSchema = z
  .object({
    categoryId: z.string().uuid(),
    phase: z.enum(SLOT_PHASES),
    matchNumber: z.number(),
    scheduledDate: z.string().refine(isRealDate, "La fecha no es válida.").nullable(),
    scheduledTime: z.string().regex(TIME_PATTERN, "La hora no es válida.").nullable(),
  })
  .superRefine((value, ctx) => {
    if (!isValidSlotMatchNumber(value.phase, value.matchNumber)) {
      ctx.addIssue({ code: "custom", path: ["matchNumber"], message: "El número de cruce no es válido para esa fase." })
    }
    if (value.scheduledTime && !value.scheduledDate) {
      ctx.addIssue({ code: "custom", path: ["scheduledDate"], message: "Para cargar una hora hace falta el día." })
    }
  })

export type PlayoffSlotScheduleInput = z.infer<typeof slotScheduleInputSchema>
