// Plan de marcado de WO en Mid Master y Final Master (sin escribir).
//
// El score y el ganador ya están cargados: solo cambia is_walkover. El status
// sigue "played", así que posiciones y clasificados no se mueven.

import { calculateZoneStandings } from "../../mid-master/calculateZoneStandings"
import type { DbMmGroup, DbMmMatch, DbMmParticipant } from "../../data/mid-master/types"
import type { WalkoverRow } from "./csv"
import { normalizeWalkoverScore } from "./walkovers"

export interface MasterWalkoverCheck {
  matchId: string
  requested: boolean // fila con S
  problem: string | null // null: pasa las validaciones
}

export interface MasterWalkoverPlan {
  checks: MasterWalkoverCheck[] // una por fila, también las N
  toMark: DbMmMatch[] // estado anterior de cada partido
}

function problemOf(match: DbMmMatch | undefined): string | null {
  if (!match) return "el partido no existe"
  if (match.is_walkover) return "ya está marcado como WO"
  const score = normalizeWalkoverScore(match.score)
  if (score !== "6-0 6-0" && score !== "0-6 0-6") return `ya no coincide: el marcador es "${match.score ?? ""}"`
  if (!match.winner_participant_id) return "no tiene ganador"
  // El marcador va participante 1 - participante 2.
  const expected = score === "6-0 6-0" ? match.participant_1_id : match.participant_2_id
  if (match.winner_participant_id !== expected) return "el ganador no coincide con el marcador"
  return null
}

export function planMasterWalkovers(rows: readonly WalkoverRow[], matches: readonly DbMmMatch[]): MasterWalkoverPlan {
  const byId = new Map(matches.map((m) => [m.id, m]))
  const plan: MasterWalkoverPlan = { checks: [], toMark: [] }
  for (const row of rows) {
    const match = byId.get(row.matchId)
    const problem = problemOf(match)
    plan.checks.push({ matchId: row.matchId, requested: row.isWalkover, problem })
    if (row.isWalkover && !problem) plan.toMark.push(match!)
  }
  return plan
}

// Zonas cuya tabla (orden, números y clasificados) cambiaría al marcar,
// calculada con la misma función y el mismo agrupado que usa el sitio.
export function compareMasterStandings(
  groups: readonly DbMmGroup[],
  participants: readonly DbMmParticipant[],
  matches: readonly DbMmMatch[],
  toMark: readonly DbMmMatch[],
): string[] {
  const marked = new Set(toMark.map((m) => m.id))
  const after = matches.map((m) => (marked.has(m.id) ? { ...m, is_walkover: true } : m))
  const key = (name: string | null) => name?.toUpperCase().trim()
  return groups
    .filter((group) => {
      const inZone = participants.filter((p) => p.category_id === group.category_id && key(p.group_name) === key(group.name))
      const table = (list: readonly DbMmMatch[]) =>
        JSON.stringify(calculateZoneStandings(inZone, list.filter((m) => m.group_id === group.id)))
      return table(matches) !== table(after)
    })
    .map((group) => group.id)
}

// Archivo de reversión: estado anterior de cada partido.
export function masterRevertCsv(matches: readonly DbMmMatch[]): string {
  const rows = matches.map((m) =>
    [m.id, m.score, m.is_walkover ?? false, m.status, m.winner_participant_id].join(","),
  )
  return ["id,score,is_walkover,status,winner_participant_id", ...rows].join("\n") + "\n"
}
