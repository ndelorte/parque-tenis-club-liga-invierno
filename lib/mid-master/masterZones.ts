// Posiciones de las zonas del Mid Master y del Final Master, y quiénes pasan a
// semifinales. Lo usan la página, el panel, la asignación de semifinalistas y la imagen
// que exporta el panel. Hasta 2026 decide calculateZoneStandings; desde 2027 el mismo
// cálculo que los torneos mensuales (lib/circuito/zoneTable.ts, S5).

import type { PlayedMatchRow } from "@/lib/circuito/matchTally"
import { usesRules2027 } from "@/lib/circuito/season"
import { buildZoneTable, decidedPlaces, pendingScore, type OrganizerTie, type PendingScore, type ZoneRules } from "@/lib/circuito/zoneTable"
import type { ZoneScoreProblem, ZoneTieView } from "@/lib/circuito/zoneTies"
import type { DbMmMatch, DbMmParticipant } from "@/lib/data/mid-master/types"
import { calculateZoneStandings, type ZoneStandingRow } from "./calculateZoneStandings"

export interface MasterZone {
  standings: ZoneStandingRow[]
  // Primero y segundo. null: todavía no se sabe. Hasta 2026, los dos de arriba de la
  // tabla aunque falten partidos (el panel los asigna a pedido).
  firstTwo: [string | null, string | null]
  tie: OrganizerTie | null // lo define el organizador, desde 2027
  pendingScore: PendingScore | null // no se sabe quiénes pasan hasta corregir un marcador, desde 2027
}

function toPlayedMatchRow(m: DbMmMatch): PlayedMatchRow {
  return {
    participant_a_id: m.participant_1_id,
    participant_b_id: m.participant_2_id,
    winner_id: m.winner_participant_id,
    score: m.score,
    is_walkover: m.is_walkover === true || m.status === "walkover",
  }
}

/** Una zona. `matches`: solo los de esa zona. */
export function buildMasterZone(participants: DbMmParticipant[], matches: DbMmMatch[], rules: ZoneRules): MasterZone {
  if (!usesRules2027(rules.year)) {
    const standings = calculateZoneStandings(participants, matches)
    return {
      standings,
      firstTwo: [standings[0]?.participantId ?? null, standings[1]?.participantId ?? null],
      tie: null,
      pendingScore: null,
    }
  }
  const table = buildZoneTable(
    participants.map((p) => p.id),
    matches.map(toPlayedMatchRow),
    rules,
  )
  const firstTwo = decidedPlaces(table)
  const inPlay = table.firstPlace.kind === "in_play"
  return {
    firstTwo,
    tie: table.organizerTie,
    pendingScore: pendingScore(table),
    standings: table.rows.map((r, i) => ({
      participantId: r.id,
      position: r.position,
      played: r.played,
      won: r.won,
      lost: r.lost,
      setsWon: r.setsWon,
      setsLost: r.setsLost,
      setsDiff: r.setsWon - r.setsLost,
      gamesWon: r.gamesWon,
      gamesLost: r.gamesLost,
      gamesDiff: r.gamesWon - r.gamesLost,
      advances: inPlay ? i < 2 : firstTwo.includes(r.id),
    })),
  }
}

/** Los empatados que esperan al organizador, o null. */
export const pendingTie = ({ tie }: Pick<MasterZone, "tie">): string[] | null => (tie && !tie.pickedIds ? tie.ids : null)

/** Los empates de las dos zonas, resueltos o no, para el panel. */
export function masterZoneTies(zoneA: MasterZone, zoneB: MasterZone): ZoneTieView[] {
  return [
    ...(zoneA.tie ? [{ zone: "A" as const, tie: zoneA.tie }] : []),
    ...(zoneB.tie ? [{ zone: "B" as const, tie: zoneB.tie }] : []),
  ]
}

/** Las zonas en las que hay que corregir un marcador para saber quiénes pasan, para el panel. */
export function masterScoreProblems(zoneA: MasterZone, zoneB: MasterZone): ZoneScoreProblem[] {
  return [
    ...(zoneA.pendingScore ? [{ zone: "A" as const, matches: zoneA.pendingScore.matches }] : []),
    ...(zoneB.pendingScore ? [{ zone: "B" as const, matches: zoneB.pendingScore.matches }] : []),
  ]
}
