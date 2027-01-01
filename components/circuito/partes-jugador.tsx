import type { CSSProperties, ReactNode } from "react"
import { displayWidthEm } from "@/lib/circuito/displayText"
import type { RecordRow } from "@/lib/players/profiles/view"

// Lo que comparten el perfil de un jugador y el cara a cara. Estilos en perfil.css.

/** `aside`: va al lado del título; debajo, si no entra. */
export function Seccion({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  const heading = <h2 id={id}>{title}</h2>
  return (
    <section className="cdp-j-seccion" aria-labelledby={id}>
      {aside ? (
        <div className="cdp-j-encabezado">
          {heading}
          {aside}
        </div>
      ) : (
        heading
      )}
      {children}
    </section>
  )
}

type Score = Pick<RecordRow, "won" | "lost">

/** Ancho de "34 a 18", en em: las dos cifras, más la "a" y sus espacios. */
export const markWidthEm = ({ won, lost }: Score) => displayWidthEm(`${won}${lost}`) + 0.4

/** Con el ancho de la más larga, el CSS elige un tamaño que entra en todas las columnas. */
export const recordStyle = (rows: Score[]) => ({ "--ancho": Math.max(...rows.map(markWidthEm)) }) as CSSProperties

export const Marca = ({ won, lost }: Score) => (
  <span className="cdp-j-marca">
    <b>{won}</b> <i>a</i> {lost}
  </span>
)

interface FilaProps {
  won: boolean
  label: string
  sets: string[]
  retired: boolean
  where: string
  children: ReactNode
}

/** Un partido, en una lista `cdp-j-partidos`. `children`: contra quién o en qué torneo. */
export function FilaPartido({ won, label, sets, retired, where, children }: FilaProps) {
  return (
    <li data-gano={won || undefined}>
      <span className="cdp-j-resultado">{label}</span>
      <span className="cdp-j-quien">{children}</span>
      <span className="cdp-j-sets">
        {sets.map((set, i) => (
          <span key={i}>{set} </span>
        ))}
        {retired && <abbr title="Retiro">Ret.</abbr>}
      </span>
      <span className="cdp-j-donde">{where}</span>
    </li>
  )
}

/**
 * Busca a otro jugador para el cara a cara. Es un formulario común, que resuelve el servidor
 * (app/jugadores/[slug]/vs): anda sin JavaScript y la lista de jugadores no llega al navegador.
 */
export function BuscarRival({ action, label, query }: { action: string; label: string; query?: string }) {
  return (
    <form action={action} role="search" className="cdp-i-campo cdp-j-buscar">
      <label htmlFor="rival">{label}</label>
      <div>
        <input id="rival" name="rival" type="search" autoComplete="off" placeholder="Apellido" maxLength={80} defaultValue={query} />
        <button type="submit" className="cdp-boton">
          Comparar
        </button>
      </div>
    </form>
  )
}
