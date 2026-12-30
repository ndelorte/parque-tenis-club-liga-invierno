import type { Metadata } from "next"
import { PaginaRanking } from "@/components/circuito/pagina-ranking"
import "@/components/circuito/torneo.css"
import "@/components/circuito/cuadro.css"
import "@/components/circuito/ranking.css"
import { buildRace, buildTwelveMonthRanking } from "@/lib/circuito/ranking12Months"
import {
  buildRaceTable,
  buildRankingTable,
  resolveRankingTab,
  selectRankingCategory,
  type RankingParams,
} from "@/lib/circuito/rankingView"
import { rankingMeta } from "@/lib/circuito/rankingYear"
import { getRankingCategories, getRankingTournaments } from "@/lib/data/circuito/rankingPage"
import { getArgentinaMonth, getArgentinaYear } from "@/lib/dates/argentina"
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
  const date = new Date()
  const today = { year: getArgentinaYear(date), month: getArgentinaMonth(date) }
  const { tab, year } = resolveRankingTab(params, today.year)
  const categories = await getRankingCategories(year, today.year)
  const category = selectRankingCategory(categories, params.categoria)
  const tournaments = category ? await getRankingTournaments(category.slug, year, today.year) : []
  const table =
    tab === "ranking"
      ? buildRankingTable(buildTwelveMonthRanking(tournaments, today))
      : buildRaceTable(buildRace(tournaments, year))

  return (
    <main className="cdp-torneo cdp-cuadro cdp-k">
      <PaginaRanking tab={tab} year={year} currentYear={today.year} categories={categories} category={category} table={table} />
    </main>
  )
}
