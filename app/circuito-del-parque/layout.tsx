import { CircuitoShell } from "@/components/circuito/circuito-shell"
import { getMmActiveEdition } from "@/lib/data/mid-master"
import { getCurrentFinalMasterEdition } from "@/lib/data/final-master"
import { getArgentinaYear } from "@/lib/dates/argentina"

export default async function CircuitoDelParqueLayout({ children }: { children: React.ReactNode }) {
  const [midMaster, finalMaster] = await Promise.all([getMmActiveEdition(), getCurrentFinalMasterEdition()])
  const finalMasterSlug = finalMaster && finalMaster.status !== "upcoming" ? finalMaster.slug : null

  return (
    <CircuitoShell year={getArgentinaYear()} midMasterSlug={midMaster?.slug ?? null} finalMasterSlug={finalMasterSlug}>
      {children}
    </CircuitoShell>
  )
}
