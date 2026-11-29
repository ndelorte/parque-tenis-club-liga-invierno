import type { Metadata } from "next"
import Link from "next/link"
import { getAnnualCircuitRanking, getCircuitoCategoriesWithRanking } from "@/lib/data/circuito/ranking"
import { RankingByTournamentTable } from "@/components/circuito/RankingByTournamentTable"
import { CategoryFilterPills } from "@/components/circuito/CategoryFilterPills"
import { getArgentinaYear } from "@/lib/dates/argentina"
import { pastRankingMeta, rankingHref, rankingNeighborYears, resolveRankingYear } from "@/lib/circuito/rankingYear"
import { pageMetadata } from "@/lib/seo/metadata"

const currentYearMetadata = pageMetadata({
  title: "Ranking | Circuito del Parque",
  description: "Ranking anual del Circuito del Parque por categoría: los 8 primeros clasifican al Final Master.",
})

// Con ?anio= de un año anterior, el título y la descripción llevan el año
// (el link compartido y la pestaña dicen qué ranking es).
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ anio?: string | string[] }>
}): Promise<Metadata> {
  const { anio } = await searchParams
  const currentYear = getArgentinaYear()
  const year = resolveRankingYear(anio, currentYear)
  return year === currentYear ? currentYearMetadata : pageMetadata(pastRankingMeta(year))
}
// El ranking se recalcula al cargar cada resultado: la página nunca se cachea.
export const dynamic = "force-dynamic"

const QUALIFIERS = 8
const BASE_PATH = "/circuito-del-parque/ranking"
const YEAR_LINK_CLASS =
  "text-accent-dark underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"

export default async function CircuitoRankingPage({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string; anio?: string | string[] }>
}) {
  const { categoria, anio } = await searchParams
  // Año en hora argentina (el servidor corre en UTC). `?anio=` permite ver un
  // año anterior; cualquier valor inválido cae al año actual.
  const currentYear = getArgentinaYear()
  const year = resolveRankingYear(anio, currentYear)
  const { previous, next } = rankingNeighborYears(year, currentYear)
  // Solo las categorías con jugadores en el ranking del año; si la pedida
  // no tiene, se muestra la primera que sí.
  const categories = await getCircuitoCategoriesWithRanking(year)
  const selected = categories.some((c) => c.slug === categoria) ? categoria! : categories[0]?.slug
  const selectedCategory = categories.find((c) => c.slug === selected)
  const ranking = selected ? await getAnnualCircuitRanking(year, selected) : null

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-3 pb-2 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
        <h1 className="font-heading text-6xl font-extrabold uppercase leading-[0.9] text-foreground sm:text-7xl">
          Ranking {year}
        </h1>
        <p className="max-w-md text-base text-muted-foreground lg:pb-1.5 lg:text-right">
          Suma de todos los torneos del año. Mid Master y Final Master no suman puntos.
        </p>
      </div>

      {(previous !== null || next !== null) && (
        <nav aria-label="Año del ranking" className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-semibold">
          {previous !== null && (
            <Link href={rankingHref(BASE_PATH, previous, currentYear, selected)} className={YEAR_LINK_CLASS}>
              <span aria-hidden="true">← </span>Ranking {previous}
            </Link>
          )}
          {next !== null && (
            <Link href={rankingHref(BASE_PATH, next, currentYear, selected)} className={YEAR_LINK_CLASS}>
              Ranking {next}<span aria-hidden="true"> →</span>
            </Link>
          )}
        </nav>
      )}

      {selected ? (
        <>
          <div className="mt-7 mb-7">
            <CategoryFilterPills
              basePath={BASE_PATH}
              selectedSlug={selected}
              categories={categories}
              extraQuery={year === currentYear ? undefined : `anio=${year}`}
            />
          </div>

          {ranking && (
            <RankingByTournamentTable
              ranking={ranking}
              categoryLabel={selectedCategory?.name ?? ""}
              highlightTop={QUALIFIERS}
            />
          )}
          <p className="mt-3.5 text-xs text-muted-foreground">
            Desempate: menos torneos jugados, después más torneos ganados.
          </p>
        </>
      ) : (
        <p className="mt-6 text-sm text-muted-foreground">
          Todavía no hay puntos cargados en el ranking {year}.
          {previous !== null && (
            <>
              {" "}
              Mientras tanto, podés ver el{" "}
              <Link href={rankingHref(BASE_PATH, previous, currentYear)} className={YEAR_LINK_CLASS}>
                ranking {previous}
              </Link>
              .
            </>
          )}
        </p>
      )}
    </main>
  )
}
