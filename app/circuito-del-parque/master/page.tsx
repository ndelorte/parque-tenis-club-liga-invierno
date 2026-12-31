import type { Metadata } from "next"
import { PaginaMaster } from "@/components/circuito/pagina-master"
import "@/components/circuito/torneo.css"
import "@/components/circuito/pagina-master.css"
import { buildMasterPanels } from "@/lib/circuito/masterPage"
import { menuMidMaster } from "@/lib/circuito/navigation"
import { getCurrentFinalMasterEdition } from "@/lib/data/final-master"
import { getMmEditions } from "@/lib/data/mid-master"
import { getArgentinaDay } from "@/lib/dates/argentina"
import { pageMetadata } from "@/lib/seo/metadata"

// Publicar, finalizar o reabrir un Master rearma todo el Circuito (final-master.ts y
// mid-master.ts); 1 h es la red de seguridad, también para el mes.
export const revalidate = 3600

export const metadata: Metadata = pageMetadata({
  title: "Master | Circuito del Parque",
  description: "Mid Master y Final Master del Circuito del Parque: juegan los 8 primeros de la Carrera de cada categoría.",
})

export default async function CircuitoMasterPage() {
  const [editions, finalMaster] = await Promise.all([getMmEditions(), getCurrentFinalMasterEdition()])
  return (
    <main className="cdp-torneo cdp-ma">
      <PaginaMaster panels={buildMasterPanels(menuMidMaster(editions), finalMaster, getArgentinaDay())} />
    </main>
  )
}
