// Qué deja un partido jugado para la tabla de su zona (sets y games) y qué se
// escribe en el renglón del que perdió — reglas-circuito-del-parque.md,
// "Zonas y resultados (D44)", temporada 2027. No reemplaza a
// parseCircuitoScore, que valida la carga del panel y sigue igual.

// Forma de una fila de circuito_matches. Las dos columnas opcionales son de las
// migraciones 026 y 027: sin ellas llegan sin definir y valen "no es retiro" y
// "no se sabe si es súper tie-break".
export interface PlayedMatchRow {
  participant_a_id: string | null
  participant_b_id: string | null
  winner_id: string | null
  score: string | null // siempre "lado A – lado B"
  is_walkover: boolean
  is_retirement?: boolean
  third_set_is_super_tiebreak?: boolean | null
}

export interface MatchTally {
  setsA: number
  setsB: number
  gamesA: number
  gamesB: number
}

export type MatchTallyResult =
  | { kind: "ok"; tally: MatchTally }
  // Solo hasta 2026: súper tie-break cortado por retiro.
  | { kind: "undecided" }
  | { kind: "unreadable" }

/** Set terminado: 6 con dos de diferencia, 7-5 o 7-6. */
export function isCompleteSet(a: number, b: number): boolean {
  const [hi, lo] = [Math.max(a, b), Math.min(a, b)]
  return (hi === 6 && lo <= 4) || (hi === 7 && (lo === 5 || lo === 6))
}

/** Súper tie-break terminado: a 10 con dos de diferencia. */
export function isCompleteSuperTiebreak(a: number, b: number): boolean {
  const [hi, lo] = [Math.max(a, b), Math.min(a, b)]
  return (hi === 10 && lo <= 8) || (hi > 10 && hi - lo === 2)
}

export function winnerSideOf(match: PlayedMatchRow): "A" | "B" | null {
  if (!match.winner_id) return null
  if (match.winner_id === match.participant_a_id) return "A"
  if (match.winner_id === match.participant_b_id) return "B"
  return null
}

/** "W.O." o "Ret.", en el renglón del que perdió (el que no se presentó o se retiró). */
export function matchEndingMark(match: PlayedMatchRow): { side: "A" | "B"; label: "W.O." | "Ret." } | null {
  const winner = winnerSideOf(match)
  if (!winner || (!match.is_walkover && !match.is_retirement)) return null
  return { side: winner === "A" ? "B" : "A", label: match.is_walkover ? "W.O." : "Ret." }
}

function parseSets(score: string | null): [number, number][] | null {
  const parts = score?.trim() ? score.trim().split(/\s+/) : []
  if (parts.length > 3) return null
  const sets: [number, number][] = []
  for (const part of parts) {
    // Un "7-6(4)" importado trae el detalle del tie-break: no cambia los games.
    const match = /^(\d+)-(\d+)(?:\(\d+\))?$/.exec(part)
    if (!match) return null
    sets.push([Number(match[1]), Number(match[2])])
  }
  return sets
}

// Sets y games de un partido de ZONA ya jugado.
//
// - W.O.: 6-0 6-0 para el ganador, sin mirar el marcador.
// - Súper tie-break: un set 7-6 para el que lo ganó; sus puntos no son games.
// - Retiro: suman como sets solo los completos, y como games todos los jugados.
//   Excepción desde 2027 (`cutSuperTiebreakCounts`, S6): el súper tie-break cortado
//   vale un set 7-6 para el que siguió, que puede no ser quien iba arriba.
//
// El tercer set es súper tie-break si el dato lo dice. Sin el dato (partidos
// anteriores a la migración 027) no se deduce del puntaje: vale el reglamento,
// que en las zonas juega siempre súper tie-break como tercer set.
export function zoneMatchTally(
  match: PlayedMatchRow,
  { cutSuperTiebreakCounts }: { cutSuperTiebreakCounts: boolean },
): MatchTallyResult {
  const winner = winnerSideOf(match)
  if (!winner) return { kind: "unreadable" }
  if (match.is_walkover) {
    return {
      kind: "ok",
      tally: winner === "A"
        ? { setsA: 2, setsB: 0, gamesA: 12, gamesB: 0 }
        : { setsA: 0, setsB: 2, gamesA: 0, gamesB: 12 },
    }
  }

  const sets = parseSets(match.score)
  if (!sets) return { kind: "unreadable" }
  const retired = match.is_retirement === true
  const marked = match.third_set_is_super_tiebreak ?? null

  const tally: MatchTally = { setsA: 0, setsB: 0, gamesA: 0, gamesB: 0 }
  for (const [i, [a, b]] of sets.entries()) {
    let games: [number, number] = [a, b]
    let complete = isCompleteSet(a, b)

    if (i === 2 && marked !== false) {
      // Si hubo retiro en el tercer set, el súper tie-break no terminó: un 7-6
      // son puntos parciales, no un set ganado.
      if (retired && !cutSuperTiebreakCounts) return { kind: "undecided" }
      // 7-6 es como se registra hoy un súper tie-break terminado.
      const finished = isCompleteSuperTiebreak(a, b) || (Math.max(a, b) === 7 && Math.min(a, b) === 6)
      // Sin la marca, un marcador importado puede venir anotado de otra forma
      // ("7-3"): alcanza con que tenga ganador.
      if (retired || finished || (marked === null && a !== b)) {
        games = (retired ? winner === "A" : a > b) ? [7, 6] : [6, 7]
        complete = true
      } else return { kind: "unreadable" }
    }

    if (complete) {
      if (games[0] > games[1]) tally.setsA++
      else tally.setsB++
    } else if (!retired || i !== sets.length - 1) return { kind: "unreadable" } // solo el último set puede quedar cortado
    tally.gamesA += games[0]
    tally.gamesB += games[1]
  }

  // Sin retiro, el ganador cargado tiene que haber ganado dos sets.
  if (!retired) {
    const [won, lost] = winner === "A" ? [tally.setsA, tally.setsB] : [tally.setsB, tally.setsA]
    if (won !== 2 || lost > 1) return { kind: "unreadable" }
  }
  return { kind: "ok", tally }
}
