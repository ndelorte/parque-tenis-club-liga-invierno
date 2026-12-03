import { notFound } from "next/navigation"
import { SectionHero } from "@/components/liga/SectionHero"
import { getMedalsForTeams } from "@/lib/data/team-medals"
import { TeamMedalsProvider } from "@/components/liga/medals/medal-badges"
import { LigaBoard } from "@/components/liga/liga-board"
import { LigaReglamento } from "@/components/liga/liga-reglamento"
import { SponsorsBanner } from "@/components/liga/sponsors-banner"
import { WhatsappFab } from "@/components/whatsapp-fab"
import { RegistrationSection } from "@/components/liga/RegistrationSection"
import { getEditionStage, areTeamsPublic, isCategoryPublic, roundsHaveSeries } from "@/lib/liga/editionStage"
import { RegisteredTeams } from "@/components/liga/RegisteredTeams"
import { getRegistrationAvailability } from "@/lib/liga/registration/availability"
import { ClosedSeasonView } from "@/components/liga/ClosedSeasonView"
import { ComingSoonView } from "@/components/liga/ComingSoonView"
import { getTournamentBySlug } from "@/lib/data/tournaments"
import { getTournamentSponsors } from "@/lib/data/tournament-sponsors"
import { getPhotos } from "@/lib/data/tournament-photos"
import { getCategoriesForTournament } from "@/lib/data/categories"
import { getTeamsByCategory } from "@/lib/data/teams"
import { getStandingsSnapshot } from "@/lib/data/standings"
import { getRoundsWithSeries } from "@/lib/data/series"
import { getPlayoffSeries, getPlayoffSlotSchedules, getPodiumForCategory } from "@/lib/data/playoffs"
import { getSeasonTheme } from "@/components/liga/season-theme"
import { buildBracketOrNull } from "@/lib/playoffs/generateProvisionalBracket"
import { formatTournamentTitle } from "@/lib/tournament/formatTournamentTitle"
import type { StandingsRow } from "@/lib/tournament/types"
import { pageMetadata } from "@/lib/seo/metadata"

// ISR (VEL-01): la edición se sirve cacheada y se regenera cada 60 s o al instante
// con los revalidatePath("/ligas-invierno-verano", "layout") de las actions del
// panel (resultados, fixture, inscripciones, sponsors, fotos, cierre). Lo que
// depende del día (la etapa de la inscripción por fecha de cierre) puede
// demorar hasta un minuto en cambiar; el envío del formulario vuelve a validar
// la ventana en el servidor (liga-registration-public.ts).
// La categoría de un link compartido (?categoria=) la lee LigaBoard en el
// cliente: leer searchParams acá sacaría la página de ISR.
export const revalidate = 60

// Sin rutas en build: cada edición se renderiza en su primera visita y se cachea (ISR).
export async function generateStaticParams() {
  return []
}

interface Props {
  params: Promise<{ season: string }>
}

export async function generateMetadata({ params }: Props) {
  const { season } = await params
  const tournament = await getTournamentBySlug(season)
  if (!tournament) return {}
  return pageMetadata({
    title: `${formatTournamentTitle(tournament)} | Parque Tenis Club`,
    description:
      "Torneo por equipos de dobles. Posiciones, fixture, resultados y equipos de las categorías Caballeros, Damas y Mixto.",
  })
}

