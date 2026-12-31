// Modelo de la landing de un torneo mensual (product/circuito-2027-diseno.md,
// "Landing de torneo", "Temporada" y "Torneo finalizado"): qué se muestra y con
// qué texto. Las reglas (ronda, destacados, orden, resaltado) salen de sus
// módulos y no se repiten acá.

import { classifyMainBracketSections } from "./bracketDisplay"
import { CIRCUITO_CALENDAR_2027 } from "./calendar2027"
import {
  categoryProgress,
  isCompactCategoryList,
  mostAdvancedCategories,
  type CategoryProgress,
  type CategoryRound,
} from "./categoryRound"
import { categoryStatus, formatLabel } from "./categoryStatus"
import type { EditionStatus } from "./editionStatus"
import { selectFeaturedMatches, TOP_SEED_LABEL, type FeaturedMatchRow } from "./featuredMatches"
import { orderRankedCategories, type RankedCategory } from "./fixedCategories"
import { CIRCUITO_FORMAT_SPEC } from "./formatSpec"
import { selectDrawRule } from "./generateBracket"
import { matchEndingMark, winnerSideOf } from "./matchTally"
import { categoryWhen, type MatchWhen } from "./matchWhen"
import { circuitoNavLinks } from "./navigation"
import { openRegistrations, registrationStrip, type RegistrationStrip } from "./openRegistrations"
import { scoreFromWinnerSide } from "./scoreFromWinnerSide"
import { usesRules2027 } from "./season"
import { buildSeasonCalendar, MONTH_NAMES } from "./seasonCalendar"
import { isToConfirmParticipant, type MaybeToConfirm } from "./toConfirm"
import type { Venue } from "./venues"
import { buildZoneTable, decidedPlaces, type ZoneTieChoice } from "./zoneTable"

const TOURNAMENTS_PER_YEAR = CIRCUITO_CALENDAR_2027.filter((t) => t.kind === "monthly").length

export interface LandingEditionInput {
  id: string
  slug: string
  name: string
  month: number
  year: number
  status: EditionStatus
  registration_open?: boolean | null
  registration_closes_on?: string | null
}

export interface LandingCategoryInput extends RankedCategory {
  drawSize: number | null
  participants: readonly (MaybeToConfirm & { id: string; seed: number | null })[]
  shownNames: Record<string, string> // en dobles, solo apellidos
  matches: readonly FeaturedMatchRow[]
  tieChoices: readonly ZoneTieChoice[] // empates de zona que resolvió el organizador
}

export interface LandingSide {
  name: string
  seed: number | null
  known: boolean // false: "Por definir" o "A confirmar"
}

export interface LandingFeatured {
  id: string
  label: string
  sides: [LandingSide, LandingSide]
  isDoubles: boolean
  schedule: MatchWhen | null // null: sin programar
  categoryText: string
  categorySlug: string
  linkText: string
}

export interface LandingChampion {
  categorySlug: string
  categoryText: string
  name: string
  // null si la categoría no tuvo final o su resultado no está cargado.
  final: { opponent: string; sets: string[]; ending: "W.O." | "Ret." | null } | null
  linkText: string
}

export interface LandingRow {
  slug: string
  name: string
  detail: string
  round: CategoryRound
  highlighted: boolean
  destination: "cuadro" | "zonas"
}

export interface TournamentLanding {
  status: EditionStatus
  statusText: string
  facts: string[] // "Torneo 12 de 12", "Diciembre 2026", "5 categorías"
  featured: LandingFeatured[]
  champions: LandingChampion[]
  rows: LandingRow[]
  compact: boolean
  summary: string
}

