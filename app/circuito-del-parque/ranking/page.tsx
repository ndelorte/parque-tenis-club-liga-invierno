import type { Metadata } from "next"
import { PaginaRanking } from "@/components/circuito/pagina-ranking"
import "@/components/circuito/torneo.css"
import "@/components/circuito/cuadro.css"
import "@/components/circuito/ranking.css"
import { buildTwelveMonthRanking } from "@/lib/circuito/ranking12Months"
import {
  buildRaceTable,
  buildRankingTable,
  resolveRankingTab,
  selectRankingCategory,
  type RankingParams,
} from "@/lib/circuito/rankingView"
import { rankingMeta } from "@/lib/circuito/rankingYear"
import { getRace, getRankingCategories, getRankingScores } from "@/lib/data/circuito/rankingPage"
import { getProfileDirectory } from "@/lib/data/players/directory"
import { getArgentinaDay, getArgentinaYear } from "@/lib/dates/argentina"
import { withRowLinks } from "@/lib/players/profiles/links"
import { pageMetadata } from "@/lib/seo/metadata"

// Se arma en cada visita porque lee la URL (?tabla, ?categoria y ?anio), con las
// lecturas en cache: ver lib/data/circuito/rankingPage.ts. Solo lee.

interface Props {
  searchParams: Promise<RankingParams>
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const currentYear = getArgentinaYear()
  const { tab, year } = resolveRankingTab(await searchParams, currentYear)
  return pageMetadata(rankingMeta(tab, year, currentYear))
}

export default async function CircuitoRankingPage({ searchParams }: Props) {
  const params = await searchParams
  const today = getArgentinaDay()
  const { tab, year } = resolveRankingTab(params, today.year)
  const [categories, directory] = await Promise.all([getRankingCategories(year, today.year), getProfileDirectory()])
  const category = selectRankingCategory(categories, params.categoria)
  const table =
    category &&
    (tab === "ranking"
      ? buildRankingTable(buildTwelveMonthRanking(await getRankingScores(category.slug, year, today.year), today))
      : buildRaceTable(await getRace(category.slug, year, today.year)))

  return (
    <main className="cdp-torneo cdp-cuadro cdp-k">
      <PaginaRanking tab={tab} year={year} currentYear={today.year} categories={categories} category={category} table={table && { ...table, rows: withRowLinks(table.rows, directory) }} />
    </main>
  )
}
