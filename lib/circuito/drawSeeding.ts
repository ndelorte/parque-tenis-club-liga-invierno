// Preclasificados de los torneos mensuales desde 2027 (S1 y S2;
// reglas-circuito-del-parque.md, "Preclasificados desde 2027"). Los de 2026 siguen
// con assignSeedsFromRanking.ts.
//
// - Salen del Ranking de 12 meses tal como está justo antes del sorteo.
// - Si un puesto compartido cambia quién es preclasificado o en qué orden, lo decide
//   el organizador: acá se devuelve el empate y no hay preclasificados hasta que elija.
// - Si nadie de la categoría tiene puntos, los elige el organizador, y es opcional.
//
// A cada inscripto se lo identifica por la ficha de su primer jugador, que existe
// antes de inscribirlo y no se repite en la categoría.

import type { CalendarDay } from "@/lib/dates/argentina"
import { buildTwelveMonthRanking, type CategoryScores } from "./ranking12Months"

export interface DrawEntrant {
  playerId: string | null // null: "A confirmar", nunca es preclasificado
  player2Id: string | null
  name: string
}

/** Lo que eligió el organizador: `picked`, en orden, van antes que el resto de `among`. */
export interface SeedChoice {
  picked: string[]
  among: string[]
}

/** Puesto compartido sin resolver: `slots` lugares de preclasificado, desde `firstSeed`. */
export interface SeedTie {
  position: number // el puesto que comparten en el Ranking
  firstSeed: number
  slots: number // menos que `entrants` si no entran todos entre los preclasificados
  entrants: { id: string; name: string }[]
}

/** El Ranking y las elecciones con los que se sorteó: al rehacer se usan los mismos. */
export interface DrawRanking {
  positions: Record<string, number> // jugador → puesto
  choices: SeedChoice[]
}

export class SeedTieError extends Error {
  constructor(readonly ties: SeedTie[]) {
    super("Hay un empate en el Ranking que cambia a los preclasificados: elegí quién va antes. No se cambió nada.")
    this.name = "SeedTieError"
  }
}

/**
 * Puestos justo antes de sortear un torneo. Se deja afuera a ese torneo: los puntos
 * del mismo mes del año anterior salen recién con su cuadro sorteado, y al rehacerlo
 * todavía tienen que contar.
 */
export function positionsBeforeDraw(
  { tournaments, americanos }: CategoryScores,
  editionId: string,
  today: CalendarDay,
): Record<string, number> {
  const others = tournaments.filter((t) => t.editionId !== editionId)
  const { entries } = buildTwelveMonthRanking({ tournaments: others, americanos }, today)
  return Object.fromEntries(entries.map((e) => [e.playerId, e.position]))
}

// En dobles, la pareja toma la posición de su mejor jugador.
function bestPosition(entrant: DrawEntrant, positions: DrawRanking["positions"]): number | null {
  const own = [entrant.playerId, entrant.player2Id].flatMap((id) => (id && positions[id] !== undefined ? [positions[id]] : []))
  return own.length > 0 ? Math.min(...own) : null
}

export function nobodyRanked(entrants: readonly DrawEntrant[], positions: DrawRanking["positions"]): boolean {
  return entrants.every((e) => bestPosition(e, positions) === null)
}

// ¿Se eligió a `a` antes que a `b`? Vale la última vez que se los comparó.
function goesBefore(a: string, b: string, choices: readonly SeedChoice[]): boolean {
  for (const { picked, among } of choices.toReversed()) {
    const [i, j] = [picked.indexOf(a), picked.indexOf(b)]
    if (i >= 0 && (j >= 0 || among.includes(b))) return j < 0 || i < j
    if (j >= 0 && among.includes(a)) return false
  }
  return false
}

// Los primeros `slots` de un empate, o null si falta elegir. Alguien que no estaba
// cuando se eligió no se da por comparado: se pregunta de nuevo.
function orderTied(ids: readonly string[], slots: number, choices: readonly SeedChoice[]): string[] | null {
  const ordered: string[] = []
  let rest = [...ids]
  while (ordered.length < slots) {
    const next = rest.find((id) => rest.every((other) => other === id || goesBefore(id, other, choices)))
    if (!next) return null
    ordered.push(next)
    rest = rest.filter((id) => id !== next)
  }
  return ordered
}

