import { notFound, redirect } from "next/navigation"
import type { Metadata } from "next"
import { getCategoryBySlugForTournament, getCategoriesForTournament } from "@/lib/data/categories"
import { getTournamentBySlug } from "@/lib/data/tournaments"
import { getTeamsByCategory } from "@/lib/data/teams"
import { getStandingsSnapshot } from "@/lib/data/standings"
import { getPlayoffSeries, getPodiumForCategory } from "@/lib/data/playoffs"
import { getMedalsForTeams } from "@/lib/data/team-medals"
import { TeamMedalsProvider } from "@/components/liga/medals/medal-badges"
import { SectionHero } from "@/components/liga/SectionHero"
import { StandingsTable } from "@/components/liga/StandingsTable"
import { CategoryTabs } from "@/components/liga/CategoryTabs"
import { PlayoffBracket } from "@/components/liga/PlayoffBracket"
import { ChampionBanner } from "@/components/liga/ChampionBanner"
import { buildBracketOrNull } from "@/lib/playoffs/generateProvisionalBracket"
import { formatTournamentTitle } from "@/lib/tournament/formatTournamentTitle"
import { getSeasonTheme } from "@/components/liga/season-theme"
import { boardCategoryHref } from "@/lib/tournament/seasonRoutes"
import { pageMetadata } from "@/lib/seo/metadata"

export const revalidate = 3600

// Sin rutas en build: cada combinación se renderiza en su primera visita y se cachea (ISR).
export async function generateStaticParams() {
  return []
}

interface Props {
  params: Promise<{ season: string; slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { season, slug } = await params
  const tournament = await getTournamentBySlug(season)
  if (!tournament) return {}
  const category = await getCategoryBySlugForTournament(tournament.id, slug)
  if (!category) return {}
  return pageMetadata({
    title: `${category.name} | ${formatTournamentTitle(tournament)} | Parque Tenis Club`,
    description: `Tabla de posiciones, fixture y equipos de la categoría ${category.name}.`,
  })
}

export default async function CategoriaPage({ params }: Props) {
  const { season, slug } = await params

  const tournament = await getTournamentBySlug(season)
  if (!tournament) notFound()

  const category = await getCategoryBySlugForTournament(tournament.id, slug)
  if (!category) notFound()

  // Formato de fase final elegido por el organizador; sin elegir vale el histórico.
  const bracketOptions = { format: category.playoff_format, placementMode: category.placement_mode }

  if (tournament.status === "finished") {
    const [categories, teams, standings, playoffSeries, podium] = await Promise.all([
      getCategoriesForTournament(tournament.id),
      getTeamsByCategory(category.id),
      getStandingsSnapshot(category.id),
      getPlayoffSeries(category.id),
      getPodiumForCategory(category.id),
    ])
    const bracket = buildBracketOrNull(standings, playoffSeries, bracketOptions)
    const semifinalMatches = playoffSeries.filter((s) => s.phase === "semifinal").map((s) => ({
      homeTeamId: s.home_team_id,
      awayTeamId: s.away_team_id,
      homeTeamName: teams.find((t) => t.id === s.home_team_id)?.name ?? "A definir",
      awayTeamName: teams.find((t) => t.id === s.away_team_id)?.name ?? "A definir",
      scheduledDate: s.scheduled_date,
      scheduledTime: s.scheduled_time,
      status: s.status,
    }))
    const finalSeries = playoffSeries.find((s) => s.phase === "final")
    const finalMatch = finalSeries ? {
      homeTeamId: finalSeries.home_team_id,
      awayTeamId: finalSeries.away_team_id,
      homeTeamName: teams.find((t) => t.id === finalSeries.home_team_id)?.name ?? "A definir",
      awayTeamName: teams.find((t) => t.id === finalSeries.away_team_id)?.name ?? "A definir",
      scheduledDate: finalSeries.scheduled_date,
      scheduledTime: finalSeries.scheduled_time,
      status: finalSeries.status,
    } : undefined
    const thirdPlaceSeries = playoffSeries.find((s) => s.phase === "third_place")
    const thirdPlace = thirdPlaceSeries ? {
      homeTeamId: thirdPlaceSeries.home_team_id,
      awayTeamId: thirdPlaceSeries.away_team_id,
      homeTeamName: teams.find((t) => t.id === thirdPlaceSeries.home_team_id)?.name ?? "A definir",
      awayTeamName: teams.find((t) => t.id === thirdPlaceSeries.away_team_id)?.name ?? "A definir",
      scheduledDate: thirdPlaceSeries.scheduled_date,
      scheduledTime: thirdPlaceSeries.scheduled_time,
      status: thirdPlaceSeries.status,
    } : undefined
    const placementSeries = playoffSeries.filter((s) => s.phase === "placement")

    const medals = await getMedalsForTeams(teams.map((t) => t.id))

    return (
      <TeamMedalsProvider medals={medals}>
      <main data-identity={getSeasonTheme(tournament).identity}>
        <SectionHero tournament={tournament} />
        <CategoryTabs categories={categories} seasonSlug={tournament.slug} />

        <div className="max-w-6xl mx-auto space-y-8 px-4 py-8 sm:px-6">
          <div className="border-b border-border pb-5"><p className="text-xs font-bold uppercase tracking-widest text-primary">Categoría · Tabla final</p><h2 className="font-heading text-3xl font-extrabold text-balance text-foreground sm:text-4xl">{category.name}</h2></div>
          <ChampionBanner championName={podium.championName} />
          <section>
            <h3 className="mb-3 font-heading text-2xl font-bold text-foreground">Tabla final</h3>
            <StandingsTable standings={standings} />
          </section>
          {bracket && (
            <section>
              <PlayoffBracket bracket={bracket} semifinals={semifinalMatches} final={finalMatch} thirdPlace={thirdPlace} placementSeries={placementSeries} provisional={false} />
            </section>
          )}
        </div>
      </main>
      </TeamMedalsProvider>
    )
  }

  // Edición en juego: la única vista del torneo es el tablero de la edición
  // (/ligas-invierno-verano/[season]?categoria=). Esta página queda solo para
  // la tabla final de una edición finalizada.
  redirect(boardCategoryHref(tournament.slug, category.slug))
}
