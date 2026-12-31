// Puntos de una categoría de un torneo, también con el torneo en juego
// (reglas-circuito-del-parque.md, "Ranking y Carrera"). Valen para el Ranking de
// 12 meses y para la Carrera.
//
// Desde 2027 los puntos guardados (lib/data/circuito/ranking.ts) y los calculados
// salen de la misma función, pointsUnder2027Rules: en vivo y al terminar dan igual.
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
import type { ZoneTieChoice } from "./zoneTable"

export type CategoryProgress = "not_drawn" | "in_play" | "finished"

export interface TournamentMatch extends CategoryStatusMatch {
  position: number
  is_walkover: boolean
}

export interface CategoryPointsInput {
  year: number
  month: number
  drawSize: number | null
  participants: readonly (ParticipantPlayers & { seed?: number | null })[] // seed: último desempate de una zona
  matches: readonly TournamentMatch[]
  tieChoices: readonly ZoneTieChoice[] // empates de zona que resolvió el organizador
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
  return { progress, points: live ? pointsUnder2027Rules(input) : input.savedPoints }
}

function categoryProgress({ year, drawSize, matches, tieChoices, savedPoints }: CategoryPointsInput): CategoryProgress {
  // De la primera mitad de 2026 puede haber puntos de la planilla sin partidos.
  if (!matches.some((m) => m.bracket === "main")) return savedPoints.size > 0 ? "finished" : "not_drawn"
  return categoryStatus(drawSize ?? 0, [...matches], {}, { year, tieChoices }).kind === "finished" ? "finished" : "in_play"
}

/** Puntos por jugador con la regla de 2027 (calculateRankingPoints.ts), en juego o terminada. */
export function pointsUnder2027Rules({
  year,
  month,
  drawSize,
  participants,
  matches,
  tieChoices,
}: Omit<CategoryPointsInput, "savedPoints">): Map<string, number> {
  const zones = { year, tieChoices }
  const format = selectDrawRule(drawSize ?? 0, CIRCUITO_FORMAT_SPEC)?.format
  if (!format) return new Map()

  const reached = calculateRankingPoints({
    format,
    participants: participants.map((p) => ({ id: p.id, seed: p.seed ?? null })),
    matches: matches.map((m) => ({
      bracket: m.bracket,
      round: m.round_number,
      position: m.position,
      zone: m.zone,
      participantAId: m.participant_a_id,
      participantBId: m.participant_b_id,
      winnerId: m.winner_id,
      score: m.score,
      isWalkover: m.is_walkover,
      isRetirement: m.is_retirement,
      thirdSetIsSuperTiebreak: m.third_set_is_super_tiebreak,
    })),
    isGrandSlam: isGrandSlamMonth(month),
    rules2027: {
      inPlay: categoryStatus(drawSize ?? 0, [...matches], {}, zones).kind !== "finished",
      withoutPlayer: new Set(participants.filter((p) => !p.player_id && !p.player_2_id).map((p) => p.id)),
      zones,
    },
  })
  return pointsByPlayer(participants, reached)
}
