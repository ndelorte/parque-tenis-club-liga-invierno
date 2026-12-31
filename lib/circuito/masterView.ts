// Modelo de las páginas del Final Master y del Mid Master
// (product/circuito-2027-diseno.md, "Final Master"): datos de la primera
// pantalla, clasificados, cuadros y la página de una categoría. Presentación
// pura: las posiciones salen de buildMasterZone (lib/mid-master), los
// clasificados provisorios de la Carrera (masterQualifiers.ts) y los de una
// edición publicada son los inscriptos guardados.

import { dateParts } from "@/lib/dates/dateOnly"
import { PARTNER_TBD_LABEL } from "@/lib/final-master/partner"
import { FINAL_MASTER_CATEGORIES } from "@/lib/final-master/categories"
import { sortZoneMatches } from "@/lib/mid-master/sortZoneMatches"
import type { MmCategory, MmKnockoutMatch, MmMatch, MmParticipant, MmZone } from "@/lib/mid-master/types"
import { nameLinks, type NameLinks } from "@/lib/players/profiles/links"
import type { AnnualRanking } from "./buildAnnualRanking"
import { isCompactCategoryList, mostAdvancedCategories } from "./categoryRound"
import { displayWidthEm, titleLines } from "./displayText"
import { matchStory, renamedSide, toMatch, type DrawMatch, type Participants } from "./drawView"
import type { EditionStatus } from "./editionStatus"
import type { RankedCategory } from "./fixedCategories"
import { matchWhen } from "./matchWhen"
import { pairDisplayName } from "./pairDisplayName"
import { rankingCategorySlug } from "./ranking12Months"
import { buildRaceTable } from "./rankingView"
import { usesRules2027 } from "./season"
import { isPlayed, masterCategoryRound, masterChampions } from "./seasonTournaments"
import { categoryFullName, shownSeed, STATUS_TEXT, type LandingChampion, type LandingRow } from "./tournamentLanding"
import type { Venue } from "./venues"
import type { ZonePage, ZoneView } from "./zoneView"

export interface MasterEdition {
  name: string
  year: number
  status: EditionStatus
}

const fullName = ({ name, type }: Pick<MmCategory, "name" | "type">) =>
  categoryFullName({ name, type: type === "singles" ? "single" : "dobles" })

const entrantsOf = ({ zones }: Pick<MmCategory, "zones">) => zones.flatMap((z) => z.participants)

/** "Campeón", "Campeona" o "Campeones" (dobles): dato de presentación. */
export function masterChampionWord({ name, type }: Pick<MmCategory, "name" | "type">): string {
  if (type === "doubles") return "Campeones"
  return /damas/i.test(name) ? "Campeona" : "Campeón"
}

// Tamaños reales de las zonas: con 7 inscriptos son de 4 y de 3.
function describeZones(category: MmCategory): string {
  const [a, b] = category.zones.map((z) => z.participants.length)
  const unit = category.type === "doubles" ? "parejas" : "jugadores"
  return a === b ? `2 zonas de ${a} ${unit}` : `2 zonas de ${unit} (${a} y ${b})`
}

// ── Clasificados ─────────────────────────────────────────────────────────────

export interface QualifierRow {
  id: string
  position: number | null // null: la base no guardó el orden de entrada
  parts: string[] // un renglón por jugador en dobles
  links?: NameLinks // uno por renglón
  widthEm: number
  longestWordEm: number
  mark: string | null // "Campeón"; "A definir" si empata en el corte
  isChampion: boolean
}

export interface QualifierGroup {
  slug: string
  name: string
  rows: QualifierRow[]
  notes: string[]
}

function qualifierRow(id: string, name: string, over: Pick<QualifierRow, "position" | "mark" | "isChampion" | "links">): QualifierRow {
  const names = name.split("/").map((part) => part.trim())
  const parts = names.map((part, i) => (i < names.length - 1 ? `${part} /` : part))
  return {
    id,
    parts,
    widthEm: Math.max(...parts.map(displayWidthEm)),
    longestWordEm: Math.max(...name.split(/\s+/).map(displayWidthEm)),
    ...over,
  }
}

