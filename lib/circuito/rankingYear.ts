// Dirección de la página "Ranking y Carrera" del Circuito: pestaña y año, el
// actual (en hora argentina) o el que pide `?anio=`. Presentación pura, sin
// reglas deportivas.

// Ranking: últimos 12 meses. Carrera: un año, desde enero.
export type RankingTab = "ranking" | "carrera"

// Primer año con ranking en la web (la temporada 2026 es la primera cargada).
// Hay que subirlo a mano solo si algún día se importan años anteriores.
export const CIRCUITO_FIRST_YEAR = 2026

/**
 * Valida `?anio=`: un entero de 4 cifras entre el primer año con datos y el
 * actual. Cualquier otra cosa (vacío, texto, decimal, repetido, fuera de
 * rango) cae al año actual. Un año válido sin puntos se ve como una página sin
 * categorías, no como un error.
 */
export function resolveRankingYear(
  anioParam: string | string[] | undefined,
  currentYear: number,
  firstYear: number = CIRCUITO_FIRST_YEAR,
): number {
  if (typeof anioParam !== "string" || !/^\d{4}$/.test(anioParam)) return currentYear
  const requested = Number(anioParam)
  return requested >= firstYear && requested <= currentYear ? requested : currentYear
}

/** Años vecinos para navegar el ranking: el anterior (si hay datos posibles) y el siguiente (si no pasa del actual). */
export function rankingNeighborYears(
  year: number,
  currentYear: number,
  firstYear: number = CIRCUITO_FIRST_YEAR,
): { previous: number | null; next: number | null } {
  return {
    previous: year - 1 >= firstYear ? year - 1 : null,
    next: year + 1 <= currentYear ? year + 1 : null,
  }
}

/**
 * Link a la página. Sin parámetros, el Ranking de hoy. Un año anterior es
 * siempre una Carrera, así que `anio` alcanza y los links viejos siguen valiendo.
 */
export function rankingHref(
  basePath: string,
  year: number,
  currentYear: number,
  { categoria, tab = "ranking" }: { categoria?: string; tab?: RankingTab } = {},
): string {
  const params = new URLSearchParams()
  if (year !== currentYear) params.set("anio", String(year))
  else if (tab === "carrera") params.set("tabla", tab)
  if (categoria) params.set("categoria", categoria)
  const query = params.toString()
  return query ? `${basePath}?${query}` : basePath
}

/** ¿Se está viendo la Carrera de un año que no es el actual? (`?anio=` válido y distinto). */
export function isViewingPastRankingYear(
  anioParam: string | string[] | null | undefined,
  currentYear: number,
  firstYear: number = CIRCUITO_FIRST_YEAR,
): boolean {
  return resolveRankingYear(anioParam ?? undefined, currentYear, firstYear) !== currentYear
}

/** Título y descripción de cada pestaña. */
export function rankingMeta(tab: RankingTab, year: number, currentYear: number): { title: string; description: string } {
  if (tab === "ranking")
    return {
      title: "Ranking | Circuito del Parque",
      description: "Ranking del Circuito del Parque por categoría: puntos de los últimos 12 meses.",
    }
  return {
    title: `Carrera ${year} | Circuito del Parque`,
    description: `Carrera ${year} del Circuito del Parque por categoría: puntos desde enero. Los 8 primeros ${
      year < currentYear ? "clasificaron" : "clasifican"
    } al Final Master.`,
  }
}
