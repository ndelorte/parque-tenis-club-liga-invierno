// Modelo de la página de una categoría que se juega por zonas
// (product/circuito-2027-diseno.md, "Zonas"): tablas de posiciones, semifinales,
// final, campeón y partidos, con sus textos. Las reglas salen de sus módulos.
//
// Los torneos de 2026 conservan el desempate con el que se jugaron (season.ts).
// Desde 2027, un primer puesto empatado queda "a definir" y no pasa nadie: el
// motor del panel igual completa la semifinal o la final con el desempate
// anterior (OQ-61), y acá esos lugares no se muestran. Tampoco se muestran si el
// panel cargó como primero a otro que el de la tabla (retiros, OQ-61).

import { calculateZoneStandings } from "./calculateZoneStandings"
import { formatLabel } from "./categoryStatus"
import { displayWidthEm, titleLines } from "./displayText"
import {
  matchStory,
  toMatch,
  type DrawInput,
  type DrawMatch,
  type DrawPage,
  type DrawSide,
  type Participants,
} from "./drawView"
import type { EditionStatus } from "./editionStatus"
import type { FeaturedMatchRow } from "./featuredMatches"
import type { RankedCategory } from "./fixedCategories"
import { CIRCUITO_FORMAT_SPEC } from "./formatSpec"
import { selectDrawRule } from "./generateBracket"
import { normalizeZoneMatches } from "./normalizeZoneMatches"
import { usesRules2027 } from "./season"
import { MONTH_NAMES } from "./seasonCalendar"
import { isToConfirmParticipant } from "./toConfirm"
import { categoryFullName, categoryOutcome, shownSeed, STATUS_TEXT } from "./tournamentLanding"
import { buildZoneTable, type ZoneFirstPlace, type ZoneTable } from "./zoneTable"

export interface ZoneRow {
  id: string
  // null: el orden depende de un marcador que no se puede contar (OQ-60).
  position: number | null
  name: string
  seed: number | null // solo los primeros 8
  known: boolean // false: "A confirmar"
  longestWordEm: number
  played: number
  won: number
  lost: number
  setsWon: number
  setsLost: number
}

export interface ZoneView {
  name: string
  rows: ZoneRow[]
  // Primer renglón destacado; "closed" cuando la zona terminó con un primero.
  leader: "open" | "closed" | null
  // Línea de corte, debajo de los primeros `after` renglones.
  cut: { after: number; label: string } | null
}

export interface ZoneBody {
  kind: "zones"
  entrantLabel: "Jugador" | "Jugadora" | "Pareja"
  zones: ZoneView[] // vacío: importado del que no se sabe qué partido es de zona
  semifinals: DrawMatch[]
  final: DrawMatch | null
  // Lugar del campeón; null si no se sabe cuál es la final.
  champion: { name: string | null } | null
  groups: { title: string | null; matches: DrawMatch[] }[]
}

export interface ZonePage extends Pick<DrawPage, "title" | "round" | "detail"> {
  main: ZoneBody | { kind: "not_drawn" }
}

type Row = FeaturedMatchRow
export interface ZoneInput extends DrawInput {
  matches: readonly Row[]
}

const byPosition = (a: Row, b: Row) => a.round_number - b.round_number || a.position - b.position

function idsOf(rows: readonly Row[]): Set<string> {
  return new Set(rows.flatMap((m) => [m.participant_a_id, m.participant_b_id]).filter((id) => id !== null))
}

// ── Una zona ─────────────────────────────────────────────────────────────────

interface Zone {
  name: string
  rows: Row[]
  ids: Set<string>
  table: Pick<ZoneTable, "rows" | "firstPlace">
}

function buildZone(name: string, rows: Row[], participants: Participants, year: number): Zone {
  const ids = idsOf(rows)
  const members = [...participants.values()].filter((p) => ids.has(p.id))
  const table = buildZoneTable(
    members.map((p) => p.id),
    rows,
  )
  if (usesRules2027(year)) return { name, rows, ids, table }

  // Hasta 2026, el partido entre ellos y la preclasificación definían todos los puestos.
  const results = rows.flatMap((m) =>
    m.winner_id && m.participant_a_id && m.participant_b_id
      ? [
          {
            participantAId: m.participant_a_id,
            participantBId: m.participant_b_id,
            winnerId: m.winner_id,
            score: m.score ?? "",
          },
        ]
      : [],
  )
  const ordered = calculateZoneStandings(
    members.map(({ id, seed }) => ({ id, seed })),
    results,
  ).map(({ id }, i) => ({ ...table.rows.find((r) => r.id === id)!, position: i + 1 }))
  const firstPlace: ZoneFirstPlace =
    table.firstPlace.kind === "in_play" ? table.firstPlace : { kind: "winner", id: ordered[0].id }
  return { name, rows, ids, table: { rows: ordered, firstPlace } }
}

