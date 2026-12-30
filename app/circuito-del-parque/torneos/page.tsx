import type { Metadata } from "next"
import { TorneosActivos, TorneosDelAnio, TorneosHero } from "@/components/circuito/pagina-torneos"
import { RankingAcceso } from "@/components/circuito/ranking-acceso"
import "@/components/circuito/torneo.css"
import { activeTournamentRow, yearTournamentRows } from "@/lib/circuito/seasonTournaments"
import { rankingAccessText } from "@/lib/circuito/tournamentLanding"
import { getCircuitoCategoriesWithRanking } from "@/lib/data/circuito/ranking"
import { getCircuitoSeason } from "@/lib/data/circuito/season"
import { getArgentinaMonth, getArgentinaYear } from "@/lib/dates/argentina"
import { pageMetadata } from "@/lib/seo/metadata"

// Las actions de app/actions/circuito.ts, mid-master.ts y final-master.ts la
// revalidan; 1 h es la red de seguridad.
export const revalidate = 3600

export const metadata: Metadata = pageMetadata({
  title: "Torneos | Circuito del Parque",
  description: "Los torneos del año del Circuito del Parque: los que están en juego y el estado de cada mes.",
})

export default async function CircuitoTorneosPage() {
  const date = new Date()
  const now = { year: getArgentinaYear(date), month: getArgentinaMonth(date) }
  const { year } = now
  const [{ tournaments, active }, rankedCategories] = await Promise.all([
    getCircuitoSeason(now),
    getCircuitoCategoriesWithRanking(year),
  ])
  const rest = yearTournamentRows(tournaments, now)
  const someThisYear = active.some((a) => a.tournament.year === year)

  return (
    <main className="cdp-torneo">
      <TorneosHero year={year} />
      <TorneosActivos tournaments={active.map((a) => activeTournamentRow(a.tournament, a.rounds))} />
      {(rest.length > 0 || !someThisYear) && (
        <TorneosDelAnio year={year} title={someThisYear ? "El resto del año" : "Todo el año"} tournaments={rest} />
      )}
      <RankingAcceso
        year={year}
        href="/circuito-del-parque/ranking"
        text={rankingAccessText(rankedCategories.length, year)}
      />
    </main>
  )
}
