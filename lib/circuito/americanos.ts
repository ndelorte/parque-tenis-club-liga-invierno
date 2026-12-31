// Americanos del Circuito (D49): modalidades, categorías, escalones y puntos. De cada
// jugador se carga solo el escalón final: no hay partidos. Cómo suman a las tablas está
// en americanoPoints.ts.

import { fixedCategoriesForYear, type RankedCategory } from "./fixedCategories"

// "aniversario" es por equipos. No está definido con qué categorías ni cómo se cargan sus
// resultados (OQ-89): hasta entonces no tiene ninguna de las dos cosas.
export const AMERICANO_KINDS = ["single", "doble", "mixto", "aniversario"] as const
export type AmericanoKind = (typeof AMERICANO_KINDS)[number]

/** Escalones, del mejor al último. Varios jugadores pueden compartir cualquiera. */
export const AMERICANO_STEPS = [
  { id: "champion", name: "Campeón", points: 250 },
  { id: "runner_up", name: "Subcampeón", points: 160 },
  { id: "semifinal", name: "Semifinal", points: 100 },
  { id: "quarterfinal", name: "Cuartos", points: 50 },
  { id: "round_of_16", name: "Octavos", points: 25 },
  { id: "participant", name: "Participó", points: 10 },
] as const
export type AmericanoStep = (typeof AMERICANO_STEPS)[number]["id"]

/** En dobles y mixto son para cada jugador de la pareja. */
export function pointsForStep(step: AmericanoStep): number {
  return AMERICANO_STEPS.find((s) => s.id === step)!.points
}

/** El Aniversario no suma puntos (A4). */
export const awardsPoints = (kind: AmericanoKind): boolean => kind !== "aniversario"

const isMixed = (category: RankedCategory) => category.slug.startsWith("mixto-")

/**
 * Las categorías del Circuito que puede tener un americano de esa modalidad. Su slug es el
 * mismo con el que cuentan en el Ranking y en la Carrera.
 */
export function americanoCategories(kind: AmericanoKind, year: number): RankedCategory[] {
  const categories = fixedCategoriesForYear(year)
  switch (kind) {
    case "single":
      return categories.filter((c) => c.type === "single")
    case "doble":
      return categories.filter((c) => c.type === "dobles" && !isMixed(c))
    case "mixto":
      return categories.filter(isMixed)
    case "aniversario":
      return []
  }
}

/** Un renglón de los resultados de una categoría: un jugador, o una pareja en dobles y mixto. */
export interface AmericanoResult {
  step: AmericanoStep
  playerIds: string[]
}

/** Qué está mal en los resultados de una categoría, o null si se pueden guardar. */
export function americanoResultsProblem(kind: AmericanoKind, results: readonly AmericanoResult[]): string | null {
  if (!awardsPoints(kind)) return "El Aniversario todavía no tiene definido cómo se cargan sus resultados."
  const size = kind === "single" ? 1 : 2
  if (results.some((r) => r.playerIds.length !== size))
    return size === 1 ? "En single cada resultado es de un jugador." : "En dobles y mixto cada resultado es de una pareja."
  const players = results.flatMap((r) => r.playerIds)
  if (new Set(players).size < players.length) return "Un jugador figura dos veces en la categoría."
  return null
}
