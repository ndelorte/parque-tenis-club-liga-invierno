import { calculateZoneStandings, type ZoneMatchResult } from "./calculateZoneStandings"
import { generateBracket, selectDrawRule } from "./generateBracket"
import { computeRepechajeSlots } from "./repechajePlan"
import { usesRules2027 } from "./season"
import type { CircuitoFormatSpec, CircuitoParticipant, DrawFormatKind } from "./types"
import { buildZoneTable, decidedPlaces, toPlayedMatchRow, type ZoneRules } from "./zoneTable"

// Un partido del cuadro tal como está persistido (circuito_matches), con
// `position` para saber de qué partidos de la ronda anterior se alimenta.
export interface BracketSlotMatch {
  id: string
  bracket: "main" | "repechaje"
  round: number
  position: number
  zone: "A" | "B" | null
  participantAId: string | null
  participantBId: string | null
  winnerId: string | null
  score: string | null
  // Cómo terminó, para las posiciones de zona desde 2027 (matchTally.ts).
  isWalkover?: boolean
  isRetirement?: boolean
  thirdSetIsSuperTiebreak?: boolean | null
}

export interface SlotUpdate {
  matchId: string
  participantAId: string | null
  participantBId: string | null
  // true = el partido tenía un resultado cargado que ya no corresponde a
  // estos participantes (se corrigió un resultado anterior) → se borra.
  clearResult: boolean
}

// Recalcula TODOS los lugares derivados del cuadro (ganadores que avanzan,
// clasificados de zona, finalistas) desde los resultados cargados, en vez de
// avanzar un solo ganador por evento. Así corregir un resultado ya cargado
// propaga el cambio en cascada, y correrlo dos veces no cambia nada (si una
// escritura falla a mitad, el próximo submit lo deja consistente).
//
// Solo toca partidos cuyos participantes salen de otros partidos: la 1ª
// ronda de eliminación y los partidos de zona los fija el armado del cuadro.
//
// `rules`: año de la edición y lo que eligió el organizador en los empates. Desde 2027
// las posiciones de zona salen de buildZoneTable y un puesto empatado deja su lugar
// vacío; sin `rules`, o hasta 2026, de calculateZoneStandings.
export function computeSlotUpdates(
  format: DrawFormatKind,
  participants: CircuitoParticipant[],
  matches: BracketSlotMatch[],
  // Inscriptos "A confirmar": nunca entran al repechaje (repechajePlan.ts).
  repechajeExcluded: ReadonlySet<string> = new Set(),
  rules?: ZoneRules,
): SlotUpdate[] {
  const rules2027 = rules && usesRules2027(rules.year) ? rules : null
  const working = matches.map((m) => ({ ...m }))
  const updates: SlotUpdate[] = []

  const setSlots = (match: BracketSlotMatch | undefined, a: string | null, b: string | null) => {
    if (!match) return
    if (match.participantAId === a && match.participantBId === b) return
    const clearResult = match.winnerId !== null || match.score !== null
    // Desde 2027, si los dos son los mismos y cambió solo quién va arriba, el partido
    // ya jugado sigue valiendo y queda como está.
    if (rules2027 && clearResult && a !== null && match.participantAId === b && match.participantBId === a) return
    match.participantAId = a
    match.participantBId = b
    if (clearResult) {
      match.winnerId = null
      match.score = null
    }
    updates.push({ matchId: match.id, participantAId: a, participantBId: b, clearResult })
  }

  const round = (bracket: "main" | "repechaje", roundNumber: number) =>
    working
      .filter((m) => m.bracket === bracket && m.round === roundNumber)
      .sort((x, y) => x.position - y.position)

  switch (format) {
    case "single_elimination":
      syncSingleElimination(working, "main", round, setSlots)
      break
    case "round_robin_with_final":
      syncRoundRobinWithFinal(participants, round, setSlots, rules2027)
      break
    case "groups_then_knockout":
      syncGroupsThenKnockout(participants, round, setSlots, rules2027)
      break
    case "round_robin_pure":
      break
  }

  // El repechaje es siempre eliminación directa. Con eliminación simple en
  // el principal se llena con quienes pierden su primer partido
  // (repechajePlan.ts); si el repechaje existente tiene otra forma (armado
  // con el criterio anterior) se sigue como cuadro común.
  const repechajeSlots = format === "single_elimination" ? computeRepechajeSlots(working, new Map(participants.map((p) => [p.id, p.seed])), repechajeExcluded) : null
  if (repechajeSlots) {
    const byId = new Map(working.map((m) => [m.id, m]))
    for (const slots of repechajeSlots) setSlots(byId.get(slots.matchId), slots.participantAId, slots.participantBId)
  } else {
    syncSingleElimination(working, "repechaje", round, setSlots)
  }

  return updates
}

