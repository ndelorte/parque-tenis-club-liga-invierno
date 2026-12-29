// Plan de marcado de WO en el Circuito e impacto en el ranking (sin escribir).
//
// El panel (lib/data/circuito/matches.ts) deja un WO con score "6-0 6-0" o
// "0-6 0-6", winner_id, is_walkover = true y status = "walkover". Acá el score y
// el ganador ya están: solo cambian is_walkover y status.

import { calculateRankingPoints } from "../../circuito/calculateRankingPoints"
import { selectDrawRule } from "../../circuito/generateBracket"
import { CIRCUITO_FORMAT_SPEC } from "../../circuito/formatSpec"
import { isGrandSlamMonth } from "../../circuito/pointsTable"
import { isLivePointsEdition } from "../../circuito/livePoints"
import { pointsByPlayer, type ParticipantPlayers } from "../../circuito/pointsByPlayer"
import type { WalkoverRow } from "./csv"

export interface WalkoverMatch {
  id: string
  category_id: string
  bracket: "main" | "repechaje"
  round_number: number
  position: number
  zone: "A" | "B" | null
  participant_a_id: string | null
  participant_b_id: string | null
  score: string | null
  winner_id: string | null
  status: string
  is_walkover: boolean
}

export interface WalkoverPlan {
  toMark: WalkoverMatch[] // estado anterior de cada partido
  skipped: Array<{ matchId: string; reason: string }>
  notRequested: number // filas con N
}

export function normalizeWalkoverScore(score: string | null): string {
  return (score ?? "").trim().replace(/[\u2010-\u2015]/g, "-").replace(/\s*-\s*/g, "-").replace(/\s+/g, " ")
}

function skipReason(match: WalkoverMatch | undefined): string | null {
  if (!match) return "el partido no existe"
  if (match.is_walkover) return "ya está marcado como WO"
  const score = normalizeWalkoverScore(match.score)
  if (score !== "6-0 6-0" && score !== "0-6 0-6") return `ya no coincide: el marcador es "${match.score ?? ""}"`
  if (!match.winner_id) return "no tiene ganador"
  const expected = score === "6-0 6-0" ? match.participant_a_id : match.participant_b_id
  if (match.winner_id !== expected) return "el ganador no coincide con el marcador"
  return null
}

export function planWalkovers(rows: readonly WalkoverRow[], matches: readonly WalkoverMatch[]): WalkoverPlan {
  const byId = new Map(matches.map((m) => [m.id, m]))
  const plan: WalkoverPlan = { toMark: [], skipped: [], notRequested: 0 }
  for (const row of rows) {
    if (!row.isWalkover) {
      plan.notRequested++
      continue
    }
    const match = byId.get(row.matchId)
    const reason = skipReason(match)
    if (reason) plan.skipped.push({ matchId: row.matchId, reason })
    else plan.toMark.push(match!)
  }
  return plan
}

export interface RankingCategory {
  id: string
  drawSize: number | null
  month: number
  editionSlug: string
  participants: Array<ParticipantPlayers & { seed: number | null }>
  matches: WalkoverMatch[]
}

export interface RankingDiff {
  categoryId: string
  playerId: string
  before: number
  after: number
}

function categoryPoints(category: RankingCategory, matches: WalkoverMatch[]): Map<string, number> {
  const rule = category.drawSize ? selectDrawRule(category.drawSize, CIRCUITO_FORMAT_SPEC) : null
  if (!rule) return new Map()
  const points = calculateRankingPoints({
    format: rule.format,
    participants: category.participants.map((p) => ({ id: p.id, seed: p.seed })),
    matches: matches.map((m) => ({
      bracket: m.bracket,
      round: m.round_number,
      position: m.position,
      zone: m.zone,
      participantAId: m.participant_a_id,
      participantBId: m.participant_b_id,
      winnerId: m.winner_id,
      score: m.score,
    })),
    isGrandSlam: isGrandSlamMonth(category.month),
    live: isLivePointsEdition(category.editionSlug),
  })
  return pointsByPlayer(category.participants, points)
}

// Puntos que da el cálculo del sitio antes y después de marcar, por jugador.
export function estimateRankingImpact(
  categories: readonly RankingCategory[],
  toMark: readonly WalkoverMatch[],
): RankingDiff[] {
  const marked = new Set(toMark.map((m) => m.id))
  return categories.flatMap((category) => {
    const before = categoryPoints(category, category.matches)
    const after = categoryPoints(
      category,
      category.matches.map((m) => (marked.has(m.id) ? { ...m, is_walkover: true, status: "walkover" } : m)),
    )
    return [...new Set([...before.keys(), ...after.keys()])]
      .map((playerId) => ({ categoryId: category.id, playerId, before: before.get(playerId) ?? 0, after: after.get(playerId) ?? 0 }))
      .filter((d) => d.before !== d.after)
  })
}

// Archivo de reversión: estado anterior de cada partido.
export function revertCsv(matches: readonly WalkoverMatch[]): string {
  const cell = (v: string | boolean | null) => {
    const text = v === null ? "" : String(v)
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const rows = matches.map((m) => [m.id, m.score, m.is_walkover, m.status, m.winner_id].map(cell).join(","))
  return ["id,score,is_walkover,status,winner_id", ...rows].join("\n") + "\n"
}
