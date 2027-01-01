import type { CSSProperties } from "react"
import type { ZoneBody, ZonePage, ZoneRow, ZoneView } from "@/lib/circuito/zoneView"
import { Cuadro, Partido } from "./cuadro"
import { NombreJugador } from "./nombre-jugador"

const COLUMNS = [
  { key: "played", name: "Partidos jugados", long: ["Jugados"], short: ["PJ"] },
  { key: "won", name: "Partidos ganados", long: ["Ganados"], short: ["G"] },
  { key: "lost", name: "Partidos perdidos", long: ["Perdidos"], short: ["P"] },
  { key: "setsWon", name: "Sets a favor", long: ["Sets", "a favor"], short: ["Sets", "+"] },
  { key: "setsLost", name: "Sets en contra", long: ["Sets", "en contra"], short: ["Sets", "−"] },
] as const

const lines = (texts: readonly string[]) => texts.map((text) => <span key={text}>{text}</span>)

function Fila({ row, leader }: { row: ZoneRow; leader: ZoneView["leader"] }) {
  return (
    <tr data-primero={leader ?? undefined}>
      <td className="cdp-z-puesto">{row.position ?? "–"}</td>
      <th scope="row" data-falta={!row.known || undefined}>
        <div className="cdp-z-nombre">
          <span style={{ "--palabra": row.longestWordEm } as CSSProperties}>
            <NombreJugador name={row.name} links={row.links} />
            {row.seed && (
              <>
                {" "}
                <span className="cdp-pre">
                  (<span className="sr-only">preclasificado </span>
                  {row.seed})
                </span>
              </>
            )}
          </span>
        </div>
      </th>
      {COLUMNS.map(({ key }) => (
        <td key={key}>{row[key]}</td>
      ))}
    </tr>
  )
}

function Tabla({ zone, entrantLabel }: { zone: ZoneView; entrantLabel: string }) {
  const { rows, cut, leader } = zone
  const above = cut?.after ?? rows.length
  return (
    <section>
      <h2>{zone.name}</h2>
      <table className="cdp-z-tabla">
        <caption className="sr-only">Posiciones de la {zone.name}</caption>
        <colgroup>
          <col className="cdp-z-col-puesto" />
          <col />
          {COLUMNS.map(({ key }) => (
            <col key={key} className="cdp-z-col-dato" />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Puesto</span>
            </th>
            <th scope="col">{entrantLabel}</th>
            {COLUMNS.map(({ key, name, long, short }) => (
              <th key={key} scope="col">
                <span className="sr-only">{name}</span>
                <span className="cdp-z-largo" aria-hidden="true">
                  {lines(long)}
                </span>
                <span className="cdp-z-corto" aria-hidden="true">
                  {lines(short)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, above).map((row, i) => (
            <Fila key={row.id} row={row} leader={i === 0 ? leader : null} />
          ))}
          {cut && (
            <tr className="cdp-z-corte">
              <td colSpan={2 + COLUMNS.length}>
                <p>{cut.label}</p>
              </td>
            </tr>
          )}
          {rows.slice(above).map((row) => (
            <Fila key={row.id} row={row} leader={null} />
          ))}
        </tbody>
      </table>
    </section>
  )
}

/** La final y el campeón; en un todos contra todos sin final, solo el campeón. */
function Cierre({ body, championLabel }: { body: ZoneBody; championLabel: string }) {
  const { semifinals, final, champion } = body
  if (!final && !champion) return null
  return (
    <div className="cdp-z-final">
      {/* Las dos semifinales desembocan en la final. */}
      {semifinals.length === 2 &&
        semifinals.map((m) => (
          <span key={m.id} className="cdp-z-rama" data-lista={m.state === "done" || undefined} aria-hidden="true" />
        ))}
      <div>
        {final && (
          <>
            <h2>Final</h2>
            <Partido match={final} />
          </>
        )}
        {champion && (
          <p className="cdp-q-campeon">
            <span>{championLabel}</span>{" "}
            {champion.name ? (
              <strong>
                <NombreJugador name={champion.name} links={champion.links} />
              </strong>
            ) : (
              <i>Por definir</i>
            )}
          </p>
        )}
      </div>
    </div>
  )
}

/** Categoría por zonas: posiciones, semifinales, final y, al final, los partidos. */
export function Zonas({ body, championLabel }: { body: ZonePage["main"]; championLabel: string }) {
  if (body.kind === "not_drawn") {
    return (
      <div className="cdp-z-cuerpo">
        <Cuadro body={body} label="Zonas" championLabel={championLabel} />
      </div>
    )
  }
  const { zones, semifinals, groups, entrantLabel } = body
  return (
    <div className="cdp-z-cuerpo">
      {zones.length > 0 && (
        <div className={zones.length > 1 ? "cdp-z-cols" : undefined}>
          {zones.map((zone) => (
            <Tabla key={zone.name} zone={zone} entrantLabel={entrantLabel} />
          ))}
        </div>
      )}
      {semifinals.length > 0 && (
        <section className="cdp-z-semis">
          <h2>Semifinales</h2>
          <div className="cdp-z-cols">
            {semifinals.map((m, i) => (
              <div key={m.id}>
                <h3>Semifinal {i + 1}</h3>
                <Partido match={m} />
              </div>
            ))}
          </div>
        </section>
      )}
      <Cierre body={body} championLabel={championLabel} />
      {groups.length > 0 && (
        <section className="cdp-z-partidos">
          <h2>Partidos</h2>
          <div className={groups.length > 1 ? "cdp-z-cols" : undefined}>
            {groups.map(({ title, matches }) => (
              <section key={title ?? "todos"} data-sin-titulo={!title || undefined}>
                {title && <h3>{title}</h3>}
                <ol>
                  {matches.map((m) => (
                    <li key={m.id}>
                      <Partido match={m} />
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
