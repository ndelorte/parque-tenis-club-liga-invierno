"use client"

import { Fragment, useState, type CSSProperties } from "react"
import { AMERICANOS_THAT_COUNT } from "@/lib/circuito/americanoPoints"
import { displayWidthEm } from "@/lib/circuito/displayText"
import type { RankingAmericano, RankingColumn, RankingRow, RankingTable } from "@/lib/circuito/rankingView"
import { NombreJugador } from "./nombre-jugador"

const COLUMNS = 5

// Puntos por torneo de un jugador: columnas sobre la franja de meses en
// escritorio, una lista en celular (ranking.css).
function Desglose({ columns, row }: { columns: RankingColumn[]; row: RankingRow }) {
  const max = Math.max(...row.breakdown.map((points) => points ?? 0))
  return (
    <ol className="cdp-k-torneos" style={{ "--torneos": columns.length } as CSSProperties}>
      {columns.map((column, i) => {
        const points = row.breakdown[i]
        return (
          <li key={column.id} data-gs={column.isGrandSlam || undefined}>
            <span className="cdp-k-barra" aria-hidden="true">
              {points !== null && <i style={{ "--parte": points / max } as CSSProperties} />}
            </span>
            <span className="cdp-k-pts">
              {points ?? (
                <>
                  <span aria-hidden="true">–</span>
                  <span className="sr-only">sin puntos</span>
                </>
              )}
            </span>{" "}
            <span className="cdp-k-mes">{column.month}</span> <span className="cdp-k-torneo">{column.name}</span>{" "}
            {column.isGrandSlam && <span className="cdp-k-doble">Puntos dobles</span>}
          </li>
        )
      })}
    </ol>
  )
}

// Debajo de los torneos, los americanos del jugador. El que no cuenta por el tope va en gris
// y tachado; el tachado no se lee en voz alta: por eso además lo dice.
function Americanos({ id, americanos }: { id: string; americanos: RankingAmericano[] }) {
  return (
    <div className="cdp-k-americanos">
      <p id={id}>
        Americanos <span>Cuentan los {AMERICANOS_THAT_COUNT} mejores</span>
      </p>
      <ol aria-labelledby={id}>
        {americanos.map((a) => (
          <li key={a.id} data-no-cuenta={!a.counts || undefined}>
            <span className="cdp-k-pts">{a.counts ? a.points : <s>{a.points}</s>}</span>{" "}
            <span className="cdp-k-etiqueta">Americano</span>{" "}
            <span className="cdp-k-cuando">
              {a.detail} {!a.counts && <b>No cuenta</b>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** De dónde salen los puntos de un jugador: sus torneos y, si jugó, sus americanos. */
export function Puntos({ columns, row }: { columns: RankingColumn[]; row: RankingRow }) {
  return (
    <>
      {/* Sin torneos en la categoría, solo hay americanos. */}
      {columns.length > 0 && <Desglose columns={columns} row={row} />}
      {row.americanos.length > 0 && <Americanos id={`americanos-${row.id}`} americanos={row.americanos} />}
    </>
  )
}

function Fila({ columns, row, shared }: { columns: RankingColumn[]; row: RankingRow; shared: boolean }) {
  const [open, setOpen] = useState(false)
  const id = `puntos-${row.id}`
  return (
    <>
      <tr className="cdp-k-fila" data-banda={row.band} data-compartido={(row.band === "first" && shared) || undefined}>
        <td className="cdp-k-puesto">{row.position}</td>
        <th scope="row" className="cdp-k-jugador">
          <span>
            <span style={{ "--palabra": row.longestWordEm } as CSSProperties}>
              <NombreJugador name={row.name} links={row.links} />
            </span>
          </span>
        </th>
        <td className="cdp-k-jugados">{row.tournaments}</td>
        <td className="cdp-k-total">{row.points}</td>
        <td className="cdp-k-abrir">
          <button type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
            <span className="sr-only">Puntos por torneo de {row.name}</span>
            <svg viewBox="0 0 24 14" aria-hidden="true">
              <path d="m2 2 10 10L22 2" />
            </svg>
          </button>
        </td>
      </tr>
      {open && (
        <tr id={id} className="cdp-k-desglose">
          <td colSpan={COLUMNS}>
            <Puntos columns={columns} row={row} />
          </td>
        </tr>
      )}
    </>
  )
}

/** Tabla del Ranking o de la Carrera. Cada fila abre, debajo, sus puntos torneo por torneo. */
export function RankingTabla({ table, caption }: { table: RankingTable; caption: string }) {
  const { columns, rows, cut, sharedLead } = table
  // Las columnas de números miden lo que ocupa el más largo.
  const widest = (values: number[]) => Math.max(...values.map((v) => displayWidthEm(String(v))))
  const style = {
    "--cifras": widest(rows.map((r) => r.points)),
    "--cifras-puesto": widest(rows.map((r) => r.position)),
  } as CSSProperties
  return (
    <table className="cdp-k-tabla" style={style}>
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <th scope="col" className="cdp-k-puesto">
            <span>Puesto</span>
          </th>
          <th scope="col" className="cdp-k-jugador">
            Jugador
          </th>
          <th scope="col" className="cdp-k-jugados">
            Torneos
          </th>
          <th scope="col" className="cdp-k-total">
            Puntos
          </th>
          <th scope="col" className="cdp-k-abrir">
            <span className="sr-only">Desglose</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <Fragment key={row.id}>
            <Fila columns={columns} row={row} shared={sharedLead} />
            {cut?.afterRow === i + 1 && (
              <tr className="cdp-k-corte">
                <td colSpan={COLUMNS}>
                  <p>Los 8 primeros clasifican al Final Master</p>
                  {cut.tiedPosition !== null && (
                    <p>Empate en el puesto {cut.tiedPosition}: a definir quiénes clasifican.</p>
                  )}
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}