// Los inscriptos guardados de una edición publicada, por su puesto. Si los
// puestos no son 1, 2, 3… van en el orden de sus zonas y sin número.
function savedQualifiers(category: MmCategory): QualifierGroup {
  const entrants = entrantsOf(category)
  const bySeed = entrants.toSorted((a, b) => (a.seed ?? Infinity) - (b.seed ?? Infinity))
  const ranked = bySeed.every((p, i) => p.seed === i + 1)
  const championId = category.knockout.final.winnerId
  return {
    slug: category.slug,
    name: fullName(category),
    notes: [],
    rows: (ranked ? bySeed : entrants).map((p) => {
      const isChampion = p.id === championId
      return qualifierRow(p.id, p.displayName, {
        position: ranked ? p.seed! : null,
        mark: isChampion ? masterChampionWord(category) : null,
        isChampion,
        links: nameLinks(p.displayName, p.profiles),
      })
    }),
  }
}

/**
 * Categorías de la clasificación provisoria, a partir de las jugadas en el año:
 * desde 2027 van todas (OQ-74); en 2026, solo las 10 de ese Final Master.
 */
export function provisionalCategories(played: readonly RankedCategory[], year: number): RankedCategory[] {
  if (usesRules2027(year)) return [...played]
  const slugs = new Set(FINAL_MASTER_CATEGORIES.map((c) => rankingCategorySlug(c.rankingSlug, year)))
  return played.filter((c) => slugs.has(c.slug))
}

/**
 * Los 8 primeros de la Carrera de hoy, por jugador también en dobles (OQ-64). Con
 * un empate en el corte van todos los empatados, sin dar por clasificado a
 * ninguno: lo define el organizador (OQ-75). El corte por fecha no se calcula: la
 * base no guarda cuándo empieza el Master (OQ-84).
 */
export function provisionalQualifiers(category: RankedCategory, race: AnnualRanking, year: number): QualifierGroup {
  const { rows, cut } = buildRaceTable(race)
  const tied = cut?.tiedPosition ?? null
  return {
    slug: category.slug,
    name: categoryFullName(category),
    rows: rows.slice(0, cut?.afterRow).map((r) =>
      qualifierRow(r.id, r.name, {
        position: r.position,
        mark: r.position === tied ? "A definir" : null,
        isChampion: false,
      }),
    ),
    notes: [
      ...(tied ? [`Empate en el puesto ${tied}: lo define el organizador.`] : []),
      ...(category.type === "dobles" ? ["Cada clasificado elige su pareja."] : []),
      rows.length > 0
        ? `Puestos de hoy en la Carrera ${year}, que suma hasta el último torneo antes del Master. La lista definitiva la publica el organizador.`
        : `Nadie sumó puntos todavía en ${year}.`,
    ],
  }
}

// ── Página de la edición ─────────────────────────────────────────────────────

