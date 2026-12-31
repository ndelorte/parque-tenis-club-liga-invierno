import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { PaginaInscripcion } from "@/components/circuito/pagina-inscripcion"
import "@/components/circuito/torneo.css"
import "@/components/circuito/inscripcion.css"
import {
  americanoCategoryRows,
  americanoName,
  americanoRegistrationFacts,
  americanoShortDay,
  isPlannedAmericano,
  parseAmericanoSlug,
} from "@/lib/circuito/americanoPages"
import { AMERICANOS_PATH } from "@/lib/circuito/navigation"
import { acceptsRegistration } from "@/lib/circuito/registrationOpen"
import { getPublicAmericanoBySlug } from "@/lib/data/circuito/americanos"
import { pageMetadata } from "@/lib/seo/metadata"

// El mismo formulario que los torneos mensuales. ISR: lo rearma revalidateAmericanos. Al
// enviar, el servidor vuelve a mirar si sigue abierta.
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
  if (!americano) return { title: "Circuito del Parque" }
  const event = `${americanoName(americano.kind)} del ${americanoShortDay(americano.date)}`
  return pageMetadata({
    title: `Inscripción al ${event} | Circuito del Parque`,
    description: `Formulario de inscripción al ${event}, del Circuito del Parque.`,
  })
}

export default async function InscripcionAmericanoPage({ params }: Props) {
  const { slug } = await params
  const americano = await getPublicAmericanoBySlug(slug)
  if (!americano) {
    // Una fecha del calendario sin crear, o que se pasó a otro día: a la lista, como la página
    // del americano.
    const planned = parseAmericanoSlug(slug)
    if (planned && isPlannedAmericano(planned)) redirect(AMERICANOS_PATH)
    notFound()
  }

  const categories = acceptsRegistration(americano) ? americanoCategoryRows(americano) : null
  // No se abre sin categorías: si no llegan, falló la lectura. Se lanza para no dejar guardado
  // un formulario sin nada para elegir.
  if (categories?.length === 0) throw new Error("No se pudieron leer las categorías del americano.")

  return (
    <main className="cdp-torneo cdp-i">
      <PaginaInscripcion
        target={{ type: "americano", slug }}
        name={americanoName(americano.kind)}
        year={Number(americano.date.slice(0, 4))}
        facts={americanoRegistrationFacts(americano)}
        categories={categories}
      />
    </main>
  )
}
