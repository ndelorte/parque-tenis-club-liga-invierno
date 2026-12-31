// En qué ronda está una categoría del Circuito: la más temprana que tenga
// partidos sin jugar. Con un finalista definido y una semifinal pendiente sigue
// en "Semifinales"; pasa a "Final" con los dos finalistas. Estados propios: "Sin
// sortear", "Zonas" y "Finalizado".
//
// categoryStatus (el de las pantallas actuales) cuenta lo mismo de otra forma
// ("3 de 6 partidos", campeón) y queda igual.
//
// Solo mira el cuadro principal: el repechaje no define la ronda (OQ-72).

import { bracketRoundLabel } from "./bracketTree"
import { CIRCUITO_FORMAT_SPEC } from "./formatSpec"
import { selectDrawRule } from "./generateBracket"
import type { ScheduleRow } from "./matchSchedule"
import type { PlayedMatchRow } from "./matchTally"
import { normalizeZoneMatches } from "./normalizeZoneMatches"
import { usesRules2027 } from "./season"
import { buildZoneTable, type ZoneRules, type ZoneTieChoice } from "./zoneTable"

// Forma de una fila de circuito_matches.
export interface CategoryMatchRow extends PlayedMatchRow, ScheduleRow {
  id: string
  bracket: "main" | "repechaje"
  round_number: number
  position: number
  zone: "A" | "B" | null
}

export type CategoryRound =
  | { kind: "not_drawn"; label: string }
  | { kind: "zones"; label: string }
  // roundsToFinal: 0 = final, 1 = semifinales, 2 = cuartos, 3 = octavos, 4 = 16avos…
  | { kind: "elimination"; roundsToFinal: number; label: string }
  | { kind: "finished"; label: string }

export interface StagedMatch<M extends CategoryMatchRow> {
  match: M
  round: CategoryRound
}

export interface CategoryProgress<M extends CategoryMatchRow> {
  round: CategoryRound
  // Partidos del cuadro principal, cada uno con su ronda.
  matches: StagedMatch<M>[]
  // Las zonas terminaron, pero falta definir el primero o el segundo de alguna
  // ("Empate, a definir"): los cruces de semifinal y final todavía no están completos.
  waitingForZone: boolean
}

export interface CategoryProgressInput<M extends CategoryMatchRow> {
  year: number // año de la edición: decide qué reglas de zona valen
  drawSize: number | null
  matches: readonly M[]
  tieChoices: readonly ZoneTieChoice[] // empates de zona que resolvió el organizador
}

const NOT_DRAWN: CategoryRound = { kind: "not_drawn", label: "Sin sortear" }
const ZONES: CategoryRound = { kind: "zones", label: "Zonas" }
const FINISHED: CategoryRound = { kind: "finished", label: "Finalizado" }

function elimination(roundNumber: number, totalRounds: number): CategoryRound {
  return {
    kind: "elimination",
    roundsToFinal: totalRounds - roundNumber,
    label: bracketRoundLabel(roundNumber, totalRounds),
  }
}
const SEMIFINALS = elimination(1, 2)
const FINAL = elimination(2, 2)

// Lugar con pase libre: en la 1.ª ronda, un partido sin los dos participantes
// no se juega. En las demás, un lugar vacío es un cruce que espera rival.
export function isPlayable(match: CategoryMatchRow): boolean {
  return match.round_number > 1 || (match.participant_a_id !== null && match.participant_b_id !== null)
}

