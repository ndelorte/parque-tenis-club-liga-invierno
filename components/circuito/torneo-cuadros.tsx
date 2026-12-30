import type { CSSProperties } from "react"
import Link from "next/link"
import { Flecha } from "./flecha"
import { displayWidthEm } from "@/lib/circuito/displayText"
import type { LandingRow } from "@/lib/circuito/tournamentLanding"

interface Props {
  rows: LandingRow[]
  compact: boolean
  summary?: string
  base: string
}

// Peso con el que se lee la ronda en la lista compacta.
function roundWeight({ round, highlighted }: LandingRow): string {
  if (round.kind === "finished") return "finalizado"
  if (round.kind !== "elimination") return "zonas"
  if (round.roundsToFinal === 0) return "final"
  return round.roundsToFinal === 1 || highlighted ? "avanzada" : "previa"
}

/** "Los cuadros": en qué ronda está cada categoría y el link a su cuadro o zonas. */
export function TorneoCuadros({ rows, compact, summary, base }: Props) {
  return (
    <section className="cdp-cuadros" id="cuadros" aria-labelledby="t-cuadros">
      <div className="cdp-cabeza">
        <h2 id="t-cuadros">Los cuadros</h2>
        {summary && rows.length > 0 && <p>{summary}</p>}
      </div>
      {rows.length === 0 ? (
        <p className="cdp-sin-cuadros">Todavía no hay categorías con cuadro armado para este torneo.</p>
      ) : compact ? (
        <ul className="cdp-compacta" style={{ "--filas": Math.ceil(rows.length / 2) } as CSSProperties}>
          {rows.map((row) => (
            <li key={row.slug}>
              <Link href={`${base}/${row.slug}`}>
                <span className="cdp-f-ronda" data-peso={roundWeight(row)}>
                  <span>{row.round.label}</span>
                </span>{" "}
                <span className="cdp-f-nombre">{row.name}</span>{" "}
                <span className="cdp-f-ir">
                  <span>
                    <span className="sr-only">Ver </span>
                    {row.destination}
                  </span>
                  <Flecha />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul
          className="cdp-lista"
          style={{ "--ancho": Math.max(...rows.map((r) => displayWidthEm(r.name))) } as CSSProperties}
        >
          {rows.map((row) => (
            <li key={row.slug} data-avanzada={row.highlighted || undefined}>
              <Link href={`${base}/${row.slug}`}>
                <span className="cdp-c-ronda" data-largo={row.round.label.includes(" ") ? "frase" : row.round.label.length > 5 ? "palabra" : undefined}>
                  <span>{row.round.label}</span>
                </span>{" "}
                <span className="cdp-c-nombre">
                  <span>{row.name}</span>
                </span>{" "}
                <span className="cdp-c-dato">{row.detail}</span>{" "}
                <span className="cdp-c-ir">
                  Ver {row.destination}
                  <Flecha />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
