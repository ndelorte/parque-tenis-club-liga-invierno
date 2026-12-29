import { isToConfirmParticipant } from "../../circuito/toConfirm"
import { CIRCUITO_FORMAT_SPEC } from "../../circuito/formatSpec"
import { isPanelGeneratedBracket, type BracketSlotMatch } from "../../circuito/syncBracketSlots"
import type {
  Calculable,
  CircuitoCategoryRow,
  CircuitoEditionRow,
  CircuitoMatchRow,
  CircuitoParticipantRow,
} from "./types"

export function isUnlinked(p: CircuitoParticipantRow): boolean {
  return !p.player_id && !isToConfirmParticipant(p)
}

export function isMissingPartner(p: CircuitoParticipantRow, type: string): boolean {
  return type === "dobles" && !p.player_2_id && !isToConfirmParticipant(p)
}

// Todos los jugadores del lado están vinculados a `players`.
export function isFullyLinked(p: CircuitoParticipantRow | undefined, type: string): boolean {
  return !!p && !!p.player_id && (type !== "dobles" || !!p.player_2_id)
}

// El score se guarda "lado A – lado B": "0-6 0-6" es el mismo marcador ganado por B.
export function isWalkoverCandidate(m: Pick<CircuitoMatchRow, "score" | "is_walkover">): boolean {
  const score = m.score?.trim().replace(/\s+/g, " ")
  return !m.is_walkover && (score === "6-0 6-0" || score === "0-6 0-6")
}

// Partido que cuenta para el total: con los dos lados definidos o con marcador.
// Deja afuera los byes y los lugares del cuadro que todavía no se completaron.
export function isCountableMatch(m: CircuitoMatchRow): boolean {
  return (!!m.participant_a_id && !!m.participant_b_id) || !!m.score
}

export function isCalculableMatch(
  m: CircuitoMatchRow,
  participants: ReadonlyMap<string, CircuitoParticipantRow>,
  type: string,
): boolean {
  if (!m.winner_id) return false
  return [m.participant_a_id, m.participant_b_id].every((id) => !!id && isFullyLinked(participants.get(id), type))
}

function toSlotMatch(m: CircuitoMatchRow): BracketSlotMatch {
  return {
    id: m.id,
    bracket: m.bracket,
    round: m.round_number,
    position: m.position,
    zone: m.zone,
    participantAId: m.participant_a_id,
    participantBId: m.participant_b_id,
    winnerId: m.winner_id,
    score: m.score,
  }
}

export interface CircuitoCategoryAudit {
  edition: string
  category: string
  origin: "panel" | "imported" | "no_matches"
  participants: number
  toConfirm: number
  unlinked: number
  missingPartner: number
  matches: number
  noWinner: number
  walkoverCandidates: number
  noDate: number
}

export interface CircuitoEditionAudit {
  edition: string
  participants: number
  toConfirm: number
  unlinked: number
  missingPartner: number
}

export function auditCircuito(input: {
  editions: CircuitoEditionRow[]
  categories: CircuitoCategoryRow[]
  participants: CircuitoParticipantRow[]
  matches: CircuitoMatchRow[]
}) {
  const editions = [...input.editions].sort((a, b) => a.year - b.year || a.month - b.month)
  const categories: CircuitoCategoryAudit[] = []
  const byEdition: CircuitoEditionAudit[] = []
  const unlinkedNames = new Map<string, Set<string>>()
  const missingPartnerNames = new Map<string, Set<string>>()
  const h2h: Calculable = { calculable: 0, total: 0 }

  const note = (map: Map<string, Set<string>>, name: string, where: string) =>
    map.set(name, (map.get(name) ?? new Set<string>()).add(where))

  for (const edition of editions) {
    const label = `${edition.name} ${edition.year}`
    const total: CircuitoEditionAudit = { edition: label, participants: 0, toConfirm: 0, unlinked: 0, missingPartner: 0 }
    const own = input.categories.filter((c) => c.edition_id === edition.id).sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))

    for (const category of own) {
      const participants = input.participants.filter((p) => p.category_id === category.id)
      const matches = input.matches.filter((m) => m.category_id === category.id)
      const byId = new Map(participants.map((p) => [p.id, p]))
      const unlinked = participants.filter(isUnlinked)
      const missing = participants.filter((p) => isMissingPartner(p, category.type))
      const categoryName = `${category.name} (${category.type})`
      const where = `${label} — ${categoryName}`
      unlinked.forEach((p) => note(unlinkedNames, p.display_name, where))
      missing.forEach((p) => note(missingPartnerNames, p.display_name, where))

      const panel =
        matches.length > 0 &&
        isPanelGeneratedBracket(
          participants.map((p) => ({ id: p.id, seed: p.seed })),
          matches.map(toSlotMatch),
          CIRCUITO_FORMAT_SPEC,
        )
      const countable = matches.filter(isCountableMatch)
      h2h.total += countable.length
      h2h.calculable += countable.filter((m) => isCalculableMatch(m, byId, category.type)).length

      const row: CircuitoCategoryAudit = {
        edition: label,
        category: categoryName,
        origin: matches.length === 0 ? "no_matches" : panel ? "panel" : "imported",
        participants: participants.length,
        toConfirm: participants.filter(isToConfirmParticipant).length,
        unlinked: unlinked.length,
        missingPartner: missing.length,
        matches: matches.length,
        noWinner: matches.filter((m) => m.participant_a_id && m.participant_b_id && !m.winner_id).length,
        walkoverCandidates: matches.filter(isWalkoverCandidate).length,
        noDate: matches.filter((m) => !m.scheduled_date).length,
      }
      categories.push(row)
      total.participants += row.participants
      total.toConfirm += row.toConfirm
      total.unlinked += row.unlinked
      total.missingPartner += row.missingPartner
    }
    byEdition.push(total)
  }

  const names = (map: Map<string, Set<string>>) =>
    [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([name, where]) => ({ name, where: [...where] }))

  return {
    byEdition,
    categories,
    emptyCategories: categories.filter((c) => c.participants > 0 && c.matches === 0),
    unlinkedNames: names(unlinkedNames),
    missingPartnerNames: names(missingPartnerNames),
    h2h,
  }
}
