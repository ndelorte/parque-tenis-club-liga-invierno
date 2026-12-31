import { Fragment, type CSSProperties } from "react"
import Link from "next/link"
import { Carrusel } from "./carrusel"
import { NombreJugador } from "./nombre-jugador"
import { SedeEnlace } from "./sedes"
import { displayWidthEm, needsLongFlag, titleLines } from "@/lib/circuito/displayText"
import { TOP_SEED_LABEL } from "@/lib/circuito/featuredMatches"
import type { MatchWhen } from "@/lib/circuito/matchWhen"
import type { LandingChampion, LandingFeatured, LandingSide } from "@/lib/circuito/tournamentLanding"

// Ancho, en em del nombre, de "(6)" y de "vs" con sus separaciones (torneo.css).
const SEED_EM = 0.95
const VS_EM = 1.05

const sideWidth = (side: LandingSide) => displayWidthEm(side.name) + (side.seed ? SEED_EM : 0)

// Renglones de la bandera: "Semi / finales", "Primer / preclasificado".
const FLAG_LINES: Record<string, [string, string]> = {
  Semifinales: ["Semi", "finales"],
  [TOP_SEED_LABEL]: ["Primer ", "preclasificado"],
}

function Flag({ label }: { label: string }) {
  const lines = FLAG_LINES[label]
  return (
    <p className="cdp-bandera">
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">
        {lines ? (
          <>
            {lines[0]}
            <br />
            {lines[1]}
          </>
        ) : (
          label
        )}
      </span>
    </p>
  )
}

function Side({ side }: { side: LandingSide }) {
  return (
    <span className="cdp-lado" data-falta={!side.known || undefined}>
      <NombreJugador name={side.name} links={side.links} />
      {side.seed && (
        <>
          {" "}
          <b className="cdp-pre">
            (<span className="sr-only">preclasificado </span>
            {side.seed})
          </b>
        </>
      )}
    </span>
  )
}

function CategoryLine({ text, href, linkText }: { text: string; href: string; linkText: string }) {
  return (
    <p className="cdp-lamina-cat">
      <span>{text}</span>
      <Link href={href} className="cdp-enlace">
        {linkText}
        <span className="sr-only">, {text}</span>
      </Link>
    </p>
  )
}

function Cuando({ schedule: { day, time, venue } }: { schedule: MatchWhen }) {
  return (
    <p className="cdp-cuando">
      <span>{time ? `${day} · ${time}` : day}</span> {venue && <SedeEnlace venue={venue} />}
    </p>
  )
}

/** "Partidos destacados". Sin partidos, la sección no se muestra. */
export function TorneoDestacados({ matches, base }: { matches: LandingFeatured[]; base: string }) {
  if (matches.length === 0) return null
  const wide = matches.some((m) => m.label === TOP_SEED_LABEL)
  return (
    <section className="cdp-franja dark" data-bandera={wide ? "larga" : undefined} aria-labelledby="t-destacados">
      <h2 id="t-destacados">Partidos destacados</h2>
      <Carrusel
        label="Partidos destacados"
        itemName="Partido"
        slides={matches.map((match) => {
          const [a, b] = match.sides.map(sideWidth)
          const style = { "--ancho": a + VS_EM + b, "--ancho-celular": Math.max(a, b) } as CSSProperties
          return {
            id: match.id,
            content: (
              <>
                <Flag label={match.label} />
                <div className="cdp-lamina-texto">
                  {match.schedule && <Cuando schedule={match.schedule} />}
                  <p className="cdp-cruce" data-dobles={match.isDoubles || undefined} style={style}>
                    <Side side={match.sides[0]} /> <i>vs</i> <Side side={match.sides[1]} />
                  </p>
                  <CategoryLine text={match.categoryText} href={`${base}/${match.categorySlug}`} linkText={match.linkText} />
                </div>
              </>
            ),
          }
        })}
      />
    </section>
  )
}

/**
 * Campeones de cada categoría, solo con texto. En la landing de un torneo
 * finalizado, "Campeones"; sin torneo en juego, "Últimos campeones" con el
 * nombre del torneo (`tournament`) en la bandera. Con `titleInFlag` (Mid y Final
 * Master) la bandera dice "Campeones" y no hay otro título a la vista.
 */
export function TorneoCampeones({
  champions,
  base,
  tournament,
  titleInFlag = false,
}: {
  champions: LandingChampion[]
  base: string
  tournament?: string
  titleInFlag?: boolean
}) {
  if (champions.length === 0) return null
  const title = tournament ? "Últimos campeones" : "Campeones"
  const flag = titleInFlag ? [title] : tournament ? titleLines(tournament) : ["Las", "finales"]
  return (
    <section
      className="cdp-franja dark"
      data-bandera={needsLongFlag(flag) ? "larga" : undefined}
      data-titulo={titleInFlag ? "bandera" : undefined}
      aria-labelledby="t-campeones"
    >
      <h2 id="t-campeones">{title}</h2>
      <Carrusel
        label={title}
        itemName="Campeón"
        slides={champions.map((champion) => {
          const parts = champion.name.split("/").map((part) => part.trim())
          const widths = parts.map(displayWidthEm)
          const style = {
            "--ancho": displayWidthEm(champion.name),
            "--ancho-celular": Math.max(...widths) + (parts.length > 1 ? 0.5 : 0),
          } as CSSProperties
          return {
            id: champion.categorySlug,
            content: (
              <>
                <p className="cdp-bandera" aria-hidden={titleInFlag || undefined}>
                  {flag[0]}
                  {flag[1] && (
                    <>
                      {" "}
                      <br />
                      {flag[1]}
                    </>
                  )}
                </p>
                <div className="cdp-lamina-texto">
                  <p className="cdp-cruce" data-campeon style={style}>
                    {parts.map((part, i) => (
                      <Fragment key={part}>
                        <span className="cdp-lado">
                          <NombreJugador name={part} links={champion.links?.slice(i, i + 1)} />
                          {i < parts.length - 1 && " /"}
                        </span>{" "}
                      </Fragment>
                    ))}
                  </p>
                  {champion.final && (
                    <p className="cdp-final">
                      <i>le ganó a</i> <span>
                        <NombreJugador name={champion.final.opponent} links={champion.final.opponentLinks} />
                      </span>{" "}
                      {champion.final.sets.map((set, i) => (
                        <Fragment key={i}>
                          <b>{set}</b>{" "}
                        </Fragment>
                      ))}
                      {champion.final.ending && <b>{champion.final.ending}</b>}
                    </p>
                  )}
                  <CategoryLine
                    text={champion.categoryText}
                    href={`${base}/${champion.categorySlug}`}
                    linkText={champion.linkText}
                  />
                </div>
              </>
            ),
          }
        })}
      />
    </section>
  )
}
