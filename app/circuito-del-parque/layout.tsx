import { CircuitoShell } from "@/components/circuito/circuito-shell"
import { getMmEditions } from "@/lib/data/mid-master"
import { getCurrentFinalMasterEdition } from "@/lib/data/final-master"
import { menuMidMaster } from "@/lib/circuito/navigation"
import { getArgentinaYear } from "@/lib/dates/argentina"

export default async function CircuitoDelParqueLayout({ children }: { children: React.ReactNode }) {
  const [midMasterEditions, finalMaster] = await Promise.all([getMmEditions(), getCurrentFinalMasterEdition()])
  const finalMasterSlug = finalMaster && finalMaster.status !== "upcoming" ? finalMaster.slug : null

  return (
    <CircuitoShell year={getArgentinaYear()} midMasterSlug={menuMidMaster(midMasterEditions)?.slug ?? null} finalMasterSlug={finalMasterSlug}>
      {children}
    </CircuitoShell>
  )
}
