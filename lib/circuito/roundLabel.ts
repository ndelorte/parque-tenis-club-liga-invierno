import type { DrawFormatKind } from "./types"

/** Nombre de una ronda en el panel. `format` null: cuadro importado, se asume eliminación directa. */
export function roundLabel(
  bracket: "main" | "repechaje",
  roundNumber: number,
  totalRounds: number,
  format: DrawFormatKind | null,
  zone: "A" | "B" | null,
): string {
  if (bracket === "main") {
    if (format === "round_robin_pure") return "Todos contra todos"
    if (format === "round_robin_with_final") return roundNumber === 1 ? "Todos contra todos" : "Final"
    if (format === "groups_then_knockout") {
      if (roundNumber === 1) return zone ? `Zona ${zone}` : "Fase de zonas"
      return roundNumber === totalRounds ? "Final" : "Semifinal"
    }
  }
  const prefix = bracket === "repechaje" ? "Repechaje — " : ""
  if (roundNumber === totalRounds) return `${prefix}Final`
  if (roundNumber === totalRounds - 1) return `${prefix}Semifinal`
  if (roundNumber === totalRounds - 2) return `${prefix}Cuartos de final`
  if (roundNumber === totalRounds - 3) return `${prefix}Octavos de final`
  return `${prefix}Ronda ${roundNumber}`
}
