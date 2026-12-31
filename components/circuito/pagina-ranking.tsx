import type { CSSProperties } from "react"
import Link from "next/link"
import { displayWidthEm } from "@/lib/circuito/displayText"
import type { RankedCategory } from "@/lib/circuito/fixedCategories"
import { rankingHref, rankingNeighborYears, type RankingTab } from "@/lib/circuito/rankingYear"
import type { RankingTable } from "@/lib/circuito/rankingView"
import { usesRules2027 } from "@/lib/circuito/season"
import { categoryFullName } from "@/lib/circuito/tournamentLanding"
import { CuadroSelector } from "./cuadro-selector"
import { TituloAnual } from "./pagina-torneos"
import { RankingTabla } from "./ranking-tabla"

const PATH = "/circuito-del-parque/ranking"

interface Props {
  tab: RankingTab
  year: number
  currentYear: number
  categories: RankedCategory[]
  category: RankedCategory | null // null: nadie tiene puntos en ninguna
  table: RankingTable | null
}

/** Ranking y Carrera: una página, dos pestañas y el mismo diseño. */
export function PaginaRanking({ tab, year, currentYear, categories, category, table }: Props) {
  const word = tab === "ranking" ? "Ranking" : "Carrera"
  const name = category && categoryFullName(category)
  // Al cambiar de categoría se queda en la pestaña y el año; al cambiar de
  // pestaña o de año, en la categoría.
  const href = (to: { tab?: RankingTab; year?: number; categoria?: string }) =>
    rankingHref(PATH, to.year ?? year, currentYear, { tab: to.tab ?? tab, categoria: to.categoria ?? category?.slug })
  const { previous, next } = rankingNeighborYears(year, currentYear)
  const tabs = [
    { id: "ranking", label: "Ranking", detail: "Últimos 12 meses", href: href({ tab: "ranking", year: currentYear }) },
    {
      id: "carrera",
      label: "Carrera",
      detail: year === currentYear ? "Desde enero" : `Temporada ${year}`,
      href: href({ tab: "carrera" }),
    },
  ]

  return (
    <>
      <TituloAnual word={word} year={year} />
      <nav className="cdp-k-pestanas" aria-label="Ranking y Carrera">
        {tabs.map((t) => (
          <Link key={t.id} href={t.href} scroll={false} aria-current={t.id === tab ? "page" : undefined}>
            <span>{t.label}</span> <span>{t.detail}</span>
          </Link>
        ))}
      </nav>
      {category && name && (
        <div className="cdp-q-franja cdp-k-franja dark">
          <div>
            <h2 id="categoria" style={{ "--ancho": displayWidthEm(name) } as CSSProperties}>
              {name}
            </h2>
          </div>
          <CuadroSelector
            options={categories.map((c) => ({ href: href({ categoria: c.slug }), name: categoryFullName(c) }))}
            current={href({})}
          />
        </div>
      )}
      <section className="cdp-k-cuerpo" aria-label={name ? `${word} ${year}, ${name}` : `${word} ${year}`}>
        {table && table.rows.length > 0 ? (
          // La clave cierra los desgloses al cambiar de tabla.
          <RankingTabla
            key={href({})}
            table={table}
            caption={`${word} ${year} de ${name}: puesto, torneos jugados y puntos. Cada jugador abre sus puntos por torneo.`}
          />
        ) : (
          <div className="cdp-k-vacio">
            <p>Sin puntos</p>
            <p>
              {tab === "ranking"
                ? "Nadie sumó puntos en los últimos 12 meses."
                : `Nadie sumó puntos ${year === currentYear ? "todavía " : ""}en ${year}.`}
            </p>
          </div>
        )}
        <div className="cdp-k-notas">
          <p>
            {tab === "ranking"
              ? "Puntos de los últimos 12 meses: cuando empieza un torneo, salen los del mismo mes del año anterior. "
              : "Puntos desde enero: arranca de cero cada año. "}
            Mid Master y Final Master no suman puntos.
          </p>
          <p>
            Desempate: menos torneos jugados, después más torneos ganados.
            {usesRules2027(year) &&
              " A igual puntaje, quien solo tiene puntos de americanos va después de quienes jugaron torneos."}
          </p>
          {tab === "carrera" && (previous !== null || next !== null) && (
            <nav aria-label="Carrera de otros años">
              {previous !== null && (
                <Link href={href({ year: previous })} className="cdp-enlace">
                  Carrera {previous}
                </Link>
              )}
              {next !== null && (
                <Link href={href({ year: next })} className="cdp-enlace">
                  Carrera {next}
                </Link>
              )}
            </nav>
          )}
        </div>
      </section>
    </>
  )
}
