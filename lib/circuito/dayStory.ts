// Cronograma del día para la historia de Instagram (H9): qué partidos de un torneo van en
// la imagen de cada día, en qué orden y repartidos en cuántas imágenes. Lógica pura: los
// datos los lee lib/data/circuito/dayStory.ts, las medidas salen de dayStoryLayout.ts y
// dibuja components/admin/circuito/exportDayStory.ts.
//
// Salen solo los partidos confirmados: con los dos jugadores, o las dos parejas completas
// (Nico, 2026-12-31). Los nombres, el preclasificado, la hora, la sede y la ronda salen de los
// mismos módulos que las páginas públicas.

import { dateParts } from "@/lib/dates/dateOnly"
import type { MmCategory, MmKnockoutMatch, MmMatch } from "@/lib/mid-master/types"
import { eliminationProgress, type CategoryMatchRow } from "./categoryRound"
import { matchRoundName, toMatch, type DrawMatch, type Participants } from "./drawView"
import type { RankedCategory } from "./fixedCategories"
import { CIRCUITO_FORMAT_SPEC } from "./formatSpec"
import { selectDrawRule } from "./generateBracket"
import { buildMasterCategoryPage, type MasterEdition } from "./masterView"
import type { MatchSchedule } from "./matchSchedule"
import { matchWhen } from "./matchWhen"
import { shownSchedule } from "./scheduleEditor"
import { isPlayed } from "./seasonTournaments"
import { categoryFullName } from "./tournamentLanding"
import { TO_CONFIRM_NAME } from "./toConfirm"
import { DEFAULT_VENUE, type Venue } from "./venues"
import { buildZonePage, type ZoneBody, type ZoneInput } from "./zoneView"

/** Un partido tal como va en la imagen. Es todo lo que llega al navegador: ningún otro dato de la persona (X1). */
export interface StoryMatch {
  time: string | null // "9:00"; null: con día y sin hora
  venue: { name: string; other: boolean } | null // null: no se sabe la sede
  category: string // "Single Caballeros Segunda"
  round: string // "Cuartos", "Zona A", "Repechaje, semifinal"
  sides: [StorySide, StorySide]
}

export interface StorySide {
  name: string
  seed: number | null
}

/**
 * Por qué un partido por jugar no sale: no se sabe quién ocupa un lugar ("Por definir", "1.º de
 * la Zona A"), o está reservado para alguien "A confirmar" o para una pareja sin compañero.
 */
export type Unconfirmed = "open_slot" | "to_confirm"

export interface StoryDay {
  date: string // "AAAA-MM-DD"
  matches: StoryMatch[] // confirmados y por jugar, ordenados
  // Los del mismo día que quedaron afuera.
  played: number // ya jugados o con W.O.
  unconfirmed: Record<Unconfirmed, number>
}

/** Un partido con el día cargado. */
export interface DatedMatch extends StoryMatch {
  date: string
  played: boolean
  unconfirmed: Unconfirmed | null
}

// ── De los datos de una categoría a sus partidos con día ──────

type Shown = { round: string; sides: DrawMatch["sides"] }

// Una pareja sin compañero es "Apellido Nombre" o "Apellido Nombre / A confirmar". Va por el
// nombre y no por las fichas: los importados de Challonge no las tienen y son personas reales.
function isCompletePair(name: string): boolean {
  const people = name.split("/").map((part) => part.trim())
  return people.length > 1 && people.every((part) => part && part !== TO_CONFIRM_NAME)
}

/** `fullNames`: el nombre guardado de cada lado, si puede decir algo que el que se muestra no. */
function unconfirmedReason(
  sides: DrawMatch["sides"],
  isDoubles: boolean,
  fullNames: readonly (string | undefined)[] = [],
): Unconfirmed | null {
  const reasons = sides.map(({ name, known }, i): Unconfirmed | null => {
    if (!known) return name === TO_CONFIRM_NAME ? "to_confirm" : "open_slot"
    return isDoubles && !isCompletePair(fullNames[i] ?? name) ? "to_confirm" : null
  })
  return reasons.find((r) => r === "open_slot") ?? reasons.find((r) => r !== null) ?? null
}