export interface MasterLanding {
  facts: string[] // "Finalizado, 2026", "Finales: 8 de diciembre de 2026", "10 categorías, 48 jugadores, 32 parejas"
  champions: LandingChampion[]
  qualifiers: QualifierGroup[]
  rows: LandingRow[]
  compact: boolean
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// Solo si todas las finales tienen cargado el mismo día.
function finalsDate(categories: readonly MmCategory[]): string | null {
  const [date, ...others] = new Set(categories.map((c) => c.knockout.final.scheduledDate))
  if (!date || others.length > 0) return null
  const { day, month, year } = dateParts(date)
  return `Finales: ${day} de ${month} de ${year}`
}

export function buildMasterLanding(edition: MasterEdition, categories: readonly MmCategory[]): MasterLanding {
  const prepared = categories.map((category) => ({ category, round: masterCategoryRound(category) }))
  const highlighted = new Set(mostAdvancedCategories(prepared))
  const count = (type: MmCategory["type"]) =>
    categories.filter((c) => c.type === type).reduce((sum, c) => sum + entrantsOf(c).length, 0)
  const [players, pairs] = [count("singles"), count("doubles")]
  const finals = finalsDate(categories)
  const totals = [
    ...(categories.length > 0 ? [plural(categories.length, "categoría", "categorías")] : []),
    ...(players > 0 ? [plural(players, "jugador", "jugadores")] : []),
    ...(pairs > 0 ? [plural(pairs, "pareja", "parejas")] : []),
  ]
  return {
    facts: [
      `${STATUS_TEXT[edition.status]}, ${edition.year}`,
      ...(finals ? [finals] : []),
      ...(totals.length > 0 ? [totals.join(", ")] : []),
    ],
    champions: masterChampions(categories),
    qualifiers: categories.map(savedQualifiers),
    rows: prepared.map((p) => ({
      slug: p.category.slug,
      name: fullName(p.category),
      detail: describeZones(p.category),
      round: p.round,
      highlighted: highlighted.has(p),
      destination: "cuadro",
    })),
    compact: isCompactCategoryList(categories.length),
  }
}

// ── Página de una categoría ──────────────────────────────────────────────────

// En partidos, solo apellidos. El compañero "A confirmar" no es un apellido, y un
// nombre sin "/" no se puede separar: queda como está.
function shownName(name: string, type: MmCategory["type"]): string {
  if (type === "singles" || !name.includes("/")) return name
  return name
    .split("/")
    .map((part) => (part.trim() === PARTNER_TBD_LABEL ? PARTNER_TBD_LABEL : pairDisplayName({ displayName: part })))
    .filter(Boolean)
    .join(" / ")
}

function participantMap(category: MmCategory): Participants {
  const { semifinal1, semifinal2, final } = category.knockout
  const all: MmParticipant[] = [
    // Alguien del cuadro final que no figure en ninguna zona conserva su nombre.
    ...[semifinal1, semifinal2, final].flatMap((m) => [
      ...(m.participantAId ? [{ id: m.participantAId, displayName: m.participantALabel }] : []),
      ...(m.participantBId ? [{ id: m.participantBId, displayName: m.participantBLabel }] : []),
    ]),
    ...entrantsOf(category),
  ]
  return new Map(
    all.map((p) => [
      p.id,
      {
        id: p.id,
        seed: p.seed ?? null,
        player_id: null,
        player_2_id: null,
        display_name: p.displayName,
        profiles: p.profiles,
        shownName: shownName(p.displayName, category.type),
      },
    ]),
  )
}

interface PageData {
  participants: Participants
  venues: readonly Venue[] | null // null: no se pudieron leer
}

function schedule(match: MmMatch | MmKnockoutMatch, venues: PageData["venues"]): DrawMatch["schedule"] {
  if (isPlayed(match)) return null
  const { scheduledDate: date = null, scheduledTime: time = null, venueId = null } = match
  return matchWhen({ date, time, venueId }, venues)
}

function masterMatch(
  match: MmMatch | MmKnockoutMatch,
  { participants, venues }: PageData,
  // Qué dice un lugar todavía vacío: "1.º de la Zona A".
  sources: [string, string] | null = null,
): DrawMatch {
  const ids = [match.participantAId || null, match.participantBId || null]
  const base = toMatch(
    match.id,
    {
      participant_a_id: ids[0],
      participant_b_id: ids[1],
      winner_id: match.winnerId ?? null,
      score: match.score ?? null,
      is_walkover: match.isWalkover === true || match.status === "walkover",
    },
    participants,
    { schedule: schedule(match, venues) },
  )
  const side = (i: 0 | 1) => (ids[i] || !sources ? base.sides[i] : renamedSide(base.sides[i], sources[i]))
  const shown: DrawMatch = { ...base, sides: [side(0), side(1)] }
  return { ...shown, story: matchStory(shown) }
}

// advanced: quiénes ya jugaron una semifinal o la final (si estaban empatados, se
// definió por fuera).
function zoneView(zone: MmZone, participants: Participants, advanced: ReadonlySet<string>): ZoneView {
  const closed = zone.matches.length > 0 && zone.matches.every(isPlayed)
  const advancing = zone.standings.filter((row) => row.advances).length
  const tied = zone.pendingTie ?? []
  const unclear = zone.pendingScore ?? []
  const cut = (): ZoneView["cut"] => {
    if (unclear.length > 0) return null
    if (tied.length === 0) return advancing > 0 ? { after: advancing, label: "Los dos primeros pasan a semifinales" } : null
    if (tied.some((id) => advanced.has(id))) return null
    return { after: zone.standings.findLastIndex((row) => tied.includes(row.participantId)) + 1, label: "Empate, a definir" }
  }
  const undefinedFirst = [...tied, ...unclear].includes(zone.standings[0]?.participantId)
  return {
    name: zone.name,
    leader: zone.standings.length > 0 && !undefinedFirst ? (closed ? "closed" : "open") : null,
    cut: cut(),
    rows: zone.standings.map(({ participantId, position, played, won, lost, setsWon, setsLost }) => {
      const { shownName: name, seed, profiles } = participants.get(participantId)!
      return {
        id: participantId,
        position: unclear.includes(participantId) ? null : position,
        name,
        links: nameLinks(name, profiles),
        seed: shownSeed(seed),
        known: name !== PARTNER_TBD_LABEL,
        longestWordEm: Math.max(...name.split(/\s+/).map(displayWidthEm)),
        played,
        won,
        lost,
        setsWon,
        setsLost,
      }
    }),
  }
}

/** Una semifinal: el primero de una zona contra el segundo de la otra (reglas-mid-master.md). */
function semifinal(match: MmKnockoutMatch, first: MmZone, second: MmZone, data: PageData): DrawMatch {
  const slot = (zone: MmZone, place: 1 | 2, id: string | undefined) => {
    const tied = zone.pendingTie ?? []
    const undefinedPlace = tied.length > 0 && (place === 2 || tied.includes(zone.standings[0].participantId))
    if (!undefinedPlace || isPlayed(match)) return { id, text: `${place}.º de la ${zone.name}` }
    return { id: id && !tied.includes(id) ? id : undefined, text: `Empate en la ${zone.name}, a definir` }
  }
  const [a, b] = [slot(first, 1, match.participantAId), slot(second, 2, match.participantBId)]
  return masterMatch({ ...match, participantAId: a.id, participantBId: b.id }, data, [a.text, b.text])
}

/** La categoría con la misma forma que una por zonas del Circuito mensual. */
export function buildMasterCategoryPage(
  edition: MasterEdition,
  category: MmCategory,
  venues: readonly Venue[] | null,
): ZonePage {
  const round = masterCategoryRound(category)
  const drawn = entrantsOf(category).length > 0
  const { semifinal1, semifinal2, final } = category.knockout
  const participants = participantMap(category)
  const data: PageData = { participants, venues }
  const [champion] = masterChampions([category])
  const [zoneA, zoneB] = category.zones
  const advanced = new Set(
    [semifinal1, semifinal2, final].filter(isPlayed).flatMap((m) => [m.participantAId, m.participantBId].filter((id) => id !== undefined)),
  )
  return {
    title: titleLines(fullName(category)),
    round: round.kind === "not_drawn" ? null : round.label,
    detail: [`${STATUS_TEXT[edition.status]}, ${edition.year}.`, drawn ? describeZones(category) : ""],
    main: !drawn
      ? { kind: "not_drawn" }
      : {
          kind: "zones",
          entrantLabel: category.type === "doubles" ? "Pareja" : /damas/i.test(category.name) ? "Jugadora" : "Jugador",
          zones: category.zones.map((zone) => zoneView(zone, participants, advanced)),
          semifinals: [semifinal(semifinal1, zoneA, zoneB, data), semifinal(semifinal2, zoneB, zoneA, data)],
          final: masterMatch(final, data, ["Ganador de la semifinal 1", "Ganador de la semifinal 2"]),
          champion: { name: champion?.name ?? null, links: champion?.links },
          groups: category.zones
            .filter((zone) => zone.matches.length > 0)
            .map((zone) => ({
              title: zone.name,
              // Primero lo que falta jugar, por fecha.
              matches: sortZoneMatches(zone.matches).map((m) => masterMatch(m, data)),
            })),
        },
  }
}
