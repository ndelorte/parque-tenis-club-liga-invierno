import type { CSSProperties, ReactNode } from "react"
import { balancedLines, displayWidthEm } from "@/lib/circuito/displayText"

/**
 * Nombre y detalle de un torneo en la lista de inscripciones abiertas (inscripcion.css). El nombre
 * va en un renglón, o en los dos más parejos donde en uno solo quedaría muy chico.
 */
export function NombreLista({ name, children }: { name: string; children: ReactNode }) {
  const lines = balancedLines(name)
  const style = {
    "--ancho": displayWidthEm(name),
    "--ancho-celular": Math.max(...lines.map(displayWidthEm)),
  } as CSSProperties
  return (
    <span className="cdp-i-que" style={style}>
      <b>
        {lines.map((line, i) => (
          <span key={line}>{i > 0 ? ` ${line}` : line}</span>
        ))}
      </b>{" "}
      <span>{children}</span>
    </span>
  )
}
