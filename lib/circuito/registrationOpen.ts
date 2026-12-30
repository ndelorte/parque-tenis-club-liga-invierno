import { dateParts } from "@/lib/dates/dateOnly"
import type { EditionStatus } from "./editionStatus"

// ¿La edición tiene la inscripción abierta? La marca es de la migración 028:
// sin ella la columna no llega y se toma como cerrada.
export function isCircuitoRegistrationOpen(edition: { registration_open?: boolean | null }): boolean {
  return edition.registration_open === true
}

/** ¿Se puede inscribir alguien? El único criterio, para las pantallas y para el alta. */
export function acceptsRegistration(edition: { status: EditionStatus; registration_open?: boolean | null }): boolean {
  return edition.status !== "finished" && isCircuitoRegistrationOpen(edition)
}

/**
 * "Cierra el viernes 29 de enero", o null si no hay fecha cargada (tampoco sin la
 * migración 031). Solo informa (I13): la inscripción la cierra el organizador a mano,
 * por eso la fecha no entra en acceptsRegistration.
 */
export function registrationClosesText(edition: { registration_closes_on?: string | null }): string | null {
  if (!edition.registration_closes_on) return null
  const { weekday, day, month } = dateParts(edition.registration_closes_on)
  return `Cierra el ${weekday.toLowerCase()} ${day} de ${month}`
}
