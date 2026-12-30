// Clasificados al Mid Master y al Final Master: los 8 primeros de la Carrera de
// la categoría (D43). La Carrera es la suma de puntos desde enero, o sea el
// acumulado por año de buildAnnualRanking / getAnnualCircuitRanking.
//
// La Carrera es por jugador: en dobles cada clasificado elige su pareja, suma
// hasta el último torneo antes del Master y el reemplazo es el siguiente de la
// Carrera (OQ-64, resuelta; lo que falta está en OQ-84). A quien el organizador sacó
// de la Carrera por un ascenso ya no llega acá: ver raceExclusions.ts (I12).

import type { AnnualRankingEntry } from "./buildAnnualRanking"

export const MASTER_QUALIFIERS = 8

export interface MasterQualifiers {
  qualified: AnnualRankingEntry[]
  // Iguales en puntos, torneos jugados y torneos ganados a un lado y otro del
  // corte: el orden entre ellos es solo alfabético, así que no se da por
  // clasificado a ninguno.
  tiedAtCut: AnnualRankingEntry[]
}

export const sameLevel = (a: AnnualRankingEntry, b: AnnualRankingEntry) =>
  a.points === b.points && a.tournamentsPlayed === b.tournamentsPlayed && a.tournamentsWon === b.tournamentsWon

export function masterQualifiers(race: readonly AnnualRankingEntry[]): MasterQualifiers {
  const last = race[MASTER_QUALIFIERS - 1]
  const next = race[MASTER_QUALIFIERS]
  if (!last || !next || !sameLevel(last, next)) return { qualified: race.slice(0, MASTER_QUALIFIERS), tiedAtCut: [] }
  return {
    qualified: race.slice(0, MASTER_QUALIFIERS).filter((e) => !sameLevel(e, last)),
    tiedAtCut: race.filter((e) => sameLevel(e, last)),
  }
}
