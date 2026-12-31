import type { CSSProperties, ReactNode } from "react"
import { balancedLines, displayWidthEm } from "@/lib/circuito/displayText"

// Lo más ancho que entra en un renglón de escritorio a tamaño completo, en em (la h1 mide
// 14,6vw con tope de 210 px). Más largo va en dos renglones, no más chico.
const ONE_LINE_MAX_EM = 6.3

/**
 * Encabezado de las páginas de inscripción y de americanos: bandera, título y datos. El
 * tamaño lo calcula inscripcion.css con el ancho estimado del texto: entra siempre.
 */
export function Cabecera({
  flag,
  title,
  facts,
  children,
}: {
  flag?: string
  title: string
  facts: string[]
  children?: ReactNode
}) {
  const lines = balancedLines(title)
  const width = displayWidthEm(title)
  const style = { "--ancho": width, "--ancho-celular": Math.max(...lines.map(displayWidthEm)) } as CSSProperties
  return (
    <div className="cdp-i-cabecera" style={style}>
      {flag && (
        <p className="cdp-i-bandera">
          <span>{flag}</span>
        </p>
      )}
      <h1 id="titulo" data-largo={width > ONE_LINE_MAX_EM || undefined}>
        <span>{lines[0]}</span>
        {lines[1] && (
          <>
            {" "}
            <span>{lines[1]}</span>
          </>
        )}
      </h1>
      {facts.length > 0 && (
        <ul className="cdp-i-datos">
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      )}
      {children}
    </div>
  )
}
