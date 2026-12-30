import type { CSSProperties } from "react"
import { displayWidthEm } from "@/lib/circuito/displayText"
import type { ReglamentoSection, ReglamentoTable } from "@/lib/circuito/reglamento"
import { Escena } from "./torneo-hero"

const TITLE = "Reglamento"

/** Reglamento resumido. El texto está en lib/circuito/reglamento.ts. */
export function PaginaReglamento({ intro, sections }: { intro: string; sections: readonly ReglamentoSection[] }) {
  const width = displayWidthEm(TITLE)
  return (
    <>
      <Escena
        className="cdp-p-escena"
        style={{ "--ancho": width, "--ancho-celular": width } as CSSProperties}
        title={<span>{TITLE}</span>}
      />
      <div className="cdp-g-indice dark">
        <p>{intro}</p>
        <nav aria-label="Secciones del reglamento">
          <ul>
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.title}</a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {sections.map((s) => (
        <section key={s.id} id={s.id} className="cdp-g-seccion" aria-labelledby={`t-${s.id}`}>
          <h2 id={`t-${s.id}`}>{s.title}</h2>
          <div>
            {s.table && <Tabla table={s.table} />}
            {s.rules.length > 0 && (
              <dl className="cdp-g-reglas">
                {s.rules.map((rule) => (
                  <div key={rule.term}>
                    <dt>{rule.term}</dt>
                    <dd>{rule.text}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </section>
      ))}
    </>
  )
}

function Tabla({ table }: { table: ReglamentoTable }) {
  // Con más de dos columnas, las demás son números.
  const numeric = table.columns.length > 2
  return (
    <table className="cdp-g-tabla" data-numeros={numeric || undefined}>
      <caption className="sr-only">{table.caption}</caption>
      <thead>
        <tr>
          {table.columns.map((column) => (
            <th key={column} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map(([head, ...cells]) => (
          <tr key={head}>
            <th scope="row">{head}</th>
            {cells.map((cell, i) => (
              <td key={table.columns[i + 1]}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
