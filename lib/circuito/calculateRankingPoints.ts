import type { CircuitoParticipant, DrawFormatKind } from "./types"
import { calculateZoneStandings, type ZoneMatchResult } from "./calculateZoneStandings"
import { pointsForInstance, type CircuitoInstance } from "./pointsTable"
import { normalizeZoneMatches } from "./normalizeZoneMatches"
import { buildZoneTable, decidedPlaces, toPlayedMatchRow, type ZoneRules } from "./zoneTable"

export interface CircuitoBracketMatchResult {
  bracket: "main" | "repechaje"
  round: number
  position?: number // orden dentro de la ronda (para reconstruir imports de Challonge)
  zone: "A" | "B" | null
  participantAId: string | null
  participantBId: string | null
  winnerId: string | null
  score: string | null
  // Cómo terminó: solo lo usa la regla de 2027.
  isWalkover?: boolean
  isRetirement?: boolean
  thirdSetIsSuperTiebreak?: boolean | null
}

/**
 * W.O., pase libre y zonas desde 2027 (reglas-circuito-del-parque.md, "Ranking y
 * Carrera"). Los torneos de 2026 no la llevan: siguen con la regla de siempre.
 */
export interface Rules2027 {
  inPlay: boolean // la categoría no terminó: valen los puntos en vivo
  // Lugares sin jugador ("A confirmar"): ganarles cuenta como pase libre (OQ-43).
  withoutPlayer: ReadonlySet<string>
  zones: ZoneRules // año y lo que eligió el organizador en los empates de zona
}

export interface CalculateRankingPointsInput {
  format: DrawFormatKind
  participants: CircuitoParticipant[]
  matches: CircuitoBracketMatchResult[] // todos los partidos de la categoría (main + repechaje)
  isGrandSlam: boolean
  // Modo "en vivo" (lib/circuito/livePoints.ts): además de la instancia final,
  // cada participante suma la instancia que ya tiene asegurada — quien gana
  // un partido (o pasa por bye) suma ya los puntos de la ronda a la que llegó,
  // sin esperar a perder. Nunca resta: queda el mayor de los dos.
  live?: boolean
  rules2027?: Rules2027 // con esta regla, `live` no se usa
}

// Puntos por participante según la instancia alcanzada. El repechaje nunca
// suma (reglas-circuito-del-parque.md) — solo se leen los partidos del
// cuadro principal. Si una parte del cuadro todavía no terminó de jugarse,
// esos participantes quedan sin instancia asignada (0 puntos por ahora):
// las posiciones de instancia son por definición finales, no se puede
// derivar "3° de la zona" sin que la zona haya terminado.
export function calculateRankingPoints(input: CalculateRankingPointsInput): Map<string, number> {
  const { format, participants, isGrandSlam } = input
  // Imports de Challonge en formatos de zona: se reconstruye zona / semis / final.
  const matches = normalizeZoneMatches(format, input.matches)
  const mainMatches = matches.filter((m) => m.bracket === "main")
  const instances = new Map<string, CircuitoInstance>()

  switch (format) {
    case "round_robin_pure":
      resolveRoundRobinPure(participants, mainMatches, instances, input.rules2027?.zones)
      break
    case "round_robin_with_final":
      resolveRoundRobinWithFinal(participants, mainMatches, instances)
      break
    case "groups_then_knockout":
      resolveGroupsThenKnockout(participants, mainMatches, instances)
      break
    case "single_elimination":
      resolveSingleElimination(mainMatches, instances)
      break
  }

  if (input.rules2027) return pointsUnder2027(input, input.rules2027, mainMatches, instances)

  const guaranteed = input.live ? resolveGuaranteedInstances(format, mainMatches) : new Map<string, CircuitoInstance>()

  const points = new Map<string, number>()
  for (const p of participants) {
    const instance = instances.get(p.id)
    const floor = guaranteed.get(p.id)
    const finalPoints = instance ? pointsForInstance(instance, isGrandSlam) : 0
    const floorPoints = floor ? pointsForInstance(floor, isGrandSlam) : 0
    points.set(p.id, Math.max(finalPoints, floorPoints))
  }
  return points
}

