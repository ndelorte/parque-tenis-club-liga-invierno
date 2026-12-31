import type { Metadata } from "next"
import { PaginaInscripciones } from "@/components/circuito/pagina-inscripcion"
import "@/components/circuito/torneo.css"
import "@/components/circuito/inscripcion.css"
import { openRegistrationRows, openRegistrations } from "@/lib/circuito/openRegistrations"
import { getAmericanosOrNone } from "@/lib/data/circuito/americanos"
import { getCircuitoEditions, withLandingStatus } from "@/lib/data/circuito/editions"
import { pageMetadata } from "@/lib/seo/metadata"

// ISR como el resto del Circuito: la rearman las actions de app/actions/circuito.ts.
export const revalidate = 3600

export const metadata: Metadata = pageMetadata({
  title: "Inscripciones abiertas | Circuito del Parque",
  description: "Torneos y americanos del Circuito del Parque con la inscripción abierta.",
})

// Adonde lleva "Inscribirme" cuando hay más de una inscripción abierta.
export default async function CircuitoInscripcionesPage() {
  const [editions, americanos] = await Promise.all([getCircuitoEditions().then(withLandingStatus), getAmericanosOrNone()])
  return (
    <main className="cdp-torneo cdp-i">
      <PaginaInscripciones rows={openRegistrationRows(openRegistrations(editions, americanos))} />
    </main>
  )
}
