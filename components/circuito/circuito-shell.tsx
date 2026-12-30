import { CircuitoHeader } from "@/components/circuito/circuito-header"
import { CircuitoPie } from "@/components/circuito/circuito-pie"
import { SiteFooter } from "@/components/site-footer"
import { circuitoFontVariables } from "@/lib/fonts/circuito"
import "./circuito.css"

// Contenedor de las páginas del Circuito: cabecera propia, contenido y pie
// dentro de la identidad "Noche de finales". La clase `circuito` junto con
// data-identity es lo que activa los tokens de circuito.css.
export function CircuitoShell({
  year,
  midMasterSlug,
  finalMasterSlug,
  children,
}: {
  year: number
  midMasterSlug: string | null
  finalMasterSlug: string | null
  children: React.ReactNode
}) {
  return (
    <div
      data-identity="circuito"
      className={`circuito min-h-dvh bg-background font-sans lining-nums tabular-nums text-foreground ${circuitoFontVariables}`}
    >
      <CircuitoHeader year={year} midMasterSlug={midMasterSlug} finalMasterSlug={finalMasterSlug} />
      {/* Destino de "Saltar al contenido"; cada página pone su propio <main>. */}
      <div id="contenido" tabIndex={-1}>
        {children}
      </div>
      <CircuitoPie />
      <SiteFooter />
    </div>
  )
}
