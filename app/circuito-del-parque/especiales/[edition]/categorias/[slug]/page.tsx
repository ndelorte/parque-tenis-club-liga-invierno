import { cache } from "react"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { CuadroEncabezado } from "@/components/circuito/cuadro"
import { MasterSponsors } from "@/components/circuito/master-sponsors"
import { SedesPie } from "@/components/circuito/sedes"
import { Zonas } from "@/components/circuito/zonas"
import "@/components/circuito/torneo.css"
import "@/components/circuito/cuadro.css"
import "@/components/circuito/zonas.css"
import "@/components/circuito/master.css"
import { buildMasterCategoryPage, buildMasterLanding, masterChampionWord } from "@/lib/circuito/masterView"
import { footerVenues } from "@/lib/circuito/venues"
import { getPublicVenues } from "@/lib/data/circuito/venues"
import {
  getMmCategories,
  getMmCategoriesForPublic,
  getMmCategoryForPublic,
  getMmEditionBySlug,
} from "@/lib/data/mid-master"
import { isFinalMasterSlug } from "@/lib/final-master/categories"
import { pageMetadata } from "@/lib/seo/metadata"

export const revalidate = 3600

interface Props {
  params: Promise<{ edition: string; slug: string }>
}

export async function generateStaticParams({ params }: { params: { edition: string } }) {
  // Intenta pre-generar rutas; si falla silenciosamente, se resuelven en runtime
  try {
    const { edition } = params
    const ed = await getMmEditionBySlug(edition)
    if (!ed || ed.status === "upcoming") return []
    const categories = await getMmCategories(ed.id)
    return categories.map((c) => ({ slug: c.slug }))
  } catch {
    return []
  }
}

// La edición publicada, sus categorías con inscriptos y la pedida. Una categoría
// sin inscriptos se ve "Sin sortear" en el Mid Master y no existe en el Final Master.
const load = cache(async (editionSlug: string, slug: string) => {
  const edition = await getMmEditionBySlug(editionSlug)
  if (!edition || edition.status === "upcoming") return null
  const categories = await getMmCategoriesForPublic(edition)
  const category =
    categories.find((c) => c.slug === slug) ??
    (isFinalMasterSlug(edition.slug) ? null : await getMmCategoryForPublic(edition, slug))
  return category && { edition, categories, category }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { edition, slug } = await params
  const found = await load(edition, slug)
  if (!found) return {}
  const { edition: ed, category } = found
  return pageMetadata({
    title: `${category.name} · ${ed.name} ${ed.year} | Parque Tenis Club`,
    description: `Zonas, fixture y cuadro final de ${category.name} en el ${ed.name} ${ed.year}.`,
  })
}

export default async function CategoryPage({ params }: Props) {
  const { edition, slug } = await params
  const found = await load(edition, slug)
  if (!found) notFound()

  const { edition: ed, categories, category } = found
  const venues = await getPublicVenues()
  const page = buildMasterCategoryPage(ed, category, venues)
  const listed = categories.includes(category) ? categories : [...categories, category]
  const base = `/circuito-del-parque/especiales/${ed.slug}`

  return (
    <main className="cdp-torneo cdp-cuadro cdp-zonas cdp-master">
      <CuadroEncabezado
        page={page}
        tournament={`${ed.name} ${ed.year}`}
        base={base}
        categoriesBase={`${base}/categorias`}
        categories={buildMasterLanding(ed, listed).rows}
        currentSlug={category.slug}
      />
      <Zonas body={page.main} championLabel={masterChampionWord(category)} />
      <MasterSponsors slug={ed.slug} />
      <SedesPie venues={footerVenues(venues, ed)} />
    </main>
  )
}
