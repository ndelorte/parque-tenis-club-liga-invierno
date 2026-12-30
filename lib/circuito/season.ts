// Desde qué temporada valen las reglas de reglas-circuito-del-parque.md,
// "Temporada 2027". Los torneos de 2026 siguen con las que se jugaron.
export const RULES_2027_FROM_YEAR = 2027

export function usesRules2027(year: number): boolean {
  return year >= RULES_2027_FROM_YEAR
}