const isUndecided = ({ table }: Zone) => table.firstPlace.kind === "tie" || table.firstPlace.kind === "score_pending"

function toZoneView(
  zone: Zone,
  participants: Participants,
  // goesTo: adónde pasan los dos primeros; null si no hay final. resolved: ya se jugó
  // una semifinal o la final, así que el empate se definió por fuera.
  { goesTo, resolved }: { goesTo: string | null; resolved: boolean },
): ZoneView {
  const { rows, firstPlace } = zone.table
  const pending = new Set(firstPlace.kind === "score_pending" ? firstPlace.ids : [])
  const cut = (): ZoneView["cut"] => {
    if (firstPlace.kind === "tie") return resolved ? null : { after: firstPlace.ids.length, label: "Empate, a definir" }
    if (firstPlace.kind === "score_pending" || !goesTo) return null
    return { after: 2, label: `Los dos primeros pasan a ${goesTo}` }
  }
  return {
    name: zone.name,
    leader: firstPlace.kind === "winner" ? "closed" : firstPlace.kind === "in_play" ? "open" : null,
    cut: cut(),
    rows: rows.map(({ id, position, played, won, lost, setsWon, setsLost }) => {
      const participant = participants.get(id)!
      return {
        id,
        position: pending.has(id) ? null : position,
        name: participant.shownName,
        seed: shownSeed(participant.seed),
        known: !isToConfirmParticipant(participant),
        longestWordEm: Math.max(...participant.shownName.split(/\s+/).map(displayWidthEm)),
        played,
        won,
        lost,
        setsWon,
        setsLost,
      }
    }),
  }
}

// ── Semifinales y final ──────────────────────────────────────────────────────

// De dónde sale quien ocupa un lugar que todavía está vacío.
type Source = { zone: Zone; first: boolean } | { semifinal: number }

const TO_DEFINE = "Por definir"
const undecidedText = (zone: Zone) =>
  zone.table.firstPlace.kind === "tie" ? `Empate en la ${zone.name}, a definir` : TO_DEFINE

function knockoutMatch(
  row: Row,
  sources: readonly (Source | null)[],
  participants: Participants,
  undecided: readonly Zone[], // zonas de las que todavía no pasa nadie
): DrawMatch {
  const resolve = (id: string | null, source: Source | null): { id: string | null; text: string } => {
    const from = id ? undecided.find((z) => z.ids.has(id)) : undefined
    if (from) return { id: null, text: undecidedText(from) }
    if (id || !source) return { id, text: TO_DEFINE }
    if ("semifinal" in source) return { id: null, text: `Ganador de la semifinal ${source.semifinal}` }
    if (undecided.includes(source.zone)) return { id: null, text: undecidedText(source.zone) }
    // El segundo no se completa desde la tabla: un empate en ese puesto no tiene regla (OQ-61).
    if (!source.first) return { id: null, text: `2.º de la ${source.zone.name}` }
    const { firstPlace } = source.zone.table
    return { id: firstPlace.kind === "winner" ? firstPlace.id : null, text: `1.º de la ${source.zone.name}` }
  }
  const slots = [resolve(row.participant_a_id, sources[0] ?? null), resolve(row.participant_b_id, sources[1] ?? null)]
  const match = toMatch(
    row.id,
    { ...row, participant_a_id: slots[0].id, participant_b_id: slots[1].id },
    participants,
    { label: null, isBye: false, fed: false },
  )
  const side = (i: 0 | 1): DrawSide => (slots[i].id ? match.sides[i] : { ...match.sides[i], name: slots[i].text })
  const shown = { ...match, sides: [side(0), side(1)] as DrawMatch["sides"] }
  return { ...shown, story: matchStory(shown) }
}

// ── La página ────────────────────────────────────────────────────────────────

const formatOf = (drawSize: number) => selectDrawRule(drawSize, CIRCUITO_FORMAT_SPEC)?.format

export function buildZonePage(
  edition: { month: number; year: number; status: EditionStatus },
  category: RankedCategory,
  input: ZoneInput,
): ZonePage {
  const { drawSize } = input
  const main = input.matches.filter((m) => m.bracket === "main").toSorted(byPosition)
  const outcome = categoryOutcome({ ...category, ...input }, edition.year)
  const format = formatOf(drawSize) === "groups_then_knockout" ? "Dos zonas, semifinales y final" : formatLabel(drawSize)
  return {
    title: titleLines(categoryFullName(category)),
    round: main.length > 0 ? outcome.round.label : null,
    detail: [
      `${STATUS_TEXT[edition.status]}, ${MONTH_NAMES[edition.month - 1].toLowerCase()} ${edition.year}.`,
      `${format}, ${drawSize} ${category.type === "single" ? "inscriptos" : "parejas"}`,
    ],
    main: main.length > 0 ? buildBody(edition.year, category, input, main, outcome) : { kind: "not_drawn" },
  }
}

