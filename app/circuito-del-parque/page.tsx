import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { InscripcionFranja } from "@/components/circuito/inscripcion-franja"
import { RankingAcceso } from "@/components/circuito/ranking-acceso"
import { Temporada } from "@/components/circuito/temporada"
import { TorneoCampeones } from "@/components/circuito/torneo-destacados"
import { TorneoHero } from "@/components/circuito/torneo-hero"
import "@/components/circuito/torneo.css"
import { menuMidMaster } from "@/lib/circuito/navigation"
import {
  entryDestination,
  entryHero,
  entryRegistration,
  lastFinishedTournament,
  nextTournament,
  seasonSummaryWithNext,
  withNextTournament,
} from "@/lib/circuito/seasonTournaments"
import { aboutLinks, aboutText, buildSeasonLine, rankingAccessText } from "@/lib/circuito/tournamentLanding"
import { getAmericanosOrNone } from "@/lib/data/circuito/americanos"
import { getRankingCategoryCount } from "@/lib/data/circuito/rankingPage"
import { getCircuitoSeason, getTournamentChampions } from "@/lib/data/circuito/season"
import { getArgentinaMonth, getArgentinaYear } from "@/lib/dates/argentina"
import { pageMetadata } from "@/lib/seo/metadata"

export const revalidate = 3600

export const metadata: Metadata = pageMetadata({
  title: "Circuito del Parque | Parque Tenis Club",
  description: "Torneos mensuales por categoría, ranking anual y Final Master del Circuito del Parque.",
})

// Entrada del Circuito. Con un solo torneo en juego va directo a su página; con
// más de uno, a la de torneos. La redirección es temporal: cambia cada mes. Sin
// ninguno en juego muestra el próximo y los últimos campeones.
export default async function CircuitoDelParquePage() {
  const date = new Date()
  const now = { year: getArgentinaYear(date), month: getArgentinaMonth(date) }
  const { year } = now

  const { tournaments, editions, masters, finalMaster, active } = await getCircuitoSeason(now)
  const destination = entryDestination(active.map((a) => a.tournament))
  if (destination) redirect(destination)

  const next = nextTournament(tournaments, now)
  const last = lastFinishedTournament(tournaments, now)
  const [lastChampions, rankedCount, americanos] = await Promise.all([
    last && getTournamentChampions(last, editions),
    getRankingCategoryCount(year, year),
    getAmericanosOrNone(),
  ])
  const season = buildSeasonLine(editions, year)
  const hero = entryHero(next)
  const registration = entryRegistration(next, editions, americanos)

  return (
    <main className="cdp-torneo">
      <TorneoHero name={hero.name} landing={hero} withBackLink={false} registrationHref={registration.heroHref} />
      <InscripcionFranja registration={registration.strip} />
      {last && lastChampions && (
        <TorneoCampeones champions={lastChampions.champions} base={lastChampions.base} tournament={last.name} />
      )}
      <RankingAcceso
        year={year}
        href="/circuito-del-parque/ranking"
        text={rankingAccessText(rankedCount, year)}
      />
      <Temporada
        year={year}
        season={withNextTournament(season, year, next)}
        summary={seasonSummaryWithNext(season, year, next)}
        about={aboutText(year)}
        links={aboutLinks({ midMasterSlug: menuMidMaster(masters)?.slug ?? null, finalMaster })}
      />
    </main>
  )
}