type RoundFn = (bracket: "main" | "repechaje", roundNumber: number) => BracketSlotMatch[]
type SetSlotsFn = (match: BracketSlotMatch | undefined, a: string | null, b: string | null) => void

// Ganador conocido de un partido. En la 1ª ronda, un partido con un solo
// participante es un bye: avanza sin jugarse. En rondas posteriores, un lugar
// vacío significa "todavía no definido", no bye.
function winnerOf(match: BracketSlotMatch | undefined): string | null {
  if (!match) return null
  if (match.winnerId) return match.winnerId
  if (match.round === 1 && match.participantAId && !match.participantBId) return match.participantAId
  return null
}

function syncSingleElimination(
  working: BracketSlotMatch[],
  bracket: "main" | "repechaje",
  round: RoundFn,
  setSlots: SetSlotsFn,
) {
  const maxRound = Math.max(0, ...working.filter((m) => m.bracket === bracket).map((m) => m.round))
  for (let r = 2; r <= maxRound; r++) {
    const previous = round(bracket, r - 1)
    const byPosition = new Map(previous.map((m) => [m.position, m]))
    for (const match of round(bracket, r)) {
      setSlots(
        match,
        winnerOf(byPosition.get(match.position * 2)),
        winnerOf(byPosition.get(match.position * 2 + 1)),
      )
    }
  }
}

function toZoneMatchResults(matches: BracketSlotMatch[]): ZoneMatchResult[] {
  return matches
    .filter((m) => m.winnerId && m.score && m.participantAId && m.participantBId)
    .map((m) => ({
      participantAId: m.participantAId!,
      participantBId: m.participantBId!,
      winnerId: m.winnerId!,
      score: m.score!,
    }))
}

// Los dos primeros de una zona, o null si la zona todavía no terminó. Desde 2027 cada
// uno puede estar sin definir: su lugar queda vacío.
function qualifiersIfComplete(
  zoneParticipants: CircuitoParticipant[],
  zoneMatches: BracketSlotMatch[],
  rules2027: ZoneRules | null,
): [string | null, string | null] | null {
  if (rules2027) {
    const table = buildZoneTable(
      zoneParticipants.map((p) => p.id),
      zoneMatches.map(toPlayedMatchRow),
      rules2027,
    )
    return table.firstPlace.kind === "in_play" ? null : decidedPlaces(table)
  }
  const completed = toZoneMatchResults(zoneMatches)
  const totalPossible = (zoneParticipants.length * (zoneParticipants.length - 1)) / 2
  if (zoneParticipants.length < 2 || completed.length < totalPossible) return null
  const [first, second] = calculateZoneStandings(zoneParticipants, completed)
  return [first.id, second.id]
}

// N=4: los 2 primeros de la zona juegan la final.
function syncRoundRobinWithFinal(
  participants: CircuitoParticipant[],
  round: RoundFn,
  setSlots: SetSlotsFn,
  rules2027: ZoneRules | null,
) {
  const [first, second] = qualifiersIfComplete(participants, round("main", 1), rules2027) ?? [null, null]
  const [finalMatch] = round("main", 2)
  setSlots(finalMatch, first, second)
}

