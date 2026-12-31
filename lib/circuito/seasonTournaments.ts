// Entrada del Circuito y página de torneos (product/circuito-2027-diseno.md,
// "Portada", "Sin torneo en juego" y "Página de torneos"): qué torneo está en
// juego, cuál es el próximo, cuál fue el último y con qué texto se muestran.
// Junta los torneos mensuales con el Mid Master y el Final Master.

import { nameLinks } from "@/lib/players/profiles/links"
import { isFinalMasterSlug } from "@/lib/final-master/categories"
import type { MmCategory, MmKnockoutMatch } from "@/lib/mid-master/types"
import type { PublicAmericano } from "./americanoPages"
import { CIRCUITO_CALENDAR_2027, type SeasonTournament } from "./calendar2027"
import { mostAdvancedCategories, type CategoryRound } from "./categoryRound"
import type { EditionStatus } from "./editionStatus"
import { TORNEOS_PATH } from "./navigation"
import { openRegistrations, registrationHref, registrationStrip, type RegistrationStrip } from "./openRegistrations"
import { isGrandSlamMonth } from "./pointsTable"
import { acceptsRegistration } from "./registrationOpen"
import { scoreFromWinnerSide } from "./scoreFromWinnerSide"
import { MONTH_NAMES } from "./seasonCalendar"
import {
  categoryFullName,
  seasonSummary,
  type LandingChampion,
  type LandingEditionInput,
  type SeasonEntry,
} from "./tournamentLanding"

export interface MasterEditionInput {
  id: string
  slug: string
  name: string
  year: number
  status: EditionStatus
}

export interface CircuitTournament {
  id: string
  kind: SeasonTournament["kind"]
  name: string
  year: number
  month: number
  isGrandSlam: boolean
  status: EditionStatus | null // null: está en el calendario y todavía no se cargó
  slug: string | null
  href: string | null // null: no tiene página
  registrationOpen: boolean
}

// Año y mes en hora argentina.
export interface YearMonth {
  year: number
  month: number
}

// Orden dentro del mes, el del calendario 2027: el Mid Master va antes de
// Wimbledon y el Final Master después del Belgrado Open.
const KIND_ORDER: Record<SeasonTournament["kind"], number> = { mid_master: 0, monthly: 1, final_master: 2 }
const inSeasonOrder = (a: CircuitTournament, b: CircuitTournament) =>
  a.year - b.year || a.month - b.month || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]

// La base de un Master solo guarda el año: el mes es el del calendario.
const masterMonth = (kind: SeasonTournament["kind"]) => CIRCUITO_CALENDAR_2027.find((t) => t.kind === kind)!.month

const isBefore = (t: YearMonth, now: YearMonth) => t.year < now.year || (t.year === now.year && t.month < now.month)

/**
 * Todos los torneos, en orden de temporada: los cargados y, si falta alguno, lo
 * que dice el calendario (hoy solo existe el de 2027). `masters` son los
 * publicados: un borrador no se muestra.
 */
export function buildCircuitTournaments(
  editions: readonly LandingEditionInput[],
  masters: readonly MasterEditionInput[],
  now: YearMonth,
): CircuitTournament[] {
  const loaded: CircuitTournament[] = [
    ...editions
      // La base tiene ediciones de prueba en años lejanos.
      .filter((e) => e.year <= now.year + 1)
      .map((e) => ({
        id: e.id,
        kind: "monthly" as const,
        name: e.name,
        year: e.year,
        month: e.month,
        isGrandSlam: isGrandSlamMonth(e.month),
        status: e.status,
        slug: e.slug,
        href: `${TORNEOS_PATH}/${e.slug}`,
        registrationOpen: acceptsRegistration(e),
      })),
    ...masters
      .filter((m) => m.status !== "upcoming")
      .map((m) => {
        const kind = isFinalMasterSlug(m.slug) ? ("final_master" as const) : ("mid_master" as const)
        return {
          id: m.id,
          kind,
          name: m.name,
          year: m.year,
          month: masterMonth(kind),
          isGrandSlam: false,
          status: m.status,
          slug: m.slug,
          href: `/circuito-del-parque/especiales/${m.slug}`,
          registrationOpen: false,
        }
      }),
  ]
  const planned = CIRCUITO_CALENDAR_2027.filter(
    (t) => 2027 <= now.year + 1 && !loaded.some((l) => l.year === 2027 && l.month === t.month && l.kind === t.kind),
  ).map(
    (t): CircuitTournament => ({
      ...t,
      id: `calendario-2027-${t.month}-${t.kind}`,
      year: 2027,
      status: null,
      slug: null,
      href: null,
      registrationOpen: false,
    }),
  )
  return [...loaded, ...planned].sort(inSeasonOrder)
}

