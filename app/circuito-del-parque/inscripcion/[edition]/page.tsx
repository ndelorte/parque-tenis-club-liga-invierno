import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PaginaInscripcion } from "@/components/circuito/pagina-inscripcion"
import "@/components/circuito/torneo.css"
import "@/components/circuito/inscripcion.css"
import { acceptsRegistration, registrationClosesText } from "@/lib/circuito/registrationOpen"
import { MONTH_NAMES } from "@/lib/circuito/seasonCalendar"
import { tournamentOfYear } from "@/lib/circuito/tournamentLanding"
import { getCircuitoCategoriesForEdition } from "@/lib/data/circuito/categories"
import { getEditionForRegistration } from "@/lib/data/circuito/editions"
import { pageMetadata } from "@/lib/seo/metadata"

// ISR como el resto del Circuito: la rearman las actions de app/actions/circuito.ts.
// Al enviar, el servidor vuelve a mirar si sigue abierta.
export const revalidate = 3600

// Sin rutas en build: cada una se renderiza en su primera visita y se cachea.
export async function generateStaticParams() {
  return []
}

interface Props {
  params: Promise<{ edition: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const edition = await getEditionForRegistration((await params).edition)
  return edition
    ? pageMetadata({
        title: `Inscripción al ${edition.name} | Circuito del Parque`,
        description: `Formulario de inscripción al ${edition.name}, torneo del Circuito del Parque.`,
      })
    : { title: "Circuito del Parque" }
}

export default async function CircuitoInscripcionPage({ params }: Props) {
  const edition = await getEditionForRegistration((await params).edition)
  if (!edition) notFound()

  const open = acceptsRegistration(edition)
  const categories = open ? await getCircuitoCategoriesForEdition(edition.id) : null
  // Toda edición se crea con sus categorías: si no llegan, falló la lectura. Se
  // lanza para no dejar guardado un formulario sin nada para elegir.
  if (categories?.length === 0) throw new Error("No se pudieron leer las categorías del torneo.")

  const closes = open ? registrationClosesText(edition) : null

  return (
    <main className="cdp-torneo cdp-i">
      <PaginaInscripcion
        target={{ type: "monthly", slug: edition.slug }}
        name={edition.name}
        year={edition.year}
        facts={[
          `${MONTH_NAMES[edition.month - 1]} ${edition.year}`,
          tournamentOfYear(edition),
          ...(closes ? [closes] : []),
        ]}
        categories={categories?.map(({ id, name, slug, type }) => ({ id, name, slug, type })) ?? null}
      />
    </main>
  )
}
