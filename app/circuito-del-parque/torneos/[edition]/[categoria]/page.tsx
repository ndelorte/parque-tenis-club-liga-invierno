import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getCircuitoEditionBySlug, withLandingStatus } from "@/lib/data/circuito/editions"
import { getCircuitoCategoriesForEdition, getCircuitoCategoryBySlug } from "@/lib/data/circuito/categories"
import { getCircuitoParticipants, getParticipantShownNames } from "@/lib/data/circuito/participants"
import { getCircuitoMatches } from "@/lib/data/circuito/matches"
import { getPublicVenues } from "@/lib/data/circuito/venues"
import { mayHaveTies, readCategoryTieChoices } from "@/lib/data/circuito/zoneTies"
import { getProfileDirectory } from "@/lib/data/players/directory"
import type { CircuitoCategoryRow } from "@/lib/data/circuito/types"
import { drawFormat } from "@/lib/circuito/drawFormat"
import { selectDrawRule } from "@/lib/circuito/generateBracket"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { buildDrawPage, categoryOptions } from "@/lib/circuito/drawView"
import { CIRCUITO_FIRST_YEAR } from "@/lib/circuito/rankingYear"
import { footerVenues } from "@/lib/circuito/venues"
import { buildZonePage } from "@/lib/circuito/zoneView"
import { Cuadro, CuadroEncabezado } from "@/components/circuito/cuadro"
import { SedesPie } from "@/components/circuito/sedes"
import { Zonas } from "@/components/circuito/zonas"
import "@/components/circuito/torneo.css"
import "@/components/circuito/cuadro.css"
import "@/components/circuito/zonas.css"
import { withProfiles } from "@/lib/players/profiles/links"
import { pageMetadata } from "@/lib/seo/metadata"

// Página de solo lectura: no escribe en la base al renderizar. El cuadro y el
// repechaje los ponen al día las acciones del panel, que además la revalidan
// (app/actions/circuito.ts); la hora es solo el máximo de cache.
export const revalidate = 3600

// Sin rutas en build: cada combinación se renderiza en su primera visita y se cachea (ISR).
export async function generateStaticParams() {
  return []
}

// Sin draw_size, la única que tiene página es la importada de dos zonas.
function isZoneCategory({ draw_size }: CircuitoCategoryRow): boolean {
  const format = draw_size ? drawFormat(draw_size, []) : "groups_then_knockout"
  return format !== null && format !== "single_elimination"
}

// Las importadas de dos zonas, que no tienen draw_size (drawFormat.ts).
async function twoZoneCategories(categories: CircuitoCategoryRow[], year: number): Promise<Set<CircuitoCategoryRow>> {
  const candidates = year < CIRCUITO_FIRST_YEAR ? categories.filter((c) => c.draw_size === null) : []
  const formats = await Promise.all(candidates.map(async (c) => drawFormat(null, await getCircuitoMatches(c.id))))
  return new Set(candidates.filter((_, i) => formats[i] !== null))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ edition: string; categoria: string }>
}): Promise<Metadata> {
  const { edition, categoria } = await params
  const ed = await getCircuitoEditionBySlug(edition)
  const cat = ed ? await getCircuitoCategoryBySlug(ed.id, categoria) : null
  return cat
    ? pageMetadata({
        title: `${cat.name} — ${ed!.name} | Circuito del Parque`,
        description: `${isZoneCategory(cat) ? "Zonas" : "Cuadro principal, repechaje"} y resultados de ${cat.name} en ${ed!.name}.`,
      })
    : { title: "Circuito del Parque" }
}

// "Campeón"/"Campeona"/"Campeones" — dato de presentación (no una regla
// deportiva): dobles siempre es una pareja ("Campeones"), single femenino
// "Campeona", el resto "Campeón".
function championWord(category: Pick<CircuitoCategoryRow, "type" | "name">): string {
  if (category.type === "dobles") return "Campeones"
  return category.name.includes("Damas") ? "Campeona" : "Campeón"
}

export default async function CircuitoTorneoCategoriaPage({
  params,
}: {
  params: Promise<{ edition: string; categoria: string }>
}) {
  const { edition: editionSlug, categoria: categorySlug } = await params
  const editionRow = await getCircuitoEditionBySlug(editionSlug)
  if (!editionRow) notFound()

  const category = await getCircuitoCategoryBySlug(editionRow.id, categorySlug)
  if (!category) notFound()
  const categories = await getCircuitoCategoriesForEdition(editionRow.id)
  const twoZones = await twoZoneCategories(categories, editionRow.year)
  if (category.draw_size === null && ![...twoZones].some((c) => c.id === category.id)) notFound()
  // draw_size fuera de todo drawRule conocido (ej. cargado a mano o por un
  // import con menos del mínimo de 4 inscriptos) — reglas-circuito-del-parque.md:
  // "con menos de 4 inscriptos la categoría no se disputa ese mes".
  if (category.draw_size !== null && !selectDrawRule(category.draw_size, CIRCUITO_FORMAT_SPEC)) notFound()

  const [participants, matches, [edition], tieChoices, venues, directory] = await Promise.all([
    getCircuitoParticipants(category.id),
    getCircuitoMatches(category.id),
    // El torneo dice el mismo estado que en su página.
    withLandingStatus([editionRow]),
    mayHaveTies(editionRow.year, category.draw_size) ? readCategoryTieChoices("category_id", category.id) : [],
    getPublicVenues(),
    getProfileDirectory(),
  ])
  // En dobles se muestra solo "Apellido / Apellido".
  const shownNames = await getParticipantShownNames(participants, category.type)
  const input = {
    participants: withProfiles(participants, directory, category.type === "dobles"),
    shownNames,
    matches,
    venues,
  }
  const header = {
    tournament: edition.name,
    base: `/circuito-del-parque/torneos/${edition.slug}`,
    categories: categoryOptions(categories, edition.year, twoZones),
    currentSlug: category.slug,
  }
  const championLabel = championWord(category)
  const addresses = <SedesPie venues={footerVenues(venues, edition)} />

  if (isZoneCategory(category)) {
    const page = buildZonePage(edition, category, { ...input, drawSize: category.draw_size, tieChoices })
    return (
      <main className="cdp-torneo cdp-cuadro cdp-zonas">
        <CuadroEncabezado page={page} {...header} />
        <Zonas body={page.main} championLabel={championLabel} />
        {addresses}
      </main>
    )
  }

  const page = buildDrawPage(edition, category, { ...input, drawSize: category.draw_size! })
  return (
    <main className="cdp-torneo cdp-cuadro">
      <CuadroEncabezado page={page} {...header} />
      <div className="cdp-q-cuerpo">
        <Cuadro body={page.main} label="Cuadro principal" championLabel={championLabel} />
        {page.repechaje && (
          <section className="cdp-q-repechaje">
            <h2>Repechaje</h2>
            <p>
              Para quienes pierden su primer partido: asegura un segundo partido. Se va completando a medida que se
              juegan los partidos. No suma puntos al ranking.
            </p>
            <Cuadro body={page.repechaje} label="Repechaje" championLabel="Ganó el repechaje" headingLevel={3} />
          </section>
        )}
      </div>
      {addresses}
    </main>
  )
}
