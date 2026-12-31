import { Fragment, type CSSProperties } from "react"
import Link from "next/link"
import type { AmericanoCategoryResults, AmericanoPage, AmericanoStepRow } from "@/lib/circuito/americanoPages"
import { displayWidthEm } from "@/lib/circuito/displayText"
import { AMERICANOS_PATH } from "@/lib/circuito/navigation"
import { Cabecera } from "./cabecera"
import { NombreJugador } from "./nombre-jugador"

function Escalon({ row, championPoints }: { row: AmericanoStepRow; championPoints: string }) {
  const champion = row.step === "champion"
  return (
    <li data-campeon={champion || undefined}>
      <span className="cdp-am-escalon">{row.label}</span>{" "}
      <span className="cdp-am-quien">
        {row.entrants.map((players, entrant) => {
          const longest = Math.max(...players.flatMap((name) => name.split(/\s+/)).map(displayWidthEm))
          return (
            <b key={players.join(" y ")} style={{ "--palabra": longest } as CSSProperties}>
              {players.map((name, i) => (
                <Fragment key={name}>
                  {i > 0 && (
                    <>
                      {" "}
                      <i>y</i>{" "}
                    </>
                  )}
                  <NombreJugador name={name} links={row.links?.[entrant]?.slice(i, i + 1)} />
                </Fragment>
              ))}
            </b>
          )
        })}
      </span>{" "}
      <span className="cdp-am-pts">
        {row.points} {champion ? <small>{championPoints}</small> : <span className="sr-only">puntos</span>}
      </span>
    </li>
  )
}

function Resultados({ category }: { category: AmericanoCategoryResults }) {
  return (
    <article aria-labelledby={`cat-${category.id}`}>
      <h2 id={`cat-${category.id}`}>
        <span>{category.group}</span> {category.level}
      </h2>
      <ol>
        {category.steps.map((row) => (
          <Escalon key={row.step} row={row} championPoints={category.championPoints} />
        ))}
      </ol>
    </article>
  )
}

/** Un americano: con la inscripción abierta, sus categorías; publicado, los resultados. */
export function PaginaAmericano({ page, registrationHref }: { page: AmericanoPage; registrationHref: string }) {
  return (
    <>
      <Cabecera flag={page.state === "open" ? "Inscripción abierta" : "Finalizado"} title={page.name} facts={page.facts}>
        <p className="cdp-am-volver">
          <Link href={AMERICANOS_PATH} className="cdp-enlace">
            Todos los americanos
          </Link>
        </p>
      </Cabecera>
      {page.state === "open" ? (
        <section className="cdp-am-abierto" aria-label="Inscripción">
          <div className="cdp-am-aviso">
            <p>{page.notice}</p>
            <Link href={registrationHref} className="cdp-boton">
              Inscribirme
            </Link>
          </div>
          <ul>
            {page.groups.flatMap((group) =>
              group.levels.map((level) => (
                <li key={level.id}>
                  <h2>
                    <span>{group.title}</span> {level.label}
                  </h2>
                </li>
              )),
            )}
          </ul>
          <p className="cdp-am-nota">Los resultados se publican cuando termina.</p>
        </section>
      ) : (
        <section className="cdp-am-resultados" aria-label="Resultados por categoría">
          {page.categories.map((category) => (
            <Resultados key={category.id} category={category} />
          ))}
        </section>
      )}
    </>
  )
}
