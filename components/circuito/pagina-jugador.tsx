import { Fragment } from "react"
import Link from "next/link"
import { plural } from "@/lib/circuito/tournamentLanding"
import type { FilterOption, MatchGroup, MatchRow, RecordRow, RivalRow, TitlesSection } from "@/lib/players/profiles/view"
import { BuscarRival, FilaPartido, Marca, recordStyle, Seccion } from "./partes-jugador"
import { Cabecera } from "./cabecera"

interface Props {
  name: string
  categories: string[]
  ranking: { text: string; href: string } | null
  record: RecordRow[] | null // null: lo ocultó
  titles: TitlesSection | null // null: los ocultó o no tiene
  rivals: RivalRow[]
  rivalSearch: string // adónde va el buscador del cara a cara
  filters: { modality: FilterOption[]; competition: FilterOption[] }
  history: { count: number; groups: MatchGroup[] }
}

/** Perfil de un jugador. Recibe todo armado (lib/players/profiles/view.ts): no lee ni calcula. */
export function PaginaJugador({ name, categories, ranking, record, titles, rivals, rivalSearch, filters, history }: Props) {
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
          <ul className="cdp-j-record" style={recordStyle(record)}>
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
      <Seccion id="cara-a-cara" title="Cara a cara" aside={<BuscarRival action={rivalSearch} label="Comparar con otro jugador" />}>
        {rivals.length > 0 && (
          <>
            <h3>Rivales más frecuentes</h3>
            <ol className="cdp-j-rivales">
              {rivals.map(({ id, name, href, matches, won, lost }) => (
                <li key={id}>
                  <span>
                    {href ? (
                      <Link href={href} prefetch={false}>
                        {name}
                      </Link>
                    ) : (
                      name
                    )}
                  </span>
                  <span>{plural(matches, "cruce", "cruces")}</span>
                  <Marca won={won} lost={lost} />
                </li>
              ))}
            </ol>
          </>
        )}
      </Seccion>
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
      <ol className="cdp-j-partidos">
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
    <FilaPartido won={won} label={won ? "Ganó" : "Perdió"} sets={sets} retired={retired} where={where}>
      {rivals.length === 0 && "Rival sin cargar"}
      {rivals.map(({ name, href }, i) => (
        <Fragment key={i}>
          <span>
            <i>{i === 0 ? "a" : "y"}</i> {href ? <Link href={href} prefetch={false}>{name}</Link> : name}
          </span>{" "}
        </Fragment>
      ))}
      {partner && <small>con {partner}</small>}
    </FilaPartido>
  )
}
