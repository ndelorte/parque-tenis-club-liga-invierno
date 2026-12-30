// Inscripciones abiertas del Circuito: cuáles son y adónde lleva "Inscribirme"
// (I9). Por ahora, solo los torneos mensuales: cuando los americanos tengan sus
// datos, se suman a la lista que recibe registrationHref y a las filas de la página.

import type { EditionStatus } from "./editionStatus"
import { isGrandSlamMonth } from "./pointsTable"
import { acceptsRegistration, registrationClosesText } from "./registrationOpen"
import { MONTH_NAMES } from "./seasonCalendar"

export const REGISTRATION_PATH = "/circuito-del-parque/inscripcion"

interface RegistrationEdition {
  id: string
  slug: string
  name: string
  month: number
  year: number
  status: EditionStatus
  registration_open?: boolean | null
  registration_closes_on?: string | null
}

// La fecha de cierre va después del dato: "Torneo mensual. Cierra el viernes 29 de enero."
function withClosingDate(detail: string, edition: RegistrationEdition): string {
  const closes = registrationClosesText(edition)
  return closes ? `${detail}. ${closes}.` : detail
}

/** Las que tienen la inscripción abierta, de la más cercana a la más lejana. */
export function openRegistrations<T extends RegistrationEdition>(editions: readonly T[]): T[] {
  return editions.filter(acceptsRegistration).sort((a, b) => a.year - b.year || a.month - b.month)
}

export const registrationFormHref = (slug: string) => `${REGISTRATION_PATH}/${slug}`

/** Con una sola abierta, su formulario; con más de una, la página para elegir. */
export function registrationHref(open: readonly { slug: string }[]): string | null {
  if (open.length === 0) return null
  return open.length === 1 ? registrationFormHref(open[0].slug) : REGISTRATION_PATH
}

// ── Franja "Inscripción abierta" ─────────────────────────────────────────────

export interface RegistrationStrip {
  name: string
  detail: string
  href: string
}

/** Anuncia la más cercana; el botón tiene en cuenta todas las abiertas. */
export function registrationStrip(
  announced: readonly RegistrationEdition[],
  allOpen: readonly RegistrationEdition[],
): RegistrationStrip | null {
  const [next] = announced
  const href = registrationHref(allOpen)
  if (!next || !href) return null
  const month = `${MONTH_NAMES[next.month - 1]} ${next.year}`
  const detail = isGrandSlamMonth(next.month) ? `${month}, Grand Slam` : month
  return { name: next.name, detail: withClosingDate(detail, next), href }
}

// ── Página con todas las abiertas ────────────────────────────────────────────

export interface OpenRegistrationRow {
  id: string
  when: string
  name: string
  detail: string
  href: string
}

export function openRegistrationRows(open: readonly RegistrationEdition[]): OpenRegistrationRow[] {
  return open.map((e) => ({
    id: e.id,
    when: MONTH_NAMES[e.month - 1],
    name: e.name,
    detail: withClosingDate("Torneo mensual", e),
    href: registrationFormHref(e.slug),
  }))
}
