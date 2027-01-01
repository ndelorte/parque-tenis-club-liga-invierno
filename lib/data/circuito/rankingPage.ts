import type { AnnualRanking } from "@/lib/circuito/buildAnnualRanking"
import { fixedCategoriesForYear, orderRankedCategories, type RankedCategory } from "@/lib/circuito/fixedCategories"
import { raceWithout } from "@/lib/circuito/raceExclusions"
import { buildRace, type CategoryScores } from "@/lib/circuito/ranking12Months"
import { rankingCategories } from "@/lib/circuito/rankingView"
import { RULES_2027_FROM_YEAR } from "@/lib/circuito/season"
import { cachedRead } from "@/lib/data/cachedRead"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { createPublicClient } from "@/lib/supabase/public"
import { getAmericanoCategorySlugs } from "./americanos"
import { getRaceExclusions } from "./raceExclusions"
import { getCategoryScores } from "./ranking12Months"

// Lecturas de la página "Ranking y Carrera". La página lee la URL, así que se
// arma en cada visita; lo que se guarda son estas lecturas, que traen todos los
// partidos de una categoría en dos o tres años. Las invalida
// revalidateTournamentPages() (lib/data/circuito/revalidate.ts), que revalida las
// rutas que las usan (/ranking, /final-master y los perfiles de jugador).

async function readCategories(from: number, to: number, playerId = ""): Promise<RankedCategory[]> {
  const supabase = createPublicClient()
  const { data, error } = await fetchAllRows((first, last) => {
    const query = supabase
      .from("circuito_ranking_points")
      .select("circuito_categories!inner(name, slug, type), circuito_editions!inner(year)")
      .gte("circuito_editions.year", from)
      .lte("circuito_editions.year", to)
      .gt("points", 0)
    return (playerId ? query.eq("player_id", playerId) : query).order("id").range(first, last)
  })
  if (error || !data) throw new Error(`Error leyendo las categorías del ranking: ${error?.message ?? "sin datos"}`)
  const rows = data as unknown as { circuito_categories: RankedCategory; circuito_editions: { year: number } }[]
  return rankingCategories(
    rows.map((r) => ({ ...r.circuito_categories, year: r.circuito_editions.year })),
    to,
  )
}

const cachedCategories = cachedRead("circuito-ranking-categorias", readCategories)
const cachedExclusions = cachedRead("circuito-carrera-fuera", getRaceExclusions)
const cachedAmericanoSlugs = cachedRead("circuito-ranking-categorias-americanos", getAmericanoCategorySlugs)
// Trae los americanos de los tres años, sin mirar qué día es: el vencimiento se calcula al
// armar la página, así que lo guardado nunca deja un corte viejo.
const cachedScores = cachedRead("circuito-ranking-puntos", (slug: string, year: number) =>
  getCategoryScores(slug, { year, month: 1 }), // el mes no cambia qué torneos se leen
)

/**
 * Las categorías donde un jugador puede figurar en el Ranking de hoy: donde sumó en el año o en el
 * anterior, también si fue solo en un americano.
 */
export async function getPlayerRankingCategories(playerId: string, currentYear: number): Promise<RankedCategory[]> {
  const [played, americanoSlugs] = await Promise.all([
    cachedCategories(currentYear - 1, currentYear, playerId),
    cachedAmericanoSlugs(currentYear - 1, currentYear, playerId),
  ])
  return withAmericanos(played, americanoSlugs)
}

function withAmericanos(played: RankedCategory[], americanoSlugs: string[]): RankedCategory[] {
  const added = fixedCategoriesForYear(RULES_2027_FROM_YEAR).filter(
    (c) => americanoSlugs.includes(c.slug) && !played.some((p) => p.slug === c.slug),
  )
  return added.length > 0 ? orderRankedCategories([...played, ...added], RULES_2027_FROM_YEAR) : played
}

/**
 * Categorías del selector. En el año actual son las mismas para las dos pestañas:
 * las que suman en el año o en el anterior, que todavía cuenta en el Ranking. También las
 * que solo tienen puntos de americanos (OQ-89).
 */
export async function getRankingCategories(year: number, currentYear: number): Promise<RankedCategory[]> {
  const from = year === currentYear ? year - 1 : year
  const [played, americanoSlugs] = await Promise.all([cachedCategories(from, year), cachedAmericanoSlugs(from, year)])
  return withAmericanos(played, americanoSlugs)
}

/** Las jugadas en un año: las que ya dieron puntos en un torneo mensual. Son las del Final Master (OQ-74, A8). */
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
  const [scores, excluded] = await Promise.all([
    getRankingScores(slug, year, currentYear),
    cachedExclusions(slug, year),
  ])
  return raceWithout(buildRace(scores, year), excluded)
}

/** Lo que suma en una categoría: una sola lectura para el Ranking, la Carrera y la del año anterior. */
export function getRankingScores(slug: string, year: number, currentYear: number): Promise<CategoryScores> {
  return cachedScores(slug, year >= currentYear - 1 ? currentYear : year)
}
