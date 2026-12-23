import { PARTNER_TBD_LABEL } from "../../final-master/partner"
import { normalizeType } from "../../data/mid-master/types"
import { splitPair, suggestPlayer, type Suggestion } from "./suggest"
import type {
  Calculable,
  MmCategoryRow,
  MmEditionRow,
  MmMatchRow,
  MmParticipantRow,
  PlayerRow,
} from "./types"

// "bye" es un lugar libre del cuadro cargado como participante, no una persona.
export function isBye(p: Pick<MmParticipantRow, "name">): boolean {
  return p.name.trim().toLowerCase() === "bye"
}

// Nombres del participante que faltan vincular. Un lugar "A confirmar" no cuenta.
export function unlinkedNamesOf(p: MmParticipantRow, doubles: boolean): string[] {
  const name = p.name.trim()
  if (!doubles) return p.player_id || name === PARTNER_TBD_LABEL ? [] : [name]

  const parts = splitPair(name)
  // No se puede separar la pareja: se informa el nombre entero.
  if (parts.length !== 2) return p.player_id && p.player_2_id ? [] : [name]
  return [p.player_id, p.player_2_id].flatMap((id, i) => (id || parts[i] === PARTNER_TBD_LABEL ? [] : [parts[i]]))
}

export interface MmUnlinked {
  category: string
  participant: string
  name: string
  suggestion: Suggestion | null
}

export interface MmEditionAudit {
  edition: string
  participants: number
  unlinkedParticipants: number
  unlinked: MmUnlinked[]
}

// `players` en null (tabla no legible): se informa sin sugerencias.
export function auditMasters(input: {
  editions: MmEditionRow[]
  categories: MmCategoryRow[]
  participants: MmParticipantRow[]
  matches: MmMatchRow[]
  players: PlayerRow[] | null
}) {
  const editions = [...input.editions].sort((a, b) => a.year - b.year || a.slug.localeCompare(b.slug))
  const h2h: Calculable = { calculable: 0, total: 0 }

  const byEdition: MmEditionAudit[] = editions.map((edition) => {
    const result: MmEditionAudit = { edition: `${edition.name} ${edition.year}`, participants: 0, unlinkedParticipants: 0, unlinked: [] }

    for (const category of input.categories.filter((c) => c.edition_id === edition.id)) {
      const doubles = normalizeType(category.type) === "doubles"
      const rows = input.participants.filter((p) => p.category_id === category.id)
      const participants = rows.filter((p) => !isBye(p))
      const byes = new Set(rows.filter(isBye).map((p) => p.id))
      const linked = new Set(participants.filter((p) => p.player_id && (!doubles || p.player_2_id)).map((p) => p.id))

      result.participants += participants.length
      for (const p of participants) {
        const names = unlinkedNamesOf(p, doubles)
        if (names.length > 0) result.unlinkedParticipants++
        for (const name of names) {
          result.unlinked.push({
            category: category.name,
            participant: p.name,
            name,
            suggestion: input.players ? suggestPlayer(name, input.players) : null,
          })
        }
      }

      for (const m of input.matches.filter((x) => x.category_id === category.id)) {
        const sides = [m.participant_1_id, m.participant_2_id]
        if (!sides.every(Boolean) && !m.score) continue
        if (sides.some((id) => !!id && byes.has(id))) continue
        h2h.total++
        if (m.winner_participant_id && sides.every((id) => !!id && linked.has(id))) h2h.calculable++
      }
    }
    return result
  })

  return { byEdition, h2h }
}
