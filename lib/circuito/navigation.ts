import { isFinalMasterSlug } from "@/lib/final-master/categories"
import { NAV_LINKS } from "@/lib/site"

// Links de la cabecera del Circuito y cuál se marca como actual. Presentación
// pura, sin reglas deportivas.

// "page": es la página que se está viendo. "true": es la sección que la contiene.
export type NavCurrent = "page" | "true" | undefined

export interface CircuitoNavLink {
  label: string
  href: string
  current: NavCurrent
  // Solo el ranking: deja de ser la página actual si se ve el de otro año (?anio=).
  rankingYear?: boolean
}

const BASE = "/circuito-del-parque"
// Página de torneos. Tiene dirección propia porque BASE, con un solo torneo en
// juego, entra directo a ese torneo.
export const TORNEOS_PATH = `${BASE}/torneos`
const ESPECIALES = `${BASE}/especiales/`

function currentFor(pathname: string, href: string, inSection: boolean): NavCurrent {
  if (pathname === href) return "page"
  return inSection ? "true" : undefined
}

/** Secciones del club (barra de arriba y menú del celular). Los links a partes de la home (/#...) nunca son la actual. */
export function clubNavLinks(pathname: string): CircuitoNavLink[] {
  return NAV_LINKS.map(({ label, href }) => ({
    label,
    href,
    current: href.includes("#") ? undefined : currentFor(pathname, href, pathname.startsWith(`${href}/`)),
  }))
}

/**
 * Mid Master que enlaza el menú: el que está en juego o, si no hay, el último
 * terminado. Los borradores (`upcoming`) no tienen página pública.
 */
export function menuMidMaster<T extends { slug: string; year: number; status: string }>(editions: T[]): T | null {
  const published = editions
    .filter((e) => !isFinalMasterSlug(e.slug) && (e.status === "active" || e.status === "finished"))
    .sort((a, b) => b.year - a.year)
  return published.find((e) => e.status === "active") ?? published[0] ?? null
}

/**
 * Menú del Circuito: Torneos, Ranking, Final Master, Mid Master y Reglamento. El
 * Mid Master falta solo si nunca se publicó una edición: no hay página a la cual ir (OQ-71).
 */
export function circuitoNavLinks({
  pathname,
  midMasterSlug,
  finalMasterSlug,
}: {
  pathname: string
  midMasterSlug: string | null
  // Slug del Final Master ya publicado: enlaza directo y evita la redirección 307.
  finalMasterSlug: string | null
}): CircuitoNavLink[] {
  const especial = pathname.startsWith(ESPECIALES) ? pathname.slice(ESPECIALES.length).split("/")[0] : null
  const inFinalMaster = pathname === `${BASE}/final-master` || (especial !== null && isFinalMasterSlug(especial))
  const finalMasterHref = finalMasterSlug ? `${ESPECIALES}${finalMasterSlug}` : `${BASE}/final-master`

  const links: CircuitoNavLink[] = [
    { label: "Torneos", href: TORNEOS_PATH, current: currentFor(pathname, TORNEOS_PATH, pathname.startsWith(`${TORNEOS_PATH}/`)) },
    {
      label: "Ranking",
      href: `${BASE}/ranking`,
      current: currentFor(pathname, `${BASE}/ranking`, false),
      rankingYear: true,
    },
    { label: "Final Master", href: finalMasterHref, current: currentFor(pathname, finalMasterHref, inFinalMaster) },
  ]

  if (midMasterSlug) {
    const href = `${ESPECIALES}${midMasterSlug}`
    links.push({ label: "Mid Master", href, current: currentFor(pathname, href, especial === midMasterSlug) })
  }

  const reglamento = `${BASE}/reglamento`
  links.push({ label: "Reglamento", href: reglamento, current: currentFor(pathname, reglamento, false) })

  return links
}