/** Preclasificados en orden (el primero es el 1), o los empates que faltan resolver. */
export function resolveSeeding(
  entrants: readonly DrawEntrant[],
  { positions, choices }: DrawRanking,
  seededCount: number,
): { seeds: string[]; ties: SeedTie[] } {
  const known = entrants.flatMap((e) => (e.playerId ? [{ id: e.playerId, name: e.name, position: bestPosition(e, positions) }] : []))

  if (known.every((e) => e.position === null)) {
    const present = new Set(known.map((e) => e.id))
    const picked = choices.findLast((c) => c.picked.some((id) => present.has(id)))?.picked ?? []
    return { seeds: [...new Set(picked)].filter((id) => present.has(id)).slice(0, seededCount), ties: [] }
  }

  const byPosition = new Map<number, typeof known>()
  for (const e of known) if (e.position !== null) byPosition.set(e.position, [...(byPosition.get(e.position) ?? []), e])

  const seeds: string[] = []
  const ties: SeedTie[] = []
  let taken = 0
  for (const position of [...byPosition.keys()].sort((a, b) => a - b)) {
    if (taken >= seededCount) break
    const tied = byPosition.get(position)!
    const slots = Math.min(tied.length, seededCount - taken)
    const ordered = orderTied(tied.map((e) => e.id), slots, choices)
    if (ordered) seeds.push(...ordered)
    else ties.push({ position, firstSeed: taken + 1, slots, entrants: tied.map(({ id, name }) => ({ id, name })) })
    taken += slots
  }
  return ties.length > 0 ? { seeds: [], ties } : { seeds, ties }
}

/**
 * Orden del sorteo anterior, para rehacerlo sin un DrawRanking guardado (falta la
 * migración 032): los que ya eran preclasificados van antes que el resto, en su orden.
 */
export function choicesFromSeeds(participants: readonly { playerId: string | null; seed: number | null }[]): SeedChoice[] {
  const people = participants.flatMap(({ playerId, seed }) => (playerId ? [{ playerId, seed }] : []))
  const picked = people
    .filter((p) => p.seed !== null)
    .sort((a, b) => a.seed! - b.seed!)
    .map((p) => p.playerId)
  return picked.length > 0 ? [{ picked, among: people.map((p) => p.playerId) }] : []
}

/** La elección para un empate, o null si falta elegir. El último lugar sale solo si no queda otro. */
export function choiceForTie(tie: Pick<SeedTie, "slots" | "entrants">, picked: readonly string[]): SeedChoice | null {
  const among = tie.entrants.map((e) => e.id)
  const missing = among.filter((id) => !picked.includes(id))
  const complete = missing.length === 1 && picked.length === tie.slots - 1 ? [...picked, ...missing] : [...picked]
  return complete.length === tie.slots ? { picked: complete, among } : null
}

/** Al unificar dos fichas, el Ranking del sorteo sigue a la que queda. */
export function mergeInDrawRanking(ranking: DrawRanking, keepId: string, dropId: string): DrawRanking {
  const { [dropId]: dropped, ...positions } = ranking.positions
  if (dropped !== undefined) positions[keepId] = Math.min(dropped, positions[keepId] ?? Infinity)
  const swap = (ids: string[]) => [...new Set(ids.map((id) => (id === dropId ? keepId : id)))]
  return { positions, choices: ranking.choices.map((c) => ({ picked: swap(c.picked), among: swap(c.among) })) }
}

/** Cambia una de las elecciones, en orden. Vaciarla (id "") vacía también las que siguen. */
export function setPick(picked: readonly string[], index: number, id: string): string[] {
  const before = picked.slice(0, index)
  return id ? [...before, id, ...picked.slice(index + 1).filter((other) => other !== id)] : before
}