/** En juego, del mes más reciente al más viejo. Ninguno es "principal". */
export function activeTournaments(tournaments: readonly CircuitTournament[]): CircuitTournament[] {
  return tournaments
    .filter((t) => t.status === "active")
    .sort((a, b) => b.year - a.year || b.month - a.month || KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
}

/**
 * Adónde lleva /circuito-del-parque: con un solo torneo en juego, a su página;
 * con más de uno, a la de torneos. null: no hay ninguno y se muestra el próximo.
 */
export function entryDestination(active: readonly CircuitTournament[]): string | null {
  if (active.length === 0) return null
  return active.length === 1 && active[0].href ? active[0].href : TORNEOS_PATH
}

/** El primero que falta jugar, desde el mes en curso. */
export function nextTournament(tournaments: readonly CircuitTournament[], now: YearMonth): CircuitTournament | null {
  return (
    [...tournaments]
      .sort(inSeasonOrder)
      .find((t) => (t.status === null || t.status === "upcoming") && !isBefore(t, now)) ?? null
  )
}

/** El último terminado, común o Master, en el orden de la temporada (OQ-80). */
export function lastFinishedTournament(
  tournaments: readonly CircuitTournament[],
  now: YearMonth,
): CircuitTournament | null {
  return (
    tournaments
      .filter((t) => t.status === "finished" && t.year <= now.year)
      .sort(inSeasonOrder)
      .at(-1) ?? null
  )
}

const monthYear = (t: YearMonth) => `${MONTH_NAMES[t.month - 1]} ${t.year}`

// ── Primera pantalla sin torneo en juego ─────────────────────────────────────

export interface EntryHero {
  name: string
  status: "registration_open" | "upcoming"
  statusText: string
  facts: string[]
}

export function entryHero(next: CircuitTournament | null): EntryHero {
  if (!next) return { name: "Circuito del Parque", status: "upcoming", statusText: "Sin torneo en juego", facts: [] }
  return {
    name: next.name,
    status: next.registrationOpen ? "registration_open" : "upcoming",
    statusText: next.registrationOpen ? "Inscripción abierta" : "Próximo torneo",
    facts: [monthYear(next), ...(next.isGrandSlam ? ["Grand Slam"] : [])],
  }
}

/**
 * "Inscribirme" en la pantalla sin torneo en juego. Si el próximo torneo tiene la
 * inscripción abierta, el botón va con sus datos. Si la abierta es otra (por
 * ejemplo Wimbledon, cuando antes viene el Mid Master, o un americano), la anuncia la franja: el
 * botón al lado de otro torneo confundiría.
 */
export function entryRegistration(
  next: CircuitTournament | null,
  editions: readonly LandingEditionInput[],
  americanos: readonly PublicAmericano[],
): { heroHref: string | null; strip: RegistrationStrip | null } {
  const open = openRegistrations(editions, americanos)
  if (next?.registrationOpen) return { heroHref: registrationHref(open), strip: null }
  return { heroHref: null, strip: registrationStrip(open, open) }
}

/**
 * Marca el próximo torneo en la línea de tiempo. Si es del año siguiente, va
 * agregado al final. Los Master no están en la línea.
 */
export function withNextTournament(
  season: readonly SeasonEntry[],
  year: number,
  next: CircuitTournament | null,
): SeasonEntry[] {
  if (next?.kind !== "monthly") return [...season]
  if (next.year === year) return season.map((e) => (e.month === next.month ? { ...e, isNext: true } : e))
  const { month, isGrandSlam, name, slug, status } = next
  return [...season, { month, monthName: monthYear(next), isGrandSlam, name, slug, status, isNext: true }]
}

/** "Los 12 de la temporada 2026: 12 finalizados. Próximo: Australia Open, enero 2027." */
export function seasonSummaryWithNext(
  season: readonly SeasonEntry[],
  year: number,
  next: CircuitTournament | null,
): string {
  const summary = seasonSummary(season, year)
  return next ? `${summary} Próximo: ${next.name}, ${monthYear(next).toLowerCase()}.` : summary
}

// ── Página de torneos ────────────────────────────────────────────────────────

export interface ActiveTournamentRow {
  id: string
  name: string
  href: string
  round: string | null
  isFinal: boolean
  detail: string // "En juego. 5 categorías, diciembre 2026"
}

export interface TournamentRow {
  id: string
  name: string
  monthName: string
  isGrandSlam: boolean
  statusText: string
  href: string | null
}

// Ronda de un torneo: la más avanzada de sus categorías, como en el diseño
// aprobado (OQ-79). Si ninguna llegó a eliminación, "Zonas".
export function tournamentRound(rounds: readonly CategoryRound[]): CategoryRound | null {
  const [advanced] = mostAdvancedCategories(rounds.map((round) => ({ round })))
  return advanced?.round ?? rounds.find((r) => r.kind === "zones") ?? null
}

export function activeTournamentRow(t: CircuitTournament, rounds: readonly CategoryRound[]): ActiveTournamentRow {
  const round = tournamentRound(rounds)
  const count = rounds.length > 0 ? `${rounds.length} ${rounds.length === 1 ? "categoría" : "categorías"}, ` : ""
  const date = monthYear(t)
  return {
    id: t.id,
    name: t.name,
    href: t.href ?? TORNEOS_PATH,
    round: round?.label ?? null,
    isFinal: round?.kind === "elimination" && round.roundsToFinal === 0,
    detail: `En juego. ${count}${count ? date.toLowerCase() : date}`,
  }
}

/** Los del año que no están en juego, de enero a diciembre. */
export function yearTournamentRows(tournaments: readonly CircuitTournament[], now: YearMonth): TournamentRow[] {
  return tournaments
    .filter((t) => t.year === now.year && t.status !== "active")
    .sort(inSeasonOrder)
    .map((t) => ({
      id: t.id,
      name: t.name,
      monthName: MONTH_NAMES[t.month - 1],
      isGrandSlam: t.isGrandSlam,
      statusText: rowStatus(t, now),
      href: t.href,
    }))
}

function rowStatus(t: CircuitTournament, now: YearMonth): string {
  if (t.status === "finished") return "Finalizado"
  // Pasó el mes y nunca se cargó: no se sabe si se jugó.
  return t.status === null && isBefore(t, now) ? "Sin datos" : "Por jugarse"
}

// ── Mid Master y Final Master ────────────────────────────────────────────────

export const isPlayed = (m: { winnerId?: string; status: string }) =>
  !!m.winnerId || m.status === "played" || m.status === "walkover"

const elimination = (roundsToFinal: number, label: string): CategoryRound => ({ kind: "elimination", roundsToFinal, label })

/** Ronda de una categoría de un Master: la misma regla, la más temprana con partidos sin jugar. */
export function masterCategoryRound({ zones, knockout }: Pick<MmCategory, "zones" | "knockout">): CategoryRound {
  if (isPlayed(knockout.final)) return { kind: "finished", label: "Finalizado" }
  const zoneMatches = zones.flatMap((z) => z.matches)
  const semifinals = [knockout.semifinal1, knockout.semifinal2]
  if (zoneMatches.length === 0 && !semifinals.some(isPlayed)) return { kind: "not_drawn", label: "Sin sortear" }
  // Con un empate a definir (S5) o un marcador que no se puede contar todavía no se sabe
  // quiénes juegan las semifinales.
  const undefinedZone = zones.some((z) => z.pendingTie || z.pendingScore) && !semifinals.some(isPlayed)
  if (undefinedZone || !zoneMatches.every(isPlayed)) return { kind: "zones", label: "Zonas" }
  return semifinals.every(isPlayed) ? elimination(0, "Final") : elimination(1, "Semifinales")
}

/** Campeones de un Master, uno por categoría con la final cargada. */
export function masterChampions(categories: readonly MmCategory[]): LandingChampion[] {
  return categories.flatMap((category) => {
    const { final } = category.knockout
    const side = championSide(final)
    if (!side) return []
    const [name, opponent] =
      side === "a"
        ? [final.participantALabel, final.participantBLabel]
        : [final.participantBLabel, final.participantALabel]
    const walkover = final.isWalkover || final.status === "walkover"
    // Un W.O. se guarda con un 6-0 6-0 que no se jugó: va solo la marca.
    const sets = walkover ? [] : scoreFromWinnerSide(final.score, side).split(/\s+/).filter(Boolean)
    const opponentId = side === "a" ? final.participantBId : final.participantAId
    const hasOpponent = !!opponentId
    const entrants = category.zones.flatMap((z) => z.participants)
    const linksOf = (shown: string, id: string | undefined) => nameLinks(shown, entrants.find((p) => p.id === id)?.profiles)
    return [
      {
        categorySlug: category.slug,
        categoryText: categoryFullName({ name: category.name, type: category.type === "singles" ? "single" : "dobles" }),
        name,
        links: linksOf(name, final.winnerId),
        final:
          hasOpponent && (walkover || sets.length > 0)
            ? { opponent, opponentLinks: linksOf(opponent, opponentId), sets, ending: walkover ? "W.O." : null }
            : null,
        linkText: "Ver cuadro",
      },
    ]
  })
}

function championSide(final: MmKnockoutMatch): "a" | "b" | null {
  if (!final.winnerId) return null
  if (final.winnerId === final.participantAId) return "a"
  return final.winnerId === final.participantBId ? "b" : null
}
