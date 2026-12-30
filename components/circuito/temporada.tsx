import type { CSSProperties } from "react"
import Link from "next/link"
import { Flecha } from "./flecha"
import { LineaCentrada } from "./linea-centrada"
import { displayWidthEm, titleLines } from "@/lib/circuito/displayText"
import { TORNEOS_PATH } from "@/lib/circuito/navigation"
import type { SeasonEntry } from "@/lib/circuito/tournamentLanding"

interface Props {
  year: number
  season: SeasonEntry[]
  summary: string
  viewedSlug?: string
  about: string
  links: { label: string; href: string }[]
}

// Va resaltado el torneo en juego o, si no hay ninguno, el próximo.
const isHighlighted = (entry: SeasonEntry) => entry.status === "active" || !!entry.isNext

// Columnas que ocupa cada torneo: el resaltado va más ancho, y el último
// necesita aire porque su nombre no puede pasar a la columna siguiente.
function columns(entry: SeasonEntry, isLast: boolean): number {
  if (isHighlighted(entry)) return 1.9
  return isLast ? 1.5 : 1
}

function Entry({ entry, isLast, isViewed }: { entry: SeasonEntry; isLast: boolean; isViewed: boolean }) {
  const lines = entry.name ? titleLines(entry.name) : []
  const highlighted = isHighlighted(entry)
  const future = !highlighted && entry.status !== "finished"
  const style = {
    "--columnas": columns(entry, isLast),
    "--ancho": Math.max(0.5, ...lines.map(displayWidthEm)),
  } as CSSProperties
  const content = (
    <>
      {entry.name && (
        <span className="cdp-l-nombre">
          {lines[0]}
          {lines[1] && (
            <>
              {" "}
              <br />
              {lines[1]}
            </>
          )}
        </span>
      )}{" "}
      {highlighted ? (
        <span className="cdp-l-estado">{entry.isNext ? "Próximo" : "En juego"}</span>
      ) : (
        entry.isGrandSlam && <span className="cdp-l-estado">Grand Slam</span>
      )}{" "}
      <span className="cdp-l-mes">{entry.monthName}</span>
      {entry.status === "finished" && <span className="sr-only">, finalizado</span>}
      {entry.status === "upcoming" && !entry.isNext && <span className="sr-only">, por jugarse</span>}
    </>
  )
  return (
    <li
      style={style}
      data-actual={highlighted || undefined}
      data-futuro={future || undefined}
      data-gs={entry.isGrandSlam || undefined}
      data-renglones={lines.length}
    >
      {entry.slug ? (
        <Link href={`/circuito-del-parque/torneos/${entry.slug}`} aria-current={isViewed ? "page" : undefined}>
          {content}
        </Link>
      ) : (
        <span>{content}</span>
      )}
    </li>
  )
}

/** Temporada (línea de tiempo; en celular, el acceso a todos los torneos) y "Qué es el Circuito". */
export function Temporada({ year, season, summary, viewedSlug, about, links }: Props) {
  const total = season.reduce((sum, entry, i) => sum + columns(entry, i === season.length - 1), 0)
  return (
    <section className="cdp-temporada dark" aria-label={`Temporada ${year}`}>
      <div className="cdp-t-linea">
        <h2>Temporada {year}</h2>
        <LineaCentrada label="Línea de tiempo de enero a diciembre">
          <ol className="cdp-linea" style={{ "--total": total } as CSSProperties}>
            {season.map((entry, i) => (
              <Entry
                key={entry.monthName}
                entry={entry}
                isLast={i === season.length - 1}
                isViewed={!!viewedSlug && entry.slug === viewedSlug}
              />
            ))}
          </ol>
        </LineaCentrada>
      </div>

      <Link href={TORNEOS_PATH} className="cdp-t-acceso">
        <span className="cdp-grande">
          Todos los{" "}
          <span>
            torneos <Flecha />
          </span>
        </span>
        <span className="cdp-grande-dato">{summary}</span>
      </Link>

      <div className="cdp-que-es">
        <h2>
          Qué es <br />
          el Circuito
        </h2>
        <div>
          <p>{about}</p>
          <p>Los cuatro Grand Slam dan puntos dobles para el ranking.</p>
          <ul>
            <li className="cdp-solo-escritorio">
              <Link href={TORNEOS_PATH} className="cdp-enlace">
                Todos los torneos
              </Link>
            </li>
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="cdp-enlace">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
