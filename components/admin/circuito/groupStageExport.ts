// Arma los datos de la imagen de una categoría con fase de grupos (4, 5 y 6-7
// inscriptos): las tablas de todos contra todos y, si hay, el tramo de
// eliminación (final o semis + final) con los cruces escritos ("1º Grupo A").
// Solo organiza partidos ya generados; el orden de cada grupo sale del mismo
// cálculo que el motor: calculateZoneStandings hasta 2026, buildZoneTable desde 2027.

import { buildBracketTree, type BracketTree, type BracketTreeMatchInput, type BracketTreeParticipant, type BracketTreeSide } from "@/lib/circuito/bracketTree"
import { calculateZoneStandings, type ZoneMatchResult } from "@/lib/circuito/calculateZoneStandings"
import { usesRules2027 } from "@/lib/circuito/season"
import type { DrawFormatKind } from "@/lib/circuito/types"
import { buildZoneTable, decidedPlaces, entryOrder, pendingScore, type ZoneRules, type ZoneTable } from "@/lib/circuito/zoneTable"

export interface GroupStageMatchInput extends BracketTreeMatchInput {
  zone: "A" | "B" | null
  is_retirement?: boolean
  third_set_is_super_tiebreak?: boolean | null
}

export interface GroupRow extends BracketTreeSide {
  position: number | null // null: depende de un marcador que no se puede contar
  highlighted: boolean // pasa (o, con partidos por jugar, hoy pasaría)
}

export interface GroupMatch {
  aId: string
  bId: string
  score: string | null // del lado de A (como se carga en el panel)
  winnerId: string | null
  isWalkover: boolean
}

export interface GroupTable {
  name: string // "Grupo A", "Grupo único"
  rows: GroupRow[] // en orden de posición (o de seed si no se jugó nada)
  matches: GroupMatch[]
  played: number
  total: number
  qualifies: number // cuántos clasifican (se resaltan cuando ya hay partidos jugados)
  undefinedTie: boolean // empate que falta definir (desde 2027)
  undefinedScore: boolean // no se sabe quiénes pasan hasta corregir un marcador (desde 2027)
}

export interface GroupStageExport {
  groups: GroupTable[]
  knockout: BracketTree | null
  // Texto para los lugares todavía sin definir del tramo de eliminación,
  // por id de partido: [lado A, lado B].
  placeholders: Record<string, [string, string]>
  // Solo para todos contra todos sin final (5 inscriptos): 1º del grupo
  // cuando se jugaron todos los partidos.
  champion: { id: string; name: string } | null
}

/** Lo que dice un lugar de semifinal o final que sale de un empate sin definir. */
export const UNDEFINED_TIE = "Empate, a definir"

type GroupFormat = Exclude<DrawFormatKind, "single_elimination">

export function isGroupFormat(format: DrawFormatKind | null): format is GroupFormat {
  return format === "round_robin_with_final" || format === "round_robin_pure" || format === "groups_then_knockout"
}

