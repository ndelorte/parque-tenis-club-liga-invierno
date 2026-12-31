import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { PaginaAmericano } from "@/components/circuito/pagina-americano"
import "@/components/circuito/torneo.css"
import "@/components/circuito/inscripcion.css"
import "@/components/circuito/americanos.css"
import {
  americanoName,
  americanoShortDay,
  buildAmericanoPage,
  hasOwnPage,
  isPlannedAmericano,
  parseAmericanoSlug,
} from "@/lib/circuito/americanoPages"
import { AMERICANOS_PATH } from "@/lib/circuito/navigation"
import { americanoRegistrationHref } from "@/lib/circuito/openRegistrations"
import { getPublicAmericanoBySlug, getPublicAmericanoResults } from "@/lib/data/circuito/americanos"
import { pageMetadata } from "@/lib/seo/metadata"

// La rearma cada cambio del panel (revalidateAmericanos); 1 h es la red de seguridad.
export const revalidate = 3600

// Sin rutas en build: cada una se renderiza en su primera visita y se cachea.
export async function generateStaticParams() {
  return []
}

interface Props {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const americano = await getPublicAmericanoBySlug((await params).slug)
  if (!americano || !hasOwnPage(americano)) return { title: "Circuito del Parque" }
  const event = `${americanoName(americano.kind)} del ${americanoShortDay(americano.date)}`
  return pageMetadata({
    title: `${event} | Circuito del Parque`,
    description:
      americano.status === "finished"
        ? `Resultados del ${event}, por categoría.`
        : `Inscripción abierta al ${event}: categorías que se juegan y cómo anotarse.`,
  })
}

export default async function AmericanoPage({ params }: Props) {
  const { slug } = await params
  const americano = await getPublicAmericanoBySlug(slug)
  if (!americano) {
    // Del calendario, pero sin crear: lo mismo que uno que todavía no abrió.
    const planned = parseAmericanoSlug(slug)
    if (planned && isPlannedAmericano(planned)) redirect(AMERICANOS_PATH)
    notFound()
  }
  // Sin página: todavía no abrió la inscripción, o cerró y no se publicó (provisorio, OQ-89).
  const page = buildAmericanoPage(americano, await getPublicAmericanoResults(americano))
  if (!page) redirect(AMERICANOS_PATH)
  return (
    <main className="cdp-torneo cdp-i cdp-am">
      <PaginaAmericano page={page} registrationHref={americanoRegistrationHref(americano)} />
    </main>
  )
}
