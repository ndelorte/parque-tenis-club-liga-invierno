// Puntos de una categoría de un torneo, también con el torneo en juego
// (reglas-circuito-del-parque.md, "Ranking y Carrera"). Valen para el Ranking de
// 12 meses y para la Carrera.
//
// En vivo, un jugador suma recién cuando jugó su primer partido: si lo perdió,
// los puntos de esa ronda; si lo ganó, los de la siguiente, y así. Terminada la
// categoría valen los puntos finales de siempre, los guardados.
//
// Sin definir (OQ-63), y por eso sin puntos en vivo: quien pasó por pase libre o
// W.O. y todavía no jugó, quien no se presentó, y las categorías por zonas.
//
// No es livePoints.ts, la excepción de octubre y noviembre de 2026: esa también
// da puntos por el pase libre, y sus torneos conservan lo que ya tienen guardado.

import { calculateRankingPoints } from "./calculateRankingPoints"
import { categoryStatus, type CategoryStatusMatch } from "./categoryStatus"
import { CIRCUITO_FORMAT_SPEC } from "./formatSpec"
import { selectDrawRule } from "./generateBracket"
import { pointsByPlayer, type ParticipantPlayers } from "./pointsByPlayer"
import { isGrandSlamMonth } from "./pointsTable"
import { usesRules2027 } from "./season"

export type CategoryProgress = "not_drawn" | "in_play" | "finished"

export interface TournamentMatch extends CategoryStatusMatch {
  position: number
  is_walkover: boolean
}

export interface CategoryPointsInput {
  year: number
  month: number
  drawSize: number | null
  participants: readonly ParticipantPlayers[]
  matches: readonly TournamentMatch[]
  savedPoints: ReadonlyMap<string, number> // jugador → circuito_ranking_points
}

export interface CategoryPoints {
  progress: CategoryProgress
  points: ReadonlyMap<string, number> // por jugador
}

export function categoryPoints(input: CategoryPointsInput): CategoryPoints {
  const progress = categoryProgress(input)
  // Los torneos de 2026 siguen con la regla con la que se jugaron, aunque les
  // haya quedado una final sin cargar.
  const live = progress === "in_play" && usesRules2027(input.year)
  return { progress, points: live ? livePoints(input) : input.savedPoints }
}

function categoryProgress({ drawSize, matches, savedPoints }: CategoryPointsInput): CategoryProgress {
  // De la primera mitad de 2026 puede haber puntos de la planilla sin partidos.
  if (!matches.some((m) => m.bracket === "main")) return savedPoints.size > 0 ? "finished" : "not_drawn"
  return categoryStatus(drawSize ?? 0, [...matches], {}).kind === "finished" ? "finished" : "in_play"
}

function livePoints({ month, drawSize, participants, matches }: CategoryPointsInput): Map<string, number> {
  const format = selectDrawRule(drawSize ?? 0, CIRCUITO_FORMAT_SPEC)?.format
  if (format !== "single_elimination") return new Map()

  const played = new Set(
    matches
      .filter((m) => m.bracket === "main" && m.winner_id && m.participant_a_id && m.participant_b_id && !m.is_walkover)
      .flatMap((m) => [m.participant_a_id, m.participant_b_id]),
  )
  const reached = calculateRankingPoints({
    format,
    participants: participants.map((p) => ({ id: p.id, seed: null })),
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
    isGrandSlam: isGrandSlamMonth(month),
    live: true,
  })
  return pointsByPlayer(
    participants.filter((p) => played.has(p.id)),
    reached,
  )
}
