import type { CategoryStatusMatch } from "./categoryStatus"
import { CIRCUITO_FORMAT_SPEC } from "./formatSpec"
import { selectDrawRule } from "./generateBracket"
import type { DrawFormatKind } from "./types"

type FormatMatch = Pick<CategoryStatusMatch, "bracket" | "round_number" | "zone" | "winner_id">

// Dos zonas, semifinales y final jugada, con la numeración del panel.
function isPlayedTwoZones(matches: readonly FormatMatch[]): boolean {
  const main = matches.filter((m) => m.bracket === "main")
  const inRound = (round: number) => main.filter((m) => m.round_number === round)
  const zones = inRound(1)
  return (
    (["A", "B"] as const).every((zone) => zones.some((m) => m.zone === zone)) &&
    zones.every((m) => m.zone !== null) &&
    inRound(2).length === 2 &&
    inRound(3).length === 1 &&
    main.length === zones.length + 3 &&
    [...inRound(2), ...inRound(3)].every((m) => m.winner_id !== null)
  )
}

/**
 * Formato de una categoría. Sale de la cantidad de inscriptos (`drawSize`); sin ella,
 * de los partidos: en 2024 y 2025 se jugaron dos zonas con 8 inscriptos, que con la
 * regla actual es un cuadro de eliminación, y por eso se importaron sin `draw_size`.
 * null: sin cuadro, o importado a medias.
 */
export function drawFormat(drawSize: number | null, matches: readonly FormatMatch[]): DrawFormatKind | null {
  if (drawSize) return selectDrawRule(drawSize, CIRCUITO_FORMAT_SPEC)?.format ?? null
  return isPlayedTwoZones(matches) ? "groups_then_knockout" : null
}