function dated(
  { round, sides }: Shown,
  schedule: MatchSchedule,
  over: Pick<DatedMatch, "category" | "played" | "unconfirmed">,
  venues: readonly Venue[] | null,
): DatedMatch[] {
  const when = matchWhen(schedule, venues)
  if (!when) return []
  const side = ({ name, seed }: DrawMatch["sides"][number]): StorySide => ({ name, seed })
  return [
    {
      date: schedule.date!,
      time: when.time,
      venue: when.venue && { name: when.venue.name, other: when.venue.id !== DEFAULT_VENUE.id },
      round,
      sides: [side(sides[0]), side(sides[1])],
      ...over,
    },
  ]
}

/** Cada partido de una categoría por zonas, como lo muestra su página. */
function zoneMatches({ zones, semifinals, final, groups }: ZoneBody): Map<string, Shown> {
  const shown = new Map<string, Shown>()
  const add = (round: string, matches: readonly DrawMatch[]) =>
    matches.forEach(({ id, sides }) => shown.set(id, { round, sides }))
  // Una zona sola no lleva título en sus partidos. Sin zonas a la vista es un importado
  // del que no se sabe qué partido es de zona.
  for (const { title, matches } of groups) add(title ?? zones[0]?.name ?? "Zonas", matches)
  add(matchRoundName(1), semifinals)
  if (final) add(matchRoundName(0), [final])
  return shown
}

function eliminationMatches(rows: readonly CategoryMatchRow[], participants: Participants): Map<string, Shown> {
  return new Map(
    eliminationProgress(rows).matches.map(({ match, round }) => {
      const name = round.kind === "elimination" ? matchRoundName(round.roundsToFinal, round.label) : round.label
      return [match.id, { round: name, sides: toMatch(match.id, match, participants, {}).sides }]
    }),
  )
}

/** Los partidos con día de una categoría de un torneo mensual, en el orden del cuadro. */
export function monthlyDatedMatches(
  edition: Parameters<typeof buildZonePage>[0],
  category: RankedCategory,
  input: ZoneInput,
): DatedMatch[] {
  const { matches, participants, shownNames, venues } = input
  const byId: Participants = new Map(participants.map((p) => [p.id, { ...p, shownName: shownNames[p.id] ?? p.display_name }]))
  const main = matches.filter((m) => m.bracket === "main")
  const repechaje = matches.filter((m) => m.bracket === "repechaje")

  const byZones = selectDrawRule(input.drawSize, CIRCUITO_FORMAT_SPEC)?.format !== "single_elimination"
  const zones = byZones ? buildZonePage(edition, category, input).main : null
  const shown = new Map<string, Shown>([
    ...(zones?.kind === "zones" ? zoneMatches(zones) : eliminationMatches(main, byId)),
    ...[...eliminationMatches(repechaje, byId)].map(([id, match]): [string, Shown] => [
      id,
      { ...match, round: `Repechaje, ${match.round.toLowerCase()}` },
    ]),
  ])
  return [...main, ...repechaje]
    .sort(
      (a, b) =>
        a.bracket.localeCompare(b.bracket) || // "main" antes que "repechaje"
        a.round_number - b.round_number ||
        (a.zone ?? "").localeCompare(b.zone ?? "") ||
        a.position - b.position,
    )
    .flatMap((row) => {
      const schedule = shownSchedule(row, matches) // null: pase libre
      const match = shown.get(row.id) // falta si la página tampoco lo pudo ubicar
      if (!schedule || !match) return []
      // Con las dos fichas, el nombre corto ya tiene los dos apellidos.
      const fullNames = [row.participant_a_id, row.participant_b_id].map((id) => {
        const entrant = id ? byId.get(id) : undefined
        return entrant?.player_id && entrant.player_2_id ? undefined : entrant?.display_name
      })
      return dated(
        match,
        schedule,
        {
          category: categoryFullName(category),
          played: !!row.winner_id || !!row.score,
          unconfirmed: unconfirmedReason(match.sides, category.type === "dobles", fullNames),
        },
        venues,
      )
    })
}

/** Lo mismo en una categoría del Mid Master o del Final Master. */
export function masterDatedMatches(
  edition: MasterEdition,
  category: MmCategory,
  venues: readonly Venue[] | null,
): DatedMatch[] {
  const { main } = buildMasterCategoryPage(edition, category, venues)
  if (main.kind === "not_drawn") return []
  const shown = zoneMatches(main)
  const { semifinal1, semifinal2, final } = category.knockout
  const name = categoryFullName({ name: category.name, type: category.type === "singles" ? "single" : "dobles" })
  const all: (MmMatch | MmKnockoutMatch)[] = [...category.zones.flatMap((z) => z.matches), semifinal1, semifinal2, final]
  return all.flatMap((match) => {
    const page = shown.get(match.id)!
    return dated(
      page,
      { date: match.scheduledDate ?? null, time: match.scheduledTime ?? null, venueId: match.venueId ?? null },
      { category: name, played: isPlayed(match), unconfirmed: unconfirmedReason(page.sides, category.type === "doubles") },
      venues,
    )
  })
}

