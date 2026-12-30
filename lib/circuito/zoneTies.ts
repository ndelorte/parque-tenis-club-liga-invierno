// Lo que hace falta para que el organizador resuelva un empate de zona desde el panel
// (S5) sin perder de vista los resultados que ya cargó. Solo desde 2027.

import type { PlayedMatchRow } from "./matchTally"
import { usesRules2027 } from "./season"
import { computeSlotUpdates, type BracketSlotMatch } from "./syncBracketSlots"
import type { CircuitoParticipant, DrawFormatKind } from "./types"
import { buildZoneTable, playsIn, type OrganizerTie, type ZoneRules, type ZoneTable, type ZoneTieChoice } from "./zoneTable"

export type TieZone = "A" | "B" | "unica"

export interface CategoryZone {
  zone: TieZone
  table: ZoneTable
}

type ZoneMatchRow = PlayedMatchRow & { bracket: "main" | "repechaje"; round_number: number; zone: "A" | "B" | null }

/** Las zonas de una categoría armada por el panel (la ronda 1), con sus posiciones. */
export function categoryZones(format: DrawFormatKind | null, matches: readonly ZoneMatchRow[], rules: ZoneRules): CategoryZone[] {
  if (!format || format === "single_elimination") return []
  const zoneMatches = matches.filter((m) => m.bracket === "main" && m.round_number === 1)
  const zones: TieZone[] = format === "groups_then_knockout" ? ["A", "B"] : ["unica"]
  return zones.map((zone) => {
    const own = zone === "unica" ? zoneMatches : zoneMatches.filter((m) => m.zone === zone)
    const ids = new Set(own.flatMap((m) => [m.participant_a_id, m.participant_b_id]).filter((id) => id !== null))
    return { zone, table: buildZoneTable([...ids], own, rules) }
  })
}

/** Una zona con empate para el organizador, resuelto o no. */
export interface ZoneTieView {
  zone: TieZone
  tie: OrganizerTie
}

export function zoneTies(zones: readonly CategoryZone[]): ZoneTieView[] {
  return zones.flatMap(({ zone, table }) => (table.organizerTie ? [{ zone, tie: table.organizerTie }] : []))
}

/** Una zona terminada en la que no se sabe quiénes pasan por marcadores que no se pueden contar. */
export interface ZoneScoreProblem {
  zone: TieZone
  matches: PlayedMatchRow[] // los que hay que corregir
}

export function zoneScoreProblems(zones: readonly CategoryZone[]): ZoneScoreProblem[] {
  return zones.flatMap(({ zone, table }) => {
    const ids = [table.firstPlace, table.secondPlace].flatMap((p) => (p.kind === "score_pending" ? p.ids : []))
    return ids.length > 0 ? [{ zone, matches: table.uncountedMatches.filter((m) => ids.some((id) => playsIn(m, id))) }] : []
  })
}

const STALE = "Los empatados ya no son los mismos: actualizá la página y elegí de nuevo."

/**
 * Valida lo que manda el panel contra el empate que hay ahora. Devuelve de qué zona es,
 * o el motivo por el que no se puede guardar.
 */
export function checkTieChoice(
  ties: readonly ZoneTieView[],
  { tiedIds, pickedIds }: ZoneTieChoice,
): { zone: TieZone; error?: never } | { error: string } {
  const found = ties.find(({ tie }) => tie.ids.length === tiedIds.length && tie.ids.every((id) => tiedIds.includes(id)))
  if (!found) return { error: STALE }
  const valid = new Set(pickedIds).size === pickedIds.length && pickedIds.every((id) => found.tie.ids.includes(id))
  if (!valid || pickedIds.length !== found.tie.places.length) return { error: "Elegí a una persona distinta para cada puesto." }
  return { zone: found.zone }
}

/** Las elecciones de la categoría con una nueva: reemplaza la de los mismos empatados. */
export function withTieChoice(choices: readonly ZoneTieChoice[], choice: ZoneTieChoice): ZoneTieChoice[] {
  const same = (c: ZoneTieChoice) => c.tiedIds.length === choice.tiedIds.length && c.tiedIds.every((id) => choice.tiedIds.includes(id))
  return [...choices.filter((c) => !same(c)), choice]
}

/** Resultados de semifinal y final que se borrarían: quienes los jugaron ya no son los que pasan. */
export class LostResultsError extends Error {
  constructor(readonly results: string[]) {
    super("Con este cambio se borran resultados ya cargados.")
    this.name = "LostResultsError"
  }
}

const ROUND_NAMES: Partial<Record<DrawFormatKind, Record<number, string>>> = {
  round_robin_with_final: { 2: "Final" },
  groups_then_knockout: { 2: "Semifinal", 3: "Final" },
}

/**
 * Qué resultados se perderían al dejar el cuadro como dicen `matches` y `rules`, en
 * palabras ("Semifinal 1: Ana y Bea, 6-4 6-2"). Vacío en eliminación directa y hasta 2026.
 */
export function lostResults(
  format: DrawFormatKind,
  participants: readonly (CircuitoParticipant & { name: string })[],
  matches: BracketSlotMatch[],
  rules: ZoneRules,
): string[] {
  const rounds = ROUND_NAMES[format]
  if (!rounds || !usesRules2027(rules.year)) return []
  const nameOf = (id: string | null) => participants.find((p) => p.id === id)?.name ?? "?"
  return computeSlotUpdates(format, [...participants], matches, new Set(), rules)
    .filter((u) => u.clearResult)
    .map((u) => {
      const match = matches.find((m) => m.id === u.matchId)!
      const label = rounds[match.round] === "Semifinal" ? `Semifinal ${match.position + 1}` : "Final"
      return `${label}: ${nameOf(match.participantAId)} y ${nameOf(match.participantBId)}, ${match.score ?? "sin marcador"}`
    })
}
