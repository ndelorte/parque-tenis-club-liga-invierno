import type { CSSProperties } from "react"
import Link from "next/link"
import { displayWidthEm, roundLines } from "@/lib/circuito/displayText"
import type { DrawBody, DrawMatch, DrawPage, DrawRound, DrawSide } from "@/lib/circuito/drawView"
import type { MatchWhen } from "@/lib/circuito/matchWhen"
import { CuadroRondas } from "./cuadro-rondas"
import { CuadroSelector } from "./cuadro-selector"
import { Flecha } from "./flecha"
import { NombreJugador } from "./nombre-jugador"
import { SedeEnlace } from "./sedes"
import { Escena } from "./torneo-hero"

// ── Encabezado ───────────────────────────────────────────────────────────────

interface EncabezadoProps {
  page: Pick<DrawPage, "title" | "round" | "detail"> & { main: { kind: string } }
  tournament: string
  base: string
  categoriesBase?: string // si las categorías no cuelgan directo de `base`
  categories: { slug: string; name: string }[]
  currentSlug: string
}

/** Categoría, ronda actual, torneo y selector de categoría. También en la página de zonas. */
export function CuadroEncabezado({ page, tournament, base, categoriesBase = base, categories, currentSlug }: EncabezadoProps) {
  const [first, second] = page.title
  const style = { "--ancho-1": displayWidthEm(first), "--ancho-2": displayWidthEm(second ?? first) } as CSSProperties
  return (
    <>
      <Escena
        className="cdp-q-escena"
        style={style}
        title={
          <>
            <span>{first}</span>
            {second && (
              <>
                {" "}
                <span className="cdp-q-nivel">{second}</span>
              </>
            )}
          </>
        }
      />
      <div className="cdp-q-franja dark">
        {page.round && (
          // En celular no se ve: la ronda en juego ya la marca la pestaña.
          <p className="cdp-q-bandera" data-con-pestanas={page.main.kind === "tree" || undefined}>
            <span className="sr-only">Ronda actual: {page.round}</span>
            <span aria-hidden="true">
              {roundLines(page.round).map((line) => (
                <span key={line}>{line}</span>
              ))}
            </span>
          </p>
        )}
        <div className="cdp-q-torneo" style={{ "--ancho": displayWidthEm(tournament) } as CSSProperties}>
          <Link href={base}>
            <Flecha left />
            <span>
              <span className="sr-only">Volver a </span>
              {tournament}
            </span>
          </Link>
          <p>
            <span>{page.detail[0]}</span> <span>{page.detail[1]}</span>
          </p>
        </div>
        <CuadroSelector
          options={categories.map(({ slug, name }) => ({ href: `${categoriesBase}/${slug}`, name }))}
          current={`${categoriesBase}/${currentSlug}`}
        />
      </div>
    </>
  )
}

// ── Un partido ───────────────────────────────────────────────────────────────

// Es lo mismo que dice el relato, así que no se lee dos veces; un enlace al perfil sí tiene que
// quedar a la vista del lector: ahí se oculta solo el resto.
function Lado({ match, index, links }: { match: DrawMatch; index: 0 | 1; links: DrawSide["links"] }) {
  const side = match.sides[index]
  const rest = links ? true : undefined
  const { state, cells, ending, rawScore, schedule } = match
  return (
    <div
      className="cdp-q-lado"
      data-resultado={side.result ?? undefined}
      data-falta={!side.known || undefined}
      aria-hidden={!links || undefined}
    >
      <span className="cdp-q-nombre">
        <span style={{ "--palabra": side.longestWordEm, "--ancho": side.widthEm, "--dos-renglones": side.twoLinesEm } as CSSProperties}>
          <NombreJugador name={side.name} links={links} />
          {side.seed && (
            <>
              {" "}
              <span className="cdp-pre" aria-hidden={rest}>({side.seed})</span>
            </>
          )}
        </span>
      </span>
      {state === "bye" && <i aria-hidden={rest}>Pase libre</i>}
      {/* Por jugarse y sin día cargado: los casilleros vacíos. */}
      {state === "ready" && !schedule && [0, 1, 2].map((i) => <b key={i} aria-hidden={rest} />)}
      {cells.map(({ games, wonBy }, i) => (
        <b key={i} aria-hidden={rest} data-ganado={wonBy === index || undefined} data-ancho={Math.max(...games.map(Number)) > 9 || undefined}>
          {games[index]}
        </b>
      ))}
      {rawScore && side.result === "won" && <b className="cdp-q-crudo" aria-hidden={rest}>{rawScore}</b>}
      {ending && <b className="cdp-q-fin" aria-hidden={rest}>{ending.side === index && ending.label}</b>}
    </div>
  )
}

