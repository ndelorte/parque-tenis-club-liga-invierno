import Image from "next/image"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Suspense } from "react"
import { circuitoNavLinks, type CircuitoNavLink } from "@/lib/circuito/navigation"
import { isViewingPastRankingYear } from "@/lib/circuito/rankingYear"

interface CircuitoNavProps {
  pathname: string
  year: number
  midMasterSlug: string | null
  finalMasterSlug: string | null
}

function NavAnchor({ link }: { link: CircuitoNavLink }) {
  return (
    <Link href={link.href} aria-current={link.current} data-solo={link.only}>
      <span>{link.label}</span>
    </Link>
  )
}

// useSearchParams solo acá y dentro de Suspense: las páginas ISR que comparten
// este layout siguen prerenderizadas (el link se ve igual en el HTML inicial y
// se ajusta al hidratar).
function RankingYearAnchor({ link, year }: { link: CircuitoNavLink; year: number }) {
  const anio = useSearchParams().get("anio")
  return <NavAnchor link={isViewingPastRankingYear(anio, year) ? { ...link, current: undefined } : link} />
}

// Banda del Circuito: marca y menú propio, en todas sus páginas (también en
// Especiales). Se usa dentro de CircuitoHeader, que es cliente.
export function CircuitoNav({ pathname, year, midMasterSlug, finalMasterSlug }: CircuitoNavProps) {
  return (
    <div className="cdp-banda">
      <Link href="/circuito-del-parque" className="cdp-circuito">
        <span className="cdp-logo">
          <Image src="/images/logopngcdp.png" alt="" width={60} height={60} />
        </span>
        <span className="cdp-nombre">El Circuito del Parque</span>
      </Link>
      <nav aria-label="Circuito del Parque" className="cdp-links">
        {circuitoNavLinks({ pathname, midMasterSlug, finalMasterSlug }).map((link) =>
          link.rankingYear ? (
            <Suspense key={link.label} fallback={<NavAnchor link={link} />}>
              <RankingYearAnchor link={link} year={year} />
            </Suspense>
          ) : (
            <NavAnchor key={link.label} link={link} />
          ),
        )}
      </nav>
    </div>
  )
}
