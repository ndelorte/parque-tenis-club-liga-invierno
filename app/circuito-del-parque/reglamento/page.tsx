import type { Metadata } from "next"
import { PaginaReglamento } from "@/components/circuito/pagina-reglamento"
import "@/components/circuito/torneo.css"
import "@/components/circuito/reglamento.css"
import { REGLAMENTO, REGLAMENTO_INTRO } from "@/lib/circuito/reglamento"
import { pageMetadata } from "@/lib/seo/metadata"

// El texto es fijo. Se rearma cada hora solo por el menú del layout, que enlaza
// al Final Master y al Mid Master vigentes.
export const revalidate = 3600

export const metadata: Metadata = pageMetadata({
  title: "Reglamento | Circuito del Parque",
  description: "Categorías, formato, puntos, Ranking y Carrera, y clasificación a los Master del Circuito del Parque.",
})

export default function CircuitoReglamentoPage() {
  return (
    <main className="cdp-torneo cdp-g">
      <PaginaReglamento intro={REGLAMENTO_INTRO} sections={REGLAMENTO} />
    </main>
  )
}
