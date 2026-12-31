import type { ReactNode } from "react"
import Link from "next/link"
import { AMERICANOS_THAT_COUNT } from "@/lib/circuito/americanoPoints"
import type { AmericanoDateRow, OpenAmericanoRow } from "@/lib/circuito/americanoPages"
import { AMERICANO_STEPS } from "@/lib/circuito/americanos"
import { plural } from "@/lib/circuito/tournamentLanding"
import { AmericanoPendiente, OcultarPasados } from "./americano-pendiente"
import { Cabecera } from "./cabecera"
import { NombreLista } from "./nombre-lista"

function Abiertos({ rows }: { rows: OpenAmericanoRow[] }) {
  return (
    <section aria-labelledby="t-abierta">
      <h2 id="t-abierta" className="sr-only">
        Inscripción abierta
      </h2>
      <ul className="cdp-i-lista">
        {rows.map((row) => (
          <li key={row.id}>
            <Link href={row.href}>
              <span className="cdp-i-cuando">
                <span>
                  <span>{row.weekday}</span> <span>{row.day}</span>
                </span>
              </span>{" "}
              <NombreLista name={row.name}>{row.detail}</NombreLista>{" "}
              <span className="cdp-i-ir">Ver e inscribirme</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Renglon({ row, today }: { row: AmericanoDateRow; today: string }) {
  const content = (
    <>
      <span className="cdp-am-dia">{row.day}</span> <span className="cdp-am-mod">{row.name}</span>{" "}
      {row.state === "upcoming" ? (
        <AmericanoPendiente date={row.date} today={today} />
      ) : (
        <span className="cdp-am-estado">{estado(row.state)}</span>
      )}
      {row.winner && <span className="cdp-am-ganador"> Equipo ganador: {row.winner}</span>}
    </>
  )
  return (
    <li data-estado={row.state}>
      {row.href ? (
        <Link href={row.href} className="cdp-am-renglon">
          {content}
        </Link>
      ) : (
        <div className="cdp-am-renglon">{content}</div>
      )}
    </li>
  )
}

function estado(state: Exclude<AmericanoDateRow["state"], "upcoming">): ReactNode {
  switch (state) {
    case "finished":
      return (
        <>
          <b>Finalizado</b> <span>Ver resultados</span>
        </>
      )
    case "registration_open":
      return <b>Inscripción abierta</b>
    case "anniversary":
      return (
        <>
          <b>Por equipos</b> <span>No suma puntos</span>
        </>
      )
  }
}

/** Los americanos de una temporada: los que tienen la inscripción abierta, las fechas y los puntos. */
export function PaginaAmericanos({
  year,
  open,
  dates,
  today,
}: {
  year: number
  open: OpenAmericanoRow[]
  dates: AmericanoDateRow[]
  today: string
}) {
  return (
    <>
      <Cabecera
        flag={`Temporada ${year}`}
        title="Americanos"
        facts={[
          plural(dates.length, "fecha", "fechas"),
          "Suman puntos para el Ranking y la Carrera",
          `Cuentan tus ${AMERICANOS_THAT_COUNT} mejores por categoría`,
        ]}
      />
      {open.length > 0 && <Abiertos rows={open} />}
      <section className="cdp-am-fechas" aria-labelledby="t-fechas">
        <h2 id="t-fechas">Las fechas</h2>
        <ol>
          {dates.map((row) => (
            <Renglon key={row.key} row={row} today={today} />
          ))}
        </ol>
        <OcultarPasados />
      </section>
      <section className="cdp-am-puntos" aria-labelledby="t-puntos">
        <h2 id="t-puntos">Los puntos</h2>
        {/* Los roles van a mano: en celular las celdas pasan a una grilla y la tabla los perdería. */}
        <table role="table">
          <caption className="sr-only">Puntos de un americano según el puesto final</caption>
          <thead role="rowgroup">
            <tr role="row">
              {AMERICANO_STEPS.map((step) => (
                <th key={step.id} role="columnheader" scope="col">
                  {step.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            <tr role="row">
              {AMERICANO_STEPS.map((step) => (
                <td key={step.id} role="cell" data-puesto={step.name}>
                  {step.points}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        <p>
          En dobles y mixto los puntos van a cada jugador, en la categoría del americano. Si jugás más de tres en una
          categoría, cuentan los tres mejores.
        </p>
      </section>
    </>
  )
}
