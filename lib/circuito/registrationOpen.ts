// ¿La edición tiene la inscripción abierta? La marca es de la migración 028:
// sin ella la columna no llega y se toma como cerrada.
export function isCircuitoRegistrationOpen(edition: { registration_open?: boolean | null }): boolean {
  return edition.registration_open === true
}