export default async function SeasonPage({ params }: Props) {
  const { season } = await params

  const tournament = await getTournamentBySlug(season)
  if (!tournament) notFound()
  const theme = getSeasonTheme(tournament)

  const registration = getRegistrationAvailability(tournament)

  if (tournament.status === "upcoming" && !registration.open) {
    return (
      <main className="min-h-dvh bg-background" data-identity={theme.identity}>
        <SectionHero tournament={tournament} />
        <ComingSoonView tournament={tournament} />
        <WhatsappFab />
      </main>
    )
  }

  const categories = await getCategoriesForTournament(tournament.id)

  if (tournament.status === "finished") {
    const [closedBundles, generalPhotos] = await Promise.all([
      Promise.all(
        categories.map(async (category) => {
          const [podium, photos] = await Promise.all([
            getPodiumForCategory(category.id),
            getPhotos(tournament.id, category.id),
          ])
          return {
            category,
            championName: podium.championName,
            runnerUpName: podium.runnerUpName,
            thirdPlaceName: podium.thirdPlaceName,
            photos,
          }
        }),
      ),
      getPhotos(tournament.id, null),
    ])

    return (
      <main className="min-h-dvh bg-background" data-identity={theme.identity}>
        <SectionHero tournament={tournament} />
        <ClosedSeasonView tournament={tournament} bundles={closedBundles} generalPhotos={generalPhotos} />
        <WhatsappFab />
      </main>
    )
  }

  // Inscripción abierta: primero el resumen del reglamento con el link al
  // completo, después el formulario. Sin tablas ni equipos.
  if (registration.open) {
    return (
      <main className="min-h-dvh bg-background" data-identity={theme.identity}>
        <SectionHero tournament={tournament} />
        <LigaReglamento className="pt-8 sm:pt-12" />
        <div className="liga-container liga-registration-page" data-identity={theme.identity}>
          <RegistrationSection seasonSlug={tournament.slug} categories={categories} availability={registration} />
        </div>
        <WhatsappFab />
      </main>
    )
  }

  const [bundles, sponsors] = await Promise.all([
    Promise.all(
      categories.map(async (category) => {
        const [standings, rounds, teams, playoffSeries, slotSchedules] = await Promise.all([
          getStandingsSnapshot(category.id),
          getRoundsWithSeries(category.id),
          getTeamsByCategory(category.id),
          getPlayoffSeries(category.id),
          getPlayoffSlotSchedules(category.id),
        ])

        const effectiveStandings: StandingsRow[] =
          standings.length > 0
            ? standings
            : teams.map((t, i) => ({
                team_id: t.id,
                team: t,
                played: 0,
                won: 0,
                lost: 0,
                points: 0,
                courts_won: 0,
                courts_lost: 0,
                courts_diff: 0,
                sets_won: 0,
                sets_lost: 0,
                sets_diff: 0,
                games_won: 0,
                games_lost: 0,
                games_diff: 0,
                position: i + 1,
              }))

        return {
          category,
          standings,
          rounds,
          teams,
          bracket: buildBracketOrNull(effectiveStandings, playoffSeries, { format: category.playoff_format, placementMode: category.placement_mode }),
          playoffSeries,
          slotSchedules,
        }
      }),
    ),
    getTournamentSponsors(tournament.id),
  ])

  const stage = getEditionStage(tournament, bundles.some((b) => roundsHaveSeries(b.rounds)), registration.open)

  // Cuadros sin sortear: nada de tablas vacías. Los equipos inscriptos se
  // listan recién cuando el organizador destilda la inscripción.
  if (stage === "drawing") {
    const showTeams = areTeamsPublic(tournament)
    return (
      <main className="min-h-dvh bg-background" data-identity={theme.identity}>
        <SectionHero tournament={tournament} stage={stage} />
        <div className="liga-container liga-registration-page" data-identity={theme.identity}>
          <section role="status" aria-labelledby="liga-drawing-title" className="liga-registration-closed">
            <h2 id="liga-drawing-title" className="liga-registration-closed-title">Inscripción cerrada — estamos armando los cuadros</h2>
            <p>
              {showTeams
                ? "Cuando estén sorteados, vas a encontrar acá la tabla y el fixture de cada categoría."
                : "Cuando estén sorteados, vas a encontrar acá las categorías, los equipos, la tabla y el fixture."}
            </p>
          </section>
          {showTeams && (
            <RegisteredTeams
              seasonSlug={tournament.slug}
              groups={bundles.map((b) => ({
                categoryName: b.category.name,
                categorySlug: b.category.slug,
                teams: b.teams.map((t) => ({ name: t.name, slug: t.slug })),
              }))}
            />
          )}
        </div>
        <LigaReglamento />
        <WhatsappFab />
      </main>
    )
  }

  // Una categoría sin series todavía no muestra sus equipos.
  const visibleBundles = bundles.map((b) =>
    isCategoryPublic(tournament, roundsHaveSeries(b.rounds)) ? b : { ...b, standings: [], teams: [], bracket: null, playoffSeries: [], slotSchedules: [] },
  )

  // Categorías todavía sin fixture dentro de una edición ya en juego: sus
  // equipos se siguen viendo como lista de inscriptos, debajo del tablero.
  const pendingGroups = areTeamsPublic(tournament)
    ? bundles
        .filter((b) => !roundsHaveSeries(b.rounds))
        .map((b) => ({
          categoryName: b.category.name,
          categorySlug: b.category.slug,
          teams: b.teams.map((t) => ({ name: t.name, slug: t.slug })),
        }))
    : []
  const hasPendingTeams = pendingGroups.some((g) => g.teams.length > 0)

  // Una sola consulta para las medallas de todos los equipos de la edición.
  const medals = await getMedalsForTeams(
    visibleBundles.flatMap((b) => [
      ...b.teams.map((t) => t.id),
      ...b.rounds.flatMap((round) => round.series.flatMap((s) => [s.home_team_id, s.away_team_id])),
    ]),
  )

  return (
    <TeamMedalsProvider medals={medals}>
    <main className="min-h-dvh bg-background" data-identity={theme.identity}>
      <SectionHero tournament={tournament} stage={stage} />
      <LigaBoard bundles={visibleBundles} seasonSlug={tournament.slug} season={theme.season} />
      {hasPendingTeams && (
        <div className="liga-container liga-registration-page" data-identity={theme.identity}>
          <RegisteredTeams seasonSlug={tournament.slug} groups={pendingGroups} title="Categorías todavía sin fixture" />
        </div>
      )}
      <LigaReglamento />
      <SponsorsBanner sponsors={sponsors} />
      <WhatsappFab />
    </main>
    </TeamMedalsProvider>
  )
}
