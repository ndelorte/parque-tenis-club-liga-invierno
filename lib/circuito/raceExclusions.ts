// Ascenso a mano (I12, D46): los puntos son por categoría y no se trasladan. Si con
// los de la categoría vieja alguien queda entre los 8 de la Carrera, el organizador
// puede sacarlo de esa Carrera, caso por caso, y volver a incluirlo.
//
// Sacarlo no toca los puntos guardados ni el Ranking de 12 meses: solo deja de estar
// en la Carrera de esa categoría y ese año, así que el corte de los 8
// (masterQualifiers.ts) pasa al siguiente.

import type { AnnualRanking, AnnualRankingEntry } from "./buildAnnualRanking"
import { buildRaceTable } from "./rankingView"

export function raceWithout(race: AnnualRanking, excludedPlayerIds: readonly string[]): AnnualRanking {
  if (excludedPlayerIds.length === 0) return race
  const excluded = new Set(excludedPlayerIds)
  return { ...race, entries: race.entries.filter((e) => !excluded.has(e.playerId)) }
}

export interface RaceControlRow {
  playerId: string
  name: string
  points: number
}

export interface RaceControl {
  // Los que hoy clasifican, con el puesto que muestra la web. Con un empate en el
  // corte van todos los empatados, sin dar por clasificado a ninguno.
  qualifiers: (RaceControlRow & { position: number; tied: boolean })[]
  excluded: RaceControlRow[] // con los puntos que tienen en la categoría
}

/** Lo que muestra el panel para decidir quién sigue en la Carrera de una categoría. */
export function buildRaceControl(race: AnnualRanking, excludedPlayerIds: readonly string[]): RaceControl {
  const { rows, cut } = buildRaceTable(raceWithout(race, excludedPlayerIds))
  const byId = new Map<string, AnnualRankingEntry>(race.entries.map((e) => [e.playerId, e]))
  return {
    qualifiers: rows.slice(0, cut?.afterRow).map((r) => ({
      playerId: r.id,
      name: r.name,
      points: r.points,
      position: r.position,
      tied: r.position === cut?.tiedPosition,
    })),
    // Alguien sin puntos en el año no está en la Carrera: no hay nada para devolver.
    excluded: excludedPlayerIds.flatMap((id) => {
      const entry = byId.get(id)
      return entry ? [{ playerId: id, name: entry.playerName, points: entry.points }] : []
    }),
  }
}
