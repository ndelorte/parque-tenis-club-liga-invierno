// Posiciones de una zona con las reglas de 2027 (reglas-circuito-del-parque.md, S5):
// partidos ganados, diferencia de sets, diferencia de games. Si persiste el empate,
// entre dos define el partido entre ellos; entre tres o más, en el primero o el
// segundo puesto, elige el organizador en el panel, y hasta entonces está "a definir".
//
// Es el único cálculo desde 2027: lo usan la página, el avance del cuadro, los puntos y
// las imágenes que exporta el panel, en los torneos mensuales y en los Master. Hasta
// 2026 decide calculateZoneStandings (acá salen solo los sets que se muestran).

import { zoneMatchTally, type PlayedMatchRow } from "./matchTally"
import { usesRules2027 } from "./season"

/** Lo que eligió el organizador en un empate (migración 033). */
export interface ZoneTieChoice {
  tiedIds: readonly string[] // los empatados cuando eligió: con otros, la elección no vale
  pickedIds: readonly string[] // quiénes ocupan los puestos en juego, en orden
}

export interface ZoneRules {
  year: number // año de la edición
  // De toda la categoría: cada elección se reconoce por sus empatados.
  tieChoices: readonly ZoneTieChoice[]
}

export interface ZoneTableRow {
  id: string
  // Los empatados que esperan al organizador comparten el puesto.
  position: number
  played: number
  won: number
  lost: number
  setsWon: number
  setsLost: number
  gamesWon: number
  gamesLost: number
}

export type ZonePlace =
  | { kind: "in_play" }
  | { kind: "winner"; id: string }
  | { kind: "tie"; ids: string[] } // "Empate, a definir"
  // Depende de los sets o games de un partido con el marcador ilegible.
  | { kind: "score_pending"; ids: string[] }

/** Empate de tres o más en el primero o el segundo puesto: lo define el organizador. */
export interface OrganizerTie {
  ids: string[]
  places: number[] // los puestos en juego: [1, 2] o [2]
  pickedIds: string[] | null // null: falta elegir
}

export interface ZoneTable {
  rows: ZoneTableRow[]
  // Los dos que importan: pasan de zona o, con 5 inscriptos, son campeón y subcampeón.
  firstPlace: ZonePlace
  secondPlace: ZonePlace
  organizerTie: OrganizerTie | null
  uncountedMatches: PlayedMatchRow[] // jugados, con un marcador que no se puede contar
}

/** El primero o el segundo depende de marcadores que no se pueden contar. */
export interface PendingScore {
  ids: string[] // entre quiénes está
  matches: PlayedMatchRow[] // los que hay que corregir
}

const DECISIVE_PLACES = 2

/** De la forma que usan el motor del cuadro y los puntos a la de una fila de la base. */
export function toPlayedMatchRow(m: {
  participantAId: string | null
  participantBId: string | null
  winnerId: string | null
  score: string | null
  isWalkover?: boolean
  isRetirement?: boolean
  thirdSetIsSuperTiebreak?: boolean | null
}): PlayedMatchRow {
  return {
    participant_a_id: m.participantAId,
    participant_b_id: m.participantBId,
    winner_id: m.winnerId,
    score: m.score,
    is_walkover: m.isWalkover ?? false,
    is_retirement: m.isRetirement,
    third_set_is_super_tiebreak: m.thirdSetIsSuperTiebreak,
  }
}

const compare = (a: ZoneTableRow, b: ZoneTableRow) =>
  b.won - a.won ||
  b.setsWon - b.setsLost - (a.setsWon - a.setsLost) ||
  b.gamesWon - b.gamesLost - (a.gamesWon - a.gamesLost)

/**
 * En qué orden pasarle los inscriptos a buildZoneTable: así se listan los que están
 * iguales mientras se juega la zona. Con la zona terminada no influye.
 */
export function entryOrder(participants: readonly { id: string; seed: number | null }[]): string[] {
  const seedOf = (p: { seed: number | null }) => p.seed ?? Number.MAX_SAFE_INTEGER
  return participants.toSorted((a, b) => seedOf(a) - seedOf(b) || byId(a, b)).map((p) => p.id)
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id) => b.includes(id))

/** Lo elegido para ese empate, si es de los mismos y cubre los mismos puestos. */
function pickedFor(ids: readonly string[], places: readonly number[], choices: readonly ZoneTieChoice[]): string[] | null {
  const choice = choices.find((c) => sameSet(c.tiedIds, ids))
  if (!choice) return null
  const picked = [...new Set(choice.pickedIds)].filter((id) => ids.includes(id))
  return picked.length === places.length ? picked : null
}

