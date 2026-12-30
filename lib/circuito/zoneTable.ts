// Tabla de posiciones de una zona con las reglas de 2027
// (reglas-circuito-del-parque.md, D44): partidos ganados, diferencia de sets,
// diferencia de games. Si con la zona terminada persiste el empate en el primer
// puesto, "Empate, a definir": no pasa nadie.
//
// calculateZoneStandings (2026) suma dos criterios más, partido entre ellos y
// preclasificación, y sigue decidiendo el avance del cuadro y los puntos.

import { zoneMatchTally, type PlayedMatchRow } from "./matchTally"

export interface ZoneTableRow {
  id: string
  // Los empatados en el primer puesto de una zona terminada son todos 1.º.
  position: number
  played: number
  won: number
  lost: number
  setsWon: number
  setsLost: number
  gamesWon: number
  gamesLost: number
}

export type ZoneFirstPlace =
  | { kind: "in_play" }
  | { kind: "winner"; id: string }
  | { kind: "tie"; ids: string[] } // "Empate, a definir"
  // El primer puesto depende de los sets o games de un partido que no se puede
  // contar: súper tie-break cortado por retiro (OQ-60) o marcador ilegible.
  | { kind: "score_pending"; ids: string[] }

export interface ZoneTable {
  rows: ZoneTableRow[]
  firstPlace: ZoneFirstPlace
  // Grupos que siguen iguales en los tres criterios, en cualquier puesto, con
  // la zona terminada. Fuera del primero no está decidido qué hacer (OQ-61):
  // entre ellos queda el orden de entrada, que no es un criterio deportivo.
  ties: string[][]
}

const compare = (a: ZoneTableRow, b: ZoneTableRow) =>
  b.won - a.won ||
  b.setsWon - b.setsLost - (a.setsWon - a.setsLost) ||
  b.gamesWon - b.gamesLost - (a.gamesWon - a.gamesLost)

export function buildZoneTable(participantIds: readonly string[], matches: readonly PlayedMatchRow[]): ZoneTable {
  const rows = new Map<string, ZoneTableRow>(
    participantIds.map((id) => [
      id,
      { id, position: 0, played: 0, won: 0, lost: 0, setsWon: 0, setsLost: 0, gamesWon: 0, gamesLost: 0 },
    ]),
  )
  const playedPairs = new Set<string>()
  const uncounted = new Set<string>() // participantes con un partido sin sets ni games

  for (const match of matches) {
    if (!match.winner_id) continue
    const a = rows.get(match.participant_a_id ?? "")
    const b = rows.get(match.participant_b_id ?? "")
    if (!a || !b || (match.winner_id !== a.id && match.winner_id !== b.id)) {
      console.error(
        `[buildZoneTable] partido con participantes o ganador que no son de la zona (${match.participant_a_id} / ${match.participant_b_id}): se ignora`,
      )
      continue
    }
    playedPairs.add([a.id, b.id].sort().join("::"))
    const [winner, loser] = match.winner_id === a.id ? [a, b] : [b, a]
    winner.played++
    loser.played++
    winner.won++
    loser.lost++

    const result = zoneMatchTally(match)
    if (result.kind !== "ok") {
      uncounted.add(a.id).add(b.id)
      console.error(`[buildZoneTable] marcador "${match.score}" sin contar (${result.kind}): no suma sets ni games`)
      continue
    }
    const { setsA, setsB, gamesA, gamesB } = result.tally
    a.setsWon += setsA
    a.setsLost += setsB
    a.gamesWon += gamesA
    a.gamesLost += gamesB
    b.setsWon += setsB
    b.setsLost += setsA
    b.gamesWon += gamesB
    b.gamesLost += gamesA
  }

  const sorted = [...rows.values()].sort(compare)
  const total = (participantIds.length * (participantIds.length - 1)) / 2
  const complete = total > 0 && playedPairs.size === total

  const ties: string[][] = []
  if (complete) {
    for (let i = 0; i < sorted.length; ) {
      const group = sorted.slice(i).filter((r) => compare(sorted[i], r) === 0)
      if (group.length > 1) ties.push(group.map((r) => r.id))
      i += group.length
    }
  }

  const firstPlace = resolveFirstPlace(sorted, complete, uncounted)
  const tiedFirst = new Set(firstPlace.kind === "tie" ? firstPlace.ids : [])
  sorted.forEach((row, i) => {
    row.position = tiedFirst.has(row.id) ? 1 : i + 1
  })
  return { rows: sorted, firstPlace, ties }
}

function resolveFirstPlace(sorted: ZoneTableRow[], complete: boolean, uncounted: Set<string>): ZoneFirstPlace {
  if (!complete) return { kind: "in_play" }
  // Un partido sin contar importa solo si los de arriba empataron en ganados.
  const level = sorted.filter((r) => r.won === sorted[0].won)
  if (level.length > 1 && level.some((r) => uncounted.has(r.id))) {
    return { kind: "score_pending", ids: level.map((r) => r.id) }
  }
  const tied = sorted.filter((r) => compare(sorted[0], r) === 0)
  return tied.length > 1 ? { kind: "tie", ids: tied.map((r) => r.id) } : { kind: "winner", id: sorted[0].id }
}
