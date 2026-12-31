// Cronograma del día para la historia de Instagram (H9): qué partidos de un torneo van en
// la imagen de cada día, en qué orden y repartidos en cuántas imágenes. Lógica pura: los
// datos los lee lib/data/circuito/dayStory.ts, las medidas salen de dayStoryLayout.ts y
// dibuja components/admin/circuito/exportDayStory.ts.
//
// Los nombres, también los de un lugar sin definir, el preclasificado, la hora, la sede y
// la ronda salen de los mismos módulos que las páginas públicas.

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
  known: boolean // false: "Por definir", "1.º de la Zona A" o "A confirmar"
}

export interface StoryDay {
  date: string // "AAAA-MM-DD"
  matches: StoryMatch[]
  played: number // ya jugados o con W.O. cargado: no van en la imagen
}

/** Un partido con el día cargado. */
export interface DatedMatch extends StoryMatch {
  date: string
  played: boolean
}

// ── De los datos de una categoría a sus partidos con día ──────

type Shown = { round: string; sides: DrawMatch["sides"] }

function dated(
  { round, sides }: Shown,
  schedule: MatchSchedule,
  { category, venues, played }: { category: string; venues: readonly Venue[] | null; played: boolean },
): DatedMatch[] {
  const when = matchWhen(schedule, venues)
  if (!when) return []
  const side = ({ name, seed, known }: DrawMatch["sides"][number]): StorySide => ({ name, seed, known })
  return [
    {
      date: schedule.date!,
      time: when.time,
      venue: when.venue && { name: when.venue.name, other: when.venue.id !== DEFAULT_VENUE.id },
      category,
      round,
      sides: [side(sides[0]), side(sides[1])],
      played,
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
      const played = !!row.winner_id || !!row.score
      return dated(match, schedule, { category: categoryFullName(category), venues, played })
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
  return all.flatMap((match) =>
    dated(
      shown.get(match.id)!,
      { date: match.scheduledDate ?? null, time: match.scheduledTime ?? null, venueId: match.venueId ?? null },
      { category: name, venues, played: isPlayed(match) },
    ),
  )
}

// ── Días y reparto en imágenes ────────────────────────────────

// Sin hora, al final. "9:00" se completa para que vaya antes de "10:00".
const timeKey = ({ time }: StoryMatch) => time?.padStart(5, "0") ?? "99"

/**
 * Los días que tienen algo por jugar, con sus partidos por hora. Con la misma hora se
 * respeta el orden de `matches`: el de las categorías en la web y, adentro, el del cuadro.
 */
export function storyDays(matches: readonly DatedMatch[]): StoryDay[] {
  const dates = [...new Set(matches.filter((m) => !m.played).map((m) => m.date))].sort()
  return dates.map((date) => {
    const ofDay = matches.filter((m) => m.date === date)
    return {
      date,
      played: ofDay.filter((m) => m.played).length,
      matches: ofDay
        .filter((m) => !m.played)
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
export const defaultStoryDay = (days: readonly StoryDay[], today: string): string | null =>
  (days.find((d) => d.date >= today) ?? days.at(-1))?.date ?? null

// ── Textos ────────────────────────────────────────────────────

/** "Sábado 6 de febrero" */
export function storyDayLabel(date: string): string {
  const { weekday, day, month } = dateParts(date)
  return `${weekday} ${day} de ${month}`
}

/** Cuántos partidos e imágenes salen, y cuántos de ese día quedaron afuera. */
export function storySummary({ matches, played }: StoryDay): string {
  const images = storyPages(matches).length
  const total = `${matches.length === 1 ? "1 partido" : `${matches.length} partidos`} en ${images === 1 ? "1 imagen" : `${images} imágenes`}.`
  if (played === 0) return total
  return `${total} ${played === 1 ? "Quedó afuera 1 que ya se jugó o tiene" : `Quedaron afuera ${played} que ya se jugaron o tienen`} W.O.`
}

/** "cronograma-2027-02-06-argentina-open-2027-1-de-2.jpg" */
export const storyFileName = (editionSlug: string, date: string, page: number, pages: number): string =>
  `cronograma-${date}-${editionSlug}${pages > 1 ? `-${page}-de-${pages}` : ""}.jpg`
