// Modelo de la página de una categoría que se juega por zonas
// (product/circuito-2027-diseno.md, "Zonas"): tablas de posiciones, semifinales,
// final, campeón y partidos, con sus textos. Las reglas salen de sus módulos.
//
// Los torneos de 2026 conservan el desempate con el que se jugaron (season.ts).
// Desde 2027 las posiciones salen de buildZoneTable, igual que el avance del cuadro:
// un primero o un segundo empatado queda "a definir" hasta que lo carga el organizador,
// y los lugares de semifinal o final que salen de ese puesto no muestran a nadie.

import { nameLinks, type NameLinks } from "@/lib/players/profiles/links"
import { calculateZoneStandings } from "./calculateZoneStandings"
import { formatLabel } from "./categoryStatus"
import { displayWidthEm, titleLines } from "./displayText"
import {
  matchStory,
  renamedSide,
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
import { categoryWhen, type WhenByMatch } from "./matchWhen"
import { normalizeZoneMatches } from "./normalizeZoneMatches"
import { usesRules2027 } from "./season"
import { MONTH_NAMES } from "./seasonCalendar"
import { isToConfirmParticipant } from "./toConfirm"
import { categoryFullName, categoryOutcome, shownSeed, STATUS_TEXT } from "./tournamentLanding"
import { buildZoneTable, entryOrder, type ZonePlace, type ZoneRules, type ZoneTable, type ZoneTieChoice } from "./zoneTable"

export interface ZoneRow {
  id: string
  // null: el orden depende de un marcador que no se puede contar.
  position: number | null
  name: string
  links?: NameLinks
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
  champion: { name: string | null; links?: NameLinks } | null
  groups: { title: string | null; matches: DrawMatch[] }[]
}

export interface ZonePage extends Pick<DrawPage, "title" | "round" | "detail"> {
  main: ZoneBody | { kind: "not_drawn" }
}

type Row = FeaturedMatchRow
export interface ZoneInput extends DrawInput {
  matches: readonly Row[]
  tieChoices: readonly ZoneTieChoice[]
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
  table: Pick<ZoneTable, "rows" | "firstPlace" | "secondPlace">
}

function buildZone(name: string, rows: Row[], participants: Participants, rules: ZoneRules): Zone {
  const ids = idsOf(rows)
  const members = [...participants.values()].filter((p) => ids.has(p.id))
  const table = buildZoneTable(entryOrder(members), rows, rules)
  if (usesRules2027(rules.year)) return { name, rows, ids, table }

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
  const place = (index: number): ZonePlace =>
    table.firstPlace.kind === "in_play" ? table.firstPlace : { kind: "winner", id: ordered[index].id }
  return { name, rows, ids, table: { rows: ordered, firstPlace: place(0), secondPlace: place(1) } }
}

function toZoneView(
  zone: Zone,
  participants: Participants,
  // goesTo: adónde pasan los dos primeros; null si no hay final. advanced: quiénes ya
  // jugaron una semifinal o la final (si estaban empatados, se definió por fuera).
  { goesTo, advanced }: { goesTo: string | null; advanced: ReadonlySet<string> },
): ZoneView {
  const { rows, firstPlace, secondPlace } = zone.table
  const pending = new Set([firstPlace, secondPlace].flatMap((p) => (p.kind === "score_pending" ? p.ids : [])))
  const cut = (): ZoneView["cut"] => {
    const tie = [firstPlace, secondPlace].find((p) => p.kind === "tie")
    if (tie) {
      if (tie.ids.some((id) => advanced.has(id))) return null
      return { after: rows.findLastIndex((r) => tie.ids.includes(r.id)) + 1, label: "Empate, a definir" }
    }
    if (pending.size > 0 || !goesTo) return null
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
        links: nameLinks(participant.shownName, participant.profiles),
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
function knockoutMatch(
  row: Row,
  sources: readonly (Source | null)[],
  participants: Participants,
  { rules2027, advanced, when }: { rules2027: boolean; advanced: ReadonlySet<string>; when: WhenByMatch },
): DrawMatch {
  const resolve = (id: string | null, source: Source | null): { id: string | null; text: string } => {
    if (!source) return { id, text: TO_DEFINE }
    if ("semifinal" in source) return { id, text: `Ganador de la semifinal ${source.semifinal}` }
    const { zone, first } = source
    const place = first ? zone.table.firstPlace : zone.table.secondPlace
    const text = `${first ? 1 : 2}.º de la ${zone.name}`
    if (!rules2027) return { id: id ?? (first && place.kind === "winner" ? place.id : null), text }
    // Un lugar ya cargado vale si coincide con la tabla o si su partido ya se jugó.
    if (id && advanced.has(id)) return { id, text }
    if (place.kind === "winner") return { id: place.id, text }
    if (place.kind === "in_play") return { id: null, text }
    return { id: null, text: place.kind === "tie" ? `Empate en la ${zone.name}, a definir` : TO_DEFINE }
  }
  const slots = [resolve(row.participant_a_id, sources[0] ?? null), resolve(row.participant_b_id, sources[1] ?? null)]
  const match = toMatch(
    row.id,
    { ...row, participant_a_id: slots[0].id, participant_b_id: slots[1].id },
    participants,
    { schedule: when.get(row.id) },
  )
  const side = (i: 0 | 1): DrawSide => (slots[i].id ? match.sides[i] : renamedSide(match.sides[i], slots[i].text))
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
  { drawSize, participants: entrants, shownNames, tieChoices, matches, venues }: ZoneInput,
  main: Row[],
  outcome: ReturnType<typeof categoryOutcome>,
): ZoneBody {
  const format = formatOf(drawSize)!
  const rules = { year, tieChoices }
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
      ? (["A", "B"] as const).map((letter) => buildZone(`Zona ${letter}`, inRound(1, letter), participants, rules))
      : [buildZone("Zona única", inRound(1), participants, rules)]
  const semis = hasSemifinals ? inRound(2) : []

  // El partido final que todavía no está cargado ("final") no tiene horario.
  const when = categoryWhen(matches, venues)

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

  // Quiénes ya jugaron una semifinal o la final.
  const advanced: ReadonlySet<string> = idsOf([...semis, ...(finalRow ? [finalRow] : [])].filter((m) => m.winner_id))
  const slots = { rules2027: usesRules2027(year), advanced, when }

  // El cruce del panel: el primero de una zona contra el segundo de la otra.
  const from = (zone: number, first: boolean): Source => ({ zone: zones[zone], first })
  const semiSources = semis.length > 0 ? [[from(0, true), from(1, false)], [from(1, true), from(0, false)]] : []
  const finalSources: Source[] = !readable
    ? []
    : hasSemifinals
      ? [{ semifinal: 1 }, { semifinal: 2 }]
      : [from(0, true), from(0, false)]

  const winner = outcome.championId ? participants.get(outcome.championId) : undefined
  const champion = winner?.display_name ?? null
  const toGroup = (title: string | null, rows: Row[]) => ({
    title,
    matches: rows
      .filter((m) => m.id !== finalRow?.id)
      .map((m) => toMatch(m.id, m, participants, { schedule: when.get(m.id) })),
  })
  const goesTo = hasSemifinals ? "semifinales" : hasFinal ? "la final" : null

  return {
    kind: "zones",
    entrantLabel: category.type === "dobles" ? "Pareja" : category.name.includes("Damas") ? "Jugadora" : "Jugador",
    zones: zones.map((zone) => toZoneView(zone, participants, { goesTo, advanced })),
    semifinals: semis.map((row, i) => knockoutMatch(row, semiSources[i] ?? [], participants, slots)),
    final: finalRow && knockoutMatch(finalRow, finalSources, participants, slots),
    // En campeones, nombre completo también en dobles.
    champion: finalRow || !hasFinal || champion ? { name: champion, links: nameLinks(champion ?? "", winner?.profiles) } : null,
    groups: readable
      ? zones.map((zone) => toGroup(zones.length > 1 ? zone.name : null, zone.rows))
      : [toGroup(null, main)],
  }
}
