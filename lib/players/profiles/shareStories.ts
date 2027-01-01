// Qué dicen las imágenes para compartir (J5): resumen del jugador, cara a cara y título. Puro: las
// dibuja components/circuito/exportPlayerStory.ts. Mismos criterios que el perfil (view.ts). Reglas
// en product/reglas-perfil-jugador.md, "Compartir a Instagram"; lo provisorio, en OQ-91.
//
// Ningún dato personal fuera del nombre (X1). Todavía no las usa ninguna página: compartir es solo
// para el jugador con su cuenta (J6), que llega en la 15.x.

import { categoryFullName } from "@/lib/circuito/tournamentLanding"
import { dateParts } from "@/lib/dates/dateOnly"
import { calcularRecord, caraACara } from "@/lib/players/history/stats"
import type { Fecha, HistorialJugador, Partido } from "@/lib/players/history/types"
import type { ProfileDirectory } from "./links"
import { bestPlace, categoryOf, nameOf, palmaresOf, playedCategories, playedWomens, roundText, setsOf, titleLabel, tournamentOf, type RankingPlace } from "./view"

const ROWS_SHOWN = 3

interface Person {
  id: string
  display_name: string
}

interface Tally {
  won: number
  lost: number
}

export interface SummaryStory {
  kind: "summary"
  flag: string // "Temporada 2027"
  name: string
  category: string // "" si no se sabe
  // null: no hay dato, o lo ocultó, y no se dibuja.
  ranking: number | null
  record: Tally | null
  titles: number | null
  results: { label: string; tournament: string; isTitle: boolean }[]
}

export interface HeadToHeadStory {
  kind: "headToHead"
  flag: string
  names: [string, string]
  tally: Tally
  meetings: { date: string; tournament: string; score: string }[]
}

export interface TitleStory {
  kind: "title"
  flag: string // torneo y año
  label: string // "Campeón" o "Campeona"
  name: string
  category: string // "" en Interparque
  final: { rivals: string[]; score: string } | null // null: sin final jugada
}

export type PlayerStory = SummaryStory | HeadToHeadStory | TitleStory

// El marcador visto desde el jugador, con "Ret." si terminó por retiro (J2).
const scoreText = (p: Partido) => [...setsOf(p), ...(p.conRetiro ? ["Ret."] : [])].join(" ")

// ── Resumen ──────────────────────────────────────────────────────────────────

/** El mejor resultado de cada torneo: primero los que ganó y después los más nuevos. */
function seasonResults({ logros, rondas }: HistorialJugador, women: boolean): SummaryStory["results"] {
  const tournaments = [...new Set([...logros, ...rondas].map((c) => c.torneo.id))]
  return tournaments
    .flatMap((id) => {
      const { titulos, finales, mejorRonda } = palmaresOf({
        partidos: [],
        logros: logros.filter((l) => l.torneo.id === id),
        rondas: rondas.filter((r) => r.torneo.id === id),
      })
      const logro = titulos[0] ?? finales[0]
      const best = logro ?? mejorRonda
      if (!best) return []
      const label = logro ? titleLabel(logro.tipo, women) : mejorRonda ? roundText(mejorRonda) : ""
      return [{ label, tournament: tournamentOf(best).name, isTitle: titulos.length > 0, day: best.fecha.orden ?? best.fecha.valor }]
    })
    .sort((a, b) => Number(b.isTitle) - Number(a.isTitle) || b.day.localeCompare(a.day))
    .slice(0, ROWS_SHOWN)
    .map(({ label, tournament, isTitle }) => ({ label, tournament, isTitle }))
}

/** La temporada de un jugador; es la de cada torneo, no la fecha del partido. null: no hay nada para contar. */
export function summaryStory(
  player: Person,
  season: number,
  history: HistorialJugador,
  places: readonly RankingPlace[],
  visible: { record: boolean; titles: boolean }, // lo que oculta de su perfil tampoco va acá
): SummaryStory | null {
  const inSeason = <T extends { torneo: { anio: number } }>(list: readonly T[]) => list.filter((c) => c.torneo.anio === season)
  const own = { partidos: inSeason(history.partidos), logros: inSeason(history.logros), rondas: inSeason(history.rondas) }
  const { ganados: won, perdidos: lost } = calcularRecord(own.partidos).total
  const place = bestPlace(places)

  const story: SummaryStory = {
    kind: "summary",
    flag: `Temporada ${season}`,
    name: player.display_name,
    category: place ? categoryFullName(place.category) : (playedCategories(history)[0] ?? ""),
    ranking: place?.position ?? null,
    record: visible.record && won + lost > 0 ? { won, lost } : null,
    titles: (visible.titles && own.logros.filter((l) => l.tipo === "campeon").length) || null,
    results: visible.titles ? seasonResults(own, playedWomens(history)) : [],
  }
  return story.ranking || story.record || story.results.length > 0 ? story : null
}

// ── Cara a cara ──────────────────────────────────────────────────────────────

// "Mar 2027". Si solo se sabe el año, el año.
function monthText({ valor, precision }: Fecha): string {
  if (precision === "anio") return valor
  const { month, year } = dateParts(`${valor.slice(0, 7)}-01`)
  return `${month.charAt(0).toUpperCase()}${month.slice(1, 3)} ${year}`
}

/** `partidos` es el historial del primero. Sin cruces no hay imagen. */
export function headToHeadStory(partidos: readonly Partido[], player: Person, rival: Person): HeadToHeadStory | null {
  const { record, partidos: meetings } = caraACara(partidos, rival.id)
  if (meetings.length === 0) return null
  return {
    kind: "headToHead",
    flag: "Cara a cara",
    names: [player.display_name, rival.display_name],
    tally: { won: record.total.ganados, lost: record.total.perdidos },
    meetings: meetings.slice(0, ROWS_SHOWN).map((p) => ({ date: monthText(p.fecha), tournament: tournamentOf(p).name, score: scoreText(p) })),
  }
}

// ── Título ───────────────────────────────────────────────────────────────────

/**
 * Una imagen por título, del más nuevo al más viejo. El rival y el marcador salen del partido de la
 * final: no van si la ganó por W.O., si no hubo final o no se sabe cuál fue, ni en la Liga, donde la
 * final es de equipos.
 */
export function titleStories(player: Person, history: HistorialJugador, directory: ProfileDirectory): TitleStory[] {
  const label = titleLabel("campeon", playedWomens(history))
  return palmaresOf(history).titulos.map((title) => {
    const final = history.partidos.find(
      (p) =>
        !title.porEquipo &&
        p.torneo.id === title.torneo.id &&
        p.categoria?.id === title.categoria?.id &&
        p.cuadro === "principal" &&
        p.instancia.tipo === "final" &&
        p.resultado === "ganado",
    )
    const { name, year } = tournamentOf(title)
    return {
      kind: "title",
      flag: `${name} ${year}`.trim(),
      label,
      name: player.display_name,
      category: categoryOf(title),
      final: final ? { rivals: final.ladoRival.map((j) => nameOf(j, directory)), score: scoreText(final) } : null,
    }
  })
}
