import { notFound } from "next/navigation"
import CircuitoLayout from "@/app/circuito-del-parque/layout"
import { profilesEnabled } from "@/lib/players/profiles/enabled"

// Los perfiles van con la identidad y el menú del Circuito.
export default function JugadoresLayout({ children }: { children: React.ReactNode }) {
  if (!profilesEnabled()) notFound()
  return <CircuitoLayout>{children}</CircuitoLayout>
}
