import type { Tournament, Round } from "@/lib/tournament/types"
import { getEditionStage, roundsHaveSeries } from "@/lib/liga/editionStage"
import { getRegistrationAvailability } from "@/lib/liga/registration/availability"
import { formatTournamentTitle } from "@/lib/tournament/formatTournamentTitle"

// Tablero "En juego" de la home (plan-refactor-visual.md §4.2, PR 1B): qué se
// está jugando en cada competencia. Funciones puras; la lectura de datos vive
// en lib/data/home.ts.

type SeriesStatusLike = { status: string }
type RoundLike = Pick<Round, "phase" | "round_number" | "name"> & { series: SeriesStatusLike[] }

export type LigaEnJuego =
  | { kind: "fecha"; title: string; slug: string; round: number }
  | { kind: "playoffs"; title: string; slug: string }
  | { kind: "inscripcion"; title: string; slug: string }
  | { kind: "sorteo"; title: string; slug: string }
  | { kind: "proximamente"; title: string; slug: string }

export type CircuitoEnJuego = { title: string; slug: string; categories: number }

export type InterparqueEnJuego = { players: number; matchesPlayed: number }

export type FinalMasterEnJuego = { title: string; slug: string; categories: number; matchesPlayed: number }

const FINISHED_SERIES = new Set(["completed", "walkover", "cancelled"])

// Misma definición que "Próxima fecha" en liga-board: la primera fecha regular
// con alguna serie sin terminar. Con varias categorías, la más atrasada.
export function firstPendingRegularRound(roundsByCategory: RoundLike[][]): number | null {
  let min: number | null = null
  for (const rounds of roundsByCategory) {
    const pending = rounds
      .filter((r) => r.phase === "regular" && r.series.some((s) => !FINISHED_SERIES.has(s.status)))
      .map((r) => r.round_number)
    if (pending.length === 0) continue
    const first = Math.min(...pending)
    if (min === null || first < min) min = first
  }
  return min
}

// Temporada activa → su fecha en juego (o playoffs si ya terminó la fase
// regular). Sin temporada activa → la próxima, anunciada como "Próximamente".
export function buildLigaEnJuego(
  tournaments: Tournament[],
  activeRoundsByCategory: RoundLike[][],
): LigaEnJuego | null {
  const active = tournaments.find((t) => t.status === "active")
  if (active) {
    const title = formatTournamentTitle(active)
    // Sin series cargadas la edición todavía no arrancó: inscripción o sorteo.
    const hasSeries = activeRoundsByCategory.some((rounds) => roundsHaveSeries(rounds))
    // Inscripción efectiva (flag y fecha de cierre), igual que la página de la edición.
    const stage = getEditionStage(active, hasSeries, getRegistrationAvailability(active).open)
    if (stage === "registration") return { kind: "inscripcion", title, slug: active.slug }
    if (stage === "drawing") return { kind: "sorteo", title, slug: active.slug }
    const round = firstPendingRegularRound(activeRoundsByCategory)
    return round === null
      ? { kind: "playoffs", title, slug: active.slug }
      : { kind: "fecha", title, slug: active.slug, round }
  }
  const next = tournaments
    .filter((t) => t.status === "upcoming")
    .sort((a, b) => a.season - b.season)[0]
  if (next) return { kind: "proximamente", title: formatTournamentTitle(next), slug: next.slug }
  return null
}

type EditionLike = { slug: string; name: string; status: "upcoming" | "active" | "finished"; year: number; month: number }

// Los torneos en juego (puede haber más de uno a la vez); si no hay ninguno,
// el próximo; si tampoco hay, el último jugado.
export function pickCircuitoEditions<E extends EditionLike>(editions: E[]): E[] {
  const byDate = [...editions].sort((a, b) => a.year - b.year || a.month - b.month)
  const active = byDate.filter((e) => e.status === "active")
  if (active.length > 0) return active
  const next = byDate.find((e) => e.status === "upcoming") ?? byDate.filter((e) => e.status === "finished").at(-1)
  return next ? [next] : []
}

// Categorías que se juegan en la edición: las que tienen cuadro armado (mismo
// criterio que /circuito-del-parque/torneos/[edition]).
export function countPlayedCategories(categories: { draw_size: number | null }[]): number {
  return categories.filter((c) => c.draw_size).length
}

export function buildInterparqueEnJuego(
  players: { active: boolean }[],
  matches: { status: string }[],
): InterparqueEnJuego {
  return {
    players: players.filter((p) => p.active).length,
    matchesPlayed: matches.filter((m) => m.status === "completed").length,
  }
}

// Final Master: aparece en el tablero solo mientras está en juego (status
// "active"; "upcoming" y "finished" no). Cuenta las categorías con cuadros armados y los partidos jugados.
export function buildFinalMasterEnJuego(
  edition: { name: string; slug: string; status: string } | null,
  summaries: { hasDraw: boolean; playedMatches: number }[],
): FinalMasterEnJuego | null {
  if (!edition || edition.status !== "active") return null
  return {
    title: edition.name,
    slug: edition.slug,
    categories: summaries.filter((s) => s.hasDraw).length,
    matchesPlayed: summaries.reduce((sum, s) => sum + s.playedMatches, 0),
  }
}
