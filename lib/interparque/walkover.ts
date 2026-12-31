/** Un W.O. siempre es 6-0 6-0 para el presente (reglas-interparque.md). El marcador solo no alcanza para saberlo: se puede ganar así jugando. */
export function isWalkoverScore(score: string): boolean {
  return /^(6-0\s+6-0|0-6\s+0-6)$/.test(score.trim())
}