function buildBody(
  year: number,
  category: RankedCategory,
  { drawSize, participants: entrants, shownNames }: ZoneInput,
  main: Row[],
  outcome: ReturnType<typeof categoryOutcome>,
): ZoneBody {
  const format = formatOf(drawSize)!
  const hasSemifinals = format === "groups_then_knockout"
  const hasFinal = format !== "round_robin_pure"
  const participants: Participants = new Map(
    entrants.map((p) => [p.id, { ...p, shownName: shownNames[p.id] ?? p.display_name }]),
  )

  // Los importados no numeran zona, semifinal y final como el panel.
  const staged = normalizeZoneMatches(
    format,
    main.map((row) => ({
      bracket: row.bracket,
      round: row.round_number,
      position: row.position,
      zone: row.zone,
      participantAId: row.participant_a_id,
      participantBId: row.participant_b_id,
      winnerId: row.winner_id,
      score: row.score,
      row,
    })),
  )
  // Sin zonas reconstruidas, o con inscriptos que faltan (import a medio
  // cargar), no se sabe qué partido es de zona: van todos juntos.
  const incomplete = hasFinal && outcome.round.kind !== "finished" && idsOf(main).size < drawSize
  const readable = !incomplete && !(hasSemifinals && staged.every((m) => m.zone === null))
  const inRound = (round: number, zone: "A" | "B" | null = null) =>
    readable ? staged.filter((m) => m.round === round && m.zone === zone).map((m) => m.row) : []

  const zones = !readable
    ? []
    : hasSemifinals
      ? (["A", "B"] as const).map((letter) => buildZone(`Zona ${letter}`, inRound(1, letter), participants, year))
      : [buildZone("Zona única", inRound(1), participants, year)]
  const semis = hasSemifinals ? inRound(2) : []

  // La final se muestra aunque su partido todavía no esté cargado.
  const emptyFinal: Row = {
    ...main[0],
    id: "final",
    participant_a_id: null,
    participant_b_id: null,
    winner_id: null,
    score: null,
    is_walkover: false,
    is_retirement: false,
  }
  const finalRow =
    hasFinal && !incomplete
      ? (inRound(hasSemifinals ? 3 : 2)[0] ?? outcome.final ?? (readable ? emptyFinal : null))
      : null

  const resolved = [...semis, finalRow].some((m) => m?.winner_id)
  // El panel carga al primero de cada zona en el lugar A de su semifinal o de la
  // final. Con un retiro puede no ser el de la tabla: el panel cuenta como ganado
  // el set cortado y la tabla de 2027 no (OQ-61).
  const loadedFirst = (i: number) => (hasSemifinals ? semis[i] : finalRow)?.participant_a_id
  const contradictsTable = ({ table: { firstPlace } }: Zone, i: number) => {
    const loaded = loadedFirst(i)
    return usesRules2027(year) && hasFinal && firstPlace.kind === "winner" && !!loaded && loaded !== firstPlace.id
  }
  const undecided = resolved ? [] : zones.filter((zone, i) => isUndecided(zone) || contradictsTable(zone, i))

  // El cruce del panel: el primero de una zona contra el segundo de la otra.
  const from = (zone: number, first: boolean): Source => ({ zone: zones[zone], first })
  const semiSources = semis.length > 0 ? [[from(0, true), from(1, false)], [from(1, true), from(0, false)]] : []
  const finalSources: Source[] = !readable
    ? []
    : hasSemifinals
      ? [{ semifinal: 1 }, { semifinal: 2 }]
      : [from(0, true), from(0, false)]

  const champion = outcome.championId ? (participants.get(outcome.championId)?.display_name ?? null) : null
  const toGroup = (title: string | null, rows: Row[]) => ({
    title,
    matches: rows
      .filter((m) => m.id !== finalRow?.id)
      .map((m) => toMatch(m.id, m, participants, { label: null, isBye: false, fed: false })),
  })
  const goesTo = hasSemifinals ? "semifinales" : hasFinal ? "la final" : null

  return {
    kind: "zones",
    entrantLabel: category.type === "dobles" ? "Pareja" : category.name.includes("Damas") ? "Jugadora" : "Jugador",
    zones: zones.map((zone) => toZoneView(zone, participants, { goesTo, resolved })),
    semifinals: semis.map((row, i) => knockoutMatch(row, semiSources[i] ?? [], participants, undecided)),
    final: finalRow && knockoutMatch(finalRow, finalSources, participants, undecided),
    // En campeones, nombre completo también en dobles.
    champion: finalRow || !hasFinal || champion ? { name: champion } : null,
    groups: readable
      ? zones.map((zone) => toGroup(zones.length > 1 ? zone.name : null, zone.rows))
      : [toGroup(null, main)],
  }
}