// Regla de 2027. En vivo suma quien ya jugó un partido, por la ronda a la que
// llegó; en las zonas, recién desde semifinales o final, y durante la zona nadie:
// quien queda afuera suma cuando esa ronda ya tiene a todos sus participantes (S4).
// Al terminar valen los puntos finales, menos para quien no jugó ningún partido y, en
// eliminación, para quien no se presentó al primero (S3). Es W.O. solo el marcado, nunca
// un 6-0 6-0.
function pointsUnder2027(
  { format, participants, isGrandSlam }: CalculateRankingPointsInput,
  { inPlay, withoutPlayer }: Rules2027,
  mainMatches: CircuitoBracketMatchResult[],
  instances: Map<string, CircuitoInstance>,
): Map<string, number> {
  const valueOf = (instance: CircuitoInstance | undefined) => (instance ? pointsForInstance(instance, isGrandSlam) : 0)
  const { played, noShows } = attendanceOf(format, participants, mainMatches, withoutPlayer)
  const adds = (id: string) => played.has(id) && !noShows.has(id)

  if (!inPlay) {
    return new Map(participants.map((p) => [p.id, adds(p.id) ? valueOf(instances.get(p.id)) : 0]))
  }

  const outOfZone = format === "single_elimination" ? new Set<string>() : eliminatedInZone(participants, mainMatches)

  const counted = format === "single_elimination" ? mainMatches : mainMatches.filter((m) => m.round > 1)
  const reached = resolveGuaranteedInstances(format, counted)
  return new Map(
    participants.map((p) => {
      if (outOfZone.has(p.id)) return [p.id, adds(p.id) ? valueOf("round_of_32_plus") : 0]
      return [p.id, played.has(p.id) && reached.has(p.id) ? Math.max(valueOf(reached.get(p.id)), valueOf(instances.get(p.id))) : 0]
    }),
  )
}

/** Quiénes jugaron algún partido y quiénes no se presentaron al primero (S3). */
export interface CategoryAttendance {
  played: ReadonlySet<string>
  noShows: ReadonlySet<string>
}

/** El criterio de pointsUnder2027, para quien necesita saber quién jugó y no los puntos (Parque Coin). */
export function categoryAttendance({
  format,
  participants,
  matches,
  rules2027,
}: Pick<CalculateRankingPointsInput, "format" | "participants" | "matches"> & { rules2027: Rules2027 }): CategoryAttendance {
  const mainMatches = normalizeZoneMatches(format, matches).filter((m) => m.bracket === "main")
  return attendanceOf(format, participants, mainMatches, rules2027.withoutPlayer)
}

function attendanceOf(
  format: DrawFormatKind,
  participants: CircuitoParticipant[],
  mainMatches: CircuitoBracketMatchResult[],
  withoutPlayer: ReadonlySet<string>,
): CategoryAttendance {
  const played = mainMatches
    .filter((m) => loserOf(m) !== null && !m.isWalkover)
    .flatMap((m) => [m.participantAId!, m.participantBId!])
  return {
    played: new Set(played),
    // En una zona los partidos no tienen orden: solo cuenta haber jugado alguno (OQ-86).
    noShows: format === "single_elimination" ? firstMatchNoShows(participants, mainMatches, withoutPlayer) : new Set(),
  }
}

// Quiénes quedaron afuera en la zona: nadie, hasta que las semifinales (o la final, con
// 4 inscriptos) tienen a todos sus participantes.
function eliminatedInZone(participants: CircuitoParticipant[], mainMatches: CircuitoBracketMatchResult[]): Set<string> {
  const next = mainMatches.filter((m) => m.round === 2).flatMap((m) => [m.participantAId, m.participantBId])
  if (next.length === 0 || next.includes(null)) return new Set()
  return new Set(participants.map((p) => p.id).filter((id) => !next.includes(id)))
}

// Quiénes no se presentaron a su primer partido de un cuadro de eliminación.
function firstMatchNoShows(
  participants: CircuitoParticipant[],
  mainMatches: CircuitoBracketMatchResult[],
  withoutPlayer: ReadonlySet<string>,
): Set<string> {
  const lostByWalkover = (m: CircuitoBracketMatchResult, id: string) => !!m.isWalkover && loserOf(m) === id
  const noShows = new Set<string>()
  for (const { id } of participants) {
    const [first] = mainMatches
      .filter((m) => m.participantAId && m.participantBId && (m.participantAId === id || m.participantBId === id))
      .filter((m) => !withoutPlayer.has(m.participantAId === id ? m.participantBId! : m.participantAId!))
      .sort((a, b) => a.round - b.round)
    if (first && lostByWalkover(first, id)) noShows.add(id)
  }
  return noShows
}