/** Día, hora y sede del partido que falta jugar, en el lugar de los sets. */
function Cuando({ schedule: { shortDay, time, venue } }: { schedule: MatchWhen }) {
  return (
    <div className="cdp-q-cuando">
      <span aria-hidden="true">{shortDay}</span>
      {time && <b aria-hidden="true">{time}</b>}
      {venue && <SedeEnlace venue={venue} />}
    </div>
  )
}

// El lector de pantalla lee el relato y después la sede, que es un link: el resto de la caja
// está oculto por partes, para que el link no quede adentro de algo oculto.
export function Partido({ match }: { match: DrawMatch }) {
  const lados = (withLinks = true) => (
    <>
      <Lado match={match} index={0} links={withLinks ? match.sides[0].links : undefined} />
      {match.state !== "bye" && <Lado match={match} index={1} links={withLinks ? match.sides[1].links : undefined} />}
    </>
  )
  return (
    <div className="cdp-q-partido" data-estado={match.state} data-armado={match.fed || undefined}>
      {match.label && (
        <p className="cdp-q-cual" aria-hidden="true">
          {match.label}
        </p>
      )}
      <p className="sr-only">{match.story}</p>
      <div className="cdp-q-caja" data-programado={!!match.schedule || undefined}>
        {match.schedule ? (
          <>
            {/* No se ve: le da a la caja el alto que tendría sin programar. */}
            <div className="cdp-q-medida" aria-hidden="true">
              {lados(false)}
            </div>
            <div className="cdp-q-lados">{lados()}</div>
            <Cuando schedule={match.schedule} />
          </>
        ) : (
          lados()
        )}
      </div>
    </div>
  )
}

// ── Un cuadro ────────────────────────────────────────────────────────────────

interface RondaProps {
  round: DrawRound
  championLabel: string
  body: Extract<DrawBody, { kind: "tree" }>
}

function Ronda({ round, championLabel, body: { champion, championLinks } }: RondaProps) {
  return (
    <ol>
      {round.pairs.map(({ matches, next }) => (
        <li key={matches[0].id} className={next ? "cdp-q-par" : "cdp-q-final"}>
          {matches.map((m) => (
            <Partido key={m.id} match={m} />
          ))}
          {next ? (
            <p className="sr-only">Los ganadores se enfrentan en {next}.</p>
          ) : (
            <p className="cdp-q-campeon">
              <span>{championLabel}</span>{" "}
              {champion ? (
                <strong>
                  <NombreJugador name={champion} links={championLinks} />
                </strong>
              ) : (
                <i>Por definir</i>
              )}
            </p>
          )}
        </li>
      ))}
    </ol>
  )
}

interface CuadroProps {
  body: DrawBody
  label: string
  championLabel: string
  headingLevel?: 2 | 3
}

/** Un cuadro de hasta 32: árbol en escritorio, una ronda por pantalla en celular. */
export function Cuadro({ body, label, championLabel, headingLevel = 2 }: CuadroProps) {
  const Heading = `h${headingLevel}` as "h2" | "h3"
  if (body.kind === "tree") {
    return (
      <CuadroRondas
        label={label}
        headingLevel={headingLevel}
        current={body.current}
        size={body.size}
        rounds={body.rounds.map((round) => ({
          title: round.title,
          tab: round.tab,
          content: <Ronda round={round} championLabel={championLabel} body={body} />,
        }))}
      />
    )
  }
  if (body.kind === "list") {
    return (
      <div className="cdp-q-listas">
        {body.sections.map(({ title, matches }) => (
          <section key={title}>
            <Heading>{title}</Heading>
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
    )
  }
  return (
    <div className="cdp-q-sin-datos">
      <Heading>{body.kind === "not_drawn" ? "Sin sortear" : `Cuadro de ${body.size}`}</Heading>
      <p>
        {body.kind === "not_drawn"
          ? "El cuadro se publica cuando se haga el sorteo."
          : "Este cuadro todavía no se puede ver en la página."}
      </p>
    </div>
  )
}
