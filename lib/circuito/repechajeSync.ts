import { desiredRepechajeLineCount, repechajeShape } from "./repechajePlan"
import { computeSlotUpdates, isPanelGeneratedBracket, type BracketSlotMatch } from "./syncBracketSlots"
import type { CircuitoFormatSpec, CircuitoParticipant, DrawFormatKind } from "./types"

// Estado del repechaje guardado frente al que corresponde a los resultados
// cargados. Es solo lectura: el panel lo muestra, nunca lo corrige al
// renderizar (eso lo hacen las acciones del panel, ver
// lib/data/circuito/matches.ts:refreshRepechajeStructure).
// - historical_import: cuadro que no armó el panel, no se recalcula;
// - needs_rebuild: tiene otra forma y ya hay resultados, solo se puede rehacer;
// - outdated: «Actualizar repechaje» lo deja al día.
export type RepechajeSyncState = "up_to_date" | "outdated" | "needs_rebuild" | "historical_import"

export const HISTORICAL_REPECHAJE_NOTE =
  "Este cuadro no se armó desde el panel (es un import histórico): su repechaje no se recalcula."
export const OUTDATED_REPECHAJE_NOTE =
  "Este repechaje no está al día con los resultados cargados: tocá «Actualizar repechaje»."

export function repechajeSyncState(
  format: DrawFormatKind | null,
  participants: CircuitoParticipant[],
  matches: BracketSlotMatch[],
  toConfirm: ReadonlySet<string>,
  spec: CircuitoFormatSpec,
): RepechajeSyncState {
  if (format !== "single_elimination") return "up_to_date"
  if (!isPanelGeneratedBracket(participants, matches, spec)) return "historical_import"

  const repechaje = matches.filter((m) => m.bracket === "repechaje")
  const shape = repechajeShape(desiredRepechajeLineCount(matches, toConfirm))
  const sameShape =
    repechaje.length === shape.reduce((a, b) => a + b, 0) &&
    shape.every((count, i) => repechaje.filter((m) => m.round === i + 1).length === count)
  if (!sameShape) return repechaje.some((m) => m.winnerId || m.score) ? "needs_rebuild" : "outdated"

  return computeSlotUpdates(format, participants, matches, toConfirm).length > 0 ? "outdated" : "up_to_date"
}