function buildGroup(
  name: string,
  matches: GroupStageMatchInput[],
  participants: Record<string, BracketTreeParticipant>,
  qualifies: number,
  rules: ZoneRules,
): GroupTable & { table: ZoneTable | null } {
  const ids = [...new Set(matches.flatMap((m) => [m.participant_a_id, m.participant_b_id]).filter((id): id is string => !!id))]
  const results: ZoneMatchResult[] = matches
    .filter((m) => m.winner_id && m.score && m.participant_a_id && m.participant_b_id)
    .map((m) => ({ participantAId: m.participant_a_id!, participantBId: m.participant_b_id!, winnerId: m.winner_id!, score: m.score! }))
  // Sin partidos jugados, el orden es el de la preclasificación.
  const entrants = ids.map((id) => ({ id, seed: participants[id]?.seed ?? null }))
  const row = (id: string, position: number | null, highlighted: boolean): GroupRow => ({
    id,
    name: participants[id]?.name ?? "?",
    seed: participants[id]?.seed ?? null,
    position,
    highlighted,
  })
  const table = usesRules2027(rules.year) ? buildZoneTable(entryOrder(entrants), matches, rules) : null
  const leads = (index: number) => results.length > 0 && index < qualifies
  const rowsOf = ({ rows, firstPlace, secondPlace }: ZoneTable): GroupRow[] => {
    const passing = decidedPlaces({ firstPlace, secondPlace }).slice(0, qualifies)
    const unclear = [firstPlace, secondPlace].flatMap((p) => (p.kind === "score_pending" ? p.ids : []))
    return rows.map(({ id, position }, i) =>
      row(id, unclear.includes(id) ? null : position, firstPlace.kind === "in_play" ? leads(i) : passing.includes(id)),
    )
  }
  return {
    name,
    table,
    undefinedTie: !!table?.organizerTie && !table.organizerTie.pickedIds,
    undefinedScore: !!table && pendingScore(table) !== null,
    rows: table ? rowsOf(table) : calculateZoneStandings(entrants, results).map(({ id }, i) => row(id, i + 1, leads(i))),
    matches: matches
      .filter((m) => m.participant_a_id && m.participant_b_id)
      .map((m) => ({
        aId: m.participant_a_id!,
        bId: m.participant_b_id!,
        score: m.score,
        winnerId: m.winner_id,
        isWalkover: m.is_walkover,
      })),
    played: results.length,
    total: (ids.length * (ids.length - 1)) / 2,
    qualifies,
  }
}

// Quién ocupa un lugar de la llave que sigue vacío.
function placeholder({ table }: { table: ZoneTable | null }, index: 0 | 1, text: string): string {
  const place = index === 0 ? table?.firstPlace : table?.secondPlace
  return place?.kind === "tie" ? UNDEFINED_TIE : text
}

export function buildGroupStageExport(
  format: GroupFormat,
  matches: GroupStageMatchInput[],
  participants: Record<string, BracketTreeParticipant>,
  rules: ZoneRules,
): GroupStageExport {
  const zoneMatches = matches.filter((m) => m.round_number === 1)
  const later = matches
    .filter((m) => m.round_number >= 2)
    .map((m) => ({ ...m, round_number: m.round_number - 1 }))
  const knockout = later.length > 0 ? buildBracketTree(later, participants, { fromPanel: true }) : null

  if (format === "groups_then_knockout") {
    const groups = (["A", "B"] as const).map((z) =>
      buildGroup(`Grupo ${z}`, zoneMatches.filter((m) => m.zone === z), participants, 2, rules),
    )
    const place = (group: number, index: 0 | 1) => placeholder(groups[group], index, `${index + 1}º ${groups[group].name}`)
    const placeholders: Record<string, [string, string]> = {}
    if (knockout) {
      const [semis, final] = knockout.rounds
      // Semis cruzadas, como las arma syncBracketSlots: 1ºA–2ºB y 1ºB–2ºA.
      if (semis?.matches[0]) placeholders[semis.matches[0].id] = [place(0, 0), place(1, 1)]
      if (semis?.matches[1]) placeholders[semis.matches[1].id] = [place(1, 0), place(0, 1)]
      if (final?.matches[0]) placeholders[final.matches[0].id] = ["Ganador semi 1", "Ganador semi 2"]
    }
    return { groups, knockout, placeholders, champion: null }
  }

  const group = buildGroup("Grupo único", zoneMatches, participants, format === "round_robin_with_final" ? 2 : 1, rules)
  if (format === "round_robin_with_final") {
    const placeholders: Record<string, [string, string]> = {}
    const final = knockout?.rounds[0]?.matches[0]
    if (final) placeholders[final.id] = [placeholder(group, 0, "1º del grupo"), placeholder(group, 1, "2º del grupo")]
    return { groups: [group], knockout, placeholders, champion: null }
  }

  const done = group.total > 0 && group.played === group.total
  // Desde 2027, sin campeón hasta que estén definidos el primero y el segundo.
  const first = group.table && decidedPlaces(group.table).includes(null) ? undefined : group.rows[0]
  return { groups: [group], knockout: null, placeholders: {}, champion: done && first ? { id: first.id, name: first.name } : null }
}
