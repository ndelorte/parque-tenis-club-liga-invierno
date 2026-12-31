// El repechaje cambia de forma a medida que se cargan resultados (repechajePlan.ts) y sus
// partidos se crean de nuevo. Acá se decide qué pasa con el día, la hora y la sede ya
// cargados: siguen al mismo lugar contado desde la final (la final a la final, la primera
// semifinal a la primera semifinal). Solo se pierden los de las rondas que desaparecen, y
// eso el panel lo avisa antes.

import { hasSchedule, scheduleLabel, type MatchSchedule } from "./matchSchedule"
import { desiredRepechajeLineCount, repechajeShape } from "./repechajePlan"
import { roundLabel } from "./roundLabel"
import { computeSlotUpdates, type BracketSlotMatch } from "./syncBracketSlots"
import type { CircuitoParticipant } from "./types"

export type ScheduledSlotMatch = BracketSlotMatch & MatchSchedule

export interface RepechajeRow extends MatchSchedule {
  round: number
  position: number
}

/**
 * Los partidos con los que hay que rehacer el repechaje y lo programado que se perdería.
 * null: ya tiene la forma que corresponde, o tiene resultados y no se toca.
 */
export function planRepechajeReshape(
  matches: readonly ScheduledSlotMatch[],
  toConfirm: ReadonlySet<string>,
): { rows: RepechajeRow[]; lost: MatchSchedule[] } | null {
  const shape = repechajeShape(desiredRepechajeLineCount([...matches], toConfirm))
  const existing = matches.filter((m) => m.bracket === "repechaje")
  const sameShape =
    existing.length === shape.reduce((a, b) => a + b, 0) &&
    shape.every((count, i) => existing.filter((m) => m.round === i + 1).length === count)
  if (sameShape || existing.some((m) => m.winnerId || m.score)) return null

  const shift = existing.reduce((max, m) => Math.max(max, m.round), 0) - shape.length
  const kept = new Set<ScheduledSlotMatch>()
  const rows = shape.flatMap((count, i) =>
    Array.from({ length: count }, (_, position): RepechajeRow => {
      const previous = existing.find((m) => m.round === i + 1 + shift && m.position === position)
      if (previous) kept.add(previous)
      return {
        round: i + 1,
        position,
        date: previous?.date ?? null,
        time: previous?.time ?? null,
        venueId: previous?.venueId ?? null,
      }
    }),
  )
  return { rows, lost: existing.filter((m) => !kept.has(m) && hasSchedule(m)) }
}

/** Lo programado en el repechaje, partido por partido, para poder cargarlo de nuevo. */
export function scheduledRepechaje(matches: readonly ScheduledSlotMatch[]): string[] {
  const rounds = Math.max(...matches.map((m) => m.round))
  return matches
    .filter(hasSchedule)
    .toSorted((a, b) => a.round - b.round || a.position - b.position)
    .map((m) => {
      const match = `${roundLabel("repechaje", m.round, rounds, null, null)}, partido ${m.position + 1}`
      return `${match}: ${scheduleLabel(m)}${m.venueId ? ` (${m.venueId})` : ""}`
    })
}

/**
 * Lo programado que se perdería al poner al día una eliminación simple, sin escribir nada:
 * repite en memoria las pasadas de syncSingleEliminationBracket.
 */
export function lostRepechajeSchedules(
  participants: CircuitoParticipant[],
  matches: readonly ScheduledSlotMatch[],
  toConfirm: ReadonlySet<string>,
  maxPasses: number,
): MatchSchedule[] {
  let current = [...matches]
  const lost: MatchSchedule[] = []
  for (let pass = 0; pass < maxPasses; pass++) {
    const plan = planRepechajeReshape(current, toConfirm)
    if (plan) {
      lost.push(...plan.lost)
      current = [
        ...current.filter((m) => m.bracket === "main"),
        ...plan.rows.map(
          (row): ScheduledSlotMatch => ({
            ...row,
            id: `nuevo-${pass}-${row.round}-${row.position}`,
            bracket: "repechaje",
            zone: null,
            participantAId: null,
            participantBId: null,
            winnerId: null,
            score: null,
          }),
        ),
      ]
    }
    const updates = new Map(
      computeSlotUpdates("single_elimination", participants, current, toConfirm).map((u) => [u.matchId, u]),
    )
    if (!plan && updates.size === 0) break
    current = current.map((m) => {
      const update = updates.get(m.id)
      if (!update) return m
      const { participantAId, participantBId, clearResult } = update
      return { ...m, participantAId, participantBId, ...(clearResult && { winnerId: null, score: null }) }
    })
  }
  return lost
}