export function categoryProgress<M extends CategoryMatchRow>({
  year,
  drawSize,
  matches,
  tieChoices,
}: CategoryProgressInput<M>): CategoryProgress<M> {
  const main = matches.filter((m) => m.bracket === "main")
  const rule = drawSize ? selectDrawRule(drawSize, CIRCUITO_FORMAT_SPEC) : null
  if (!drawSize || !rule || main.length === 0) return { round: NOT_DRAWN, matches: [], waitingForZone: false }

  if (rule.format === "single_elimination") return eliminationProgress(main)

  // Los importados de Challonge no numeran zona, semifinal y final como el
  // panel: se reconstruyen con el mismo criterio que para los puntos.
  const normalized = normalizeZoneMatches(
    rule.format,
    main.map((m) => ({
      bracket: m.bracket,
      round: m.round_number,
      position: m.position,
      zone: m.zone,
      participantAId: m.participant_a_id,
      participantBId: m.participant_b_id,
      winnerId: m.winner_id,
      score: m.score,
      row: m,
    })),
  )

  if (rule.format === "groups_then_knockout" && normalized.every((m) => m.zone === null)) {
    // No se pudo reconstruir qué partido es de zona: no se arriesga una ronda.
    const complete = participantIds(main).length >= drawSize && main.every((m) => m.winner_id)
    const round = complete ? FINISHED : ZONES
    return { round, matches: main.map((match) => ({ match, round: ZONES })), waitingForZone: false }
  }

  const finalRound = rule.format === "round_robin_pure" ? null : rule.format === "round_robin_with_final" ? 2 : 3
  const staged = normalized.map((m) => ({
    match: m.row,
    zone: m.zone,
    round: m.round === 1 ? ZONES : m.round === finalRound ? FINAL : SEMIFINALS,
  }))
  const zoneRows = staged.filter((s) => s.round === ZONES)
  const knockout = staged.filter((s) => s.round !== ZONES)
  const result = (round: CategoryRound, waitingForZone = false): CategoryProgress<M> => ({
    round,
    matches: staged.map(({ match, round: matchRound }) => ({ match, round: matchRound })),
    waitingForZone,
  })

  const final = knockout.find((s) => s.round === FINAL)?.match
  const groups = rule.format === "groups_then_knockout" ? (["A", "B"] as const) : ([null] as const)
  const zones = groups.map((zone) =>
    zoneOutcome(
      zoneRows.filter((s) => s.zone === zone).map((s) => s.match),
      { year, tieChoices },
    ),
  )
  const entrants = zones.reduce((sum, z) => sum + z.size, 0)
  // Con inscriptos que todavía no aparecen (import a medio cargar) la numeración
  // no es confiable: no se toma ningún partido por la final.
  if (entrants < drawSize) return result(ZONES)
  if (final?.winner_id) return result(FINISHED)
  if (zones.some((z) => z.inPlay)) return result(ZONES)

  // Si quien falta definir ya jugó la semifinal o la final, el empate se resolvió.
  const advanced = new Set(knockout.filter((s) => s.match.winner_id).flatMap((s) => participantIds([s.match])))
  const waiting = zones.some((z) => z.undefinedIds.length > 0 && !z.undefinedIds.some((id) => advanced.has(id)))
  if (waiting) return result(ZONES, true)
  if (finalRound === null) return result(FINISHED)

  if (knockout.some((s) => s.round === SEMIFINALS && !s.match.winner_id)) return result(SEMIFINALS)
  return result(final?.participant_a_id && final.participant_b_id ? FINAL : finalRound === 2 ? ZONES : SEMIFINALS)
}

export function categoryRound<M extends CategoryMatchRow>(input: CategoryProgressInput<M>): CategoryRound {
  return categoryProgress(input).round
}

// Solo eliminación directa: las rondas de un cuadro y la que se está jugando.
export function eliminationProgress<M extends CategoryMatchRow>(main: readonly M[]): CategoryProgress<M> {
  const lastRound = Math.max(...main.map((m) => m.round_number))
  // Los importados solo traen partidos jugados: si la última ronda cargada tiene
  // más de un partido, faltan rondas y no es la final.
  const inLastRound = main.filter((m) => m.round_number === lastRound).length
  const totalRounds = lastRound + Math.ceil(Math.log2(inLastRound))

  const matches = main.map((match) => ({ match, round: elimination(match.round_number, totalRounds) }))
  const pending = main.filter((m) => !m.winner_id && isPlayable(m)).map((m) => m.round_number)
  const round =
    pending.length > 0
      ? elimination(Math.min(...pending), totalRounds)
      : totalRounds > lastRound
        ? elimination(lastRound + 1, totalRounds)
        : FINISHED
  return { round, matches, waitingForZone: false }
}

function participantIds(matches: CategoryMatchRow[]): string[] {
  const ids = matches.flatMap((m) => [m.participant_a_id, m.participant_b_id])
  return [...new Set(ids)].filter((id): id is string => id !== null)
}

// `undefinedIds`: entre quiénes está el primero o el segundo puesto que falta definir.
function zoneOutcome(
  matches: CategoryMatchRow[],
  rules: ZoneRules,
): { size: number; inPlay: boolean; undefinedIds: string[] } {
  const ids = participantIds(matches)
  const { firstPlace, secondPlace } = buildZoneTable(ids, matches, rules)
  if (firstPlace.kind === "in_play") return { size: ids.length, inPlay: true, undefinedIds: [] }
  // Hasta 2026 el partido entre ellos y la preclasificación siempre definían.
  const pending = usesRules2027(rules.year) ? [firstPlace, secondPlace] : []
  return { size: ids.length, inPlay: false, undefinedIds: pending.flatMap((place) => ("ids" in place ? place.ids : [])) }
}

// Categorías que se resaltan en la lista de cuadros: todas las que estén en la
// ronda más avanzada. Como en el diseño aprobado, compiten las rondas de
// eliminación (incluidos los 16avos): "Sin sortear" y "Finalizado" no son una
// ronda en juego y, si lo más avanzado son las zonas, no se resalta ninguna.
export function mostAdvancedCategories<T extends { round: CategoryRound }>(categories: readonly T[]): T[] {
  const distance = (c: T) => (c.round.kind === "elimination" ? c.round.roundsToFinal : Number.POSITIVE_INFINITY)
  const closest = Math.min(...categories.map(distance))
  return Number.isFinite(closest) ? categories.filter((c) => distance(c) === closest) : []
}

const COMPACT_LIST_FROM = 7

// "Los cuadros" pasa a lista compacta con 7 o más categorías.
export function isCompactCategoryList(categoryCount: number): boolean {
  return categoryCount >= COMPACT_LIST_FROM
}
