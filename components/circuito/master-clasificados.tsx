import type { CSSProperties, ReactNode } from "react"
import type { QualifierGroup } from "@/lib/circuito/masterView"
import { NombreJugador } from "./nombre-jugador"

/** Los clasificados de una categoría, con el selector para cambiarla. */
export function MasterClasificados({
  title,
  group,
  selector,
  children,
}: {
  title: string
  group: QualifierGroup
  selector: ReactNode
  children?: ReactNode // debajo de los avisos
}) {
  const { name, rows, notes } = group
  return (
    <section className="cdp-m-clasificados" aria-labelledby="t-clasificados">
      <div className="cdp-cabeza">
        <h2 id="t-clasificados">{title}</h2>
        {selector}
      </div>
      {rows.length > 0 && (
        <ol aria-label={name} style={{ "--filas": Math.ceil(rows.length / 2) } as CSSProperties}>
          {rows.map((row) => (
            <li key={row.id} data-campeon={row.isChampion || undefined} data-sin-puesto={row.position === null || undefined}>
              {row.position !== null && (
                <b>
                  <span className="sr-only">Puesto </span>
                  {row.position}
                </b>
              )}{" "}
              <span className="cdp-m-nombre" data-dobles={row.parts.length > 1 || undefined}>
                <span style={{ "--ancho": row.widthEm, "--palabra": row.longestWordEm } as CSSProperties}>
                  {row.parts.map((part, i) => (
                    <span key={i}>
                      <NombreJugador name={part} links={row.links?.slice(i, i + 1)} />{" "}
                    </span>
                  ))}
                </span>
              </span>{" "}
              {row.mark && <i>{row.mark}</i>}
            </li>
          ))}
        </ol>
      )}
      {(notes.length > 0 || children) && (
        <div className="cdp-m-notas">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
          {children}
        </div>
      )}
    </section>
  )
}