// ── Días y reparto en imágenes ────────────────────────────────

// Sin hora, al final. "9:00" se completa para que vaya antes de "10:00".
const timeKey = ({ time }: StoryMatch) => time?.padStart(5, "0") ?? "99"

/**
 * Los días con partidos por jugar, con los confirmados por hora. Con la misma hora se respeta
 * el orden de `matches`: el de las categorías en la web y, adentro, el del cuadro. Un día sin
 * ninguno confirmado viene con la lista vacía: no se ofrece, solo se explica.
 */
export function storyDays(matches: readonly DatedMatch[]): StoryDay[] {
  const dates = [...new Set(matches.filter((m) => !m.played).map((m) => m.date))].sort()
  return dates.map((date) => {
    const ofDay = matches.filter((m) => m.date === date)
    const pending = ofDay.filter((m) => !m.played)
    const left = (reason: Unconfirmed) => pending.filter((m) => m.unconfirmed === reason).length
    return {
      date,
      played: ofDay.length - pending.length,
      unconfirmed: { open_slot: left("open_slot"), to_confirm: left("to_confirm") },
      matches: pending
        .filter((m) => !m.unconfirmed)
        .map(({ time, venue, category, round, sides }) => ({ time, venue, category, round, sides }))
        .sort((a, b) => timeKey(a).localeCompare(timeKey(b))),
    }
  })
}

export const MATCHES_PER_STORY = 8

/** Reparto parejo: 13 partidos son 7 + 6, no 8 + 5. */
export function storyPages<T>(matches: readonly T[]): T[][] {
  const pages = Math.ceil(matches.length / MATCHES_PER_STORY)
  const start = (page: number) => Math.ceil((page * matches.length) / pages)
  return Array.from({ length: pages }, (_, page) => matches.slice(start(page), start(page + 1)))
}

/** El día que se ofrece primero: hoy o el próximo; si ya pasaron todos, el último. */
export function defaultStoryDay(days: readonly StoryDay[], today: string): string | null {
  const offered = days.filter((d) => d.matches.length > 0)
  return (offered.find((d) => d.date >= today) ?? offered.at(-1))?.date ?? null
}

// ── Textos ────────────────────────────────────────────────────

/** "Sábado 6 de febrero" */
export function storyDayLabel(date: string): string {
  const { weekday, day, month } = dateParts(date)
  return `${weekday} ${day} de ${month}`
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "sin confirmar: 3 (2 con un rival sin definir y 1 con alguien «A confirmar» o una pareja incompleta)"; null si no hay. */
export function unconfirmedText(days: readonly Pick<StoryDay, "unconfirmed">[]): string | null {
  const total = (reason: Unconfirmed) => days.reduce((sum, d) => sum + d.unconfirmed[reason], 0)
  const [openSlot, toConfirm] = [total("open_slot"), total("to_confirm")]
  if (openSlot + toConfirm === 0) return null
  const reasons = [
    ...(openSlot ? [`${openSlot} con un rival sin definir`] : []),
    ...(toConfirm ? [`${toConfirm} con alguien «A confirmar» o una pareja incompleta`] : []),
  ]
  return `sin confirmar: ${openSlot + toConfirm} (${reasons.join(" y ")})`
}

/** Cuántos partidos e imágenes salen, y cuántos de ese día quedaron afuera y por qué. */
export function storySummary(day: StoryDay): string[] {
  const { matches, played } = day
  const unconfirmed = unconfirmedText([day])
  return [
    `${count(matches.length, "partido", "partidos")} en ${count(storyPages(matches).length, "imagen", "imágenes")}.`,
    ...(played ? [`No salen, ya jugados o con W.O.: ${played}.`] : []),
    ...(unconfirmed ? [`No salen, ${unconfirmed}.`] : []),
  ]
}

/** "cronograma-2027-02-06-argentina-open-2027-1-de-2.jpg" */
export const storyFileName = (editionSlug: string, date: string, page: number, pages: number): string =>
  `cronograma-${date}-${editionSlug}${pages > 1 ? `-${page}-de-${pages}` : ""}.jpg`