// Instancia mínima asegurada por cada participante del cuadro principal:
// - jugó (ganó o perdió) un partido de una ronda → mínimo, lo que da perder
//   en esa ronda;
// - está ubicado en una ronda posterior a la 1ª (llegó ganando o por bye) →
//   mínimo, lo que da perder en esa ronda.
// Los lugares de rondas posteriores los completa syncBracketSlots.ts desde
// los resultados cargados, así que reflejan quién avanzó.
function resolveGuaranteedInstances(
  format: DrawFormatKind,
  mainMatches: CircuitoBracketMatchResult[],
): Map<string, CircuitoInstance> {
  const totalRounds = mainMatches.reduce((max, m) => Math.max(max, m.round), 0)
  const guaranteed = new Map<string, CircuitoInstance>()
  const raise = (id: string | null, instance: CircuitoInstance | null) => {
    if (!id || !instance) return
    const current = guaranteed.get(id)
    if (!current || INSTANCE_RANK[instance] > INSTANCE_RANK[current]) guaranteed.set(id, instance)
  }

  for (const m of mainMatches) {
    const played = !!m.winnerId && !!m.participantAId && !!m.participantBId
    if (m.round === 1 && !played) continue
    const instance = instanceForLosingRound(format, m.round, totalRounds)
    raise(m.participantAId, instance)
    raise(m.participantBId, instance)
  }
  return guaranteed
}

const INSTANCE_RANK: Record<CircuitoInstance, number> = {
  round_of_32_plus: 0,
  round_of_16: 1,
  quarterfinalist: 2,
  semifinalist: 3,
  runner_up: 4,
  champion: 5,
}

// Instancia de quien pierde en la ronda `round` del cuadro principal. En
// round_robin_pure no hay rondas eliminatorias: perder un partido de zona
// asegura solo "16vos o más".
function instanceForLosingRound(format: DrawFormatKind, round: number, totalRounds: number): CircuitoInstance | null {
  switch (format) {
    case "round_robin_pure":
      return "round_of_32_plus"
    case "round_robin_with_final":
      return round === 1 ? "round_of_32_plus" : "runner_up"
    case "groups_then_knockout":
      if (round === 1) return "round_of_32_plus"
      return round === 2 ? "semifinalist" : "runner_up"
    case "single_elimination":
      return round === totalRounds ? "runner_up" : instanceFromRoundsBeforeFinal(totalRounds - round)
  }
}

function toZoneMatches(matches: CircuitoBracketMatchResult[]): ZoneMatchResult[] {
  return matches
    .filter((m) => m.winnerId && m.score && m.participantAId && m.participantBId)
    .map((m) => ({
      participantAId: m.participantAId!,
      participantBId: m.participantBId!,
      winnerId: m.winnerId!,
      score: m.score!,
    }))
}

function loserOf(match: CircuitoBracketMatchResult): string | null {
  if (!match.winnerId || !match.participantAId || !match.participantBId) return null
  return match.winnerId === match.participantAId ? match.participantBId : match.participantAId
}

// N=5: todo el resultado sale de la tabla de la zona única, sin final.
function resolveRoundRobinPure(
  participants: CircuitoParticipant[],
  mainMatches: CircuitoBracketMatchResult[],
  instances: Map<string, CircuitoInstance>,
  rules2027?: ZoneRules,
) {
  const zoneMatches = mainMatches.filter((m) => m.round === 1)
  if (rules2027) {
    const table = buildZoneTable(
      participants.map((p) => p.id),
      zoneMatches.map(toPlayedMatchRow),
      rules2027,
    )
    const [first, second] = decidedPlaces(table)
    if (!first || !second) return
    for (const p of participants) {
      instances.set(p.id, p.id === first ? "champion" : p.id === second ? "runner_up" : "round_of_32_plus")
    }
    return
  }
  const totalPossible = (participants.length * (participants.length - 1)) / 2
  const completed = toZoneMatches(zoneMatches)
  if (completed.length < totalPossible) return

  const standings = calculateZoneStandings(participants, completed)
  instances.set(standings[0].id, "champion")
  instances.set(standings[1].id, "runner_up")
  for (const p of standings.slice(2)) instances.set(p.id, "round_of_32_plus")
}

