import type { Metadata } from "next"
import { PaginaAmericanos } from "@/components/circuito/pagina-americanos"
import "@/components/circuito/torneo.css"
import "@/components/circuito/inscripcion.css"
import "@/components/circuito/americanos.css"
import { buildAmericanosPage } from "@/lib/circuito/americanoPages"
import { getPublicAmericanos } from "@/lib/data/circuito/americanos"
import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { pageMetadata } from "@/lib/seo/metadata"

// La rearma cada cambio del panel (revalidateAmericanos); 1 h es la red de seguridad.
export const revalidate = 3600

export const metadata: Metadata = pageMetadata({
  title: "Americanos | Circuito del Parque",
  description: "Los americanos del Circuito del Parque: las fechas del año, las inscripciones abiertas y los resultados.",
})

export default async function AmericanosPage() {
  const today = getArgentinaDateKey()
  // Una falla de lectura se lanza: la página guardada antes sigue publicada.
  const page = buildAmericanosPage(await getPublicAmericanos(), Number(today.slice(0, 4)))
  return (
    <main className="cdp-torneo cdp-i cdp-am">
      <PaginaAmericanos {...page} today={today} />
    </main>
  )
}
