// Direcciones de los perfiles y a cuál lleva cada nombre del Circuito (J4). Puro.

export const profilePath = (slug: string) => `/jugadores/${slug}`

/** El cara a cara, visto desde el primero (J3). */
export const headToHeadPath = (slug: string, rivalSlug: string) => `${profilePath(slug)}/vs/${rivalSlug}`

/** La página que busca al rival: recibe en `rival` lo escrito en el buscador. */
export const rivalSearchPath = (slug: string, query = "") =>
  `${profilePath(slug)}/vs${query && `?${new URLSearchParams({ rival: query })}`}`

export interface ProfileName {
  slug: string
  name: string // display_name: el apellido primero, como lo muestra el Circuito
}

/** Por players.id. */
export type ProfileDirectory = ReadonlyMap<string, ProfileName>

/** Los perfiles de un inscripto: uno en single, los de sus dos jugadores en dobles. */
export type EntrantProfiles = (ProfileName | undefined)[]

/**
 * A dónde lleva cada persona de un nombre ("Pérez Juan" o "Pérez / Gómez"); null, a ningún lado.
 * undefined si ninguna tiene perfil o están apagados: el nombre queda como texto.
 */
export type NameLinks = (string | null)[] | undefined

/**
 * Los inscriptos con sus perfiles, para que la página arme los enlaces. Con los perfiles apagados
 * (sin directorio) quedan como estaban.
 */
export function withProfiles<T extends { player_id?: string | null; player_2_id?: string | null }>(
  entrants: readonly T[],
  directory: ProfileDirectory | null,
  isDoubles: boolean,
): (T & { profiles?: EntrantProfiles })[] {
  if (!directory) return [...entrants]
  return entrants.map((entrant) => {
    const ids = isDoubles ? [entrant.player_id, entrant.player_2_id] : [entrant.player_id]
    return { ...entrant, profiles: ids.map((id) => (id ? directory.get(id) : undefined)) }
  })
}

/** Filas cuyo id es el del jugador (Ranking, Carrera y clasificación provisoria), con su enlace. */
export function withRowLinks<T extends { id: string }>(
  rows: readonly T[],
  directory: ProfileDirectory | null,
): (T & { links?: NameLinks })[] {
  return rows.map((row) => {
    const profile = directory?.get(row.id)
    return profile ? { ...row, links: [profilePath(profile.slug)] } : row
  })
}

const words = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

// ¿El texto puede ser esa persona? Alcanza con el apellido, que es lo que muestran los dobles.
function names(part: string, profile: ProfileName | undefined): boolean {
  const known = words(profile?.name ?? "")
  const shown = words(part)
  return shown.length > 0 && shown.every((word) => known.includes(word))
}

/**
 * En dobles, cada nombre va al suyo: el texto guardado de una pareja puede no estar en el orden
 * de sus fichas, así que se prueban los dos órdenes. Si ninguno cierra, enlaza solo el nombre que
 * coincide con una única ficha, y esa ficha con ningún otro: es preferible a llevar a otra persona.
 */
function pairProfiles(parts: string[], profiles: EntrantProfiles): EntrantProfiles {
  const order = [profiles, profiles.toReversed()].find((o) => parts.length === o.length && parts.every((part, i) => names(part, o[i])))
  if (order) return order
  return parts.map((part) => {
    const matching = profiles.filter((p) => names(part, p))
    const alone = matching.length === 1 && parts.filter((other) => names(other, matching[0])).length === 1
    return alone ? matching[0] : undefined
  })
}

export function nameLinks(text: string, profiles: EntrantProfiles | undefined): NameLinks {
  if (!profiles) return undefined
  const parts = text.split("/")
  const own = profiles.length === 1 ? parts.map(() => profiles[0]) : pairProfiles(parts, profiles)
  return own.some(Boolean) ? own.map((p) => (p ? profilePath(p.slug) : null)) : undefined
}
