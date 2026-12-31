// Puntos de los americanos en el Ranking de 12 meses y en la Carrera de una categoría
// (A5 y A6). Cuentan los 3 mejores de cada jugador entre los que entran en la tabla: los
// vigentes ese día en el Ranking, los del año calendario en la Carrera. Un mismo
// americano puede contar en una tabla y no en la otra.

import { pointsForStep, type AmericanoKind, type AmericanoStep } from "./americanos"

export const AMERICANOS_THAT_COUNT = 3

/** Un americano que suma puntos, con los resultados publicados de una categoría. */
export interface CategoryAmericano {
  americanoId: string
  date: string // "AAAA-MM-DD"
  kind: AmericanoKind
  results: readonly { playerId: string; playerName: string; step: AmericanoStep }[]
}

/** Lo que hizo un jugador en un americano, para su desglose. */
export interface PlayerAmericano {
  americanoId: string
  date: string
  kind: AmericanoKind
  step: AmericanoStep
  points: number
  counts: boolean // false: quedó afuera por el tope
}

export interface AmericanoTotal {
  playerId: string
  playerName: string
  points: number // solo de los que cuentan
  americanos: PlayerAmericano[] // de más a menos puntos
}

/**
 * ¿Suma en el Ranking de 12 meses del día `today` ("AAAA-MM-DD", hora argentina)? Desde que
 * se juega hasta el día en que cumple 12 meses, inclusive. Uno del 29 de febrero suma hasta
 * el 28 del año siguiente, que no tiene 29 (OQ-89).
 */
export function isAmericanoInWindow(date: string, today: string): boolean {
  const anniversary = `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`
  return date <= today && today <= anniversary
}

/**
 * El total de cada jugador. Con los mismos puntos en el corte cuenta el jugado más
 * recientemente y, si son del mismo día, el de identificador menor: no cambia ningún total,
 * solo cuál figura como "no cuenta".
 */
export function americanoTotals(americanos: readonly CategoryAmericano[]): AmericanoTotal[] {
  const byPlayer = new Map<string, Omit<AmericanoTotal, "points">>()
  for (const { americanoId, date, kind, results } of americanos) {
    for (const { playerId, playerName, step } of results) {
      const player = byPlayer.get(playerId) ?? { playerId, playerName, americanos: [] }
      player.americanos.push({ americanoId, date, kind, step, points: pointsForStep(step), counts: false })
      byPlayer.set(playerId, player)
    }
  }
  return [...byPlayer.values()].map((player) => {
    const ranked = player.americanos
      .sort((a, b) => b.points - a.points || compare(b.date, a.date) || compare(a.americanoId, b.americanoId))
      .map((a, i) => ({ ...a, counts: i < AMERICANOS_THAT_COUNT }))
    return { ...player, americanos: ranked, points: ranked.reduce((sum, a) => sum + (a.counts ? a.points : 0), 0) }
  })
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
