import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { MasterCierre } from "@/components/circuito/master-cierre"
import { MasterClasificadosEdicion } from "@/components/circuito/master-clasificados-edicion"
import { MasterHero } from "@/components/circuito/master-hero"
import { MasterSponsors } from "@/components/circuito/master-sponsors"
import { SedesPie } from "@/components/circuito/sedes"
import { TorneoCampeones } from "@/components/circuito/torneo-destacados"
import { TorneoCuadros } from "@/components/circuito/torneo-cuadros"
import "@/components/circuito/torneo.css"
import "@/components/circuito/cuadro.css"
import "@/components/circuito/master.css"
import { buildMasterLanding } from "@/lib/circuito/masterView"
import { footerVenues } from "@/lib/circuito/venues"
import { getPublicVenues } from "@/lib/data/circuito/venues"
import { getMmEditionBySlug, getMmCategoriesForPublic } from "@/lib/data/mid-master"
import { getArgentinaYear } from "@/lib/dates/argentina"
import { isFinalMasterSlug } from "@/lib/final-master/categories"
import { pageMetadata } from "@/lib/seo/metadata"

// Final Master y Mid Master publicados: la misma página. Solo lee; las acciones
// del panel la revalidan y la hora es la red de seguridad.
export const revalidate = 3600

// Sin rutas en build: cada combinación se renderiza en su primera visita y se cachea (ISR).
export async function generateStaticParams() {
  return []
}

interface Props {
  params: Promise<{ edition: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { edition } = await params
  const ed = await getMmEditionBySlug(edition)
  // Borrador (Final Master sin publicar): invisible.
  if (!ed || ed.status === "upcoming") return {}
  const title = `${ed.name} ${ed.year} | Parque Tenis Club`
  const description = isFinalMasterSlug(ed.slug)
    ? "El cierre del año del Circuito del Parque. Los mejores del ranking anual de cada categoría (hasta 8) en dos zonas de todos contra todos; los dos primeros de cada zona a semifinales y la final a tres sets completos."
    : "Torneo especial del Circuito del Parque. Los mejores clasificados de cada categoría compiten en zonas, semifinales y final."
  return pageMetadata({ title, description })
}

export default async function EdicionEspecialPage({ params }: Props) {
  const { edition } = await params
  const ed = await getMmEditionBySlug(edition)
  // Cualquier edición especial en `upcoming` (borrador) es invisible: 404.
  if (!ed || ed.status === "upcoming") notFound()

  const [categories, venues] = await Promise.all([getMmCategoriesForPublic(ed), getPublicVenues()])
  const landing = buildMasterLanding(ed, categories)
  const base = `/circuito-del-parque/especiales/${ed.slug}/categorias`

  return (
    <main className="cdp-torneo cdp-cuadro cdp-master">
      <MasterHero name={ed.name} facts={landing.facts} withPhoto={isFinalMasterSlug(ed.slug)} />
      <TorneoCampeones champions={landing.champions} base={base} titleInFlag />
      <MasterClasificadosEdicion groups={landing.qualifiers} />
      <TorneoCuadros rows={landing.rows} compact={landing.compact} base={base} />
      <MasterSponsors slug={ed.slug} />
      <MasterCierre year={ed.year} currentYear={getArgentinaYear()} />
      <SedesPie venues={footerVenues(venues, ed)} />
    </main>
  )
}
