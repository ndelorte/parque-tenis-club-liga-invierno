import { Fragment, type CSSProperties, type ReactNode } from "react"
import Link from "next/link"
import { displayWidthEm } from "@/lib/circuito/displayText"
import { plural } from "@/lib/circuito/tournamentLanding"
import type { FilterOption, MatchGroup, MatchRow, RecordRow, RivalRow, TitlesSection } from "@/lib/players/profiles/view"
import { Cabecera } from "./cabecera"

interface Props {
  name: string
  categories: string[]
  ranking: { text: string; href: string } | null
  record: RecordRow[] | null // null: lo ocultó
  titles: TitlesSection | null // null: los ocultó o no tiene
  rivals: RivalRow[]
  filters: { modality: FilterOption[]; competition: FilterOption[] }
  history: { count: number; groups: MatchGroup[] }
}

/** Perfil de un jugador. Recibe todo armado (lib/players/profiles/view.ts): no lee ni calcula. */
export function PaginaJugador({ name, categories, ranking, record, titles, rivals, filters, history }: Props) {
  return (
    <main className="cdp-torneo cdp-i cdp-j">
      <section aria-labelledby="titulo">
        <Cabecera flag="Jugador" title={name} facts={categories}>
          {ranking && (
            <p className="cdp-j-ranking">
              <Link href={ranking.href} prefetch={false} className="cdp-enlace">
                {ranking.text}
              </Link>
            </p>
          )}
        </Cabecera>
      </section>
      {record && (
        <Seccion id="record" title="Récord">
          <ul className="cdp-j-record" style={{ "--ancho": Math.max(...record.map(recordWidthEm)) } as CSSProperties}>
            {record.map(({ label, won, lost }) => (
              <li key={label}>
                <span>{label}</span>
                <Marca won={won} lost={lost} />
                <span>{won + lost > 0 ? `${plural(won, "ganado", "ganados")}, ${plural(lost, "perdido", "perdidos")}` : "Sin partidos"}</span>
              </li>
            ))}
          </ul>
        </Seccion>
      )}
      {titles && (
        <Seccion id="titulos" title={titles.heading}>
          <ol className="cdp-j-titulos">
            {titles.rows.map((row, i) => (
              <li key={i} data-titulo={row.isTitle || undefined}>
                <span>{row.label}</span>
                <span>
                  {row.name} {row.year && <i>{row.year}</i>}
                </span>
                <span>{row.category}</span>
              </li>
            ))}
          </ol>
        </Seccion>
      )}
      {rivals.length > 0 && (
        <Seccion id="cara-a-cara" title="Cara a cara">
          <h3>Rivales más frecuentes</h3>
          <ol className="cdp-j-rivales">
            {rivals.map((rival) => (
              <li key={rival.id}>
                <span>{rival.name}</span>
                <span>{plural(rival.matches, "cruce", "cruces")}</span>
                <Marca won={rival.won} lost={rival.lost} />
              </li>
            ))}
          </ol>
        </Seccion>
      )}
      <Seccion id="historial" title="Historial">
        <div className="cdp-j-filtros">
          <Filtro label="Modalidad" options={filters.modality} />
          <Filtro label="Competencia" options={filters.competition} />
        </div>
        <p className="cdp-j-cuenta" aria-live="polite">
          {history.count > 0 && plural(history.count, "partido", "partidos")}
        </p>
        {history.groups.map((group) => (
          <Torneo key={group.id} group={group} />
        ))}
        {history.count === 0 && (
          <div className="cdp-j-vacio">
            <p>Sin partidos</p>
            {/* Sin ningún filtro elegido, es que no jugó. */}
            {!(filters.modality[0].current && filters.competition[0].current) && <p>No hay partidos con esos filtros.</p>}
          </div>
        )}
        <p className="cdp-j-nota">Los partidos por W.O. no figuran en el historial ni cuentan en el récord.</p>
      </Seccion>
    </main>
  )
}

function Seccion({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="cdp-j-seccion" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  )
}

// Las dos cifras, más la "a" y sus espacios: con ese ancho el CSS elige un tamaño que entra en las
// tres columnas, también con más de cien partidos.
const recordWidthEm = ({ won, lost }: RecordRow) => displayWidthEm(`${won}${lost}`) + 0.45

const Marca = ({ won, lost }: { won: number; lost: number }) => (
  <span className="cdp-j-marca">
    {won} <i>a</i> {lost}
  </span>
)

function Filtro({ label, options }: { label: string; options: FilterOption[] }) {
  return (
    <nav aria-label={label}>
      {options.map(({ label, href, current }) => (
        <Link key={label} href={href} prefetch={false} scroll={false} aria-current={current || undefined}>
          {label}
        </Link>
      ))}
    </nav>
  )
}

function Torneo({ group }: { group: MatchGroup }) {
  return (
    <article className="cdp-j-torneo">
      <h3>
        <span>{group.competition}</span> {group.tournament} {group.category && <small>{group.category}</small>}
      </h3>
      <ol>
        {group.matches.map((match) => (
          <Partido key={match.id} match={match} />
        ))}
      </ol>
    </article>
  )
}

function Partido({ match }: { match: MatchRow }) {
  const { won, rivals, partner, sets, retired, where } = match
  return (
    <li data-gano={won || undefined}>
      <span className="cdp-j-resultado">{won ? "Ganó" : "Perdió"}</span>
      <span className="cdp-j-quien">
        {rivals.length === 0 && "Rival sin cargar"}
        {rivals.map(({ name, href }, i) => (
          <Fragment key={i}>
            <span>
              <i>{i === 0 ? "a" : "y"}</i> {href ? <Link href={href} prefetch={false}>{name}</Link> : name}
            </span>{" "}
          </Fragment>
        ))}
        {partner && <small>con {partner}</small>}
      </span>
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
