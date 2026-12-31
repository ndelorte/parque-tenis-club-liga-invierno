// Inscripciones abiertas del Circuito, de los torneos mensuales y de los americanos: cuáles
// son y adónde lleva "Inscribirme" (I9).

import { americanoDay, americanoName, americanoShortDay, americanoSlug, modalityWithPair, type PublicAmericano } from "./americanoPages"
import type { EditionStatus } from "./editionStatus"
import { isGrandSlamMonth } from "./pointsTable"
import type { RegistrationTarget } from "./registration/types"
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

export interface OpenRegistration {
  id: string
  // "2027-03" un torneo mensual, que tiene solo mes, y "2027-03-24" un americano. En orden
  // alfabético el mensual queda antes que los americanos de su mes.
  sortKey: string
  name: string
  when: string // en la página para elegir: "Marzo", "24 de marzo"
  what: string // "Torneo mensual", "Doble caballeros, en pareja. Suma puntos para el Ranking."
  strip: string // en la franja: "Marzo 2027, Grand Slam", "Miércoles 24 de marzo"
  closes: string | null
  href: string // su formulario
}

/** Dirección del formulario de un torneo mensual o de un americano. */
export const registrationFormHref = ({ type, slug }: RegistrationTarget) =>
  type === "americano" ? `${REGISTRATION_PATH}/americano/${slug}` : `${REGISTRATION_PATH}/${slug}`

export const americanoRegistrationHref = (americano: Pick<PublicAmericano, "date" | "kind">) =>
  registrationFormHref({ type: "americano", slug: americanoSlug(americano) })

function fromEdition(e: RegistrationEdition): OpenRegistration {
  const month = MONTH_NAMES[e.month - 1]
  return {
    id: e.id,
    sortKey: `${e.year}-${String(e.month).padStart(2, "0")}`,
    name: e.name,
    when: month,
    what: "Torneo mensual",
    strip: `${month} ${e.year}${isGrandSlamMonth(e.month) ? ", Grand Slam" : ""}`,
    closes: registrationClosesText(e),
    href: registrationFormHref({ type: "monthly", slug: e.slug }),
  }
}

const fromAmericano = (a: PublicAmericano): OpenRegistration => ({
  id: a.id,
  sortKey: a.date,
  name: americanoName(a.kind),
  when: americanoShortDay(a.date),
  what: `${modalityWithPair(a)}. Suma puntos para el Ranking.`,
  strip: americanoDay(a.date),
  closes: registrationClosesText(a),
  href: americanoRegistrationHref(a),
})

/** Las que tienen la inscripción abierta, de la más cercana a la más lejana. */
export function openRegistrations(
  editions: readonly RegistrationEdition[],
  americanos: readonly PublicAmericano[],
): OpenRegistration[] {
  return [
    ...editions.filter(acceptsRegistration).map(fromEdition),
    ...americanos.filter(acceptsRegistration).map(fromAmericano),
  ].sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : a.name.localeCompare(b.name, "es")))
}

/** Con una sola abierta, su formulario; con más de una, la página para elegir. */
export function registrationHref(open: readonly Pick<OpenRegistration, "href">[]): string | null {
  if (open.length === 0) return null
  return open.length === 1 ? open[0].href : REGISTRATION_PATH
}

// La fecha de cierre va después del dato: "Torneo mensual. Cierra el viernes 29 de enero."
const withClosingDate = (detail: string, { closes }: OpenRegistration) =>
  closes ? `${detail.replace(/\.$/, "")}. ${closes}.` : detail

// ── Franja "Inscripción abierta" ─────────────────────────────────────────────

export interface RegistrationStrip {
  name: string
  detail: string
  href: string
}

/** Anuncia la más cercana; el botón tiene en cuenta todas las abiertas. */
export function registrationStrip(
  announced: readonly OpenRegistration[],
  allOpen: readonly OpenRegistration[],
): RegistrationStrip | null {
  const [next] = announced
  const href = registrationHref(allOpen)
  if (!next || !href) return null
  return { name: next.name, detail: withClosingDate(next.strip, next), href }
}

/**
 * En la landing de un torneo en juego, el próximo (o el próximo americano) con la inscripción
 * abierta. Si hay más de uno anuncia el más cercano, y el botón lleva a la página con todos.
 */
export function openRegistration(
  viewed: { id: string },
  status: EditionStatus,
  editions: readonly RegistrationEdition[],
  americanos: readonly PublicAmericano[],
): RegistrationStrip | null {
  if (status !== "active") return null
  const open = openRegistrations(editions, americanos)
  return registrationStrip(open.filter((o) => o.id !== viewed.id), open)
}

// ── Página con todas las abiertas ────────────────────────────────────────────

export interface OpenRegistrationRow {
  id: string
  when: string
  name: string
  detail: string
  href: string
}

export function openRegistrationRows(open: readonly OpenRegistration[]): OpenRegistrationRow[] {
  return open.map((o) => ({ id: o.id, when: o.when, name: o.name, detail: withClosingDate(o.what, o), href: o.href }))
}
