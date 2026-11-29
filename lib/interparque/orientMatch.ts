import { scoreFromWinnerSide } from "@/lib/circuito/scoreFromWinnerSide"

// UX-05: la lista de partidos jugados promete "el ganador va a la izquierda; el
// score se lee desde su lado". El partido se guarda como "A – B" (score por set
// "a-b", super tie-break incluido como tercer set: "6-2 6-7 10-8"), así que
// cuando gana B hay que cambiar los lados y girar el score. scoreFromWinnerSide
// (del Circuito) entiende ese mismo formato.
export interface OrientableMatch {
  player_a_id: string
  player_b_id: string
  winner_player_id: string | null
  points_a: number
  points_b: number
  score: string | null
}

export interface OrientedSide {
  playerId: string
  points: number
}

export interface OrientedMatch {
  /** Ganador (o el jugador A si el partido no tiene ganador). */
  left: OrientedSide
  right: OrientedSide
  /** Score visto desde `left`. "" si no hay. */
  score: string
  hasWinner: boolean
}

export function orientMatch(match: OrientableMatch): OrientedMatch {
  const a: OrientedSide = { playerId: match.player_a_id, points: match.points_a }
  const b: OrientedSide = { playerId: match.player_b_id, points: match.points_b }
  const winnerIsB = match.winner_player_id === match.player_b_id
  const hasWinner = winnerIsB || match.winner_player_id === match.player_a_id
  return {
    left: winnerIsB ? b : a,
    right: winnerIsB ? a : b,
    score: scoreFromWinnerSide(match.score, winnerIsB ? "b" : "a"),
    hasWinner,
  }
}