// N=4: la zona define quiénes juegan la final; la final real decide campeón/subcampeón.
function resolveRoundRobinWithFinal(
  participants: CircuitoParticipant[],
  mainMatches: CircuitoBracketMatchResult[],
  instances: Map<string, CircuitoInstance>,
) {
  const zoneMatches = mainMatches.filter((m) => m.round === 1)
  const totalPossible = (participants.length * (participants.length - 1)) / 2
  const completed = toZoneMatches(zoneMatches)
  const final = mainMatches.find((m) => m.round === 2)
  if (completed.length === totalPossible) {
    // Los que no juegan la final suman "16vos o más". Se toma a quienes
    // efectivamente la juegan (en datos importados pueden no ser los 2
    // primeros de la tabla por el desempate); sin final definida, los 3° y 4°.
    if (final?.participantAId && final.participantBId) {
      for (const p of participants) {
        if (p.id !== final.participantAId && p.id !== final.participantBId) instances.set(p.id, "round_of_32_plus")
      }
    } else {
      const standings = calculateZoneStandings(participants, completed)
      for (const p of standings.slice(2)) instances.set(p.id, "round_of_32_plus")
    }
  }

  if (!final) return
  const loserId = loserOf(final)
  if (final.winnerId && loserId) {
    instances.set(final.winnerId, "champion")
    instances.set(loserId, "runner_up")
  }
}

// N=6-7: dos zonas → semis cruzadas → final. Sin partido de 3er puesto.
function resolveGroupsThenKnockout(
  participants: CircuitoParticipant[],
  mainMatches: CircuitoBracketMatchResult[],
  instances: Map<string, CircuitoInstance>,
) {
  for (const zone of ["A", "B"] as const) {
    const zoneMatchesRaw = mainMatches.filter((m) => m.round === 1 && m.zone === zone)
    if (zoneMatchesRaw.length === 0) continue

    const zoneParticipantIds = new Set(zoneMatchesRaw.flatMap((m) => [m.participantAId, m.participantBId]))
    const zoneParticipants = participants.filter((p) => zoneParticipantIds.has(p.id))
    const totalPossible = (zoneParticipants.length * (zoneParticipants.length - 1)) / 2
    const completed = toZoneMatches(zoneMatchesRaw)
    if (completed.length < totalPossible) continue

    // Con las semis ya definidas, no suman "16vos o más" los que no las juegan
    // (en datos importados pueden no ser los 2 primeros de la tabla por el
    // desempate); si todavía no se definieron, los 3° en adelante de la zona.
    const semiIds = new Set(
      mainMatches.filter((m) => m.round === 2).flatMap((m) => [m.participantAId, m.participantBId]).filter(Boolean),
    )
    if (semiIds.size > 0) {
      for (const p of zoneParticipants) if (!semiIds.has(p.id)) instances.set(p.id, "round_of_32_plus")
    } else {
      const standings = calculateZoneStandings(zoneParticipants, completed)
      for (const p of standings.slice(2)) instances.set(p.id, "round_of_32_plus")
    }
  }

  for (const semi of mainMatches.filter((m) => m.round === 2)) {
    const loserId = loserOf(semi)
    if (loserId) instances.set(loserId, "semifinalist")
  }

  const final = mainMatches.find((m) => m.round === 3)
  if (final) {
    const loserId = loserOf(final)
    if (final.winnerId && loserId) {
      instances.set(final.winnerId, "champion")
      instances.set(loserId, "runner_up")
    }
  }
}

// N=8+: la instancia depende solo de la profundidad del cuadro — sin
// standings, cada partido real (no-bye) tiene un ganador y un perdedor.
function resolveSingleElimination(
  mainMatches: CircuitoBracketMatchResult[],
  instances: Map<string, CircuitoInstance>,
) {
  const totalRounds = mainMatches.reduce((max, m) => Math.max(max, m.round), 0)
  if (totalRounds === 0) return

  for (const match of mainMatches) {
    const loserId = loserOf(match) // null en byes o partidos sin jugar todavía
    if (!loserId || !match.winnerId) continue

    if (match.round === totalRounds) {
      instances.set(match.winnerId, "champion")
      instances.set(loserId, "runner_up")
    } else {
      instances.set(loserId, instanceFromRoundsBeforeFinal(totalRounds - match.round))
    }
  }
}

function instanceFromRoundsBeforeFinal(roundsBeforeFinal: number): CircuitoInstance {
  if (roundsBeforeFinal === 1) return "semifinalist"
  if (roundsBeforeFinal === 2) return "quarterfinalist"
  if (roundsBeforeFinal === 3) return "round_of_16"
  return "round_of_32_plus"
}