// N=6-7: semis cruzadas (1°A vs 2°B, 1°B vs 2°A) cuando terminan las 2
// zonas; la final con los 2 ganadores de semi cuando terminan las 2 semis.
function syncGroupsThenKnockout(
  participants: CircuitoParticipant[],
  round: RoundFn,
  setSlots: SetSlotsFn,
  rules2027: ZoneRules | null,
) {
  const zoneMatches = round("main", 1)
  const qualifiersByZone = (["A", "B"] as const).map((zone) => {
    const matches = zoneMatches.filter((m) => m.zone === zone)
    const ids = new Set(matches.flatMap((m) => [m.participantAId, m.participantBId]).filter((id): id is string => !!id))
    // Con seed real: es el último criterio de desempate (OQ-37).
    const zoneParticipants = participants.filter((p) => ids.has(p.id))
    return qualifiersIfComplete(zoneParticipants, matches, rules2027)
  })
  const [zoneA, zoneB] = qualifiersByZone
  const bothZonesDone = zoneA && zoneB

  const semis = round("main", 2)
  setSlots(semis[0], bothZonesDone ? zoneA[0] : null, bothZonesDone ? zoneB[1] : null)
  setSlots(semis[1], bothZonesDone ? zoneB[0] : null, bothZonesDone ? zoneA[1] : null)

  const semiWinners = semis.map(winnerOf)
  const bothSemisDone = semis.length === 2 && semiWinners.every(Boolean)
  const [finalMatch] = round("main", 3)
  setSlots(finalMatch, bothSemisDone ? semiWinners[0] : null, bothSemisDone ? semiWinners[1] : null)
}

// ¿Este cuadro lo armó el motor del panel (generateBracket) para estos
// participantes? Los cuadros históricos importados de Challonge
// (scripts/import-challonge.ts) tienen otro orden/estructura y sus puntos
// vienen de la planilla del club: recalcular sus lugares o su ranking
// desde el panel rompería el historial. generateBracket es determinista,
// así que alcanza con regenerarlo y comparar la 1ª ronda (fijada al armar
// el cuadro) y la cantidad de partidos por ronda.
export function isPanelGeneratedBracket(
  participants: CircuitoParticipant[],
  matches: BracketSlotMatch[],
  spec: CircuitoFormatSpec,
): boolean {
  if (!selectDrawRule(participants.length, spec)) return false
  const expected = generateBracket(participants, spec)
  // El organizador puede intercambiar participantes de lugar (swapParticipants.ts):
  // el cuadro sigue siendo del panel si es el mismo armado salvo por quién
  // ocupa cada lugar, o sea si hay una correspondencia 1 a 1 entre los
  // participantes esperados y los reales.
  const expectedToActual = new Map<string, string>()
  const actualToExpected = new Map<string, string>()
  const sameParticipant = (expectedId: string | null, actualId: string | null) => {
    if (expectedId === null || actualId === null) return expectedId === actualId
    const mapped = expectedToActual.get(expectedId)
    const back = actualToExpected.get(actualId)
    if (mapped === undefined && back === undefined) {
      expectedToActual.set(expectedId, actualId)
      actualToExpected.set(actualId, expectedId)
      return true
    }
    return mapped === actualId && back === expectedId
  }
  const main = matches.filter((m) => m.bracket === "main")

  const maxRound = Math.max(0, ...main.map((m) => m.round))
  if (maxRound !== expected.rounds.length) return false

  return expected.rounds.every((expectedRound, roundIdx) => {
    const actual = main.filter((m) => m.round === roundIdx + 1).sort((x, y) => x.position - y.position)
    if (actual.length !== expectedRound.length) return false
    if (roundIdx > 0) return true
    return expectedRound.every((e, position) => {
      const a = actual[position]
      return (
        a.position === position &&
        a.zone === e.group &&
        sameParticipant(e.participantA?.id ?? null, a.participantAId) &&
        sameParticipant(e.participantB?.id ?? null, a.participantBId)
      )
    })
  })
}
