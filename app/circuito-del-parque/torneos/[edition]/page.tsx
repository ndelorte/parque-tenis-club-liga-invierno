import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { InscripcionFranja } from "@/components/circuito/inscripcion-franja"
import { RankingAcceso } from "@/components/circuito/ranking-acceso"
import { Temporada } from "@/components/circuito/temporada"
import { TorneoCuadros } from "@/components/circuito/torneo-cuadros"
import { TorneoCampeones, TorneoDestacados } from "@/components/circuito/torneo-destacados"
import { TorneoHero } from "@/components/circuito/torneo-hero"
import "@/components/circuito/torneo.css"
import { menuMidMaster } from "@/lib/circuito/navigation"
import { rankingHref } from "@/lib/circuito/rankingYear"
import {
  aboutLinks,
  aboutText,
  buildSeasonLine,
  buildTournamentLanding,
  openRegistration,
  rankingAccessText,
  seasonSummary,
  type LandingCategoryInput,
} from "@/lib/circuito/tournamentLanding"
import { getCircuitoCategoriesForEdition } from "@/lib/data/circuito/categories"
import { getCircuitoEditionBySlug, getCircuitoEditions } from "@/lib/data/circuito/editions"
import { getCircuitoMatches } from "@/lib/data/circuito/matches"
import { getCircuitoParticipants, getParticipantShownNames } from "@/lib/data/circuito/participants"
import { getCircuitoCategoriesWithRanking } from "@/lib/data/circuito/ranking"
import type { CircuitoCategoryRow } from "@/lib/data/circuito/types"
import { getCurrentFinalMasterEdition } from "@/lib/data/final-master"
import { getMmEditions } from "@/lib/data/mid-master"
import { getArgentinaYear } from "@/lib/dates/argentina"
import { pageMetadata } from "@/lib/seo/metadata"

// ISR como la página de categoría: se genera en la primera visita y se cachea.
// Las actions de app/actions/circuito.ts que cambian lo que se ve acá llaman a
// revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`); 1 h es la red
// de seguridad (p. ej. lo que carga scripts/import-challonge.ts).
export const revalidate = 3600

// Sin rutas en build: cada edición se renderiza en su primera visita y se cachea.
export async function generateStaticParams() {
  return []
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ edition: string }>
}): Promise<Metadata> {
  const { edition } = await params
  const ed = await getCircuitoEditionBySlug(edition)
  return ed
    ? pageMetadata({
        title: `${ed.name} | Circuito del Parque`,
        description: `Categorías, cuadros y resultados de ${ed.name}, torneo del Circuito del Parque.`,
      })
    : { title: "Circuito del Parque" }
}

async function loadCategory(category: CircuitoCategoryRow): Promise<LandingCategoryInput> {
  const [participants, matches] = await Promise.all([
    getCircuitoParticipants(category.id),
    getCircuitoMatches(category.id),
  ])
  return {
    name: category.name,
    slug: category.slug,
    type: category.type,
    drawSize: category.draw_size,
    participants,
    matches,
    shownNames: await getParticipantShownNames(participants, category.type),
  }
}

export default async function CircuitoTorneoPage({
  params,
}: {
  params: Promise<{ edition: string }>
}) {
  const { edition: editionSlug } = await params
  const edition = await getCircuitoEditionBySlug(editionSlug)
  if (!edition) notFound()

  const currentYear = getArgentinaYear()
  // El ranking de un año que todavía no empezó no existe: va el del actual.
  const rankingYear = Math.min(edition.year, currentYear)
  const [categories, allEditions, rankedCategories, midMasters, finalMaster] = await Promise.all([
    getCircuitoCategoriesForEdition(edition.id).then((rows) =>
      Promise.all(rows.filter((c) => c.draw_size).map(loadCategory)),
    ),
    getCircuitoEditions(),
    getCircuitoCategoriesWithRanking(rankingYear),
    getMmEditions(),
    getCurrentFinalMasterEdition(),
  ])

  const landing = buildTournamentLanding(edition, categories)
  // Este torneo figura en la temporada con el mismo estado que en su título.
  const editions = allEditions.map((e) => (e.id === edition.id ? { ...e, status: landing.status } : e))
  const season = buildSeasonLine(editions, edition.year)
  const base = `/circuito-del-parque/torneos/${edition.slug}`

  return (
    <main className="cdp-torneo">
      <TorneoHero name={edition.name} landing={landing} />
      <InscripcionFranja registration={openRegistration(edition, landing.status, editions)} />
      <TorneoDestacados matches={landing.featured} base={base} />
      <TorneoCampeones champions={landing.champions} base={base} />
      <TorneoCuadros rows={landing.rows} compact={landing.compact} summary={landing.summary} base={base} />
      <RankingAcceso
        year={rankingYear}
        href={rankingHref("/circuito-del-parque/ranking", rankingYear, currentYear)}
        text={rankingAccessText(rankedCategories.length, rankingYear)}
      />
      <Temporada
        year={edition.year}
        season={season}
        summary={seasonSummary(season, edition.year)}
        viewedSlug={edition.slug}
        about={aboutText(edition.year)}
        links={aboutLinks({ midMasterSlug: menuMidMaster(midMasters)?.slug ?? null, finalMaster })}
      />
    </main>
  )
}
