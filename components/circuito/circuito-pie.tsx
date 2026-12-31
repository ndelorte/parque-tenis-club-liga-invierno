"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import "./pie.css"

const REGLAMENTO = "/circuito-del-parque/reglamento"

// Pie propio del Circuito, arriba del pie del sitio. El reglamento va acá y no
// en el menú, que no tiene lugar para más (product/circuito-2027-diseno.md).
export function CircuitoPie() {
  const pathname = usePathname()
  return (
    <nav aria-label="Pie del Circuito" className="cdp-pie">
      <Link href={REGLAMENTO} aria-current={pathname === REGLAMENTO ? "page" : undefined}>
        Reglamento
      </Link>
    </nav>
  )
}
