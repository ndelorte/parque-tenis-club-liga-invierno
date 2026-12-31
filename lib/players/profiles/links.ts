// Direcciones de los perfiles y a cuál lleva cada nombre (J4). Puro.

export const PROFILES_PATH = "/jugadores"

export const profilePath = (slug: string) => `${PROFILES_PATH}/${slug}`

export interface ProfileName {
  slug: string
  name: string // display_name: el apellido primero, como lo muestra el Circuito
}

/** Por players.id. */
export type ProfileDirectory = ReadonlyMap<string, ProfileName>

/**
 * A dónde lleva cada persona de un nombre ("Pérez Juan" o "Pérez / Gómez"); null, a ningún lado.
 * undefined si ninguna tiene perfil o están apagados: el nombre queda como texto.
 */
export type NameLinks = (string | null)[] | undefined

const words = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

/** ¿El texto puede ser esa persona? El apellido solo alcanza: es lo que muestran los dobles. */
function names(part: string, profile: ProfileName | undefined): profile is ProfileName {
  if (!profile) return false
  const known = words(profile.name)
  const shown = words(part)
  return shown.length > 0 && shown.every((word) => known.includes(word))
}

/**
 * En dobles, cada nombre va al suyo: el texto guardado de una pareja puede no estar en el orden
 * de sus fichas, así que se comprueba contra el nombre de cada una. Si no coincide con ninguna,
 * ese nombre no enlaza: es preferible a llevar a otra persona.
 */
export function nameLinks(
  text: string,
  playerIds: readonly (string | null | undefined)[],
  directory: ProfileDirectory | null,
): NameLinks {
  if (!directory) return undefined
  const profiles = playerIds.map((id) => (id ? directory.get(id) : undefined))
  const parts = text.split("/")
  const links = parts.map((part, i) => {
    // Single: la ficha es la del participante, sin comparar.
    const profile = parts.length === 1 && playerIds.length === 1 ? profiles[0] : [profiles[i], profiles[1 - i]].find((p) => names(part, p))
    return profile ? profilePath(profile.slug) : null
  })
  return links.some(Boolean) ? links : undefined
}
