import { scoreFromWinnerSide } from "@/lib/circuito/scoreFromWinnerSide"
import type { MmMatch } from "./types"

/**
 * Resultado de un partido de zona relatado para lector de pantalla: en
 * pantalla el ganador solo se distingue por negrita y color. El score se
 * cuenta desde el lado del ganador. Si el partido no tiene ganador cargado,
 * dice los nombres y el score tal como están.
 */
export function matchOutcomeText(
  match: Pick<MmMatch, "participantAId" | "participantBId" | "winnerId" | "score" | "isWalkover">,
  nameA: string,
  nameB: string,
): string {
  const winnerSide =
    match.winnerId === match.participantAId ? "a" : match.winnerId === match.participantBId ? "b" : null
  if (!winnerSide) return `${nameA} y ${nameB}${match.score ? `, ${match.score}` : ""}.`

  const [winner, loser] = winnerSide === "a" ? [nameA, nameB] : [nameB, nameA]
  if (match.isWalkover) return `Ganó ${winner} a ${loser} por walkover.`
  const score = scoreFromWinnerSide(match.score, winnerSide)
  return `Ganó ${winner} a ${loser}${score ? `, ${score}` : ""}.`
}
