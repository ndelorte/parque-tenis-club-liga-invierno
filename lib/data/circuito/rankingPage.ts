import { unstable_cache } from "next/cache"
import type { AnnualRanking } from "@/lib/circuito/buildAnnualRanking"
import type { RankedCategory } from "@/lib/circuito/fixedCategories"
import { raceWithout } from "@/lib/circuito/raceExclusions"
import { buildRace, type CategoryTournament } from "@/lib/circuito/ranking12Months"
import { rankingCategories } from "@/lib/circuito/rankingView"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { getFixtureScenario } from "@/lib/fixtures/mode"
import { createPublicClient } from "@/lib/supabase/public"
import { getRaceExclusions } from "./raceExclusions"
import { getCategoryTournaments } from "./ranking12Months"

// Lecturas de la página "Ranking y Carrera". La página lee la URL, así que se
// arma en cada visita; lo que se guarda son estas lecturas, que traen todos los
// partidos de una categoría en dos o tres años. Las invalida
// revalidateTournamentPages() (lib/data/circuito/revalidate.ts), que revalida las dos
// rutas que las usan (/ranking y /final-master);
// 1 h es la red de seguridad. Un error lanza y no queda guardado.

// Los datos de ejemplo cambian con la fecha y el escenario: no se guardan.
function cached<A extends (string | number)[], T>(key: string, read: (...args: A) => Promise<T>): (...args: A) => Promise<T> {
  const saved = unstable_cache(read, [key], { revalidate: 3600 })
  return (...args) => (getFixtureScenario() ? read(...args) : saved(...args))
}

async function readCategories(from: number, to: number): Promise<RankedCategory[]> {
  const supabase = createPublicClient()
  const { data, error } = await fetchAllRows((first, last) =>
    supabase
      .from("circuito_ranking_points")
      .select("circuito_categories!inner(name, slug, type), circuito_editions!inner(year)")
      .gte("circuito_editions.year", from)
      .lte("circuito_editions.year", to)
      .gt("points", 0)
      .order("id")
      .range(first, last),
  )
  if (error || !data) throw new Error(`Error leyendo las categorías del ranking: ${error?.message ?? "sin datos"}`)
  const rows = data as unknown as { circuito_categories: RankedCategory; circuito_editions: { year: number } }[]
  return rankingCategories(
    rows.map((r) => ({ ...r.circuito_categories, year: r.circuito_editions.year })),
    to,
  )
}

const cachedCategories = cached("circuito-ranking-categorias", readCategories)
const cachedExclusions = cached("circuito-carrera-fuera", getRaceExclusions)
const cachedTournaments = cached("circuito-ranking-torneos", (slug: string, year: number) =>
  getCategoryTournaments(slug, { year, month: 1 }), // el mes no cambia qué torneos se leen
)

/**
 * Categorías del selector. En el año actual son las mismas para las dos pestañas:
 * las que suman en el año o en el anterior, que todavía cuenta en el Ranking.
 */
export function getRankingCategories(year: number, currentYear: number): Promise<RankedCategory[]> {
  return cachedCategories(year === currentYear ? year - 1 : year, year)
}

/** Las jugadas en un año: las que ya dieron puntos en él. Son las del Final Master (OQ-74). */
export function getPlayedCategories(year: number): Promise<RankedCategory[]> {
  return cachedCategories(year, year)
}

/** Cuántas son, para el acceso al ranking de otras páginas: sin el dato, el acceso va sin texto. */
export async function getRankingCategoryCount(year: number, currentYear: number): Promise<number> {
  try {
    return (await getRankingCategories(year, currentYear)).length
  } catch {
    return 0
  }
}

/** La Carrera de una categoría en un año, sin los que el organizador sacó (I12). */
export async function getRace(slug: string, year: number, currentYear: number): Promise<AnnualRanking> {
  const [tournaments, excluded] = await Promise.all([
    getRankingTournaments(slug, year, currentYear),
    cachedExclusions(slug, year),
  ])
  return raceWithout(buildRace(tournaments, year), excluded)
}

/** Torneos de una categoría: una sola lectura para el Ranking, la Carrera y la del año anterior. */
export function getRankingTournaments(slug: string, year: number, currentYear: number): Promise<CategoryTournament[]> {
  return cachedTournaments(slug, year >= currentYear - 1 ? currentYear : year)
}
