import type { Metadata } from "next"
import { MasterHome } from "@/components/admin/final-master/MasterHome"
import { getPanelFinalMasterEdition } from "@/lib/data/final-master"
import { getFinalMasterYear } from "@/lib/final-master/year"

export const metadata: Metadata = { title: "Final Master | Panel Circuito del Parque" }
export const dynamic = "force-dynamic"

export default async function PanelFinalMasterPage() {
  // Edición vigente (o, en enero, la del año anterior ya finalizada, para poder
  // reabrirla y corregirla); si no hay ninguna, "Crear" usa el año actual (o el override e2e).
  return <MasterHome kind="final" edition={await getPanelFinalMasterEdition()} newYear={getFinalMasterYear()} />
}