export function buildZoneTable(
  participantIds: readonly string[],
  matches: readonly PlayedMatchRow[],
  rules: ZoneRules,
): ZoneTable {
  const rows = new Map<string, ZoneTableRow>(
    participantIds.map((id) => [
      id,
      { id, position: 0, played: 0, won: 0, lost: 0, setsWon: 0, setsLost: 0, gamesWon: 0, gamesLost: 0 },
    ]),
  )
  const winnerOfPair = new Map<string, string>()
  const pairKey = (a: string, b: string) => [a, b].sort().join("::")
  const uncountedMatches: PlayedMatchRow[] = []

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
    winnerOfPair.set(pairKey(a.id, b.id), match.winner_id)
    const [winner, loser] = match.winner_id === a.id ? [a, b] : [b, a]
    winner.played++
    loser.played++
    winner.won++
    loser.lost++

    const result = zoneMatchTally(match, { cutSuperTiebreakCounts: usesRules2027(rules.year) })
    if (result.kind !== "ok") {
      uncountedMatches.push(match)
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

  const total = (participantIds.length * (participantIds.length - 1)) / 2
  if (total === 0 || winnerOfPair.size < total) {
    const sorted = [...rows.values()].sort(compare)
    sorted.forEach((row, i) => (row.position = i + 1))
    return { rows: sorted, firstPlace: { kind: "in_play" }, secondPlace: { kind: "in_play" }, organizerTie: null, uncountedMatches }
  }
  // Los iguales van por id: no decide nada, pero la página y la imagen los listan en el
  // mismo orden sin importar cómo llegaron. Qué número llevan está en OQ-82.
  const sorted = [...rows.values()].sort((a, b) => compare(a, b) || byId(a, b))

  const ordered: ZoneTableRow[] = []
  let organizerTie: OrganizerTie | null = null
  while (ordered.length < sorted.length) {
    const start = ordered.length
    let group = sorted.slice(start).filter((r) => compare(sorted[start], r) === 0)
    if (group.length === 2) {
      const winner = winnerOfPair.get(pairKey(group[0].id, group[1].id))
      if (group[1].id === winner) group.reverse()
    } else if (group.length > 2 && start < DECISIVE_PLACES) {
      const ids = group.map((r) => r.id)
      const places = [1, 2].filter((place) => place > start)
      const pickedIds = pickedFor(ids, places, rules.tieChoices)
      organizerTie = { ids, places, pickedIds }
      if (pickedIds) {
        group = [...pickedIds.map((id) => group.find((r) => r.id === id)!), ...group.filter((r) => !pickedIds.includes(r.id))]
      }
    }
    const shared = organizerTie !== null && !organizerTie.pickedIds && organizerTie.ids.includes(group[0].id)
    group.forEach((row, i) => (row.position = shared ? start + 1 : start + i + 1))
    ordered.push(...group)
  }

  const place = (index: number): ZonePlace => {
    const row = ordered[index]
    // Un partido sin contar importa solo si hay otros con los mismos ganados.
    const level = ordered.filter((r) => r.won === row.won)
    if (level.length > 1 && level.some((r) => uncountedMatches.some((m) => playsIn(m, r.id)))) {
      return { kind: "score_pending", ids: level.map((r) => r.id) }
    }
    return organizerTie && !organizerTie.pickedIds && organizerTie.ids.includes(row.id)
      ? { kind: "tie", ids: organizerTie.ids }
      : { kind: "winner", id: row.id }
  }
  const [firstPlace, secondPlace] = [place(0), place(1)]
  // Con un marcador que no se puede contar no se sabe quiénes empataron: no se elige.
  const askable = firstPlace.kind !== "score_pending" && secondPlace.kind !== "score_pending"
  return { rows: ordered, firstPlace, secondPlace, organizerTie: askable ? organizerTie : null, uncountedMatches }
}

const playsIn = (match: PlayedMatchRow, id: string) => match.participant_a_id === id || match.participant_b_id === id

export function pendingScore({
  firstPlace,
  secondPlace,
  uncountedMatches,
}: Pick<ZoneTable, "firstPlace" | "secondPlace" | "uncountedMatches">): PendingScore | null {
  const ids = [...new Set([firstPlace, secondPlace].flatMap((p) => (p.kind === "score_pending" ? p.ids : [])))]
  return ids.length > 0 ? { ids, matches: uncountedMatches.filter((m) => ids.some((id) => playsIn(m, id))) } : null
}

/** Los dos primeros, en orden, o null en el que todavía no está definido. */
export function decidedPlaces({ firstPlace, secondPlace }: Pick<ZoneTable, "firstPlace" | "secondPlace">): [string | null, string | null] {
  const id = (place: ZonePlace) => (place.kind === "winner" ? place.id : null)
  return [id(firstPlace), id(secondPlace)]
}
