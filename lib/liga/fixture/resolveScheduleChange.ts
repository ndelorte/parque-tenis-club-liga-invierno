// Día y hora de una serie. El generador de fixture crea las series SIN día ni
// hora; el organizador los carga después. Esta función resuelve qué se guarda
// al cambiar el día/hora de una serie, sin inventar valores:
//
// - Sin día o sin hora, queda null (nunca se guarda una hora por defecto).
// - Cargar el día (o la hora) por primera vez NO es una reprogramación: pasa a
//   ser el valor "original". Reprogramar es cambiar uno ya cargado.

export type ScheduleCurrent = {
  scheduled_date: string | null
  scheduled_time: string | null
  original_scheduled_date: string | null
  original_scheduled_time: string | null
  status: string
}

export type ScheduleUpdate = {
  scheduled_date: string | null
  scheduled_time: string | null
  original_scheduled_date: string | null
  original_scheduled_time: string | null
  /** Solo viene si la serie estaba `scheduled` o `rescheduled`; en cualquier otro estado no se toca. */
  status?: "scheduled" | "rescheduled"
}

// La base devuelve la hora como "20:00:00" y el input la da como "20:00".
export function normalizeTime(time: string | null | undefined): string | null {
  if (!time) return null
  return time.slice(0, 5)
}

export function resolveScheduleChange(
  current: ScheduleCurrent,
  next: { date: string | null | undefined; time: string | null | undefined },
): ScheduleUpdate {
  const newDate = next.date || null
  const newTime = normalizeTime(next.time)

  const originalDate = current.original_scheduled_date ?? current.scheduled_date ?? null
  const originalTime = normalizeTime(current.original_scheduled_time ?? current.scheduled_time)

  // Si nunca hubo día (u hora), lo que se cargue ahora es el original.
  const nextOriginalDate = originalDate ?? newDate
  const nextOriginalTime = originalTime ?? newTime

  const isRescheduled = newDate !== nextOriginalDate || newTime !== nextOriginalTime
  // Editar día u hora solo alterna entre programada y reprogramada. Una serie
  // jugada, en juego o cancelada conserva su estado.
  const canChangeStatus = current.status === "scheduled" || current.status === "rescheduled"

  return {
    scheduled_date: newDate,
    scheduled_time: newTime,
    original_scheduled_date: nextOriginalDate,
    original_scheduled_time: nextOriginalTime,
    ...(canChangeStatus ? { status: isRescheduled ? "rescheduled" : "scheduled" } : {}),
  }
}