export const STATUS_TEXT: Record<EditionStatus, string> = {
  active: "En juego",
  finished: "Finalizado",
  upcoming: "Por jugarse",
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function joinList(parts: string[]): string {
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} y ${parts[parts.length - 1]}`
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

// "Caballeros Segunda" → "Single Caballeros Segunda". Las de mixto ya se llaman
// "Doble Mixto …".
export function categoryFullName({ name, type }: Pick<RankedCategory, "name" | "type">): string {
  if (type === "single") return /^singles?\b/i.test(name) ? name : `Single ${name}`
  return /^dobles?\b/i.test(name) ? name : `Doble ${name}`
}

// Número de preclasificado que se muestra: solo los primeros 8.
export function shownSeed(seed: number | null): number | null {
  return seed !== null && seed >= 1 && seed <= CIRCUITO_FORMAT_SPEC.seededCount ? seed : null
}

const formatOf = (drawSize: number | null) =>
  (drawSize ? selectDrawRule(drawSize, CIRCUITO_FORMAT_SPEC)?.format : null) ?? null

const isElimination = (c: LandingCategoryInput) => formatOf(c.drawSize) === "single_elimination"

interface Prepared {
  category: LandingCategoryInput
  progress: CategoryProgress<FeaturedMatchRow>
  round: CategoryRound
}

// En los torneos de 2026 los importados pueden no traer las zonas completas: si
// con el criterio de esas pantallas la categoría ya tiene campeón, terminó. En
// eliminación no se usa, porque toma la última ronda cargada por la final.
function legacyChampionId(category: LandingCategoryInput, year: number): string | null {
  if (usesRules2027(year) || !category.drawSize || isElimination(category)) return null
  const byId = Object.fromEntries(category.participants.map((p) => [p.id, { name: p.id, seed: p.seed }]))
  const status = categoryStatus(category.drawSize, [...category.matches], byId)
  return status.kind === "finished" && byId[status.champion] ? status.champion : null
}

function prepare(category: LandingCategoryInput, year: number): Prepared {
  const { drawSize, matches, tieChoices } = category
  const progress = categoryProgress({ year, drawSize, matches, tieChoices })
  const finished = progress.round.kind === "finished" || legacyChampionId(category, year) !== null
  return { category, progress, round: finished ? { kind: "finished", label: "Finalizado" } : progress.round }
}

function playedFinal({ category, progress }: Prepared, year: number): FeaturedMatchRow | null {
  const staged = progress.matches.find((s) => s.round.kind === "elimination" && s.round.roundsToFinal === 0)?.match
  if (staged) return staged.winner_id ? staged : null
  if (legacyChampionId(category, year) === null || formatOf(category.drawSize) === "round_robin_pure") return null
  const main = category.matches.filter((m) => m.bracket === "main")
  const sections = classifyMainBracketSections(main.map((m) => ({ ...m, status: m.winner_id ? "played" : "pending" })))
  const id = sections.find((s) => s.label === "Final")?.matches[0]?.id
  return main.find((m) => m.id === id && m.winner_id) ?? null
}

function championId(prepared: Prepared, final: FeaturedMatchRow | null, year: number): string | null {
  if (prepared.round.kind !== "finished") return null
  if (final) return final.winner_id
  if (formatOf(prepared.category.drawSize) === "round_robin_pure" && usesRules2027(year)) {
    const main = prepared.category.matches.filter((m) => m.bracket === "main")
    const ids = [...new Set(main.flatMap((m) => [m.participant_a_id, m.participant_b_id]))].filter((id) => id !== null)
    return decidedPlaces(buildZoneTable(ids, main, { year, tieChoices: prepared.category.tieChoices }))[0]
  }
  return legacyChampionId(prepared.category, year)
}

// Ronda, final jugada y campeón de una categoría, para que su página diga lo
// mismo que la landing.
export function categoryOutcome(
  category: LandingCategoryInput,
  year: number,
): { round: CategoryRound; final: FeaturedMatchRow | null; championId: string | null } {
  const prepared = prepare(category, year)
  const final = playedFinal(prepared, year)
  return { round: prepared.round, final, championId: championId(prepared, final, year) }
}

function toChampion(prepared: Prepared, year: number): LandingChampion | null {
  const { category } = prepared
  const final = playedFinal(prepared, year)
  const id = championId(prepared, final, year)
  // En campeones, nombre completo también en dobles.
  const nameOf = (participantId: string | null) => category.participants.find((p) => p.id === participantId)?.display_name
  const name = nameOf(id)
  if (!name) return null
  return {
    categorySlug: category.slug,
    categoryText: categoryFullName(category),
    name,
    final: final && finalResult(final, nameOf),
    linkText: isElimination(category) ? "Ver cuadro" : "Ver zonas",
  }
}

function finalResult(
  final: FeaturedMatchRow,
  nameOf: (id: string | null) => string | undefined,
): LandingChampion["final"] {
  const winner = winnerSideOf(final)
  const opponent = nameOf(winner === "A" ? final.participant_b_id : final.participant_a_id)
  if (!winner || !opponent) return null
  const ending = matchEndingMark(final)?.label ?? null
  // Un W.O. se guarda con un 6-0 6-0 que no se jugó: va solo la marca.
  const score = ending === "W.O." ? "" : scoreFromWinnerSide(final.score, winner === "A" ? "a" : "b")
  const sets = score.split(/\s+/).filter(Boolean)
  return sets.length > 0 || ending ? { opponent, sets, ending } : null
}

function toSide(category: LandingCategoryInput, id: string | null): LandingSide {
  const participant = category.participants.find((p) => p.id === id)
  if (!participant) return { name: "Por definir", seed: null, known: false }
  return {
    name: category.shownNames[participant.id] ?? participant.display_name,
    seed: shownSeed(participant.seed),
    known: !isToConfirmParticipant(participant),
  }
}

function toFeatured(
  categories: readonly LandingCategoryInput[],
  year: number,
  venues: readonly Venue[] | null,
): LandingFeatured[] {
  return selectFeaturedMatches(categories, year).map(({ category, match, round, label }) => ({
    id: match.id,
    label,
    sides: [toSide(category, match.participant_a_id), toSide(category, match.participant_b_id)],
    isDoubles: category.type === "dobles",
    schedule: categoryWhen(category.matches, venues).get(match.id) ?? null,
    // Con "Primer preclasificado" en la bandera, la ronda del partido va acá.
    categoryText: categoryFullName(category) + (label === TOP_SEED_LABEL ? `, ${lowerFirst(round.label)}` : ""),
    categorySlug: category.slug,
    linkText: isElimination(category) ? formatLabel(category.drawSize!) : "Ver zonas",
  }))
}

// "4 categorías en semifinales, 3 en cuartos y 3 en zonas", de la ronda más
// avanzada a la menos avanzada.
function roundCounts(rounds: readonly CategoryRound[]): string {
  const rank = (r: CategoryRound) =>
    r.kind === "elimination" ? r.roundsToFinal : r.kind === "zones" ? 100 : r.kind === "not_drawn" ? 101 : 102
  const text = (r: CategoryRound, n: number) => {
    if (r.kind === "finished") return n === 1 ? "finalizada" : "finalizadas"
    if (r.kind === "not_drawn") return "sin sortear"
    if (r.kind === "elimination" && r.roundsToFinal === 0) return "en la final"
    return `en ${lowerFirst(r.label).replace(/ de final$/, "")}`
  }
  const groups = new Map<number, { round: CategoryRound; count: number }>()
  for (const round of rounds) {
    const group = groups.get(rank(round)) ?? { round, count: 0 }
    group.count++
    groups.set(rank(round), group)
  }
  const parts = [...groups.entries()].sort(([a], [b]) => a - b).map(([, { round, count }], i) =>
    `${i === 0 ? plural(count, "categoría", "categorías") : count} ${text(round, count)}`,
  )
  return joinList(parts)
}

function landingStatus(
  edition: LandingEditionInput,
  prepared: readonly Prepared[],
  hasMatches: boolean,
): EditionStatus {
  const drawn = prepared.filter((p) => p.category.matches.length > 0)
  if (drawn.length > 0 && drawn.every((p) => p.round.kind === "finished")) return "finished"
  // El estado guardado puede ser el del calendario: desde 2027 una zona con
  // "Empate, a definir" todavía no terminó.
  if (usesRules2027(edition.year) && drawn.length > 0 && edition.status === "finished") return "active"
  // Sin ningún partido, "active" es solo el valor por fecha con el que se creó la
  // edición en su propio mes (statusForMonth): todavía no se sorteó nada.
  if (!hasMatches && edition.status === "active") return "upcoming"
  return edition.status
}

// Como deriveEditionStatus: cuenta cualquier categoría con cuadro, tenga o no un
// formato válido.
const hasAnyMatch = (categories: readonly Pick<LandingCategoryInput, "drawSize" | "matches">[]) =>
  categories.some((c) => c.drawSize && c.matches.length > 0)

// Solo las que se juegan este mes: con un formato válido (4 inscriptos o más).
const isPlayedThisMonth = (c: Pick<LandingCategoryInput, "drawSize">) => formatOf(c.drawSize) !== null

/**
 * El mismo estado que muestra la landing, sin leer los inscriptos. Para una
 * edición "finished", solo desde 2027: antes, si una categoría terminó puede
 * depender de ellos.
 */
export function landingEditionStatus(
  edition: LandingEditionInput,
  categories: readonly Pick<LandingCategoryInput, "drawSize" | "matches" | "tieChoices">[],
): EditionStatus {
  const prepared = categories
    .filter(isPlayedThisMonth)
    .map((c) => prepare({ ...c, name: "", slug: "", type: "single", participants: [], shownNames: {} }, edition.year))
  return landingStatus(edition, prepared, hasAnyMatch(categories))
}

/** "Torneo 2 de 12": hay un torneo mensual por mes. */
export const tournamentOfYear = ({ month }: { month: number }) => `Torneo ${month} de ${TOURNAMENTS_PER_YEAR}`

export function buildTournamentLanding(
  edition: LandingEditionInput,
  categories: readonly LandingCategoryInput[],
  // null: no se pudieron leer, o no hacen falta porque solo se miran los campeones.
  venues: readonly Venue[] | null = null,
): TournamentLanding {
  const { year } = edition
  const listed = orderRankedCategories(categories.filter(isPlayedThisMonth), year)
  const prepared = listed.map((c) => prepare(c, year))
  const status = landingStatus(edition, prepared, hasAnyMatch(categories))
  const highlighted = new Set(mostAdvancedCategories(prepared))
  const compact = isCompactCategoryList(listed.length)

  const allFinished = prepared.length > 0 && prepared.every((p) => p.round.kind === "finished")
  const summary = allFinished
    ? `${edition.name} ${year}: ${prepared.length === 1 ? "la única categoría, finalizada" : `las ${prepared.length} categorías, finalizadas`}.`
    : compact
      ? `${edition.name}: ${roundCounts(prepared.map((p) => p.round))}.`
      : `${edition.name}: en qué ronda está cada categoría.`

  return {
    status,
    statusText: STATUS_TEXT[status],
    facts: [
      tournamentOfYear(edition),
      `${MONTH_NAMES[edition.month - 1]} ${year}`,
      ...(listed.length > 0 ? [plural(listed.length, "categoría", "categorías")] : []),
    ],
    featured: status === "finished" ? [] : toFeatured(listed, year, venues),
    champions: status === "finished" ? prepared.map((p) => toChampion(p, year)).filter((c) => c !== null) : [],
    rows: prepared.map((p) => ({
      slug: p.category.slug,
      name: categoryFullName(p.category),
      detail: `${formatLabel(p.category.drawSize!)}, ${p.category.drawSize} ${p.category.type === "single" ? "inscriptos" : "parejas"}`,
      round: p.round,
      highlighted: highlighted.has(p),
      destination: isElimination(p.category) ? "cuadro" : "zonas",
    })),
    compact,
    summary,
  }
}

// ── Franja de inscripción ────────────────────────────────────────────────────

// Con el torneo en juego, el próximo que tenga la inscripción abierta. Si hay
// más de uno anuncia el más cercano, y el botón lleva a la página con todos (I9).
export function openRegistration(
  viewed: Pick<LandingEditionInput, "id">,
  status: EditionStatus,
  editions: readonly LandingEditionInput[],
): RegistrationStrip | null {
  if (status !== "active") return null
  const open = openRegistrations(editions)
  return registrationStrip(open.filter((e) => e.id !== viewed.id), open)
}

// ── Temporada ────────────────────────────────────────────────────────────────

export interface SeasonEntry {
  month: number
  monthName: string
  isGrandSlam: boolean
  name: string | null // null: mes sin torneo cargado ni calendario que lo diga
  slug: string | null
  status: EditionStatus | null // null: sin edición cargada
  isNext?: boolean // sin torneo en juego, el próximo: se resalta en su lugar
}

// Los 12 torneos del año. El nombre sale de la edición cargada; si falta, del
// calendario de la temporada (hoy solo existe el de 2027).
export function buildSeasonLine(editions: readonly LandingEditionInput[], year: number): SeasonEntry[] {
  const planned = new Map(
    year === 2027 ? CIRCUITO_CALENDAR_2027.filter((t) => t.kind === "monthly").map((t) => [t.month, t.name]) : [],
  )
  return buildSeasonCalendar([...editions], year, 0).map(({ month, monthName, isGrandSlam, edition }) => ({
    month,
    monthName,
    isGrandSlam,
    name: edition?.name ?? planned.get(month) ?? null,
    slug: edition?.slug ?? null,
    status: edition?.status ?? null,
  }))
}

// "Los 12 de la temporada 2026: 11 finalizados y Belgrado Open en juego."
export function seasonSummary(season: readonly SeasonEntry[], year: number): string {
  const named = season.filter((e) => e.name !== null)
  const finished = named.filter((e) => e.status === "finished").length
  const active = named.filter((e) => e.status === "active").map((e) => `${e.name} en juego`)
  const pending = named.length - finished - active.length
  const subject = named.length === TOURNAMENTS_PER_YEAR ? `Los ${named.length} de la temporada ${year}` : `Temporada ${year}`
  const parts = [
    ...(finished > 0 ? [plural(finished, "finalizado", "finalizados")] : []),
    ...active,
    ...(pending > 0 ? [`${pending} por jugarse`] : []),
  ]
  return parts.length > 0 ? `${subject}: ${joinList(parts)}.` : `${subject}.`
}

// ── Textos del ranking ───────────────────────────────────────────────────────

// Hasta 2026 el ranking anual clasifica al Final Master. Desde 2027, la Carrera
// (D43), que es la otra pestaña de la página del ranking.
export function rankingAccessText(categoryCount: number, year: number): string | null {
  if (categoryCount === 0) return null
  const count = `${plural(categoryCount, "categoría", "categorías")}.`
  return usesRules2027(year)
    ? `${count} Los 8 primeros de la Carrera de cada una juegan el Final Master.`
    : `${count} Los 8 mejores de cada una juegan el Final Master.`
}

export function aboutText(year: number): string {
  const ranking = usesRules2027(year) ? "ranking" : "ranking anual"
  return `Un torneo por categoría cada mes, con el nombre de un torneo del circuito profesional. Los puntos suman al ${ranking} y los 8 mejores de cada categoría juegan el Final Master.`
}

// Accesos de "Qué es el Circuito": los mismos destinos que el menú.
export function aboutLinks(input: {
  midMasterSlug: string | null
  finalMaster: { slug: string; year: number; status: EditionStatus } | null
}): { label: string; href: string }[] {
  const published = input.finalMaster && input.finalMaster.status !== "upcoming" ? input.finalMaster : null
  return circuitoNavLinks({ pathname: "", midMasterSlug: input.midMasterSlug, finalMasterSlug: published?.slug ?? null })
    .filter(({ label }) => label === "Final Master" || label === "Mid Master")
    .map(({ label, href }) => ({
      label: label === "Final Master" && published?.status === "finished" ? `Campeones del Final Master ${published.year}` : label,
      href,
    }))
}
