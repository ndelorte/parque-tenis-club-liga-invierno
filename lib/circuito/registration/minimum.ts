// Mínimo de inscriptos para que una categoría se juegue ese mes
// (reglas-circuito-del-parque.md, D45). SOLO PARA EL PANEL: por decisión del dueño
// (2026-12-30) no se le comunica a la gente en ninguna página, formulario ni
// mensaje público (lo cuida __tests__/privacy-boundary.test.ts).

import { isCircuitoRegistrationOpen } from "../registrationOpen"
import type { RegistrationStatus } from "./types"

export const MIN_CONFIRMED = 4

/**
 * Categorías con menos inscriptos que el mínimo, con cuántos tiene cada una. El
 * panel pasa todos los inscriptos, también los cargados a mano, como "confirmed".
 * Vacío mientras la inscripción está abierta. Solo avisa: no cierra ni borra nada.
 *
 * Cada entrada es un inscripto: un jugador en single, una pareja en dobles, igual
 * que en el cuadro (circuito_participants).
 */
export function categoriesBelowMinimum<T extends { id: string }>(
  edition: { registration_open?: boolean | null },
  categories: readonly T[],
  entries: readonly { categoryId: string; status: RegistrationStatus }[],
): { category: T; confirmed: number }[] {
  if (isCircuitoRegistrationOpen(edition)) return []
  return categories
    .map((category) => ({
      category,
      confirmed: entries.filter((e) => e.categoryId === category.id && e.status === "confirmed").length,
    }))
    .filter(({ confirmed }) => confirmed < MIN_CONFIRMED)
}
