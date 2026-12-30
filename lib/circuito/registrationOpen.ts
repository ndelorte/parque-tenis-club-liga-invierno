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
