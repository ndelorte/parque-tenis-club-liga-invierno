import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { CuadroSelector } from "@/components/circuito/cuadro-selector"
import { MasterCierre } from "@/components/circuito/master-cierre"
import { MasterClasificados } from "@/components/circuito/master-clasificados"
import { MasterHero } from "@/components/circuito/master-hero"
import { TorneoCuadros } from "@/components/circuito/torneo-cuadros"
import "@/components/circuito/torneo.css"
import "@/components/circuito/cuadro.css"
import "@/components/circuito/master.css"
import { provisionalCategories, provisionalQualifiers } from "@/lib/circuito/masterView"
import { rankingHref } from "@/lib/circuito/rankingYear"
import { selectRankingCategory } from "@/lib/circuito/rankingView"
import { STATUS_TEXT, categoryFullName } from "@/lib/circuito/tournamentLanding"
import { getPlayedCategories, getRace } from "@/lib/data/circuito/rankingPage"
import { getCurrentFinalMasterEdition } from "@/lib/data/final-master"
import { getProfileDirectory } from "@/lib/data/players/directory"
import { getArgentinaYear } from "@/lib/dates/argentina"
import { getFinalMasterYear } from "@/lib/final-master/year"
import { withRowLinks } from "@/lib/players/profiles/links"
import { pageMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = pageMetadata({
  title: "Final Master | Circuito del Parque",
  description: "El cierre del año del Circuito del Parque: juegan los 8 primeros de la Carrera de cada categoría.",
})
// Si el torneo ya se publicó se mira en cada visita; la Carrera sale de las
// lecturas en cache de la página del ranking (lib/data/circuito/rankingPage.ts).
export const dynamic = "force-dynamic"

const PATH = "/circuito-del-parque/final-master"

export default async function CircuitoFinalMasterPage({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string | string[] }>
}) {
  const { categoria } = await searchParams
  // Publicado el torneo, esta ruta lleva a él; si no, queda la clasificación provisoria.
  const finalMaster = await getCurrentFinalMasterEdition()
  if (finalMaster && finalMaster.status !== "upcoming") {
    redirect(`/circuito-del-parque/especiales/${finalMaster.slug}`)
  }
  const currentYear = getArgentinaYear()
  const year = finalMaster?.year ?? getFinalMasterYear()
  const categories = provisionalCategories(await getPlayedCategories(year), year)
  const category = selectRankingCategory(categories, categoria)
  const group = category && provisionalQualifiers(category, await getRace(category.slug, year, currentYear), year)

  return (
    <main className="cdp-torneo cdp-cuadro cdp-master">
      <MasterHero name="Final Master" facts={[`${STATUS_TEXT.upcoming}, ${year}`]} withPhoto />
      {group ? (
        <MasterClasificados
          title="Clasificación provisoria"
          group={{ ...group, rows: withRowLinks(group.rows, await getProfileDirectory()) }}
          selector={
            <CuadroSelector
              options={categories.map((c) => ({ href: `${PATH}?categoria=${c.slug}`, name: categoryFullName(c) }))}
              current={`${PATH}?categoria=${group.slug}`}
            />
          }
        >
          <Link
            href={rankingHref("/circuito-del-parque/ranking", year, currentYear, { tab: "carrera", categoria: group.slug })}
            className="cdp-enlace"
          >
            Ver la Carrera completa
          </Link>
        </MasterClasificados>
      ) : (
        <section className="cdp-m-clasificados" aria-labelledby="t-clasificados">
          <h2 id="t-clasificados">Clasificación provisoria</h2>
          <p className="cdp-m-notas">Nadie sumó puntos todavía en {year}.</p>
        </section>
      )}
      <TorneoCuadros rows={[]} compact={false} base={PATH} />
      <MasterCierre year={year} currentYear={currentYear} />
    </main>
  )
}
